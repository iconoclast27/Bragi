// b-f17.ts — install-time vendoring seam (re-anchored at this number 2026-12-28 for the B16 packet):
// presence guards kept, plus the CONTENT-pin shape — EXPECTED_SIZES raw receipts (HEAD 2026-12-28,
// cross-checked byte-for-byte against the smoke-vault vendor dir) + magic receipts per class. The
// fixture mirrors what ensureModels reads (fake bytes, pinned sizes + magic) and drives the SHIPPED
// isAssetIntact — corrupt (wrong size or wrong magic) must go SUSPECT, never pass.
import { verifyVendoring, vendorReport, EMBEDDED_ARTIFACTS, voiceArtifact, EXPECTED_SIZES, isAssetIntact } from "../core/vendor";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("declared.non-empty", EMBEDDED_ARTIFACTS.length > 0);
check("declared.trees", ["whisper/", "kokoro/", "ort/"].every((t) => EMBEDDED_ARTIFACTS.some((a) => a.name.startsWith(t))));
const declared = EMBEDDED_ARTIFACTS.map((a) => a.name);
// pins cover the declared set — every declared asset is verifiable, none is presence-blind.
check("pins.cover-declared", declared.every((n) => EXPECTED_SIZES[n] !== undefined));
check("pins.voice-default", EXPECTED_SIZES[voiceArtifact("af_heart").name] === 522_240);

// Fake intact bytes per class: pinned size + magic receipts (offsets measured 2026-12-28).
const put = (b: Uint8Array, off: number, s: string) => { const d = new TextEncoder().encode(s); for (let i = 0; i < d.length; i++) b[off + i] = d[i]; };
const makeIntact = (name: string): Uint8Array => {
  const b = new Uint8Array(EXPECTED_SIZES[name]);
  if (name.endsWith(".wasm")) { const m = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]; for (let i = 0; i < 8; i++) b[i] = m[i]; }
  else if (name.endsWith(".onnx")) { b[0] = 0x08; b[1] = name.startsWith("whisper/") ? 0x07 : 0x09; b[2] = 0x12; b[3] = 0x0d; put(b, 4, "onnx.quantiza"); }
  else if (name.endsWith(".json")) b[0] = 0x7b;
  else if (name.endsWith(".mjs")) put(b, 0, "var ortWasmT");
  else if (name.endsWith(".txt")) put(b, 0, "#version");
  return b;
};
check("intact.all-declared", declared.every((n) => isAssetIntact(n, makeIntact(n))));

// corrupt shapes must be SUSPECT — wrong size (pin ± 1), right size wrong magic, empty.
check("suspect.size-drift", !isAssetIntact("whisper/config.json", new Uint8Array(2_244)));
check("suspect.empty", !isAssetIntact("ort/ort-wasm-simd-threaded.jsep.wasm", new Uint8Array(0)));
const wasmWrongMagic = makeIntact("ort/ort-wasm-simd-threaded.jsep.wasm"); wasmWrongMagic[1] = 0xff;
check("suspect.magic-only", !isAssetIntact("ort/ort-wasm-simd-threaded.jsep.wasm", wasmWrongMagic));
const onnxProducerDrift = makeIntact("kokoro/onnx/model_quantized.onnx"); onnxProducerDrift[4] = 0x62;
check("suspect.onnx-producer", !isAssetIntact("kokoro/onnx/model_quantized.onnx", onnxProducerDrift));

// voices: pinned af_heart by size; unpinned voice degrades to the plausible range, never a pass on empty.
check("voice.pinned-intact", isAssetIntact("kokoro/voices/af_heart.bin", new Uint8Array(522_240)));
check("voice.pinned-drift", !isAssetIntact("kokoro/voices/af_heart.bin", new Uint8Array(522_239)));
check("voice.unpinned-range", isAssetIntact(voiceArtifact("af_sky").name, new Uint8Array(500_000)));
check("voice.unpinned-empty", !isAssetIntact(voiceArtifact("af_sky").name, new Uint8Array(0)));

const full = verifyVendoring(declared);
check("verify.all-present", full.every((v) => v.present));
check("report.clean", vendorReport(full).every((line) => line.includes("present")));
const oneShort = declared.slice(1);
const partial = verifyVendoring(oneShort);
check("verify.partial", partial.some((v) => !v.present));
check("report.missing", vendorReport(partial).some((line) => line.includes("missing") && line.includes(declared[0])));

if (fails.length > 0) {
    console.log(`RED b-f17: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f17");
}
export {};
