// ui.newspaper_clip: a torn newspaper clipping (generic masthead, headline, date, column text, halftone photo)
// drops onto the stage with a slight rotation, settles with a soft shadow, then one headline phrase gets a
// hand-drawn accent underline on land_at. Torn edges + paper fibre are generated at build time (seeded).
import { shell, fit, lines, clamp, mix } from "../_shared.mjs";

function torn(rng, n, amp) {
  // polygon (percent coords) with jagged top + bottom edges, slightly uneven sides
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([(i / n) * 100, rng() * amp + (i % 2 ? amp * 0.4 : 0)]);
  const right = [[100 - rng() * 0.6, 30], [100 - rng() * 0.6, 70]];
  const bot = [];
  for (let i = n; i >= 0; i--) bot.push([(i / n) * 100, 100 - rng() * amp - (i % 2 ? 0 : amp * 0.4)]);
  const left = [[rng() * 0.6, 70], [rng() * 0.6, 30]];
  return [...pts, ...right, ...bot, ...left].map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",");
}

// Halftone "photo" of a city skyline at dusk: dot radius = darkness of a procedural image (seeded).
function halftone(rng) {
  const cols = 26, rows = 30, step = 10;
  const bld = [];
  let x = 0;
  while (x < cols) {
    const w = 2 + Math.floor(rng() * 4);
    bld.push({ x0: x, x1: x + w, h: 0.25 + rng() * 0.55, win: rng() > 0.4 });
    x += w;
  }
  const dark = (cx, cy) => {
    const v = cy / rows; // 0 top .. 1 bottom
    let d = 0.06 + 0.2 * v; // sky gradient
    const sun = Math.hypot(cx - cols * 0.68, cy - rows * 0.36) / (cols * 0.22);
    if (sun < 1) d *= sun * 0.6;
    for (const b of bld) {
      if (cx >= b.x0 && cx < b.x1 && v > 1 - b.h) {
        d = 0.5 + 0.2 * v;
        
      }
    }
    if (v > 0.92) d = 0.75;
    return Math.max(0, Math.min(1, d));
  };
  let c = "";
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const r = Math.sqrt(dark(i + 0.5, j + 0.5)) * step * 0.56;
      if (r > 0.6) c += `<circle cx="${i * step + step / 2 + (j % 2 ? step / 2 : 0)}" cy="${j * step + step / 2}" r="${r.toFixed(2)}"/>`;
    }
  return `<svg viewBox="0 0 ${cols * step} ${rows * step}" preserveAspectRatio="xMidYMid slice"><g fill="#221e18">${c}</g></svg>`;
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const top = ctx.layout === "AROLL_TOP_CARD";
  const ui = shell(ctx, kit, {
    cardW: 860,
    tilt: top ? [10, -4, 2, -2, 1, 2] : [-18, 10, 8, -5, 4, 5],
    enterY: top ? -60 : -220,
    enterScale: top ? 0.96 : 1.18,
  });
  const { c, s, A } = ui;
  const pal = ctx.style.palette;
  const rng = kit.rng((ctx.seed || 1) * 7 + 3);
  const paper = mix(pal.ink, "#bdb6a8", 0.5);
  const paperDark = mix(paper, "#000000", 0.16);
  const inkC = "#17140f";
  const W = top ? 960 : 860;
  const pad = top ? 30 : 50;
  const tw = W - 2 * pad;
  const head = String(P.headline || "");
  const hlFs = top ? (lines(head, tw, 56, 0.45) <= 2 ? 56 : 44) : fit(head, tw, 3, 124, 60, 0.45);
  const body = String(P.body || "");
  const photo = !top && body.length > 0;
  const bodyW = photo ? Math.round(tw * 0.58) : tw;
  const bodyFs = 40;

  // headline words; highlight phrase gets per-word underline svgs
  const words = head.split(/\s+/).filter(Boolean);
  const hw = String(P.highlight || "").trim().split(/\s+/).filter(Boolean);
  const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}%$€£₹]/gu, "");
  let hs = -1;
  if (hw.length) {
    for (let i = 0; i + hw.length <= words.length; i++) if (hw.every((w, j) => norm(words[i + j]) === norm(w))) { hs = i; break; }
  }
  const underline = (k) => {
    const r = kit.rng(k * 13 + 5);
    return `<span class="${c}-ul" style="top:${(14 + r() * 6).toFixed(0)}%;bottom:${(4 + r() * 6).toFixed(0)}%;right:${k < hs + hw.length - 1 ? "-.3em" : "-.08em"}"></span>`;
  };
  const headHtml = words
    .map((w, i) => (hs >= 0 && i >= hs && i < hs + hw.length ? `<span class="${c}-hw">${underline(i)}<span class="${c}-ht">${kit.esc(w)}</span></span>` : kit.esc(w)))
    .join(" ");

  const css = `
${ui.css}
#${c}-card{background:none !important;border:0 !important;box-shadow:none !important;overflow:visible !important;
  filter:drop-shadow(0 ${top ? 16 : 40}px ${top ? 22 : 46}px rgba(0,0,0,.7)) drop-shadow(0 4px 6px rgba(0,0,0,.5));}
#${c}-sheen{display:none;}
#${c}-drop{position:relative;}
#${c}-paper{position:relative;overflow:hidden;color:${inkC};padding:${top ? "22px 30px 24px" : "56px 50px 62px"};
  clip-path:polygon(${torn(rng, top ? 46 : 38, top ? 2.2 : 1.6)});
  background:radial-gradient(120% 90% at 40% 30%, ${paper} 0%, ${paper} 55%, ${paperDark} 100%);}
#${c}-fibre{position:absolute;inset:0;opacity:.32;mix-blend-mode:multiply;pointer-events:none;}
#${c}-fold{position:absolute;left:0;right:0;top:${top ? 52 : 46}%;height:2px;background:linear-gradient(90deg, rgba(0,0,0,.0), rgba(0,0,0,.12), rgba(0,0,0,.03));box-shadow:0 1px 0 rgba(255,255,255,.25);}
#${c}-mast{text-align:center;font-family:"DM Serif Display",serif;font-size:${top ? 34 : fit(P.masthead, tw, 1, 76, 46, 0.6)}px;line-height:1;letter-spacing:.01em;white-space:nowrap;overflow:hidden;}
.${c}-rule2{height:${top ? 5 : 7}px;border-top:${top ? 2 : 3}px solid ${inkC};border-bottom:1px solid ${inkC};margin:${top ? "8px 0 6px" : "16px 0 10px"};}
#${c}-info{display:flex;justify-content:space-between;gap:20px;font-family:var(--font-caption);font-weight:700;font-size:${top ? 22 : 34}px;letter-spacing:.07em;text-transform:uppercase;color:#3a352c;white-space:nowrap;overflow:hidden;}
#${c}-info span:first-child{overflow:hidden;text-overflow:ellipsis;}
.${c}-rule1{height:0;border-top:1.5px solid ${inkC};margin:${top ? "6px 0 12px" : "10px 0 26px"};}
#${c}-hl{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${hlFs}px;line-height:1.02;text-transform:uppercase;letter-spacing:.005em;${clamp(top ? 2 : 3)}padding:0 .1em;margin:0 -.1em;}
.${c}-hw{position:relative;}
.${c}-ul{position:absolute;left:-.08em;right:-.08em;border-radius:.12em .3em .16em .28em;background:${A(0.78)};mix-blend-mode:multiply;}
.${c}-ht{position:relative;}
#${c}-deck{margin-top:${top ? 8 : 22}px;font-family:"DM Serif Display",serif;font-size:${top ? 26 : 44}px;line-height:1.15;color:#2b271f;${clamp(2)}}
#${c}-cols{display:flex;gap:${pad - 14}px;margin-top:${top ? 10 : 28}px;padding-top:${top ? 8 : 22}px;border-top:1px solid rgba(0,0,0,.35);}
#${c}-body{width:${bodyW}px;flex:none;font-family:"DM Serif Display",serif;font-size:${bodyFs}px;line-height:1.22;color:#2a261f;text-align:left;${clamp(7)}}
#${c}-body::first-letter{font-size:${Math.round(bodyFs * 2.35)}px;float:left;line-height:.82;margin:6px 10px 0 0;font-family:var(--font-emph);}
#${c}-photo{flex:1;align-self:flex-start;position:relative;border:1px solid rgba(0,0,0,.25);background:${mix(paper, "#000000", 0.05)};}
#${c}-photo svg{display:block;width:100%;height:auto;}
`;
  const fibre = `<svg id="${c}-fibre" width="100%" height="100%"><filter id="${c}-nf"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${(ctx.seed || 1) % 97}"/><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.27  0 0 0 0 0.22  0 0 0 0.9 0"/></filter><rect width="100%" height="100%" filter="url(#${c}-nf)"/></svg>`;
  const inner = `<div id="${c}-drop"><div id="${c}-paper">${fibre}<div id="${c}-fold"></div>
  <div id="${c}-mast">${kit.esc(P.masthead || "The Daily Ledger")}</div>
  <div class="${c}-rule2"></div>
  <div id="${c}-info"><span>${kit.esc(P.date || "")}</span><span>${top ? "" : kit.esc(P.section || "")}</span></div>
  <div class="${c}-rule1"></div>
  <div id="${c}-hl">${headHtml}</div>
  ${P.deck && !top ? `<div id="${c}-deck">${kit.esc(P.deck)}</div>` : ""}
  ${body && !top ? `<div id="${c}-cols"><div id="${c}-body">${kit.esc(body)}</div>${photo ? `<div id="${c}-photo">${halftone(kit.rng((ctx.seed || 1) * 31 + 11))}</div>` : ""}</div>` : ""}
</div></div>`;

  // ---- timeline ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const land = kit.keyTime(ctx, "land_at", 0.4);
  const rot = top ? -1.2 : -2.6 + (rng() - 0.5) * 1.2;
  let js = ui.script;
  js += `tl.fromTo("${s}-drop", {rotation:${top ? -4 : -11}}, {rotation:${rot.toFixed(2)}, duration:0.5, ease:"back.out(1.4)"}, 0);\n`;
  js += `tl.fromTo("${s}-drop", {rotation:${rot.toFixed(2)}}, {rotation:${(rot + (top ? 0.4 : 0.9)).toFixed(2)}, duration:${f(Math.max(0.3, D - 0.7))}, ease:"sine.inOut", immediateRender:false}, 0.5);\n`;
  if (hs >= 0) {
    const tm = Math.max(0.5, Math.min(land, D - 0.75));
    js += `tl.fromTo("${s}-paper .${c}-ul", {scaleX:0, transformOrigin:"0% 50%"}, {scaleX:1, duration:${f(Math.min(0.24, 0.5 / hw.length))}, ease:"power1.inOut", stagger:${f(Math.min(0.2, 0.5 / hw.length))}}, ${f(tm)});\n`;
  }
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js, families: ["DM Serif Display"] });
}
