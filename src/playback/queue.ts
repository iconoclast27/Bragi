// playback/queue.ts — ordered, sentence-chunked playback (§6.3). Pure seam: chunking +
// ordering + ownership live here; the audio leg + tts send live behind it.
// First chunk starts playback under streaming backends — no silent skip.

// Sentence-chunk the text into playable chunks, sentence boundaries kept.
export function chunkSentences(text: string): string[] {
    const m = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g);
    if (!m) return [];
    return m.map((s) => s.trim()).filter(Boolean);
}

export class PlaybackQueue {
    readonly id: string;
    readonly chunks: string[];
    cancelled = false;
    stopped = false;
    started = false;
    constructor(id: string, chunks: string[]) {
        this.id = id;
        this.chunks = chunkSentences(chunks.join(" "));
    }
    static firstChunk(text: string): string | null {
        const chunks = chunkSentences(text);
        return chunks[0] ?? null;
    }
    static remaining(text: string): string[] {
        return chunkSentences(text).slice(1);
    }
    // first chunk starts playback immediately — the streaming leg of §6.3
    firstChunk(): string | null {
        if (this.cancelled || this.stopped || this.started) return null;
        if (this.chunks.length === 0) return null;
        this.started = true;
        return this.chunks[0];
    }
    // remaining chunks after the first
    remaining(): string[] {
        return this.chunks.slice(1);
    }
    cancel(): void {
        this.cancelled = true;
    }
    stop(): void {
        this.stopped = true;
    }
}
