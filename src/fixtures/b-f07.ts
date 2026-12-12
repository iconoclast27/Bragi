// b-f07.ts — sanitizer: wikilink unwrap, emphasis/code-marker strip keeping contents,
// heading/table collapse, symbol map (→ "to", ~ "approximately", em-dash "dash", currency verbatim).
import { sanitizeMarkdown } from "../text/sanitize";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// wikilinks: display text wins; bare note keeps the note title
check("wikilink.display", sanitizeMarkdown("See [[Note|display]]", { codeblocks: "announce" }).includes("display"));
check("wikilink.bare", sanitizeMarkdown("See [[Note]]", { codeblocks: "announce" }).includes("Note"));

// emphasis/bold: keep contents
check("bold.keep", sanitizeMarkdown("**bold**", { codeblocks: "announce" }) === "bold");
check("italic.keep", sanitizeMarkdown("*italic*", { codeblocks: "announce" }) === "italic");
check("strike.keep", sanitizeMarkdown("~~struck~~", { codeblocks: "announce" }) === "struck");

// heading collapse
check("heading.collapse", sanitizeMarkdown("# Heading\nbody", { codeblocks: "announce" }).includes("Heading"));

// symbol map
check("symbol.arrow", sanitizeMarkdown("a → b", { codeblocks: "announce" }).includes("a to b"));
check("symbol.tilde", sanitizeMarkdown("~ 5", { codeblocks: "announce" }).includes("approximately 5"));
check("symbol.emdash", sanitizeMarkdown("a — b", { codeblocks: "announce" }).includes("a dash b"));
check("symbol.currency-verbatim", sanitizeMarkdown("$5", { codeblocks: "announce" }).includes("$5"));

// table pipes collapse pragmatically (drop the pipe rows)
check("table.collapse", !sanitizeMarkdown("| col | col |", { codeblocks: "announce" }).includes("|"));

if (fails.length > 0) {
    console.log(`RED b-f07: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f07");
}
