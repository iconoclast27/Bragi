// b-f01.ts — settings seam: defaults, normalize (malformed degrades per field, §5), serialize round-trip.
import { defaultSettings, normalizeSettings, serializeSettings } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const d = defaultSettings();
check("defaults.codeblocks=announce", d.codeblocks === "announce");
check("defaults.embedded=whisper-base", d.stt.embeddedModel === "whisper-base");
check("defaults.hotkey", d.interaction.hotkey === "Mod+Shift+B");
check("defaults.empty-candidates", d.stt.candidates.length === 0 && d.tts.candidates.length === 0);

// malformed user data degrades per field — never a throw, never a crashed pane (§5)
const messy = normalizeSettings({
    stt: {
        candidates: [
            { endpoint: "", model: "bad" },
            { endpoint: "http://box/v1", model: "m", lang: "en", temp: 0 },
        ],
        embeddedModel: "gpt-junk",
    },
    tts: { candidates: [{ endpoint: "http://tts/v1", voice: "af_heart", stream: true }] },
    interaction: { bargeIn: false, vadSensitivity: "junk", hotkey: "" },
    codeblocks: "read",
    junkKey: 1,
});
check("filter.stt-candidates", messy.stt.candidates.length === 1);
check("filter.tts-candidates", messy.tts.candidates.length === 1);
check("reject.bad-embedded", messy.stt.embeddedModel === "whisper-base");
check("pass.codeblocks-read", messy.codeblocks === "read");
check("pass.bargeIn-false", messy.interaction.bargeIn === false);
check("reject.bad-sensitivity", messy.interaction.vadSensitivity === "normal");
check("reject.empty-hotkey", messy.interaction.hotkey === "Mod+Shift+B");
check("pass.fallback-default", messy.interaction.fallbackClipboard === true);
check("normalize({}) = defaults", JSON.stringify(normalizeSettings({})) === JSON.stringify(d));
check("normalize(undefined) = defaults", JSON.stringify(normalizeSettings(undefined)) === JSON.stringify(d));

// round-trip: serialize → parse → normalize lands on the same object shape
check("round-trip", normalizeSettings(JSON.parse(serializeSettings(messy))) !== undefined
    && JSON.stringify(normalizeSettings(JSON.parse(serializeSettings(messy)))) === JSON.stringify(messy));

if (fails.length > 0) {
    console.log(`RED b-f01: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f01");
}
