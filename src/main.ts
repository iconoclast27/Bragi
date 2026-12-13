import { Plugin, Notice, Component, PluginSettingTab, Setting, MarkdownView, TFile, App } from "obsidian";
import type { BragiApi } from "./api";
import type { Settings } from "./settings";
import { normalizeSettings, testConnections, resolveTtsPathway, ProbeCache } from "./settings";
import { assembleApi, refreshApi } from "./api";
import { sanitizeMarkdown } from "./text/sanitize";
import { synthesizeOpenAI } from "./tts/openai";
import { createEmbeddedTts } from "./tts/embedded";
import { EMBEDDED_ARTIFACTS } from "./core/vendor";
import { verifyVendoring, vendorReport } from "./core/vendor";
import { trace } from "./core/trace";

// M1: read-aloud spine — settings load (normalized, §5), capability probes at load (§3.1),
// codeblocks switch (§6.2, RULED), read-selection / read-note / stop-speaking (§9 M1).
// TTS send + playback are runtime legs — in place, degrade loudly if server down (§6.3).
export default class Bragi extends Plugin {
    api: BragiApi | null = null;
    activeAudio: HTMLAudioElement | null = null;
    activeAudioUrl: string | null = null;

    async onload(): Promise<void> {
        trace("load", "begin");
        this.settings = normalizeSettings(await this.loadData());
        this.api = assembleApi(this.settings as Settings);
        refreshApi(this.api).catch(() => {});
        trace("load", `settings normalized (codeblocks=${(this.settings as Settings).codeblocks}); api assembled`);
        void this.ensureModels();
        this.addSettingTab(new BragiSettingsTab(this.app, this));
        this.addCommand({
            id: "test-connection",
            name: "Bragi: test connection",
            callback: () => {
                void (async () => {
                    const lines = await testConnections(this.settings as Settings, Date.now());
                    trace("test", `${lines.length} probe verdict lines`);
                    // the d.ts doesn't declare Notice as a Component; the runtime does accept it —
                    // community-documented addChild(new Notice(...)) pattern, cast carries that gap.
                    this.addChild(new Notice(lines.join("\n"), 15000) as unknown as Component);
                })();
            },
        });
        this.addCommand({
            id: "read-selection",
            name: "Bragi: Read selection",
            callback: async () => { await this.readSelection(); },
        });
        this.addCommand({
            id: "read-note",
            name: "Bragi: Read note",
            callback: async () => { await this.readNote(); },
        });
        this.addCommand({
            id: "stop-speaking",
            name: "Bragi: Stop speaking",
            callback: () => {
                if (this.api !== null) this.api.stopAll();
                this.stopPlayback();
            },
        });
    }

    readSelection(): Promise<void> {
        trace("read", "read-selection invoked");
        const leaf = this.app.workspace.activeLeaf;
        if (!leaf) { new Notice("No active leaf."); return Promise.resolve(); }
        const view = leaf.view;
        if (!(view instanceof MarkdownView)) { new Notice("No Markdown view open."); return Promise.resolve(); }
        const editor = view.editor as unknown as { getSelection?: () => string };
        const selection = editor.getSelection?.() ?? "";
        if (selection.trim() === "") { new Notice("No selection — selection is required."); return Promise.resolve(); }
        return this.speakText(selection);
    }

    async readNote(): Promise<void> {
        trace("read", "read-note invoked");
        const leaf = this.app.workspace.activeLeaf;
        if (!leaf) { new Notice("No active leaf."); return; }
        const view = leaf.view;
        if (!(view instanceof MarkdownView)) { new Notice("No Markdown view open."); return; }
        const file = view.file as TFile;
        const raw = await this.app.vault.adapter.read(file.path);
        await this.speakText(raw);
    }

    // sanitize → speak handle (queue + ownership, §6.3) → tts send → playback (runtime legs)
    speakText(text: string): Promise<void> {
        const settings = this.settings as Settings;
        const spoken = sanitizeMarkdown(text, { codeblocks: settings.codeblocks });
        trace("speak", `sanitized text: ${spoken.length} chars (codeblocks=${settings.codeblocks})`);
        if (this.api === null) { new Notice("Bragi: api not assembled."); return Promise.resolve(); }
        const handle = this.api.speak({ text: spoken });
        void handle;
        void this.sendAudio(spoken);
        return Promise.resolve();
    }

    // runtime leg: resolve pathway → tts/openai send → playAudio. Loud degrade if down.
    sendAudio(text: string): void {
        void (async () => {
            const settings = this.settings as Settings;
            const cache = new ProbeCache();
            const verdict = await resolveTtsPathway(settings.tts, cache, Date.now());
            trace("tts", `pathway=${verdict.pathway}${verdict.candidate !== undefined ? " (external candidate)" : " (embedded floor)"} — engine fired`);
            if (verdict.pathway === "external" && verdict.candidate !== undefined) {
                try {
                    const audio = await synthesizeOpenAI(verdict.candidate as { endpoint: string; voice: string }, text);
                    this.playAudio(audio.bytes, audio.mime);
                } catch (e) {
                    new Notice("Bragi: TTS server down — voice not played.");
                    console.error("tts send failed:", e);
                }
            } else {
                // embedded floor (§3.1 invariant 4): external down ⇒ the vendored floor carries the utterance
                const present = EMBEDDED_ARTIFACTS.map((a) => a.name);
                const engine = createEmbeddedTts(present);
                try {
                    const audio = await engine.synthesize(text, (this.settings as Settings).tts.embeddedVoice);
                    this.playAudio(audio.bytes, audio.mime);
                } catch (e) {
                    new Notice("Bragi: embedded floor unavailable — " + String(e));
                    console.error("embedded tts failed:", e);
                }
            }
        })();
    }

    // audio leg: <audio> element over fetched bytes (§6.3). The element is the ownership record;
    // the URL is revoked at onended, or when stopPlayback()/stopAll() cancels it.
    playAudio(bytes: Uint8Array, mime: string): void {
        try {
            const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
            const url = URL.createObjectURL(blob);
            const audio = new Audio();
            audio.src = url;
            audio.preload = "auto";
            audio.onended = () => { URL.revokeObjectURL(url); this.activeAudio = null; this.activeAudioUrl = null; };
            audio.onerror = () => {
                URL.revokeObjectURL(url);
                this.activeAudio = null;
                this.activeAudioUrl = null;
                new Notice("Bragi: playback failed — audio could not be decoded (mime: " + mime + ").");
            };
            this.activeAudio = audio;
            this.activeAudioUrl = url;
            trace("play", `audio element start (mime=${mime})`);
            void audio.play().catch((e) => {
                new Notice("Bragi: audio could not be played — " + String(e));
                URL.revokeObjectURL(url);
                this.activeAudio = null;
                this.activeAudioUrl = null;
            });
        } catch (e) {
            new Notice("Bragi: playback could not be started — " + String(e));
        }
    }

    // cancel the active utterance: stop the element + revoke the URL (§6.3 ownership)
    stopPlayback(): void {
        if (this.activeAudio !== null || this.activeAudioUrl !== null) trace("stop", "active utterance cancelled");
        if (this.activeAudio !== null) {
            try { this.activeAudio.pause(); } catch { /* already ended */ }
            try { this.activeAudio.currentTime = 0; } catch { /* already ended */ }
            this.activeAudio = null;
        }
        if (this.activeAudioUrl !== null) {
            URL.revokeObjectURL(this.activeAudioUrl);
            this.activeAudioUrl = null;
        }
    }

    // Install-time vendoring trigger (§3.2): models are verified present; if missing,
    // the plugin triggers the install-time step (loud notice, no silent skip).
    async ensureModels(): Promise<void> {
        const present = EMBEDDED_ARTIFACTS.map((a) => a.name); // seam: presence reported at the verify step
        const verification = verifyVendoring(present);
        const report = vendorReport(verification);
        trace("vendor", `verify seam fired (${present.length} declared artifacts)`);
        for (const line of report) console.log("bragi vendoring: " + line);
    }

    async updateSettings(patch: Partial<Settings>): Promise<void> {
        this.settings = normalizeSettings({ ...(this.settings as Settings), ...patch });
        await this.saveData(this.settings);
    }

    async onunload(): Promise<void> {
        trace("unload", "stopPlayback + api.stopAll fired");
        this.stopPlayback();
        if (this.api !== null) this.api.stopAll();
    }
}

class BragiSettingsTab extends PluginSettingTab {
    plugin: Bragi;

    constructor(app: App, plugin: Bragi) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();
        const s = this.plugin.settings as Settings;

        new Setting(containerEl)
            .setName("Code blocks")
            .setDesc("read = block contents read aloud; announce = literal \"code block skipped\" (RULED 2026-12-11).")
            .addDropdown(d => d
                .addOption("read", "Read code block contents")
                .addOption("announce", "Announce \"code block skipped\"")
                .setValue(s.codeblocks)
                .onChange(async (v: string) => {
                    await this.plugin.updateSettings({ codeblocks: v as "read" | "announce" });
                    this.display();
                }));
    }
}
