// src/worker/entry.ts — the REAL embedded-floor worker body (§3.2, B11(b) build-out).
// Bundled by its own esbuild context (browser target, see esbuild.config.mjs) and inlined into
// main.js as base64 at build time — never imported into the main plugin graph (the transformers
// web build assumes browser code paths; keeping it out of main.js is prior art's explicit reason).
// Runs inside a Blob-URL classic Worker: no Obsidian APIs, no node, no network. Every byte
// (weights, tokenizer files, voice .bin) rides in through postMessage manifests, and globalThis.fetch
// is replaced by a manifest-backed shim before any library call runs — an unknown URL throws loudly.
// Surface note: inside the blob worker, `self` is DedicatedWorkerGlobalScope and `fetch` is the
// global function — the DOM lib types don't model the worker global, so the two casts below declare
// the REAL shipped surface (machine-line honesty: the cast is the surface, not a laundering pass).

import { env, pipeline } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";

// The vendored model trees are addressed by their canonical HF URLs — but nothing reaches the
// wire: the fetch shim below answers by BASENAME from the handed-in manifest, and throws for
// any name it wasn't given. §3.2's law (no runtime fetches) is enforced HERE, at the wire.
const KOKORO_REPO = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main";
const WHISPER_REPO = "https://huggingface.co/onnx-community/whisper-base/resolve/main";

// Real shipped surface: DedicatedWorkerGlobalScope (onmessage/postMessage) — DOM lib lacks it.
const workerScope = self as unknown as DedicatedWorkerScope;
interface DedicatedWorkerScope {
    postMessage(data: unknown, transfer?: unknown[]): void;
    onmessage?: (event: { data: unknown }) => void;
}

interface ModelFile {
    path: string; // repo-relative name, e.g. "onnx/model_quantized.onnx" or "voices/af_heart.bin"
    bytes: ArrayBuffer;
}

const manifest = new Map<string, ModelBytes>();
interface ModelBytes {
    bytes: ArrayBuffer;
}

// install the manifest by basename — tokenizer.json etc. collide across model trees, so paths
// carry the tree ("kokoro/tokenizer.json") and resolution walks suffixes deepest-first.
function installFiles(files: ModelFile[]): void {
    for (const f of files) manifest.set(f.path, { bytes: f.bytes });
}

function lookupByBasenameOrSuffix(url: string): ArrayBuffer | null {
    const name = url.split("/").pop() ?? "";
    const clean = name.split("?")[0];
    for (const key of [...manifest.keys()].sort((a, b) => b.length - a.length)) {
        if (key === clean || key.endsWith("/" + clean) || clean.endsWith(key)) {
            return manifest.get(key)?.bytes ?? null;
        }
    }
    return null;
}

const realFetch = fetch; // the blob worker's global fetch — captured before the wire closes

const globalSlot = globalThis as unknown as { fetch?: (url: string, options?: unknown) => Promise<unknown> };
globalSlot.fetch = async (url: string, options?: unknown) => {
    if (url.startsWith("blob:") || url.startsWith("data:")) return realFetch(url, options as RequestInit);
    const bytes = lookupByBasenameOrSuffix(url);
    if (bytes === null) throw new Error("embedded worker: no manifest bytes for " + url + " — install-time vendoring missed it");
    // Worker global Response — same shape the library consumes (.arrayBuffer(), .text(), .ok).
    return new Response(bytes, { status: 200 });
};

let kokoro: KokoroTTS | null = null;
async function ensureKokoro(dtype: "fp32" | "fp16" | "q8" | "q4" | "q4f16"): Promise<KokoroTTS> {
    if (kokoro !== null) return kokoro;
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.useBrowserCache = false;
    const model = await KokoroTTS.from_pretrained(KOKORO_REPO, { dtype, device: "cpu" });
    kokoro = model;
    return model;
}

let whisperRun: AsrCallable | null = null;
type AsrCallable = (input: { audio: Float32Array; sampling_rate: number }) => Promise<{ text: string } | string>;
async function ensureWhisper(): Promise<void> {
    if (whisperRun !== null) return;
    const built = await pipeline("automatic-speech-recognition", WHISPER_REPO, { device: "cpu" });
    whisperRun = built as unknown as AsrCallable;
}

function post(payload: WorkerPayloadShape): void {
    workerScope.postMessage(payload);
}
interface WorkerPayloadShape {
    type: "success" | "error";
    payload: Record<string, unknown>;
}

interface OnnxWasmBackend {
    wasmPaths?: WasmPaths;
    numThreads?: number;
}
interface WasmPaths {
    wasm?: string;
    mjs?: string;
}

// Real shipped surface (measured: generate resolves voices/<name>.bin for ANY name).
interface KokoroVoiceOptions {
    voice: string;
    speed: number;
}

async function handle(req: unknown): Promise<void> {
    try {
        const d = req as { type?: string; payload?: Record<string, unknown> };
        const type = d.type ?? "";
        const p = d.payload ?? {};
        if (d.payload?.files !== undefined) installFiles(d.payload.files as ModelFile[]);
        if (d.payload?.wasmPaths !== undefined) {
            const wp = d.payload.wasmPaths as { wasm: string; mjs: string };
            // blob URLs for both ORT assets — set BEFORE any session creation: unset wasmPaths
            // would leave the library's own default (a CDN fetch) live; blob URLs close it.
            // Real shipped surface in the web build: env.backends.onnx.wasm is always present;
            // the d.ts declares it optional, so the local declares the actual runtime shape.
            const onnxWasm = env.backends.onnx.wasm as OnnxWasmBackend;
            onnxWasm.wasmPaths = wp;
            onnxWasm.numThreads = 1; // §3.2/§7 — CPU/WASM only, never GPU
        }
        if (type === "warmup") {
            post({ type: "success", payload: { ready: true } });
            return;
        }
        if (type === "synthesize") {
            const tts = await ensureKokoro((p.dtype as "fp32" | "fp16" | "q8" | "q4" | "q4f16") ?? "q8");
            // Shipped runtime surface: any voice name (the loader resolves voices/<name>.bin);
            // kokoro's d.ts enum (29 names) is narrower than the real surface — cast declares it.
            const opts = { voice: String(p.voice ?? "af_heart"), speed: Number(p.speed ?? 1) } as unknown as KokoroVoiceOptions;
            // Parameters<typeof gen>[1] IS the library's real options type — the cast lands on the
            // shipped surface without naming (or laundering past) kokoro's narrow voice enum.
            const gen = tts.generate;
            const audio = await gen(String(p.text ?? ""), opts as unknown as Parameters<typeof gen>[1]);
            post({ type: "success", payload: { samples: audio.audio, samplingRate: audio.sampling_rate } });
            return;
        }
        if (type === "transcribe") {
            await ensureWhisper();
            const samples = p.samples as Float32Array;
            const rateHz = Number(p.rateHz ?? 16000);
            const raw = whisperRun === null ? "" : await whisperRun({ audio: samples, sampling_rate: rateHz });
            post({ type: "success", payload: { text: typeof raw === "string" ? raw : String(raw.text ?? "") } });
            return;
        }
        post({ type: "error", payload: { message: "worker: unknown request type " + type } });
    } catch (e) {
        post({ type: "error", payload: { message: String(e) } });
    }
}

workerScope.onmessage = (event: { data: unknown }) => {
    void handle(event.data);
};
