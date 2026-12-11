// b-f02.ts — engine-resolution ladder (§3.1/§4.4): first healthy candidate wins, all-down ⇒ embedded
// floor, lazy TTL-cached health (nowMs is a seam; no sleeping in fixtures).
import { resolveSttPathway, ProbeCache } from "../settings";
import type { SttSettings } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

let probeCount = 0;
const fakeProbe = (c: { endpoint: string }): Promise<{ ok: boolean }> => {
    probeCount++;
    return Promise.resolve({ ok: !String(c.endpoint).includes("down") });
};

const stt: SttSettings = {
    candidates: [
        { endpoint: "http://down/v1", model: "a" },
        { endpoint: "http://up/v1", model: "b" },
    ],
    embeddedModel: "whisper-base",
};

const cache = new ProbeCache(45000);

// first pass: down, then up — external wins via the SECOND candidate, order respected
const r1 = await resolveSttPathway(stt, cache, 0, fakeProbe);
check("ladder.external", r1.pathway === "external");
check("ladder.second-candidate", r1.candidate?.endpoint === "http://up/v1");
check("ladder.probed-both", probeCount === 2);

// inside TTL: cached verdicts, no new probes, same verdict (§3.1 lazy health)
const r2 = await resolveSttPathway(stt, cache, 40000, fakeProbe);
check("cache.no-reprobe", probeCount === 2);
check("cache.same-verdict", r2.pathway === "external" && r2.candidate?.endpoint === "http://up/v1");

// past TTL: re-probe (§3.1 short TTL)
const r3 = await resolveSttPathway(stt, cache, 46000, fakeProbe);
check("ttl.reprobes", probeCount === 4);
check("ttl.same-verdict", r3.pathway === "external");

// all down ⇒ embedded floor, never null, never a throw (§4.4, §3.2)
const allDown: SttSettings = { candidates: [{ endpoint: "http://down1/v1", model: "a" }], embeddedModel: "whisper-tiny" };
const fresh = new ProbeCache(45000);
const r4 = await resolveSttPathway(allDown, fresh, 0, fakeProbe);
check("floor.embedded", r4.pathway === "embedded");
check("floor.no-candidate", r4.candidate === undefined);

// empty candidates (fresh install): embedded out of the box (§4.5)
const none: SttSettings = { candidates: [], embeddedModel: "whisper-base" };
const probesBefore = probeCount;
const r5 = await resolveSttPathway(none, fresh, 0, fakeProbe);
check("zero-config.embedded", r5.pathway === "embedded" && probeCount === probesBefore);

if (fails.length > 0) {
    console.log(`RED b-f02: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f02");
}
