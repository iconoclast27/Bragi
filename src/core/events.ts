// core/events.ts — the typed bus (§2 tree: core/events.ts). Fan-out is cheap (§6.4 note).
import type { SpeechActivity, BragiState, Unsubscribe } from "./types";

export class Bus {
    private listeners: Record<string, Set<(payload: unknown) => void>> = {};

    emit(name: string, payload: unknown): void {
        const set = this.listeners[name];
        if (!set) return;
        for (const fn of [...set]) fn(payload);
    }

    subscribe(name: string, cb: (payload: unknown) => void): Unsubscribe {
        const set = this.listeners[name] ??= new Set();
        set.add(cb);
        let live = true;
        return () => {
            if (!live) return;
            live = false;
            this.listeners[name]?.delete(cb);
        };
    }

    // Typed conveniences the organs and api both use — one bus, typed seams.
    onSpeechActivity(cb: (a: SpeechActivity) => void): Unsubscribe {
        return this.subscribe("speech-activity", (p) => cb(p as SpeechActivity));
    }

    onStateChange(cb: (s: BragiState) => void): Unsubscribe {
        return this.subscribe("state", (p) => cb(p as BragiState));
    }
}
