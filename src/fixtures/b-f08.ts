// b-f08.ts — code-block seam, both arms (RULED 2026-12-11, Appendix B):
// read = block contents read aloud; announce = literal "code block skipped".
import { sanitizeMarkdown } from "../text/sanitize";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const fenced = "Here is an example:\n```\nconst x = 1;\n```\nBack to text.";

check("arm.read", sanitizeMarkdown(fenced, { codeblocks: "read" }).includes("const x = 1"));
check("arm.announce", sanitizeMarkdown(fenced, { codeblocks: "announce" }).includes("code block skipped"));
check("arm.announce-not-read", !sanitizeMarkdown(fenced, { codeblocks: "announce" }).includes("const x"));
// inline `code` still keeps contents in both arms (code-marker strip)
check("inline.keep-read", sanitizeMarkdown("inline `code`", { codeblocks: "read" }).includes("code"));
check("inline.keep-announce", sanitizeMarkdown("inline `code`", { codeblocks: "announce" }).includes("code"));

if (fails.length > 0) {
    console.log(`RED b-f08: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f08");
}
