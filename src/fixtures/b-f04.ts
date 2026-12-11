// b-f04.ts — TTS openai adapter seam: URL path, JSON body shape, voice override precedence,
// model default "tts-1" unless the candidate names one (covers Kokoro-shaped servers, §3.1).
import { buildSpeechRequest } from "../tts/openai";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const c1 = { endpoint: "http://localhost:8880/v1", voice: "af_heart", stream: true };
const r1 = buildSpeechRequest(c1, "Hello, vault.");
check("url.path", r1.url === "http://localhost:8880/v1/audio/speech");
check("body.input", r1.body.input === "Hello, vault.");
check("body.voice", r1.body.voice === "af_heart");
check("body.model-default", r1.body.model === "tts-1");
check("body.format-mp3", r1.body.response_format === "mp3");
check("body.speed-1", r1.body.speed === 1);

const r2 = buildSpeechRequest(c1, "x", "am_alyous");
check("voice.override", r2.body.voice === "am_alyous");

const c2 = { endpoint: "http://lan.box:1/v1", voice: "af_heart", model: "kokoro" };
const r3 = buildSpeechRequest(c2, "y");
check("body.model-candidate", r3.body.model === "kokoro");
check("url.lan-endpoint", r3.url === "http://lan.box:1/v1/audio/speech");

if (fails.length > 0) {
    console.log(`RED b-f04: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f04");
}
