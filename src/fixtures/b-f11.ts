// b-f11.ts — worker-harness protocol (§6, Blueprint §6): postMessage in/out shapes, faked WASM.
import { packWorkerRequest, unpackWorkerResponse, bootstrapEmbeddedWorker, embeddedWorkerSource } from "../core/worker";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("pack.synthesize", packWorkerRequest("synthesize", { text: "hi" }).type === "synthesize");
check("pack.transcribe", packWorkerRequest("transcribe", { durationS: 1 }).type === "transcribe");
// unpack: success carries payload; error carries message; shapes reject garbage
const ok = unpackWorkerResponse({ type: "success", payload: { text: "hi" } });
check("unpack.success", ok.type === "success" && ok.payload.text === "hi");
const err = unpackWorkerResponse({ type: "error", payload: { message: "boom" } });
check("unpack.error", err.type === "error" && err.payload.message === "boom");
try { unpackWorkerResponse("not-an-object"); fails.push("unpack.reject-garbage"); } catch { check("unpack.reject-garbage", true); }
try { unpackWorkerResponse({ type: "bogus", payload: {} }); fails.push("unpack.reject-bogus"); } catch { check("unpack.reject-bogus", true); }
// worker source exists (blob-URL bootstrap)
check("source.present", embeddedWorkerSource().includes("numThreads"));

if (fails.length > 0) {
    console.log(`RED b-f11: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f11");
}
