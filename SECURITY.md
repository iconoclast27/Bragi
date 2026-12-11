# Bragi Security Policy

**Private, experimental software. No warranty. No public issue channel.** Bragi is a personal plugin
for a personal vault, developed for local use with Dan as the sole maintainer and ruling authority.
There is no security bounty programme, no embargo process, and no promise of timely response. Report
problems to Dan directly.

## What Bragi touches

- **Audio I/O is local-first** (STT + TTS) — no cloud requirement. Nothing is sent to any hosted API.
- **Bragi is a door provider for Huginn** (speech services consumed through Huginn's turn anatomy),
  not standalone. Huginn consumes Bragi's public API; Bragi never assumes its caller.
- **No secrets are stored by Bragi.** Transient buffers are never written to the vault; no redaction
  layer.

## Current state (M0 skeleton)

This is a pre-implementation policy. No `src/` law exists yet and no vault mutation paths have been built.
The posture (local-first, no hosted API, gated mutation) is the design law, carried in the design doc.
Any claim beyond it — gate code, line citations, vault writes — is a ghost claim until measured.
