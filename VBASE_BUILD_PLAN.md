# VBase: Build Plan (v2, final) for the AI That Builds It

> **Who this is for:** an AI coding agent (Claude Code) that builds VBase from an empty repository.
> **How to work:** read this whole file first, then do the phases in §20 in order. Keep going without waiting for
> approval. Stop and ask the owner **only** when:
> 1. **a real blocker** comes up: a missing file, a missing key, a license you cannot settle, or a product decision
>    this file does not cover; or
> 2. **the one planned review** is reached: the B-roll gallery at the end of Phase 5 (§20). It is the biggest
>    quality risk, so the owner looks at it before the rest is built on it.
>
> At the end of every phase, write `demos/P<n>/REPORT.md` (what works, measured timings, eval scores, known gaps) and
> leave the demo videos next to it. Then continue.
> **Never claim something works without running it and showing the output.**

> **BUILD MODE: STRUCTURE FIRST (the owner's instruction, which overrides the phase order in §20).**
> Build the workflow itself, not edits of real videos. Build the complete plugin: the orchestrator skill (`/vbase`),
> the subagents (critic, style-study, insert-worker), the engine and CLI, the schemas, setup, the compositor, the
> recipe library and the runtime intake. When a customer later types `/vbase`, the workflow **asks** for their
> inputs (§7.1).
> - **No videos are needed to build the structure.** Test with synthetic fixtures: a generated test-pattern clip with
>   a TTS or tone voice, and hand-written `vup.json` / `edit_plan.json` samples.
> - **Recipes** are tested with their `test_props`, which needs no footage.
> - **The house looks** start as placeholder `style.json` files until `refs/house/` is provided.
> - **Do not stop because `refs/house/` or `test-clips/` is empty.** Mark the steps that need them (house-look
>   measurement, golden tests, timing budgets, eval targets) as `PENDING-INPUT` in the REPORT and carry on.
> - Real-video runs start only when the owner says "start the workflow".

---

## 0. What VBase is

VBase is a **Claude Code plugin sold as a product**. A customer gives it a raw video of one person talking to camera
(English, under about 1 minute). VBase edits it automatically into a high-retention short for YouTube Shorts and X,
in the style of the owner's reference videos:

- **Pacing:** speech starts on frame 0 and the hook lands in the first 3 s (a number, a promise and an audience).
  A title card sits on top of the hook. The first cutaway comes at about 4 s, and after that something on screen
  changes every 1.5 to 2.5 s.
- **Speech:** pauses and fillers are cut (fast, about 210 words per minute). One deliberate dramatic pause is allowed.
- **Captions:** 1 to 3 white words at a time, word by word. One emphasis word per sentence, in a huge condensed
  all-caps font. Some words sit behind the speaker's head.
- **Chapter map:** a recurring map that comes back at each list item. Variants: numbered cards in a dark red room, a
  glowing node constellation, or a dark map with city pins.
- **B-roll:** mostly full-screen cutaways: mood scenes, places, data cards ("30 MINS everyday"), fake UI cards (chat,
  table, document, newspaper clipping, QR code), icon rows and 3D scenes. Never a lazy half-and-half split screen.
- **Look and sound:** a dark, desaturated grade with ONE accent colour per video, and a continuous music bed under the
  voice. The master is loud and clean. The video ends with a CTA.

Claude Code is the orchestrator. Subagents do the creative side jobs and the critique. **HyperFrames** renders.
Everything runs on the customer's own computer, free, with **no Anthropic API key**: the plugin runs inside the
customer's own Claude Code, the same way HyperFrames' own plugin does. A partner is building a separate UI that will
drive the same engine, so the engine must also run without a chat (§7.4).

---

## 1. Decisions already made (do not re-open them)

| Topic | Decision |
|---|---|
| Distribution | A paid product from day one. Ship only permissively licensed parts (§19). |
| Runtime | A Claude Code plugin that uses the customer's own Claude Code. No API key. Later embedded in a desktop app. |
| Platforms | macOS (Apple Silicon and Intel) and Windows 10/11 are required. Linux is best-effort. **Assume no GPU**, and use one when it is present. |
| Language | English only (v1). |
| Render engine | **HyperFrames** (heygen-com/hyperframes, Apache 2.0). No Remotion. 3D uses three.js inside HyperFrames. |
| Formats | 9:16 in v1. 16:9 comes later, but every layout and schema is aspect-aware from the start. |
| Edit modes | **Match** (edit like a reference video), **Auto** (the AI decides), **Describe** (the customer explains the edit in words). See §6. |
| Look choice | **3 look previews** (still frames), then the customer picks one, then the full render. |
| Style sources | Built-in house looks, measured from the owner's reference videos, plus looks studied from a customer's reference video. |
| Music | A shipped library tagged with librosa. ACE-Step 1.5 generates a track at run time only on machines that pass a speed test. |
| Real footage | **No Pexels in v1.** Places become stylised maps and code-made scenes. This is a known gap against the reference style; say so in the buyer README. |
| CTA | The customer picks per video: a comment question, a follow card or a QR lead magnet. |
| Speed target | **Under 20 minutes** for a 1-minute clip on a normal laptop with no GPU. Quality comes first. |

---

## 2. Lessons from the first build (hard rules)

1. **The AI never designs an asset from nothing.** It picks a **recipe ID and props** from a tested library (§10).
   Building a recipe from props is plain code, with no AI involved.
2. **One planning pass.** Code validates the plan and **repairs** small errors itself. Only an unrepairable error goes
   back to the AI, and only for that one beat (§9.3).
3. **The critic works on snapshots before the final render.** There is one final render, plus at most one targeted
   re-render (§14).
4. **At most one text-only card per video.** B-roll never falls back to text cards.
5. **The AI picks word IDs, never timestamps.** Code converts them to frames.
6. **Prove things from the final render**: cut frames, loudness, face visibility.
7. **Test on clean clips** (`test-clips/`). Detect bad input (compressed, quiet or noisy) and warn the customer.
8. **Measure everything:** time per stage, Claude usage per video, and eval scores per phase (§15).
9. **Build a thin end-to-end version first, then deepen it** (Phase 1 builds a walking skeleton).

---

## 3. Phase 0 material: skills, references and tools

Create `_reference/` (git-ignored, never shipped) and `vendor/` (shipped, with licenses). Write what you learn into
`docs/study-notes.md`, one section per item: the method, what VBase reuses, and what to avoid.

### 3.1 Install and use directly (permissive licenses: these do the heavy lifting)
| What | Where | License | Use |
|---|---|---|---|
| HyperFrames CLI | npm `hyperframes`. Pin the latest version and record it in `vendor/VERSIONS.md`. | Apache 2.0 | Render, lint, snapshot, `remove-background` (model u2net_human_seg, Apache), fallback transcription |
| HyperFrames skills | `github.com/heygen-com/hyperframes`: `skills/hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use` | Apache 2.0 | Copy into `vendor/hyperframes-skills/` with LICENSE and NOTICE. The orchestrator, workers and critic read them. |
| HyperFrames catalog | Same repo: `registry/blocks` (213 items) and `registry/components` (239 items) | Apache 2.0 | Raw material for the recipe library (§10) |
| camera-3d-captions skill | `github.com/heygen-com/hyperframes-community-skills` | Apache 2.0 | Method for words behind the head and in depth around the speaker |
| librosa | PyPI | ISC | Music and prosody analysis (§11.3) |
| Fable Five (development only) | `github.com/tenfoldmarc/fable-five` | MIT | Install in your **build** environment. Use `lie-detector` (prove every fix by re-running it) and `architect`. Not shipped. |

**HyperFrames rules:**
- Never use HeyGen sign-in, credits or `media-use generate`. Use local tools only.
- Always pass `--describe false` to `snapshot`.
- Disable or never call the usage `events` beacon.

### 3.2 Study, then rebuild as VBase's own code
These repos have **no license**. Download them into `_reference/`, read them fully, and write VBase's own
implementation. Never copy their code. Customers' VBase never calls them.

| Repo | What to learn |
|---|---|
| `tenfoldmarc/video-edit-skill` | **Ingest:** contact sheets, word timings and a silence map. **Takes and EDL:** pick takes, write the edit list. **Assembly:** constant 30 fps (`setpts=N/30/TB`, `-fps_mode cfr`) with exact frame numbers per segment. **Cutout:** frame-count check, then head position. **Template:** `build.py` keeps proven machinery and only fills content tables. **Checks:** lint, snapshots with a red safe-zone overlay, render, frame-exact cut check. Read `references/gotchas.md` line by line: each gotcha becomes a rule or a test. Also read the subagent brief template (`overlays.md`), the behind-head formula (`layout.md`) and the exact look values (`looks.md`). |
| `tenfoldmarc/reel-style-match-skill` | **Study** a reference: 2 fps contact sheets, frame strips around motion moments, k-means palette plus region samples, cuts and pace, transcript. **Write** `STYLE.md` with a **Vocabulary** of moves, use a motion kit (`blur_in`, `pop_in`, `draw_x`, `roll`, `type_on`…) and apply **one move per beat**. **Deliver:** 10 s preview first, compare sheets, loudness finishing. |
| `tenfoldmarc/cartoon-ad-studio-skill` | `tighten_vo.py` (cap pauses, cut only inside silences, one dramatic beat), `motion_still.py` (jitter-free camera moves over stills), `timeline.py` (shots timed to words), `breakdown.py` and `qa.py` (contact-sheet reviews). |
| `tenfoldmarc/hook-stack-skill` | Word-highlight captions, the hook text and loudness. The **re-listen check**: re-transcribe around every cut and flag clipped words or restarts. |
| `tenfoldmarc/self-improve-skill` | Log approve, change and reject reactions, find patterns, propose rule changes, and apply them after approval. |
| `tenfoldmarc/script-studio` | Only `references/hooks.md`: the four hook surfaces, open loop versus statement, and on-screen hooks of 6 to 9 words. |

### 3.3 Where each studied method lands in VBase
| Method (source) | VBase stage | VBase file(s) |
|---|---|---|
| Ingest: contact sheets, word timings, silence map (video-edit) | Analysis §13 | `engine/analyze/` |
| Last clean take, dead-air cuts, punch-in from 4K (video-edit) | Cut engine §11.2, plan rules §9.4 | `engine/cut/` |
| Constant-frame-rate assembly with exact frames per segment (video-edit) | Normalize + cut engine | `engine/cut/assemble.py` |
| Cutout + frame-count check + head position (video-edit) | Matte for selected beats §13.2, layout §12.3 | `engine/compose/matte.py`, `engine/analyze/face.py` |
| Template whose content tables are filled (video-edit `build.py`) | Compositor and recipes §10, §17 | `compositor/`, `recipes/*/template.html` |
| Insert subagents with a strict brief (video-edit) | Custom inserts §10.5 | `agents/insert-worker.md` |
| Safe-zone overlay, lint, snapshot, look, fix (video-edit) | Compositor `--safe`, critic §14 | `compositor/`, `agents/critic.md` |
| Frame-exact cut check from the render (video-edit) | Post-render checks §14.1 | `engine/critic/cuts.py` |
| Gotchas list (video-edit) | Rules and tests in every phase | `skills/vbase/references/gotchas.md` |
| Reference study (reel-style-match) | House looks §8.2, Match mode §6.1 | `engine/study/`, `agents/style-study.md` |
| Vocabulary, motion kit, one move per beat (reel-style-match) | Style system §8.1 | `looks/*/style.json`, `compositor/motion.js` |
| Preview first, compare sheet, loudness (reel-style-match) | Look previews §8.3, eval §15, finish §11.6 | `engine/finish/`, `engine/eval/` |
| Pause tightening with one dramatic beat (cartoon-ad-studio) | Cut engine §11.2 | `engine/cut/tighten.py` |
| Smooth camera moves over stills (cartoon-ad-studio) | Recipe `push_in_slow`, loop library §10.3 | `recipes/aroll/push_in_slow/` |
| Shots timed to words (cartoon-ad-studio) | Validation: word IDs to frames §9.3 | `engine/validate/` |
| Contact-sheet QA (cartoon-ad-studio) | Critic inputs §14.2 | `engine/critic/sheets.py` |
| Captions, hook text, loudness (hook-stack) | Compositor captions, finish | `compositor/captions.js`, `engine/finish/` |
| Re-listen check (hook-stack) | Cut engine test, critic §14.1 | `engine/critic/relisten.py` |
| Feedback learning (self-improve) | Taste memory §16 | `engine/memory/` |
| Hook surfaces (script-studio) | Plan rules §9.4 | `rules/plan-rules.md` |

### 3.4 Other tools: verify each one, then record it in §19
| Tool | License (verify) | Role |
|---|---|---|
| WhisperX (faster-whisper + wav2vec2 alignment) | BSD-2 (check the alignment model's license) | Primary word-level transcript |
| faster-whisper alone (`word_timestamps=True`) | MIT | Fallback when WhisperX fails to install or is too slow |
| HyperFrames `transcribe` (whisper.cpp / parakeet-mlx) | see repo | Second fallback |
| Silero VAD | MIT | Speech and silence map |
| DeepFilterNet3 | MIT / Apache | Voice cleanup, only when the input needs it |
| SpeechBrain ECAPA | Apache 2.0 (check the model card) | Second-voice check |
| MediaPipe Face Landmarker and Pose | Apache 2.0 | Face and body tracking |
| OpenCV, PySceneDetect | Apache 2.0, BSD-3 | Frame analysis, scene log |
| pyloudnorm | MIT | LUFS measurement |
| ACE-Step 1.5 | MIT code: **verify that the weights and generated audio may be used commercially** | Music |
| three.js, Rapier (`@dimforge/rapier3d-compat`) | MIT, Apache 2.0 | 3D and physics, **baked** to keyframes (seeded). Plain JS, not React. |
| Manim | MIT | **Deferred** (heavy Windows install). Make diagrams as HTML/SVG recipes. |
| video-shotcraft, lemo-opuscar, pixelfx | **Unknown** | Find each repo and check its license. Permissive and useful: turn its techniques into recipes. Otherwise drop it and note why. |
| **Robust Video Matting** | **GPL-3.0** | **Do not ship.** Use HyperFrames `remove-background`. If quality is too low, evaluate a permissively licensed alternative (for example BiRefNet, after checking its license). |

### 3.5 Inputs from the owner
- `test-clips/`: 3 to 5 clean talking-head clips (1080p or 4K, 30 to 60 s). The owner will add them. **If the folder is
  empty when Phase 1 needs it, stop and ask.**
- `refs/house/`: the owner's 3 reference shorts, as files. **They are needed in Phase 0** (§20, P0). If they are
  missing, stop and ask. They are study material and are never shipped.

---

## 4. Customer machines and how rendering works on them

### 4.1 Minimum and recommended specs (put these in the buyer README)
- **Minimum:** macOS 13+ or Windows 10 22H2+ / 11, a 4-core CPU, 8 GB RAM, 12 GB free disk (models, music and scene
  library), Node 22+, ffmpeg, and Claude Code (a current version).
- **Recommended:** 16 GB RAM, Apple Silicon or an NVIDIA GPU with 6 GB or more.

### 4.2 The GPU problem and its fix (mandatory)
**37 HyperFrames catalog blocks need WebGPU**: aurora, godrays, nebula, lens-flare, light-edge, plasma, water, prism,
mesh-gradient, liquid-metal, swirl and others. **About 31 use WebGL or three.js.** On a laptop with no GPU, headless
Chrome either cannot render them or renders them very slowly through software graphics. So B-roll is split into two
kinds:

| Kind | Rendered when | Examples |
|---|---|---|
| **Live recipes** (DOM, SVG, CSS 3D, Canvas 2D: cheap anywhere) | At edit time, with the customer's text, numbers and accent | Data cards, UI cards, chapter maps, maps with pins, icon rows, captions, titles, CSS-3D card stacks |
| **Scene loops** (WebGPU, WebGL, three.js, shaders: heavy) | **Once, at build time**, by the vendor (time does not matter: software WebGPU is fine) | Mood scenes, light leaks, particle fields, 3D environments, the textured backgrounds of chapter maps |

**How scene loops work:**
- **Render:** each loop is 6 to 10 s, 1080×1920, made seamless (crossfade the tail into the head), in neutral or
  greyscale.
- **Encode:** the result is stored as HEVC/H.264, and as VP9 with alpha when it is an overlay.
- **Recolour:** at edit time the loop is recoloured to the look's palette with a gradient map (luminance to palette),
  so one loop serves every look and accent.
- **Text:** live text is layered on top.
- **Delivery:** the library is downloaded at setup with checksums.
- **Size:** about 60 loops in v1. Keep the total under 600 MB.

**Live 3D with the customer's own words** (for example an extruded word): every such recipe also has a **CSS 3D
fallback**. Setup's benchmark (§7.2) decides per machine: live three.js when the GPU tier allows it, the CSS 3D
fallback otherwise.

### 4.3 Claude usage per video (the customer's own plan)
Every video uses the customer's Claude Code plan. Budget per video (log it in `project/usage.json` as text
characters plus image count per stage):
- **Main orchestrator:** intake + **one** planning pass + summaries.
- **Subagents, at most 4:** style-study (Match mode only), at most 2 insert workers (only when no recipe fits), and the
  critic.
- **Critic images:** at most about 24 images per round (contact sheets, not single frames), at most 3 rounds.
- **No AI for:** recipe building, validation, composing, audio or measuring. Those are code.

---

## 5. Architecture

```
 customer video + mode inputs
        │
        ▼
 1 ANALYSIS (code, parallel) ──► vup.json, sheets, prosody, audio quality
        │            ▲
        │   Match: STYLE STUDY (code + style-study subagent) ──► style.json
        ▼
 2 PLAN (orchestrator, ONE pass) ──► edit_plan.json
        │  code: validate + auto-repair ──► storyboard.json
        ▼
 3 LOOK PREVIEWS (code + snapshots, 3 looks, ~1 min) ──► customer picks
        │
        ▼
 4 ASSETS (parallel, mostly code)
    recipes built from props │ scene loops recoloured │ matte for selected beats │
    music fit + SFX │ custom inserts (subagent, rare)
        │
        ▼
 5 COMPOSE (code) ──► HyperFrames project
        │
        ▼
 6 CRITIC (fresh subagent + code checks) on snapshots ──► fix failing beats only (≤3 rounds, keep best)
        │
        ▼
 7 FINAL RENDER ──► post-render checks ──► master ──► deliver ──► notes ──► targeted fix / taste memory
```

---

## 6. The three edit modes

All three produce the same artifacts (`style.json` candidates and `edit_plan.json`), so everything after planning is
shared.

### 6.1 Match: "edit my video like this one"
1. **Input:** the customer gives a reference (a file, or a YouTube link via yt-dlp; Instagram must be uploaded as a
   file in v1).
2. **Study:** `vbase study-ref` measures it: contact sheets, motion strips, palette and region samples, cut and shot
   lengths, words per minute, caption sizes and positions, and time per layout mode.
3. **Style:** the **style-study subagent** reads it and writes `style.json`, plus `STYLE.md` with a Vocabulary and a
   **pacing profile** (first cutaway, change interval, B-roll share, emphasis rate).
4. **Never copied:** footage, frames, music, voice, logos, handle, words or textures. Only the visual language is
   learned.
5. **Previews:** the faithful look plus 2 variants.

### 6.2 Auto: "you decide"
The orchestrator classifies topic and tone and picks the 3 best-fitting house looks.

### 6.3 Describe: "here's how I want it"
The customer's text becomes `style.json` overrides plus plan constraints. The orchestrator shows its reading of the
request in one short table, then previews it plus 2 variants.

---

## 7. Customer workflow, setup and the engine contract

### 7.1 What the customer sees (only 3 stops)
1. **Intake.** The workflow asks for each input in turn, as one guided step:
   1. the video file(s);
   2. optional images: a logo, a profile photo, product or app screenshots for UI cards, and a QR target;
   3. the mode, plus the reference video (Match) or the description (Describe);
   4. the CTA: a comment question, a follow card, or a QR code plus its URL.

   Every input is checked as it arrives: format, length, resolution and audio quality. A problem is reported
   straight away with a fix.
2. **Pick a look:** a 3×3 grid (3 looks × hook, a B-roll beat and an emphasis beat), plus one line per look.
3. **Delivery and notes:** the video, a phone copy and a short summary. Notes lead to a targeted fix and a
   re-render.

Everything else runs on its own, with short progress lines.

### 7.2 First-run setup: `vbase setup`
- **Detect** the OS, CPU, RAM, GPU (CUDA, Apple MPS or none) and free disk. Write `.platform.json` with the exact
  commands for this machine.
- **Check** ffmpeg/ffprobe, Node 22+ and Python. Print the exact install line (`winget` or `brew`) for anything
  missing, then wait.
- **Python:** create the environment with **uv** (pinned Python 3.11, a lockfile, CPU torch by default, CUDA or MPS
  when detected).
- **Download** models and libraries with progress, checksums and resume: WhisperX `medium.en` + the alignment model,
  Silero, the MediaPipe tasks, ECAPA, DeepFilterNet3, u2net, the music library, the SFX pack and the scene-loop
  library.
- **`vbase bench`** (about 60 s) measures:
  - transcription speed;
  - live recipe render fps;
  - whether WebGL/three.js works and how fast;
  - an ACE-Step test (only if a GPU exists).

  It writes the **machine tier** (`low`, `mid` or `high`) to `.platform.json`. The tier picks the Whisper model, live
  versus CSS-fallback 3D, ACE-Step on or off, and render workers.
- **Self-test render** (5 s), then print READY. Ask one optional question: the default CTA and handle.

### 7.3 Robustness
- **Stages and cache:** every stage writes its outputs plus a `stage.done` marker with the input hash. `vbase run`
  resumes from the first stage that is missing or stale. Analysis is cached per input file hash.
- **Errors:** every command exits non-zero with a one-line, plain-English reason and a fix. Raw stack traces go to
  `logs/`.
- **Updates:** `vbase update` checks plugin, model and library manifests (versioned) and downloads only what changed.

### 7.4 Commands and UI contract
```
vbase setup [--check] | vbase bench | vbase update
vbase new <project> <video...> --mode match|auto|describe [--ref <file|url>] [--describe "<text>"] --cta comment|follow|qr [--qr-url ...]
vbase run <project>                 # runs/resumes the whole pipeline, pausing only at needs_input
vbase analyze | study-ref | validate | previews | pick <look> | assets | compose [--safe] | critic-measure | render [--draft] | finish  <project>
vbase notes <project> "<customer notes>"     # targeted fix + re-render
vbase eval [--clips test-clips/] [--phase Pn]  # §15
vbase status <project>              # JSON
```
- **UI contract:**
  - `project/state.json` holds the stage, progress from 0 to 1, and `needs_input` (null, or
    `{type: "pick_look", options: [...]}` and so on).
  - `project/events.jsonl` is an append-only event log.
  - In Claude Code the orchestrator asks with AskUserQuestion. A UI reads `needs_input` and answers via
    `vbase pick` / `vbase notes`.
  - The engine never depends on chat.

---

## 8. Style system

### 8.1 `style.json` (one per look)
```json
{
  "id": "redroom", "name": "Red Room",
  "grade": {"lut": "luts/redroom.cube", "css_filter": "contrast(1.08) saturate(.78) brightness(.92)", "subject_lift": 0.06, "vignette": 0.45},
  "palette": {"bg": "#0B0B0D", "ink": "#F4F1EC", "muted": "#8A8680", "accent": "#E0352B", "gradient_map": ["#050506", "#2A0F0E", "#E0352B", "#F4F1EC"]},
  "fonts": {"caption": "Inter Tight 800", "emphasis": "Anton", "label": "JetBrains Mono 500"},
  "captions": {"words_per_group": [1, 3], "size_px": 78, "emphasis_size_px": 300, "case": "lower", "emphasis_case": "upper",
               "position": "chest_band", "entrance": "blur_pop", "exit": "blur_out", "shadow": "soft_halo"},
  "motion": {"vocabulary": ["blur_pop", "slam", "draw_x", "count_roll", "push_in"], "ease_in": "power3.out", "cut_punch": 1.05},
  "pacing": {"first_cutaway_s": 4.0, "change_every_s": [1.5, 2.5], "broll_share": [0.35, 0.55], "max_text_cards": 1},
  "chapter_map": "chapter.red_room_cards",
  "scene_loops": ["mood.dark_room_godrays", "mood.dust_particles", "mood.red_haze"],
  "sfx": {"set": "soft", "max_per_10s": 4, "gain_db": -8},
  "music": {"moods": ["dark", "driving"], "bpm": [90, 130], "duck_db": -18}
}
```

### 8.2 House looks
- **Phase 0:** measure `refs/house/` with `study-ref` to get `looks/house-study/` (STYLE.md, Vocabulary, pacing
  profile, palettes and type sizes). This also sets the **target metrics** for the eval (§15).
- **Phase 4:** build the first look, Red Room, from that study.
- **Phase 8:** reach **at least 5 looks**: Red Room, Constellation, Atlas (dark map with pins), plus 2 neutral looks
  for non-tech topics.
- **Each look has:** `style.json`, a code-generated `.cube` LUT, a chapter-map recipe, scene-loop picks and
  `looks/<id>/preview.jpg`.

### 8.3 Look previews
- **Build:** the compositor builds the 3 candidate looks.
- **Snapshot:** `hyperframes snapshot --at <hook mid>,<first B-roll mid>,<an emphasis word> --describe false` runs
  for each.
- **Grid:** the frames are tiled into a labelled 3×3 grid.
- **Budget:** at most 90 s in total, with no full render.

---

## 9. The orchestrator's single planning pass

### 9.1 Input (compact)
- `vup.json` → words (id, text, start, end, flags), sentences, takes, pauses, prosody and emphasis candidates.
- `sheets/aroll.jpg` and the face summary.
- Mode inputs (the Match `style.json`, the Describe text, or nothing).
- `recipes/menu.json`: id, purpose, layouts, duration range, a one-line props schema and tags. **≤ 6k tokens.**
- `rules/plan-rules.md` (§9.4).

### 9.2 Output: `edit_plan.json`
```json
{
  "keep": {"drop_word_ids": ["w12","w13","w40-w47"], "dramatic_pause_after": "w88", "hook_hoist": null},
  "theme": {"topic": "...", "tone": "urgent", "accent_override": null, "look_candidates": ["redroom","atlas","constellation"]},
  "title_card": {"text": "3 SKILLS that pay ₹1L/month", "until_word": "w9"},
  "beats": [
    {"id": "b1", "from": "w1", "to": "w9", "purpose": "hook", "layout": "AROLL_TEXT_BEHIND",
     "visual": {"recipe": null}, "emphasis": ["w5"], "behind_head": ["w5"]},
    {"id": "b2", "from": "w10", "to": "w18", "purpose": "list_item", "layout": "FULL_GRAPHIC",
     "visual": {"recipe": "chapter.red_room_cards", "props": {"active": 1, "items": ["Excel","SQL","Python"]}}, "emphasis": ["w14"]},
    {"id": "b3", "from": "w19", "to": "w24", "purpose": "stat", "layout": "FULL_GRAPHIC",
     "visual": {"recipe": "data.big_number", "props": {"value": 30, "unit": "MINS", "label": "everyday", "land_at": "w21"}}, "emphasis": ["w21"]}
  ],
  "cta": {"type": "comment", "text": "Which one are you starting with?", "from": "w140"}
}
```

### 9.3 Validation and auto-repair: `vbase validate` (code)
- **Word IDs:** they must exist. Beats must be contiguous and cover every kept word; gaps are filled by extending a
  neighbour.
- **Durations:** clamped to the recipe's range by moving edges to the nearest word boundary. Beats shorter than
  0.6 s are merged.
- **Pacing:** computed **exactly from the timeline** (not from pixels).
  - The first cutaway must come at ≤ 4.5 s; if not, the nearest eligible beat becomes a punch-in.
  - No interval longer than 2.5 s without a visual event; if there is one, a punch-in, an emphasis slam or a push-in
    is inserted.
- **Layout grammar:** a forbidden layout/purpose pair is swapped to the first allowed layout (§12.2).
- **Props:** checked against the recipe's JSON Schema, with defaults filled in. A missing **required** prop sends
  **that one beat** back to the AI with the exact error (at most 2 tries), then falls back to the recipe's
  `fallback` recipe (never a text card).
- **Face** on screen for the hook and CTA. **Text-only cards ≤ 1.**
- **Output:** `storyboard.json` (frames) and `validate_report.json` (every repair).

### 9.4 Plan rules (`rules/plan-rules.md`)
- **Speech on frame 0. Hook** = a number, a promise and an audience. A later self-contained sentence may be hoisted to
  the front when it is a stronger hook (flag it in the summary).
- **Title card** over the hook: 6 to 9 words, **never the same words as the spoken line** (the four-surfaces rule).
- **Cuts:** drop fillers, false starts and abandoned retakes (keep the last clean take). Pause caps as in §11.2.
  At most one dramatic pause.
- **Emphasis:** one emphasis word per sentence, chosen from `emphasis_candidates` plus meaning.
- **Lists:** the chapter map appears at every list item: same recipe, next item active.
- **B-roll order:** a live recipe or scene loop with a live overlay, then an A-roll punch-in. A text card is the last
  resort (max 1).
- **Split screen** only when the description or reference asks for it.
- **Places:** a map recipe or a scene loop with a location label. Never pretend to be real footage.

---

## 10. B-roll: recipes and scene loops (the main fix)

### 10.1 Recipe format
```
recipes/<category>/<id>/
  recipe.json        # id, kind: live|loop_overlay, purpose[], layouts[], duration [min,max], props JSON Schema,
                     # fallback, gpu: none|webgl|webgpu, css3d_fallback: id|null, tags, source block + license
  template.html      # HyperFrames composition; {{props}} + CSS variables from style.json
  build.mjs          # fills the template; bakes physics/3D keyframes when needed (seeded)
  preview.jpg/.mp4   # rendered under 2 looks
  test_props.json    # 3 prop sets for the test
```

### 10.2 Required live recipes (at least 30, adapted from catalog items; record each source)
| Category | Recipes | Start from |
|---|---|---|
| Chapter maps | `chapter.red_room_cards`, `chapter.constellation_nodes`, `chapter.dark_map_pins`, `chapter.split_flap_list` | `constellation-hub`, `split-flap-board`, `world-map`, `canopy-part-title`, `cuboid-carousel` (each over a recoloured scene loop) |
| Data cards | `data.big_number`, `data.count_up`, `data.progress_stat`, `data.bar_compare`, `data.line_trend`, `data.percent_ring` | `count-up`, `number-pop-in`, `mk-progress-stat`, `data-chart`, `bar-chart-race`, `conic-progress-ring`, `decline-chart` |
| Fake UI | `ui.chat_thread`, `ui.ai_answer`, `ui.table_card`, `ui.doc_page`, `ui.newspaper_clip`, `ui.qr_card`, `ui.notification_stack`, `ui.social_post`, `ui.search_bar`, `ui.terminal` | `chat-thread`, `claude-exchange`, `chatgpt-exchange`, `notes-reveal`, `news-ticker`, `notification-cascade`, `x-post`, `reddit-post`, `terminal-simulator`, `code-typing` |
| Places | `place.city_pin_map`, `place.flight_arc`, `place.country_highlight`, `place.skyline_svg` | `world-map`, `us-map-flow`, `nyc-paris-flight`, `spain-map` |
| Icons and diagrams | `diag.icon_row` (Lucide ISC / Tabler MIT / Phosphor MIT), `diag.flow_steps`, `diag.vs_compare`, `diag.checklist`, `diag.timeline` | `flowchart`, `flowchart-vertical`, `marker-checklist-card`, `stagger-cascade`, `icon-swap` |
| A-roll treatments | `aroll.punch_in`, `aroll.push_in_slow`, `aroll.whip_to_broll`, `aroll.freeze_label`, `aroll.text_behind_head` | `whip-pan`, `freeze-frame-dressing`, `cinematic-zoom`, camera-3d-captions method |
| Overlays | `ovl.top_panel_card` (≤ 20% height), `ovl.lower_label`, `ovl.side_callout` | `lt-*`, `spotlight-card` |
| 3D with text | `3d.extruded_word`, `3d.card_carousel`, `3d.orbiting_cards` (each with a CSS 3D fallback) | `extruded-logo`, `cuboid-carousel`, `three-orbiting-cards` |
| Hook and CTA | `hook.title_card`, `cta.comment_card`, `cta.follow_card`, `cta.qr_card` | `cta-lockup`, `cta-close`, `x-follow-card` |

### 10.3 Required scene loops (at least 40, pre-rendered at build time)
| Group | Loops | Made from |
|---|---|---|
| Mood rooms | dark room godrays, red haze, dust particles, window light sweep, rain on glass, smoke drift | `godrays`, `light-edge`, `organic-light-leak-overlay`, `water`, `fractal-noise` |
| Abstract energy | nebula drift, starfield push, aurora wash, plasma glow, ripples, flowing gradient, worley cells | `nebula`, `starfield`, `aurora`, `plasma`, `ripples`, `flowing-gradient`, `worley-noise` |
| Tech / data | node network drift, grid tunnel, code rain, hologram scan, oscilloscope trace | `constellation-hub`, `gallery-tunnel`, `hologram`, `oscilloscope-trace` |
| Places (stylised) | night city grid, globe spin, highway lights, skyline parallax | `world-map`, three.js scenes |
| 3D objects | falling blocks (Rapier, baked), rotating monolith, floating cards, extruded shapes | three.js + Rapier |
| Light overlays (alpha) | light leaks, lens flare sweep, film dust (subtle) | `light-leak`, `lens-flare` |

Each loop: neutral or greyscale, seamless, 6 to 10 s, with a manifest entry (mood tags, brightness, motion energy and
the best text-safe area). At edit time, `ffmpeg` (or a HyperFrames CSS filter) applies the look's
**gradient map** and grade, then the live text and overlay recipes go on top.

### 10.4 Recipe and loop rules
- **Duration:** any duration in range. The key moment (number lands, line draws) is set by a prop and can be synced
  to the emphasis word.
- **Text size:** ≥ 40 px on full-screen recipes and ≥ 28 px on overlays (at 1080 wide). Nothing readable outside
  the safe zone.
- **Determinism:** seeded randomness only, no network, local fonts and icons.
- **Tests:** each recipe renders 3 `test_props` × 2 looks. Lint must be 0, frame counts correct, no blank frames, and
  the text boxes inside the safe zone.
- **Gallery:** `vbase recipes gallery` writes `demos/recipes/gallery.mp4` and `gallery.jpg` (every recipe and every
  loop under 2 looks). **This is the owner review at the end of Phase 5.**
- **Quality bar:** every frame should look like a frame from a premium explainer short, not a slide.

### 10.5 Custom inserts (rare)
These are used only when nothing in the library fits. Allow at most 2 per video.
- **Who builds it:** an **insert-worker subagent** builds one short composition from a strict brief.
- **What the brief fixes:** size and duration, beats locked to word times, the style tokens, and a transparent VP9 WebM
  as output.
- **Checks:** alpha verified, lint 0, snapshots looked at.
- **Promotion:** inserts that keep coming back across eval runs get promoted into recipes.

---

## 11. Audio

### 11.1 Input analysis and cleanup
- **Measure:** integrated loudness, peak, noise floor (RMS of the non-speech parts) and **bandwidth** (99% spectral
  rolloff below about 8 kHz means compressed or messaging-app audio). Bad input: warn the customer at intake.
- **DeepFilterNet3** only when SNR is low. Never on clean audio.
- **Second voice:** ECAPA embedding per sentence. Sentences far from the main speaker are flagged and dropped by
  default.

### 11.2 Cutting speech
- Cut only inside silences (VAD plus word gaps), never inside a word. Use 20 to 30 ms audio crossfades.
- Maximum gap inside a sentence 0.12 s, between sentences 0.20 s, plus one optional dramatic pause of 0.5 to 0.8 s.
  Target 200 to 220 words per minute and report the actual number.
- **Fillers:** Whisper often leaves "um" and "uh" out of the transcript. The **primary** detector is sound with no
  word (VAD speech or RMS energy inside a gap with no transcribed word, 80 to 900 ms). The secondary detector is a
  verbatim prompt plus the filler list: um, uh, er, ah, hmm, plus "like", "you know", "I mean", "basically",
  "actually" and "so" at the start of a sentence, judged in context.
- **Retakes:** a repeated n-gram (≥ 3 words) within 15 s. Keep the last complete clean take.

### 11.3 librosa jobs (ISC license)
| Job | Functions | Result |
|---|---|---|
| Music library index (build time) | `beat.beat_track`, `onset.onset_strength`, `feature.rms`, `segment.recurrence_matrix`, `segment.agglomerative` | `music/index.json`: tempo, beat and downbeat grid, energy curve, sections, loop points, mood tags |
| Fit the music to the video | beat grid + sections | A downbeat or rise lands at the hook end (~3 s), the track ends on a phrase boundary at the CTA, seamless loop when too short |
| Beat-aware cuts and SFX | `util.match_events` | Snap B-roll cuts and SFX to beats within ±80 ms. **Word sync always wins.** |
| Emphasis candidates | `pyin`, `feature.rms`, word duration | Top 1 to 2 words per sentence → `prosody.emphasis_candidates` |
| Dramatic pause candidates | RMS + pitch fall at sentence ends | Best spot for the one dramatic pause |
| Audio QA | `feature.spectral_rolloff`, `feature.rms`, `onset.onset_detect` | Compressed-input detection; clipped word at a cut (an onset cut at the edge), together with re-transcribing ±0.5 s |
| Ducking | voice `feature.rms` | Music gain curve: −18 dB under speech, back up in gaps longer than 0.4 s and in pure B-roll |

**Not librosa:** LUFS (pyloudnorm or ffmpeg loudnorm), denoising (DeepFilterNet), VAD (Silero), encoding (ffmpeg).

### 11.4 Music
- **Library (default):** 60 to 100 instrumental tracks (dark-driving, tense, uplifting, calm-tech, cinematic), 60 to
  120 s each. They are downloaded at setup, never stored in git, and indexed by librosa.
  - **Source A:** vendor-generated with ACE-Step 1.5, **only if the weights and output license allow commercial
    use**.
  - **Source B:** CC0 tracks with recorded provenance.
  - If neither works, stop and ask the owner (a blocker).
- **ACE-Step at run time:** only on the `high` tier, when the benchmark says a 60 s track takes under 3 min.
  Otherwise use the library.

### 11.5 SFX
- **Pack:** CC0 only, with `provenance.csv`. Sounds: whoosh (short and long), pop, click, riser, hit, typewriter,
  swoosh-up, shutter, soft impact. No sparkle, chime or ping sounds.
- **Placement:** on cutaway entrances, chapter-map changes and emphasis slams. At most 4 per 10 s. Always under the
  voice. Beat-snapped where possible.

### 11.6 Mix and master
- **Voice chain:** high-pass at 80 Hz, de-ess, compression (3:1, around −18 dB), then a limiter.
- **Music:** ducked by the librosa envelope. **SFX:** placed through a lane allocator (overlapping media needs
  separate tracks).
- **Master:** −14 LUFS integrated, true peak ≤ −1.0 dBTP (two-pass loudnorm). The voice must be measurably louder
  than the music in every speech window.
- **Deliver:** the full render (crf 14 to 18) plus a phone copy at 1080×1920 (crf ~21, under 30 MB, never 720p).

---

## 12. Layout grammar

### 12.1 Layout modes (enum, aspect-aware)
`AROLL_FULL`, `AROLL_PUNCHIN`, `AROLL_TEXT_BEHIND`, `AROLL_TOP_CARD` (≤ 20% of the height), `AROLL_LOWER_LABEL`,
`FULL_BROLL`, `FULL_GRAPHIC`, `BROLL_WITH_VOICE_CAPTIONS`, `SPLIT` (**off by default**).

### 12.2 Purpose → allowed layouts (the first is the default)
| Purpose | Allowed |
|---|---|
| hook | AROLL_TEXT_BEHIND, AROLL_FULL, AROLL_PUNCHIN (face always on screen) |
| list_item / chapter | FULL_GRAPHIC |
| stat / number | FULL_GRAPHIC, AROLL_TOP_CARD |
| place | FULL_BROLL |
| mood / emotion | FULL_BROLL, AROLL_PUNCHIN |
| product / tool / app | FULL_BROLL, AROLL_TOP_CARD |
| proof / quote / news | FULL_BROLL |
| explanation / concept | FULL_GRAPHIC, FULL_BROLL, AROLL_TEXT_BEHIND |
| personal story | AROLL_FULL, AROLL_PUNCHIN |
| cta | AROLL_FULL + a CTA card (face always on screen) |

### 12.3 Placement (9:16, 1080×1920)
- **Safe zone** (conservative default for Shorts, Reels and X; values in `rules/safe_zones.json`): top 220 px clear;
  nothing readable below y = 1470; sides 35 px; the right 100 px clear from y = 1155.
- **Face:** never cover the face box (eyes to chin from MediaPipe, plus a 6% margin).
- **Behind-head words:** baseline about 30% of the x-height below the head top, so at least 70% of each letter shows.
  If the head moves more than 4% of the frame height during the word, place the word in front over the chest
  instead.
- **Captions** sit centred in the chest band (y ≈ 950 to 1300) unless the look says otherwise.
- **Cuts:** every cut gets the look's cut punch (scale 1.05 → 1 over about 0.3 s) or a push-in.

---

## 13. Analysis: the Video Understanding Package

### 13.1 `vbase analyze` (parallel; each step is timed)
| Step | Tool | Output |
|---|---|---|
| Normalize | ffmpeg: constant 30 fps, 48 kHz | `work/src_cfr.mp4` + frame count |
| Transcript | WhisperX (model by tier: `medium.en` or `small.en`, int8 on CPU) + alignment. Fallbacks: faster-whisper word timestamps, then HyperFrames transcribe | `words[]` (id, text, start, end, confidence) |
| Speech map | Silero VAD | `speech[]`, `pauses[]` |
| Flags | code | `words[].flags`: filler, false_start, retake, other_voice, low_conf; `gap_sounds[]` |
| Prosody | librosa | `prosody[]` + `emphasis_candidates` |
| Audio quality | librosa + pyloudnorm | loudness, noise floor, bandwidth, `needs_cleanup` |
| Face and body | MediaPipe at 10 fps, interpolated | head box, eye-to-chin band, head top, body box, motion score |
| Scenes and takes | PySceneDetect + transcript | `scenes[]`, `takes[]` |
| Visual quality | OpenCV | sharpness, exposure, colour cast, source resolution (limits punch-in zoom) |
| Contact sheet | ffmpeg | `sheets/aroll.jpg` |

### 13.2 Person matte: only where needed
The matte is **not** made during analysis. After planning, only beats whose layout needs a matte
(`AROLL_TEXT_BEHIND`, anything "behind the speaker") are cut as sub-clips with 0.5 s of padding and run through
`hyperframes remove-background`. Frame counts are verified. The hook's matte may be started speculatively during
planning, because hooks usually use text behind the head.

---

## 14. Critic (a separate subagent with a fresh context)

### 14.1 Measured by code: `vbase critic-measure` (pass/fail with numbers)
- **Timeline** (exact, from `storyboard.json`):
  - first word ≤ 0.15 s; title card by 0.3 s;
  - first cutaway ≤ 4.5 s; no gap longer than 2.5 s without a visual event;
  - words per minute between 195 and 230; at most one pause longer than 0.4 s;
  - captions 1 to 3 words; one emphasis word per sentence;
  - text-only cards ≤ 1; top cards ≤ 20% of the height; no SPLIT unless enabled.
- **Layout** (from the compositor's layout boxes, not guessed):
  - no readable element outside the safe zone;
  - no text box overlapping the face box;
  - behind-head words keep at least 70% of the letter area visible.
- **Post-render:**
  - face visible (MediaPipe) through the hook and CTA;
  - cut frames clean (last before and first after every cut, from the render);
  - no black or blank frames;
  - −14 ± 1 LUFS and true peak ≤ −1.0;
  - voice above music in speech windows;
  - no clipped words (librosa onsets plus re-transcribing ±0.5 s at each cut).

### 14.2 Taste (the critic reads images)
- **Input:** a contact sheet per beat (start, middle, end frames), the hook strip at 4 fps, `style.json`, and each
  beat's purpose and spoken text. **Not** the orchestrator's reasoning.
- **Score each beat** from 1 to 5: readable on a phone, says what is being said, premium (one idea on screen, clean
  in and out), matches the look, accent used once.
- **Output:** `critic/fixes.json`, only for beats scoring under 3 or failing a measured rule. Each fix is concrete
  ("b7: number lands 0.4 s after 'thirty'; set props.land_at=w21") and names the cheapest fix: props, then a
  different recipe, then the layout.

### 14.3 Loop
- **Rounds 1 to 3** run on snapshots. Only failing beats are rebuilt. Each round is scored, and the best version is
  kept.
- **Then:** the final render and the post-render checks. If anything fails, one targeted fix and one re-render.
- **Deliver** the best version. List any remaining issues honestly in the summary.

---

## 15. Eval harness: the objective quality bar

`vbase eval` runs every clip in `test-clips/` end to end (Auto mode, plus Match mode against one house reference).
It writes `demos/P<n>/eval/`:
- **Metrics versus targets:** first cutaway, the distribution of change intervals, B-roll share, caption words per
  group, emphasis rate, words per minute, LUFS. The targets come from the **house reference study** (§8.2), and each
  metric is scored by its distance to the reference values.
- **Side-by-side compare sheets:** the VBase output next to the matching moments of the house references (structure
  and pacing only; these sheets are internal and never shipped).
- **Rubric score:** a fresh critic subagent scores 5 sample beats per video on the 1 to 5 scale from §14.2.
- **Text-card count, fallback count, validation repairs**, time per stage and Claude usage per stage.
- **Comparison with the previous phase's eval.** A regression (a lower score, or a slower stage) must be fixed or
  explained in the REPORT.

---

## 16. Taste memory (Phase 10)
- `~/.vbase/memory/feedback.jsonl`: look picks, notes, accepted and rejected fixes, with context (look, recipe,
  purpose).
- `~/.vbase/memory/taste.md`: the customer's confirmed rules ("never serif", "bigger captions", "accent = teal").
- **Proposals:** every 5 videos, or on request, propose at most 3 rule changes based on the log. Apply them only
  after a yes.
- **Precedence:** the customer's words in the current request, then memory rules, then look defaults.

---

## 17. Plugin and repository layout

```
vbase/
  .claude-plugin/plugin.json
  skills/vbase/SKILL.md               # runtime playbook for the orchestrator: stages, the 3 stops, rules, commands, usage budget
  skills/vbase/references/            # plan-rules.md, layout.md, gotchas.md (grows every phase), looks.md
  agents/critic.md                    # fresh context; tools: Read, Bash (vbase commands only)
  agents/insert-worker.md             # rare custom inserts, strict brief
  agents/style-study.md               # Match mode + house-look study
  engine/                             # Python (uv), CLI `vbase`
    analyze/ study/ cut/ audio/ plan/ validate/ compose/ critic/ finish/ eval/ memory/ platform/
  compositor/                         # HyperFrames project template + JS helpers (motion kit, lane allocator, safe guide, gradient map)
  recipes/                            # live recipes §10.2
  loops/                              # scene-loop sources + build scripts §10.3 (rendered files are downloaded, not in git)
  looks/                              # §8
  schemas/                            # vup, edit_plan, storyboard, style, recipe, loop manifest (JSON Schema)
  rules/                              # plan-rules.md, safe_zones.json, fillers.txt
  vendor/                             # hyperframes skills (+LICENSE/NOTICE), VERSIONS.md
  assets/fonts/ (OFL)  assets/sfx/ (CC0 + provenance.csv)  assets/icons/
  tests/                              # unit + golden tests
  demos/                              # per-phase demos, REPORT.md, eval/, timing
  docs/study-notes.md  docs/licenses.md  docs/filming-guide.md  docs/buyer-README.md
  _reference/  refs/  test-clips/     # git-ignored
```

---

## 18. Product notes for the owner (do not build these in v1; list them in the Phase 10 report)
- **Source visibility:** a Claude Code plugin ships readable source. Options: a license-key check on `vbase setup`
  and `vbase update` (the downloadable libraries are gated by the key); moving the most valuable parts (recipes,
  loops, looks) into key-gated downloads. **This is the owner's decision.**
- Pexels B-roll (the customer's own key), 16:9 output, Manim diagrams, Instagram reference download, Hinglish.

---

## 19. License ledger (`docs/licenses.md`; ship only permissive parts)

| Component | License | Ship? |
|---|---|---|
| HyperFrames CLI, skills, catalog, community skills | Apache 2.0 | Yes (LICENSE + NOTICE) |
| u2net_human_seg (via HyperFrames) | Apache 2.0 | Yes |
| librosa | ISC | Yes |
| WhisperX, faster-whisper, CTranslate2 | BSD-2, MIT | Yes (check the alignment weights) |
| Silero VAD | MIT | Yes |
| DeepFilterNet3 | MIT / Apache | Yes |
| SpeechBrain + ECAPA | Apache 2.0 | Yes (check the model card) |
| MediaPipe, OpenCV, PySceneDetect, pyloudnorm | Apache 2.0, Apache 2.0, BSD-3, MIT | Yes |
| three.js, Rapier | MIT, Apache 2.0 | Yes |
| Shader sources inside catalog blocks (e.g. the Shaders library, noted as MIT in the HyperFrames docs) | Check per block | Yes after checking |
| ACE-Step 1.5 | MIT code; **weights and output: check** | Only after checking |
| Fonts | SIL OFL only (Inter, Inter Tight, Anton, Bebas Neue, Oswald, League Gothic, JetBrains Mono, DM Serif…) | Yes |
| Icons | Lucide (ISC), Tabler (MIT), Phosphor (MIT) | Yes |
| SFX, music, scene loops | CC0 or self-made with commercial rights; `provenance.csv` | Yes |
| ffmpeg | LGPL/GPL builds | **Not bundled**: the customer installs it |
| Robust Video Matting | GPL-3.0 | **No** |
| tenfoldmarc video-edit, reel-style-match, hook-stack, cartoon-ad-studio, self-improve, script-studio | No license | **No**: study only |
| fable-five | MIT | Development only |
| Remotion | Company license | Not used |

---

## 20. Build phases

Every phase ends with: its acceptance test passing on **all** test clips, `vbase eval` (from P1 on), a REPORT and
demo videos, and new gotchas added to `skills/vbase/references/gotchas.md`.

**P0: Fetch, study, measure.**
- Do everything in §3, and write `docs/study-notes.md` and `docs/licenses.md`.
- Study `refs/house/` (stop and ask if it is missing) to get `looks/house-study/` and the **eval target metrics**.
- Benchmark the build machine: live DOM recipe render fps, WebGL/three.js, software WebGPU, WhisperX speed.
- Settle ACE-Step's license, or flag it.
- **Accept when:** every item is read, the unknown tools are resolved, and the targets are written.

**P1: Skeleton, setup and walking skeleton.**
- The plugin layout, `vbase setup` / `bench` / `update` (macOS and Windows; where a platform is not available,
  test its code paths with mocks in CI and say so), the schemas, the CLI, `state.json` / `events.jsonl`, and the
  stage cache with resume.
- **Walking skeleton:** one test clip end to end with crude parts: transcript, drop fillers, simple captions, 5
  recipes, one loop, a fixed music track and a render.
- **Accept when:** `vbase run` produces a watchable video and `vbase eval` runs.

**P2: Analysis.**
- Build the full `vup.json` (§13).
- **Golden tests:** hand-label fillers, pauses and retakes on 2 clips. Filler and retake recall must be ≥ 90%, and
  the median word timing error ≤ 60 ms.
- **Accept when:** ≤ 4 min on CPU for 60 s, and the WhisperX install plus fallbacks work on both OSes.

**P3: Cut engine.**
- Keep or drop by word IDs, and assemble the clean constant-frame-rate A-roll (§11.2).
- **Accept when:** the re-listen check finds no clipped words, and words per minute is 200 to 220.

**P4: Compositor, captions and the first look (Red Room, from the house study).**
- The storyboard becomes a HyperFrames project: word-by-word captions, emphasis words, the title card, cut punches,
  grade and LUT, the `--safe` overlay, lint 0, the frame-exact cut check and the gradient-map recolouring of loops.
- **Accept when:** the timeline-measured rules in §14.1 pass.

**P5: The B-roll library (the most important phase; do not rush).**
- At least **30 live recipes** (§10.2) and at least **40 scene loops** (§10.3), with tests and the gallery.
- **PLANNED OWNER REVIEW:** send `demos/recipes/gallery.mp4` and `gallery.jpg`. Wait for the owner's notes. Fix
  them. Only then continue.

**P6: Planning pass.**
- `skills/vbase/SKILL.md`, the compact menu, the one-pass plan, validation and auto-repair, and the matte for
  selected beats only.
- **Accept when:** Auto mode is complete on every clip, text cards are ≤ 1, timeline rules pass, and the eval pacing
  is close to the house targets.

**P7: Audio.**
- The music library (license settled) with its librosa index, fit and beat snapping, the ACE-Step path gated by the
  benchmark, SFX, ducking, the voice chain and the −14 LUFS master.
- **Accept when:** the audio checks in §14.1 pass.

**P8: Looks and modes.**
- At least 5 house looks, Match mode (study-ref + style-study agent), Describe mode, and 3-look previews with
  `vbase pick`.
- **Accept when:** previews take ≤ 90 s, and one clip has been made in all 3 modes.

**P9: Critic loop.**
- The measured checks, the vision critic, fixes only for failing beats, best-of selection, and post-render checks
  with one targeted re-render.
- **Accept when:** eval rubric scores improve from before to after the critic on every clip.

**P10: Memory, hardening, packaging.**
- Taste memory and the `vbase notes` loop.
- The §4.3 usage budget is met and logged, and the 20-minute budget is met on CPU for every test clip.
- A fresh-machine install on macOS and Windows.
- `docs/buyer-README.md` (with minimum specs and the "no real footage in v1" note), `docs/filming-guide.md`, and the
  product notes from §18 in the report.

**Time budget** (1-minute clip, `mid` tier, no GPU; measured from P6 on):

| Stage | Budget |
|---|---|
| Analysis (+ style study in parallel, Match mode only) | ≤ 4 min |
| Plan + validate | ≤ 3 min |
| Previews | ≤ 1.5 min |
| Assets (recipes, loops recoloured, matte, music) | ≤ 4 min |
| Critic rounds | ≤ 3 min |
| Final render + finish | ≤ 4.5 min |
| **Total** | **≤ 20 min** |

---

## 21. When to stop and ask the owner (complete list)
1. `refs/house/` or `test-clips/` is missing (P0, P1).
2. ACE-Step output cannot be used commercially and no CC0 music source is good enough (P7).
3. A required tool's license is unclear or not permissive and has no good replacement.
4. The planned B-roll gallery review (end of P5).
5. A product decision this file does not cover. Ask one clear question with options and a recommendation.
