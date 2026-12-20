# VBase — backend

VBase is the backend for an AI video editor. It turns one raw talking-head recording into a high-retention 9:16 short (YouTube Shorts, Reels, X), and in **Match mode** it rebuilds the *visual style* of a reference short on your own footage.

This repo holds **only the backend**:
- the local Python engine and its `vbase` CLI,
- the motion-graphics and audio libraries,
- the Claude Code orchestration files (skill, slash command, subagents) that do the creative decisions.

There is no UI here. Any UI (web, Electron, Claude Code) drives the same engine through the CLI and the files described below.

- Runs fully on your machine. **No API key** is needed (see the [FAQ](#faq)).
- Python 3.11 engine plus a Node renderer ([HyperFrames](https://www.npmjs.com/package/hyperframes)).

---

## Contents
1. [Architecture at a glance](#architecture-at-a-glance)
2. [The pipeline](#the-pipeline)
3. [Match mode — how video "cloning" works](#match-mode--how-video-cloning-works)
4. [Where Claude fits (and why there is no API key)](#where-claude-fits-and-why-there-is-no-api-key)
5. [Integrating a UI — the contract](#integrating-a-ui--the-contract)
6. [Repository layout](#repository-layout)
7. [Setup and quickstart](#setup-and-quickstart)
8. [CLI reference](#cli-reference)
9. [FAQ](#faq)
10. [Status and known gaps](#status-and-known-gaps)
11. [Licenses](#licenses)

---

## Architecture at a glance

```
              ┌─────────────────────────────────────────────────────────┐
              │  A DRIVER: Claude Code (plugin) · a UI · a script / CI  │
              └───────────────┬─────────────────────────▲───────────────┘
           shell: `vbase …`   │                         │  JSON on stdout
                              ▼                         │  state.json / events.jsonl
┌───────────────────────────────────────────────────────┴─────────────────────────┐
│ ENGINE  (engine/vbase, Python)                                                  │
│                                                                                 │
│  analyze ─▶ study_ref ─▶ plan ─▶ validate ─▶ previews/pick ─▶ assets ─▶ compose │
│     ─▶ critic (≤3 rounds) ─▶ render ─▶ post_check ─▶ finish                     │
│                                                                                 │
│  core/ (project state, stage cache, errors, ffmpeg/subprocess)                  │
└──────┬───────────────────────────┬──────────────────────────────┬───────────────┘
       │                           │                              │
       ▼                           ▼                              ▼
 local ML models             Node renderer                 libraries in this repo
 faster-whisper / WhisperX   HyperFrames (HTML/GSAP/three  recipes/ (47 motion recipes)
 Silero VAD · MediaPipe      → frames → MP4/WebM)          loops/ (41 scene loops)
 OpenCV · librosa · ffmpeg                                 looks/ · rules/ · schemas/ · assets/
```

Three design rules hold the whole thing together:

1. **Code does everything measurable. AI does only judgment.**
   - The engine handles cutting, timing, layout, rendering, loudness and checks.
   - The AI (Claude) handles three things: the edit plan, the style reading of a reference, and the visual critique.
2. **Everything happens through files.**
   - Each stage reads and writes JSON inside a project folder, and that JSON is validated against `schemas/`.
   - Nothing lives only in memory, so any stage can be inspected, replaced or resumed.
3. **Pause, don't call.**
   - When the engine needs a decision, it writes `needs_input` into `state.json` and exits.
   - Whoever drives the engine answers with a CLI command and runs `vbase run` again.
   - The engine never calls an AI service itself.

---

## The pipeline

`vbase run <project>` runs the stages below in order (`engine/vbase/pipeline/runner.py`).

Each stage stores a hash of its inputs in `stages/<name>.done`. A re-run skips every stage that is still fresh, so the pipeline is **resumable**.

```mermaid
flowchart TD
    N["vbase new — intake checks"] --> A["1 analyze → vup.json"]
    A -->|mode = match| S["2 study_ref — measure reference<br/>⏸ style_study"]
    A -->|auto / describe| P
    S --> P["3 plan → edit_plan.json<br/>⏸ plan  (or --no-ai heuristic)"]
    P --> V["4 validate + auto-repair → storyboard.json"]
    V --> PV["5 previews — 3-look grid"]
    PV --> PK["6 pick ⏸ pick_look"]
    PK --> AS["7 assets — recipes, loops, matte, music, SFX"]
    AS --> C["8 compose — grade, captions → HyperFrames project"]
    C --> CR["9 critic — measured checks + contact sheets<br/>⏸ critic (≤ 3 rounds)"]
    CR -->|fixes| C
    CR -->|clean / round 3| R["10 render → render.mp4"]
    R --> PC["11 post_check — at most ONE targeted rebuild"]
    PC --> F["12 finish — −14 LUFS master, deliver/, summary.md"]
    F -.->|vbase notes| CR
```

| # | Stage | What it does | Main output |
|---|---|---|---|
| 1 | **analyze** | Normalizes the video and makes a face-tracked 9:16 reframe. Transcribes word by word (WhisperX → faster-whisper → HyperFrames fallback). Finds voice activity, fillers, gap sounds and retakes. Measures prosody, audio quality, face position, scenes and visual quality, and builds contact sheets. | `analysis/vup.json` |
| 2 | **study_ref** | *(Match mode only.)* Measures the reference short. | `analysis/ref_study/` |
| 3 | **plan** | Picks which words to keep or drop, the hook, the beats, which recipe goes on each beat and the look candidates. | `plan/edit_plan.json` |
| 4 | **validate** | Checks the plan against its schema and the rules, repairs it automatically, and turns it into a frame-exact storyboard. | `validate/storyboard.json` |
| 5–6 | **previews / pick** | Renders 3 looks × 3 moments (hook, B-roll, emphasis), then the user picks one look. | `previews/grid.jpg` |
| 7 | **assets** | Builds the motion-graphics recipes and scene loops, the subject matte, the music fit and the SFX placement. | `assets/manifest.json` |
| 8 | **compose** | Grades the A-roll (LUTs and gradient maps), places word-by-word captions and title cards, and writes the HyperFrames project. | `hf/` |
| 9 | **critic** | Runs measured checks: timeline, layout, safe zones, pace. Builds per-beat contact sheets for a vision critic. Applies fixes to failing beats only and keeps the best round. | `critic/` |
| 10 | **render** | HyperFrames renders the frames, then encodes to MP4. | `render/render.mp4` |
| 11 | **post_check** | Re-measures the real render. If it finds blank frames or dirty cuts, it rebuilds once. | `critic/measure.json` |
| 12 | **finish** | Two-pass loudness normalization to −14 LUFS, a voice chain, and music ducking under speech. Writes the final file, a phone copy and an honest summary. | `deliver/` |

Progress (`state.json.progress`) moves from 0 → 0.22 (analyze) → 0.32 (plan) → 0.48 (pick) → 0.66 (compose) → 0.76 (critic) → 0.9 (render) → 1.0.

---

## Match mode — how video "cloning" works

Match mode copies **how a reference short looks and moves**, never its content.

1. **Measure (code, `engine/vbase/study/study_ref.py`).** The reference is sampled and turned into numbers in `measure.json`:
   - **Cuts:** hard-cut detection and shot lengths, plus change intervals.
   - **Pace:** words per minute.
   - **Captions:** box size, y position, words per group and casing.
   - **Color:** a palette from Lab k-means (k = 8) plus region colors.
   - **Layout:** seconds spent in each layout mode (face vs B-roll) and how much of the frame the face fills.

   It also saves 2 fps contact sheets and motion strips around the biggest motion moments.
2. **Interpret (AI, `agents/style-study.md`).**
   - A fresh-context agent reads the measurements and the sheets.
   - It writes `looks/match/style.json`, a look that validates against `schemas/style.schema.json`, plus a `STYLE.md` with a vocabulary of moves and a pacing profile.
   - Fonts are mapped to the nearest bundled open font.
3. **Apply.** The new look becomes the first look candidate. The planner reads `STYLE.md`, so the edit follows the reference's pacing and moves. Everything after that is the normal pipeline.

**Never copied:** footage, frames, music, voice, logos, handles, words or textures.

Instagram links are rejected at intake, so the user must give a saved file. YouTube links and local files work.

The other two modes:
- **Auto** lets the planner choose from the house looks.
- **Describe** takes a text description and turns it into `style_overrides` on top of a base look.

---

## Where Claude fits (and why there is no API key)

The engine contains **no AI client**: no Anthropic SDK, no HTTP calls to a model. Instead, the roles are inverted:

```
Claude Code (logged in with the user's own Claude account)
  │  loads this repo as a plugin: .claude-plugin/plugin.json, commands/vbase.md,
  │  skills/vbase/SKILL.md, agents/*.md
  ├─ runs   bin/vbase run <proj>          ← the local engine
  ├─ engine pauses: state.json.needs_input = {type, files, schema, answer_with}
  ├─ Claude reads those files (JSON + contact-sheet JPGs) with its own tools
  ├─ Claude writes edit_plan.json / style.json / fixes.json
  └─ runs   bin/vbase submit-plan … ; bin/vbase run <proj>   ← engine continues
```

| Pause (`needs_input.type`) | Who answers in Claude Code | Answer command |
|---|---|---|
| `style_study` | `style-study` subagent | writes `looks/match/style.json`, then `vbase run` |
| `plan` | orchestrator (one planning pass) | `vbase submit-plan <proj> <file>` |
| `pick_look` | the user, through the orchestrator | `vbase pick <proj> <look>` |
| `critic` | `critic` subagent (fresh context, never sees the plan's reasoning) | `vbase submit-fixes <proj> <file>` |
| `notes` | orchestrator turns user feedback into fixes | `vbase submit-fixes <proj> <file>` |

The `insert-worker` subagent builds at most 2 custom inserts per video, and only when no library recipe fits a beat. `vbase usage` records how much Claude was used per stage (text characters and images) in `usage.json`. This is bookkeeping only.

**Without Claude:** `vbase run <proj> --no-ai` runs the whole pipeline with no AI at all:
- a rule-based planner (`engine/vbase/plan/heuristic.py`),
- an automatic look pick,
- measured checks only, with no vision critic.

Match mode's style-study step still needs an agent.

---

## Integrating a UI — the contract

The CLI is the API. Any front end (Electron main process, a local server, a script) integrates like this:

1. **Start:** `vbase new <name> <video…> --mode auto|match|describe [--ref FILE|URL] [--describe "…"] --cta comment|follow|qr …`
   - Check each input first with `vbase check-input <file> --kind video|image|ref`.
   - It returns `{ok, problems[], warnings[], facts{}}`. Problems block; warnings only inform.
2. **Run:** spawn `vbase run <project>` as a child process.
   - **stdout** is one JSON document.
   - **stderr** carries short progress lines.
   - Failures print `✗ <reason>  Fix: <fix>`. The full trace goes to the project's `logs/`.
3. **Watch:** poll `<project>/state.json` for `{stage, progress, needs_input, message, error, deliver}` and tail `<project>/events.jsonl` (an append-only log).
4. **Answer pauses:**
   - When `needs_input` is set, show the user the pause's `message` and its `files`.
   - Answer with `pick` / `submit-plan` / `submit-fixes` / `notes`.
   - Spawn `vbase run` again.
5. **Deliver:** read `state.json.deliver`, which points to `deliver/<name>.mp4`, the phone copy and `summary.md`.

Projects live in `$VBASE_PROJECTS` (default `./vbase-projects`). Models, downloaded libraries and taste memory live in `$VBASE_HOME` (default `~/.vbase`). The repo itself is read-only at runtime.

---

## Repository layout

```
.claude-plugin/plugin.json   Claude Code plugin manifest
commands/vbase.md            /vbase slash command (guided intake)
skills/vbase/                orchestrator playbook + references (plan rules, layout, looks, gotchas)
agents/                      critic.md · style-study.md · insert-worker.md
bin/vbase, bin/vbase.cmd     CLI launchers (uv-managed .venv)
engine/vbase/
  core/       paths, errors (one-line reason + fix), logging, subprocess (ffmpeg / pinned HyperFrames),
              project (state.json, events.jsonl, stage cache, usage.json), schema checks, media helpers
  platform/   detect, setup, bench (machine tier), checksummed resumable downloads, manifest.json
  analyze/    normalize + face-tracked reframe, transcript, VAD, flags (fillers / gaps / retakes),
              prosody, audio quality, face, scenes, visual quality → vup.json
  cut/        tighten (keep/drop by word ids → frame-exact EDL, silence-aware cuts), assemble (CFR, crossfades)
  plan/       context (compact planning input), heuristic (no-AI planner)
  validate/   edit_plan → storyboard, with every automatic repair
  compose/    looks (LUTs, gradient maps), A-roll grade, matte, captions, fonts, assets stage, HyperFrames project
  recipes/    recipe registry + test harness
  loops/      scene-loop library: build, recolor, verify
  audio/      SFX placement, music index/fit, ducking, voice chain, mix
  critic/     measure (timeline / layout / post-render), sheets (critic brief), relisten
  finish/     render, two-pass loudnorm master, delivery + phone copy
  study/      study-ref (Match mode + house study)
  memory/     taste memory (learns user preferences across projects)
  eval/       synthetic fixtures, eval harness
  pipeline/   intake, previews, runner (resume, needs_input pauses, UI answers)
recipes/      47 motion-graphics recipes (hook, chapter, data, diagram, UI, 3D, CTA…) + _kit motion kit
loops/        41 scene-loop sources + manifest (renders go to ~/.vbase/library)
looks/        atlas · constellation · paper · redroom · slate (+ house-study placeholder)
rules/        plan rules, timing rules, layout grammar, safe zones, filler words
schemas/      JSON Schemas for every file exchanged between stages
assets/       OFL fonts, Lucide icons, map geometry, self-made SFX
vendor/       HyperFrames skills (LICENSE + NOTICE kept), VERSIONS.md
tests/        unit, golden (synthetic) and HyperFrames contract tests
docs/         licenses ledger, study notes, recipe authoring, buyer README, filming guide
```

---

## Setup and quickstart

Requirements:
- macOS or Linux (Windows launcher included),
- Python 3.11 through [uv](https://docs.astral.sh/uv/),
- Node ≥ 22.19,
- ffmpeg.

```bash
uv sync --extra dev          # Python engine + test deps
npm ci                       # HyperFrames renderer + three.js / rapier / d3 for recipes
bin/vbase setup              # detect machine, check tools, download models (one-time, ~10 min)

# synthetic end-to-end run, no AI
bin/vbase fixtures make
bin/vbase new demo tests/fixtures/generated/synth_talk_9x16.mp4 --mode auto --cta comment
bin/vbase run demo --no-ai

# Match mode, driven by Claude Code
claude --plugin-dir .        # then type: /vbase my_take.mp4 match ref.mp4
```

Tests:
- `.venv/bin/python -m pytest -q tests` runs everything.
- Add `-m "not slow"` for the fast set.
- Tests that touch the renderer need `npm ci` first.

---

## CLI reference

Every command prints JSON on stdout.

| Command | Purpose |
|---|---|
| `setup` · `bench` · `update` | first-run setup, machine tier, incremental model/library updates |
| `check-input <file> --kind video\|image\|ref` | check one input as it arrives |
| `new <project> <videos…> [options]` | create a project from the intake |
| `run <project> [--until STAGE] [--no-ai]` | run or resume the pipeline; stops at `needs_input` |
| `status <project>` | project state as JSON |
| `analyze` · `validate` · `previews` · `assets` · `compose` · `critic-measure` · `render` · `finish` `<project> [--force]` | run one stage |
| `study-ref [project] [--file] [--out] [--house DIR]` | measure a reference (Match mode / house looks) |
| `plan-context` · `submit-plan` · `pick` · `submit-fixes` · `notes` | answer the pauses |
| `usage` · `eval` · `fixtures` · `recipes` · `loops` · `looks` · `memory` | bookkeeping, evaluation and library tools |

---

## FAQ

**Does it need an OpenAI / Anthropic / ElevenLabs key?**
No. Transcription, VAD, face tracking and rendering all run locally. Creative decisions come from Claude Code running as the *driver*, using the user's own Claude login, or from the rule-based planner with `--no-ai`.

**Does the engine upload my video anywhere?**
No. The engine has no network calls apart from one-time model and library downloads in `vbase setup`, and fetching a YouTube reference you supply. In Claude Code mode, Claude reads the contact sheets and JSON the engine writes, through Claude Code's normal tools.

**Is "cloning" copying someone's video?**
No. Match mode measures pacing, cut rhythm, caption style, palette and layout, then rebuilds that *style* with your footage, bundled open fonts and its own motion recipes. Footage, music, voice, words and logos are never copied.

**Can I run it without Claude at all?**
Yes: `vbase run <proj> --no-ai`. You get the heuristic planner, an automatic look pick and measured checks without the vision critic. Quality is lower, and Match mode's style study is unavailable.

**How does a UI hook in?**
Spawn the CLI, poll `state.json`, tail `events.jsonl`, answer `needs_input` with the matching command, then run again. See [Integrating a UI](#integrating-a-ui--the-contract).

**What happens if it crashes halfway?**
Run `vbase run <project>` again. Finished stages are skipped by input hash, and it resumes at the first stale stage. `--force` on a single stage rebuilds just that stage.

**Which inputs work best?**
- One English talking-head take, about 60 s or less, ideally vertical 1080p with clean audio.
- Horizontal video is cropped with a face-tracked 9:16 frame.
- WhatsApp-compressed or very quiet audio triggers a warning.
- See `docs/filming-guide.md`.

**How long does a run take?**
- Analysis targets ≤ 4 min of CPU for a 60 s clip.
- The full run depends on the machine tier set by `vbase bench`.
- Real-clip budgets are not measured yet (see Status).

**Where does music come from?**
The music index, fitting and ducking are built, but the licensed track library is **not** in this repo. Add tracks under `assets/music/library/`. SFX are self-made and included.

**Can I add my own motion graphics?**
Yes. Add a recipe under `recipes/` following `docs/recipe-authoring.md` and `schemas/recipe.schema.json`, then check it with `vbase recipes test <id>`.

**Can I add a new look?**
Add `looks/<name>/style.json`, which must validate against `schemas/style.schema.json`. You can also let Match mode generate one from a reference.

**Why HyperFrames instead of Remotion / After Effects?**
Compositions are plain HTML/JS (GSAP, three.js, rapier), so recipes are small, testable and renderable headless. The CLI is pinned and runs with telemetry off.

**Which platforms are supported?**
macOS is tested end to end. The Windows and Linux code paths are unit-tested with mocks, but not yet installed on a fresh machine.

---

## Status and known gaps

See `BUILD_STATUS.md` for the per-phase table. In short:
- **Done** (on synthetic fixtures): analysis, cut engine, compositor, 47 recipes, 41 loops, plan validation and repair, looks and previews, critic loop, audio chain, taste memory, eval harness.
- **Pending:**
  - The looks are placeholders until the house study is run on real references.
  - The music library is empty.
  - Golden tests on hand-labeled real clips, real-clip time budgets and fresh-machine installs on Windows are not done.
- **Not in this repo:**
  - any UI,
  - demo renders,
  - reference videos,
  - model weights (downloaded at setup).

---

## Licenses

Every third-party component, model and asset was checked from a primary source. The ledger is in `docs/licenses.md`. Only permissive parts are bundled; model weights are downloaded at setup from their upstream sources. Vendored HyperFrames skills keep their `LICENSE` and `NOTICE`.
