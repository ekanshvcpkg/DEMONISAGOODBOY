// VBase recipe kit: the shared, tested machinery every recipe's build.mjs uses.
// A recipe never invents layout machinery; it fills its template and picks moves from the motion kit.
//
// ctx (from the engine) = {
//   cid, props, duration, fps, width, height, layout, seed,
//   style: {palette, fonts, captions, motion, grade},   // style.json of the chosen look
//   key: {land_at: seconds|null, ...},                  // key moments synced to words (seconds, scene-local)
//   assets: "assets",                                   // asset prefix inside the HyperFrames project
//   loop: {src, ...} | null,                            // recoloured scene loop for the background, if any
//   recipe: <recipe.json>
// }
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const FONTS = JSON.parse(readFileSync(join(HERE, "..", "..", "assets", "fonts", "fonts.json"), "utf8")).families;

export const GSAP = '<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>';

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// {{name}} -> escaped value; {{{name}}} -> raw value. Unknown names throw (a typo never ships blank).
export function fill(tpl, vars) {
  return tpl
    .replace(/\{\{\{\s*([\w.]+)\s*\}\}\}/g, (_, k) => {
      if (!(k in vars)) throw new Error(`template var {{{${k}}}} missing`);
      return String(vars[k]);
    })
    .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => {
      if (!(k in vars)) throw new Error(`template var {{${k}}} missing`);
      return esc(vars[k]);
    });
}

export function familyOf(spec) {
  // "Inter Tight 800" -> {family: "Inter Tight", weight: 800}
  const m = String(spec || "Inter 700").match(/^(.*?)(?:\s+(\d{3}))?$/);
  return { family: m[1].trim(), weight: Number(m[2] || 400) };
}

export function fontFaces(families, assets = "assets") {
  const seen = new Set();
  let css = "";
  for (const fam of families) {
    if (!fam || seen.has(fam) || !FONTS[fam]) continue;
    seen.add(fam);
    const f = FONTS[fam];
    css += `@font-face{font-family:"${fam}";src:url("${assets}/fonts/${f.file}") format("truetype");font-weight:${f.weight};font-style:normal;font-display:block;}\n`;
  }
  return css;
}

// CSS custom properties from a look. Recipes style only through these.
export function tokens(style) {
  const p = style.palette || {};
  const f = style.fonts || {};
  const cap = familyOf(f.caption || "Inter Tight 800");
  const emp = familyOf(f.emphasis || "Anton");
  const lab = familyOf(f.label || "JetBrains Mono 500");
  const tit = familyOf(f.title || f.emphasis || "Anton");
  return [
    `--bg:${p.bg || "#0B0B0D"}`,
    `--ink:${p.ink || "#F4F1EC"}`,
    `--muted:${p.muted || "#8A8680"}`,
    `--accent:${p.accent || "#E0352B"}`,
    `--panel:${p.panel || "rgba(22,22,26,.86)"}`,
    `--font-caption:"${cap.family}",sans-serif`,
    `--w-caption:${cap.weight}`,
    `--font-emph:"${emp.family}",sans-serif`,
    `--w-emph:${emp.weight}`,
    `--font-label:"${lab.family}",monospace`,
    `--w-label:${lab.weight}`,
    `--font-title:"${tit.family}",sans-serif`,
    `--w-title:${tit.weight}`,
  ].join(";");
}

export function usedFamilies(style) {
  const f = style.fonts || {};
  return [f.caption, f.emphasis, f.label, f.title, "Inter", "Anton", "JetBrains Mono"].map((s) => familyOf(s).family);
}

// Seeded RNG (mulberry32). Recipes never call Math.random.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Safe zone (rules/safe_zones.json) in px for 1080x1920. Readable content stays inside.
export const SAFE = { top: 220, bottom: 1470, left: 35, right: 1045, railX: 980, railY: 1155 };

export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Key moment in scene seconds, clamped inside the scene so the entrance has room and the end state holds.
export function keyTime(ctx, name, fallbackFrac = 0.3) {
  const d = ctx.duration;
  const v = ctx.key && ctx.key[name] != null ? Number(ctx.key[name]) : d * fallbackFrac;
  return Math.min(Math.max(v, 0.15), Math.max(0.2, d - 0.35));
}

// The motion kit, inlined into every scene script (sub-compositions cannot share globals safely).
// One move per beat: the recipe picks moves by name; the look's vocabulary limits which ones are allowed.
export const MOTION = `
var VB = {
  blurPop: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {opacity:0, scale:o.from||1.22, filter:"blur(22px)"}, {opacity:1, scale:1, filter:"blur(0px)", duration:o.d||0.2, ease:"power3.out"}, t); },
  slam: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {opacity:0, scale:Math.min(o.from||1.35, 1.4)}, {opacity:1, scale:1, duration:o.d||0.16, ease:"power4.in"}, t); tl.fromTo(sel, {y:0}, {y:o.kick||6, duration:0.05, yoyo:true, repeat:1, ease:"none"}, t + (o.d||0.16)); },
  popIn: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:o.d||0.28, ease:"back.out(2.2)", stagger:o.stagger||0}, t); },
  riseIn: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {opacity:0, y:o.y||60}, {opacity:1, y:0, duration:o.d||0.42, ease:"power3.out", stagger:o.stagger||0}, t); },
  slideIn: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {opacity:0, x:o.x||-80}, {opacity:1, x:0, duration:o.d||0.4, ease:"power3.out", stagger:o.stagger||0}, t); },
  fadeIn: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {opacity:0}, {opacity:1, duration:o.d||0.3, ease:"power2.out", stagger:o.stagger||0}, t); },
  blurOut: function (tl, sel, t, o) { o = o || {}; tl.to(sel, {opacity:0, filter:"blur(14px)", duration:o.d||0.16, ease:"power2.in"}, t); },
  fadeOut: function (tl, sel, t, o) { o = o || {}; tl.to(sel, {opacity:0, duration:o.d||0.18, ease:"power2.in"}, t); },
  drawX: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {scaleX:0, transformOrigin:"left center"}, {scaleX:1, duration:o.d||0.5, ease:"power3.inOut"}, t); },
  drawPath: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {strokeDashoffset:o.len||1000}, {strokeDashoffset:0, duration:o.d||0.8, ease:"power2.inOut"}, t); },
  // Seek-safe driver: GSAP writes a property through a setter on every render, including seeks, so the DOM
  // always matches timeline time (onUpdate callbacks may be suppressed when the renderer seeks).
  driver: function (tl, t, d, ease, fn, from, to) { var o = {}; var v = (from == null ? 0 : from); Object.defineProperty(o, "v", {get: function(){ return v; }, set: function(x){ v = x; fn(x); }}); fn(v); tl.fromTo(o, {v: (from == null ? 0 : from)}, {v: (to == null ? 1 : to), duration: d, ease: ease || "none"}, t); return o; },
  countRoll: function (tl, el, t, o) { var dec = o.decimals||0; var fmt = function(v){ var s = Number(v).toFixed(dec); if (o.grouping) s = s.replace(/\\B(?=(\\d{3})+(?!\\d))/g, o.grouping); return (o.prefix||"") + s + (o.suffix||""); }; VB.driver(tl, t, o.d||0.9, "power2.out", function(v){ el.textContent = (o.final && v >= o.to) ? o.final : fmt(v); }, o.from||0, o.to); },
  typeOn: function (tl, el, t, o) { o = o || {}; var full = el.getAttribute("data-text") || ""; VB.driver(tl, t, o.d||Math.max(0.3, full.length*0.035), "none", function(v){ el.textContent = full.slice(0, Math.round(v * full.length)); }, 0, 1); },
  pushIn: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {scale:o.from||1}, {scale:o.to||1.08, duration:o.d||2, ease:"none"}, t); },
  drift: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {x:o.x0||0, y:o.y0||0}, {x:o.x1||0, y:o.y1||-30, duration:o.d||2, ease:"none"}, t); },
  pulse: function (tl, sel, t, o) { o = o || {}; tl.fromTo(sel, {scale:1}, {scale:o.to||1.06, duration:(o.d||0.5)/2, yoyo:true, repeat:1, ease:"sine.inOut"}, t); }
};
`;

// Common scene shell. body = markup inside #root; script = timeline code using `tl`, `VB`, `D`, `P` (props).
export function scene(ctx, { css = "", body = "", script = "", rootStyle = "", families = [] }) {
  const style = ctx.style || {};
  const fams = [...new Set([...usedFamilies(style), ...families])];
  const D = Number(ctx.duration).toFixed(3);
  const bgLoop = ctx.loop && ctx.loop.src
    ? `<video id="${ctx.cid}-loop" class="clip vb-loop" data-start="0" data-duration="${D}" src="${ctx.assets}/${ctx.loop.src}" muted playsinline></video>`
    : "";
  return `<template>
<style>
${fontFaces(fams, ctx.assets)}
#root{position:absolute;inset:0;overflow:hidden;${tokens(style)};${rootStyle}}
#root *{box-sizing:border-box;margin:0;padding:0;}
#root .vb-loop{position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:cover;}
${css}
</style>
<div id="root" data-composition-id="${ctx.cid}" data-width="${ctx.width}" data-height="${ctx.height}" data-duration="${D}">
${bgLoop}
<div id="${ctx.cid}-drift" style="position:absolute;inset:0">
${body}
</div>
</div>
${GSAP}
<script>
(function(){
${MOTION}
var D = ${D};
var P = ${JSON.stringify(ctx.props || {})};
var tl = gsap.timeline({ paused: true });
${script}
// camera drift over the whole scene: a hold is never a frozen frame (human editors keep the shot alive)
tl.fromTo("#${ctx.cid}-drift", {scale:1, transformOrigin:"50% 45%"}, {scale:1.035, duration:D, ease:"none"}, 0);
window.__timelines["${ctx.cid}"] = tl;
})();
</script>
</template>
`;
}

// Standard exit: everything in the scene fades/blurs out over the last 0.18 s (clean in and out).
export function exitAll(sel, ctx) {
  return `VB.fadeOut(tl, "${sel}", ${Math.max(0, ctx.duration - 0.2).toFixed(3)}, {d:0.18});`;
}

export function cssNum(n) {
  return Number(n).toFixed(2);
}
