// b-f11.ts — worker-harness protocol (§6, Blueprint §6): postMessage in/out shapes, warm-up sign,
// WAV payload contract, real-bundle presence (B11(b) re-anchor: no more faked WASM at the seam).
import { packWorkerRequest, unpackWorkerResponse, embeddedWorkerSource, encodeWav } from "../core/worker";
import type { WorkerRequest } from "../core/worker";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("pack.synthesize", packWorkerRequest("synthesize", { text: "hi" }).type === "synthesize");
check("pack.transcribe", packWorkerRequest("transcribe", { durationS: 1 }).type === "transcribe");
check("pack.warmup", packWorkerRequest("warmup", {}).type === "warmup");
// runtime surface rejects unknown request types (the d.ts union is narrower than the wire)
const packLoose = packWorkerRequest as (type: string, payload: Record<string, unknown>) => WorkerRequest;
try { packLoose("bogus", {}); fails.push("pack.reject-bogus"); } catch { check("pack.reject-bogus", true); }
// unpack: success carries payload; error carries message; shapes reject garbage
const ok = unpackWorkerResponse({ type: "success", payload: { text: "hi" } });
check("unpack.success", ok.type === "success" && ok.payload.text === "hi");
const err = unpackWorkerResponse({ type: "error", payload: { message: "boom" } });
check("unpack.error", err.type === "error" && err.payload.message === "boom");
try { unpackWorkerResponse("not-an-object"); fails.push("unpack.reject-garbage"); } catch { check("unpack.reject-garbage", true); }
try { unpackWorkerResponse({ type: "bogus", payload: {} }); fails.push("unpack.reject-bogus"); } catch { check("unpack.reject-bogus", true); }

// the bundle is REAL: decoded worker source carries the message handler and the pinned threads
const src = embeddedWorkerSource();
check("source.present", src.length > 1000);
check("source.onmessage", src.includes("onmessage"));
check("source.numThreads-pinned", src.includes("numThreads"));
check("source.shim-closes-wire", src.includes("no manifest bytes for"));

// WAV payload contract — the shipped embedded floor's output shape (B12 sniff measures this)
const samples = new Float32Array([0, 0.5, -1, 0.25]);
const wav = encodeWav(samples, 24000);
function viewOf(bytes: Uint8Array): DataView {
    return new DataView(bytes.buffer);
}
const dv = viewOf(wav);
check("wav.magic", String.fromCharCode(wav[0], wav[1], wav[2], wav[3]) === "RIFF");
check("wav.wave", String.fromCharCode(wav[8], wav[9], wav[10], wav[11]) === "WAVE");
check("wav.fmt", String.fromCharCode(wav[12], wav[13], wav[14], wav[15]) === "fmt ");
check("wav.pcm16", dv.getUint16(20, true) === 1 && dv.getUint16(22, true) === 1 && dv.getUint16(34, true) === 16);
check("wav.rate", dv.getUint32(24, true) === 24000 && dv.getUint32(28, true) === 48000);
check("wav.riff-size", dv.getUint32(4, true) === 36 + samples.length * 2);
check("wav.data-chunk", String.fromCharCode(wav[36], wav[37], wav[38], wav[39]) === "data" && dv.getUint32(40, true) === samples.length * 2);
check("wav.samples", dv.getInt16(44, true) === 0 && dv.getInt16(46, true) === 16384 && dv.getInt16(48, true) === -32767 && dv.getInt16(50, true) === 8192);

if (fails.length > 0) {
    console.log(`RED b-f11: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f11");
}
