// b-f17.ts — install-time vendoring seam (§3.2, B11(b) re-anchor): presence is measured against
// the DECLARED set (names rebuilt from HF graph receipts — the old authored names never existed
// there), so the fixture derives its pins FROM EMBEDDED_ARTIFACTS, not from remembered names.
import { verifyVendoring, vendorReport, EMBEDDED_ARTIFACTS, voiceArtifact } from "../core/vendor";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("declared.non-empty", EMBEDDED_ARTIFACTS.length > 0);
check("declared.trees", ["whisper/", "kokoro/", "ort/"].every((t) => EMBEDDED_ARTIFACTS.some((a) => a.name.startsWith(t))));
const declared = EMBEDDED_ARTIFACTS.map((a) => a.name);
const full = verifyVendoring(declared);
check("verify.all-present", full.every((v) => v.present));
check("report.clean", vendorReport(full).every((line) => line.includes("present")));
// one name short ⇒ flagged, and the report row names it missing (completion guard teeth)
const oneShort = declared.slice(1);
const partial = verifyVendoring(oneShort);
check("verify.partial", partial.some((v) => !v.present));
check("report.missing", vendorReport(partial).some((line) => line.includes("missing") && line.includes(declared[0])));
// the voice seat grows the set: voices/<name>.bin, one .bin per voice (measured HF layout)
check("voice.name-shape", voiceArtifact("af_heart").name === "kokoro/voices/af_heart.bin");

if (fails.length > 0) {
    console.log(`RED b-f17: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f17");
}
