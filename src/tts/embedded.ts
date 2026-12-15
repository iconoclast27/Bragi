// tts/embedded.ts — embedded TTS floor (§3.2, Blueprint §6), REAL legs (B11(b) build-out).
// kokoro-js behind the same TtsEngine interface. The worker gets bytes via postMessage manifest
// (install files read by the main thread) and blob-URL wasmPaths for the ORT pair; the worker's
// fetch shim closes the wire. Real inference in-browser stays smoke-owed (observable contract:
// an audible RIFF-WAVE payload at the playback surface, 24 kHz PCM16 mono out of kokoro q8).
import type { AudioBytes, TtsEngine } from "./types";
import type { Health } from "../core/types";
import { askWorker, bootstrapEmbeddedWorker, encodeWav, packWorkerRequest, ModelFile } from "../core/worker";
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
export async function synthesizeEmbeddedTts(
    text: string,
    voice: string,
    install: EmbeddedInstall,
): Promise<AudioBytes> {
    const missing = embeddedMissing(voice, install.files);
    if (missing.length > 0) {
        throw new Error("embedded tts: vendored model missing — " + missing.join(", "));
    }
    const worker = bootstrapEmbeddedWorker();
    const req = packWorkerRequest("synthesize", {
        text,
        voice,
        speed: 1,
        dtype: "q8",
        files: install.files,
        wasmPaths: install.wasmPaths,
    });
    const resp = await askWorker(worker, req);
    if (resp.type === "error") throw new Error("embedded tts: " + String(resp.payload.message));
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
