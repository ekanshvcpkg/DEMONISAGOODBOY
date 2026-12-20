// ovl.top_panel_card: a glass card in the top band (y 236..<=600). Icon tile pops, kicker/title/line stagger up,
// the accent edge draws on the key word, a light sheen sweeps the glass while it holds. Transparent root.
import { icon, wrapFit, fit } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const land = kit.keyTime(ctx, "land_at", 0.3);
  const hasIcon = !!P.icon;
  const CARD_L = 48, CARD_W = 984, PAD = 40, TILE = 132, GAP = 34;
  const textW = CARD_W - PAD * 2 - (hasIcon ? TILE + GAP : 0) - 8;

  // Type sizes from real font metrics.
  const solo = !P.line && !P.kicker;
  let title = wrapFit(S, "emphasis", P.title, textW, 2, solo ? 128 : 92, 50, { upper: true, ls: 0.01 });
  let line = P.line ? wrapFit(S, "caption", P.line, textW, 2, 38, 30) : { px: 0, lines: [] };
  const kickPx = 28;
  const kick = P.kicker ? fit(S, "label", P.kicker.toUpperCase(), textW, kickPx, 28, { ls: 0.14 }) : 0;
  const hOf = () => PAD * 2 + (kick ? kickPx * 1.2 + 14 : 0) + title.lines.length * title.px * 1.0 + (line.lines.length ? 14 + line.lines.length * line.px * 1.22 : 0);
  // Card height must stay <= 364 px (top band rule: <= 384 incl. shadow breathing room).
  while (hOf() > 364 && title.px > 50) title = wrapFit(S, "emphasis", P.title, textW, 2, title.px - 4, 50, { upper: true, ls: 0.01 });
  while (hOf() > 364 && line.px > 30) line = wrapFit(S, "caption", P.line, textW, 2, line.px - 2, 30);
  const H = Math.max(hasIcon ? TILE + PAD * 2 : 0, Math.round(hOf()));
  const TOP = 236;

  const css = `
#${c}-card{position:absolute;left:${CARD_L}px;top:${TOP}px;width:${CARD_W}px;height:${H}px;border-radius:32px;overflow:hidden;
  background:linear-gradient(180deg, ${kit.rgba(pal.ink, 0.10)}, ${kit.rgba(pal.ink, 0.03)} 60%), var(--panel);
  border:1px solid ${kit.rgba(pal.ink, 0.14)};
  box-shadow:0 34px 90px rgba(0,0,0,.55), 0 8px 24px rgba(0,0,0,.35), inset 0 1px 0 ${kit.rgba(pal.ink, 0.16)};
  -webkit-backdrop-filter:blur(22px) saturate(1.15);backdrop-filter:blur(22px) saturate(1.15);}
#${c}-glow{position:absolute;left:-120px;top:-160px;width:560px;height:420px;border-radius:50%;
  background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.20)}, transparent);}
#${c}-edge{position:absolute;left:0;top:26px;bottom:26px;width:6px;border-radius:0 6px 6px 0;background:var(--accent);
  box-shadow:0 0 22px ${kit.rgba(pal.accent, 0.8)};}
#${c}-sheen{position:absolute;top:-60px;bottom:-60px;left:0;width:220px;
  background:linear-gradient(90deg, ${kit.rgba(pal.ink, 0)}, ${kit.rgba(pal.ink, 0.07)} 40%, ${kit.rgba(pal.ink, 0.13)} 50%, ${kit.rgba(pal.ink, 0.07)} 60%, ${kit.rgba(pal.ink, 0)});}
#${c}-in{position:absolute;inset:0;display:flex;align-items:center;gap:${GAP}px;padding:0 ${PAD}px 0 ${PAD + 8}px;}
#${c}-tile{flex:0 0 ${TILE}px;width:${TILE}px;height:${TILE}px;border-radius:30px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(120% 120% at 30% 20%, ${kit.rgba(pal.accent, 0.30)}, ${kit.rgba(pal.accent, 0.08)} 70%);
  border:1px solid ${kit.rgba(pal.accent, 0.45)};color:var(--accent);
  box-shadow:0 0 40px ${kit.rgba(pal.accent, 0.25)}, inset 0 1px 0 ${kit.rgba(pal.ink, 0.2)};}
#${c}-tile svg{filter:drop-shadow(0 0 10px ${kit.rgba(pal.accent, 0.6)});}
#${c}-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center;}
#${c}-kick{font-family:var(--font-label);font-weight:var(--w-label);font-size:${kickPx}px;line-height:1.2;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:14px;white-space:nowrap;}
#${c}-title{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${title.px}px;line-height:1;letter-spacing:.01em;text-transform:uppercase;color:var(--ink);}
#${c}-title span{display:block;white-space:nowrap;}
#${c}-line{margin-top:14px;font-family:var(--font-caption);font-weight:600;font-size:${line.px}px;line-height:1.22;color:${kit.rgba(pal.ink, 0.78)};}
#${c}-line span{display:block;white-space:nowrap;}
`;
  const body = `
<div id="${c}-card">
  <div id="${c}-glow"></div>
  <div id="${c}-sheen"></div>
  <div id="${c}-edge"></div>
  <div id="${c}-in">
    ${hasIcon ? `<div id="${c}-tile">${icon(P.icon, { size: 68, stroke: 1.8 })}</div>` : ""}
    <div id="${c}-txt">
      ${kick ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
      <div id="${c}-title">${title.lines.map((l) => `<span>${kit.esc(l)}</span>`).join("")}</div>
      ${line.lines.length ? `<div id="${c}-line">${line.lines.map((l) => `<span>${kit.esc(l)}</span>`).join("")}</div>` : ""}
    </div>
  </div>
</div>`;
  const s = `#${c}`;
  const D = ctx.duration;
  const hold = Math.max(0.3, D - 0.45);
  const script = `
tl.fromTo("${s}-card", {opacity:0, y:-34, scale:0.95, filter:"blur(14px)"}, {opacity:1, y:0, scale:1, filter:"blur(0px)", duration:0.42, ease:"power3.out"}, 0);
${hasIcon ? `tl.fromTo("${s}-tile", {opacity:0, scale:0.5, rotation:-12}, {opacity:1, scale:1, rotation:0, duration:0.4, ease:"back.out(2.2)"}, 0.1);` : ""}
${kick ? `VB.fadeIn(tl, "${s}-kick", 0.14, {d:0.3});` : ""}
VB.riseIn(tl, "${s}-title span", 0.16, {y:28, d:0.38, stagger:0.06});
${line.lines.length ? `VB.riseIn(tl, "${s}-line span", 0.28, {y:18, d:0.36, stagger:0.05});` : ""}
tl.fromTo("${s}-edge", {scaleY:0, transformOrigin:"50% 0%"}, {scaleY:1, duration:0.45, ease:"power3.inOut"}, ${Math.max(0.2, land - 0.12).toFixed(3)});
tl.fromTo("${s}-glow", {opacity:0.2, x:0}, {opacity:1, x:${hasIcon ? 0 : 60}, duration:${hold.toFixed(3)}, ease:"sine.inOut"}, 0.2);
tl.fromTo("${s}-sheen", {x:-320, skewX:-18}, {skewX:-18, x:${CARD_W + 80}, duration:1.1, ease:"power2.inOut"}, ${Math.min(land + 0.15, Math.max(0.3, D - 1.3)).toFixed(3)});
${hasIcon ? `tl.fromTo("${s}-tile svg", {y:0}, {y:-5, duration:${Math.max(0.3, (hold - 0.5) / 2).toFixed(3)}, yoyo:true, repeat:1, ease:"sine.inOut"}, 0.5);` : ""}
tl.fromTo("${s}-in", {x:0}, {x:10, duration:${Math.max(0.3, D - 0.6).toFixed(3)}, ease:"none"}, 0.4);
${kit.exitAll(`${s}-card`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
