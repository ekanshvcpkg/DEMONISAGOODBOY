# Looks — §8

Each look is `looks/<id>/style.json` (schema `schemas/style.schema.json`): grade (code-generated .cube LUT applied
to the A-roll with ffmpeg), palette with ONE accent + a gradient map (recolours every scene loop), fonts, captions,
motion vocabulary, pacing, chapter map recipe, scene loops, SFX and music moods.

| id | name | for | chapter map | status |
|---|---|---|---|---|
| redroom | Red Room | career, money, skills, tech (urgent) | chapter.red_room_cards | placeholder until refs/house is measured |
| constellation | Constellation | AI, tech, systems (curious) | chapter.constellation_nodes | placeholder |
| atlas | Atlas | places, travel, migration (documentary) | chapter.dark_map_pins | placeholder |
| paper | Paper | lifestyle, health, food (warm, neutral) | chapter.split_flap_list | placeholder |
| slate | Slate | news, finance, general (neutral) | chapter.split_flap_list | placeholder |
| match | (per project) | Match mode: written by the style-study agent into <project>/looks/ | — | customer |

Auto mode: pick the 3 looks whose topics/tones fit best. Describe mode: the closest looks + `accent_override`.
Look previews: 3 looks × (hook mid, first B-roll mid, an emphasis word) as a labelled 3×3 grid, ≤ 90 s, no full render.
