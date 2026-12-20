# Plan rules — read before the one planning pass (§9.4)

You write ONE `edit_plan.json` (schema: `schemas/edit_plan.schema.json`). You pick **word ids, recipe ids and props**.
You never write timestamps, frames, HTML, CSS or code. `vbase validate` turns ids into frames and repairs small errors.

## Hook (first ~3 s)
- Speech starts on frame 0. The hook = **a number + a promise + an audience** ("3 skills that pay ₹1L/month in 2026").
- If a later self-contained sentence is a stronger hook, hoist it: `keep.hook_hoist = {"from": "wX", "to": "wY"}`, and
  say so in `summary`.
- Hook beat: `purpose: "hook"`, layout `AROLL_TEXT_BEHIND` (a big word behind the head; put that word in both
  `emphasis` and `behind_head`) or `AROLL_FULL` / `AROLL_PUNCHIN`. The face is always on screen in the hook.
- **Title card** over the hook: 6–9 words, **never the same words as the spoken line** (the four hook surfaces:
  spoken line, on-screen title, caption, visual must each add something). Open loop or bold statement. `until_word` =
  the last hook word.

## Cuts (`keep`)
- Drop fillers (`um`, `uh`, `er`, `hmm`; words flagged `filler`), false starts, abandoned retakes (flagged `retake`;
  keep the LAST clean take), other voices (`other_voice`). `filler_candidate` words ("so", "like", "basically",
  "actually", "you know", "I mean" at a sentence start) — drop them unless they carry meaning.
- Ranges allowed: `"w40-w47"`. Pauses are capped by code (0.12 s in a sentence, 0.20 s between). At most one
  dramatic pause: `keep.dramatic_pause_after` = a word from `dramatic_pause_candidates`, before a reveal.

## Beats
- Beats are contiguous runs of kept words. Make a visual change every 1.5–2.5 s; first cutaway by ~4 s.
- **Purpose → layout** (first is the default): hook → TEXT_BEHIND/FULL/PUNCHIN · list_item/chapter → FULL_GRAPHIC ·
  stat/number → FULL_GRAPHIC or AROLL_TOP_CARD · place → FULL_BROLL · mood/emotion → FULL_BROLL or AROLL_PUNCHIN ·
  product/tool/app → FULL_BROLL or AROLL_TOP_CARD · proof/quote/news → FULL_BROLL · explanation/concept → FULL_GRAPHIC,
  FULL_BROLL or AROLL_TEXT_BEHIND · personal_story → AROLL_FULL/PUNCHIN · cta → AROLL_FULL.
- **Emphasis**: exactly one word per sentence, from `emphasis_candidates` plus meaning (the number, the payoff noun).
- **Lists**: every list item shows the look's chapter map (`theme.look_candidates[0]`'s `chapter_map`): the SAME
  recipe each time, full `items` list, `active` = this item's 1-based index, `land_at` = the item's word.
- **B-roll order of preference**: a live recipe (data card, fake UI, map, diagram) → a scene loop (`visual.loop`, with
  a live overlay recipe if it helps) → an A-roll treatment (`aroll.punch_in`, `aroll.push_in_slow`,
  `aroll.freeze_label`, `aroll.whip_to_broll`). A text-only card is the last resort, **max 1 per video**.
- **Key moments**: props that say *when* (`land_at`, `at`, `highlight_at`…) take a **word id**, so the number lands
  on the spoken number.
- **Places**: a map recipe (`place.*`, `chapter.dark_map_pins`) or a scene loop with a location label. Never pretend
  to be real footage.
- **Split screen** only if the description or the reference asks for it (`constraints.split: true`).
- Fake UI is generic (no real brand names, logos or UIs).

## Make it look edited by a human, not generated (owner review, read every time)
- **The customer's own footage is the best B-roll.** `context.json` → `shots`: "footage" = their screen recording,
  phone, product or B-roll. Never cover it with a loop or a full-screen card. Put callouts ON it: `aroll.screen_zoom`
  (zoom into the real number / button / screen region; read `focus_x`/`focus_y` off the contact sheet) or a lower
  label. A fake UI card of an app that is visible in the footage is forbidden.
- **Default idea beat = `type.kinetic_line`** (big editorial type over the blurred footage). Use data cards, diagrams,
  fake-UI and 3D recipes only when they carry real information the type can't (a comparison, a real list, a chart).
  At most ~1 such card per 15 s. No icon rows as decoration.
- **No template twice within 20 s** (the chapter map is the one exception). The engine enforces it.
- **Scene loops (fog, stars, light sweeps) are opt-in** (`constraints.loops: true` only if the reference or the customer
  uses them). Without it the engine turns loop beats into punch-ins on the real footage.
- Colours come from the footage (an app's brand colour, the room's light); do not set `accent_override` unless asked.
- Fewer, longer, meaningful beats beat many template cuts: a punch-in / zoom on the speaker is a valid visual change.

## Looks and CTA
- `theme.look_candidates`: 3 looks that fit topic and tone (Auto); Match: `["match", …2 variants]`; Describe: the
  closest looks + `accent_override` if a colour was asked for, and the rest of the customer's style wishes as
  `constraints.style_overrides` (a partial style.json, e.g. `{"captions": {"size_px": 90}, "pacing": {"change_every_s": [2, 3]}}`);
  the engine builds a "describe" look from it and offers it first with 2 variants.
- `cta`: the customer's choice (`comment` / `follow` / `qr`), `from` = first word of the CTA sentence, `text` = a
  short question / line (comment: a question that is easy to answer in one word).

## Budget (§4.3)
One planning pass. If `vbase validate` sends beats back, fix ONLY those beats (max 2 tries). No extra passes.
