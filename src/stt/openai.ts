// stt/openai.ts — the OpenAI-compatible STT adapter (§3.1: one adapter per modality may be all
// that is needed). whisper.cpp servers, Speaches, LocalAI, faster-whisper wrappers.
import type { AudioClip, Health, TranscriptionResult } from "../core/types";

export function base(endpoint: string): string {
    return endpoint.replace(/\/+$/, "");
}

// 16 kHz mono 16-bit little-endian WAV out. Never resamples — capture owns the source-rate law (§6.1).
export function encodeWav(clip: AudioClip): Uint8Array<ArrayBuffer> {
    const n = clip.samples.length;
    const dataSize = n * 2;
    const buf = new Uint8Array(44 + dataSize);
    const view = new DataView(buf.buffer);
    const put4 = (o: number, s: string) => {
        for (let i = 0; i < 4; i++) view.setUint8(o + i, s.charCodeAt(i));
    };
    put4(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    put4(8, "WAVE");
    put4(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, clip.rateHz, true);
    view.setUint32(28, clip.rateHz * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    put4(36, "data");
    view.setUint32(40, dataSize, true);
    for (let i = 0; i < n; i++) {
        const s = Math.max(-1, Math.min(1, clip.samples[i]));
        view.setInt16(44 + i * 2, Math.round(s * 32767), true);
    }
    return buf;
}

// Request shape split from the send so the seam is fixture-decidable without a server (b-f03).
export function buildTranscriptionRequest(
    c: SttCandidate,
    clip: AudioClip,
): { url: string; fields: Record<string, string>; wav: Uint8Array<ArrayBuffer> } {
    const fields: Record<string, string> = { model: c.model };
    if (c.lang !== undefined) fields.language = c.lang;
    if (c.temp !== undefined) fields.temperature = String(c.temp);
    return { url: `${base(c.endpoint)}/audio/transcriptions`, fields, wav: encodeWav(clip) };
}

export interface SttCandidate {
    endpoint: string; // e.g. http://localhost:8080/v1
    model: string;
    lang?: string;
    temp?: number;
}

export async function transcribeOpenAI(c: SttCandidate, clip: AudioClip): Promise<TranscriptionResult> {
    const req = buildTranscriptionRequest(c, clip);
    const form = new FormData();
    form.append("file", new Blob([req.wav]), "clip.wav");
    for (const [k, v] of Object.entries(req.fields)) form.append(k, v);
    const res = await fetch(req.url, { method: "POST", body: form });
    if (!res.ok) throw new Error(`stt openai: ${res.status} from ${req.url}`);
    const json = await res.json();
    return { text: String(json?.text ?? ""), engine: "external", endpoint: c.endpoint, lang: c.lang };
}

// Lazy health: short GET on the endpoint's models list, 4 s bound (§3.1 — TTL cache lives in settings).
export async function probeSttOpenAI(c: SttCandidate): Promise<Health> {
    try {
        const res = await fetch(`${base(c.endpoint)}/models`, { signal: AbortSignal.timeout(4000) });
        return { ok: res.ok };
    } catch {
        return { ok: false, detail: "unreachable" };
    }
}
