// tts/openai.ts — the OpenAI-compatible TTS adapter (§3.1). Covers Kokoro-shaped servers
// (kokoro-fastapi et al.), Speaches, LocalAI. Thin; piper.ts stays unauthored until it earns keep (G3).
// B12 (2026-12-14): the returned mime is SNIFFED from the container bytes, never asserted — a server
// that ignores response_format and answers wav would otherwise ride a lying mime into <audio> decode.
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

// Container sniff at the surface (B12): decidable from the first bytes, no dependency.
// RIFF/WAVE, ID3/ADTS and bare MP3 frame sync, OggS, fLaC, ISO-BMFF ftyp. Unknown ⇒ the
// requested format stays the fallback — but bytes that contradict the request never ride a
// silent lie: the caller sees what the sniff says (or declared only when sniff is inconclusive).
export function sniffAudioMime(bytes: Uint8Array, declared: string): string {
    const b = bytes;
    const at = (o: number, ...sig: number[]): boolean =>
        sig.every((v, i) => (b.length >= o + sig.length) && b[o + i] === v);
    if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x41, 0x56, 0x45)) return "audio/wave"; // RIFF....WAVE
    if (at(0, 0x49, 0x44, 0x53)) return "audio/mpeg"; // ID3-tagged mp3
    if (at(0, 0x4f, 0x67, 0x67, 0x53)) return "audio/ogg"; // OggS
    if (at(0, 0x66, 0x4c, 0x61, 0x43)) return "audio/flac"; // fLaC
    if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "audio/mp4"; // ??ftyp
    if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xf8) === 0xf0) return "audio/aac"; // ADTS (LATM)
    if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "audio/mpeg"; // MP3 frame sync
    return declared;
}

export async function synthesizeOpenAI(c: TtsCandidate, text: string, voiceOverride?: string): Promise<AudioBytes> {
    const req = buildSpeechRequest(c, text, voiceOverride);
    const res = await fetch(req.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(req.body),
    });
    if (!res.ok) throw new Error(`tts openai: ${res.status} from ${req.url}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    // B12: the requested format is only the fallback — what answers decides the mime.
    return { bytes, mime: sniffAudioMime(bytes, "audio/mpeg") };
}

export async function probeTtsOpenAI(c: TtsCandidate): Promise<Health> {
    try {
        const res = await fetch(`${base(c.endpoint)}/models`, { signal: AbortSignal.timeout(4000) });
        return { ok: res.ok };
    } catch {
        return { ok: false, detail: "unreachable" };
    }
}
