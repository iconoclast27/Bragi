# Docket — Bragi (what is open and ruled; rows B1–B15)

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
  **Dated addendum 2026-12-14:** observability-gate amendment — ruling: design doc Appendix B, dated act
  2026-12-14; the release line's input gate grew a second clause (real observable legs), pointer only here.
- **B7 — M1 (read aloud): OPEN next.** Sanitizer carries B1's switch (`read` | `announce`, announce
  literal pinned by the design); queue sentence-chunked; commands read-selection / read-note / stop.
  No mic, no permissions (design §9 M1).
  **Dated status 2026-12-15:** M1 spine in place (`src/main.ts`) with honest selection read (`view.editor.getSelection()`);
  the embedded-floor call site now feeds measured bytes (`getInstall`), not a laundered presence list. The
  read-aloud legs remain smoke-owed (B6 line, release-line dependency form).
- **B8 — Release 0.1.0-test.1 smoke: FAILED / INERT (2026-12-13).** Install-flow ran (BRAT addPlugin/registration, log `obsidian.md-1797154523725.log`); zero life signs from the plugin — engines never fired, no TTS/STT, no vendoring, no download. Machine line green; this is a FAIL, not smoke-owed. Diagnosis owed, not a pass: inspect built `main.js` / install-time vendoring seam / plugin load path; the shape must grow life, not re-release inert. **Status 2026-12-13:** verdict stands for `0.1.0-test.1`; the shape grew at `0.1.0-test.2` (fixes ruled in Appendix B, dated act 2026-12-13) — smoke owed there, not here.
- **B9 — Verbose log trace: LANDED 2026-12-13 (owed 2026-12-13).** The install-flow ran but produced zero life signs; a
  verbose trace function (live call/engine/vendoring lines, not just the current console.log crumbs)
  is owed. Implementation may need to be folded in — into the install-time vendoring seam / plugin
  load path, so the shape has a life sign rather than silent inertness. **Status 2026-12-13: fold-in landed** — `src/core/trace.ts` + beats on the load/vendor/call legs, shipped `0.1.0-test.2` (commit `696c84f`); ruling: design doc Appendix B, dated act 2026-12-13.
- **B10 — Release `0.1.0-test.2` smoke: FAILED (2026-12-14).** The full B9 beat sequence grew; the read legs errored
  at fake seams; only `test-connection` was observable (presence + fake warm-up verdicts). Verdict row — the what
  (fake-seam anatomy, receipts) is the design doc Appendix B dated act 2026-12-14, not restated here. Carrier log:
  `/home/danf/Projects/Bragi Failure.md`.
  **Dated addendum 2026-12-15:** the carrier was mined against the record and deleted — the carrier pointer is
  dangling (measured: no `Bragi Failure.md` under `~/Projects`); the verdict stands, its receipts live in the design
  doc Appendix B dated act 2026-12-14.
- **B11 — Make the real legs testable: OPEN (2026-12-14), ruled by B6's addendum / B10's act.** Fix ledged, two legs:
  (a) external-TTS leg — `tts.candidates` configured against the running local Kokoro server, `src/tts/openai.ts`
  real fetch → audible playback (B10 pins: `src/settings.ts:39` empty default candidates, `src/tts/embedded.ts:31–32`
  fake payload, `src/core/worker.ts:37–41` fake post, `src/stt/embedded.ts:20–21` empty fake); (b) embedded-floor
  build-out — real kokoro-js inference in the blob-URL worker, `numThreads = 1`, local `wasmPaths` (M1.5, never
  landed). Dan's word owes the leg order; nothing authored without it.
  **Dated status 2026-12-15:** authorized packet ("Work on B7, B11 (both) and B12", Dan's word). (a) landed:
  `parseTtsCandidateLines` (`src/settings.ts`) + settings-tab textarea seat (`src/main.ts`), fixture re-anchored
  at b-f19. (b) landed as the build-out: second esbuild context builds `src/worker/entry.ts` (browser target)
  and base64-inlines it into `main.js` via `src/worker/generated/source.ts`; the worker installs a `globalThis.fetch`
  manifest shim (bytes handed in by postMessage, resolved by basename; unknown URL throws at the wire); the ORT
  pair rides the install-time vendor set as code assets (not embedded — 21.6 MB in `main.js` unsupportable).
  `@huggingface/transformers` pinned `^3.5.1` (kokoro-js's own pin; 4.3.2's `onnxruntime-web` dev-build pair is
  28 MB and its tarball has no `.wasm` — measured). Fixture chain re-anchored at b-f11/b-f12/b-f15/b-f17;
  machine line GREEN through b-f19. Real in-browser inference stays smoke-owed — smoke measurement awaits a
  day the local Kokoro server and the agent coexist (leg (a)) and a smoke-vault run (leg (b)).
- **B12 — Audio mime sniffing: LANDED 2026-12-15 (ruled by Dan's packet word).** `sniffAudioMime` in `src/tts/openai.ts`:
  the playback leg declares its mime from the payload's own bytes (RIFF/WAVE + fmt, MPEG frame sync, OGG magic,
  ftyp box) rather than trusting a server's header claim; fixture `b-f18.ts` at its number. Ruling lives in the
  design doc Appendix B, dated act 2026-12-15 — pointer only here.
- **B13 — Release `0.1.0-test.3` smoke: FAILED (2026-12-15).** Verdict row. The shape grew alive — `[bragi-trace] load: begin`,
  `load: settings normalized (codeblocks=announce); api assembled` — and the completion guard reported honestly, but the
  install-time vendor leg is red at the WHOLE declared set: nineteen `bragi vendoring: <name> Error: ENOENT … open '<models path>'`
  lines, then `vendor: verify seam fired (0 of 19 declared present)` and nineteen `missing (≈NN MB)` rows. Pinned failing site:
  `src/main.ts:192` `await adapter.writeBinary(path, bytes)` — folder territory (`models/`, `models/whisper`, `models/kokoro`,
  `models/kokoro/onnx`, `models/ort`) is never made, and the declared set is `src/core/vendor.ts:17–40`. Carrier log:
  `/home/danf/Projects/Smoke failure.md` (285 lines, mtime 2026-12-15T10:02). With the set empty, `getInstall` (`src/main.ts:211–235`)
  can feed no bytes at the `readBinary` surface (`:220`) and no speech leg is reachable: B11's legs read **unmeasured**, not failed.
  Also measured: this repo has no smoke-contract home (`docs/Heimdall — Smoke Contract.md` exists for Heimdall's blocks HD-S1–HD-S6;
  the central `Muninn/docs/Combined Testing Schedule.md` carries no Bragi rows), so this pass ran as an install-flow pass with
  no Bragi blocks to bind — blocks bind to shapes/milestones, owed before the next smoke. Fix ledged at B14.
- **B14 — Vendor folder territory before writes: OPEN (2026-12-15).** Obligation: `ensureModels` (`src/main.ts:183–207`) grows the
  folder beat in the adapter idiom — the verb family Dan ruled 2026-12-15 (Dan's word, verbatim: "OK this time log my choice b,
  and make sure the item is clearly open.") is adapter `mkdir` inside `try/catch`, declared shape honest; that family ruling
  lives in Heimdall's design doc dated design act 2026-12-15 "vendor folder guard: adapter family (docket HD16)" — pointer only
  here, Bragi grows its own leg and its own ruling home (Appendix B, once its packet is authorized). Level order the writes need:
  plugin dir → `models` → `models/whisper`/`models/kokoro`/`models/ort` → `models/kokoro/onnx`. **Observable contract owed at
  the surface** (fresh install, smoke vault only): folder beats precede every write, `verify seam fired (19 of 19 declared
  present)` — plus the settings-selected voice `.bin` growing the set via `voiceArtifact` (`src/core/vendor.ts:44–46`) — zero
  ENOENT lines at the write site, and `getInstall` returns real bytes at the `readBinary` surface. **Gate standing in front:**
  packet → machine line (`typecheck` exit 0 + chain b-f01→b-f19, re-anchored at their numbers if a mirrored seam moves) →
  release act awaits Dan's word → smoke consumes that tag and returns PASS/FAIL rows. No act is presupposed here.
- **B15 — `vendor.ts` install-hook doctrine fiction: OPEN (2026-12-15).** `src/core/vendor.ts:4` ("(plugin install hook) and the
  first load") and `:63–64` ("real download lives in the install hook") name a mechanism that cannot exist. Measured install truth:
  Obsidian installs the canonical set only — the smoke vault's fresh `bragi` and `heimdall` plugin dirs carry `main.js`,
  `manifest.json`, `styles.css` and nothing else — so the only hook that has ever run is the plugin's own first-load leg
  (`ensureModels`, fired unawaited from `onload` at `src/main.ts:33`). Mining item on canon wording (design §3.2 + the two
  comments), no code implied; the wording fix awaits Dan's word.
