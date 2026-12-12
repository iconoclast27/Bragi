// b-f15.ts — embedded-STT shape (§6, M2): clip→TranscriptionResult behind the SttEngine interface.
import { createEmbeddedStt, probeEmbeddedStt, transcribeEmbeddedStt } from "../stt/embedded";
import type { AudioClip } from "../core/types";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const full = ["whisper-base-q8.onnx", "kokoro-82m-q8.onnx", "kokoro-82m-voices.json"];
const clip: AudioClip = { samples: new Float32Array(160), rateHz: 16000, durationS: 0.01 };
const engine = createEmbeddedStt(full);
check("engine.name", engine.name === "embedded-stt");
check("engine.probe", (await engine.probe()).ok === true);
const out = await engine.transcribe(clip);
check("engine.result.engine", out.engine === "embedded");
check("engine.result.text", typeof out.text === "string");
try { await engine.transcribe(clip); // (await above; re-assert)
} catch { fails.push("engine.transcribe-threw"); }
const partial = ["kokoro-82m-q8.onnx"];
check("probe.missing.ok", (await createEmbeddedStt(partial).probe()).ok === false);
// transcribe throws loudly on missing models
try {
    await createEmbeddedStt(partial).transcribe(clip);
    fails.push("engine.throw-on-missing");
} catch (e) { check("engine.throw-on-missing", String(e).includes("missing")); }

if (fails.length > 0) {
    console.log(`RED b-f15: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f15");
}
