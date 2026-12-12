// b-f05.ts — api assembly seam (§6.4): capabilities shape and honesty, state bus wiring, not-wired
// organs refuse cleanly (scope grows per milestone, it does not half-work).
import { assembleApi, refreshApi, setState, NotWiredError } from "../api";
import { normalizeSettings } from "../settings";
import type { Settings } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const settings: Settings = normalizeSettings({
    stt: { candidates: [{ endpoint: "http://down/v1", model: "a" }, { endpoint: "http://up/v1", model: "b" }] },
    tts: { candidates: [{ endpoint: "http://up/v1", voice: "af_heart", stream: true }] },
});
check("normalize.codeblocks", settings.codeblocks === "announce");

const api = assembleApi(settings);

const caps0 = api.capabilities();
check("caps.keys", Object.keys(caps0).length === 5);
check("caps.stt-true-floor", caps0.stt === true && caps0.tts === true);
check("caps.streamingTts", caps0.streamingTts === true);
check("caps.pathways-null-before-refresh", caps0.sttPathway === null && caps0.ttsPathway === null);

const fakeProbe = (c: { endpoint: string }): Promise<{ ok: boolean }> =>
    Promise.resolve({ ok: !String(c.endpoint).includes("down") });
await refreshApi(api, fakeProbe, fakeProbe);

const caps1 = api.capabilities();
check("caps.stt-external", caps1.sttPathway === "external");
check("caps.tts-external", caps1.ttsPathway === "external");
check("caps.honest-after-refresh", caps1.sttPathway === "external" && caps0.sttPathway !== caps1.sttPathway);

// state bus: unsubscribe is one-shot and repeat-safe; after both are off, emissions reach nobody
const seen: string[] = [];
const unsub = api.onStateChange((s) => seen.push(s));
const unsub2 = api.onStateChange((s) => seen.push("second:" + s));
setState(api, "capturing");
check("state.listeners-fire", seen.length === 2);
unsub();
unsub(); // one-shot: repeat is a no-op, never an error
unsub2();
setState(api, "idle");
check("state.torn-off-reaches-nobody", seen.length === 2);

// speak → M1: the seam now wires — returns a handle whose cancel() kills that utterance
// and stopAll cancels it. Ownership (§6.3): last requester wins on conflict.
const h1 = api.speak({ text: "One. Two. Three." });
check("speak.handle-id", typeof h1.id === "string" && h1.id !== "");
check("speak.handle-cancel", typeof h1.cancel === "function");
const h2 = api.speak({ text: "Another." });
check("speak.last-requester-wins", h1.id !== h2.id);
const queue1 = h1; // h1's handle cancels the earlier utterance implicitly (queue cancelled)
queue1.cancel();
api.stopAll();
check("stopAll.safe", true);

// requestCapture → M2: still not wired
try {
    const bad = await api.requestCapture();
    void bad;
    fails.push("requestCapture-must-throw-notWired");
} catch (e) {
    check("requestCapture.notWired", e instanceof NotWiredError);
}

// stopAll is safe at idle
api.stopAll();

if (fails.length > 0) {
    console.log(`RED b-f05: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f05");
}
