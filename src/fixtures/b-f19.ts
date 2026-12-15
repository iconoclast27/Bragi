// b-f19.ts — settings-tab seat parse (B11(a), 2026-12-14): "<endpoint> <voice> [model]" per line,
// blank/comment lines skipped, short lines dropped (isTtsCandidate will refuse them), order kept.
import { parseTtsCandidateLines, normalizeSettings } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const one = parseTtsCandidateLines("http://localhost:8880/v1 af_heart");
check("one.candidate", one.length === 1 && one[0].endpoint === "http://localhost:8880/v1" && one[0].voice === "af_heart");
check("one.no-model", one[0].model === undefined);
const two = parseTtsCandidateLines("http://a/v1 af\n# comment\n\nhttp://b/v1 am echo\nhttp://short/v1");
check("ladder.order", two.length === 2 && two[0].endpoint === "http://a/v1" && two[1].endpoint === "http://b/v1");
check("ladder.model", two[1].model === "echo");
check("ladder.thin-dropped", two.every((c) => c.voice !== undefined && c.voice !== ""));
const empty = parseTtsCandidateLines("");
check("empty", empty.length === 0);
// what survives the parse also survives normalizeSettings (the §5 guard rides end to end)
const norm = normalizeSettings({ tts: { candidates: parseTtsCandidateLines("http://a/v1 af"), embeddedVoice: "af_heart" } });
check("normalize.keeps", norm.tts.candidates.length === 1 && norm.tts.candidates[0].endpoint === "http://a/v1");

if (fails.length > 0) {
    console.log(`RED b-f19: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f19");
}
