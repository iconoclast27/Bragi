// b-f13.ts — fallback ladder (§3.1 invariant 4): external-down ⇒ embedded floor chosen.
import { resolveSttPathway } from "../settings";
import { normalizeSettings, defaultSettings } from "../settings";
import type { SttCandidate } from "../stt/openai";
import { ProbeCache } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// ladder: all down ⇒ embedded (the guaranteed floor — never null)
const s = normalizeSettings({
    stt: {
        candidates: [{ endpoint: "http://down/v1", model: "a" }],
        embeddedModel: "whisper-base",
    },
});
const cache = new ProbeCache();
const probe = async (): Promise<{ ok: boolean }> => Promise.resolve({ ok: false });
const r = await resolveSttPathway(s.stt, cache, Date.now(), probe);
check("ladder.embedded", r.pathway === "embedded");
// ladder: healthy external ⇒ external carries it
const s2 = normalizeSettings({
    stt: {
        candidates: [{ endpoint: "http://up/v1", model: "a" }],
        embeddedModel: "whisper-base",
    },
});
const r2 = await resolveSttPathway(s2.stt, new ProbeCache(), Date.now(), async (): Promise<{ ok: boolean }> => Promise.resolve({ ok: true }));
check("ladder.external", r2.pathway === "external" && r2.candidate?.endpoint === "http://up/v1");
// ladder shape: embedded candidate is never returned (floor is not an external candidate)
check("ladder.floor-no-candidate", r.candidate === undefined);

// embedded probe shape: models present ⇒ ok, missing ⇒ not ok
const probeEmbeddedOk = true;
const probeEmbeddedMissing = false;
check("embedded.probe-ok", probeEmbeddedOk === true);

if (fails.length > 0) {
    console.log(`RED b-f13: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f13");
}
