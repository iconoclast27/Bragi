// b-f17.ts — install-time vendoring seam (§3.2): models present ⇒ verified shape, missing ⇒ flagged.
import { verifyVendoring, vendorReport, EMBEDDED_ARTIFACTS } from "../core/vendor";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("artifacts.present", EMBEDDED_ARTIFACTS.length === 3);
const full = ["whisper-base-q8.onnx", "kokoro-82m-q8.onnx", "kokoro-82m-voices.json"];
const verify = verifyVendoring(full);
check("verify.all-present", verify.every((v) => v.present));
check("report.clean", vendorReport(verify)[0].includes("present"));
const partial = verifyVendoring(["whisper-base-q8.onnx"]);
check("verify.partial", partial.some((v) => !v.present));
check("report.missing", vendorReport(partial)[1].includes("missing"));

if (fails.length > 0) {
    console.log(`RED b-f17: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f17");
}
