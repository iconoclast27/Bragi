// b-f15.ts — embedded-STT shape (§6, M2, B11(b) re-anchor): clip→TranscriptionResult behind the
// SttEngine interface over the REAL worker contract — whisper manifest, payload decode, loud
// throws. No faked WASM: under Node the floor throws instead of fabricating text.
import { createEmbeddedStt, probeEmbeddedStt, transcribeEmbeddedStt, transcriptFromWorkerPayload, whisperArtifactNames, EmbeddedSttInstall } from "../stt/embedded";
import type { AudioClip } from "../core/types";
import type { ModelFile } from "../core/worker";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const declared = whisperArtifactNames();
check("declared.whisper-side-only", declared.length > 0 && declared.every((n) => n.startsWith("whisper/") || n.startsWith("ort/")));

const full: EmbeddedSttInstall = {
    files: declared.map((n): ModelFile => ({ path: n, bytes: new ArrayBuffer(8) })),
    wasmPaths: { wasm: "blob:fixture/wasm", mjs: "blob:fixture/mjs" },
};
const clip: AudioClip = { samples: new Float32Array(160), rateHz: 16000, durationS: 0.01 };
const engine = createEmbeddedStt(full);
check("engine.name", engine.name === "embedded-stt");
check("engine.probe", (await engine.probe()).ok === true);

// payload decode: worker text → TranscriptionResult (engine row names the floor)
const res = transcriptFromWorkerPayload({ text: "hello world" });
check("payload.text", res.text === "hello world" && res.engine === "embedded");
try { transcriptFromWorkerPayload({ nope: 1 }); fails.push("payload.reject-garbage"); } catch { check("payload.reject-garbage", true); }

// partial manifest: probe degrades loudly, transcribe throws with "missing"
const partial: EmbeddedSttInstall = { files: full.files.slice(1), wasmPaths: full.wasmPaths };
check("probe.missing.ok", probeEmbeddedStt(partial).ok === false);
try {
    await transcribeEmbeddedStt(clip, partial);
    fails.push("transcribe.throw-on-missing");
} catch (e) { check("transcribe.throw-on-missing", String(e).includes("missing")); }

// present manifest under Node: no Worker global ⇒ the floor throws; it never fabricates text
try {
    await engine.transcribe(clip);
    fails.push("no-fabrication");
} catch (e) { check("no-fabrication", String(e).includes("Worker") || String(e).includes("worker")); }

if (fails.length > 0) {
    console.log(`RED b-f15: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f15");
}
