// data.progress_stat: big value counts up while a thick, segmented, glowing track fills to value/max.
// The bar lands on the key word: head flares, the max tick lights, label settles; slow push while held.
import { emphWidth, parseValue, display, counterOpts, COUNTER_JS, fitEmph, formatNum, backdrop, glass, kickerCss, pal } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const top = ctx.layout === "AROLL_TOP_CARD";
  const C = pal(ctx);
  const D = ctx.duration;
  const max = Number(P.max) > 0 ? Number(P.max) : 100;
  const pct = max === 100;
  const suffix = P.suffix || (pct ? "%" : "");
  const pv = parseValue(Number(P.value), P.prefix, suffix);
  const final = display(pv);
  const co = counterOpts(pv, 0);
  const frac = Math.max(0, Math.min(1, Number(P.value) / max));
  const maxText = `${P.prefix || ""}${formatNum(max, String(max).includes(".") ? 1 : 0)}${suffix}`;
  const ofText = pct ? "" : `of ${maxText}`;

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.4), 0.6);
  const t0 = Math.max(0.14, land - 1.3);
  const roll = land - t0;

  const W = top ? 900 : 830;
  const TH = top ? 46 : 76;
  const fillW = Math.max(TH, Math.round(frac * W));
  const ew = emphWidth(final) + (ofText ? 0.36 * emphWidth(ofText) + 0.03 : 0);
  const big = Math.max(60, Math.min(top ? 170 : 360, Math.floor((top ? 400 : 860) / ew)));
  const ofSize = Math.round(big * 0.36);
  const labelSize = top ? 40 : (P.label.length > 26 ? 54 : 62);

  const bd = top ? { css: "", html: "", script: "" } : backdrop(ctx, kit, { focusY: 900 });
  const segs = top ? 20 : 20;
  const css = `
${bd.css}
#${c}-wrap{position:absolute;${top ? `left:50px;right:50px;top:232px;height:356px;padding:34px 40px;${glass(ctx, kit, { radius: 32, alpha: 0.82, lift: 0.8 })}` : "left:125px;width:830px;top:400px;bottom:470px;"}
  display:flex;flex-direction:column;justify-content:center;}
${kickerCss(`#${c}-kick`, top ? 30 : 40)}
#${c}-kick{margin-bottom:${top ? 4 : 10}px;white-space:nowrap;}
#${c}-kick::before{content:"";display:inline-block;width:${top ? 14 : 18}px;height:${top ? 14 : 18}px;border-radius:50%;margin-right:18px;vertical-align:middle;position:relative;top:-3px;
  background:var(--accent);box-shadow:0 0 16px ${kit.rgba(C.accent, 0.8)};}
#${c}-row{display:flex;align-items:${top ? "center" : "flex-end"};gap:${top ? 34 : 0}px;}
#${c}-numbox{display:flex;align-items:baseline;filter:drop-shadow(0 18px 34px rgba(0,0,0,.6)) drop-shadow(0 0 ${top ? 16 : 34}px ${kit.rgba(C.accent, 0.25)});}
#${c}-num{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${big}px;line-height:.92;color:var(--ink);white-space:nowrap;}
#${c}-of{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${ofSize}px;line-height:1;color:var(--muted);margin-left:22px;white-space:nowrap;letter-spacing:.02em;}
#${c}-label{font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${labelSize}px;line-height:1.12;color:var(--ink);opacity:.92;
  ${top ? "flex:1;max-height:92px;overflow:hidden;" : "margin-top:26px;max-width:900px;"}}
#${c}-trackbox{position:relative;width:${W}px;margin-top:${top ? 22 : 64}px;}
#${c}-track{position:relative;width:${W}px;height:${TH}px;border-radius:${TH / 2}px;overflow:hidden;
  background:linear-gradient(180deg, ${kit.rgba("#000000", 0.45)}, ${kit.rgba(C.ink, 0.06)});
  box-shadow:inset 0 3px 10px rgba(0,0,0,.7), inset 0 -1px 0 ${kit.rgba(C.ink, 0.10)}, 0 0 0 1.5px ${kit.rgba(C.ink, 0.08)};}
#${c}-fill{position:absolute;left:0;top:0;height:${TH}px;width:${fillW}px;border-radius:${TH / 2}px;
  background:linear-gradient(90deg, ${kit.rgba(C.accent, 0.35)}, ${C.accent} 85%, ${kit.rgba("#FFFFFF", 0.9)});
  box-shadow:inset 0 2px 0 ${kit.rgba("#FFFFFF", 0.35)}, inset 0 -6px 12px rgba(0,0,0,.25);overflow:hidden;}
#${c}-segs{position:absolute;inset:0;background:repeating-linear-gradient(90deg, transparent 0, transparent ${(W / segs - 4).toFixed(1)}px, ${kit.rgba(C.bg, 0.55)} ${(W / segs - 4).toFixed(1)}px, ${kit.rgba(C.bg, 0.55)} ${(W / segs).toFixed(1)}px);}
#${c}-sheen{position:absolute;left:0;top:0;width:220px;height:${TH}px;background:linear-gradient(90deg, transparent, ${kit.rgba("#FFFFFF", 0.35)}, transparent);opacity:0;}
#${c}-halo{position:absolute;left:${fillW - 120}px;top:${TH / 2 - 120}px;width:240px;height:240px;border-radius:50%;
  background:radial-gradient(closest-side, ${kit.rgba(C.accent, 0.75)}, ${kit.rgba(C.accent, 0.18)} 50%, transparent);}
#${c}-scale{display:flex;justify-content:space-between;margin-top:18px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;color:var(--muted);letter-spacing:.06em;}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.kicker && !top ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
  ${P.kicker && top && !P.label ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
  <div id="${c}-row">
    <div id="${c}-numbox"><div id="${c}-num">${kit.esc(co ? "" : final)}</div>${ofText ? `<div id="${c}-of">${kit.esc(ofText)}</div>` : ""}</div>
    ${P.label && top ? `<div id="${c}-label">${kit.esc(P.label)}</div>` : ""}
  </div>
  ${P.label && !top ? `<div id="${c}-label">${kit.esc(P.label)}</div>` : ""}
  <div id="${c}-trackbox">
    <div id="${c}-halo"></div>
    <div id="${c}-track"><div id="${c}-fill"><div id="${c}-sheen"></div></div><div id="${c}-segs"></div></div>
    ${top ? "" : `<div id="${c}-scale"><span>${kit.esc(P.prefix)}0</span><span>${kit.esc(pct ? "100%" : maxText)}</span></div>`}
  </div>
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  const script = `
${COUNTER_JS}
${bd.script}
${top ? `VB.riseIn(tl, "${s}-wrap", 0, {d:0.32, y:-40});` : ""}
${P.kicker ? `VB.slideIn(tl, "${s}-kick", 0.04, {x:-40, d:0.35});` : ""}
tl.fromTo("${s}-numbox", {opacity:0, y:40}, {opacity:1, y:0, duration:0.35, ease:"power3.out"}, ${(t0 - 0.08).toFixed(3)});
${co ? `vbRoll(tl, document.querySelector("${s}-num"), ${t0.toFixed(3)}, ${JSON.stringify({ ...co, d: +roll.toFixed(3), ease: "power3.out" })});` : ""}
tl.fromTo("${s}-track", {opacity:0, scaleX:0.92, transformOrigin:"left center"}, {opacity:1, scaleX:1, duration:0.35, ease:"power3.out"}, 0.06);
${top ? "" : `VB.fadeIn(tl, "${s}-scale", 0.2, {d:0.3});`}
tl.fromTo("${s}-fill", {width:${TH}, opacity:0}, {width:${fillW}, opacity:1, duration:${roll.toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-halo", {x:${TH - fillW}, opacity:0}, {x:0, opacity:1, duration:${roll.toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-halo", {scale:1}, {scale:1.5, duration:0.12, yoyo:true, repeat:1, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-sheen", {x:-220, opacity:1}, {x:${fillW}, opacity:1, duration:0.5, ease:"power2.inOut"}, ${(land + 0.02).toFixed(3)});
tl.fromTo("${s}-numbox", {scale:1}, {scale:1.05, duration:0.09, yoyo:true, repeat:1, ease:"power2.out", transformOrigin:"left bottom"}, ${(land - 0.02).toFixed(3)});
${P.label ? `VB.riseIn(tl, "${s}-label", ${(top ? t0 + 0.05 : land + 0.08).toFixed(3)}, {y:26, d:0.36});` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.2).toFixed(3)}, {from:1, to:${top ? 1.02 : 1.04}, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
