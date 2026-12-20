// Shared bits for the 3d.* recipes: the FULL_GRAPHIC stage (layered radial light, perspective floor grid,
// seeded dust, vignette) and the three.js runtime wiring used by the live WebGL versions.

// Stage backdrop. Transparent-ish (scrim only) when a scene loop is set.
export function stage(ctx, kit, { horizon = 1180 } = {}) {
  const c = ctx.cid;
  const pal = ctx.style.palette;
  const r = kit.rng(ctx.seed || 1);
  let dust = "";
  for (let i = 0; i < 26; i++) {
    const x = Math.round(r() * 1080), y = Math.round(200 + r() * 1300), s = (1 + r() * 2.6).toFixed(1), a = (0.12 + r() * 0.35).toFixed(2);
    dust += `<i style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;opacity:${a}"></i>`;
  }
  const css = ctx.loop
    ? `#${c}-stage{position:absolute;inset:0;background:radial-gradient(90% 60% at 50% 48%, transparent, rgba(0,0,0,.55));}`
    : `
#${c}-stage{position:absolute;inset:0;overflow:hidden;background:
  radial-gradient(70% 38% at 50% ${Math.round((horizon - 330) / 19.2)}%, ${kit.rgba(pal.accent, 0.22)}, transparent 70%),
  radial-gradient(120% 70% at 50% 0%, ${kit.rgba(pal.ink, 0.06)}, transparent 60%),
  linear-gradient(180deg, ${pal.bg}, ${kit.rgba(pal.bg, 1)} 55%, #000 100%);}
#${c}-floor{position:absolute;left:-1200px;top:${horizon}px;width:3480px;height:1400px;transform-origin:50% 0%;transform:perspective(900px) rotateX(74deg);
  background-image:linear-gradient(${kit.rgba(pal.ink, 0.10)} 2px, transparent 2px), linear-gradient(90deg, ${kit.rgba(pal.ink, 0.10)} 2px, transparent 2px);
  background-size:120px 120px;-webkit-mask-image:linear-gradient(180deg, #000, transparent 70%);mask-image:linear-gradient(180deg, #000, transparent 70%);}
#${c}-horizon{position:absolute;left:0;right:0;top:${horizon - 160}px;height:320px;background:radial-gradient(50% 50% at 50% 50%, ${kit.rgba(pal.accent, 0.16)}, transparent 70%);}
#${c}-dust i{position:absolute;border-radius:50%;background:${pal.ink};}
#${c}-vig{position:absolute;inset:0;background:radial-gradient(85% 60% at 50% 48%, transparent 55%, rgba(0,0,0,.7));}`;
  const html = ctx.loop
    ? `<div id="${c}-stage"></div>`
    : `<div id="${c}-stage"><div id="${c}-horizon"></div><div id="${c}-floor"></div><div id="${c}-dust">${dust}</div><div id="${c}-vig"></div></div>`;
  const script = ctx.loop ? "" : `tl.fromTo("#${c}-dust", {y:0}, {y:-60, duration:D, ease:"none"}, 0); VB.fadeIn(tl, "#${c}-stage", 0, {d:0.25});`;
  return { css, html, script };
}

// Live three.js wiring. The classic kit script registers the GSAP timeline (one linear clock tween that calls
// host.render(t)); the module script imports three from assets/vendor (recipe.json runtime_files), builds the
// scene, sets host.render and resolves window.__hf.buildReady[cid].
export function threeHost(ctx) {
  const c = ctx.cid;
  return {
    pre: `
var host = window["__vb3d_${c}"] = window["__vb3d_${c}"] || {render:null, t:0};
window.__hf = window.__hf || {}; window.__hf.buildReady = window.__hf.buildReady || {};
if (!host.ready) window.__hf.buildReady["${c}"] = new Promise(function(res){ host.ready = res; });
var clock = {t:0};
tl.to(clock, {t:D, duration:D, ease:"none", onUpdate:function(){ host.t = clock.t; if (host.render) host.render(clock.t); }}, 0);
`,
    moduleOpen: `<script type="module">
import * as THREE from "./assets/vendor/three.module.js";
const host = window["__vb3d_${c}"] = window["__vb3d_${c}"] || {render:null, t:0};
if (!host.ready) { window.__hf = window.__hf || {}; window.__hf.buildReady = window.__hf.buildReady || {}; window.__hf.buildReady["${c}"] = new Promise((res) => { host.ready = res; }); }
try {
`,
    moduleClose: `
} catch (err) { console.error("vb3d ${c}", err); }
if (host.ready) host.ready();
</script>`,
  };
}

export const THREE_RUNTIME = ["node_modules/three/build/three.module.js", "node_modules/three/build/three.core.js"];

// Card content laid out at build time (shared by the CSS and WebGL carousels / orbits).
// Returns [{num, title, tpx, lines, bpx, iconName}] for a card of inner width innerW.
import { fit as _fit, wrapFit as _wrapFit } from "../ovl/_shared.mjs";
export function cardContent(style, cards, innerW, { titleMax = 76, titleMin = 44, bodyMax = 42, bodyMin = 40, bodyLines = 3 } = {}) {
  return cards.map((cd, i) => {
    const title = String(cd.title || "");
    const tpx = _fit(style, "emphasis", title.toUpperCase(), innerW, cd.text ? titleMax : Math.round(titleMax * 1.5), titleMin, { ls: 0.01 });
    const body = cd.text ? _wrapFit(style, "caption", cd.text, innerW, bodyLines, bodyMax, bodyMin) : { px: 0, lines: [] };
    return { num: String(i + 1).padStart(2, "0"), title, tpx, lines: body.lines, bpx: body.px, iconName: cd.icon || "" };
  });
}

// Build-time projection for a CSS rotateY ring: returns fade tweens so a card is only visible while its whole
// projected width sits inside [lo, hi] (safe zone) and it faces the camera. ringAt(t) -> {rot, z} (deg, px).
export function ringVisibility({ n, step, R, W, persp, D, ringAt, lo = 40, hi = 1040, sel, fade = 0.1 }) {
  const ok = (i, t) => {
    const { rot, z } = ringAt(t);
    const th = ((rot + i * step) * Math.PI) / 180;
    if (Math.cos(th) < 0.2) return false;
    const X = R * Math.sin(th), Z = R * Math.cos(th) - R + z + R; // ring centre at z (already includes -R)
    let mn = 1e9, mx = -1e9;
    for (const sgn of [-1, 1]) {
      const cx = X + sgn * (W / 2) * Math.cos(th), cz = Z - sgn * (W / 2) * Math.sin(th);
      const px = 540 + (cx * persp) / (persp - cz);
      mn = Math.min(mn, px); mx = Math.max(mx, px);
    }
    return mn >= lo && mx <= hi;
  };
  const out = [];
  const dt = 1 / 60;
  for (let i = 0; i < n; i++) {
    let prev = ok(i, 0);
    out.push(`tl.fromTo("${sel(i)}", {opacity:${prev ? 1 : 0}}, {opacity:${prev ? 1 : 0}, duration:0.01}, 0);`);
    for (let t = dt; t < D; t += dt) {
      const cur = ok(i, t);
      if (cur !== prev) {
        // fade out completes before the card crosses; fade in starts once it is inside
        const at = cur ? t : Math.max(0, t - fade - dt);
        out.push(`tl.fromTo("${sel(i)}", {opacity:${cur ? 0 : 1}}, {opacity:${cur ? 1 : 0}, duration:${fade}, ease:"none", immediateRender:false}, ${at.toFixed(3)});`);
        prev = cur;
      }
    }
  }
  return out.join("\n");
}

// In-browser card painter for the WebGL versions (Canvas 2D -> CanvasTexture). Mirrors the CSS card design.
// Returns JS source defining: async paintCard(item, {W, H, PAD, active, scale}) -> HTMLCanvasElement.
import { roleFont as _roleFont, icon as _icon } from "../ovl/_shared.mjs";
export function cardPainterJS(style, items, { iconColor, accent, ink, muted, bg }) {
  const emph = _roleFont(style, "emphasis"), cap = _roleFont(style, "caption"), lab = _roleFont(style, "label");
  const icons = {};
  for (const it of items) {
    if (!it.iconName) continue;
    for (const [k, col] of [["n", iconColor], ["a", accent]]) {
      icons[it.iconName + "|" + k] = _icon(it.iconName, { size: 100, stroke: 1.9 }).replace(/currentColor/g, col);
    }
  }
  return `
const FONTS = ${JSON.stringify({ emph, cap, lab })};
const ICONS = ${JSON.stringify(icons)};
const PAL = ${JSON.stringify({ accent, ink, muted, bg })};
async function loadFonts() {
  await Promise.all([
    document.fonts.load(FONTS.emph.weight + ' 80px "' + FONTS.emph.family + '"'),
    document.fonts.load('600 40px "' + FONTS.cap.family + '"'),
    document.fonts.load(FONTS.lab.weight + ' 40px "' + FONTS.lab.family + '"'),
  ]).catch(() => {});
}
const hexA = (h, a) => { const n = parseInt(h.slice(1, 7), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
async function svgImg(svg) { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); try { await im.decode(); } catch (e) {} return im; }
async function paintCard(it, o) {
  const k = o.scale || 2, W = o.W, H = o.H, PAD = o.PAD;
  const cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'); g.scale(k, k);
  // body
  const bgG = g.createLinearGradient(0, 0, W * 0.6, H);
  bgG.addColorStop(0, '#2a2a30'); bgG.addColorStop(0.5, PAL.bg); bgG.addColorStop(1, PAL.bg);
  g.fillStyle = PAL.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = bgG; g.globalAlpha = 0.9; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  if (o.active) { const rg = g.createRadialGradient(W * 0.5, H * 0.15, 10, W * 0.5, H * 0.15, W * 0.9); rg.addColorStop(0, hexA(PAL.accent, 0.28)); rg.addColorStop(1, hexA(PAL.accent, 0)); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
  g.strokeStyle = hexA(PAL.ink, 0.16); g.lineWidth = 2; rr(g, 1, 1, W - 2, H - 2, 34); g.stroke();
  // watermark number
  g.font = FONTS.emph.weight + ' 270px "' + FONTS.emph.family + '"'; g.textAlign = 'right'; g.textBaseline = 'top';
  g.lineWidth = 2; g.strokeStyle = hexA(PAL.ink, 0.09); g.strokeText(it.num, W - PAD + 10, H * 0.16);
  // number
  g.textAlign = 'left'; g.font = FONTS.lab.weight + ' 40px "' + FONTS.lab.family + '"'; g.fillStyle = PAL.muted; g.fillText(it.num, PAD, PAD - 2);
  // icon tile
  if (it.iconName) {
    const tx = W - PAD - 92, ty = PAD;
    rr(g, tx, ty, 92, 92, 26); g.fillStyle = o.active ? hexA(PAL.accent, 0.14) : hexA(PAL.ink, 0.1); g.fill();
    g.strokeStyle = o.active ? hexA(PAL.accent, 0.5) : hexA(PAL.ink, 0.16); g.lineWidth = 1.5; g.stroke();
    const im = await svgImg(ICONS[it.iconName + '|' + (o.active ? 'a' : 'n')] || '');
    if (im.naturalWidth) g.drawImage(im, tx + 21, ty + 21, 50, 50);
  }
  // bottom block (title, lines, rule), bottom-aligned
  const lh = it.bpx * 1.2, blockH = it.tpx + (it.lines.length ? 16 + it.lines.length * lh : 0) + 24;
  let y = H - PAD - blockH;
  g.textBaseline = 'top'; g.fillStyle = PAL.ink;
  g.font = FONTS.emph.weight + ' ' + it.tpx + 'px "' + FONTS.emph.family + '"';
  g.fillText(it.title.toUpperCase(), PAD, y); y += it.tpx + 16;
  g.font = '600 ' + it.bpx + 'px "' + FONTS.cap.family + '"'; g.fillStyle = hexA(PAL.ink, 0.72);
  for (const l of it.lines) { g.fillText(l, PAD, y); y += lh; }
  g.fillStyle = o.active ? PAL.accent : hexA(PAL.ink, 0.25); rr(g, PAD, H - PAD - 4, 90, 4, 2); g.fill();
  return cv;
}
function edgeCanvas(W, H, k) {
  const cv = document.createElement('canvas'); cv.width = (W + 80) * k; cv.height = (H + 80) * k;
  const g = cv.getContext('2d'); g.scale(k, k);
  g.shadowColor = PAL.accent; g.shadowBlur = 30; g.strokeStyle = PAL.accent; g.lineWidth = 4;
  rr(g, 40, 40, W, H, 34); g.stroke(); g.shadowBlur = 12; g.stroke();
  return cv;
}
`;
}
