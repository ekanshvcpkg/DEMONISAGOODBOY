// Shared stage + card chrome for the ui.* fake-UI recipes.
// A ui recipe = generic, plausible interface card floating on a dark stage with depth:
//   layered background (accent bloom, dot grid, vignette, blurred ghost planes) -> floor glow ->
//   push wrapper (slow push-in) -> perspective -> card (3D tilt entrance, slow turn while held, one sheen pass).
// AROLL_TOP_CARD: the same card, compact, in the top band (y 220-604), no background.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ICONS = join(HERE, "..", "..", "assets", "icons", "lucide");

// Minimum text sizes. FULL: primary content >= 40; small meta (timestamps, handles) >= 34.
export const MIN = { full: 40, meta: 34, top: 28 };

// Lucide icon inlined at build time (ISC). Returns an <svg> sized `px`, stroke = currentColor.
export function icon(name, px = 40, strokeW = 2, extra = "") {
  let svg;
  try {
    svg = readFileSync(join(ICONS, `${name}.svg`), "utf8");
  } catch {
    svg = readFileSync(join(ICONS, "circle.svg"), "utf8");
  }
  return svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s+class="[^"]*"/, "")
    .replace(/\swidth="24"/, ` width="${px}"`)
    .replace(/\sheight="24"/, ` height="${px}"`)
    .replace(/stroke-width="2"/, `stroke-width="${strokeW}"`)
    .replace(/<svg/, `<svg aria-hidden="true" ${extra}`)
    .replace(/\s*\n\s*/g, " ")
    .trim();
}

// Greedy word-wrap line estimate (chars per line from an average glyph width in em).
export function lines(text, widthPx, sizePx, cw = 0.54) {
  if (cw === "auto") cw = glyphW(text);
  const per = Math.max(4, Math.floor(widthPx / (sizePx * cw)));
  let n = 1;
  let cur = 0;
  for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
    const L = w.length;
    if (cur === 0) cur = Math.min(L, per);
    else if (cur + 1 + L <= per) cur += 1 + L;
    else {
      n++;
      cur = Math.min(L, per);
    }
    if (L > per) n += Math.floor((L - 1) / per);
  }
  return n;
}

// Average glyph width (em) for Inter-like UI text at weight 500-600: wider with caps/digits.
export function glyphW(text) {
  const t = String(text || "");
  if (!t.length) return 0.5;
  const wide = (t.match(/[A-Z0-9MWmw@#%&]/g) || []).length / t.length;
  return 0.48 + 0.2 * wide;
}

// Largest size in [min, max] (step 2) whose estimated wrap fits in maxLines.
export function fit(text, widthPx, maxLines, max, min, cw = 0.54) {
  for (let s = max; s > min; s -= 2) if (lines(text, widthPx, s, cw) <= maxLines) return s;
  return min;
}

// CSS line clamp (safety net under the estimate: long text never overflows its box).
export function clamp(n) {
  return `display:-webkit-box;-webkit-line-clamp:${n};-webkit-box-orient:vertical;overflow:hidden;`;
}

// Stage + card shell.
// opts: {cardW, topH (max top-card height), radius, tilt: [rxIn, ryIn, rxHold, ryHold, rxEnd, ryEnd], push, ghosts, align}
export function shell(ctx, kit, opts = {}) {
  const top = ctx.layout === "AROLL_TOP_CARD";
  const c = ctx.cid;
  const pal = ctx.style.palette;
  const A = (a) => kit.rgba(pal.accent, a);
  const I = (a) => kit.rgba(pal.ink, a);
  const W = top ? opts.topW || 960 : opts.cardW || 880;
  const R = top ? 28 : opts.radius || 40;
  const bgOn = !top && !ctx.loop;
  const css = `
#${c}-bg{position:absolute;inset:0;background:
  radial-gradient(62% 34% at 50% 46%, ${A(0.26)}, transparent 75%),
  radial-gradient(48% 26% at 82% 18%, ${A(0.16)}, transparent 72%),
  radial-gradient(80% 45% at 15% 6%, ${I(0.08)}, transparent 65%),
  radial-gradient(70% 40% at 10% 92%, ${A(0.1)}, transparent 70%),
  linear-gradient(180deg, ${kit.rgba(mix(pal.bg, pal.ink, 0.03), 1)} 0%, ${kit.rgba(pal.bg, 1)} 55%, #000 100%);}
#${c}-beam{position:absolute;left:50%;top:-200px;width:1400px;height:1500px;margin-left:-700px;opacity:.5;
  background:conic-gradient(from 180deg at 50% 0%, transparent 0deg, transparent 160deg, ${I(0.06)} 172deg, ${A(0.1)} 180deg, ${I(0.06)} 188deg, transparent 200deg, transparent 360deg);
  -webkit-mask-image:linear-gradient(180deg, #000 30%, transparent 95%);mask-image:linear-gradient(180deg, #000 30%, transparent 95%);}
#${c}-dots{position:absolute;inset:-60px;opacity:.9;
  background-image:radial-gradient(${I(0.11)} 1.6px, transparent 2px);background-size:46px 46px;
  -webkit-mask-image:radial-gradient(70% 50% at 50% 46%, #000 0%, rgba(0,0,0,.35) 55%, transparent 85%);
  mask-image:radial-gradient(70% 50% at 50% 46%, #000 0%, rgba(0,0,0,.35) 55%, transparent 85%);}
#${c}-vig{position:absolute;inset:0;background:radial-gradient(85% 65% at 50% 46%, transparent 45%, rgba(0,0,0,.72) 100%);}
#${c}-scrim{position:absolute;inset:0;background:radial-gradient(90% 70% at 50% 46%, rgba(0,0,0,.25), rgba(0,0,0,.6));}
.${c}-ghost{position:absolute;border-radius:40px;background:linear-gradient(160deg, ${I(0.09)}, ${I(0.02)} 60%);border:1.5px solid ${I(0.12)};
  box-shadow:0 40px 80px -20px rgba(0,0,0,.7);filter:blur(3px);}
.${c}-ghost::after{content:"";position:absolute;left:40px;right:40px;top:44px;height:22px;border-radius:11px;background:${I(0.08)};box-shadow:0 60px 0 ${I(0.06)}, 0 120px 0 ${I(0.05)};}
#${c}-floor{position:absolute;left:50%;top:${opts.floorY || 1390}px;width:980px;height:200px;margin-left:-490px;border-radius:50%;
  background:radial-gradient(50% 50% at 50% 50%, ${A(0.32)}, ${A(0.08)} 45%, transparent 72%);filter:blur(24px);}
#${c}-push{position:absolute;inset:0;transform-origin:50% ${top ? "412px" : "46%"};}
#${c}-persp{position:absolute;left:0;right:0;${top ? "top:236px;height:352px;align-items:flex-start;" : `top:${opts.areaTop || 250}px;bottom:${opts.areaBottom || 470}px;align-items:${opts.align || "center"};`}
  display:flex;justify-content:center;perspective:${top ? 2600 : 2200}px;}
#${c}-card{position:relative;width:${W}px;${top ? "max-height:352px;" : ""}border-radius:${R}px;overflow:hidden;color:var(--ink);
  background:linear-gradient(180deg, ${I(0.075)} 0%, ${I(0.025)} 38%, ${I(0.01)} 100%), ${kit.rgba(mix(pal.bg, pal.ink, 0.06), 0.97)};
  border:1.5px solid ${I(0.12)};
  box-shadow:inset 0 1.5px 0 ${I(0.14)}, 0 ${top ? 28 : 70}px ${top ? 60 : 130}px -${top ? 10 : 20}px rgba(0,0,0,.85),
    0 ${top ? 10 : 24}px ${top ? 24 : 50}px -10px rgba(0,0,0,.6), 0 0 ${top ? 60 : 140}px -20px ${A(top ? 0.22 : 0.3)};}
#${c}-sheen{position:absolute;top:-20%;bottom:-20%;left:0;width:38%;pointer-events:none;
  background:linear-gradient(100deg, transparent 0%, ${I(0.0)} 20%, ${I(0.075)} 50%, ${I(0)} 80%, transparent 100%);}
.${c}-bar{display:flex;align-items:center;gap:14px;height:${top ? 58 : 88}px;padding:0 ${top ? 26 : 36}px;border-bottom:1.5px solid ${I(0.08)};
  background:linear-gradient(180deg, ${I(0.05)}, ${I(0.0)});}
.${c}-dot{width:${top ? 13 : 18}px;height:${top ? 13 : 18}px;border-radius:50%;background:${I(0.16)};flex:none;}
.${c}-bartitle{flex:1;text-align:center;font-family:var(--font-label);font-weight:var(--w-label);font-size:${top ? 24 : MIN.meta}px;color:${I(0.5)};
  letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-right:${top ? 66 : 90}px;}
`;
  const ghosts = !top && opts.ghosts !== false
    ? `<div class="${c}-ghost" id="${c}-g1" style="left:-210px;top:300px;width:460px;height:560px;opacity:.7"></div>
<div class="${c}-ghost" id="${c}-g2" style="left:850px;top:180px;width:440px;height:500px;opacity:.55"></div>
<div class="${c}-ghost" id="${c}-g3" style="left:700px;top:1330px;width:520px;height:400px;opacity:.45"></div>`
    : "";
  const back = top ? "" : bgOn
    ? `<div id="${c}-bg"></div><div id="${c}-beam"></div><div id="${c}-dots"></div>${ghosts}<div id="${c}-vig"></div><div id="${c}-floor"></div>`
    : `<div id="${c}-scrim"></div><div id="${c}-floor"></div>`;
  const wrap = (inner, extraClass = "") =>
    `${back}
<div id="${c}-push"><div id="${c}-persp"><div id="${c}-card" class="${extraClass}">${inner}<div id="${c}-sheen"></div></div></div></div>`;
  const bar = (title = "", right = "") =>
    `<div class="${c}-bar"><span class="${c}-dot"></span><span class="${c}-dot"></span><span class="${c}-dot"></span><span class="${c}-bartitle">${kit.esc(title)}</span>${right}</div>`;

  // Motion: entrance <= 0.45 s, slow turn + push while held, one sheen pass, clean exit.
  const D = ctx.duration;
  const t = opts.tilt || (top ? [14, -6, 3, -2, 1, 2] : [30, -16, 9, -7, 3, 6]);
  const ein = 0.45;
  const hold = Math.max(0.3, D - ein - 0.2);
  const s = `#${c}`;
  const script = `
${bgOn ? `tl.fromTo("${s}-bg", {opacity:0, scale:1.08}, {opacity:1, scale:1, duration:0.4, ease:"power2.out"}, 0);
tl.fromTo("${s}-bg", {scale:1}, {scale:1.06, duration:${(D - 0.4).toFixed(3)}, ease:"none", immediateRender:false}, 0.4);
tl.fromTo("${s}-beam", {opacity:0, rotation:-4}, {opacity:0.5, rotation:4, duration:${D.toFixed(3)}, ease:"none"}, 0);
tl.fromTo("${s}-dots", {opacity:0, y:30}, {opacity:0.9, y:-40, duration:${D.toFixed(3)}, ease:"none"}, 0);
${opts.ghosts !== false ? `tl.fromTo("${s}-g1", {y:80, x:-20}, {y:-60, x:10, duration:${D.toFixed(3)}, ease:"none"}, 0);
tl.fromTo("${s}-g2", {y:-40, x:30}, {y:70, x:-10, duration:${D.toFixed(3)}, ease:"none"}, 0);
tl.fromTo("${s}-g3", {y:60}, {y:-50, duration:${D.toFixed(3)}, ease:"none"}, 0);` : ""}` : ""}
${top ? "" : `tl.fromTo("${s}-floor", {opacity:0, scaleX:0.6}, {opacity:1, scaleX:1, duration:0.6, ease:"power2.out"}, 0.05);`}
tl.fromTo("${s}-card", {opacity:0, y:${opts.enterY ?? (top ? -60 : 190)}, rotationX:${t[0]}, rotationY:${t[1]}, scale:${opts.enterScale ?? (top ? 0.96 : 0.9)}},
  {opacity:1, y:0, rotationX:${t[2]}, rotationY:${t[3]}, scale:1, duration:${ein}, ease:"power3.out"}, 0);
tl.fromTo("${s}-card", {rotationX:${t[2]}, rotationY:${t[3]}}, {rotationX:${t[4]}, rotationY:${t[5]}, duration:${hold.toFixed(3)}, ease:"sine.inOut", immediateRender:false}, ${ein});
tl.fromTo("${s}-push", {scale:1}, {scale:${opts.push || (top ? 1.025 : 1.06)}, duration:${D.toFixed(3)}, ease:"none"}, 0);
tl.fromTo("${s}-sheen", {xPercent:-120, opacity:1}, {xPercent:300, opacity:1, duration:${Math.min(1.1, D * 0.45).toFixed(3)}, ease:"power2.inOut"}, ${(ein - 0.05).toFixed(3)});
${kit.exitAll(`${s}-push`, ctx)}
${top ? "" : kit.exitAll(`${s}-floor`, ctx)}
`;
  return { top, c, s, W, css, wrap, bar, script, A, I, ein };
}

// Mix two hex colours (t = 0..1 toward b), returned as hex.
export function mix(a, b, t) {
  const h = (x) => {
    const s = x.replace("#", "");
    const n = parseInt(s.length === 3 ? s.split("").map((q) => q + q).join("") : s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const A = h(a);
  const B = h(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

// Deterministic initials from a name ("Maya Chen" -> "MC").
export function initials(name) {
  const p = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

// Text colour that reads on a solid accent fill (dark on bright accents like cyan, ink on red/blue).
export function onAccent(pal) {
  const s = pal.accent.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.33 ? pal.bg : "#FFFFFF";
}
