// b-f03.ts — STT openai adapter seam (b-f03 of the blueprint §4): URL path, multipart fields present
// only when the candidate set them, whisper-native 16 kHz mono WAV shape. No network at this seam.
import { buildTranscriptionRequest } from "../stt/openai";
import type { AudioClip } from "../core/types";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const samples = new Float32Array([0, 0.25, -0.75, 1, -1]);
const clip: AudioClip = { samples, rateHz: 16000, durationS: samples.length / 16000 };

const c1 = { endpoint: "http://localhost:8080/v1/", model: "distil-large-v3", lang: "en", temp: 0 };
const r1 = buildTranscriptionRequest(c1, clip);
check("url.path", r1.url === "http://localhost:8080/v1/audio/transcriptions");
check("url.trailing-slash-stripped", r1.url === "http://localhost:8080/v1/audio/transcriptions");
check("fields.model", r1.fields.model === "distil-large-v3");
check("fields.language", r1.fields.language === "en");
check("fields.temperature-present", r1.fields.temperature === "0");

const c2 = { endpoint: "http://lan.box:9/v1", model: "small-int8" };
const r2 = buildTranscriptionRequest(c2, clip);
check("fields.language-absent", !("language" in r2.fields));
check("fields.temperature-absent", !("temperature" in r2.fields));
check("url.lan-endpoint", r2.url === "http://lan.box:9/v1/audio/transcriptions");

// WAV shape: RIFF/WAVE/fmt/data, 16 kHz mono 16-bit LE
const w = r1.wav;
const ascii = (o: number, n: number) => String.fromCharCode(...w.slice(o, o + n));
check("wav.magic", ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE" && ascii(12, 4) === "fmt ");
const view = new DataView(w.buffer);
check("wav.fmt-len-16", view.getUint32(16, true) === 16);
check("wav.pcm", view.getUint16(20, true) === 1);
check("wav.mono", view.getUint16(22, true) === 1);
check("wav.rate-16000", view.getUint32(24, true) === 16000);
check("wav.byterate", view.getUint32(28, true) === 32000);
check("wav.align-2", view.getUint16(32, true) === 2);
check("wav.bits-16", view.getUint16(34, true) === 16);
check("wav.data-chunk", ascii(36, 4) === "data");
check("wav.data-size", view.getUint32(40, true) === samples.length * 2);
check("wav.total-len", w.length === 44 + samples.length * 2);
check("wav.sample-0.25", view.getInt16(44 + 1 * 2, true) === 8192);
check("wav.sample-neg0.75", view.getInt16(44 + 2 * 2, true) === -24575);
check("wav.sample-1", view.getInt16(44 + 3 * 2, true) === 32767);
check("wav.sample-neg1", view.getInt16(44 + 4 * 2, true) === -32767);

if (fails.length > 0) {
    console.log(`RED b-f03: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f03");
}
