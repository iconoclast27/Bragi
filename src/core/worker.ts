// core/worker.ts — the embedded-floor worker harness (§3.2, Blueprint §6), main-thread side.
// Blob-URL bootstrap: Obsidian loads plugins over its internal `app://` scheme — the classic
// `new Worker("worker.js")` path chokes there (prior-art words: "the Electron custom-scheme
// renderer can't load cross-origin worker scripts directly"). The bootstrap: base64 of the REAL
// worker bundle (src/worker/entry.ts, built separately by esbuild — see esbuild.config.mjs)
// inlined at build time, decoded here into a same-origin Blob URL worker.
// The WASM itself is no longer faked at the seam — B11(b) grows the real legs; real inference
// in-browser stays smoke-owed (machine line attests shape, smoke attests runtime).

import { WORKER_BUNDLE_BASE64 } from "../worker/generated/source";

// Message protocol (postMessage in/out) — the fixture-decidable shape.
// Synthesize: text (+ voice) → raw samples; Transcribe: clip audio → text; Warmup: ready sign.
export interface WorkerRequest {
    type: "synthesize" | "transcribe" | "warmup";
    payload: Record<string, unknown>;
}

export interface WorkerResponse {
    type: "success" | "error";
    payload: Record<string, unknown>;
}

// Model bytes handed to the worker by the main thread. The worker never fetches: every byte
// (weights, voice bins, tokenizer files) rides in through this manifest (§3.2: no runtime fetches).
export interface ModelFile {
    path: string;   // repo-relative file name, e.g. "onnx/model_quantized.onnx"
    bytes: ArrayBuffer;
}

export function packWorkerRequest(type: "synthesize" | "transcribe" | "warmup", payload: Record<string, unknown>): WorkerRequest {
    if (type !== "synthesize" && type !== "transcribe" && type !== "warmup") {
        throw new Error("worker: unknown request type " + type);
    }
    return { type, payload };
}

export function unpackWorkerResponse(data: unknown): WorkerResponse {
    if (typeof data !== "object" || data === null) throw new Error("worker: response must be an object");
    const d = data as Record<string, unknown>;
    if (d.type === "success" && typeof d.payload === "object") return { type: "success", payload: d.payload as Record<string, unknown> };
    if (d.type === "error") return { type: "error", payload: { message: String((d.payload as Record<string, unknown>)?.message ?? "unknown") } };
    throw new Error("worker: response shape unreadable");
}

// Build-time-embedded worker bundle (src/worker/entry.ts, browser-target esbuild context).
// Like main.js, this is stale-asset territory: the build regenerates it every pass.
export function embeddedWorkerSource(): string {
    const bytes = decodeBase64Bytes(WORKER_BUNDLE_BASE64);
    return new TextDecoder().decode(bytes);
}

// Byte-safe base64 decode (atob binary-string → Uint8; unicode-safe for the bundle bytes).
export function decodeBase64Bytes(b64: string): Uint8Array<ArrayBuffer> {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
    return out;
}

// Blob-URL bootstrap — browser-only, smoke-owed. The classic path is DOA under `app://`.
// numThreads=1 is pinned INSIDE the worker entry (env.backends.onnx.wasm.numThreads, §3.2/§7).
export function bootstrapEmbeddedWorker(): Worker {
    const src = new Blob([decodeBase64Bytes(WORKER_BUNDLE_BASE64)], { type: "text/javascript" });
    const url = URL.createObjectURL(src);
    return new Worker(url);
}

// The worker handshake: post a packed request, await one response message, unpack.
// Browser-only (Worker message events), smoke-owed. The request's own listeners are dropped
// when they fire — B11(b) grows a PERSISTENT worker (one bootstrap per voice), so a long queue
// must not accumulate message handlers on the same port (each later message would fire them all).
export function askWorker(worker: Worker, request: WorkerRequest): Promise<WorkerResponse> {
    return new Promise<WorkerResponse>((resolve, reject) => {
        const onMessage = (event: MessageEvent): void => {
            try { worker.removeEventListener("message", onMessage); } catch { /* already gone */ }
            try { worker.removeEventListener("error", onError); } catch { /* already gone */ }
            try { resolve(unpackWorkerResponse(event.data)); } catch (e) { reject(e); }
        };
        const onError = (event: ErrorEvent): void => {
            try { worker.removeEventListener("message", onMessage); } catch { /* already gone */ }
            try { worker.removeEventListener("error", onError); } catch { /* already gone */ }
            reject(new Error("worker: runtime error — " + String(event.message ?? "unknown")));
        };
        worker.addEventListener("message", onMessage);
        worker.addEventListener("error", onError);
        worker.postMessage(request);
    });
}

// Raw samples → RIFF WAVE (PCM16 mono). Pure and fixture-decidable; the shipped embedded floor
// returns this, so the main-thread mime declaration is "audio/wav" and B12's sniff measures it.
export function encodeWav(samples: Float32Array, rateHz: number): Uint8Array {
    const n = samples.length;
    const dataSize = n * 2;
    const bytes = new Uint8Array(44 + dataSize);
    const view = new DataView(bytes.buffer);
    const writeAscii = (off: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i); };
    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true);          // canonical PCM fmt chunk size
    view.setUint16(20, 1, true);           // format 1 = PCM integer
    view.setUint16(22, 1, true);           // one channel (mono)
    view.setUint32(24, rateHz, true);
    view.setUint32(28, rateHz * 2, true);  // byte rate
    view.setUint16(32, 2, true);           // block align
    view.setUint16(34, 16, true);          // bits per sample
    writeAscii(36, "data");
    view.setUint32(40, dataSize, true);
    for (let i = 0; i < n; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(44 + i * 2, Math.round(s * 32767), true);
    }
    return bytes;
}

export interface EmbeddedProbe {
    ok: boolean;
    detail?: string;
}

// The warm-up probe over a live worker (§5: models present + quick worker warm-up) — smoke-owed.
export async function probeEmbeddedWorker(): Promise<EmbeddedProbe> {
    try {
        const worker = bootstrapEmbeddedWorker();
        const request: WorkerRequest = packWorkerRequest("warmup", {});
        const resp = await askWorker(worker, request);
        if (resp.type !== "success") return { ok: false, detail: String(resp.payload.message) };
        return { ok: resp.payload.ready === true, detail: "worker warm-up returned ready" };
    } catch (e) {
        return { ok: false, detail: "worker bootstrap failed — " + String(e) };
    }
}
