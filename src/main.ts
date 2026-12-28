import { Plugin, Notice, Component, PluginSettingTab, Setting, MarkdownView, MarkdownFileInfo, Editor, TFile, App } from "obsidian";
import type { BragiApi } from "./api";
import type { Settings } from "./settings";
import { normalizeSettings, testConnections, resolveTtsPathway, parseTtsCandidateLines, ProbeCache } from "./settings";
import type { PathwayVerdict } from "./settings";
import { assembleApi, refreshApi } from "./api";
import { sanitizeMarkdown } from "./text/sanitize";
import { chunkSentences, PlaybackQueue } from "./playback/queue";
import { synthesizeOpenAI } from "./tts/openai";
import type { TtsCandidate } from "./tts/openai";
import { createEmbeddedTts } from "./tts/embedded";
import type { EmbeddedInstall } from "./tts/embedded";
import { EMBEDDED_ARTIFACTS } from "./core/vendor";
import { voiceArtifact } from "./core/vendor";
import { verifyVendoring, vendorReport, isAssetIntact } from "./core/vendor";
import { trace } from "./core/trace";
import type { ModelFile } from "./core/worker";

// M1: read-aloud spine — settings load (normalized, §5), capability probes at load (§3.1),
// codeblocks switch (§6.2, RULED), read-selection / read-note / stop-speaking (§9 M1).
// TTS send + playback are runtime legs — in place, degrade loudly if server down (§6.3).
export default class Bragi extends Plugin {
    api: BragiApi | null = null;
    activeAudio: HTMLAudioElement | null = null;
    activeAudioUrl: string | null = null;
    // sequential playback (B11(a) 11.3 double-fire red): the running element's completion
    // hook — playAudio awaits until onended/onerror; stopPlayback()/stopAll cancel it.
    pendingPlaybackResolve: (() => void) | null = null;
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
                    // loud at every step (11.2 red: the leg produced NO observable output — an
                    // uncaught async throw rides the console invisible; entry beat + catch fix)
                    try {
                        trace("test", "test-connection begin");
                        const install = await this.getInstall((this.settings as Settings).tts.embeddedVoice);
                        const lines = await testConnections(this.settings as Settings, Date.now(), install);
                        trace("test", `${lines.length} probe verdict lines`);
                        // the d.ts doesn't declare Notice as a Component; the runtime does accept it —
                        // community-documented addChild(new Notice(...)) pattern, cast carries that gap.
                        this.addChild(new Notice(lines.join("\n"), 15000) as unknown as Component);
                    } catch (e) {
                        trace("test", "test-connection failed — " + String(e));
                        new Notice("Bragi: test connection failed — " + String(e));
                        console.error("test connection failed:", e);
                    }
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
            // M1 §6.3 (B7): the sentence-chunked queue — first chunk starts playback immediately,
            // the remaining chunks play sequentially. No silent skip.
            const queue = new PlaybackQueue("main", chunkSentences(text));
            const first = queue.firstChunk();
            if (first === null) return;
            await this.speakChunk(first, verdict);
            for (const chunk of queue.remaining()) await this.speakChunk(chunk, verdict);
        })();
    }

    // one chunk: external candidate (real fetch) or the embedded floor (vendored bytes);
    // loud degrade per chunk.
    async speakChunk(chunk: string, verdict: PathwayVerdict): Promise<void> {
        if (verdict.pathway === "external" && verdict.candidate !== undefined) {
            try {
                const audio = await synthesizeOpenAI(verdict.candidate as { endpoint: string; voice: string }, chunk);
                await this.playAudio(audio.bytes, audio.mime);
                return;
            } catch (e) {
                new Notice("Bragi: TTS server down — voice not played.");
                console.error("tts send failed:", e);
                // external down ⇒ the vendored floor carries the chunk (§3.1 invariant 4)
                await this.embeddedChunk(chunk);
                return;
            }
        }
        await this.embeddedChunk(chunk);
    }

    async embeddedChunk(chunk: string): Promise<void> {
        const voice = (this.settings as Settings).tts.embeddedVoice;
        const install = await this.getInstall(voice);
        const engine = createEmbeddedTts(voice, install);
        try {
            const audio = await engine.synthesize(chunk, voice);
            await this.playAudio(audio.bytes, audio.mime);
        } catch (e) {
            new Notice("Bragi: embedded floor unavailable — " + String(e));
            console.error("embedded tts failed:", e);
        }
    }

    // audio leg: <audio> element over fetched bytes (§6.3). The element is the ownership record;
    // the URL is revoked at onended, or when stopPlayback()/stopAll() cancels it.
    // B11(a) 11.3 red ("both sentences read SIMULTANEOUSLY"): the Promise holds until the element
    // ENDS, so queue chunks play sequentially — first starts immediately, none overlap.
    playAudio(bytes: Uint8Array, mime: string): Promise<void> {
        return new Promise<void>((resolve) => {
            try {
                const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
                const url = URL.createObjectURL(blob);
                const audio = new Audio();
                audio.src = url;
                audio.preload = "auto";
                let finished = false;
                const finish = (): void => {
                    if (finished) return;
                    finished = true;
                    this.pendingPlaybackResolve = null;
                    resolve();
                };
                audio.onended = () => {
                    URL.revokeObjectURL(url);
                    this.activeAudio = null;
                    this.activeAudioUrl = null;
                    finish();
                };
                audio.onerror = () => {
                    URL.revokeObjectURL(url);
                    this.activeAudio = null;
                    this.activeAudioUrl = null;
                    new Notice("Bragi: playback failed — audio could not be decoded (mime: " + mime + ").");
                    finish();
                };
                this.activeAudio = audio;
                this.activeAudioUrl = url;
                this.pendingPlaybackResolve = finish;
                trace("play", `audio element start (mime=${mime})`);
                void audio.play().catch((e) => {
                    new Notice("Bragi: audio could not be played — " + String(e));
                    URL.revokeObjectURL(url);
                    this.activeAudio = null;
                    this.activeAudioUrl = null;
                    finish();
                });
            } catch (e) {
                new Notice("Bragi: playback could not be started — " + String(e));
                resolve();
            }
        });
    }

    // cancel the active utterance: stop the element + revoke the URL (§6.3 ownership).
    // The pending-playback hold is released too, so the queue can process a stop and move on.
    stopPlayback(): void {
        if (this.activeAudio !== null || this.activeAudioUrl !== null) trace("stop", "active utterance cancelled");
        if (this.pendingPlaybackResolve !== null) {
            const finish = this.pendingPlaybackResolve;
            this.pendingPlaybackResolve = null;
            finish();
        }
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
        // the declared set includes the settings-selected voice .bin (voiceArtifact)
        const voice = (this.settings as Settings).tts.embeddedVoice;
        const declared = EMBEDDED_ARTIFACTS.concat([voiceArtifact(voice)]);
        for (const dir of [pluginDir, modelsDir, `${modelsDir}/whisper`, `${modelsDir}/kokoro`, `${modelsDir}/ort`, `${modelsDir}/kokoro/onnx`, `${modelsDir}/kokoro/voices`]) {
            try { await adapter.mkdir(dir); } catch { /* existing dir — tolerate */ }
        }
        // B16 (2026-12-28 packet, mirror of HD14): present assets are read INTACT-OR-SUSPECT against
        // the content pins (EXPECTED_SIZES raw receipts + magic), never presence-only. Suspects warn
        // at detect (Notice + bounded vendor-suspect beat) and get refreshed — a corrupt asset is
        // never treated as installed.
        const suspects: string[] = [];
        for (const a of declared) {
            if (await adapter.exists(`${modelsDir}/${a.name}`)) {
                let ok = false;
                try {
                    ok = isAssetIntact(a.name, new Uint8Array(await adapter.readBinary(`${modelsDir}/${a.name}`)));
                } catch { ok = false; }
                if (!ok) suspects.push(a.name);
            }
        }
        if (suspects.length > 0) {
            trace("vendor-suspect", `${suspects.length}/${declared.length} present assets corrupt or stale — refreshing`);
            new Notice("Bragi: " + suspects.length + " vendored asset(s) corrupt or stale (detected) — refreshing: " + suspects.join(", "));
        }
        for (const a of declared) {
            const path = `${modelsDir}/${a.name}`;
            try {
                const presentAsset = await adapter.exists(path);
                if (presentAsset && !suspects.includes(a.name)) continue;
                const resp = await fetch(a.url);
                const bytes = await resp.arrayBuffer();
                await adapter.writeBinary(path, bytes);
                if (suspects.includes(a.name)) {
                    new Notice("Bragi: refreshed " + a.name + " — fresh bytes (was corrupt/stale).");
                } else {
                    new Notice("Bragi: vendored " + a.name + " (" + Math.round(a.bytes / 1_000_000) + " MB) — first-install download.");
                }
            } catch (e) {
                new Notice("Bragi: vendoring failed for " + a.name + " — " + String(e));
                console.error("bragi vendoring:", a.name, String(e));
            }
        }
        // completion guard: re-verify the WHOLE declared set against the CONTENT pins after install
        // — intact, not merely present (B16 law): a refreshed asset only counts when the fresh bytes pass.
        const intact: string[] = [];
        for (const a of declared) {
            const p = `${modelsDir}/${a.name}`;
            let ok = false;
            try {
                if (await adapter.exists(p)) ok = isAssetIntact(a.name, new Uint8Array(await adapter.readBinary(p)));
            } catch { ok = false; }
            if (ok) intact.push(a.name);
        }
        const missing = declared.filter((a) => !intact.includes(a.name)).map((a) => a.name);
        const lines = declared.map((a) => `${a.name}: ${intact.includes(a.name) ? "intact" : "missing"} (≈${Math.round(a.bytes / 1_000_000)} MB)`);
        trace("vendor", `verify seam fired (${intact.length} of ${declared.length} declared intact) — ${missing.length === 0 ? "COMPLETE" : "INCOMPLETE"}`);
        for (const line of lines) console.log("bragi vendoring: " + line);
        if (missing.length === 0) {
            new Notice("Bragi vendoring: COMPLETE — " + intact.length + " of " + declared.length + " declared intact.");
        } else {
            new Notice("Bragi vendoring: INCOMPLETE — missing: " + missing.join(", "));
        }
    }

    // Force-reinstall + revendor of SELECTED packages (settings tab "Models" section) —
    // re-fetch from the declared URL, overwrite the file, then re-verify the WHOLE declared set —
    // a loud verdict, never a hope. Corruption-safe: fresh bytes ride the same path.
    async revendor(selectedNames: string[]): Promise<void> {
        const adapter = this.app.vault.adapter;
        const pluginDir = `${this.app.vault.configDir}/plugins/${this.manifest.id}`;
        const modelsDir = `${pluginDir}/models`;
        const voice = (this.settings as Settings).tts.embeddedVoice;
        const declared = EMBEDDED_ARTIFACTS.concat([voiceArtifact(voice)]);
        for (const name of selectedNames) {
            const artifact = declared.find((a) => a.name === name);
            if (artifact === undefined) continue;
            const path = `${modelsDir}/${artifact.name}`;
            try {
                const resp = await fetch(artifact.url);
                const bytes = await resp.arrayBuffer();
                await adapter.writeBinary(path, bytes);
                new Notice("Bragi: revendored " + artifact.name + " — fresh bytes.");
            } catch (e) {
                new Notice("Bragi: revendor failed for " + artifact.name + " — " + String(e));
                console.error("bragi revendor:", artifact.name, String(e));
            }
        }
        // re-verify the WHOLE declared set after revendor — against the CONTENT pins (intact,
        // never mere presence): fresh bytes only count when they pass size + magic.
        const intact: string[] = [];
        for (const a of declared) {
            const p = `${modelsDir}/${a.name}`;
            let ok = false;
            try {
                if (await adapter.exists(p)) ok = isAssetIntact(a.name, new Uint8Array(await adapter.readBinary(p)));
            } catch { ok = false; }
            if (ok) intact.push(a.name);
        }
        const missing = declared.filter((a) => !intact.includes(a.name)).map((a) => a.name);
        const lines = declared.map((a) => `${a.name}: ${intact.includes(a.name) ? "intact" : "missing"} (≈${Math.round(a.bytes / 1_000_000)} MB)`);
        trace("vendor", `revendor verify seam fired (${intact.length} of ${declared.length} declared intact) — ${missing.length === 0 ? "COMPLETE" : "INCOMPLETE"}`);
        for (const line of lines) console.log("bragi vendoring: " + line);
        if (missing.length === 0) {
            new Notice("Bragi vendoring: COMPLETE — " + intact.length + " of " + declared.length + " declared intact.");
        } else {
            new Notice("Bragi vendoring: INCOMPLETE — missing: " + missing.join(", "));
        }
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
        // B16 (2026-12-28 packet): uninstall removal of vendor territory — the row's shape names
        // onunload (Bragi HAS the lifecycle hook, unlike the Heimdall no-hook measurement).
        // Removal is declared-set-only (adapter.remove per artifact + the settings-selected voice
        // .bin, absence tolerated), then the models/ folder recursively — never a sweep outside
        // models/. Consequence law: the next load's ensureModels completion guard re-installs the
        // whole declared set — removal is safe because install is the inverse.
        try {
            const adapter = this.app.vault.adapter;
            const pluginDir = `${this.app.vault.configDir}/plugins/${this.manifest.id}`;
            const modelsDir = `${pluginDir}/models`;
            let voice = "af_heart";
            try { voice = (this.settings as Settings).tts.embeddedVoice; } catch { /* settings already down — default declared name */ }
            const declared = EMBEDDED_ARTIFACTS.concat([voiceArtifact(voice)]);
            let removed = 0;
            for (const a of declared) {
                try { await adapter.remove(`${modelsDir}/${a.name}`); removed++; } catch { /* absent — tolerate */ }
            }
            try { await adapter.rmdir(modelsDir, true); } catch { /* already gone — tolerate */ }
            trace("unload-purge", `vendor territory removed: ${removed} declared assets + models/ dir`);
        } catch (e) {
            trace("unload-purge", `removal failed: ${String(e).slice(0, 120)}`);
        }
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

        // Models — re-vendor selected packages (force reinstall + revendor, corruption-safe).
        // Checkbox rows (toggles) per artifact; the button forces fresh bytes from the declared URL,
        // then re-verifies the WHOLE declared set with a loud verdict — never a hope.
        const selected = new Set<string>();
        const declared = EMBEDDED_ARTIFACTS.concat([voiceArtifact(s.tts.embeddedVoice)]);
        for (const a of declared) selected.add(a.name);
        new Setting(containerEl).setName("Models — re-vendor").setDesc("Force reinstall of the checked packages: fresh bytes from the declared URL, then re-verify the WHOLE declared set (COMPLETE / INCOMPLETE, loud).").setHeading();
        for (const a of declared) {
            new Setting(containerEl)
                .setName(a.name)
                .setDesc("≈" + Math.round(a.bytes / 1_000_000) + " MB")
                .addToggle((t) => {
                    t.setValue(selected.has(a.name));
                    t.onChange((v: boolean) => {
                        if (v) selected.add(a.name); else selected.delete(a.name);
                    });
                });
        }
        new Setting(containerEl)
            .setName("Re-vendor")
            .setDesc("Force reinstall: fresh bytes for the checked packages, re-verify, loud verdict.")
            .addButton((b) => b.setButtonText("Re-vendor").onClick(() => {
                void this.plugin.revendor(Array.from(selected));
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
