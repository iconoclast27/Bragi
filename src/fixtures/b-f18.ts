// b-f18.ts — mime sniff at the TTS surface (B12, 2026-12-14): containers are decidable from
// magic bytes; an asserted mime that contradicts the bytes is the machine-line lie.
import { sniffAudioMime } from "../tts/openai";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45, 1, 2]);
check("wav", sniffAudioMime(wav, "audio/mpeg") === "audio/wave");
const id3 = new Uint8Array([0x49, 0x44, 0x53, 0x04, 0, 0, 0, 0, 0, 0, 0x80, 0, 0x41]);
check("id3-mp3", sniffAudioMime(id3, "audio/mpeg") === "audio/mpeg");
const frame = new Uint8Array([0xff, 0xfb, 0x10, 0x20, 0x30]);
check("mp3-frame", sniffAudioMime(frame, "audio/mpeg") === "audio/mpeg");
const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0]);
check("ogg", sniffAudioMime(ogg, "audio/mpeg") === "audio/ogg");
const flac = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0, 0, 0, 0x24]);
check("flac", sniffAudioMime(flac, "audio/mpeg") === "audio/flac");
const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]);
check("mp4", sniffAudioMime(mp4, "audio/mpeg") === "audio/mp4");
const adts = new Uint8Array([0xff, 0xf1, 0x20, 0x30, 0x40, 0x50]);
check("adts", sniffAudioMime(adts, "audio/mpeg") === "audio/aac");
// inconclusive ⇒ the declared fallback survives (raw/puffered bytes carry no magic)
const unknown = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05]);
check("fallback", sniffAudioMime(unknown, "audio/mpeg") === "audio/mpeg");
// short buffers must not read past the end
check("short", sniffAudioMime(new Uint8Array([0x52]), "audio/mpeg") === "audio/mpeg");

if (fails.length > 0) {
    console.log(`RED b-f18: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f18");
}
