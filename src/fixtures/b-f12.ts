// b-f12.ts — embedded-TTS shape (§6): text→AudioBytes behind the TtsEngine interface, faked WASM.
import { createEmbeddedTts, probeEmbeddedTts, synthesizeEmbeddedTts } from "../tts/embedded";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const full = ["whisper-base-q8.onnx", "kokoro-82m-q8.onnx", "kokoro-82m-voices.json"];
const engine = createEmbeddedTts(full);
check("engine.name", engine.name === "embedded-tts");
check("engine.probe", (await engine.probe()).ok === true);
check("engine.streaming", engine.supportsStreaming() === false);
const out = await engine.synthesize("hello", "af_heart");
check("engine.synthesize-mime", out.mime === "audio/mpeg");
check("engine.synthesize-bytes", out.bytes.length > 0);
// synthesize must not throw on a present-models fixture
try {
    await engine.synthesize("hello", "af_heart");
    // (await already happened above; this is a re-assert of the same call shape)
} catch { fails.push("engine.synthesize-threw-wrongly"); }
// probe degrades loudly on missing models
const partial = ["kokoro-82m-q8.onnx"];
check("probe.missing.ok", (await createEmbeddedTts(partial).probe()).ok === false);

if (fails.length > 0) {
    console.log(`RED b-f12: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f12");
}
