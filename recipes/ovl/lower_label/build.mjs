// ovl.lower_label: kicker + condensed name + accent rule, left-aligned, bottom edge at y 1462 (under the face,
// above the platform UI). A soft corner scrim keeps it legible over any footage. Transparent root.
import { icon, fit, measure } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const land = kit.keyTime(ctx, "land_at", 0.3);
  const LEFT = 64, MAXW = 880; // right edge <= 944: clear of the right rail (x>980 below y 1155)
  const namePx = fit(S, "emphasis", P.name, MAXW, 104, 52, { upper: true, ls: 0.01 });
  const nameW = Math.min(MAXW, Math.ceil(measure(S, "emphasis", P.name, namePx, { upper: true, ls: 0.01 })));
  const hasIcon = !!(P.kicker && P.icon);
  const kickPx = fit(S, "label", (P.kicker || "").toUpperCase(), MAXW - (hasIcon ? 48 : 30), 30, 28, { ls: 0.12 });
  const BOTTOM = 1462;
  const ruleW = Math.max(140, nameW <= 600 ? nameW : Math.round(nameW * 0.62));

  const css = `
#${c}-scrim{position:absolute;left:-200px;top:1060px;width:1300px;height:640px;
  background:radial-gradient(60% 55% at 22% 62%, rgba(0,0,0,.52), rgba(0,0,0,.22) 55%, transparent 78%);}
#${c}-lt{position:absolute;left:${LEFT}px;bottom:${1920 - BOTTOM}px;width:${MAXW}px;display:flex;flex-direction:column;align-items:flex-start;}
#${c}-kwrap{overflow:hidden;padding:2px 0 6px;margin-bottom:6px;}
#${c}-kick{display:flex;align-items:center;gap:14px;font-family:var(--font-label);font-weight:var(--w-label);font-size:${kickPx}px;line-height:1.15;
  letter-spacing:.12em;text-transform:uppercase;color:${kit.rgba(pal.ink, 0.82)};white-space:nowrap;text-shadow:0 2px 14px rgba(0,0,0,.6);}
#${c}-dot{width:14px;height:14px;border-radius:50%;background:var(--accent);box-shadow:0 0 16px ${kit.rgba(pal.accent, 0.9)};flex:0 0 14px;}
#${c}-kick svg{color:var(--accent);flex:0 0 auto;filter:drop-shadow(0 0 8px ${kit.rgba(pal.accent, 0.7)});}
#${c}-nwrap{overflow:hidden;padding:4px 0 2px;}
#${c}-name{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${namePx}px;line-height:1.02;letter-spacing:.01em;text-transform:uppercase;
  color:var(--ink);white-space:nowrap;text-shadow:0 4px 30px rgba(0,0,0,.55), 0 1px 2px rgba(0,0,0,.4);}
#${c}-rules{position:relative;margin-top:12px;height:6px;width:${nameW}px;}
#${c}-track{position:absolute;left:0;top:2px;height:2px;width:100%;background:${kit.rgba(pal.ink, 0.22)};}
#${c}-rule{position:absolute;left:0;top:0;height:6px;width:${ruleW}px;border-radius:3px;background:var(--accent);box-shadow:0 0 18px ${kit.rgba(pal.accent, 0.65)};}
#${c}-glint{position:absolute;left:0;top:-3px;width:70px;height:12px;border-radius:6px;background:radial-gradient(closest-side, ${kit.rgba(pal.ink, 0.95)}, transparent);}
`;
  const kick = P.kicker
    ? `<div id="${c}-kwrap"><div id="${c}-kick">${hasIcon ? icon(P.icon, { size: Math.round(kickPx * 1.25), stroke: 2.2 }) : `<span id="${c}-dot"></span>`}<span>${kit.esc(P.kicker)}</span></div></div>`
    : "";
  const body = `
<div id="${c}-scrim"></div>
<div id="${c}-lt">
  ${kick}
  <div id="${c}-nwrap"><div id="${c}-name">${kit.esc(P.name)}</div></div>
  <div id="${c}-rules"><div id="${c}-track"></div><div id="${c}-rule"></div><div id="${c}-glint"></div></div>
</div>`;
  const s = `#${c}`;
  const D = ctx.duration;
  const tRule = Math.max(0.3, land - 0.1);
  const script = `
VB.fadeIn(tl, "${s}-scrim", 0, {d:0.35});
${P.kicker ? `tl.fromTo("${s}-kick", {yPercent:110}, {yPercent:0, duration:0.4, ease:"back.out(1.8)"}, 0.06);` : ""}
tl.fromTo("${s}-name", {yPercent:105, opacity:0}, {yPercent:0, opacity:1, duration:0.42, ease:"power4.out"}, ${P.kicker ? 0.16 : 0.06});
tl.fromTo("${s}-track", {scaleX:0, transformOrigin:"left center"}, {scaleX:1, duration:0.6, ease:"power3.out"}, 0.2);
tl.fromTo("${s}-rule", {scaleX:0, transformOrigin:"left center"}, {scaleX:1, duration:0.5, ease:"power4.out"}, ${tRule.toFixed(3)});
tl.fromTo("${s}-glint", {x:-60, opacity:0}, {x:${ruleW - 30}, opacity:1, duration:0.5, ease:"power4.out"}, ${tRule.toFixed(3)});
tl.to("${s}-glint", {opacity:0, duration:0.25}, ${(tRule + 0.5).toFixed(3)});
tl.fromTo("${s}-lt", {x:0}, {x:12, duration:${Math.max(0.3, D - 0.3).toFixed(3)}, ease:"none"}, 0.1);
tl.to("${s}-rule", {scaleX:0, transformOrigin:"right center", duration:0.2, ease:"power2.in"}, ${Math.max(0, D - 0.26).toFixed(3)});
${kit.exitAll(`${s}-lt, ${s}-scrim`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
