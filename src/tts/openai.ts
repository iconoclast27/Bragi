// tts/openai.ts — the OpenAI-compatible TTS adapter (§3.1). Covers Kokoro-shaped servers
// (kokoro-fastapi et al.), Speaches, LocalAI. Thin; piper.ts stays unauthored until it earns keep (G3).
import type { Health } from "../core/types";
import type { AudioBytes } from "../tts/types";

export interface TtsCandidate {
    endpoint: string; // e.g. http://localhost:8880/v1
    voice: string;
    stream?: boolean;
    model?: string; // server-specific name; "tts-1" is the shape's default
}

// Request shape split from the send (b-f04 seam).
export function buildSpeechRequest(
    c: TtsCandidate,
    text: string,
    voiceOverride?: string,
): { url: string; body: { model: string; input: string; voice: string; response_format: string; speed: number } } {
    return {
        url: `${base(c.endpoint)}/audio/speech`,
        body: {
            model: c.model ?? "tts-1",
            input: text,
            voice: voiceOverride ?? c.voice,
            response_format: "mp3",
            speed: 1,
        },
    };
}

const base = (endpoint: string): string => endpoint.replace(/\/+$/, "");

export async function synthesizeOpenAI(c: TtsCandidate, text: string, voiceOverride?: string): Promise<AudioBytes> {
    const req = buildSpeechRequest(c, text, voiceOverride);
    const res = await fetch(req.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(req.body),
    });
    if (!res.ok) throw new Error(`tts openai: ${res.status} from ${req.url}`);
    return { bytes: new Uint8Array(await res.arrayBuffer()), mime: "audio/mpeg" };
}

export async function probeTtsOpenAI(c: TtsCandidate): Promise<Health> {
    try {
        const res = await fetch(`${base(c.endpoint)}/models`, { signal: AbortSignal.timeout(4000) });
        return { ok: res.ok };
    } catch {
        return { ok: false, detail: "unreachable" };
    }
}
