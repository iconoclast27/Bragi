// stt/embedded.ts — embedded STT floor (§3.2, Blueprint §6). transformers.js ASR behind the SttEngine.
// Seam: clip→TranscriptionResult with the vendored whisper-base q8 in `models/`. Fixture-decidable;
// real inference is smoke-owed in-browser.
import type { AudioClip, Health, TranscriptionResult } from "../core/types";
import type { SttEngine } from "./types";
import { packWorkerRequest, unpackWorkerResponse } from "../core/worker";
import { verifyVendoring } from "../core/vendor";

// Fixture-decidable clip→TranscriptionResult shape, faked at the seam.
export function transcribeEmbeddedStt(
    clip: AudioClip,
    presentNames: string[],
): TranscriptionResult {
    const verification = verifyVendoring(presentNames);
    const missing = verification.filter((v) => !v.present);
    if (missing.length > 0) {
        throw new Error("embedded stt: vendored model missing — " + missing.map((v) => v.name).join(", "));
    }
    const req = packWorkerRequest("transcribe", { durationS: clip.durationS, rateHz: clip.rateHz });
    const resp = unpackWorkerResponse({ type: "success", payload: { text: "", req: req } });
    return { text: "", engine: "embedded" };
}

// Probe: whisper models present — fake here, smoke-owed in-browser.
export function probeEmbeddedStt(presentNames: string[]): Health {
    const verification = verifyVendoring(presentNames);
    const missing = verification.filter((v) => !v.present);
    if (missing.length > 0) return { ok: false, detail: "models missing — " + missing.map((v) => v.name).join(", ") };
    return { ok: true, detail: "models present" };
}

export function createEmbeddedStt(presentNames: string[]): SttEngine {
    return {
        name: "embedded-stt",
        probe: () => Promise.resolve(probeEmbeddedStt(presentNames)),
        transcribe: (clip: AudioClip) => Promise.resolve(transcribeEmbeddedStt(clip, presentNames)),
        langHint: undefined,
    };
}
