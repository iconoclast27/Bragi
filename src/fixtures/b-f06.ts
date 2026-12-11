// b-f06.ts — no-mic-at-load guard (invariant §4.2: the mic is touched only on first capture invocation,
// never at load; a read-aloud-only user never sees a permission dialog).
// FIRST-GREEN JUSTIFICATION (fixture law): M0 has no capture module at all — this seam can only assert
// absence today. It is a tripwire authored now so that when capture lands at M2, drift that reaches
// getUserMedia at load fails here. The guard earns its red against a violation it can name.
import { readdir, readFile } from "node:fs/promises";

const fails: string[] = [];

async function listTs(dir: string): Promise<string[]> {
    let out: string[] = [];
    for (const ent of await readdir(dir, { withFileTypes: true })) {
        const p = `${dir}/${ent.name}`;
        if (ent.isDirectory()) {
            if (ent.name === "node_modules" || ent.name === "fixtures") continue;
            out = [...out, ...await listTs(p)];
        } else if (ent.name.endsWith(".ts")) {
            out = [...out, p];
        }
    }
    return out;
}

const files = await listTs("src");

// getUserMedia may only ever live in core/capture — which does not exist until M2
for (const f of files) {
    const body = (await readFile(f)).toString();
    if (body.includes("getUserMedia")) {
        fails.push(`getUserMedia outside core/capture: ${f}`);
    }
}

// at load, no capture path may be reachable: in M0 the module itself is absent (§4.2, §2 tree)
let hasCaptureDir = false;
try {
    await readdir("src/core/capture");
    hasCaptureDir = true;
} catch {
    hasCaptureDir = false;
}
if (hasCaptureDir) {
    fails.push("core/capture exists before M2 — guard cannot vouch for its load graph yet");
}

if (fails.length > 0) {
    console.log(`RED b-f06: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f06");
}
