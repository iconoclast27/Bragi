// core/vendor.ts — install-time model vendoring (§3.2, Blueprint §6).
// Models are vendored at install time and live in `models/` — never runtime-fetched.
// The plugin ships code + seam; the real download lands through the install-time step
// (plugin install hook) and the first load; verify is fixture-decidable.

// The vendored artifacts (weights must NOT be bundled — sync law).
export interface VendoredArtifact {
    name: string;       // e.g. "whisper-base-q8.onnx"
    bytes: number;      // rough size in MB (for the report)
    url: string;        // where the install step fetches it from
}

export const EMBEDDED_ARTIFACTS: VendoredArtifact[] = [
    { name: "whisper-base-q8.onnx", bytes: 75_000_000, url: "https://huggingface.co/onnx-community/whisper-base/resolve/main/whisper-base-q8.onnx" },
    { name: "kokoro-82m-q8.onnx", bytes: 78_000_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/kokoro-82m-q8.onnx" },
    { name: "kokoro-82m-voices.json", bytes: 14_000_000, url: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices.json" },
];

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
// that are absent, reports back. Browser-only: real download lives in the install hook.
export function vendorReport(verification: VendorVerification[]): string[] {
    return verification.map((v) => `${v.name}: ${v.present ? "present" : "missing"} (≈${(v.bytesEstimated ?? 0) / 1_000_000} MB)`);
}
