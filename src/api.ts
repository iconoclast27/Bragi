// api.ts — the public surface, the §6.4 contract verbatim, and its assembly (M0 scope: assembly +
// capability probes; speak lands M1, requestCapture M2). Bragi never assumes who its caller is (§1).
import type {
    BragiState,
    CaptureOptions,
    EnginePathway,
    SpeechActivity,
    TranscriptionResult,
    Unsubscribe,
} from "./core/types";
import type { Settings } from "./settings";
import { Bus } from "./core/events";
import { ProbeCache, resolveSttPathway, resolveTtsPathway } from "./settings";
import { probeSttOpenAI } from "./stt/openai";
import { probeTtsOpenAI } from "./tts/openai";

export interface SpeakRequest {
    text: string;
    voice?: string;
}

export interface SpeakHandle {
    id: string;
    cancel: () => void; // consumers kill their own utterances (§6.3 priority/ownership)
}

export class NotWiredError extends Error {}

export function notWired(seam: string): NotWiredError {
    return new NotWiredError(`Bragi ${seam} not wired at M0 (speak → M1, capture → M2)`);
}

export interface BragiApi {
    onTranscription: (cb: (t: TranscriptionResult) => void) => Unsubscribe;
    requestCapture: (opts?: CaptureOptions) => Promise<TranscriptionResult>;
    onSpeechActivity: (cb: (a: SpeechActivity) => void) => Unsubscribe;
    speak: (req: SpeakRequest) => SpeakHandle;
    stopAll: () => void;
    onStateChange: (cb: (s: BragiState) => void) => Unsubscribe;
    capabilities: () => {
        stt: boolean;
        tts: boolean;
        streamingTts: boolean;
        sttPathway: "external" | "embedded" | null; // currently reachable (§6.4)
        ttsPathway: "external" | "embedded" | null;
    };
}

interface ApiInternals {
    settings: Settings;
    bus: Bus;
    cache: ProbeCache;
    now: () => number;
    pathways: EnginePathway;
    handleSeq: { n: number };
}

const internals = new WeakMap<BragiApi, ApiInternals>();

export function assembleApi(settings: Settings, now: () => number = Date.now): BragiApi {
    const bus = new Bus();
    const cache = new ProbeCache();
    const pathways: EnginePathway = { stt: null, tts: null };
    const api: BragiApi = {
        onTranscription: (cb) => bus.subscribe("transcription", (p: unknown) => cb(p as TranscriptionResult)),
        requestCapture: async (_opts) => {
            throw notWired("requestCapture");
        },
        onSpeechActivity: (cb) => bus.onSpeechActivity(cb),
        speak: (req) => {
            throw notWired("speak");
        },
        stopAll: () => {
            const it = internals.get(api);
            if (it !== undefined) it.bus.emit("state", "idle" as BragiState);
        },
        onStateChange: (cb) => bus.onStateChange(cb),
        capabilities: () => ({
            stt: true, // the embedded floor always stands under every modality (§3.2/§4.5)
            tts: true,
            streamingTts: settings.tts.candidates.some((c) => c.stream === true),
            sttPathway: pathways.stt,
            ttsPathway: pathways.tts,
        }),
    };
    internals.set(api, { settings, bus, cache, now, pathways, handleSeq: { n: 0 } });
    return api;
}

export function setState(api: BragiApi, s: BragiState): void {
    const it = internals.get(api);
    if (it === undefined) throw new Error("api: setState on a foreign object");
    it.bus.emit("state", s);
}

export async function refreshApi(
    api: BragiApi,
    sttProbe?: (c: { endpoint: string }) => Promise<{ ok: boolean }>,
    ttsProbe?: (c: { endpoint: string }) => Promise<{ ok: boolean }>,
): Promise<void> {
    const it = internals.get(api);
    if (it === undefined) throw new Error("api: refreshApi on a foreign object");
    const stt = await resolveSttPathway(
        it.settings.stt,
        it.cache,
        it.now(),
        sttProbe === undefined ? probeSttOpenAI : (c) => sttProbe(c),
    );
    const tts = await resolveTtsPathway(
        it.settings.tts,
        it.cache,
        it.now(),
        ttsProbe === undefined ? probeTtsOpenAI : (c) => ttsProbe(c),
    );
    it.pathways.stt = stt.pathway;
    it.pathways.tts = tts.pathway;
}
