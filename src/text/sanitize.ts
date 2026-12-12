// text/sanitize.ts — M1 sanitizer (design §6.2). Markdown → spoken text.
// Pinned ruling (2026-12-11, Appendix B): code blocks — read | announce, announce literal
// "code block skipped". Symbol map: → "to", ~ "approximately", em-dash → "dash", currency verbatim.
export interface SanitizeOptions {
    codeblocks: "read" | "announce";
}

const CODE_BLOCK_LITERAL = "code block skipped";

// Fenced blocks: ``` ... ``` or ~~~ ... ~~~. Obsidian wrapper fences (codeblocks/callouts) may
// not be code at all — the off arm announces rather than drops (§6.2).
export function sanitizeMarkdown(raw: string, opts: SanitizeOptions): string {
    let s = String(raw ?? "");

    // code blocks — RULED switch (§6.2, Appendix B): read = contents read aloud;
    // announce = literal "code block skipped". One pass, block → outcome.
    s = s.replace(/(```|~~~)\n([\s\S]*?)(```|~~~)/g, (_m, fence, contents) => {
        if (opts.codeblocks === "read") return contents.trim();
        return CODE_BLOCK_LITERAL;
    });

    // wikilinks: [[Note|display]] → display; bare [[Note]] → Note
    s = s.replace(/\[\[([^|\]\]]+)\|([^\]\]]+)\]\]/g, "$2");
    s = s.replace(/\[\[([^|\]\]]+)\]\]/g, "$1");

    // headings: "# heading" → heading contents
    s = s.replace(/^\s*#{1,6}\s*(.+)$/gm, "$1");

    // emphasis/bold/code markers — strip, keep contents (§6.2)
    s = s.replace(/\*\*([^*]+)\*\*/g, "$1");
    s = s.replace(/__([^_]+)__/g, "$1");
    s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1");
    s = s.replace(/(?<!_)_([^_]+)_(?!_)/g, "$1");
    s = s.replace(/~~([^~]+)~~/g, "$1");
    // inline code `content` — keep contents
    s = s.replace(/`([^`]+)`/g, "$1");

    // table pipes — collapse pragmatically: drop pipe rows, keep cell text
    s = s.replace(/\|([^|]+)\|/g, "$1");
    s = s.replace(/\|+/g, " ");

    // symbol map (§6.2 + Dan's currency-verbatim ruling)
    s = s.replace(/→/g, "to");
    s = s.replace(/~/g, "approximately");
    s = s.replace(/—|–/g, "dash");
    // currency symbols kept verbatim (Dan's ruling)
    // ($, €, £ survive as written)

    // leftover punctuation noise: trim runs of spaces, collapse blank lines
    s = s.replace(/\s{2,}/g, " ");
    s = s.trim();
    return s;
}
