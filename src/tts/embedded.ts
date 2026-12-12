// tts/embedded.ts — embedded TTS floor (§3.2, Blueprint §6). kokoro-js behind the same TtsEngine.
// Seam: text→AudioBytes with the vendored model in the plugin's `models/`. Fixture-decidable
// shape faked at the seam (WASM faked, like the worker protocol); real inference is smoke-owed.
import type { AudioBytes, TtsEngine } from "./types";
import type { Health } from "../core/types";
import { packWorkerRequest, unpackWorkerResponse } from "../core/worker";
import { verifyVendoring } from "../core/vendor";

export interface EmbeddedTts {
    name: string;
    probe: () => Promise<Health>;
    synthesize: (text: string, voice: string) => Promise<AudioBytes>;
    supportsStreaming: () => boolean;
}

// Fixture-decidable text→AudioBytes shape, faked at the seam: bytes from the requested text/voice,
// mime mp3 (kokoro-js output rides audio/mpeg today).
export function synthesizeEmbeddedTts(
    text: string,
    voice: string,
    presentNames: string[],
): AudioBytes {
    const verification = verifyVendoring(presentNames);
    const missing = verification.filter((v) => !v.present);
    if (missing.length > 0) {
        throw new Error("embedded tts: vendored model missing — " + missing.map((v) => v.name).join(", "));
    }
    const req = packWorkerRequest("synthesize", { text, voice });
    // faked worker response — smoke-owed in-browser
    const resp = unpackWorkerResponse({ type: "success", payload: { text, voice, req: req } });
    // fake 1-byte payload: real bytes are the smoke-owed leg
    const bytes = new Uint8Array([1, 2, 3, 4]);
    return { bytes, mime: "audio/mpeg" };
}

// The probe: models present + warm-up send — fake here, smoke-owed in-browser.
export function probeEmbeddedTts(presentNames: string[]): Health {
    const verification = verifyVendoring(presentNames);
    const missing = verification.filter((v) => !v.present);
    if (missing.length > 0) return { ok: false, detail: "models missing — " + missing.map((v) => v.name).join(", ") };
    return { ok: true, detail: "models present" };
}

export function createEmbeddedTts(presentNames: string[]): TtsEngine {
    return {
        name: "embedded-tts",
        probe: () => Promise.resolve(probeEmbeddedTts(presentNames)),
        synthesize: (text: string, voice: string) => Promise.resolve(synthesizeEmbeddedTts(text, voice, presentNames)),
        supportsStreaming: () => false,
    };
}
