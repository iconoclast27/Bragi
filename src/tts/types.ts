// tts/types.ts — organ 2: speaking (§3). supportsStreaming gates the queue's first-chunk start (§6.3).
import type { Health } from "../core/types";

export interface AudioBytes {
    bytes: Uint8Array;
    mime: string; // mp3 today — Kokoro/openai shapes
}

export interface AudioChunkStream {
    next: () => Promise<AudioBytes | null>; // null ends the stream
}

export interface TtsEngine {
    name: string;
    probe: () => Promise<Health>;
    synthesize: (text: string, voice: string) => Promise<AudioBytes>;
    supportsStreaming: () => boolean;
    // present only when supportsStreaming() is true — the queue starts on the first chunk
    synthesizeStream?: (text: string, voice: string) => AudioChunkStream;
}
