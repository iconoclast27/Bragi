// settings.ts — the data.json schema (§5: exactly two opinions per modality; device-agnostic;
// zero-config safe defaults §4.5). IO lives in main.ts (the harness loads raw JSON here).
import type { Health } from "./core/types";
import type { SttCandidate } from "./stt/openai";
import type { TtsCandidate } from "./tts/openai";
import { probeSttOpenAI } from "./stt/openai";
import { probeTtsOpenAI } from "./tts/openai";
import { verifyVendoring, vendorReport, EMBEDDED_ARTIFACTS } from "./core/vendor";
import { createEmbeddedTts, probeEmbeddedTts } from "./tts/embedded";
import { probeEmbeddedWorker } from "./core/worker";
import type { EmbeddedInstall } from "./tts/embedded";

export interface SttSettings {
    candidates: SttCandidate[]; // ordered, tried in order, health decides (§3.1)
    embeddedModel: "whisper-tiny" | "whisper-base" | "whisper-small"; // the floor (§3.2)
}

export interface TtsSettings {
    candidates: TtsCandidate[];
    embeddedVoice: string;
}

export interface InteractionSettings {
    mode: "ptt"; // "continuous" reserved; M4 earns its ruling before it exists
    hotkey: string;
    bargeIn: boolean;
    vadSensitivity: "low" | "normal" | "high";
    fallbackClipboard: boolean;
}

export interface Settings {
    stt: SttSettings;
    tts: TtsSettings;
    interaction: InteractionSettings;
    codeblocks: "read" | "announce"; // the §6.2 switch; off arm announces "code block skipped"
}

export function defaultSettings(): Settings {
    return {
        stt: { candidates: [], embeddedModel: "whisper-base" },
        tts: { candidates: [], embeddedVoice: "af_heart" },
        interaction: {
            mode: "ptt",
            hotkey: "Mod+Shift+B",
            bargeIn: true,
            vadSensitivity: "normal",
            fallbackClipboard: true,
        },
        codeblocks: "announce",
    };
}

// Malformed user data degrades to defaults per field — never a throw, never a crashed pane (§5).
function isSttCandidate(x: unknown): boolean {
    return (
        typeof x === "object"
        && typeof (x as SttCandidate).endpoint === "string"
        && (x as SttCandidate).endpoint !== ""
        && typeof (x as SttCandidate).model === "string"
        && (x as SttCandidate).model !== ""
    );
}

function isTtsCandidate(x: unknown): boolean {
    return (
        typeof x === "object"
        && typeof (x as TtsCandidate).endpoint === "string"
        && (x as TtsCandidate).endpoint !== ""
        && typeof (x as TtsCandidate).voice === "string"
        && (x as TtsCandidate).voice !== ""
    );
}

export function normalizeSettings(raw: unknown): Settings {
    const d = defaultSettings();
    const s = d.stt as SttSettings;
    const t = d.tts as TtsSettings;
    const i = d.interaction as InteractionSettings;
    const out: Settings = {
        stt: { candidates: s.candidates, embeddedModel: d.stt.embeddedModel },
        tts: { candidates: t.candidates, embeddedVoice: d.tts.embeddedVoice },
        interaction: {
            mode: "ptt",
            hotkey: d.interaction.hotkey,
            bargeIn: d.interaction.bargeIn,
            vadSensitivity: d.interaction.vadSensitivity,
            fallbackClipboard: d.interaction.fallbackClipboard,
        },
        codeblocks: d.codeblocks,
    };
    if (typeof raw !== "object" || raw === null) return out;
    const o = raw as Record<string, unknown>;

    const stt = o.stt;
    if (typeof stt === "object" && stt !== null) {
        const cand = (stt as SttSettings).candidates;
        if (Array.isArray(cand)) out.stt.candidates = cand.filter((c) => isSttCandidate(c)) as SttCandidate[];
        const em = (stt as SttSettings).embeddedModel;
        if (em === "whisper-tiny" || em === "whisper-base" || em === "whisper-small") {
            out.stt.embeddedModel = em;
        }
    }
    const tts = o.tts;
    if (typeof tts === "object" && tts !== null) {
        const cand = (tts as TtsSettings).candidates;
        if (Array.isArray(cand)) out.tts.candidates = cand.filter((c) => isTtsCandidate(c)) as TtsCandidate[];
        const ev = (tts as TtsSettings).embeddedVoice;
        if (typeof ev === "string" && ev !== "") out.tts.embeddedVoice = ev;
    }
    const inter = o.interaction;
    if (typeof inter === "object" && inter !== null) {
        const iIn = inter as InteractionSettings;
        if (typeof iIn.hotkey === "string" && iIn.hotkey !== "") out.interaction.hotkey = iIn.hotkey;
        if (typeof iIn.bargeIn === "boolean") out.interaction.bargeIn = iIn.bargeIn;
        if (iIn.vadSensitivity === "low" || iIn.vadSensitivity === "normal" || iIn.vadSensitivity === "high") {
            out.interaction.vadSensitivity = iIn.vadSensitivity;
        }
        if (typeof iIn.fallbackClipboard === "boolean") out.interaction.fallbackClipboard = iIn.fallbackClipboard;
        // mode stays "ptt" in v1: continuous has no schema seat until M4 is ruled
    }
    if (o.codeblocks === "read" || o.codeblocks === "announce") out.codeblocks = o.codeblocks;
    return out;
}

export function serializeSettings(s: Settings): string {
    return JSON.stringify(
        {
            stt: s.stt,
            tts: s.tts,
            interaction: s.interaction,
            codeblocks: s.codeblocks,
        },
        null,
        2,
    );
}

// Settings-tab seat (B11(a), 2026-12-14): candidates are configured from the surface, not hand-typed
// JSON. Line format: `<endpoint> [voice]` — last-writer-wins on the line, blank lines ignored.
export function parseTtsCandidateLines(raw: string): TtsCandidate[] {
    const out: TtsCandidate[] = [];
    for (const line of String(raw ?? "").split(/\r?\n/)) {
        const t = line.trim();
        if (t === "" || t.startsWith("#")) continue;
        const parts = t.split(/\s+/);
        if (parts.length < 2) continue;
        const candidate: TtsCandidate = { endpoint: parts[0], voice: parts[1] };
        if (parts.length >= 3) candidate.model = parts[2];
        out.push(candidate);
    }
    return out;
}

// Lazy health with a short TTL (§3.1): probe at load, cache the verdict ~30–60 s, never block per
// utterance. nowMs is a seam so fixtures can drive the clock without sleeping.
export class ProbeCache {
    private verdicts: Map<string, { atMs: number; health: Health }> = new Map();
    constructor(public ttlMs: number = 45000) {}

    get(key: string, nowMs: number): Health | undefined {
        const hit = this.verdicts.get(key);
        if (hit === undefined) return undefined;
        if (nowMs - hit.atMs > this.ttlMs) {
            this.verdicts.delete(key);
            return undefined;
        }
        return hit.health;
    }

    set(key: string, health: Health, nowMs: number): void {
        this.verdicts.set(key, { atMs: nowMs, health });
    }
}

export interface PathwayVerdict {
    pathway: "external" | "embedded"; // embedded is the guaranteed floor, never null (§4.4)
    candidate?: SttCandidate | TtsCandidate; // which external answered, for TranscriptionResult.endpoint
}

// first healthy candidate wins in list order; all down ⇒ embedded (§3.1 ladder).
export async function resolveSttPathway(
    stt: SttSettings,
    cache: ProbeCache,
    nowMs: number,
    probe: (c: SttCandidate) => Promise<Health> = probeSttOpenAI,
): Promise<PathwayVerdict> {
    for (const c of stt.candidates) {
        const key = `stt:${c.endpoint}`;
        const hit = cache.get(key, nowMs);
        const health = hit ?? await probe(c);
        if (hit === undefined) cache.set(key, health, nowMs);
        if (health.ok) return { pathway: "external", candidate: c };
    }
    return { pathway: "embedded" };
}

export async function resolveTtsPathway(
    tts: TtsSettings,
    cache: ProbeCache,
    nowMs: number,
    probe: (c: TtsCandidate) => Promise<Health> = probeTtsOpenAI,
): Promise<PathwayVerdict> {
    for (const c of tts.candidates) {
        const key = `tts:${c.endpoint}`;
        const hit = cache.get(key, nowMs);
        const health = hit ?? await probe(c);
        if (hit === undefined) cache.set(key, health, nowMs);
        if (health.ok) return { pathway: "external", candidate: c };
    }
    return { pathway: "embedded" };
}

// Mandatory "test connection" per engine (§5): silent misconfiguration is the #1 support headache.
export async function testConnections(s: Settings, nowMs: number, install: EmbeddedInstall = { files: [], wasmPaths: { wasm: "", mjs: "" } }): Promise<string[]> {
    const cache = new ProbeCache();
    const lines: string[] = [];
    for (const c of s.stt.candidates) {
        const h = await probeSttOpenAI(c);
        lines.push(`stt ${c.endpoint} (${c.model}) — ${h.ok ? "healthy" : "down: " + (h.detail ?? "?")}`);
    }
    for (const c of s.tts.candidates) {
        const h = await probeTtsOpenAI(c);
        lines.push(`tts ${c.endpoint} (${c.voice}) — ${h.ok ? "healthy" : "down: " + (h.detail ?? "?")}`);
    }
    // embedded floor legs: models present measured against the install manifest (never all-declared
    // laundered) + warm-up probe line. With no manifest supplied, the honest line says so.
    const present = install.files.map((f) => f.path);
    const verification = verifyVendoring(present);
    const report = vendorReport(verification);
    const ttsProbe = install.files.length === 0
        ? { ok: false, detail: "install manifest not supplied" }
        : probeEmbeddedTts(s.tts.embeddedVoice, install);
    lines.push(`embedded floor — stt ${s.stt.embeddedModel} (${report[0]}) / tts ${s.tts.embeddedVoice} (${report[1]})`);
    // the warm-up line is the REAL live leg (observability gate: presence-attested lines do not
    // grow ready shapes): bootstrap the blob worker, ask warmup, report what the port answers.
    // Browser-only — under Node (fixtures) the bootstrap fails and the line says so, honestly.
    const warm = ttsProbe.ok ? await probeEmbeddedWorker() : ttsProbe;
    lines.push(`embedded tts warm-up — ${warm.ok ? "ready" : "not ready: " + (warm.detail ?? "?")}`);
    return lines;
}
