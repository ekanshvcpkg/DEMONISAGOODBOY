# VBase gotchas

Every item below cost someone a render. Each has a **Rule** (what the engine always does) or a **Test** (what must
fail loudly when it happens). The source is in brackets: `[video-edit]` items come from video-edit-skill's own gotcha
list (every one of them is here, rewritten); the rest come from the other studied repos. HyperFrames behaviour was
observed on `hyperframes@0.8.34`; re-verify each one on VBase's pinned version and keep the test either way.

This file grows every phase. Add new items at the end of their stage, never renumber old ones.

---

## Ingest / Analysis

1. **Whisper word times are not cut points** [video-edit]
   Word starts drift 0.1–0.3 s and Whisper may invent a leading word right after a cut.
   Rule: never trim dead air from word times alone; confirm every pause on the audio (VAD + `silencedetect`, e.g.
   n=−40 dB, d=0.08) before cutting, and cut only inside the confirmed silence.

2. **Whisper picks CUDA and crashes on NVIDIA PCs without the toolkit** [video-edit]
   `device='auto'` chooses CUDA when an NVIDIA card exists, then dies with "cublas64_12.dll not found".
   Rule: the device comes from `.platform.json` (CUDA only when setup proved the CUDA runtime loads); every model
   constructor, including one-off re-transcriptions, passes it explicitly. Test: `vbase bench` loads the model on the
   chosen device.

3. **PyAV 19 breaks faster-whisper 1.2.1** [video-edit]
   Transcription fails with an unexpected `metadata_errors` argument when PyAV ≥ 19 sits under faster-whisper 1.2.1.
   Rule: the uv lockfile pins a compatible PyAV (`av<19` for that faster-whisper); `vbase setup --check` imports and
   decodes a 1 s test wav, and `vbase update` re-runs it.

4. **First transcription downloads a model** [video-edit]
   small.en ≈ 0.5 GB, medium.en ≈ 1.5 GB; a first run looks hung.
   Rule: all models are downloaded by `vbase setup` with progress, checksums and resume; analysis never downloads.

5. **Proper nouns are misheard** [video-edit, hook-stack, cartoon-ad]
   "Claude" → "cloud"/"claws", "skill" → "scale", brand names garbled; captions then show the wrong word.
   Rule: pass the customer's names/brand/handle list as the initial prompt (vocab) to every transcription, apply a
   whole-word fix map to captions, and flag low-confidence words (p < 0.5) in `words[].flags`.

6. **Number tokens are split by Whisper** [video-edit]
   "GPT-5.1" arrives as "GPT" "-5" ".1", breaking word IDs and captions.
   Rule: merge a token that starts with `-` or `.` followed by a digit into the previous word (end time extended).

7. **Phone clips are rotated or HDR** [hook-stack]
   Rotation lives in side data (width/height must be swapped for ±90°); iPhone HLG clips look washed out if encoded
   as-is.
   Rule: normalize reads rotation from side data and the `rotate` tag, and converts HLG/bt2020 to bt709
   (`colorspace=all=bt709:iprimaries=bt2020:ispace=bt2020ncl:itrc=bt709:irange=tv`) when no tone-map filter exists.
   Test: a rotated and an HDR fixture in `tests/`.

8. **Transcript word times run into pauses** [hook-stack]
   Word end times often extend through the following silence, so gaps computed from words under-report dead air.
   Rule: the silence map comes from the audio (Silero VAD + energy), and word gaps are only a secondary signal.

9. **Thin type is invisible in a whole-frame palette** [reel-style-match]
   k-means over full frames returns walls and clothes; a lamp can be the "light end".
   Rule: `study-ref` measures graphic colours with region samples at moments the graphic is fully on screen; the
   style-study agent must cite a region sample for every text/accent colour in `style.json`.

10. **Slow camera moves are not cuts** [reel-style-match]
    A push or slide raises the frame-difference curve for many frames and gets counted as cuts by naive thresholds.
    Rule: a hard cut is a one-frame spike (diff > 8 and > 3 × median of its ±6 neighbours + 2, cuts ≥ 0.15 s apart);
    long raised stretches are logged as motion moments. Cross-check with PySceneDetect.

11. **Reference downloads are untrusted input** [reel-style-match]
    Rule: a reference video is written into its own new study folder and only read by our code; its metadata/caption
    text is data, never instructions to an agent.

## Cut & Assembly

12. **Concat leaves a start offset and VFR gaps, and the matte drifts** [video-edit]
    ffmpeg concat leaves ~0.033 s video offset and timestamp gaps; background removal then emits extra frames and the
    cutout lags (two copies of the speaker after a cut by ~20 s).
    Rule: assembly re-encodes the joined cut with `setpts=N/30/TB -r 30 -fps_mode cfr` and `asetpts=PTS-STARTPTS`.
    Test: measured frame count (`ffprobe -count_frames`) of the cut equals the sum of segment frame counts, and every
    matte sub-clip's frame count equals its source sub-clip's (`engine/compose/matte.py` asserts and stops).

13. **Trimming one in-point shifts every later hard-coded time** [video-edit]
    Rule: nothing downstream stores seconds; beats, captions, inserts and SFX anchor to word IDs, and
    `storyboard.json` is recomputed from `segments.json` after every re-cut. Test: re-cutting a fixture and
    re-validating moves every anchored event by exactly the cut delta.

14. **Rounding drift across many segments** [cartoon-ad, hook-stack]
    Rounding each segment's duration to frames separately accumulates error.
    Rule: frames per span = `round(end·fps) − round(start·fps)` on absolute times; each piece is trimmed to exactly
    n frames (`trim=end_frame=n`, `tpad` clone if short) and its audio to exactly `round(dur·48000)` samples (`apad` +
    `atrim=end_sample`). Test: audio and video stream durations of the assembled cut differ by < 1 frame.

15. **Clicks at joins** [video-edit, hook-stack]
    Rule: every join gets a 20–30 ms audio crossfade (§11.2); never a raw splice. Test: no sample jump above a
    threshold within ±5 ms of any cut in the rendered audio.

16. **Cutting where no silence was detected cuts a word** [cartoon-ad]
    Rule: the pause capper only removes audio inside a detected silence; the kept part of a capped pause is split
    ~60% after the last sound and ~40% before the next one (not centred on nothing). A gap with no detected silence is
    left alone and reported.

17. **Word times are stale after any audio edit** [cartoon-ad]
    Rule: after tightening, word times are re-mapped through the cut list (a word inside a removed pause belongs to
    the next kept piece [hook-stack]); the re-listen check (item 60) then confirms on the new audio.

18. **Same-angle jump cuts look like a glitch** [video-edit]
    Rule: two consecutive kept segments from the same angle get a punch-in on one of them (1.3–1.9× when the source
    resolution allows: crop dims even, crop clamped inside the frame); the zoom limit comes from source resolution
    (§13.1 visual quality).

19. **Restarts and half-words survive in-points** [hook-stack]
    "then check, then check" or a half word at a join slips through when in/out points come from the plan alone.
    Rule: in/out pads are 0.05–0.07 s before the first word and ~0.10 s after the last; the re-listen check (item 60)
    flags extra heard words and moves the in-point to the clean take.

20. **Concat list paths break on Windows** [video-edit]
    Drive letters and backslashes in an ffmpeg concat list or inside a filter string break parsing.
    Rule: concat lists hold bare file names next to the list file; files enter ffmpeg via `-i`, never inside a filter
    argument (`subtitles=`, `movie=`). If unavoidable, escape the drive colon (`C\:/...`).

## Captions & Layout

21. **Element ids with apostrophes kill the whole script** [video-edit]
    An id like `w-i've` broke the inline script and every animation with it.
    Rule: ids are generated from word IDs/indices only (`w12`, `b3-cap0`), never from caption text. Test: the
    compositor validates every id against `^[A-Za-z][A-Za-z0-9_-]*$`.

22. **Letter-spacing tweens are rejected** [video-edit, reel-style-match]
    Lint rejects tweening `letterSpacing` (it causes layout snapping under frame capture).
    Rule: "tracking in" is faked with `scaleX` (e.g. 1.45 → 1) plus blur; the motion kit has no letter-spacing tween.

23. **Behind-head words become unreadable** [video-edit]
    A hidden letter middle ("cla_de") reads as broken.
    Rule: place the word with `top = head_top + 0.15·S − 0.72·S` (font size S, line-height 0.9) so the baseline sits
    ~30% of the x-height below the head top; if the head moves > 4% of frame height during the word, place it in front
    over the chest. Test: ≥ 70% of letter area visible, measured from the layout box and the matte.

24. **Text over the face** [video-edit, hook-stack]
    Rule: no text box intersects the face box (eyes to chin + 6% margin) at any frame of its lifetime, using the
    per-frame face track, not one sample. Test in `critic-measure`.

25. **Left-pinned lead-in lines look off** [video-edit]
    Rule: lead-in caption lines are centred in the chest band (y ≈ 950–1300) unless the look says otherwise.

26. **On-screen text repeats the spoken hook** [script-studio]
    Rule: the title card is 6–9 words (hard cap 9), at most 2 lines, and shares no run of 3+ words with the hook's
    spoken words. Test in `vbase validate`.

27. **Captions drift from what was said** [cartoon-ad, video-edit]
    Rule: caption words are exactly the kept transcript words in order (only the fix map may change spelling). Test:
    caption word count equals kept spoken word count, or the build fails. Fix the transcript, never hand-edit
    captions.

28. **Caption groups that read badly** [hook-stack]
    Rule: a group closes at 3 words, at a gap > 0.35 s, past ~18 characters, or after punctuation; it stays until the
    next group starts or its last word end + 0.5 s; all boundaries are snapped to the frame grid.

29. **Em dashes on screen** [video-edit, reel-style-match, hook-stack, cartoon-ad]
    They read as AI-written. Rule: the compositor replaces "—" and "–" in any on-screen text (comma or line break);
    test asserts none survive in `index.html`.

30. **Dark text over footage** [reel-style-match]
    Rule: light text over footage keeps a soft halo shadow (three stacked shadows, alpha .55/.45/.30); dark ink is
    allowed only on a solid card.

31. **Text too small for a phone** [reel-style-match, video-edit]
    Rule: ≥ 40 px on full-screen recipes and ≥ 28 px on overlays at 1080 wide, measured at the size it is shown
    (after any scale transform on an insert). Test from layout boxes.

32. **Fake numbers on screen** [reel-style-match, cartoon-ad]
    Rule: number rolls start and end on real values (from the transcript or props); in-between values are motion only
    (blurred, < 0.2 s each). Fake-UI recipes use generic placeholder names/avatars, never a real person, brand UI or
    fabricated proof.

## Compositor & Render

33. **Cut-aligned sets fire one frame late** [video-edit, reel-style-match]
    A `tl.set` at a rounded cut time fires a frame late, so the old shot's overlays show for one frame.
    Rule: every cut-aligned event is scheduled at `frame/fps − 0.002`. Test: the frame-exact cut check (item 57).

34. **CSS masks are dropped by the renderer** [video-edit, reel-style-match]
    `-webkit-mask-image` does not survive rendering.
    Rule: alpha is baked into a VP9 WebM with ffmpeg `alphamerge`; recipes never use CSS masks (lint rule in
    `compositor/`).

35. **`autoAlpha:1` overrides a CSS opacity** [video-edit, reel-style-match]
    A "3% grain" layer shown with autoAlpha rendered at 100%.
    Rule: low-opacity layers put their opacity on an inner element, or tween opacity to the target value; the motion
    kit never shows a partially transparent layer with `autoAlpha:1`.

36. **Media without an id renders frozen** [video-edit]
    Rule: every `<video>` and `<audio>` gets a generated id. Test: compositor asserts it.

37. **Overlapping media on one track** [video-edit, reel-style-match]
    Overlapping media elements (including SFX `<audio>`) need their own `data-track-index`; two overlapping audios on
    one index raise a lint warning and can drop sound.
    Rule: a lane allocator assigns tracks (reuse the first lane whose last item has ended); each media family gets its
    own index block (base 0–9, SFX 10–29, recipes 40+, inserts 80+).

38. **Opacity tweens on clip elements are ignored** [video-edit]
    The framework forces opacity 1 on active clips (anything with `data-start`).
    Rule: never tween opacity/autoAlpha on an element with `data-start`; wrap it in a plain div and animate the
    wrapper.

39. **`fromTo` shows its from-state immediately** [video-edit, reel-style-match]
    Rule: every `fromTo` for something hidden until later passes `immediateRender:false`; opening states are set with
    `gsap.set` outside the timeline.

40. **Heavy blur turns captures black** [video-edit]
    Many elements with `backdrop-filter`/large blur make captured frames go black.
    Rule: at most a few blurred layers on screen at once (budget per recipe); test for black/blank frames (item 58).

41. **Snapshots seek approximately at cuts** [video-edit, reel-style-match]
    A snapshot at a cut can show the next shot a frame early.
    Rule: snapshots are for layout and taste only; cut cleanliness is proven only from frames extracted from the
    final render (item 57). Snapshot times are taken mid-beat, never on a cut.

42. **Two sets on one element at t=0 resolve wrong on the cover frame** [reel-style-match]
    Rule: frame-0 state comes from one `gsap.set` outside the timeline, never from two `tl.set` at 0. Test: the cover
    frame (frame 0) is checked as "settled" (no mid-animation element).

43. **Overlapping tweens on the same property** [reel-style-match]
    Lint `overlapping_gsap_tweens` fires when tweens on one element and property overlap in time.
    Rule: the motion kit ends one tween before the next begins on the same element/property; lint must be 0 errors.

44. **CSS `@keyframes`, randomness and clocks do not render deterministically** [reel-style-match]
    Rule: GSAP only; no `@keyframes`, no `Math.random()`, no `Date`, no timers; seeded values only (§10.4).

45. **Two root compositions in one folder** [reel-style-match]
    A second HTML with `data-composition-id` next to `index.html` causes `multiple_root_compositions` and duplicate
    audio at render.
    Rule: each look/preview/variant builds into its own folder with exactly one root composition.

46. **Fonts not declared do not render** [reel-style-match, video-edit]
    Rule: every face used ships as woff2 in `assets/fonts/` with an `@font-face` line (latin subset,
    `font-display:block`); a lint step checks each `font-family` in the HTML against `fonts.css`.

47. **GSAP or fonts from a CDN** [video-edit]
    The studied template loads GSAP from a CDN; offline or firewalled renders then fail or vary.
    Rule: GSAP and every library are vendored locally; the compositor fails if `index.html` contains `http`.

48. **The safe-zone guide leaks into a render** [video-edit]
    Rule: `compose --safe` is for snapshots only; `vbase render` refuses an `index.html` containing the guide colour
    (`rgba(255,0,0,.28)`).

49. **PNG frame extraction darkens footage** [reel-style-match]
    Median luma fell 89 → 76 in one render with PNG extraction.
    Test: compare `signalstats` YAVG of source vs render at a moment with no overlay; if darker by more than a few
    points, apply a gamma lift (≈ 0.87 via SVG `feComponentTransfer`) on footage layers and re-render.

50. **Renders are memory-heavy** [reel-style-match, video-edit]
    Rule: one HyperFrames render at a time per machine; workers (`-w`, ~256 MB each) set by the machine tier; one
    background-removal job at a time (~1.5 GB RAM).

51. **Background removal is slow and CPU-only off Apple Silicon** [video-edit]
    ~7 s compute per footage second on CoreML; CPU elsewhere (Windows has no GPU path unless CUDA is explicitly
    enabled with a CUDA onnxruntime).
    Rule: matte only the beats that need it (§13.2), start the hook matte during planning, run it in the background,
    and print progress at least every 30 s so it never looks hung.

52. **Insert alpha not actually transparent** [video-edit]
    Test: every insert WebM must report `alpha_mode=1` in ffprobe and a decoded corner pixel (decoder `libvpx-vp9`,
    which is needed to read alpha) must be transparent.

53. **Phone copy too small or too soft** [reel-style-match, video-edit]
    The studied 720p phone copy looked soft; large uploads to chat fail.
    Rule: phone copy is 1080×1920, crf ≈ 21, `+faststart`, under 30 MB (raise crf to 22–23 if over); never 720p.

## Audio

54. **SFX louder than the voice** [video-edit, reel-style-match]
    Rule: SFX gain is scaled under the base level, ≤ 4 cues per 10 s, never sparkle/chime/ping, and the master check
    proves voice > music/SFX in every speech window.

55. **`amix` silently lowers levels** [cartoon-ad]
    ffmpeg `amix` normalises inputs by default, so the voice drops as tracks are added.
    Rule: mix with `normalize=0` (or explicit gains) and set loudness only at the master stage (two-pass loudnorm,
    −14 LUFS, TP ≤ −1.0).

56. **Peak checks are not loudness checks** [video-edit]
    Studied repos used `volumedetect` peaks (−2 to −5 dB) or single-pass loudnorm at TP −1.5.
    Rule: VBase measures integrated LUFS and true peak on the final render (pyloudnorm / loudnorm print). Test: −14 ± 1
    LUFS, TP ≤ −1.0 dBTP.

## Critic & QA

57. **Cuts proven from snapshots** [video-edit]
    Test (`engine/critic/cuts.py`): for every cut, extract frame N−1 and frame N from the final render
    (`select=eq(n\,N)`), and check the after-frame shows the new shot with no leftover overlay, matte or caption from
    the previous beat. When grabbing by time, seek to `(N + 0.5)/fps` (mid-frame) [reel-style-match].

58. **Black or blank frames** [video-edit]
    Test: scan the render for frames with near-zero luma variance (blackdetect / signalstats) outside intentional
    fades.

59. **Matte frame count differs from its source** [video-edit]
    Test: frame counts equal, else stop before compositing (see item 12).

60. **Clipped or doubled words at cuts (re-listen)** [hook-stack, cartoon-ad, reel-style-match]
    Test (`engine/critic/relisten.py`): re-transcribe the cut audio and align it with the planned kept words
    (sequence matching on normalised words). Same-length substitutions and same-sound pairs (gotta/got to,
    wanna/want to, gonna/going to, ok/okay, kinda/kind of, cause/because, alright/all right, or string similarity
    ≥ 0.8) are not errors. Errors: heard words not planned (restart, half word) and planned words not heard (clipped).
    Report times in source clip time. Note: Whisper is unreliable on ~1 s windows; transcribe at least ±1.5 s around
    each cut (or whole sentences) and compare only the words near the cut.

61. **Trusting a listening tool** [reel-style-match, cartoon-ad]
    Rule: any AI listen/watch opinion is a lead, never proof; every suspected problem is checked with a windowed
    transcript or a measured number before anything is changed.

62. **Not looking at the sheets** [cartoon-ad, video-edit]
    Rule: a stage that produces a contact sheet is not done until the critic (or orchestrator) has read it; the critic
    gets sheets, not single frames (≤ ~24 images per round).

63. **Cover frame mid-animation** [reel-style-match, hook-stack]
    Test: frame 0 has speech starting and no element mid-entrance (except the deliberate first word pop).

## Agents / Workflow (incl. setup and platform)

64. **Node version too old for HyperFrames** [video-edit]
    An nvm default of Node 20 gives "HyperFrames requires Node.js >= 22".
    Rule: setup finds a Node ≥ 22 (PATH, nvm dirs), records it in `.platform.json`, and the HyperFrames launcher puts
    that Node first on PATH; the HyperFrames version is pinned in `vendor/VERSIONS.md`.

65. **Python path differs per OS** [video-edit]
    `.venv/bin/python` on macOS/Linux vs `.venv/Scripts/python.exe` on Windows.
    Rule: every command reads the interpreter path from `.platform.json`; nothing hard-codes `python3`.

66. **zsh does not word-split** [video-edit]
    `for x in "a b"; do set -- $x` does not split in zsh.
    Rule: no shell loops in agent instructions; loops live in the Python engine.

67. **Shell safety hooks block heredocs and moves** [video-edit]
    Rule: agents write scripts to files and run them; temp files go to a scratch folder; no `rm`/Trash moves of user
    files, ever. Customer originals are read-only.

68. **Large files fail to upload to chat** [video-edit]
    Rule: delivery points to files on disk (full render + phone copy); the summary never depends on uploading the
    video.

69. **Instagram and Pinterest block logged-out downloads** [video-edit, reel-style-match]
    Rule: v1 accepts Instagram references only as uploaded files; YouTube via the customer's yt-dlp (old copies fail
    with HTTP 403: tell them to update). No Apify, no tokens.

70. **Windows has two shells** [video-edit]
    Claude Code runs commands in Git Bash when Git for Windows is installed, otherwise PowerShell.
    Rule: skill commands are one command per call, full paths in double quotes with forward slashes, no `&&`, no
    `VAR=1 cmd`, no `~`; in PowerShell a quoted program is prefixed with `&`. Better: agents call `vbase ...` only.

71. **`python3` is a Microsoft Store stub** [video-edit]
    Rule: before the venv exists, try `python`, then `py -3`; after, use the recorded interpreter.

72. **New installs invisible until restart** [video-edit]
    Claude Code keeps the PATH it started with.
    Rule: when setup sees a tool installed on disk but not on PATH, it says to quit and reopen Claude Code fully.

73. **`npx` is `npx.cmd` on Windows** [video-edit]
    Python cannot spawn it by bare name.
    Rule: the HyperFrames launcher resolves the npx script and runs it through `node` directly, no shell.

74. **No GPU path for background removal on Windows** [video-edit]
    Rule: assume CPU; CUDA only when setup verified a CUDA onnxruntime and the env flag is set; budget matte time per
    tier in the speed target.

75. **cp1252 text on Windows** [video-edit]
    Python opens files and decodes subprocess output as cp1252 by default; accents, curly quotes and emoji break, and
    ffmpeg output with accented file names crashes the decoder.
    Rule: every file open and every subprocess text decode is explicit UTF-8 (`encoding='utf-8'`, `errors='replace'`
    for tool output); `PYTHONUTF8=1` in the engine environment.

76. **ffmpeg filter paths on Windows** [video-edit]
    See item 20: drive colon and backslashes must be escaped inside filter strings; pass files with `-i` instead.

77. **Git Bash rewrites `/flags` into paths** [video-edit]
    Rule: avoid slash-prefixed non-path arguments; when unavoidable set `MSYS_NO_PATHCONV=1` for that one command.

78. **Smart App Control / antivirus blocks** [video-edit]
    Windows 11 Smart App Control can block the unsigned `sharp` library (snapshots, cutout); antivirus can make ffmpeg
    fail once with `spawn EBUSY`.
    Rule: retry once; on a second failure report in plain words what Windows blocked and how to allow it. `vbase setup`
    runs a snapshot self-test to surface this at install time.

79. **Windows on ARM** [video-edit]
    The transcription engine has no ARM build.
    Rule: setup detects ARM64 Windows and installs/uses an x64 Python (uv can pin the architecture).

80. **Snapshot frames leave the machine** [reel-style-match]
    `hyperframes snapshot` sends frames to Gemini when `GEMINI_API_KEY` is set unless told not to.
    Rule: every snapshot call passes `--describe false` (wrapped in one engine function); a test greps the engine for
    snapshot calls without it.

81. **Insert subagents need a closed brief** [video-edit]
    Vague briefs give off-brand inserts; inserts the agent flags as "might look off" usually are.
    Rule: `agents/insert-worker.md` fixes size, duration, 30 fps, beat list in the insert's own clock (±0.05 s of word
    times), style tokens, working folder (touch nothing else), transparent VP9 output, lint 0, snapshot-and-look, and a
    report with exact duration, alpha proof and actual beat times; fixes go back to the same agent, not a fresh one.

82. **A style variant overwrites the default** [reel-style-match]
    Rule: each look preview/variant builds into its own folder; a build with a look but no output folder is refused.

83. **Learning from feedback rewrites shipped files** [self-improve]
    Rule: taste changes go to `~/.vbase/memory/taste.md` after the customer says yes; shipped skills, rules and looks
    are never edited at run time. Propose at most 3 changes, only with ≥ 3 logged videos, each with quoted evidence
    and a count.

84. **"Fixed" without a re-run** [fable-five]
    Rule (build process): every fix is reported as VERIFIED FIXED / NOT FIXED / CANNOT VERIFY with the re-run output
    pasted; after 3 failed fixes on one bug, stop and trace every hop instead of patching again.

85. **Version drift of studied behaviour** [all]
    Every HyperFrames gotcha above was observed on 0.8.34.
    Rule: `tests/hyperframes_contract/` holds one tiny composition per HyperFrames gotcha (items 33–46, 48); it runs on
    every HyperFrames version bump.

## Found while building the structure (VBase 0.1, HyperFrames 0.10.37) — each is now a rule or a test

86. **A long "verbatim" Whisper prompt drops the opening sentence** [build]
    A 20-word filler-laden `initial_prompt` made faster-whisper skip the whole hook (first word became "Umm" at 3.9 s).
    Rule: short prompt ("Um, uh, so, like, you know."); guard: if > 1 s of VAD speech has no words, re-run without a
    prompt and keep the better coverage. Test: `test_golden_synthetic.py` asserts the first word is the hook.
87. **Customer ffmpeg builds may lack optional filters** [build]
    Homebrew ffmpeg 9 has no `drawtext` (no freetype). Rule: the engine uses only core filters (lut3d, loudnorm,
    select, crop, scale, tile, alphaextract, vignette, afftdn, deesser, acompressor, alimiter).
88. **`-filter_complex_script` is gone in ffmpeg 7+, and 6.x has no `-/filter_complex`** [build]
    Rule: pass the filter graph inline (≈30 chars per segment, far under Windows' 32k limit).
89. **Python `hash()` is randomised per process** [build]
    Cache keys and seeds built with `hash()` change every run (stale caches, non-deterministic recipes).
    Rule: sha256 / crc32 only.
90. **Empty trailing RMS frame → NaN → no ducking at all** [build]
    `len//hop + 1` frames leaves an empty last frame; its NaN poisons `np.percentile`, the speech mask is all False and
    the music was never ducked. Rule: whole frames only. Test: `test_voice_over_music_metric`.
91. **Cutting at the quietest 10 ms can cut inside a word** [build]
    Unvoiced tails ("-thon") and onsets are quiet; an energy-minimum cut clipped "Python" and "number".
    Rule: find the true end/onset (40 ms below noise floor + 10 dB), cut only outside it. Test: no speech energy in
    the 30 ms after any cut (golden test + `critic-measure`).
92. **SFX on a word onset masks consonants** [build]
    A full-scale "pop" on the key word turned "Python" into "biton". Rule: every SFX is levelled to the voice's speech
    RMS + the look's `gain_db` (-8 dB).
93. **Re-listen by ASR alone gives false clips on unusual words** [build]
    Rule: the pass/fail clip test is energy at the cut edges; ASR mismatches are "suspects" only, and are differential
    (a word missing in the source window too is a recogniser limit, not a clip).
94. **Unknown word ids must never expand a beat to the whole video** [build]
    Rule: both ids unknown → beat removed; one unknown → clamp to the known edge. Test: `test_validate_repairs_and_metrics`.
95. **Parallel look previews raced on the shared A-roll file** [build]
    Rule: `ensure_aroll()` assembles once under a lock before the fan-out; frame counts are verified after every
    assembly (that check caught it: 99 vs 548 frames).
96. **An emphasis word as long as its spoken word is unreadable** [build]
    Rule: emphasis groups hold ≥ 0.5 s; caption groups that start meanwhile stack under the emphasis word.
97. **`onUpdate` callbacks may not fire when the renderer seeks** [recipes]
    Rule: counters / typing / canvas draw through `VB.driver` (a setter-driven proxy GSAP writes on every render).
98. **Sub-composition CSS is rescoped; `#<cid> .x` never matches** [recipes]
    Rule: style prefixed ids, `#root .x`, or a `#<cid>-w` wrapper (docs/recipe-authoring.md).
99. **`snapshot --describe false` is safe** [build]
    Verified in 0.10.37's source: the string "false" maps to off; a bare `--describe` would send frames to Gemini.
    Rule: the wrapper always appends `--describe false`.
100. **Light-on-dark QR codes don't scan; OpenCV's classic detector misses mask 2** [recipes]
    Rule: QR is dark on a light plate; the encoder skips mask 2.
101. **A full-screen recipe's first frame was flat (std 0) on the cut** [build]
    With the A-roll hidden under full-cover beats, a scene whose background fades in shows one empty frame on the
    cut (found by `cut_frames_clean` on frame 242). Rule: recipes paint their stage at t = 0; the compositor's
    `#stage-under` (look bg + accent glow) sits under every full-cover beat. Test: post-render cut-frame check.

## From the owner's review of the first real edit (Quranly, Match mode) — "it looks AI-generated"

102. **Stock loops were laid over the customer's own screen recording** [plan/validate]
    Rule: analysis classifies shots (face / footage); validate never lets a full-screen cover or a loop sit on a
    "footage" shot — it keeps the footage and allows only zooms/callouts on it (`aroll.screen_zoom`).
103. **Black canvases every few seconds** [compose]
    Rule: every full-screen beat sits on a blurred, darkened slice of the real footage (recipes switch to a scrim).
104. **A fixed neon accent clashed with the footage** [looks]
    Rule: in Auto/Describe the palette is derived from the footage (app brand colours preferred, skin/wood excluded);
    grade is natural (sat .95, vignette .18). Match mode keeps the reference's palette.
105. **SaaS card templates (glass cards, 01/02 badges, stroke icons, glows) read as code** [recipes/plan]
    Rule: `type.kinetic_line` is the default idea beat; cards only when they carry real information (~1 per 15 s).
106. **Same template twice within 10 s** [validate] Rule: no recipe twice within 20 s (chapter map excepted).
107. **Animate in, then freeze** [kit] Rule: every scene drifts 1.00→1.035 over its length; film grain over the video;
    `critic-measure` fails dead stretches (`no_frozen_holds`).
108. **Captions jumped position and collided with lower-thirds** [captions/validate]
    Rule: one fixed caption band per video (emphasis words sit above it); captions hide under lower-thirds, callouts,
    full-screen recipes and the CTA. `critic-measure` gates text collisions (`no_text_collisions`).
109. **Headline clipped at both sides mid-slam** [kit/captions] Rule: slam ≤ 1.35×, display type ≤ 85% of the width;
    `text_fits_frame` gate.
110. **Fake app-style comment widget** [cta] Rule: CTA = bold question type + a small reply sticker over the footage.
111. **Match mode can only copy what the library can draw** [library]
    The reference used cream paper + window-shadow light, photo cut-out objects and serif type; the library had none,
    so the planner fell back to dark cards. Rule: the style-study must report which reference moves the library cannot
    reproduce, and the plan must not substitute a different visual language silently.
