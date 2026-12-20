# Layout (9:16, 1080×1920) — §12

| Layout | What shows | Notes |
|---|---|---|
| AROLL_FULL | the speaker | captions in the chest band |
| AROLL_PUNCHIN | the speaker, tighter (scale ~1.15 about the face) | max 1.10 when the source was upscaled |
| AROLL_TEXT_BEHIND | the speaker with one huge word behind the head | needs the person matte; falls back to the word in front |
| AROLL_TOP_CARD | the speaker + a card in the top band (y 220–604, ≤ 20% of height) | never covers the face |
| AROLL_LOWER_LABEL | the speaker + a label above y 1470, below the face | |
| FULL_BROLL | a full-screen cutaway (recipe or scene loop) | captions stay |
| FULL_GRAPHIC | a full-screen live recipe (data, chapter map, diagram) | captions hidden by default (the graphic carries the words) |
| BROLL_WITH_VOICE_CAPTIONS | a scene loop with the voice captions on top | |
| SPLIT | off unless asked for | never a lazy half-and-half |

- **Safe zone**: top 220 px clear; nothing readable below y 1470; sides 35 px; right 100 px clear from y 1155.
- **Face**: never cover the eye-to-chin band (+6% margin). Measured from MediaPipe per caption window.
- **Behind-head words**: baseline ≈ 0.15·S below the head top (top = head_top − 0.57·S) so ≥ 70% of each letter shows;
  head top measured from the matte alpha over the word's own window; if the head moves > 4% of the frame height
  during the word, the word goes in front over the chest instead.
- **Captions**: 1–3 words, word by word, chest band (y ≈ 950–1300), pushed below the chin when needed; one emphasis
  word per sentence in the look's huge condensed caps, sized from the real font metrics to fit 940 px.
- **Cuts**: every cut gets the look's cut punch (scale 1.05 → 1 over 0.3 s) or a push-in.
