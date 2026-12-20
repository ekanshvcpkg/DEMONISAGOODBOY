// ovl.side_callout: compact glass card bottom-left (bottom edge y 1462) + an accent pointer that draws from the card
// to an anchor beside the speaker; the anchor dot lands and pulses on the key word. Transparent root.
import { icon, wrapFit, fit } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const land = kit.keyTime(ctx, "land_at", 0.35);
  const L = 56, W = 620, PAD = 30, TILE = 84, GAP = 24, BOTTOM = 1462;
  const textW = W - PAD * 2 - TILE - GAP;
  const titlePx = fit(S, "caption", P.title, textW, 46, 32);
  const body = P.text ? wrapFit(S, "caption", P.text, textW, 3, 34, 28) : { px: 0, lines: [] };
  const H = Math.round(Math.max(TILE + PAD * 2, PAD * 2 + titlePx * 1.12 + (body.lines.length ? 10 + body.lines.length * body.px * 1.28 : 0)));
  const TOP = BOTTOM - H;

  // Pointer geometry (frame coords). "up": elbow from the card's top edge to the shoulder area beside the face band;
  // "right": from the card's right edge out to the hand area. Anchors stay left of x 900 (right rail clear).
  let path = "", ax = 0, ay = 0, len = 0;
  if (P.point === "up") {
    const sx = L + W - 120, sy = TOP;
    const ex = sx, ey = TOP - 70;
    ax = Math.min(860, sx + 150); ay = Math.max(1000, ey - 120);
    path = `M${sx} ${sy} L${ex} ${ey} L${ax} ${ay}`;
    len = 70 + Math.hypot(ax - ex, ay - ey);
  } else if (P.point === "right") {
    const sx = L + W, sy = TOP + Math.min(60, H / 2);
    const ex = sx + 70, ey = sy;
    ax = Math.min(880, ex + 110); ay = sy - 110;
    path = `M${sx} ${sy} L${ex} ${ey} L${ax} ${ay}`;
    len = 70 + Math.hypot(ax - ex, ay - ey);
  }
  len = Math.ceil(len) + 4;

  const css = `
#${c}-scrim{position:absolute;left:-160px;top:${TOP - 200}px;width:1100px;height:${H + 420}px;
  background:radial-gradient(55% 50% at 30% 60%, rgba(0,0,0,.42), transparent 75%);}
#${c}-svg{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;}
#${c}-card{position:absolute;left:${L}px;top:${TOP}px;width:${W}px;height:${H}px;border-radius:28px;overflow:hidden;
  background:linear-gradient(160deg, ${kit.rgba(pal.ink, 0.11)}, ${kit.rgba(pal.ink, 0.03)} 55%), var(--panel);
  border:1px solid ${kit.rgba(pal.ink, 0.14)};
  box-shadow:0 30px 70px rgba(0,0,0,.55), inset 0 1px 0 ${kit.rgba(pal.ink, 0.16)};
  -webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);}
#${c}-in{position:absolute;inset:0;display:flex;align-items:${body.lines.length > 1 ? "flex-start" : "center"};gap:${GAP}px;padding:${PAD}px;}
#${c}-tile{flex:0 0 ${TILE}px;height:${TILE}px;border-radius:22px;display:flex;align-items:center;justify-content:center;color:var(--ink);
  background:linear-gradient(160deg, ${kit.rgba(pal.ink, 0.16)}, ${kit.rgba(pal.ink, 0.05)});border:1px solid ${kit.rgba(pal.ink, 0.16)};}
#${c}-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center;${body.lines.length > 1 ? "" : "height:100%;"}}
#${c}-title{font-family:var(--font-caption);font-weight:800;font-size:${titlePx}px;line-height:1.12;color:var(--ink);white-space:nowrap;letter-spacing:-.01em;}
#${c}-body{margin-top:10px;font-family:var(--font-caption);font-weight:500;font-size:${body.px}px;line-height:1.28;color:${kit.rgba(pal.ink, 0.74)};}
#${c}-body span{display:block;white-space:nowrap;}
#${c}-dot{position:absolute;left:${ax - 13}px;top:${ay - 13}px;width:26px;height:26px;border-radius:50%;background:var(--accent);
  box-shadow:0 0 0 6px ${kit.rgba(pal.accent, 0.25)}, 0 0 30px ${kit.rgba(pal.accent, 0.9)};}
#${c}-ring{opacity:0;position:absolute;left:${ax - 13}px;top:${ay - 13}px;width:26px;height:26px;border-radius:50%;border:3px solid var(--accent);}
`;
  const html = `
<div id="${c}-scrim"></div>
${path ? `<svg id="${c}-svg" viewBox="0 0 1080 1920"><path id="${c}-ptr" d="${path}" fill="none" stroke="${pal.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${len}" stroke-dashoffset="${len}" style="filter:drop-shadow(0 0 8px ${kit.rgba(pal.accent, 0.7)})"/></svg>
<div id="${c}-ring"></div><div id="${c}-dot"></div>` : ""}
<div id="${c}-card">
  <div id="${c}-in">
    <div id="${c}-tile">${icon(P.icon, { size: 46, stroke: 1.9, fallback: "info" })}</div>
    <div id="${c}-txt">
      <div id="${c}-title">${kit.esc(P.title)}</div>
      ${body.lines.length ? `<div id="${c}-body">${body.lines.map((l) => `<span>${kit.esc(l)}</span>`).join("")}</div>` : ""}
    </div>
  </div>
</div>`;
  const s = `#${c}`;
  const D = ctx.duration;
  const tPtr = Math.max(0.35, land - 0.4);
  const tDot = tPtr + 0.4;
  const pulses = Math.max(1, Math.min(3, Math.floor((D - tDot - 0.3) / 0.9)));
  const script = `
VB.fadeIn(tl, "${s}-scrim", 0, {d:0.3});
tl.fromTo("${s}-card", {opacity:0, x:-50, scale:0.94, filter:"blur(10px)"}, {opacity:1, x:0, scale:1, filter:"blur(0px)", duration:0.42, ease:"power3.out"}, 0);
tl.fromTo("${s}-tile", {opacity:0, scale:0.4}, {opacity:1, scale:1, duration:0.36, ease:"back.out(2.4)"}, 0.12);
VB.riseIn(tl, "${s}-title", 0.16, {y:20, d:0.34});
${body.lines.length ? `VB.riseIn(tl, "${s}-body span", 0.24, {y:14, d:0.32, stagger:0.05});` : ""}
${path ? `
tl.fromTo("${s}-ptr", {strokeDashoffset:${len}}, {strokeDashoffset:0, duration:0.4, ease:"power2.inOut"}, ${tPtr.toFixed(3)});
tl.fromTo("${s}-dot", {opacity:0, scale:0}, {opacity:1, scale:1, duration:0.3, ease:"back.out(3)"}, ${tDot.toFixed(3)});
for (var i = 0; i < ${pulses}; i++) tl.fromTo("${s}-ring", {opacity:0.9, scale:1}, {opacity:0, scale:3.2, duration:0.85, ease:"power2.out", immediateRender:false}, ${tDot.toFixed(3)} + i * 0.9);
` : ""}
tl.fromTo("${s}-in", {y:0}, {y:-6, duration:${Math.max(0.3, D - 0.6).toFixed(3)}, ease:"sine.inOut"}, 0.45);
${kit.exitAll(`${s}-card, ${s}-scrim${path ? `, ${s}-svg, ${s}-dot, ${s}-ring` : ""}`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
