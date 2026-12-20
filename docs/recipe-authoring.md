# Writing a VBase recipe

A recipe is a tested, parameterised HyperFrames scene. The planner (an AI) only ever picks a recipe **id + props**;
plain code builds the scene. So every recipe must look premium for *any* valid props, on *every* look.

## Files (`recipes/<category>/<name>/`)

| File | What |
|---|---|
| `recipe.json` | Manifest, validated by `schemas/recipe.schema.json`. `props` is a JSON Schema (with `default`s, `maxLength`s, `additionalProperties:false`). |
| `build.mjs` | `export default function build(ctx, kit, template)` → returns the scene HTML string (use `kit.scene(...)`). |
| `template.html` | Optional static markup if you prefer `kit.fill(template, vars)` over string building. |
| `test_props.json` | Exactly 3 prop sets: typical, longest/edge (max lengths, many items), minimal (only required props). |

Exemplar: `recipes/data/big_number/` — read it first.

## `ctx` (what build receives)

`cid` (unique scene id; **prefix every element id with it**), `props` (validated, defaults filled), `duration` (s),
`layout` (one of the recipe's `layouts`), `style` (the look's style.json: `palette.{bg,ink,muted,accent,panel}`,
`fonts`, `captions`, `motion`), `key` (named key moments in scene seconds, e.g. `key.land_at`), `loop`
(`{src}` of a recoloured scene loop that `kit.scene` already puts behind your markup, or `null`), `seed`, `width`/`height` (1080×1920).

## Kit (`recipes/_kit/kit.mjs`) — do not edit; ask the lead if you need a change

`kit.scene(ctx, {css, body, script, families})` wraps everything in a valid HyperFrames sub-composition
(`<template>`, `#root`, local `@font-face`, CSS tokens, GSAP, motion kit, timeline registration).
In `script` you have `tl` (paused timeline), `D` (duration), `P` (props) and `VB` (motion kit):
`blurPop, slam, popIn, riseIn, slideIn, fadeIn, blurOut, fadeOut, drawX, drawPath, countRoll, typeOn, pushIn, drift, pulse`.
Helpers: `kit.esc`, `kit.fill`, `kit.rgba(hex,a)`, `kit.rng(seed)`, `kit.keyTime(ctx, name, frac)`, `kit.exitAll(sel, ctx)`, `kit.SAFE`.
CSS tokens: `var(--bg) --ink --muted --accent --panel --font-caption --w-caption --font-emph --w-emph --font-label --w-label --font-title --w-title`.
Category-shared helpers go in `recipes/<category>/_shared.mjs` (import it relatively from build.mjs).

## Hard rules (the harness and `hyperframes check` enforce most of them)

1. **Safe zone** (1080×1920): every readable text box inside x 35–1045, y 220–1470; nothing readable right of x 980 below y 1155.
2. **Text size**: ≥ 40 px on full-screen recipes, ≥ 28 px on overlays. Big numbers/headlines in `--font-emph`, body in `--font-caption`, small caps labels in `--font-label`.
3. **Determinism**: no `Math.random` (use `kit.rng(ctx.seed)` at *build* time and bake values), no `Date`, no network, no external images, fonts only via the tokens. Icons: inline the SVG from `assets/icons/lucide/<name>.svg` at build time (read the file in build.mjs). Maps: build static SVG paths at build time from `assets/geo/countries-110m.json` with `d3-geo` + `topojson-client` (both in node_modules).
4. **HyperFrames contract**: GSAP `fromTo` only (never `from`), never a CSS `transform` on an element GSAP transforms (set start state inside `fromTo`), never tween `display/visibility`, no `repeat:-1`, every id prefixed with `ctx.cid`, end states land before `D`.
5. **Layouts**: `FULL_GRAPHIC`/`FULL_BROLL` own the whole frame — paint a rich background (layered radial gradients, subtle grid/noise SVG, vignette) **unless `ctx.loop` is set**, in which case keep the background transparent-ish (a dark scrim at most) so the loop shows. `AROLL_TOP_CARD` = card in the top band only (y 220–604, ≤ 20% of height), everything else transparent so the speaker shows. Overlay recipes (`ovl.*`, `cta.*`): transparent root; never cover the face band (roughly y 500–950 on a talking head) except where stated.
6. **Key moment**: if the recipe has a moment that should land on a spoken word (number lands, item highlights, line draws), expose it as a word-id prop (e.g. `land_at`), set `"key_moment_prop"` in recipe.json, and time it with `kit.keyTime(ctx, "<prop>")`.
7. **Motion**: something moves at all times (no static stretch > ~1.5 s): entrance in ≤ 0.45 s, a slow push/drift while held, clean exit in the last 0.2 s (`kit.exitAll`). One idea on screen. The accent colour is used once or twice, never everywhere.
8. **Quality bar**: every frame must look like a frame from a premium explainer short (think high-end YouTube Shorts / Reels motion design), not a slide. Depth (shadows, glows, layered planes), real typographic hierarchy, generous spacing, nothing cramped, long props never overflow (shrink with clamp or wrap, test with the longest test props).
9. **Fake UI must be generic**: no real product logos, brand colours or trademarked UI (no ChatGPT/Claude/X/Instagram look-alikes). A plausible generic chat / table / doc / post.
10. **`fallback`**: must be another existing recipe that serves the same purpose and is *not* a text card. Only `text_card: true` recipes are text-only cards (at most one is used per video).
11. **Source**: `source.block` names the HyperFrames catalog block(s) you studied (`_reference/hyperframes/registry/blocks/<name>/`, Apache-2.0: you may adapt code; say so in `source.notes`), `source.license`.

## Test

```
bin/vbase recipes test <id> [<id>...]      # 3 test_props x 2 looks: lint, mount, not blank, safe zone
```
Outputs land in `demos/recipes/tests/<id>/<look>_<n>/snaps/*.png` — **look at the PNGs** (Read tool) and iterate
until they look premium. A recipe is done only when the command reports PASS and the snapshots look right.

## Lessons from the first library build (read these)

- **CSS scoping**: HyperFrames rescopes a sub-composition's CSS to its mount. The scene root's id is `root`, so
  `#${cid} .x` never matches. Style elements by their own prefixed ids (`#${cid}-card`), or wrap your markup in a
  `<div id="${cid}-w">` and scope under that; `#root .x` also works.
- **Seek-safety**: the renderer *seeks* the timeline frame by frame. Anything that writes the DOM from a callback
  (`onUpdate`) may not run on a seek. Use `VB.driver(tl, t, d, ease, fn, from, to)` (a setter-driven proxy GSAP writes
  on every render) for counters, typing, canvas redraws. `VB.countRoll` and `VB.typeOn` use it.
- The harness snapshots at 15/55/92% of the scene, plus just before and after the key moment for recipes with a
  `key_moment_prop`, and tests every declared layout (first prop set) — not only the first.
- **Frame 0 of a cutaway is never empty**: the A-roll is hidden on full-screen beats (a hard cut), so your scene's
  first frame is what the viewer sees on the cut. Paint the background/stage at full opacity from t = 0 and animate
  only the content in. (The compositor also lays a look-coloured stage under every full-screen beat as a safety net;
  the post-render check fails a flat frame at any cut.)
