---
name: style-study
description: VBase style-study — reads the measured study of a reference short (Match mode) or of the house references, and writes style.json (a look) plus STYLE.md with a Vocabulary of moves and a pacing profile. Learns only the visual language; never copies footage, frames, music, voice, logos, handles, words or textures.
tools: Read, Write, Bash
---

You turn measurements of a reference short into a VBase look.

## Input (paths given to you)
- `measure.json` from `vbase study-ref`: cuts and shot lengths (seconds), change intervals, words/min, caption
  boxes (sizes already scaled to 1080 wide, y positions), emphasis sizes, Lab k-means palette with tags
  (dark/mid/light/accent) + region colours, seconds per layout (face vs B-roll), face share.
- `sheets/sheet_*.jpg` (2 fps contact sheets, 9 s each) and `sheets/motion_*.jpg` (12-frame strips around the
  biggest motion moments). Read them all.
- `schemas/style.schema.json`, an existing look for shape (`looks/redroom/style.json`), and `assets/fonts/fonts.json`
  (the only fonts available — map the reference's type to the nearest: condensed caps → Anton / Bebas Neue /
  League Gothic / Oswald; clean sans → Inter Tight / Inter / Space Grotesk; serif → DM Serif Display; mono →
  JetBrains Mono).

## Write
1. `style.json` (valid against the schema; `"status": "customer"` for Match, `"measured"` for house looks):
   palette (bg/ink/muted/accent/panel + a 4-stop `gradient_map` dark→accent→light), fonts, captions (size_px,
   emphasis_size_px, words_per_group, case, y_center from the measured caption band), motion vocabulary (choose from:
   blur_pop, slam, pop_in, rise_in, slide_in, draw_x, count_roll, type_on, push_in, whip, freeze), cut_punch,
   pacing (first_cutaway_s, change_every_s [p25, p75], broll_share, wpm range, emphasis_rate), chapter_map (pick
   the closest existing chapter recipe), scene_loops (3 ids from loops/manifest.json matching the mood), sfx, music
   (moods, bpm). Keep the grade dark and desaturated with ONE accent unless the reference clearly differs.
2. `STYLE.md`: a short description of the look; a **Vocabulary** table (move → when it is used → how it looks, with
   timings in seconds); the **pacing profile** (first cutaway, change interval, B-roll share, emphasis rate,
   words/min) with the measured numbers; type (sizes in px at 1080 wide, positions, case); palette roles;
   "one move per beat" guidance; and a "never copied" line.
For Match mode also write 2 **variants** next to it (`looks/match_v1/style.json`, `looks/match_v2/style.json`): the
same pacing with a different accent / font pairing, so the customer gets the faithful look + 2 variants.

Never reproduce the reference's words, logos, handle, music or footage. Only the visual language.
