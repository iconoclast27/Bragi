// core/worker.ts — the embedded-floor worker harness (§3.2, Blueprint §6).
// Blob-URL bootstrap: Obsidian loads plugins over its internal `app://` scheme — the classic
// `new Worker("worker.js")` path chokes. The bootstrap: `new Worker(URL.createObjectURL(src))`.
// The WASM itself is faked at the seam (b-f11) — the machine line runs CI-less CPU; real inference
// is smoke-owed, in the browser, not tsx.

// Message protocol (postMessage in/out) — the fixture-decidable shape.
// Synthesize: text (+ voice) → bytes chunk; Transcribe: clip audio → text.
export interface WorkerRequest {
    type: "synthesize" | "transcribe";
    payload: Record<string, unknown>;
}

export interface WorkerResponse {
    type: "success" | "error";
    payload: Record<string, unknown>;
}

// Pack/unpack the two sides of the protocol. Pure — fixtureable without a worker.
export function packWorkerRequest(type: "synthesize" | "transcribe", payload: Record<string, unknown>): WorkerRequest {
    if (type !== "synthesize" && type !== "transcribe") {
        throw new Error("worker: unknown request type " + type);
    }
    return { type, payload };
}

export function unpackWorkerResponse(data: unknown): WorkerResponse {
    if (typeof data !== "object" || data === null) throw new Error("worker: response must be an object");
    const d = data as Record<string, unknown>;
    if (d.type === "success" && typeof d.payload === "object") return { type: "success", payload: d.payload as Record<string, unknown> };
    if (d.type === "error") return { type: "error", payload: { message: String((d.payload as Record<string, unknown>)?.message ?? "unknown") } };
    throw new Error("worker: response shape unreadable");
}

// Blob-URL bootstrap — browser-only, smoke-owed. The classic path is DOA under `app://`.
// Pins numThreads=1 in the worker env (§3.2, §7 — no COOP/COEP).
export function embeddedWorkerSource(): string {
    return `self.numThreads = 1;
self.onmessage = (event) => {
  const req = event.data;
  self.postMessage({ type: "success", payload: { faked: true, type: req.type } });
};
`;
}

export function bootstrapEmbeddedWorker(): Worker {
    const src = new Blob([embeddedWorkerSource()], { type: "application/javascript" });
    const url = URL.createObjectURL(src);
    return new Worker(url);
}

export interface EmbeddedProbe {
    ok: boolean;
    detail?: string;
}

// The warm-up probe over a live worker — smoke-owed (browser-only).
export async function probeEmbeddedWorker(): Promise<EmbeddedProbe> {
    try {
        const worker = bootstrapEmbeddedWorker();
        const request: WorkerRequest = packWorkerRequest("synthesize", { text: "warm-up", voice: "af_heart" });
        worker.postMessage(request);
        return { ok: true, detail: "warm-up sent" };
    } catch (e) {
        return { ok: false, detail: String(e) };
    }
}
