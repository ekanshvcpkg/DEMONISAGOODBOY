# VBase build status — STRUCTURE FIRST mode

Legend: **DONE** = built and run on synthetic fixtures (output shown in the phase REPORTs) ·
**PENDING-INPUT** = needs `refs/house/` measurement or real clips in `test-clips/` (owner: "start the workflow") ·
**OPEN** = not built yet / known gap.

| Phase | Item | Status | Where |
|---|---|---|---|
| P0 | Fetch + study all §3 repos, study notes, licence ledger | DONE | docs/study-notes.md, docs/licenses.md, demos/P0/REPORT.md |
| P0 | Unknown tools resolved (shotcraft, pixelfx use; lemo-opuscar drop) · ACE-Step licence | DONE | docs/licenses.md |
| P0 | Bench build machine (DOM fps, WebGL, transcription) | DONE | `vbase bench`, demos/P0/REPORT.md |
| P0 | House study → looks/house-study + eval targets | PENDING-INPUT | `vbase study-ref --house refs/house` (built, tested on synthetic) |
| P1 | Plugin layout, CLI, schemas, state.json / events.jsonl, stage cache + resume | DONE | engine/vbase, schemas/, `vbase status` |
| P1 | `vbase setup` / `bench` / `update` (macOS run; Windows/Linux paths unit-tested with mocks) | DONE | engine/vbase/platform, tests/unit |
| P1 | Walking skeleton end to end (`vbase run --no-ai`) | DONE on synthetic | demos/P1/REPORT.md |
| P1 | `vbase eval` runs | DONE (`--fixtures`) | demos/P1/eval/ |
| P2 | Full vup.json (§13) | DONE | engine/vbase/analyze |
| P2 | Golden tests on hand-labelled real clips (recall ≥ 90%, timing ≤ 60 ms) | PENDING-INPUT | synthetic golden test passes (tests/unit/test_golden_synthetic.py) |
| P2 | ≤ 4 min CPU for 60 s; WhisperX install on both OSes | PENDING-INPUT (timing) · faster-whisper primary works; WhisperX optional extra | |
| P3 | Cut engine (keep/drop by ids, silence-aware cuts, CFR assembly, re-listen) | DONE on synthetic (208–214 wpm, no speech at any cut edge) | engine/vbase/cut, critic/relisten.py |
| P4 | Compositor, captions, title card, cut punches, grade/LUT, `--safe`, lint 0, gradient-map loops | DONE | engine/vbase/compose |
| P4 | Red Room from the house study | PENDING-INPUT (placeholder look) | looks/redroom |
| P5 | ≥ 30 live recipes with tests | DONE — 47 recipes | recipes/, demos/recipes/ |
| P5 | ≥ 40 scene loops | 41 sources + build pipeline; rendering status in demos/recipes/ | loops/ |
| P5 | Gallery + **owner review** | gallery built; **review happens when you say "start the workflow"** (structure mode) | demos/recipes/gallery.jpg/.mp4 |
| P6 | SKILL.md, compact menu, one-pass plan, validate + auto-repair, matte for selected beats | DONE (plan pause tested with a hand-written plan) | skills/vbase, engine/vbase/validate |
| P7 | Music library (licence settled: ACE-Step OK), index, fit, ducking, SFX, voice chain, −14 LUFS | DONE in code; **library content PENDING** (vendor generates tracks; dev uses a synthetic bed) | engine/vbase/audio |
| P8 | ≥ 5 looks, Match (study-ref + agent), Describe, 3-look previews + pick | DONE (looks are placeholders; previews 31 s) | looks/, pipeline/previews.py |
| P9 | Measured checks, vision critic, fixes for failing beats, best-of, post-render + 1 re-render | DONE (critic agent run on synthetic, 2 rounds) | engine/vbase/critic, agents/critic.md |
| P10 | Taste memory + notes loop | DONE | engine/vbase/memory, `vbase notes` |
| P10 | Usage budget logged; 20-min budget on real clips; fresh-machine install macOS + Windows | usage logging DONE; budgets/installs PENDING-INPUT | |
| P10 | buyer README, filming guide, §18 product notes | DONE (product notes listed in the final report) | docs/ |
