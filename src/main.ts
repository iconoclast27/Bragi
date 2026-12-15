import { Plugin, Notice, Component, PluginSettingTab, Setting, MarkdownView, MarkdownFileInfo, Editor, TFile, App } from "obsidian";
import type { BragiApi } from "./api";
import type { Settings } from "./settings";
import { normalizeSettings, testConnections, resolveTtsPathway, parseTtsCandidateLines, ProbeCache } from "./settings";
import { assembleApi, refreshApi } from "./api";
import { sanitizeMarkdown } from "./text/sanitize";
import { synthesizeOpenAI } from "./tts/openai";
import type { TtsCandidate } from "./tts/openai";
import { createEmbeddedTts } from "./tts/embedded";
import type { EmbeddedInstall } from "./tts/embedded";
import { EMBEDDED_ARTIFACTS } from "./core/vendor";
import { voiceArtifact } from "./core/vendor";
import { verifyVendoring, vendorReport } from "./core/vendor";
import { trace } from "./core/trace";
import type { ModelFile } from "./core/worker";

// M1: read-aloud spine — settings load (normalized, §5), capability probes at load (§3.1),
// codeblocks switch (§6.2, RULED), read-selection / read-note / stop-speaking (§9 M1).
// TTS send + playback are runtime legs — in place, degrade loudly if server down (§6.3).
export default class Bragi extends Plugin {
    api: BragiApi | null = null;
    activeAudio: HTMLAudioElement | null = null;
    activeAudioUrl: string | null = null;
    install: EmbeddedInstall | null = null;
    installVoice: string = "";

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
                    const install = await this.getInstall((this.settings as Settings).tts.embeddedVoice);
                    const lines = await testConnections(this.settings as Settings, Date.now(), install);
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
        const selection = view.editor.getSelection();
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
                const voice = (this.settings as Settings).tts.embeddedVoice;
                const install = await this.getInstall(voice);
                const engine = createEmbeddedTts(voice, install);
                try {
                    const audio = await engine.synthesize(text, voice);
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
    // install-time vendoring (§3.2): presence is MEASURED at models/, missing artifacts download
    // through this hook, failures are loud (vendored-assets law: whole declared set, notice, no
    // silent skip). The ORT pair rides the same set — code asset, install-time like the weights.
    async ensureModels(): Promise<void> {
        const adapter = this.app.vault.adapter;
        const pluginDir = `${this.app.vault.configDir}/plugins/${this.manifest.id}`;
        const modelsDir = `${pluginDir}/models`;
        // B14 (vendor folder territory before writes): folder beats precede every write,
        // adapter mkdir inside try/catch — the declared shape stays honest; mkdir tolerates an
        // existing folder (no throw on a present dir). Level order the writes need:
        // plugin dir → models → models/whisper/models/kokoro/models/ort → models/kokoro/onnx.
        for (const dir of [pluginDir, modelsDir, `${modelsDir}/whisper`, `${modelsDir}/kokoro`, `${modelsDir}/ort`, `${modelsDir}/kokoro/onnx`]) {
            try { await adapter.mkdir(dir); } catch { /* existing dir — tolerate */ }
        }
        for (const a of EMBEDDED_ARTIFACTS) {
            const path = `${modelsDir}/${a.name}`;
            try {
                if (await adapter.exists(path)) continue;
                const resp = await fetch(a.url);
                const bytes = await resp.arrayBuffer();
                await adapter.writeBinary(path, bytes);
                new Notice("Bragi: vendored " + a.name + " (" + Math.round(a.bytes / 1_000_000) + " MB) — first-install download.");
            } catch (e) {
                new Notice("Bragi: vendoring failed for " + a.name + " — " + String(e));
                console.error("bragi vendoring:", a.name, String(e));
            }
        }
        // completion guard: re-verify the WHOLE declared set after install
        const present: string[] = [];
        for (const a of EMBEDDED_ARTIFACTS) {
            if (await adapter.exists(`${modelsDir}/${a.name}`)) present.push(a.name);
        }
        const report = vendorReport(verifyVendoring(present));
        trace("vendor", `verify seam fired (${present.length} of ${EMBEDDED_ARTIFACTS.length} declared present)`);
        for (const line of report) console.log("bragi vendoring: " + line);
    }

    // the floor's byte manifest, read once and cached (voice-selectable) — readBinary is the
    // shipped adapter surface; bytes ride to the worker via postMessage (no runtime fetch).
    async getInstall(voice: string): Promise<EmbeddedInstall> {
        if (this.installVoice === voice && this.install !== null) return this.install;
        const adapter = this.app.vault.adapter;
        const modelsDir = `${this.app.vault.configDir}/plugins/${this.manifest.id}/models`;
        const declared = EMBEDDED_ARTIFACTS.map((a) => a.name).concat([voiceArtifact(voice).name]);
        const files: ModelFile[] = [];
        let wasmUrl: { wasm: string; mjs: string } = { wasm: "", mjs: "" };
        for (const name of declared) {
            try {
                const bytes = await adapter.readBinary(`${modelsDir}/${name}`);
                files.push({ path: name, bytes });
                if (name === "ort/ort-wasm-simd-threaded.jsep.wasm") {
                    wasmUrl.wasm = URL.createObjectURL(new Blob([bytes], { type: "application/wasm" }));
                }
                if (name === "ort/ort-wasm-simd-threaded.jsep.mjs") {
                    wasmUrl.mjs = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
                }
            } catch (e) {
                trace("vendor", `read miss: ${name} — not installed yet`);
            }
        }
        this.install = { files, wasmPaths: wasmUrl };
        this.installVoice = voice;
        return this.install;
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

        // B11(a) seat: candidates are configured from the surface, not hand-typed data.json.
        // Heading row first; textarea rows render under it. Write-back goes through updateSettings
        // (normalizeSettings re-attests every field — the parse is the same seam fixtures drive).
        new Setting(containerEl).setName("TTS servers").setDesc("").setHeading();
        new Setting(containerEl)
            .setName("OpenAI-compatible endpoints")
            .setDesc("One per line: <endpoint> <voice> [model]. Tried in order; the embedded floor stands under all.")
            .addTextArea((text) => {
                text.setValue(s.tts.candidates.map((c) => [c.endpoint, c.voice, c.model ?? ""].join(" ").trim()).join("\n"));
                text.setPlaceholder("");
                text.onChange(async (v: string) => {
                    await this.plugin.updateSettings({
                        tts: { candidates: parseTtsCandidateLines(v), embeddedVoice: s.tts.embeddedVoice },
                    });
                    this.display();
                });
            });
    }
}
