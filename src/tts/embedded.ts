// tts/embedded.ts — embedded TTS floor (§3.2, Blueprint §6), REAL legs (B11(b) build-out).
// kokoro-js behind the same TtsEngine interface. The worker gets bytes via postMessage manifest
// (install files read by the main thread) and blob-URL wasmPaths for the ORT pair; the worker's
// fetch shim closes the wire. Real inference in-browser stays smoke-owed (observable contract:
// an audible RIFF-WAVE payload at the playback surface, 24 kHz PCM16 mono out of kokoro q8).
import type { AudioBytes, TtsEngine } from "./types";
import type { Health } from "../core/types";
import { askWorker, bootstrapEmbeddedWorker, encodeWav, packWorkerRequest, ModelFile, WorkerResponse } from "../core/worker";
import { verifyVendoring } from "../core/vendor";
import { EMBEDDED_ARTIFACTS } from "../core/vendor";
import { voiceArtifact } from "../core/vendor";

export interface EmbeddedTts {
    name: string;
    probe: () => Promise<Health>;
    synthesize: (text: string, voice: string) => Promise<AudioBytes>;
    supportsStreaming: () => boolean;
}

// What the floor needs: installed bytes (paths = vendor manifest names, tree-prefixed) plus
// blob URLs for the ORT pair, made by the main thread from the installed ort/ artifacts.
export interface EmbeddedInstall {
    files: ModelFile[];
    wasmPaths: { wasm: string; mjs: string };
}

export function embeddedMissing(voice: string, installFiles: ModelFile[]): string[] {
    const declared = EMBEDDED_ARTIFACTS.map((a) => a.name).concat([voiceArtifact(voice).name]);
    const present = installFiles.map((f) => f.path);
    return verifyVendoring(present).filter((v) => !v.present).map((v) => v.name);
}

// Worker payload → AudioBytes (pure, shipped leg): the worker answers with raw samples at the
// engine's rate (kokoro: 24000 Hz per installed kokoro-js); the floor wraps them as RIFF WAV, so
// the main-thread mime declaration matches what B12's sniff measures. Fixture territory supplies
// the payload; real inference rides the wire.
export function audioFromWorkerPayload(payload: Record<string, unknown>): AudioBytes {
    const samples = payload.samples as Float32Array;
    const rateHz = Number(payload.samplingRate ?? 0);
    if (!(samples instanceof Float32Array) || samples.length === 0 || rateHz <= 0) {
        throw new Error("embedded tts: worker returned no samples — response payload unreadable");
    }
    return { bytes: encodeWav(samples, rateHz), mime: "audio/wav" };
}

// Real leg: post → await worker → samples → RIFF WAV. Throws loudly on missing bytes or worker
// error; never fakes a payload (fake seams are fixture territory and do not survive here).
// B11(b) DataCloneError storm (measured 2026-12-15 smoke, release test.4: seventeen "DataCloneError
// … postMessage … out of memory" rows): every chunk bootstrapped a FRESH worker AND re-posted the
// WHOLE installed set (~255 MB — the whisper tree rides the STT need, not this one) — the blob-
// worker structured-clone arena overflows. Two fixes at the wire: (1) the TTS manifest is the
// kokoro/ + ort/ subset only (also removes the whisper/tokenizer.json-vs-kokoro/ basename collisions
// at the entry's suffix walk); (2) ONE persistent worker per voice — bytes posted ONCE as a
// warm-up message (entry.ts applies payload.files/wasmPaths before answering ready), later messages
// carry no files. Worker error ⇒ the live cache is dropped and the next call re-bootstraps.
const TTS_SUBSET_PREFIXES = ["kokoro/", "ort/"];

function ttsSubsetFiles(files: ModelFile[], voice: string): ModelFile[] {
    const voiceName = voiceArtifact(voice).name;
    return files.filter((f) => TTS_SUBSET_PREFIXES.some((p) => f.path.startsWith(p)) || f.path === voiceName);
}

let liveWorker: Worker | null = null;
let liveKey: string = "";

export async function synthesizeEmbeddedTts(
    text: string,
    voice: string,
    install: EmbeddedInstall,
): Promise<AudioBytes> {
    const subset = ttsSubsetFiles(install.files, voice);
    const ttsDeclared = EMBEDDED_ARTIFACTS
        .filter((a) => TTS_SUBSET_PREFIXES.some((p) => a.name.startsWith(p)))
        .map((a) => a.name)
        .concat([voiceArtifact(voice).name]);
    const present = subset.map((f) => f.path);
    const missing = ttsDeclared.filter((n) => present.indexOf(n) < 0);
    if (missing.length > 0) {
        throw new Error("embedded tts: vendored model missing — " + missing.join(", "));
    }
    let worker: Worker;
    if (liveWorker !== null && liveKey === voice) {
        worker = liveWorker;
    } else {
        worker = bootstrapEmbeddedWorker();
        let warm: WorkerResponse;
        try {
            warm = await askWorker(worker, packWorkerRequest("warmup", { files: subset, wasmPaths: install.wasmPaths }));
        } catch (e) {
            liveWorker = null;
            liveKey = "";
            throw new Error("embedded tts: worker bootstrap failed — " + String(e));
        }
        if (warm.type === "error") {
            liveWorker = null;
            liveKey = "";
            throw new Error("embedded tts: warm-up failed — " + String(warm.payload.message));
        }
        liveWorker = worker;
        liveKey = voice;
    }
    let resp: WorkerResponse;
    try {
        resp = await askWorker(worker, packWorkerRequest("synthesize", { text, voice, speed: 1, dtype: "q8" }));
    } catch (e) {
        // port dead (error event) — drop the live cache so the next call re-bootstraps
        liveWorker = null;
        liveKey = "";
        throw new Error("embedded tts: worker leg failed — " + String(e));
    }
    if (resp.type === "error") {
        liveWorker = null;
        liveKey = "";
        throw new Error("embedded tts: " + String(resp.payload.message));
    }
    return audioFromWorkerPayload(resp.payload);
}

// The probe: models present (§5 "test connection" first half). The worker warm-up half is
// browser-only and lands at the test-connection command (probeEmbeddedWorker, smoke-owed).
export function probeEmbeddedTts(voice: string, install: EmbeddedInstall): Health {
    const missing = embeddedMissing(voice, install.files);
    if (missing.length > 0) return { ok: false, detail: "models missing — " + missing.join(", ") };
    return { ok: true, detail: "models present" };
}

export function createEmbeddedTts(voice: string, install: EmbeddedInstall): TtsEngine {
    return {
        name: "embedded-tts",
        probe: () => Promise.resolve(probeEmbeddedTts(voice, install)),
        synthesize: (text: string, v: string) => synthesizeEmbeddedTts(text, v, install),
        supportsStreaming: () => false,
    };
}
