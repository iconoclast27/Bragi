// core/vendor.ts — install-time model vendoring (§3.2, Blueprint §6).
// Models are vendored at install time and live in `models/` — never runtime-fetched.
// The plugin ships code + seam; the real download lands through the plugin's own first-load leg
// (ensureModels, fired unawaited from onload — there is no plugin install hook); verify is fixture-decidable.

// The vendored artifacts (weights must NOT be bundled — sync law).
export interface VendoredArtifact {
    name: string;       // e.g. "whisper-base-q8.onnx"
    bytes: number;      // rough size in MB (for the report)
    url: string;        // where the install step fetches it from
}

// The declared set — measured 2026-12-14 against the HF graph (api/models siblings): the old
// authored names (whisper-base-q8.onnx, kokoro-82m-q8.onnx, kokoro-82m-voices.json) do NOT exist
// there; these paths do. Whistle: q8 rides the *_quantized.onnx dialect; voices are ONE .bin
// per voice, so the voice the settings pick must be vendored, not a whole voices.json.
export const EMBEDDED_ARTIFACTS: VendoredArtifact[] = [
    { name: "whisper/encoder_model_quantized.onnx", bytes: 47_000_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/encoder_model_quantized.onnx" },
    { name: "whisper/decoder_model_quantized.onnx", bytes: 91_000_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/decoder_model_quantized.onnx" },
    { name: "whisper/config.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/config.json" },
    { name: "whisper/generation_config.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/generation_config.json" },
    { name: "whisper/preprocessor_config.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/preprocessor_config.json" },
    { name: "whisper/tokenizer.json", bytes: 3_000_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/tokenizer.json" },
    { name: "whisper/tokenizer_config.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/tokenizer_config.json" },
    { name: "whisper/vocab.json", bytes: 1_000_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/vocab.json" },
    { name: "whisper/merges.txt", bytes: 500_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/merges.txt" },
    { name: "whisper/normalizer.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/normalizer.json" },
    { name: "whisper/added_tokens.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/added_tokens.json" },
    { name: "whisper/special_tokens_map.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/special_tokens_map.json" },
    { name: "whisper/quantize_config.json", bytes: 3_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/quantize_config.json" },
    { name: "kokoro/config.json", bytes: 5_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/config.json" },
    { name: "kokoro/onnx/model_quantized.onnx", bytes: 82_000_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_quantized.onnx" },
    { name: "kokoro/tokenizer.json", bytes: 3_000_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/tokenizer.json" },
    { name: "kokoro/tokenizer_config.json", bytes: 3_000_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/tokenizer_config.json" },
    // ORT runtime pair — code assets, install-time like the weights (never runtime-fetched).
    // Matched pair from the pinned transformers@3.5.1 dist (URLs measured 200 2026-12-15);
    // wasmPaths blob URLs must be set before any session creation (unset = library default trap).
    { name: "ort/ort-wasm-simd-threaded.jsep.wasm", bytes: 21_600_000, url: "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/ort-wasm-simd-threaded.jsep.wasm" },
    { name: "ort/ort-wasm-simd-threaded.jsep.mjs", bytes: 45_000, url: "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/ort-wasm-simd-threaded.jsep.mjs" },
];

// Voices are per-voice .bin files (measured: voices/<name>.bin). The settings-selected voice
// grows the set at verify time — the guard must cover the WHOLE declared set (completion guard).
export function voiceArtifact(voice: string): VendoredArtifact {
    return { name: "kokoro/voices/" + voice + ".bin", bytes: 1_000_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/" + voice + ".bin" };
}

// Content pins (B16, 2026-12-28 packet — mirror of Heimdall's HD14 law): intactness is SIZE +
// MAGIC against raw receipts, never presence. HEAD receipts 2026-12-28 cross-checked byte-for-byte
// against the smoke-vault vendor dir (all 20 present sizes equal). Trap law (Heimdall HD15 addendum):
// sizes are RAW content-length at the effective URL — never a transfer size for another encoding.
export const EXPECTED_SIZES: Record<string, number> = {
    "whisper/encoder_model_quantized.onnx": 23_201_314,
    "whisper/decoder_model_quantized.onnx": 53_310_178,
    "whisper/config.json": 2_243,
    "whisper/generation_config.json": 3_832,
    "whisper/preprocessor_config.json": 339,
    "whisper/tokenizer.json": 2_480_466,
    "whisper/tokenizer_config.json": 282_682,
    "whisper/vocab.json": 1_036_584,
    "whisper/merges.txt": 493_869,
    "whisper/normalizer.json": 52_666,
    "whisper/added_tokens.json": 34_604,
    "whisper/special_tokens_map.json": 2_194,
    "whisper/quantize_config.json": 10_126,
    "kokoro/config.json": 44,
    "kokoro/onnx/model_quantized.onnx": 92_361_116,
    "kokoro/tokenizer.json": 3_497,
    "kokoro/tokenizer_config.json": 113,
    "ort/ort-wasm-simd-threaded.jsep.wasm": 21_596_019,
    "ort/ort-wasm-simd-threaded.jsep.mjs": 44_484,
    // Voice pins: measured voices only — af_heart is the settings default, HEAD 2026-12-28.
    "kokoro/voices/af_heart.bin": 522_240,
};

// Leading-bytes receipts (curl range GETs 2026-12-28): ONNX q8 pair both open 08 (07|09) 12 0d
// "onnx.quantiza…" (protobuf version + producer fields); the ORT wasm opens with the wasm magic;
// the ORT .mjs with "var ortWasmT…"; merges.txt with "#version"; JSON opens with '{'; voice .bin
// is raw float bytes — NO magic exists, its intactness is size (pinned voices) or plausible range.
export function isAssetIntact(name: string, bytes: Uint8Array): boolean {
    const pin = EXPECTED_SIZES[name];
    if (pin !== undefined && bytes.length !== pin) return false;
    if (pin === undefined) {
        // Unpinned voice .bin: name not in the receipts — degrade to a loud non-empty check, never a pass.
        if (name.startsWith("kokoro/voices/") && name.endsWith(".bin")) return bytes.length > 100_000 && bytes.length < 2_000_000;
        return false; // unpinned non-voice name: nothing declared — suspect, refresh
    }
    const at = (s: string): boolean => {
        const b = new TextDecoder().decode(bytes.subarray(0, s.length));
        return b === s;
    };
    if (name.endsWith(".wasm")) {
        const magic = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
        return magic.every((m, i) => bytes[i] === m);
    }
    if (name.endsWith(".onnx")) {
        if (!(bytes[0] === 0x08 && (bytes[1] === 0x07 || bytes[1] === 0x09) && bytes[2] === 0x12 && bytes[3] === 0x0d)) return false;
        // The producer field ("onnx.quantized…") opens at offset 4, after the protobuf tags.
        const producer = new TextDecoder().decode(bytes.subarray(4, 17));
        return producer === "onnx.quantiza";
    }
    if (name.endsWith(".json")) return bytes[0] === 0x7b; // '{'
    if (name.endsWith(".mjs")) return at("var ortWasmT");
    if (name.endsWith(".txt")) return at("#version");
    if (name.endsWith(".bin")) return true; // voice float bytes: size pin above carried the verdict
    return false;
}

// Verified-present shape — fixture-decidable. `readFromDir` is browser-only.
export interface VendorVerification {
    name: string;
    present: boolean;
    bytesEstimated?: number;
}

export function verifyVendoring(presentNames: string[]): VendorVerification[] {
    return EMBEDDED_ARTIFACTS.map((a) => ({
        name: a.name,
        present: presentNames.includes(a.name),
        bytesEstimated: a.bytes,
    }));
}

// The install-time trigger — given the plugin's `models/` dir, walks the artifacts, downloads any
// that are absent, reports back. Browser-only: the real download lives in the plugin's own first-load leg.
export function vendorReport(verification: VendorVerification[]): string[] {
    return verification.map((v) => `${v.name}: ${v.present ? "present" : "missing"} (≈${(v.bytesEstimated ?? 0) / 1_000_000} MB)`);
}
