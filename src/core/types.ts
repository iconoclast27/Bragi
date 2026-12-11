// Shared currency between the organs and the public API — type-only, runtime-free.
// Design law: 16 kHz mono at source (§6.1); capture/VAD/playback in-process (§4.1);
// Bragi converts word ↔ sound and holds no opinions (§4.7).

export interface AudioClip {
    samples: Float32Array;
    rateHz: number; // 16000 by law — never convert downstream
    durationS: number;
}

export interface Health {
    ok: boolean;
    detail?: string; // for the settings pane's "configured but unreachable" degradation
}

export interface SpeechActivity {
    type: "speech-start" | "speech-stop" | "interrupt";
    tMs: number; // coarse clock since load — ordering is what matters
}

export type BragiState = "idle" | "capturing" | "transcribing" | "speaking";

export interface CaptureOptions {
    target?: "note" | "clipboard";
    timeoutMs?: number;
}

export interface TranscriptionResult {
    text: string;
    engine: "external" | "embedded"; // which pathway answered — consumers degrade on this
    endpoint?: string;
    lang?: string;
}

export interface EnginePathway {
    stt: "external" | "embedded" | null; // currently reachable per modality (§6.4)
    tts: "external" | "embedded" | null;
}

export type Unsubscribe = () => void; // each on*/subscribe returns its one-shot tear-off
