// core/trace.ts — verbose trace fold-in (B9, 2026-12-13): life signs on the load path,
// the install-time vendoring seam, and the runtime call legs. One terse line per beat —
// a sign, not a log. No flooding: bounded call sites, short detail strings.

export function trace(area: string, beat: string): string {
    const line = `[bragi-trace] ${area}: ${beat}`;
    console.log(line);
    return line;
}
