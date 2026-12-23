# Bragi — Speech Services Design Doc

**Status:** Design consolidation — supersedes "Heimdall Speech Plugin Design Doc" and "Heimdall & Bragi Split Design Doc" (both retired)
**Siblings:** Muninn (AI vault indexing — beta-workable), Huginn (AI assistant — pre-alpha), Heimdall *(name reserved: future vision/OCR plugin)*
**Role:** Speech services for Obsidian — local-first STT and TTS, both directions of the speech ↔ text boundary, exposed to sibling plugins as a service

---

## 1. Purpose & Mythology Audit

Bragi is the god of speech and eloquence, whose runes are carved on his tongue. Speech — not "listening" (a subset), not "mouth" (a subset) — is the domain, and this plugin owns speech in both directions: sound to text and text to sound. The mythology maps honestly to the merged scope:

- **Bragi converts between word and sound.** That is all. He does not think (Huginn), remember (Muninn), see (Heimdall, future), or hold opinions about the words he carries.
- The scope contract is sharper than the old two-plugin doctrine: **the moment Bragi summarizes, interprets, prompts, retrieves, or replies, he is trespassing.** He is a codec with a queue, not a conversationalist.

### The family taxonomy

| Plugin | Faculty | Territory |
|---|---|---|
| **Bragi** | tongue + ears | speech ↔ text |
| **Heimdall** *(reserved, future)* | eyes | image → text (OCR, vision-language conversion) |
| **Muninn** | memory | vault indexing |
| **Huginn** | thought | assistant, LLM logic |

One organ each, no name reused, no name wasted. Heimdall's portfolio — sees a hundred leagues day and night, never sleeps, watches the boundary and reports what he sees — is an excellent match for a future OCR/image-conversion plugin whose text outputs feed Muninn and ride Bragi's voice.

### Goals

- Configurable STT and TTS with **two engine tiers**: external (any OpenAI-compatible local server) and embedded (in-process WASM models, vendored with the plugin)
- **External-first wherever possible; embedded as the guaranteed floor** — every machine gets working voice day one with zero configuration
- Push-to-talk first; VAD throughout; barge-in during playback
- Public API consumed by Huginn (and anyone else) — Bragi never assumes who its caller is
- Fully local: no cloud STT/TTS, ever; capture, VAD, and playback never cross a wire

### Non-Goals (v1)

- No cloud STT/TTS, full stop
- No LLM logic — Huginn's territory; Bragi never prompts, retrieves, or summarizes
- No wake word in v1 (openWakeWord as a later milestone)
- No vision — Heimdall's future territory, not smuggled in here
- No transcription or audio storage beyond transient buffers — Bragi carries the words, he doesn't keep a diary
- No hardware profiles — the plugin is device-agnostic (see §5)

---

## 2. Architectural Shape: One Plugin, Two Organs

**One codebase, one shipped manifest, two internal organs.** The earlier split into two plugins is retired; its surviving value lives on as module boundaries:

- The permission argument for splitting has a cheaper fix: mic permissions are requested lazily in Chromium/Electron, so a read-aloud-only user of a single plugin never sees a dialog — provided nothing in the capture path runs at plugin load. That lazy-permission rule is a core invariant (§4), not an architecture.
- The shared audio core (capture, VAD, worker harness, model vendoring) would have been bundled twice under a two-plugin split, with lockstep maintenance burden and IPC ceremony purely to share one microphone.
- The adopted consumption pattern is both-modality everywhere: Huginn's conversation loop needs ears and a mouth on every machine. Independence that will never be exercised isn't worth two installables.
- **Escape hatch:** the repo keeps `core/`, `stt/`, `tts/` as hard-boundaried internal packages. Splitting into two shipped plugins later, if community demand ever warrants it, becomes a *packaging* change — add manifests and per-plugin entry points, bundle core into both. Mechanical, not a redesign.

```
obsidian-bragi/                      # one repo, one plugin
├── core/                            # "@bragi/audio" — the shared torso
│   ├── capture/                     # AudioWorklet, 16 kHz mono, ring buffer
│   ├── vad.ts                       # Silero VAD (worker-resident, single instance)
│   ├── worker.ts                    # blob-URL worker bootstrap, WASM engine harness
│   ├── devices.ts                   # mic enumeration, exclusive access arbiter
│   └── events.ts                    # typed bus: speech-start/stop, interrupt
├── stt/                             # organ 1: hearing
│   ├── types.ts                     # SttEngine interface
│   ├── openai.ts                    # /v1/audio/transcriptions candidates ← build first
│   ├── whispercpp.ts                # whisper.cpp params the OpenAI shape omits
│   └── embedded.ts                  # transformers.js whisper (vendored, WASM)
├── tts/                             # organ 2: speaking
│   ├── types.ts                      # TtsEngine interface (+ supportsStreaming())
│   ├── openai.ts                     # /v1/audio/speech candidates ← covers Kokoro servers
│   ├── piper.ts                      # minimal local Piper HTTP wrapper
│   └── embedded.ts                   # kokoro-js (vendored, WASM)
├── modes/                           # ptt.ts (v1), continuous.ts (later milestone)
├── text/
│   └── sanitize.ts                  # Markdown → spoken text
├── playback/
│   ├── queue.ts                     # ordered, sentence-chunked
│   └── bargein.ts                   # core VAD subscription during playback
├── api.ts                           # public API surface
├── settings.ts                      # engine options (§5)
└── models/                          # vendored ONNX weights — see §8 sync policy
```

**Naming discipline:** mythology lives at the plugin-identity level only. Internal modules are descriptively named (`capture/`, `stt/`, `tts/`) — no "heimdall" module inside the Bragi repo, avoiding collision the day Heimdall-the-vision-plugin exists.

**The microphone rule:** exactly one component — `core` — owns device access. STT requests capture sessions; playback never touches the capture path, it *subscribes* to core's VAD events while playing and fires interrupts. VAD for barge-in is the one case where speaking needs mic access; it is armed only during playback and stated plainly in settings.

---

## 3. Engine Model: External Candidates, Embedded Floor

Every modality (STT, TTS) selects its engine identically:

```
Engine resolution:
  external candidates (ordered, user-supplied) ── first healthy wins
       │ all down / unconfigured
       ▼
  embedded (vendored WASM, always available, zero config)
```

### 3.1 External tier — ordered candidate lists

```yaml
stt:
  candidates:                        # tried in order, health decides
    - { endpoint: http://localhost:8080/v1, model: distil-large-v3, lang: auto, temp: 0 }
    - { endpoint: http://192.168.1.20:8080/v1, model: small-int8, lang: en }
  embedded_model: whisper-base       # the floor
tts:
  candidates:
    - { endpoint: http://localhost:8880/v1, voice: af_heart, stream: true }
  embedded_voice: af_heart
```

- One OpenAI-compatible adapter per modality covers whisper.cpp's server, Speaches, LocalAI, faster-whisper wrappers (STT) and kokoro-fastapi et al. (TTS). **May be the only external adapter needed.**
- A dedicated `whispercpp.ts` adapter exists for params the OpenAI shape omits: model hot-swap, quantization flags, language hints. `piper.ts` is a thin HTTP wrapper retained as a convenience — no profile depends on it.
- **Health is evaluated lazily with a short TTL**, not a blocking probe before every utterance. Probe at plugin load, cache the verdict ~30–60 s; on mid-request connection failure, fail over to the next candidate (or embedded) and mark the dead one down.
- Mid-request failover is cheap: TTS continues from the next sentence chunk on the new engine; STT re-sends the in-memory clip to the next candidate, invisibly.
- LAN endpoints count as external — a desktop box serving whisper/kokoro to a laptop over the wire is still local-first. (VPN meshes count too; it's just a hostname.) When serving others, prefer running the whisper server CPU-side so it doesn't contend with the LLM stack for VRAM.

### 3.2 Embedded tier — the guaranteed floor

- **STT:** `@huggingface/transformers` ASR pipeline, `onnx-community/whisper-base` q8 (~75 MB) as default floor; `whisper-tiny` and `whisper-small` selectable. Vendored locally — `env.allowRemoteModels = false`, models live in `models/`, ORT `wasmPaths` pointed at local assets. **No runtime fetches from anywhere.**
- **TTS:** `kokoro-js`, `onnx-community/Kokoro-82M-v1.0-ONNX`, `dtype: "q8"` (~92 MB incl. voices), 24 kHz output. Same vendoring discipline. Deliberately one quality tier below a full-precision server — that's the floor's job.
- **Always CPU/WASM, never WebGPU.** A renderer grabbing GPU is a hazard on any machine also running a local LLM, and at these model sizes dispatch overhead eats most of the win anyway. Pin `env.backends.onnx.wasm.numThreads = 1` explicitly (see §7).
- All inference runs in a **blob-URL Web Worker** so the UI thread never stalls.
- Embedded is never the *chosen* path — it's what stands under every machine when the chosen path isn't there. Fresh install with empty settings: embedded works out of the box. Everything a user adds on top is additive.

---

## 4. Core Invariants (device-agnostic, so they get promoted to headlines)

1. **Capture, VAD, and playback are always in-process.** Only `transcribe` and `synthesize` may cross a wire. VAD over a network hop would make barge-in sluggish; the mic stream never leaving the box is also a privacy stance the family keeps.
2. **The mic is touched only on first capture invocation, never at load.** No eager VAD startup, no device enumeration at boot. Read-aloud-only users never see a permission dialog.
3. **Embedded runs on CPU/WASM, always** — never WebGPU, `numThreads = 1` pinned.
4. **External is preferred when healthy; embedded is the guaranteed floor.** Preference is candidate-list order, not device type.
5. **Defaults are zero-config safe.** Fresh install: embedded whisper-base + Kokoro q8 work immediately.
6. **No cloud, ever.** Model binaries are vendored at install time; nothing is fetched at runtime.
7. **Scope discipline:** STT never summarizes or stores; TTS never interprets or replies. Ears and tongue in one body is fine; a brain in Bragi's skull is not.

---

## 5. Configuration — Device-Agnostic by Design

The plugin encodes exactly two opinions per modality — *where inference runs* and *which model to use* — and holds no beliefs about any particular machine. Nothing hostname-keyed, no hardware presets, no device detection. The plugin learns what's real by probing, not by knowing.

- **Per-machine configuration is user data** (each machine's `data.json`), not schema. Named config sets (swappable from the palette) remain a possible generic convenience, with zero device awareness inside.
- Mandatory **"test connection"** per external engine — silent misconfiguration is the #1 support headache for this class of plugin. For embedded engines the test means: models present in `models/` + a quick worker warm-up.
- Settings UI degrades gracefully to "configured but unreachable"; never crashes the pane.
- Model/voice pickers validate availability by probing the configured endpoint.

### Interaction settings

```yaml
codeblocks: announce       # data.json top level: read | announce — the policy of §6.2 (off arm: "code block skipped")

interaction:
  mode: ptt                # ptt | continuous (later)
  hotkey: Mod+Shift+B
  barge_in: true
  vad_sensitivity: normal
  fallback_clipboard: true # paste transcription when no consumer API is present
```

---

## 6. Module Design

### 6.1 Capture

- **AudioWorklet** → ring buffer; resample to 16 kHz mono at source (Whisper-native; never convert downstream)
- **Push-to-talk is v1:** hotkey down records, key-up flushes to STT. Zero false triggers, usable day one
- **Silero VAD runs even in PTT mode** — trims leading/trailing silence, rejects noise-only clips. Whisper hallucinates confidently on silence ("Thank you for watching" is the canonical phantom); VAD is the vaccine
- Continuous mode is a later milestone: VAD-driven 2–5 s segmentation, partial results. Requires an unmistakable active-mic indicator (ribbon + status bar + optionally OS tray) — designed *before* the milestone, not during it

### 6.2 Text Sanitization (deceptively important)

Consumers hand Bragi raw Markdown. Kokoro will faithfully read your asterisks. The sanitizer runs before any synthesis:

- Wikilinks `[[Note|display]]` → display text; bare `[[Note]]` → Note
- Strip emphasis/bold/code markers, keep contents
- Headings, strikethrough, table pipes → collapse pragmatically
- Symbols: `→` → "to", `~` → "approximately", em-dash and currency handling
- **Code blocks — a configuration switch, two options only:** `read` (the block's contents are read aloud) or `announce` (the block is replaced by the literal "code block skipped"). No silent-skip third: a listener must never lose a block unknowing. Obsidian fences are often wrapper-rendered (codeblocks/callouts, diagrams) and may not be code at all, which is why the off arm announces rather than drops. Settings key `codeblocks: "read" | "announce"` (ruled 2026-12-11 — Appendix B)

### 6.3 Playback & Barge-in

- Ordered queue, sentence-chunked; playback starts on the first chunk (streaming backends) without waiting for full synthesis. Sentence-chunked streaming feels ~2× more responsive even when total synth time is identical
- **Barge-in is the single biggest UX differentiator:** while playing, playback subscribes to core VAD events. Speech detected → cancel queue, fire `interrupted`, release priority. Without barge-in, TTS feels like voicemail; with it, conversation
- VAD is worker-resident and cheap, but shares the worker budget with any embedded inference running concurrently — never schedule VAD after a Whisper job in the same thread
- Priority/ownership: one voice at a time, last requester wins on conflict, `SpeakHandle.cancel()` lets consumers kill their own utterances

### 6.4 Public API

Sibling plugins reach Bragi through Obsidian's plugin-instance access (`app.plugins.plugins['bragi']?.api`) with a typed export:

```ts
interface BragiApi {
  onTranscription(cb: (t: TranscriptionResult) => void): Unsubscribe;
  requestCapture(opts?: CaptureOptions): Promise<TranscriptionResult>; // programmatic PTT burst
  onSpeechActivity(cb: (a: SpeechActivity) => void): Unsubscribe;     // powers barge-in
  speak(req: SpeakRequest): SpeakHandle;
  stopAll(): void;
  onStateChange(cb: (s: BragiState) => void): Unsubscribe; // idle | capturing | transcribing | speaking
  capabilities(): { stt: boolean; tts: boolean; streamingTts: boolean;
                   sttPathway: 'external' | 'embedded' | null;   // currently reachable
                   ttsPathway: 'external' | 'embedded' | null };
}
```

Notes: multiple subscribers allowed (fan-out is cheap); `requestCapture()` lets Huginn dictate into a specific field without knowing how capture works; `capabilities()` reporting the *currently reachable* pathway per modality lets consumers degrade gracefully ("dictation offline, server down, embedded ready — proceed?"). Clipboard injection ships as a settings-on fallback so the whole pipeline is testable end-to-end with zero sibling plugins.

---

## 7. Electron Constraints & Compatibility (verified findings)

Obsidian desktop is Electron: same Chromium renderer on Windows/macOS/Linux; the embedded tier is pure renderer-side TypeScript + WASM — the most portable surface available to a plugin. Known constraints, designed around rather than hoped past:

- **WASM is single-threaded here.** Multithreaded ORT requires `SharedArrayBuffer`, which requires `crossOriginIsolated` (COOP/COEP headers) — impossible for a plugin to set on Obsidian's window. Pin `numThreads = 1` explicitly; unpinned, ORT can attempt threaded init and die confusingly.
- **Budget accordingly:** single-threaded whisper-base q8 ≈ 10–20 s per 30 s of audio on a typical CPU. Fine for PTT dictation clips (a few seconds' lag); not for long-form transcription — which the candidate model already steers to external. Continuous-mode latency inherits this constraint.
- **Web Workers need the blob-URL pattern.** Obsidian loads plugins over its internal `app://` scheme; classic `new Worker("worker.js")` chokes. The bootstrap is the fiddliest part of `core` — prototype it day one, because without it inference freezes the UI thread.
- **Mic capture is proven territory.** Several community plugins already do `getUserMedia` + `MediaRecorder` inside Obsidian desktop. Expect the standard portal prompt on first use (PipeWire/Flatpak behavior varies — early spike, see Risks).
- **Compatibility matrix:** desktop Windows/macOS/Linux — fully compatible, mic permission flow the only per-OS difference. Obsidian updates — safe; no native ABI to break. **Mobile — don't; `isDesktopOnly: true` for v1.**

---

## 8. Sync Policy & Distribution

- Installs are per-machine and manual (deliberate). `data.json` is per-machine config by nature; endpoints differ legitimately between boxes.
- **`models/` does not sync.** ~170 MB of vendored ONNX inside the plugin directory must be excluded from vault sync (Obsidian Sync selective sync / Syncthing ignore), or plugin installs treated as machine-local. State this in the README explicitly.
- If this ever ships to the community: a settings "download embedded models" button that writes to the plugin folder keeps the base bundle lean — a one-time explicit model fetch, not a runtime cloud dependency.

---

## 9. Roadmap

Ordered so **each milestone ships standalone value**; nothing in Bragi blocks on Huginn.

**M0 — Skeleton** *(now)*
Repo scaffold, `core` interfaces, settings schema (candidate lists + embedded selection), openai-compat adapters both sides, test-connection wiring.

**M1 — Bragi reads aloud** *(first shippable)*
Sanitizer, Kokoro via openai-compat, playback queue, read-selection/read-note/stop commands. No mic, no permissions — pure win against an existing server.

**M1.5 — Embedded floor** *(worker core)*
Blob-URL worker bootstrap, `numThreads = 1`, local `wasmPaths`, vendored Kokoro q8 + voices; embedded TTS behind the same `TtsEngine` interface. From here Bragi is standalone-useful on any machine, server or no server. **This is also Silero VAD's arrival** — the same worker harness is VAD's home (previously an open question, now resolved: in-plugin VAD is feasible, in a worker, single-threaded, ~2 MB model).

**M2 — Push-to-talk**
AudioWorklet capture, PTT hotkey, VAD trim, single-shot transcription → active note or clipboard. External STT first; embedded STT (`stt/embedded.ts`, vendored whisper q8) completes the ears' self-sufficiency on every machine in the same stroke. Empirical gate: measure single-threaded whisper-base q8 on real PTT clips; if intolerable, drop to whisper-tiny (config change, not redesign).

**M3 — The family hookup**
Public API stabilized, Huginn subscribes/calls, barge-in via `onSpeechActivity`, state events, capability probes with pathway reachability.

**M4 — Continuous mode** *(deferred deliberately)*
VAD segmentation loop, partial results, wake-word experiment (openWakeWord). Highest-risk surface: always-on mic demands explicit visible state (ribbon + status bar + tray), and hallucination-on-noise compounds here.

**Odin** — retired as a concept. The one-plugin world made an orchestrator unnecessary; the seam in `core` remains if routing ever earns its keep.

Sequencing note: Bragi-before-capture remains deliberate — TTS is lower-risk, needs no permissions, demos fastest, and de-risks the playback/queue code before capture complexity arrives.

---

## 10. Risks & Open Questions

1. ~~Dual-plugin mic arbitration~~ — *retired with the split.* Mic ownership lives only in `core`, one process, one arbiter. Contention scenarios collapse to scheduling within one worker.
2. **Electron audio quirks** — mic permission flow differs per OS/package format (Flatpak portals could bite). Early spike on all target machines during M2 prep.
3. ~~In-plugin Silero VAD feasibility~~ — *resolved:* worker-resident WASM VAD, single-threaded, arrives with the M1.5 worker core.
4. **OpenAI-compat drift** — the lingua-franca adapters depend on imperfect server conformance; keep adapters tolerant, log mismatched shapes loudly.
5. **Active-mic indicator for M4** — privacy trumps convenience; design the unmistakable "listening" UI before continuous mode, not during.
6. ~~Code-block reading policy~~ — *resolved*: the configuration switch of §6.2 (`read` | `announce`).
7. **Embedded STT latency on modest CPUs** — single-threaded WASM is the floor's honest cost; validated empirically at M2, mitigated by model-size dropdown.
8. **Scope discipline** — Bragi converts word ↔ sound and has no opinions about the words. The mythology is the contract: ears and tongue in one body, memory in another, thought in a third — no organ becomes the brain twice.

---

## Appendix A: Existing Stack Alignment

Already running locally, assumed as external candidates where present: **Kokoro TTS server** (OpenAI-API-shaped wrappers exist) and **Whisper-family STT** via whisper.cpp server and/or faster-whisper wrapper. Machines without local servers — or any stranger's machine, if this ships publicly — stand on the embedded floor, which requires nothing but Obsidian itself. External servers are an optimization, not a prerequisite.

## Appendix B: Lineage

2026-12-15 — B14/B15 (Dan's word: implement B14 and B15, with B13 in mind):
- **B14 — vendor folder territory before writes (adapter family, docket HD16-style):** `ensureModels` (`src/main.ts`) grows the folder beat in the adapter idiom — plugin dir → `models` → `models/whisper`/`models/kokoro`/`models/ort` → `models/kokoro/onnx`, `adapter.mkdir` inside `try/catch` (mkdir tolerates an existing dir), declared shape honest. Fix ledged for the B13 failure: folder territory never made → writes landed 19 ENOENT lines; folder beats now precede every write.
- **B15 — install-hook doctrine fiction (comment mine):** `src/core/vendor.ts:4` and `:63–64` claimed a "plugin install hook" that cannot exist (Obsidian installs the canonical set only; the only hook that has ever run is the plugin's own first-load leg, `ensureModels`, unawaited from `onload` at `src/main.ts:33`). Both comments re-anchored to the measured truth — no code implied.

This doc consolidates and supersedes:
- *Heimdall Speech Plugin Design Doc* — the original monolithic concept; its layered architecture survives as `core`/engine/API layering
- *Heimdall & Bragi Split Design Doc* — the two-plugin split; its topology, VAD doctrine, sanitizer design, and API surface survive as internal module boundaries

Decisions folded in from the consolidation discussion: one plugin (split retained as build-time escape hatch), Bragi as the family name for speech (Heimdall reserved for vision), external-candidates + embedded-floor engine model, device-agnostic configuration, in-process audio invariant, WASM-single-thread constraints, and the M1.5 worker-core milestone.

Dated acts: 2026-12-11 — code-block policy ruled: two settings options, `read` / `announce` ("code block skipped"), no silent skip; Dan's word: "Wire two options switchable in settings, on = read code blocks / off = announce \"code block skipped\" (depending on wrappers, it might not actually be code in Obsidian)".

2026-12-13 — inert `0.1.0-test.1` smoke (docket B8) root-caused and two fixes ruled, landed at test release `0.1.0-test.2` (commit `696c84f`):
- **Manifest canonical shape (root cause of the inertness):** Obsidian's manifest validation requires the family set — `name`, `description`, `author`, `minAppVersion`; `minimalVersion` is not Obsidian's key. BRAT's enable path goes through that validation, and an incomplete manifest no-ops the enable: the plugin never enters `community-plugins.json`, hence zero life signs. The conform ships `name` "Bragi", `minAppVersion` `1.10.0` (value kept, key made canonical), `description`, `author`.
- **Verbose trace fold-in (B9 owed):** `src/core/trace.ts` — one terse `[bragi-trace]` line per beat at bounded call sites: load begin, settings normalized (switch state + api assembled), vendor verify seam, test-probe verdict count, read-selection/read-note invocation, sanitized char count, TTS pathway verdict, audio start (mime), stop, unload. A sign, not a log: Dan's word "no flooding" — no per-chunk or per-byte output.

2026-12-14 — `0.1.0-test.2` smoke FAILED (docket B10); the smoke grew the full B9 beat sequence yet every read leg errored at fake seams: the embedded floor shipped fixture values — `src/tts/embedded.ts:31–32` (`// fake 1-byte payload: real bytes are the smoke-owed leg` → `new Uint8Array([1, 2, 3, 4])`, mime `audio/mpeg`, the log's `play:` beat is that value playing undecodable), `src/core/worker.ts:37–41` (`embeddedWorkerSource` posts `{ faked: true }`), `src/stt/embedded.ts:20–21` (empty transcription fake), and no kokoro-js/`@huggingface` import or dependency anywhere in the tree: nothing in the shipped tree turns text into audio bytes. `test-connection` succeeded only because `testConnections` measures artifact presence + a fake warm-up (`src/settings.ts:210–211`), and default `tts.candidates: []` (`src/settings.ts:39`) sent every utterance to that fake floor. Dan's word: "We need to build something that produces observable logs, observable events, observable smoke. And until I force them, instances of you and other agents build an inert bunch of code and gate further build on a smoke that won't produce useful results. This one only produced results because I made you fold in a verbose trace. Otherwise it would still be GNDN — goes nowhere, does nothing." Approval word: "I approve the amendment", and: "The fixes to be added to the docket is making the real legs testable as you proposed." **Ruling — the observability gate:** the machine line alone no longer gates a test release; the input gate is the machine line **plus** an observability clause — the shipped tree must carry real (non-faked) runtime legs with a named observable contract (decodable audible playback, real probe verdict panels, loud down-path Notices), and no seam that fakes survives into the shipped tree. Smoke that can only measure presence is not smoke; smoke gates further build only when the shape can produce useful results. **Fix ledged at B11 (OPEN):** make the real legs testable — external-TTS leg (configure `tts.candidates` against the running local Kokoro server; `src/tts/openai.ts` is already real fetch → audible playback) and the embedded-floor build-out (real kokoro-js inference in the blob-URL worker, `numThreads = 1`, local `wasmPaths`, the fake seams at `tts/embedded.ts`/`core/worker.ts`/`stt/embedded.ts` replaced — the M1.5 milestone, never landed).

2026-12-15 — B11/B12 packet (Dan's word: "Work on B7, B11 (both) and B12") landed as the build-out, with these rulings:
- **B12 — payload decides the mime (ruling):** `sniffAudioMime` (`src/tts/openai.ts`) reads the answer's own bytes (RIFF/WAVE → `audio/wave`, ID3/MP3 frame sync → `audio/mpeg`, OggS → `audio/ogg`, fLaC → `audio/flac`, `ftyp` box → `audio/mp4`, ADTS → `audio/aac`), falling back to the requested format only when nothing matches: a server's header claim never outranks its payload. Fixture `b-f18.ts`.
- **B11(a) — the external-TTS leg lands at the settings seat:** `parseTtsCandidateLines` (`src/settings.ts`) parses the settings-tab textarea (one candidate per line: endpoint + optional model, `#` comments, short lines kept as endpoint-only); the seat is the settings-tab textarea in `src/main.ts`. Candidate ordering stays the ladder's (§3.1). Fixture `b-f19.ts`.
- **B11(b) — embedded-floor build-out (mechanism):** the worker is a SECOND esbuild context (`esbuild.config.mjs`, browser target) over `src/worker/entry.ts`, base64-inlined into `main.js` through the generated leaf `src/worker/generated/source.ts` (stale-asset territory, regenerated each pass, git-ignored) — the library graph stays OUT of the plugin graph (prior art's reason: the transformers web build assumes browser code paths). The blob-URL worker installs a `globalThis.fetch` shim BEFORE any library call: every byte (weights, tokenizer files, per-voice `voices/<name>.bin`) rides in through the postMessage manifest, resolved by deepest-suffix basename; an unknown URL throws at the wire — §3.2's no-runtime-fetch law is enforced there, at the wire. `env.allowLocalModels` is set explicitly (the web-worker default is false, `src/env.js:259`); `env.backends.onnx.wasm.wasmPaths` gets blob URLs for the ORT pair before any session creation (unset wasmPaths leaves the library's CDN default live — measured in the shipped `transformers.web.js`). The ORT pair rides the INSTALL-TIME vendor set as code assets (`ort/…jsep.wasm|mjs`, URLs measured 200 2026-12-15) — never embedded: `main.js` carries the worker as code (2.92 MB shipped), weights stay out (§8 sync law). `@huggingface/transformers` pinned `^3.5.1` (kokoro-js's own pin; 4.3.2's tarball has no `.wasm` — 404 measured — and its `onnxruntime-web` dep is a 28 MB dev build). `numThreads = 1` pinned inside the worker (§7). kokoro answers at 24 kHz (`new Rg(s.data, 24e3)` in the installed dist); the floor wraps samples as RIFF WAV PCM16 mono, so B12's sniff measures the floor's own payload.
- **Name canon correction (measured):** the authored artifact names (`whisper-base-q8.onnx`, `kokoro-82m-q8.onnx`, `kokoro-82m-voices.json`) never existed on the HF graph; `EMBEDDED_ARTIFACTS` was rebuilt from the repo file receipts (`onnx-community/Kokoro-82M-v1.0-ONNX`: `onnx/model_quantized.onnx` + config/tokenizer set, `voices/<name>.bin` per voice; `onnx-community/whisper-base`: quantized encoder/decoder pair + tokenizer set). Fixture pins derive FROM the declared set, not remembered names (b-f17 re-anchor).
- **B7 honesty fixes:** `read-selection` reads `view.editor.getSelection()` (shipped d.ts: `MarkdownView.editor: Editor` `obsidian.d.ts:6155`, `Editor.getSelection(): string` `:3693`) — the Notice-as-Component cast stays as the grounded gap it names.
Fixtures re-anchored at b-f11/b-f12/b-f15/b-f17; machine line GREEN (typecheck exit 0; chain b-f01→b-f19, 17 fixtures). Real in-browser inference and audible playback stay smoke-owed: the machine line attests pure-logic shape only; the observable contracts (decodable 24 kHz WAV at the playback surface; non-empty text rows at the transcription surface) are smoke's.

## Dated design update 2026-12-15 — B11(a) external-TTS probe (Kokoro running), smoke result mined

Measured 2026-12-15 at the running Kokoro server (`127.0.0.1:8880`); small fixed payload, no large assets loaded:
- `GET /v1/models` → HTTP 200; `tts-1`, `tts-1-hd`, `kokoro`, `gpt-4o-mini-tts`.
- `POST /v1/audio/speech` (`model=tts-1`, `voice=af_heart`, `response_format=mp3`, `input="Smoke probe."`) → HTTP 200, 20,396 bytes; head `ID3`/`MPEG ADTS layer III 128 kbps, 24 kHz, Mono`.
- Fits the external-TTS contract (`src/tts/openai.ts` / B12 sniff). Status: unexercised inside the plugin; not an audible-playback smoke PASS; no release act.
- Embedded-floor leg remains FAILED — 69 `embedded tts failed` stacks, 52 `wasm` TypeErrors, 17 `DataCloneError`, final `t.load is not a function`; no probe verdict, no audible audio. B14/B15 vendor legs read GREEN. Smoke carrier is mined to the docket/design doc, not deleted by release.

## Dated design update 2026-12-23 — Kokoro server re-measured at its pinned chassis (v0.10.0)

Re-measured 2026-12-23 at the running server (`127.0.0.1:8880`), quadlet chassis `kokoro-tts` (chassis home: `~/lab/container/config/quadlet/kokoro-tts.container`, active copy `~/.config/containers/systemd/`). The 2026-12-15 block above is history, not edited; this block is the addendum.

- **Chassis pin act (dated-pin law):** the quadlet moved off the moving alias — `Image=ghcr.io/remsky/kokoro-fastapi-cpu:v0.10.0`, a local alias of the same image id (`67c4cbc24b6f`) `latest` carried. Upstream `latest` manifest digest measured equal to `v0.10.0`'s (`sha256:f857ac5a…`), image `VERSION` file `0.10.0`, `Created 2026-11-08`. Re-measure the newest dated tag at any re-pull act.
- **Surface still true:** `GET /v1/models` → HTTP 200, exactly `tts-1`, `tts-1-hd`, `kokoro`, `gpt-4o-mini-tts` — unchanged across the v0.10.0 line, so the 2026-12-15 rows above stay load-bearing.
- **Verb map (the 404 half was never written down before):** `POST /v1/audio/speech` 200; `GET /v1/audio/voices` 200 (**72 voice packs**, `af_heart` present, plus tuner variants such as `af_amelia_inno`); `/v1/speech`, `/v1/tts`, `/v1/voices` → **404**. Bragi's adapter shape is already right: `src/tts/openai.ts:9` (`endpoint: http://localhost:8880/v1`) + `:22` (`${base}/audio/speech`) resolve to the shipped verb; fixtures `b-f04.ts:12` and `b-f19.ts:8–9` pin the same URL. **No source change owed — this update is doc-side only.**
- **Live-audio row (wav, not mp3):** `POST /v1/audio/speech` (`model=tts-1`, `voice=af_heart`, `response_format=wav`, `speed=1.0`, `input="Kokoro live surface check."`) → HTTP 200 in 1.63 s, 82,311 B on the wire, `file` → `RIFF … WAVE audio, Microsoft PCM, 16 bit, mono 24000 Hz`. Payload arithmetic from bytes, not the header: declared `data` chunk **4294967295** is a streaming placeholder, real payload 82,232 B = 41,116 frames = **1.71 s** (`python wave.getnframes()` reads the placeholder, 2147483647). B12's `sniffAudioMime` reads the payload's own bytes, so the sniff stays honest; anything sizing or timing from the WAV header mis-sizes. §7's 24 kHz claim survives with the byte receipt.
- **The pinned half of the surface is the unpinned half of the chassis:** `models/v1_0` rides a host bind (`~/lab/container/volumes/kokoro-tts/models/v1_0`) that is **byte-identical to the image's baked set** (`config.json` 2,351 B sha `5abb01e2…`, `kokoro-v1_0.pth` 327,212,226 B sha `496dba11…`, equal to `download_model.py`'s `EXPECTED_SHA256` pins) — so the bind is a no-op shadow and `verify_files` (exists + valid JSON + ≥100 MB) makes the entrypoint skip the network at start. The **voice packs live inside the image at `/app/api/src/voices/v1_0`** (`af_heart.pt` cached at warmup) and carry no host-side pin at all: they drift with the image tag, and v0.10.0 grew the inno-tuner set (`api/src/models/v1_0/inno_tuner/model.safetensors` 23,776,728 B). That is why the dated pin above is load-bearing for Bragi's voice-name expectations (`af_heart` measured present at v0.10.0).
- **New v0.10.0 router family measured in the shipped image** (`api/src/routers/`): `openai_realtime` (+ ElevenLabs/Cartesia websocket TTS), `tune`, `ssml`, `web_player`. The adapter family covers the OpenAI-compatible verb only — the extras stay in B4's deferred shape, not reopened here.
- **Cost row:** `MemoryPeak=1,942,429,696` (1.85 G) on the unit, warmup 6,341 ms, CPU only (`Model warmed up on cpu: kokoro_v1`, no GPU device requested) — so this shape does not contend for the card; the box went `available 3.7 Gi → 2.9 Gi` around it.
- **Unit law measured:** `Restart=always` + `RestartSec=5` in the chassis (`RestartUSec=5s` in the generated unit), and a clean `systemctl --user stop` is respected (`RestartCount` empty, no container left in storage) — the stop beat in `~/.local/bin/strata-prep` now stops the SERVICES, since a `podman stop` of the container reads as an unexpected exit and the `Restart=` relaunches it (measured: `Inactive 14:45:17 → Active 14:45:18`).
- **Status:** measurements only — no pins authored, no fixture re-anchored, no release act. Audible playback inside Obsidian stays smoke-owed; the external-TTS leg remains unmeasured inside the plugin until a candidate is configured at the settings seat.
