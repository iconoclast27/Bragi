# Docket — Bragi (what is open and ruled; rows B1–B7)

This repo's docket. Rulings live in the ruling document — `docs/Bragi — Speech Services Design Doc.md`
(§6.2 body policy, §10 conformed face, Appendix B dated acts) — rows point, they do not restate.

- **B1 — Code-block policy: RULED 2026-12-11.** Design §6.2 carries the switch in design prose; the
  verbatim word is the Appendix B dated act. Off arm announces; no silent skip.
- **B2 — Fixture prefix `b-fNN`: ACCEPTED (Proceed act 2026-12-11).** Chain of record =
  `package.json` `"fixtures"` script — read it, never recall it. 6 entries at M0.
- **B3 — M0 packet: LANDED 2026-12-11.** Machine line measured: typecheck exit 0, chain b-f01–b-f06
  6 × GREEN exit 0, committed tree. Landed: `core/types`+`core/events`, `stt/types`+`stt/openai`,
  `tts/types`+`tts/openai`, `settings` (schema, defaults, TTL health, resolution ladder,
  test-connection), `api` (the §6.4 contract verbatim, assembly, capability probes), `main`
  (load wiring, `test-connection` command, no capture path — b-f06 guard), `manifest.json`
  (`isDesktopOnly: true`). Pins were the carrier (`docs/AGENTS/Blueprint — Bragi.md` §4) — mine, delete.
- **B4 — `piper.ts` / `whispercpp.ts`: DEFERRED.** Not authored until a candidate earns the extras
  (design §3.1); Dan's word owed if wanted.
- **B5 — Continuous mode (M4): DEFERRED DELIBERATELY.** Active-mic indicator designed *before* the
  milestone earns its ruling (design §9, §10.5).
- **B6 — Release line: PENDING discipline.** A green machine line today authorizes a test release
  (`X.Y.Z-test.N` + tag + release + assets `main.js` `manifest.json` `versions.json` `styles.css`);
  the act awaits Dan's word. `main.js` stays untouched until a release act rebuilds it.
- **B7 — M1 (read aloud): OPEN next.** Sanitizer carries B1's switch (`read` | `announce`, announce
  literal pinned by the design); queue sentence-chunked; commands read-selection / read-note / stop.
  No mic, no permissions (design §9 M1).
