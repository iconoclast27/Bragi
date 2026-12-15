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
