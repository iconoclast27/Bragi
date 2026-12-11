import { Plugin, Notice, Component } from "obsidian";
import type { BragiApi } from "./api";
import type { Settings } from "./settings";
import { normalizeSettings, testConnections } from "./settings";
import { assembleApi, refreshApi } from "./api";

// M0 spine: settings load, capability probes at load (lazy — never blocking, §3.1), test-connection
// command, api assembly. NOTHING in the capture path runs at load (§4.2): there is no capture path
// yet, and this is the invariant that keeps that true while M1/M2 grow.
export default class Bragi extends Plugin {
    api: BragiApi | null = null;

    async onload(): Promise<void> {
        const settings = normalizeSettings(this.settings);
        this.settings = settings;
        this.api = assembleApi(settings);
        // probe at plugin load, cache the verdict — fire-and-forget, load stays fast (§3.1)
        refreshApi(this.api).catch(() => {});
        this.addCommand({
            id: "test-connection",
            name: "Bragi: test connection",
            callback: () => {
                const s = this.settings as Settings;
                void (async () => {
                    const lines = await testConnections(s, Date.now());
                    // the d.ts doesn't declare Notice as a Component; the runtime does accept it —
                    // community-documented addChild(new Notice(...)) pattern, cast carries that gap.
                    this.addChild(new Notice(lines.join("\n"), 15000) as unknown as Component);
                })();
            },
        });
    }

    async onunload(): Promise<void> {
        if (this.api !== null) this.api.stopAll();
    }
}
