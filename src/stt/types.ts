// organ 1: hearing — the engine shape every STT candidate implements (§3).
import type { AudioClip, Health, TranscriptionResult } from "../core/types";

export interface SttEngine {
    name: string;
    probe: () => Promise<Health>; // lazy; TTL-cached at the settings level, not per utterance
    transcribe: (clip: AudioClip) => Promise<TranscriptionResult>;
    langHint?: string;
}
