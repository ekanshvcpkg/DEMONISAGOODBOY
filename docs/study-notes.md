# VBase study notes (Phase 0)

Engineering reference for the people building the VBase engine. One section per studied item.

**License status.** The six tenfoldmarc repos (video-edit, reel-style-match, cartoon-ad-studio, hook-stack,
self-improve, script-studio) have **no license**. Nothing here is copied from them: methods are described in our own
words, and only short numeric constants, ffmpeg flags and formulas are recorded as facts. VBase code must be written
fresh from these notes, never by opening their files next to ours. fable-five is MIT and is used in the build
environment only (never shipped).

The gotchas found here are collected, in rule/test form, in `skills/vbase/references/gotchas.md`.

Note on versions: every repo below pins `hyperframes@0.8.34`. VBase pins the latest version (§3.1). Every HyperFrames
behaviour noted here must be re-checked against our pinned version with a tiny test composition before it becomes a
rule.

---

## HyperFrames (heygen-com/hyperframes)

### Method
HTML compositions rendered to video by **seeking a paused GSAP timeline frame by frame** in headless Chrome, then
ffmpeg encodes. A project = `index.html` (root `data-composition-id="main"`, `data-duration`, `data-width/height`)
mounting sub-compositions from `compositions/*.html` (each wrapped in `<template>`, root `#root` with the same
`data-composition-id` as its host, timeline registered as `window.__timelines["<id>"]`). Timed elements carry
`class="clip" data-start data-duration` (seconds, `[start, start+dur)`), `data-track-index` is only a Studio lane,
paint order is `z-index`. Media: `<video muted>` or `data-has-audio`, `<audio id>`. GSAP 3.14.2/3.15.0 is served
from the CLI's own vendored copy even when the HTML names the jsDelivr URL (renders work offline).
CLI (pinned 0.10.37, run as `node node_modules/hyperframes/bin/hyperframes.mjs`): `lint`, `check --json` (lint +
runtime + layout + contrast + craft audits), `snapshot --at t,… --elements file.json` (real element boxes as
fractions of the frame), `render --quality draft|high --fps 30 --crf --workers --format webm`, `remove-background`
(u2net_human_seg, local ONNX, transparent VP9 WebM), `transcribe` (whisper.cpp / parakeet), `doctor`.

### What VBase reuses
- The render contract and CLI, unchanged (compositor writes projects in its exact shape; `vbase compose` lints them
  and refuses lint errors).
- `snapshot --elements` for **measured** layout checks (safe zone, face band) in `critic-measure` and the recipe
  harness — boxes come from the browser, never guessed.
- `remove-background` for the person matte, only on AROLL_TEXT_BEHIND beats (sub-clip + 0.5 s pad, frame count
  verified); `transcribe` as the second transcription fallback.
- Catalog blocks (213 blocks, 239 components, Apache-2.0) as raw material for recipes and scene loops (credited in
  each recipe's `source`).

### What to avoid (rules in the engine)
- Never `events` (usage beacon), `auth`, `cloud`, `share`, `publish`, `lambda`, `cloudrun`, `feedback`, `usage`,
  `upgrade`: `core/proc.py` refuses them; `HYPERFRAMES_NO_TELEMETRY=1` + `DO_NOT_TRACK=1` always set.
- `snapshot --describe` sends frames to Gemini when a key exists: the engine always appends `--describe false`
  (verified in the CLI source: the string "false" maps to off).
- Grades on footage never via CSS filters (contract rule 11) — VBase bakes the look LUT into the A-roll with ffmpeg.
- `from()` tweens drift on seek-back: recipes use `fromTo` only. Callbacks (`onUpdate`) may not fire on seeks:
  counters/typing/canvas use the setter-driven `VB.driver`.
- Sub-composition CSS is rescoped: `#<cid> .x` never matches inside a scene; style prefixed ids or `#root .x`.
- Host id ≠ scene id makes every render wait 45 s per scene: hosts, scene roots and timeline keys share one id.
- A transcript's last word can end past the media: clamp root `data-duration` to the A-roll frame count.

---

## video-edit-skill (tenfoldmarc/video-edit-skill)

The closest repo to VBase: raw 9:16 talking-head phone clips in, finished reel out, rendered with HyperFrames, with
words behind the head from a person cutout. Everything below was learned by them on real renders.

### Method

**Pipeline:** ingest (sheets + per-clip transcript + speech map) → pick takes into an EDL → assemble a clean CFR A-roll
with exact frame numbers per segment → re-transcribe the assembled cut → person cutout (+ frame-count assert) → head
position per segment → parallel insert subagents → one Python generator writes `index.html` → lint → `--safe`
snapshots → render → frame-exact cut check from the render → phone copy.

**Ingest.**
- Clips ordered oldest→newest by file mtime; ids `c1..cN`. Originals are only read, never proxied or modified.
- Probe: width, height, `r_frame_rate`, duration via `ffprobe -show_entries stream=width,height,r_frame_rate
  -show_entries format=duration -of json`.
- Contact sheet per clip: 8 frames evenly across the clip, `-vf fps=8/<dur>,scale=200:-2,tile=8x1 -frames:v 1`; all
  clips stacked with `vstack=<n>` into one `sheets.jpg` (shows setups and angles at a glance).
- Transcript: faster-whisper `small.en`, `device='cpu'`, `compute_type='int8'`, `word_timestamps=True`,
  `vad_filter=False`, on a 16 kHz mono wav. Number tokens split by Whisper ("GPT" "-6", "5" ".1") are merged back into
  the previous word when the token starts with `-` or `.` followed by a digit.
- Speech map: `silencedetect=n=-38dB:d=0.35` over the whole clip, written as a compact list of silence starts/ends.
- `transcript.txt` = per-clip segment lines + `word@time` list + speech map. That is the only text the agent reads to
  pick takes.

**Take selection and EDL.**
- People repeat a line until it lands: keep the **last complete clean take** unless told otherwise.
- In point ≈ 0.05–0.07 s before the first word; out point = the silence start after the last word.
- Dead air between sections is removed, but each short pause is **confirmed with `silencedetect` (n=-40dB, d=0.08)**
  before trimming, because Whisper word starts drift 0.1–0.3 s and it can invent a leading word at a cut.
- Two consecutive segments from the same angle: punch one in (zoom 1.3–1.9 from the 4K original, centred on the chest).
- Doubtful keywords (brand, CTA trigger) are re-transcribed on just that snippet with `medium.en` and a prompt that
  contains the names.
- EDL row: `{id, clip, in, out, zoom, cx, cy, line}` (source seconds; `cx/cy` frame fractions).

**Assembly (the key technique).**
- Per segment: input-seek `-ss in -t dur`, optional punch-in crop computed on the source (`w = round(sw/zoom/2)*2`,
  same for h, centre at `cx*sw`, clamped inside the frame), then `scale=1080:1920:force_original_aspect_ratio=increase:
  flags=lanczos,crop=1080:1920,fps=30`. Audio: `afade=t=in:d=0.02` and `afade=t=out:st=<dur-0.03>:d=0.03` to kill
  clicks at joins. Video `libx264 -crf 14 -preset medium -pix_fmt yuv420p`; audio `pcm_s16le -ar 48000`.
- Join: concat demuxer (list file holds bare file names only), then **re-encode** with `-vf setpts=N/30/TB -r 30
  -fps_mode cfr -af asetpts=PTS-STARTPTS`, `-g 30 -keyint_min 30`, AAC 192k. Without the `setpts=N/30/TB` re-encode the
  concat leaves a 0.033 s video start offset and timestamp gaps, and the later cutout drifts (two speakers visible
  after a cut by ~20 s).
- Frame bookkeeping: each segment's frame count is measured with `ffprobe -count_frames -show_entries
  stream=nb_read_frames`; `frame` (first frame in the cut) is the running sum. Total is compared with the measured
  frame count of the joined file and a mismatch is printed loudly. Output: `segments.json` with `frame`, `frames`,
  `src_in`, `src_out` per segment.

**Cut-relative timing.**
- Cut time used in the composition = `frame/30 - 0.002`. The 2 ms nudge makes a `tl.set` land ON the first frame of
  the new shot; without it float rounding fires one frame late and the old shot's overlay survives one frame.
- `src_to_cut(seg, t_src) = seg.frame/30 + (t_src - seg.src_in)` maps a moment in a source clip to cut time.
- When an in-point is later trimmed, hard-coded later times all shift: they keep a `SHIFT` derived from segments.json
  (`new cut time of a reference segment − old value`) and wrap later times in `S(t)`. VBase avoids this class of bug
  entirely by anchoring to word IDs.

**Transcript of the cut.** Re-transcribe the assembled `aroll.mp4` with `medium.en` and `initial_prompt` = names and
keywords (Whisper hears "Claude" as "cloud"/"claws", "skill" as "scale"). These word times drive every caption.

**Cutout and head position.**
- `hyperframes remove-background aroll.mp4 -o subject.webm --quality best` (VP9 + alpha). ~7 s of compute per second
  of footage on Apple Silicon (CoreML); CPU elsewhere (roughly 2× slower on an M1 forced to CPU). ~1.5 GB RAM; one at a
  time; model download ~170 MB. Run in the background with a progress line every 30 s.
- Hard assert after the cutout: frame count of `subject.webm` == frame count of `aroll.mp4`, else stop ("re-assemble
  with clean CFR").
- Head position: decode the cutout with `-c:v libvpx-vp9` (needed to get alpha) at 20%, 50%, 80% of each segment,
  `alphaextract,scale=270:480`, threshold alpha > 128. Head top = first row with any opaque pixel; head x-span =
  opaque columns 25 rows (≈100 px at full size) below the top; body box = bbox of the thresholded mask. Coordinates
  ×4 to the 1080×1920 frame.

**Layout (references/layout.md).**
- Reels safe zone (1080×1920): top 220 clear; nothing below y=1470; 35 px each side; the right 100 px clear from
  y≈1155 down. Identical to VBase §12.3.
- Safe guide: `--safe` build flag adds a top-z overlay of five `rgba(255,0,0,.28)` rectangles (top 0–220; bottom
  1470–1920; left 35 px 220–1470; right 35 px 220–1155; right 100 px 1155–1470). Snapshots are taken with it; renders
  without it, verified by grepping the html for the red rgba (count must be 0).
- Lead-in caption lines centred in the chest band, y≈950–1300 (centred beat left-pinned every time). Never over the
  eyes-to-chin face area.
- **Behind-head formula:** for font size S at line-height 0.9: baseline ≈ top + 0.72·S; x-height ≈ 0.5·S. Target
  baseline = head_top + 0.3·x-height ⇒ **`top = head_top + 0.15·S − 0.72·S`** (= head_top − 0.57·S). Example: head
  top 400, S=220 → top ≈ 275. Only the bottom ~25–30% of the letters may be hidden; a hidden middle ("cla_de") reads
  as broken. Smaller words (220 px) stay readable more easily than 300 px. If the head moves a lot during the word,
  put it in front over the chest instead.
- Cards: bottom edge at y ≤ 1470; "under the face" starts below the chin (from head position); a window "behind" the
  speaker sits on the wall with the head overlapping its bottom ~80 px.

**Looks (references/looks.md, exact values).** Accent everywhere butter yellow `#FAE67A`.
- *Bold*: footage grade (base video + cutout) `contrast(1.07) saturate(.9) brightness(.97)` + soft-light teal/warm
  tone layer (`linear-gradient(180deg, rgba(20,55,75,.16), rgba(60,40,20,.08))`), vignette (radial 95%×62% at 50% 46%,
  clear to 55%, black .42 at the edge), top/bottom gradients (.34 top fading by 22%, .30 bottom from 58%). Type Inter
  Tight, lowercase, `letter-spacing:-.05em`, `line-height:.9`, white, shadow `0 10px 40px rgba(0,0,0,.55)` (+
  `0 2px 8px rgba(0,0,0,.35)`). Sizes: sm 84/800, sm2 56/800, md 150, big 236, xl 220, huge 300 (900). Word entrance
  **blur-pop**: from `scale 1.22, blur 22px, autoAlpha 0` to `1, 0, 1` in 0.20 s `power3.out`, starting 0.05 s before
  the spoken word; group exit 0.12 s (`scale .96`, `blur 16px`, `power2.in`) then a hard `tl.set` kill. **Cut punch:**
  stage `scale 1.05 → 1` over 0.32 s `power2.out`, transform-origin 50% 45%.
- *Cool girl*: grade `sepia(.18) saturate(.9) contrast(.93) brightness(1.05) hue-rotate(-5deg)` + warm soft-light +
  warm vignette. Inter 500 64 px calm lowercase + one punch line in Instrument Serif italic in the yellow (200 px top
  band, 150 px lower). Cream `#FFF8EF`. Small words enter `y 14 → 0` in 0.26 s; big words `y 22, scale .92` in 0.4 s.
  Orbit of the creator's reels: 6 tiles 190×338 on an ellipse (cx 640, cy 1110, rx 460, ry 150), one revolution per
  5.2 s, keyframes precomputed every 0.1 s, each tile duplicated behind/in front of the cutout and swapped by the sign
  of sin(θ); scale 0.6–1.0 with depth.
- *Cool dude*: room `contrast(1.1) saturate(.84) brightness(.8) hue-rotate(-4deg)`; cutout lifted separately
  `contrast(1.06) saturate(.86) brightness(.98)`; teal soft-light, vignette .5, bottom gradient. Montserrat 500 34 px
  caps tracked .32em + DM Serif Display 210–270 px lowercase punch words. Serif letters rise from a mask (`yPercent
  115 → 0`, stagger 0.028, `expo.out`, 0.6 s) with a 0.4 s blur/scale settle; tracked words "track in" via `scaleX
  1.45 → 1` + blur 8 px in 0.45 s (not letterSpacing); 0.45 s blur-to-focus into the section (`blur 18px brightness
  1.35 → 0/1`); slow push-ins `scale 1 → 1.05` across a shot instead of cut punches; one screen-blend light sweep
  (1.3 s) when the section opens. Wide then ~1.9× 4K close-up, alternating.
- Dropped after real feedback: AI-replaced backgrounds, black and white, crushed-dark grades, film grain (reads as
  noise on faces), orange captions, Anton/condensed poster caps, corner @handle watermarks, date stamps.
- Fonts on hand (OFL, latin woff2, `font-display:block`): Inter, Inter Tight, Instrument Serif, DM Serif Display,
  Montserrat, JetBrains Mono, Caveat.

**Template approach (`build.py`).** One Python file writes `index.html` (HyperFrames composition, GSAP 3 timeline,
`window.__timelines["main"]`, paused). Its docstring splits it into **machinery to keep** (word/card/orbit/grade/audio
emitters, the safe guide, cut times from segments.json, the time-shift helper) and **content tables to rewrite**
(word groups `(start, end, [(t, text, class, style)])`, cards, overlay in-times, SFX list). Every emitter returns
`(html_list, tween_list)`; `build()` concatenates them in z-order: base video → wall inserts → "back" words → cutout
→ orbit → look overlays → front words → cards → captions → safe guide → front inserts. All initial states are
`gsap.set` outside the timeline; the last line `tl.set({}, {}, DUR)` pins the duration. Composition root carries
`data-composition-id/start/duration/width/height`. Audio: the A-roll as an `<audio>` element on its own track;
SFX through a **lane allocator** (sort cues by time, reuse the first lane whose last cue has ended, else open a new
lane; `data-track-index = 10 + lane`), `SFX_GAIN = 0.75` × base volume.

**Inserts by parallel subagents (references/overlays.md).** The main session owns cut, grade, captions, integration;
each animated UI insert goes to its own background subagent in `<project>/agents/<name>/`. The brief fixes: what it
shows and the spoken line; the working folder (touch nothing else) and inputs; composition W×H, transparent outside a
rounded card of radius R; duration D at 30 fps; output `renders/<name>.webm` with `--format webm`; **alpha
verification** (ffprobe `alpha_mode=1`, decode one frame with libvpx-vp9 and check a corner pixel is transparent);
look (palette, fonts, real data, generic placeholders, no copied logos); key text ≥ 24 px at display size; a beat
list in the insert's own clock locked to word times within ±0.05 s; the HyperFrames rules (root attributes, paused
timeline registered, `gsap.set` outside timeline, `immediateRender:false`, no apostrophes in ids, typed text as one
span per character revealed by `tl.set`, lint 0, snapshot and look, then render). The report back: path, exact
duration, alpha confirmed, actual beat times (for SFX), anything that might look off. Fixes go back to the same agent
via SendMessage instead of a redo. Insert clock: insert t=0 at a chosen source moment; every beat = word time − that
moment.

**Checks.** Lint 0 errors → `build --safe` → `snapshot --at <10–20 moments> --no-end --describe false` and read the
sheets → build without `--safe` → `render --quality high` → `check_cuts`: for every segment after the first, extract
frames `frame−1` and `frame` from the **render** with `select=eq(n\,N)` and hstack the pairs into one strip; every
"after" frame must show the new shot with no leftover overlay, cutout or caption. Audio peak check with `volumedetect`
(max around −2 to −5 dB). Phone copy 720p crf 26 (28 if upload fails). Every version kept in `renders/`; assets and
segments backed up to `work/vN/` before re-assembling.

### What VBase reuses

| Method | VBase file |
|---|---|
| Probe, per-clip contact sheet (fps=N/dur + tile), stacked sheets | `engine/analyze/` (`sheets/aroll.jpg`) |
| Silence map with confirmation pass before trimming | `engine/analyze/` (speech map), `engine/cut/` |
| Last clean take, in/out pads, dead-air removal, punch-in from 4K source crop (even dims, clamped) | `engine/cut/`, `rules/plan-rules.md` |
| Per-segment encode → concat → `setpts=N/30/TB -r 30 -fps_mode cfr`, `asetpts=PTS-STARTPTS`, measured frame counts, total-mismatch assert, 20–30 ms edge fades | `engine/cut/assemble.py` |
| `frame/30 − 0.002` for every cut-aligned `tl.set` | `compositor/` (time helper), `engine/validate/` (storyboard frames → seconds) |
| Cutout frame-count assert; head top/x-span/body box from alpha at 20/50/80% | `engine/compose/matte.py`; cross-check with MediaPipe head top in `engine/analyze/face.py` |
| Behind-head formula `top = head_top − 0.57·S` (line-height .9), ≥70% letter visible | `compositor/` (text_behind_head), `engine/critic/` layout check |
| Machinery-vs-content split: fixed emitters, filled tables, z-order assembly | `compositor/`, `recipes/*/template.html` + `build.mjs` |
| SFX lane allocator, SFX gain under voice | `compositor/` (lane allocator), `engine/audio/` |
| Look values as starting points for a look (grade strings, vignette/tone layers, blur-pop, cut punch 1.05→1/0.32 s, push-in 1→1.05) | `looks/*/style.json`, `compositor/motion.js` |
| Insert subagent brief (fixed size, duration, beats in local clock ±0.05 s, transparent VP9, alpha verified, report format, SendMessage fixes) | `agents/insert-worker.md` |
| Safe-zone red overlay for snapshots; grep for the guide colour before render | `compositor/` (`--safe`), `agents/critic.md` |
| Frame-exact cut check from the final render (`frame−1`, `frame` pairs) | `engine/critic/cuts.py` |
| Gotchas list | `skills/vbase/references/gotchas.md` |
| `.platform.json` + launcher that puts Node 22+ first on PATH and spawns `npx` without a shell | `engine/platform/` |

### What to avoid

- Hand-typed times and the `SHIFT/S(t)` patch: VBase anchors everything to word IDs and recomputes frames from
  `segments.json` after every re-cut (§2 rule 5).
- `small.en` for the transcript that drives captions; they had to re-run `medium.en`. VBase uses WhisperX by tier.
- Cutting the whole A-roll out (minutes of CPU): VBase mattes only beats that need it (§13.2), with 0.5 s padding.
- Loading GSAP from a CDN in the composition (their template does): breaks determinism/offline rendering. Vendor it.
- 720p phone copy (theirs) conflicts with VBase §11.6 (1080×1920, crf ≈21, < 30 MB, never 720p).
- Apify scraping, Instagram downloads, the creator's real reels/profile on screen, other creators' reels: out of scope
  (paid service, API token, rights). The Claude-desktop and Instagram UI recreations are brand impersonation risks for
  a sold product: VBase fake-UI recipes must be generic.
- Peak-only audio check (`volumedetect`): VBase measures LUFS + true peak (two-pass loudnorm).
- Their taste list conflicts with the VBase brief in one place: they rejected "Anton / condensed poster caps", while
  VBase §0 and `style.json` use a huge condensed all-caps emphasis font (Anton). That is the owner's taste; keep the
  plan, but treat it as a known risk the critic should watch (legibility behind the head).

---

## reel-style-match-skill (tenfoldmarc/reel-style-match-skill)

Rebuilds every overlay of a finished reel in a reference creator's look and motion, as a separate variant next to the
untouched default, with a side-by-side comparison. Its study method is what VBase Match mode and the house-look study
need.

### Method

**Study a reference (`study_ref.py`).** Steps: `sheets, full, cuts, motion, palette, tx`, each runnable alone
(`--steps`), with a `--dry-run` that spends nothing.
- *Contact sheets*: 2 fps (`--fps`, 0.5 for long videos), time-labelled tiles, 6×3 grid for portrait (9 s per sheet),
  4×4 landscape; tile 216 px wide (portrait) / 384 (landscape).
- *Full frames*: one source-resolution frame every 3 s (`--full-every`) for measuring type: cap height and line
  length in px, converted with `px · 1080 / source_width`.
- *Cuts*: decode grayscale at 54×96 (portrait) at ≤ 30 fps, per-frame mean absolute difference. A frame is a hard
  cut when `diff > 8` **and** `diff > 3 × median(diff of the ±6 neighbours excluding itself) + 2`; cuts closer than
  0.15 s are merged. Slow reframes raise the curve for many frames and are not cuts. Outputs: cut list, shot count,
  mean/median/shortest/longest shot, **cuts per 10 s**.
- *Motion moments (auto)*: smooth the diff curve with a 0.25 s box; zero it within ±2 windows of each cut; take the
  biggest peaks, at least 1.5 s apart, max 8, each shifted 0.15 s earlier; always include the start if nothing is near
  it. `--moments t1,t2` adds manual ones after reading the sheets (e.g. when a line draws on).
- *Motion strips*: 12 consecutive frames (`--strip`) at the **native** fps, starting 2 frames before the moment, 6
  per row, 180 px wide (portrait), each labelled with its time; file named by time so re-runs add, never renumber.
  Read for durations (count frames), ease (fast-then-settle = power3/expo out; overshoot = back.out), blur amount,
  stagger.
- *Palette*: sample frames at 90×160, 1 fps (> 20 s) or 2 fps, 2500 random pixels per frame (seeded); convert sRGB →
  Lab (D65); k-means++ in Lab (k=8, seed 7, ≤ 20 iterations, tolerance 1e-3). Each cluster gets hex, share, L,
  chroma and a tag: `light` L>85, `dark` L<18, `accent` chroma>30, `muted` chroma>12, else `neutral`. Light/dark ends =
  median RGB of pixels above the 99.5th / below the 0.5th L percentile. Accents = k=3 k-means over saturated pixels
  (chroma ≥ 30) when they are ≥ 0.4% of pixels and ≥ 50 px; their share is reported as a share of all pixels.
- *Region samples*: `--region T:X,Y,W,H` (fractions ≤ 1 or pixels) at time T: crop saved, median hex + 3-colour
  k-means. Needed because thin type barely registers in a whole-frame palette, and a lamp can be the frame's light
  end.
- *Transcript*: faster-whisper `small.en` int8 CPU, `condition_on_previous_text=False`, words + words per second.
  Also used as a **windowed transcript** (`--start/--end`) to check a suspected audio problem in a render.
- Outputs `study.json`: size, fps, duration, cuts, shot stats, pace, moments, palette, speech rate.

**Write STYLE.md** with sections: Type system, Motion (per element: entrance, exit, duration in frames and s, ease,
stagger, blur; what syncs to words/cuts; camera moves), Overlays, Colours (hex per role with region and time), Grade
(measured, not copied), Sound, Your direction (user's reactions), **Vocabulary** (reusable moves, one line each, with a
name: hairline draw-on, cell highlight, blur-in word, tint settle, number roll, strike, hand-drawn ellipse, frosted
panel). Each user beat is mapped to **one** Vocabulary move (plus at most one payoff); five moves on one beat reads
busy. "Premium = one idea on screen at a time, clean in and out."

**Motion kit** (each returns timeline lines; defaults):
- `blur_in` — arrive from blur: `autoAlpha 0, blur 10px, y +8` → clear, 0.5 s `power3.out`.
- `blur_out` — leave into blur, fully gone exactly at t: 0.24 s `power2.in`, `y −22`, blur 10px, then a hard set.
- `pop_in` — scale from 0.7 (rotation ×2 → target) to 1 with overshoot, 0.42 s `back.out(1.6)`.
- `slide_in` — from a side, 80 px, 0.45 s `power3.out`.
- `draw_x` / `draw_y` — a hairline/bar grows via `scaleX`/`scaleY` 0 → 1 from an origin, 0.5 s `power2.inOut`.
- `draw_path` — SVG stroke draws on via `strokeDashoffset → 0`, 0.55 s.
- `settle` — text lands in a tint colour and settles to its final colour over 0.6 s `power1.inOut`.
- `type_on` — one span per character, each revealed by a `set` at evenly spaced times between t0 and t1.
- `roll` — number roll: stacked spans swap with vertical blur passes (`yPercent ±45`, blur 9px), step 0.14 s, last
  value lands 0.42 s `power3.out`; first and last values must be real, in-between ones are motion only (< ~0.2 s each,
  blurred).
- `cue` — SFX `(name, t, volume)`: quieter than the voice, well under one cue per second.

**Style plug-in.** The style lives in a separate module (`PALETTE` dict applied to the generator's globals before CSS
is written, an extra `CSS` string appended last with a prefix on every id/class, and one function per replaced beat
returning the same shape as the default beat). `STYLE` without `OUTDIR` is refused so the default `index.html` is
never overwritten; proof = byte-identical default before/after (`cmp`). Beats keep their words, timing (always via a
source→reel time function) and placement; only look and motion change.

**Deliver.** Preview first: about 10 s (hook + first restyled beat, ending on a word) via an `END` cut of the
composition, rendered and sent before building the rest. Snapshots of every beat (two per beat: mid-entrance and
fully built) with `--describe false` and `--against <default render>`. Render: `--quality high --crf 14
--video-frame-format png -w 3`, one render at a time (~256 MB per worker). Compare sheet: frame-exact from both
renders, one column per beat (at 0.75 of its window) or per jump cut (grabbed at `(frame + 0.5)/fps`, the middle of
the first frame after the cut), optional reference row, optional 1080×960 side-by-side mp4 (crf 22). Cover = first
frame, must look settled. Finishing: `loudnorm=I=-14:TP=-1.5:LRA=11` (single pass), phone copy 1080×1920 `crf 21
-preset slow`, AAC 160k, `+faststart`, < 30 MB (crf 22–23 if over), **never 720p**; `volumedetect` check. Listen;
verify every suspected problem with a windowed transcript before changing anything.

**Quality numbers.** Text ≥ ~22 px at 1080 wide; proof numbers big. PNG frame extraction can darken midtones (median
luma 89 → 76 seen); measure `signalstats` YAVG at the same moment in source and render, and if darker add an SVG
`feComponentTransfer` gamma lift (exponent ≈ 0.87) to the footage layers. Light text on footage keeps a soft halo
(`0 3px 9px rgba(12,10,9,.55), 0 0 35px rgba(12,10,9,.45), 0 0 76px rgba(12,10,9,.30)`) and never flips to dark ink
over mixed footage; dark text only on a solid card. The reference's grade is not copied by default.

**Never copied:** the creator's footage, frames, textures cut from their video, music, voice, logo, handle, name,
words, or any claim of endorsement. Textures are generated (CSS gradients, generated grain), never lifted.

### What VBase reuses

| Method | VBase file |
|---|---|
| 2 fps contact sheets, full frames every 3 s, motion-moment detection + 12-frame strips, cut detector + shot stats + cuts/10 s, Lab k-means palette with tags/ends/accents, region samples, words/s | `engine/study/` (`vbase study-ref`), also used for the house study (§8.2) and eval targets (§15) |
| STYLE.md template incl. Vocabulary, Your direction; one move per beat | `agents/style-study.md`, `looks/*/style.json` (`motion.vocabulary`), `rules/plan-rules.md` |
| Motion kit names and defaults (blur_in, blur_out, pop_in, slide_in, draw_x/y, draw_path, settle, type_on, roll, cue) | `compositor/motion.js` |
| Real-value-only number rolls | `recipes/data/count_up`, `data.big_number` |
| Preview-first (short END-cut composition) | `engine/finish/` look previews (§8.3 uses snapshots; a 10 s draft render is the fallback) |
| Compare sheets frame-exact from renders, mid-frame seek `(f+0.5)/fps` | `engine/eval/` (compare vs house refs), `engine/critic/sheets.py` |
| Loudness finishing + phone copy rules (1080×1920, crf ~21, < 30 MB, faststart) | `engine/finish/` |
| PNG-extraction darkening check (YAVG source vs render) + gamma lift | `engine/critic/` post-render check, `compositor/` grade |
| Soft halo values for light text | `looks/*/style.json` (`captions.shadow: soft_halo`) |
| Windowed transcript to verify a suspected audio fault | `engine/critic/relisten.py` |
| Default-untouched discipline (variant output folder, byte-compare) | `engine/compose/` (renders per look in their own folders) |

### What to avoid

- Apify / Instagram scraping (paid, token in `.env`): VBase v1 takes Instagram references as uploaded files (§6.1).
  yt-dlp for YouTube is fine (customer-installed).
- Restyling an existing build.py by monkey-patching globals: VBase styles come from `style.json` tokens consumed by
  recipes, not from a Python plug-in.
- Their single-pass `loudnorm` with TP −1.5; VBase uses two-pass loudnorm, −14 LUFS, TP ≤ −1.0.
- Brand UI tables (Claude desktop, Instagram tokens): a paid product must not render recognisable third-party UIs.
- Gemini: `snapshot` without `--describe false` sends frames to Gemini when `GEMINI_API_KEY` is set. Always pass it.
- "Connected tool that can listen" as proof: second opinion only; code checks are the proof.

---

## cartoon-ad-studio-skill (tenfoldmarc/cartoon-ad-studio-skill)

Makes narrated cartoon ads from generated stills and clips. Most of it (ElevenLabs, Kling, image models, money
quotes) is irrelevant; five scripts carry methods VBase needs.

### Method

**`tighten_vo.py` — pause capping inside silences only.**
- Silence map: `silencedetect=noise=-45dB:d=0.12`.
- For each word gap: cap = `--pause` 0.30 s between words, `--sentence` 0.42 s after `. ? !`, or a per-word
  **dramatic beat** override (`--beat word=0.6`; story ads use 0.6–0.7).
- Find silences overlapping the gap (window: silence start < next word start + 0.15 and silence end > word end −
  0.15); take the longest. If it is ≤ cap, keep it. Otherwise remove the middle: keep **60% of the cap after the sound
  and 40% before the next sound** (cut from `s0 + 0.6·cap` to `s1 − 0.4·cap`). Never cuts where there is no detected
  silence, so never inside a word.
- Rebuild with `atrim` + `asetpts=PTS-STARTPTS` per kept piece and `concat` (audio only, no crossfade), optional
  `atempo` 0.95–1.08. Tail kept to last word end + 0.8 s. **Word times are invalid afterwards: re-transcribe.**

**`motion_still.py` — jitter-free camera move over a still.**
- Cover-fit the still to **2× the output size** (2160×3840) with Lanczos, so the crop always has detail.
- Per frame k = f/(n−1), eased with **smoothstep `x²(3−2x)`**. Push: zoom `1 + s·k`; pull: `1 + s·(1−k)`; pans use a
  fixed zoom `1 + s` and move the centre by `±travel·(1−2k)` where travel = (full − crop)/2.
- Crop box in float coordinates, resampled with PIL `transform(EXTENT, box, BICUBIC)` = sub-pixel, so no 1-px
  stepping (the reason ffmpeg `zoompan` jitters: it rounds the crop to integer pixels).
- Raw RGB frames piped to `ffmpeg -f rawvideo -pix_fmt rgb24 -s 1080x1920 -r 30 -i - -c:v libx264 -crf 17`.
- Strength default 0.08 (0.04 subtle, 0.14 strong); vary moves shot to shot.

**`timeline.py` — shots timed to words.**
- Each shot carries the exact words said over it. Normalise both sides (lowercase, strip non-alphanumerics), then walk
  the transcript, concatenating normalised words until the length reaches the shot's normalised text; they must be
  equal, else **fail loudly** with the position. Leftover transcript words after the last shot also fail.
- Shot start = first word start − **0.08 s lead** (first shot at 0); end = next shot's start; last shot ends 0.3 s
  after the last word; end card appended. Shots > 9.5 s are flagged.

**`build.py` (editor) — frame-exact shot lengths.** Frames per shot = `round(end·30) − round(start·30)` (rounded on
absolute times, so rounding never accumulates). Clip offset defaults to 35% of the spare length. Each shot is encoded
with `-frames:v n` and `tpad=stop_mode=clone` (holds the last frame if the clip is short). Captions: word count of the
caption groups must equal the spoken word count or the build fails ("fix the voice, not the captions"). Audio: voice
`loudnorm I=-16 TP=-2 LRA=11`; music normalised the same then `volume='if(lt(t,vo_end),0.22,0.55)':eval=frame` with a
1.5 s fade-out; SFX `adelay`; **`amix ... normalize=0`** then final `loudnorm I=-14 TP=-1.5 LRA=11`. Captions 1–3
words, small white, centred at **62% of the height**, no box.

**`breakdown.py` — reference ad breakdown.** Hard cuts with `select='gt(scene,0.30)',showinfo` (keep cuts between 0.3
s and dur − 0.3 s); contact sheets one tile every 2 s (offset +0.2 s), 8×4 grid, 180×320 tiles with a time label;
transcript with VAD on, `beam_size=5`; summary: length, shots, average shot length, wpm, first 18 words.

**`qa.py` — contact-sheet QA.** `stills` mode: labelled grid, 300×533 tiles. `clips` mode: one row per clip, N
(default 6) frames evenly from 0.05 s to dur − 0.1 s, 180×320 tiles; catch melting faces, warped text, a camera that
does not move. Rule: look at every sheet before calling the step done. Final-video sheet:
`fps=1,scale=180:-1,tile=10x8`.

**Listen check:** transcribe the final and read it against the script for clipped or wrong words.

### What VBase reuses

| Method | VBase file |
|---|---|
| Cut only inside detected silences; cap with a 60/40 split of the kept pause; one dramatic beat override | `engine/cut/tighten.py` (with VBase caps 0.12 / 0.20 / one 0.5–0.8 s pause, §11.2) |
| Re-transcribe (or re-map) after any audio edit | `engine/cut/` → `engine/analyze/` contract |
| Smoothstep-eased, 2× oversampled, sub-pixel crop camera move | `recipes/aroll/push_in_slow/`, loop builder in `loops/` |
| Normalised word-walk match with loud failure; lead 0.08 s; last shot +0.3 s | `engine/validate/` (word IDs → frames) |
| `round(end·fps) − round(start·fps)` frame counts | `engine/validate/` storyboard frames, `engine/cut/assemble.py` |
| Caption-word-count equals spoken-word-count assertion | `compositor/captions.js` build step / `engine/validate/` |
| `amix normalize=0` before the master loudnorm; music gain curve tied to voice end | `engine/audio/` mix |
| Scene-cut breakdown sheet + shot stats + wpm | `engine/study/` (secondary cut detector) |
| Contact-sheet QA per clip / per beat | `engine/critic/sheets.py` |

### What to avoid

- ElevenLabs, Kling/MiniMax/Veo/Seedance, image models, Higgsfield, money quotes: all paid services, out of scope.
- Their pause caps (0.30 / 0.42 s) are for narrated VO; VBase's are much tighter (0.12 / 0.20 s). Do not import the
  numbers, only the method.
- Hard concat of audio pieces with no crossfade: VBase uses 20–30 ms crossfades (§11.2).
- Single-pass loudnorm, captions at 62% height (VBase: chest band 950–1300 per look), Pillow-rendered caption images.

---

## hook-stack-skill (tenfoldmarc/hook-stack-skill)

Edits one recorded body plus many hooks into a stack of ads with burned captions and hook text, then launches them on
Meta. The editing half (`build_ads.py`) holds the best cut/caption/verify code of all six repos.

### Method

**Clip probe.** ffprobe streams + format; rotation from `side_data_list.rotation` or the `rotate` tag; width/height
swapped for ±90/270; fps from `avg_frame_rate`; HDR detected from colour transfer. HDR (HLG) clips are converted with
`colorspace=all=bt709:iprimaries=bt2020:ispace=bt2020ncl:itrc=bt709:irange=tv:format=yuv420p` because many ffmpeg
builds have no tone-map filter. Transcript words keep their probability; < 0.5 is marked `?` for the agent.

**Segments with tightening (defaults).** `max_gap 0.35`, `silence_db −35` (−30 noisy room, −40 dead quiet), `pad_after
0.10`, `pad_before 0.07`. Silences are measured on the **audio** (`silencedetect` with `d = min(max_gap, 0.25)`)
because Whisper word times run into pauses. Leading/trailing dead air trimmed to the pads; inner silences > max_gap
cut, keeping `pad_after` after the sound and `pad_before` before the next. Extra plan `cut` ranges remove restarts.
Pieces < 0.1 s dropped; every piece gets `n = max(3, round(len·30))` frames.

**Frame/sample-locked piece render.** Each piece is opened with `-ss s -t (dur + 0.25)`; video `setpts=PTS-STARTPTS,
fps=30, scale/crop, tpad=stop_mode=clone:stop_duration=0.3, trim=end_frame=n`; audio `aresample=48000, stereo fltp,
apad, atrim=end_sample=round(dur·48000)`, 12 ms fade in/out; all pieces `concat` in one filter graph → `crf 14`
intermediate. Audio and picture lengths are exact per piece, so they cannot drift across joins. Segments cached by a
hash of (path, mtime, in/out, cuts, gap settings).

**Word mapping after the cut.** Source words are mapped to the new timeline; a word whose time falls inside a removed
pause belongs to the next kept piece.

**Re-listen / word check (`compare`).** Each cut segment is re-transcribed (same model, `condition_on_previous_text=
False`, vocab prompt, beam 5) and aligned to the planned words with `difflib.SequenceMatcher` on normalised words.
Equal runs and same-length replacements are accepted (transcriber noise); different-length replacements are accepted
when they "sound the same" (space-insensitive equal, a contraction group such as gotta/got to, wanna/want to,
gonna/going to, ok/okay, kinda/kind of, cause/because, alright/all right, or string ratio ≥ 0.8). Anything else is a
problem: **heard words the plan did not have** (restart left in, half word at a join) or **planned words not heard**
(clipped word). Problems print with times in the original clip so the in/out can be moved. Captions take the
full-clip wording on the cut's own timing (full-clip transcription has more context and fewer mishearings).

**Word-highlight captions.** Groups break when: 3 words reached, the gap to the next word > 0.35 s, the text would
exceed 18 characters, or the previous word ends with punctuation. A group stays up until the next group starts or
its last word end + 0.5 s. Within a group the word being said is coloured accent (`#FFD60A`), others white; Inter
Tight Black 82 px, uppercase by default, 10 px black stroke + offset shadow; centred on y=1130; wraps to two balanced
lines over 940 px. Time boundaries snapped to the frame grid (`round(t·30)/30`).

**Hook text.** White rounded boxes (radius 18, pad 26×12) with black ExtraBold 64 px text, top at y=300, max line
width 860 px, two lines balanced so no word is orphaned; lines touch like Instagram's own boxes. 3–8 words,
complementing (not repeating) the spoken hook. Shown for the hook's spoken length, **at least 3 s**.

**Overlay as an image sequence.** Every distinct overlay state is one cached transparent PNG; an `ffconcat` list with
per-image durations becomes a video stream overlaid with `eof_action=pass`. Final: `loudnorm=I=-14:TP=-1.5:LRA=11`,
`crf 19 -profile:v high`, AAC 192k, `+faststart`. Thumbnail at 0.4 s; QA sheet: one frame of every hook at 0.6 s +
four body frames, 216×384 tiles. Ads over 60 s flagged.

**Results.** Hook rate = 3 s views / impressions (> 30% strong, < 20% weak); hold rate = ThruPlays / 3 s views; under
1,000 impressions = too early.

### What VBase reuses

| Method | VBase file |
|---|---|
| Rotation + HDR detection and HLG → bt709 conversion at normalize | `engine/analyze/` (normalize step) |
| Silences from audio, not from transcript; pads 0.07 before / 0.10 after; min piece length | `engine/cut/` |
| Frame/sample-exact pieces (`trim=end_frame`, `atrim=end_sample`, `tpad` clone, `apad`) | `engine/cut/assemble.py` |
| Re-listen: re-transcribe cut audio, SequenceMatcher alignment, same-sound tolerance list, two problem classes | `engine/critic/relisten.py` (also a cut-engine test) |
| Mapping words through removed pauses | `engine/cut/` word re-timing |
| Caption grouping rules (≤ 3 words, break on 0.35 s gap / 18 chars / punctuation), active-word state, frame-grid snapping | `compositor/captions.js` |
| Hook text ≥ 3 s / while the hook is spoken; balanced two lines | `recipes/hook/title_card` |
| Hook rate / hold rate definitions | buyer docs, later analytics (not v1) |

### What to avoid

- Meta Ads connector, launching ads, budgets: not VBase.
- Burning captions as Pillow PNG sequences: VBase captions live in the HyperFrames compositor.
- Meta placement numbers (caption y 1130, top 14%, bottom 35% covered): the bottom-35% rule would forbid y > 1248,
  which conflicts with the VBase chest band up to 1300; VBase uses its own `rules/safe_zones.json` (Shorts/Reels/X).
- Per-word accent highlight on every word: VBase uses white words with one emphasis word per sentence (§0, §9.4).
- Hook text 3–8 words: VBase uses 6–9 (script-studio).

---

## self-improve-skill (tenfoldmarc/self-improve-skill)

A generic "learn from reactions" loop for any skill. No code: a logging format and an analysis procedure.

### Method

- **Log every session** (append-only, one file per skill): input, short output summary, reaction (`approved` = used
  as-is or moved on; `modified` = kept but changed parts; `rejected` = scrapped), the **exact delta** when modified
  (the most valuable signal), and one sentence on what it teaches.
- **Analyse**: approval patterns, modification patterns, rejection patterns, creative additions the user made, and
  cross-session trends (the same change in several sessions = a systemic gap).
- **Report 3–5 patterns**, each with a concrete quoted example and frequency ("cut the hook to one sentence in 4 of 5
  sessions"), never vague ("prefers shorter").
- **Apply only after approval**, surgically: add/adjust rules from patterns, never remove core function, no silent
  rewrites, no contradictory leftovers. Log the improvement.
- Data floor: warn under 3 sessions; with 2 sessions say "limited data" and be conservative. Keep only the 5 latest
  improvement-log entries.

### What VBase reuses

| Method | VBase file |
|---|---|
| Reaction taxonomy approved / modified / rejected + exact delta + context | `engine/memory/` → `~/.vbase/memory/feedback.jsonl` (structured: look, recipe, purpose, beat, before/after props) |
| Pattern finding with frequencies and quoted evidence; ≥ 3 sessions floor | `engine/memory/` proposal step (every 5 videos, ≤ 3 proposals, §16) |
| Approval-gated, surgical rule changes; bounded change log | `~/.vbase/memory/taste.md` |

### What to avoid

- Rewriting the shipped skill file (`SKILL.md`) from user feedback: VBase writes to `~/.vbase/memory/taste.md` only;
  shipped files stay identical across customers (and get overwritten by `vbase update`).
- Free-text markdown logs as the only store: VBase needs machine-readable JSONL so code can count patterns.

---

## script-studio (tenfoldmarc/script-studio) — only `references/hooks.md`

### Method

**Four surfaces hook at the same moment, each with its own job:**
1. *Spoken first line* — the tension in words. First word inside the first second; first sentence done in ~3 s (8–12
   words); whole hook beat done by 8 s.
2. *On-screen text* — topic label + curiosity pull, carries muted viewers (30%+). **6–9 words, hard cap 9; two lines,
   never three**; optional 2–4 word "whisper" line underneath (proof, risk reversal, named method). Holds 7–10 s.
3. *Caption first line* (post caption) — whatever the other two did not cover; ~100–125 characters before "more".
4. *Frame-one visual* — must make sense with no sound; best when something is about to happen.

**Complement rule:** never repeat one surface verbatim on another; lean opposite directions (on-screen curiosity ↔
spoken clarity); together they preview the whole video in 3–5 s; sound-off test (frame one + on-screen text alone
must say what this is and why to stay).

**Open loop vs statement:** after the hook, if the viewer already knows the take, rewrite it. Statement-shaped hooks
are fine when the take stays hidden ("I lost $80K on my first flip" withholds the how). The test is the rule, not the
punctuation.

**On-screen word rules:** most important word first; fifth-grade words; specific beats vague (numbers, timeframes);
nouns over verbs on screen; capitalise the one meaningful noun; function words under a third of the overlay; earn
superlatives. 22 named mechanisms (curiosity gap, contrarian, pain callout, identity callout, proof-first, mistake,
insider reveal, named concept, list with a hook item, price anchor, speed, risk reversal, pump fake, ...), stack 2–3
at most. Anti-patterns: "in this video", "hey guys", "stay till the end", on-screen text repeating the spoken line,
answering the hook in the first 10 s, bait the body does not pay off, fake scarcity/proof.

### What VBase reuses

| Method | VBase file |
|---|---|
| Title card 6–9 words, hard cap 9, ≤ 2 lines, never the spoken words (complement rule), sound-off test | `rules/plan-rules.md` (§9.4), `engine/validate/` (word-count + overlap check vs the hook's spoken words) |
| Open-loop test for picking/hoisting the hook sentence | `rules/plan-rules.md` (hook hoist) |
| Spoken first word < 1 s, first sentence ≈ 3 s | critic timeline checks (first word ≤ 0.15 s is stricter) |
| Capitalise the one meaningful noun; function words < 1/3 | `recipes/hook/title_card` props guidance |
| Optional whisper line | `hook.title_card` optional prop |

### What to avoid

- Hook-bank scraping of competitors, Instagram outlier analysis, the dashboard: out of scope.
- VBase edits a recorded video; it cannot rewrite what was said. Hook craft applies to the **title card** and to
  **choosing/hoisting** an existing sentence, not to scripting.
- Hold time: script-studio says the on-screen text holds 7–10 s; VBase's `title_card.until_word` ends at the hook's
  end (~3 s). Pick a rule (suggest: hold until the hook sentence ends, minimum 3 s, max ~7 s, and never past the
  first cutaway).

---

## fable-five (tenfoldmarc/fable-five) — MIT, development only

Five SKILL.md files (no code, no dependencies). Install in the **build** environment: copy the skill folders into
`~/.claude/skills/` (or the repo's `.claude/skills/`), or ask Claude Code "Install the skills from
https://github.com/tenfoldmarc/fable-five". They trigger on phrasing or by name ("run the lie detector on this fix",
"architect this feature"). Never ship them in the plugin.

### Method

**lie-detector** — fix verification protocol. Fires on any "fixed / should work now / done" claim.
1. Reproduce first and capture the real error; no repro → say so and ask for steps.
2. Ledger: EXPECTED / ACTUAL / TRIGGER.
3. Name the cause in one sentence before fixing.
4. Minimal fix of the cause.
5. Prove the fix executed (restart processes, clear caches, temporary version marker).
6. Re-run the exact repro and paste real output.
7. Blast radius: run the test suite or the nearest neighbour on the same code path; try one hostile input.
Three strikes on the same bug → stop patching, log every hop, test the unverified assumption. Report is exactly one of
`VERIFIED FIXED` / `NOT FIXED` / `CANNOT VERIFY`; the word "should" is banned.

**architect** — planning playbook. ≤ 5 interview questions that change the build (core action, data, boundaries,
done check, constraints), concrete defaults instead of "TBD". Writes `plan.md` at the project root: Goal, Not doing,
Current state (verified by reading), Steps (each an outcome with Files / Do / **Done when** = a runnable check /
Status), top 3 Risks with tripwire + plan B, Open questions (must be empty before building). Step sizing: "done when"
with more than one "and" = too big; every step leaves the project working. Execution contract: one step at a time, run
the check before marking done, a step that fails twice → stop and update the plan; reality differs → update plan.md
first. Banned: "etc.", "handle edge cases", "TBD", activity-steps ("investigate").

### What VBase reuses

| Method | Where |
|---|---|
| lie-detector on every fix claim; report format in phase REPORTs | build process; `demos/P<n>/REPORT.md` |
| Three-strikes rule | build process (matches plan's "never claim without running it") |
| architect step format (outcome + runnable Done-when) for each phase's sub-plan | `docs/` phase plans |

### What to avoid

- architect writes `plan.md` at the repo root: point it at `docs/plans/P<n>.md` so it never collides with
  `VBASE_BUILD_PLAN.md` or a customer project.
- Its 5-question interview stops for answers; the VBase build runs without waiting (stop only per §21). Answer the
  questions from the build plan instead of asking the owner.
- Shipping any of the five in `vbase/`.
