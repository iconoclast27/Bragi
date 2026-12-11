# Bragi

**Bragi is the god of speech and eloquence — the tongue and the ears, one organ, both directions of the speech ↔ text boundary.** Runes are carved on his tongue: he converts words into sound, and sound into words, and he is devoted to that conversion alone. He does not think (Huginn), remember (Muninn), see (Heimdall), or hold opinions about the words he carries. The mythology is the contract: a codec with a queue, not a conversationalist.

Speech plugin for Obsidian — local-first STT and TTS, both directions of the speech ↔ text boundary.

## Current status

Bragi is **not standalone**. It will provide a **door for Huginn** — the speech services (ears and
tongue) consumed through Huginn's turn anatomy. Bragi is a codec with a queue: STT and TTS behind a
public API surface that Huginn (and anyone else) consumes; Bragi never assumes who its caller is and
never prompts, summarizes, or retrieves. Sibling-style doctrine lives in Huginn's door-consumption laws.

Non-goals (v1): no cloud STT/TTS, no LLM logic, no wake word, no vision, no transcription/audio
storage beyond transient buffers, no hardware profiles.

## Docs

- [`docs/Bragi — Speech Services Design Doc.md`](docs/Bragi%20—%20Speech%20Services%20Design%20Doc.md) —
  the design law of Bragi (STT/TTS engine tiers, the shared core, device-agnostic configuration).
- Sibling door: Bragi is a **door provider for Huginn** (speech services consumed through Huginn),
  mirroring Muninn's door contract pattern; speech is never Huginn's territory and never Bragi's brain.

## Build

```bash
npm install
npm run typecheck
npm run build
```

The production bundle is written to `main.js`.
