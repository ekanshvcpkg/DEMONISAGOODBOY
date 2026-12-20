// Shared helpers for the overlay / hook / cta / 3d recipes (build time only, plain Node).
// - icon(): inline a Lucide SVG (ISC) from assets/icons/lucide.
// - measure()/fit()/wrapFit(): real text metrics from the local OFL font files via fontkit,
//   so long props shrink or wrap at build time instead of overflowing.
// - glyphPaths(): outline commands of a word (used by the three.js extruded word).
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const require = createRequire(import.meta.url);
const fontkit = require("fontkit");
const FONTS = JSON.parse(readFileSync(join(ROOT, "assets", "fonts", "fonts.json"), "utf8")).families;

const cache = new Map();
function fontFor(family, weight) {
  const k = `${family}|${weight}`;
  if (cache.has(k)) return cache.get(k);
  const spec = FONTS[family] || FONTS["Inter"];
  let f = fontkit.openSync(join(ROOT, "assets", "fonts", spec.file));
  if (f.variationAxes && f.variationAxes.wght) {
    const ax = f.variationAxes.wght;
    try { f = f.getVariation({ wght: Math.min(ax.max, Math.max(ax.min, Number(weight) || 400)) }); } catch { /* keep default */ }
  }
  cache.set(k, f);
  return f;
}

// role: "caption" | "emphasis" | "label" | "title"  ->  {family, weight}
export function roleFont(style, role) {
  const f = (style && style.fonts) || {};
  const spec = f[role] || (role === "title" ? f.emphasis : null) || { caption: "Inter Tight 800", emphasis: "Anton", label: "JetBrains Mono 500" }[role] || "Inter 700";
  const m = String(spec).match(/^(.*?)(?:\s+(\d{3}))?$/);
  return { family: m[1].trim(), weight: Number(m[2] || 400) };
}

// Width in px of `text` set in role font at `px`, with letter-spacing in em and optional uppercase.
export function measure(style, role, text, px, { ls = 0, upper = false } = {}) {
  const { family, weight } = roleFont(style, role);
  const f = fontFor(family, weight);
  const s = upper ? String(text).toUpperCase() : String(text);
  if (!s.length) return 0;
  const run = f.layout(s);
  return (run.advanceWidth / f.unitsPerEm) * px + ls * px * Math.max(0, s.length - 1);
}

// Largest px in [minPx, maxPx] such that the single line fits maxW.
export function fit(style, role, text, maxW, maxPx, minPx, opts = {}) {
  const w = measure(style, role, text, 100, opts);
  if (!w) return maxPx;
  return Math.max(minPx, Math.min(maxPx, Math.floor((maxW / w) * 100)));
}

// Greedy wrap at a size: returns lines.
export function wrap(style, role, text, px, maxW, opts = {}) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (!cur || measure(style, role, t, px, opts) <= maxW) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Largest px (stepping down) whose wrap fits in maxLines and whose every line fits maxW.
export function wrapFit(style, role, text, maxW, maxLines, maxPx, minPx, opts = {}) {
  for (let px = maxPx; px >= minPx; px -= 2) {
    const lines = wrap(style, role, text, px, maxW, opts);
    if (lines.length <= maxLines && lines.every((l) => measure(style, role, l, px, opts) <= maxW)) {
      return { px, lines: opts.balance === false ? lines : balance(style, role, text, px, maxW, lines.length, opts) };
    }
  }
  const lines = wrap(style, role, text, minPx, maxW, opts);
  return { px: minPx, lines };
}

// Same line count, narrowest width: avoids one-word orphans ("THE 40-HOUR WEEK IS DYING / FAST").
export function balance(style, role, text, px, maxW, n, opts = {}) {
  if (n < 2) return wrap(style, role, text, px, maxW, opts);
  let lo = 0, hi = maxW, best = wrap(style, role, text, px, maxW, opts);
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const l = wrap(style, role, text, px, mid, opts);
    if (l.length <= n && l.every((s) => measure(style, role, s, px, opts) <= mid + 0.5)) { best = l; hi = mid; } else lo = mid;
  }
  return best;
}

// Inline a Lucide icon. Unknown names fall back to `fallback` (or nothing).
export function icon(name, { size = 48, stroke = 2, cls = "", fallback = "sparkles" } = {}) {
  const safe = String(name || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  let file = join(ROOT, "assets", "icons", "lucide", `${safe}.svg`);
  if (!safe || !existsSync(file)) {
    if (!fallback) return "";
    file = join(ROOT, "assets", "icons", "lucide", `${fallback}.svg`);
    if (!existsSync(file)) return "";
  }
  let svg = readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
  svg = svg
    .replace(/\swidth="24"/, ` width="${size}"`)
    .replace(/\sheight="24"/, ` height="${size}"`)
    .replace(/stroke-width="2"/, `stroke-width="${stroke}"`)
    .replace(/class="[^"]*"/, `class="${cls}"`)
    .replace(/\s*\n\s*/g, " ");
  return svg;
}

// Outline commands for `text` in the role font, normalised so cap height = 1 and the word is centred on x.
// Returns {width, glyphs:[{x, cmds:[[op, ...args]]}]} with y up (three.js convention).
export function glyphPaths(style, role, text, { ls = 0.02 } = {}) {
  const { family, weight } = roleFont(style, role);
  const f = fontFor(family, weight);
  const cap = f.capHeight || f.ascent * 0.7;
  const run = f.layout(String(text));
  const out = [];
  let x = 0;
  run.glyphs.forEach((g, i) => {
    const cmds = g.path.commands.map((c) => {
      const op = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" }[c.command];
      return [op, ...c.args.map((a) => +(a / cap).toFixed(4))];
    });
    out.push({ x: +(x / cap).toFixed(4), cmds });
    x += run.positions[i].xAdvance + ls * cap;
  });
  const width = (x - ls * cap) / cap;
  return { width: +width.toFixed(4), glyphs: out };
}

// Vertical metrics of a role font in em: content area (what a browser text box measures) and cap height.
export function vmetrics(style, role) {
  const { family, weight } = roleFont(style, role);
  const f = fontFor(family, weight);
  const upm = f.unitsPerEm;
  return { ascent: f.ascent / upm, descent: Math.abs(f.descent) / upm, content: (f.ascent + Math.abs(f.descent)) / upm, cap: (f.capHeight || f.ascent * 0.7) / upm };
}
