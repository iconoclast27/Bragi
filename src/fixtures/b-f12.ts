// b-f12.ts — embedded-TTS shape (§6): text→AudioBytes behind the TtsEngine interface over the
// REAL worker contract (B11(b) re-anchor): manifest presence, payload decode (WAV at the engine
// rate), loud throws. No faked WASM survives — under Node there is no Worker global, so the
// shipped floor must THROW, never fabricate a payload (the old fake-floor checks are retired).
import { createEmbeddedTts, probeEmbeddedTts, synthesizeEmbeddedTts, audioFromWorkerPayload, EmbeddedInstall } from "../tts/embedded";
import { EMBEDDED_ARTIFACTS, voiceArtifact } from "../core/vendor";
import type { ModelFile } from "../core/worker";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const voice = "af_heart";
const declared = EMBEDDED_ARTIFACTS.map((a) => a.name).concat([voiceArtifact(voice).name]);
const full: EmbeddedInstall = {
    files: declared.map((n): ModelFile => ({ path: n, bytes: new ArrayBuffer(8) })),
    wasmPaths: { wasm: "blob:fixture/wasm", mjs: "blob:fixture/mjs" },
};
const engine = createEmbeddedTts(voice, full);
check("engine.name", engine.name === "embedded-tts");
check("engine.probe", (await engine.probe()).ok === true);
check("engine.streaming", engine.supportsStreaming() === false);

// payload decode: worker samples → AudioBytes, mime audio/wav (what B12's sniff measures)
const samples = new Float32Array([0, 0.5, -1, 0.25]);
const out = audioFromWorkerPayload({ samples, samplingRate: 24000 });
check("payload.mime", out.mime === "audio/wav");
check("payload.wav", out.bytes.length === 44 + samples.length * 2);
try { audioFromWorkerPayload({ samples: "not-samples", samplingRate: 24000 }); fails.push("payload.reject-garbage"); } catch { check("payload.reject-garbage", true); }
try { audioFromWorkerPayload({ samples }); fails.push("payload.reject-no-rate"); } catch { check("payload.reject-no-rate", true); }

// probe degrades loudly on a partial manifest; synthesize throws before touching the wire
// (b-f12 re-anchored 2026-12-27 for the B11(b) slim-wire shape: the TTS leg needs the kokoro/ +
// ort/ subset, so a whisper-only gap no longer blocks it — the drop must be a TTS-tree file)
const partial: EmbeddedInstall = {
    files: full.files.filter((f) => f.path !== "kokoro/onnx/model_quantized.onnx"),
    wasmPaths: full.wasmPaths,
};
check("probe.missing.ok", probeEmbeddedTts(voice, partial).ok === false);
try {
    await synthesizeEmbeddedTts("hello", voice, partial);
    fails.push("synthesize.throw-on-missing");
} catch (e) { check("synthesize.throw-on-missing", String(e).includes("missing")); }

// present manifest under Node: no Worker global ⇒ the floor throws; it never fabricates audio
try {
    await engine.synthesize("hello", voice);
    fails.push("no-fabrication");
} catch (e) { check("no-fabrication", String(e).includes("Worker") || String(e).includes("worker")); }

if (fails.length > 0) {
    console.log(`RED b-f12: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f12");
}
