// stt/embedded.ts — embedded STT floor (§3.2, Blueprint §6), REAL legs (B11(b) build-out).
// transformers.js whisper ASR in the same blob-URL worker. Fixture-decidable: manifest + throw
// paths; real transcription is smoke-owed (observable contract: non-empty text rows at the
// transcription surface from a spoken clip).
import type { AudioClip } from "../core/types";
import type { Health, TranscriptionResult } from "../core/types";
import type { SttEngine } from "./types";
import { askWorker, bootstrapEmbeddedWorker, packWorkerRequest, ModelFile } from "../core/worker";
import { verifyVendoring } from "../core/vendor";
import { EMBEDDED_ARTIFACTS } from "../core/vendor";

export interface EmbeddedSttInstall {
    files: ModelFile[];
    wasmPaths: { wasm: string; mjs: string };
}

// The whisper set the floor declares — STT-side names only (kokoro set belongs to the tts floor).
export function whisperArtifactNames(): string[] {
    return EMBEDDED_ARTIFACTS.map((a) => a.name).filter((n) => n.startsWith("whisper/") || n.startsWith("ort/"));
}

// Worker payload → TranscriptionResult (pure, shipped leg). Fixture territory supplies the
// payload; real transcription rides the wire.
export function transcriptFromWorkerPayload(payload: Record<string, unknown>): TranscriptionResult {
    if (typeof payload.text !== "string") {
        throw new Error("embedded stt: worker response unreadable — no text payload");
    }
    return { text: payload.text, engine: "embedded" };
}

export async function transcribeEmbeddedStt(
    clip: AudioClip,
    install: EmbeddedSttInstall,
): Promise<TranscriptionResult> {
    const declared = whisperArtifactNames();
    const present = install.files.map((f) => f.path);
    const missing = declared.filter((n) => !present.includes(n));
    if (missing.length > 0) {
        throw new Error("embedded stt: vendored model missing — " + missing.join(", "));
    }
    const worker = bootstrapEmbeddedWorker();
    const req = packWorkerRequest("transcribe", {
        samples: clip.samples,
        rateHz: clip.rateHz,
        files: install.files,
        wasmPaths: install.wasmPaths,
    });
    const resp = await askWorker(worker, req);
    if (resp.type === "error") throw new Error("embedded stt: " + String(resp.payload.message));
    return transcriptFromWorkerPayload(resp.payload);
}

export function probeEmbeddedStt(install: EmbeddedSttInstall): Health {
    const declared = whisperArtifactNames();
    const present = install.files.map((f) => f.path);
    const missing = declared.filter((n) => !present.includes(n));
    if (missing.length > 0) return { ok: false, detail: "models missing — " + missing.join(", ") };
    return { ok: true, detail: "models present" };
}

export function createEmbeddedStt(install: EmbeddedSttInstall): SttEngine {
    return {
        name: "embedded-stt",
        probe: () => Promise.resolve(probeEmbeddedStt(install)),
        transcribe: (clip: AudioClip) => transcribeEmbeddedStt(clip, install),
        langHint: undefined,
    };
}
