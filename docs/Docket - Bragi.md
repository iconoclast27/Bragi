# Docket — Bragi (what is open and ruled; rows B1–B15)

Per-repo docket (repo home: `docs/`). Rulings live in this repo's ruling documents — `Bragi/docs/Bragi — Speech Services Design Doc.md`
(§6.2 body policy, §10 conformed face, Appendix B dated acts) — rows point, they do not restate. Paths in rows
(`src/…`, `docs/…`) are repo-relative to Bragi; git receipts name the repo.

- **B1 — Code-block policy: RULED 2026-12-11.** Design §6.2 carries the switch in design prose; the
Ruling: Appendix B

- **B2 — Fixture prefix `b-fNN`: ACCEPTED (Proceed act 2026-12-11).** Chain of record =

- **B3 — M0 packet: LANDED 2026-12-11.** Machine line measured: typecheck exit 0, chain b-f01–b-f06
Ruling: Blueprint

- **B4 — `piper.ts` / `whispercpp.ts`: DEFERRED.** Not authored until a candidate earns the extras

- **B5 — Continuous mode (M4): DEFERRED DELIBERATELY.** Active-mic indicator designed *before* the

- **B6 — Release line: RETIRED 2026-12-15 (Dan's word: done, its job is noted in the law).** Restated the release-line dependency form only — the rule lives in the Restart Ledger §31 gate law and AGENTS.md; tautological row, retired rather than closed. The line it anchored (machine line + real legs + smoke consumption) is unchanged and remains in law.

- **B7 — M1 (read aloud): OPEN next.** Sanitizer carries B1's switch (`read` | `announce`, announce
  literal pinned by the design); queue sentence-chunked; commands read-selection / read-note / stop.
  No mic, no permissions (design §9 M1).
  **Dated status 2026-12-15:** M1 spine in place (`src/main.ts`) with honest selection read (`view.editor.getSelection()`);
  the embedded-floor call site now feeds measured bytes (`getInstall`), not a laundered presence list. The
  read-aloud legs remain smoke-owed (release-line dependency form — Restart Ledger §31 + AGENTS.md).

- **B8 — Release 0.1.0-test.1 smoke: FAILED / INERT (2026-12-13).** Install-flow ran (BRAT addPlugin/registration, log `obsidian.md-1797154523725.log`…
Ruling: Appendix B

- **B9 — Verbose log trace: LANDED 2026-12-13 (owed 2026-12-13).** Fold-in landed 2026-12-13: `src/core/trace.ts` + terse beats on the load/vendor/call legs, shipped `0.1.0-test.2` (commit `696c84f`); ruling: design doc Appendix B, dated act 2026-12-13.

- **B10 — Release `0.1.0-test.2` smoke: FAILED (2026-12-14).** The full B9 beat sequence grew; the read legs errored
  **Dated addendum 2026-12-15:** the carrier was mined against the record and deleted — the carrier pointer is

- **B11 — Make the real legs testable: OPEN (2026-12-14), ruled by the 2026-12-14 observability-gate amendment (Appendix B dated act) / B10's act.** Fix ledged, two legs:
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
Ruling: design doc

- **B13 — Release `0.1.0-test.3` smoke: FAILED (2026-12-15).** Verdict row. The shape grew alive — `[bragi-trace] load: begin`,
  `load: settings normalized (codeblocks=announce); api assembled` — and the completion guard reported honestly, but the
  install-time vendor leg is red at the WHOLE declared set: nineteen `bragi vendoring: <name> Error: ENOENT … open '<models path>'`
  lines, then `vendor: verify seam fired (0 of 19 declared present)` and nineteen `missing (≈NN MB)` rows. Pinned failing site:
  `src/main.ts:192` `await adapter.writeBinary(path, bytes)` — folder territory (`models/`, `models/whisper`, `models/kokoro`,
  `models/kokoro/onnx`, `models/ort`) is never made, and the declared set is `src/core/vendor.ts:17–40`. Carrier log:
  `/home/danf/Projects/Smoke failure.md` (2928 lines, mtime 2026-12-15T15:47; mined 2026-12-15 — deleted, pointer mined). With the set empty, `getInstall` (`src/main.ts:211–235`)
  can feed no bytes at the `readBinary` surface (`:220`) and no speech leg is reachable: B11's legs read **unmeasured**, not failed.
  Also measured: this repo has no smoke-contract home (`docs/Heimdall — Smoke Contract.md` exists for Heimdall's blocks HD-S1–HD-S6;
  the central `Muninn/docs/Combined Testing Schedule.md` carries no Bragi rows), so this pass ran as an install-flow pass with
  no Bragi blocks to bind — blocks bind to shapes/milestones, owed before the next smoke. Fix ledged at B14.

- **B14 — Vendor folder territory before writes: LANDED 2026-12-15 (Dan's word: implement B14 and B15, with B13 in mind).** Folder beats now precede every write: plugin dir → `models` → `models/whisper`/`models/kokoro`/`models/ort` → `models/kokoro/onnx`, `adapter.mkdir` inside `try/catch` (`src/main.ts` `ensureModels`), declared shape honest — the verb family Dan ruled 2026-12-15 ("choice b", adapter `mkdir`). Ruling home: design doc Appendix B, dated act 2026-12-15 (pointer only). **Observable contract owed at the surface** (fresh install, smoke vault only): folder beats precede every write, `verify seam fired (19 of 19 declared present)` — plus the settings-selected voice `.bin` growing the set via `voiceArtifact` (`src/core/vendor.ts:44–46`) — zero ENOENT lines at the write site, and `getInstall` returns real bytes at the `readBinary` surface. Smoke-owed; no release act presupposed.

- **B15 — `vendor.ts` install-hook doctrine fiction: LANDED 2026-12-15 (Dan's word).** The fiction lived in `src/core/vendor.ts:4` ("(plugin install hook) and the first load") and `:63–64` ("real download lives in the install hook"). Measured install truth: Obsidian installs the canonical set only (`main.js`, `manifest.json`, `styles.css`) — the only hook that has ever run is the plugin's own first-load leg, `ensureModels`, unawaited from `onload` at `src/main.ts:33`. Both comments re-anchored to the measured truth; no code implied. Design doc §3.2 + the two comments mined in the same pass (appendix B dated act 2026-12-15).

- **B16 — Corrupt/stale vendor install: OPEN (2026-12-15), Dan's word owed on the packet.** Mirror of Heimdall's HD14 (detect+refresh; uninstall removal), with Bragi's own declared shape. At HEAD (`src/main.ts` `ensureModels`, `revendor`, `src/core/vendor.ts` `EMBEDDED_ARTIFACTS`), vendoring is presence-only: an existing-but-corrupt/stale vendored asset (`.onnx` weights, `.bin` voice, ORT pair, wasm/mjs code assets) is treated as installed and never refreshed — the completion guard reports `exists` presence only, with no content pins (no `EXPECTED_SIZES`/`isAssetIntact`) and no suspect warning, and `onunload` fires `stopPlayback` + `api.stopAll` with no vendor-territory removal. Folder territory (`models/*` + `models/kokoro/voices`) and the voice-artifact set already landed (B14), and `revendor` forces fresh bytes for selected packages in the Settings UI Models section — but nothing detects or refreshes a stale/corrupt asset at detect time, and uninstall never removes vendor territory.
  Shape is owed (mirror HD14, Bragi-specific): (a) `src/core/vendor.ts` grows `EXPECTED_SIZES`/`isAssetIntact` content pins (HEAD size receipts + wasm magic for `ort-wasm-simd-threaded.jsep.wasm`/`.mjs`; `.onnx`/`.bin` presence by size + magic, no laundered cast — real surface at `adapter.exists`/`readBinary`), `ensureModels` suspects warn at detect (`Notice` + bounded `vendor-suspect` beat) and get refreshed; fixture re-anchored at its number (chain today b-f01–b-f19, 17x GREEN). (b) uninstall removal of vendor territory on `onunload` (adapter delete/trash for the whole declared `EMBEDDED_ARTIFACTS` + `voiceArtifact` set under `models/`; never leaves the smoke vault plugin dir untrusted — the delete of the vault plugin dir remains Dan's smoke-side act). The detect+refresh is buildable now; uninstall removal is a sub-item owed with the test release. Ruling lives in the design doc (dated act) — pointer only here. Smoke rerun consumes the next test release shipping the repair — release acts await Dan's word. **Status 2026-12-15:** row authored (Dan's word) — no pins authored, no fixture re-anchored, no release act. Next word owed authorizes the packet.
  **Dated status 2026-12-28 (packet landed, Dan's word "Author the B16 packet and implement. Make it ready for the next release."):** both halves shipped. (a) — `EXPECTED_SIZES` raw HEAD receipts 2026-12-28 (twenty artifacts + the `af_heart` voice pin), cross-checked byte-for-byte against the smoke-vault vendor dir (all present sizes equal); `isAssetIntact` size + magic per class (magic receipts from curl range GETs: ONNX q8 opens `08 (07|09) 12 0d` with the producer "onnx.quantiza…" at offset 4, ORT wasm `\0asm` magic, ORT `.mjs` "var ortWasmT…", `merges.txt` "#version", JSON '{', voice `.bin` raw floats — no magic exists, its verdict is the size pin, or the plausible range for unpinned voices, never a silent pass); `ensureModels` reads intact-or-suspect, warns at detect (`Notice` + `vendor-suspect` beat), refreshes suspects; both `ensureModels` and `revendor` completion guards re-verify CONTENT (intact, not present). b-f17 re-anchored at its number — drives the shipped `isAssetIntact` (intact-all-declared, suspect by size-drift / empty / magic-only / onnx-producer-drift, voice pinned-vs-unpinned shapes). (b) — removal on `onunload` per the row's shape (Bragi HAS the hook, unlike the Heimdall no-hook measurement): declared-set `adapter.remove` per artifact + selected voice `.bin` (absence tolerated), then `models/` recursive rmdir — declared-set only, never a sweep outside `models/`; consequence law recorded: the next load's completion guard re-installs the whole declared set. Machine line: typecheck exit 0, chain 17 × GREEN (`package.json:11`, no number moved). Release acts await their own word.

- **B11 (both) — smoke verdict lines (2026-12-15), no pins authored.** Smoke carrier: `/home/danf/Projects/Smoke failure.md` (2928 lines) — Bragi surface analysed 2026-12-15; mined and deleted 2026-12-15.
  - **External-TTS leg (a) — unmeasured / unexercised:** `tts.candidates` is empty at `src/settings.ts:40` (malformed/missing data degrades to `[]`); no `src/tts/openai.ts` fetch beat anywhere in the smoke log. The leg is not failed — it was never fired against the Kokoro server; it reads **unmeasured**, not GREEN.
  - **Kokoro probe 2026-12-15 (small, no large payload):** `GET /v1/models` → HTTP 200 (`tts-1`, `tts-1-hd`, `kokoro`, `gpt-4o-mini-tts`); `POST /v1/audio/speech` (`model=tts-1`, `voice=af_heart`, `response_format=mp3`, `input="Smoke probe."`) → HTTP 200, 20,396 bytes; head `ID3`/`MPEG ADTS layer III 128 kbps, 24 kHz, Mono`. Shape fits the external-TTS request contract; not audible-playback-verified inside Obsidian.
  - **Dated 2026-12-23 re-measure (chassis pinned `v0.10.0`, rows in the design doc — pointer only):** the four ids unchanged; the verb confirmed 200 at `POST /v1/audio/speech` (the `/v1/tts`/`/v1/speech`/`/v1/voices` shapes are 404); `af_heart` present among 72 image-owned voice packs; a `wav` answer is real PCM16 mono 24 kHz whose length must be counted from payload bytes (the header `data` chunk is a streaming placeholder).
  - **Embedded-floor leg (b) — FAILED:** `[bragi-trace] tts: pathway=embedded (embedded floor) — engine fired` then 69 `embedded tts failed` stacks (`sendAudio` → `speakChunk` → `embeddedChunk`): 52 `TypeError: Cannot read properties of undefined (reading 'wasm')` at `TZ (plugin:bragi:1:2908923)`, 17 `DataCloneError: Failed to execute 'postMessage' on 'Worker': Data cannot be cloned, out of memory`, and the final `Uncaught (in promise) TypeError: t.load is not a function` at `app.js:243` / `addChild`. No audible audio, no probe verdict lines, no `embedded` speech leg reached. B14/B15 vendor legs read GREEN (20 of 20 present); this red leg is B11(b), not B14.
  **Status:** rows recorded as smoke verdicts only — no pins, no fixture re-anchor, no release act; Dan's word owed for the packet.
  **Dated status 2026-12-27:** B11(b) red's root cause measured and closed: Obsidian desktop (Electron) blob workers expose `process` with `process.release.name === 'node'`, so transformers env.js flips `IS_NODE_ENV` true INSIDE the worker; the vendor `backends/onnx.js` then picks the `onnxruntime-node` import — an empty placeholder in the browser-target bundle — and `env.backends.onnx` becomes undefined, so the `wasmPaths` pin at the entry message throws the 52-stack `reading 'wasm'` red verbatim (live Node repro against the shipped base64: same TypeError; browser-clean vm: posts `ready`). Packet LANDED (Dan's word "Proceed"): one leg, `esbuild.config.mjs` worker context grows `banner: { js: workerProcessPatch }` — first statement ahead of all module evaluation, deletes `process` only inside Worker scopes (entry.ts's body is too late: its deps evaluate first; every bare `process.*` read in the shipped bundle measured typeof-guarded or inside the now-dead node branch — the delete is safe). Regenerated bundle re-probed from `src/worker/generated/source.ts`: banner at head, `EVAL OK`, warmup posts `{"ready":true}` with the node leak present. Machine line green: typecheck exit 0, chain 17× GREEN exit 0 (no fixture moved). `main.js` rebuilt with the new bundle (gitignored generated source rides it — `main.js` is the carrier); commit/push/release acts await Dan's word. B11(b) stays OPEN: the downstream verdicts (`DataCloneError … out of memory` ×17, `t.load is not a function`) and audible audio are smoke-owed on the next test release shipping the banner.
  **Dated status 2026-12-27 (second leg — B11(a) + B11(b) wire packet, Dan's word "Work on B11a dn b"):** three shapes moved at the shipped tree:
  (1) **Queue double-fire (carrier 11.3, "both sentences read SIMULTANEOUSLY")** — `src/main.ts` `playAudio` now returns a Promise held until the element ENDS (`onended`/`onerror`/`play()` reject all resolve it once), so `speakChunk` awaits sequential playback; `stopPlayback()` releases the pending hold (stop cancels and the queue moves on).
  (2) **B11(b) DataCloneError storm root cause + fix at the wire** — `src/tts/embedded.ts`: the TTS manifest is the kokoro/+ort/ subset (~110 MB, not the ~255 MB whole set — the blob-worker structured-clone arena overflowed: seventeen `DataCloneError … postMessage … out of memory`), and ONE persistent worker per voice (bytes posted ONCE as a warm-up install message; entry.ts already applies `payload.files`/`wasmPaths` before answering `ready`; later messages carry no files). Worker error drops the live cache; `src/core/worker.ts` `askWorker` now removes its own listeners when they fire (a persistent port must not accumulate handlers). Basename-collision note: the whisper/ `tokenizer.json`-class names that collided at the entry's suffix walk are off the TTS wire.
  (3) **`test connection` observability (carrier 11.2 "No evidence to copy")** — the command's async IIFE grows an entry beat + try/catch + loud Notice on throw (`src/main.ts`), and the warm-up line in `testConnections` (`src/settings.ts`) is the REAL live leg: `await probeEmbeddedWorker()` (bootstrap + warmup message; under Node it honestly reports bootstrap-failed — no fixture pins this line).
  **b-f12 re-anchored** at its number for the slim-wire shape (the partial now drops a kokoro/ file — a whisper-only gap no longer blocks the TTS leg). Machine line: typecheck exit 0, chain 17× GREEN exit 0. `main.js` NOT rebuilt here (stale-asset territory is the release act's — the release act rebuilds it with this source). B11(a)/(b) stay OPEN: audible audio, the `t.load is not a function` residue, and the 11.2/11.3/11.4 re-verdicts are smoke-owed on the next test release.
