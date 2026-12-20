// data.count_up: the number rolls from `from` to its value while a tick ruler fills beneath it.
// It lands on the key word (glint + punch), then the unit and label settle; slow push while held.
import { emphWidth, parseValue, display, counterOpts, COUNTER_JS, fitEmph, fitCaption, backdrop, glass, kickerCss, pal } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const top = ctx.layout === "AROLL_TOP_CARD";
  const C = pal(ctx);
  const pv = parseValue(P.value, P.prefix);
  const final = display(pv);
  const co = counterOpts(pv, Number(P.from) || 0);

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.35), 0.55);
  const t0 = Math.max(0.12, land - 1.4);
  const D = ctx.duration;

  // Sizes
  const rulerW = top ? 600 : 820;
  const unitW = P.unit ? Math.ceil(emphWidth(P.unit) * 72 * 1.08) + 22 : 0;
  const big = top ? fitEmph(final, Math.min(600, 840 - unitW), 180) : fitEmph(final, 900, 400);
  const unitSize = top ? 72 : (P.unit.length > 8 ? 104 : 128);
  const ghostSize = Math.min(fitEmph(final, 940, 640), Math.round(big * 1.55));
  const labelSize = top ? 40 : fitCaption(P.label, 900, 60, 44);

  // Ruler ticks (SVG)
  const N = 40;
  let ticks = "";
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * rulerW;
    const h = i % 10 === 0 ? 30 : i % 5 === 0 ? 20 : 11;
    ticks += `<line x1="${x.toFixed(1)}" y1="${34 - h}" x2="${x.toFixed(1)}" y2="34" />`;
  }

  const bd = top ? { css: "", html: "", script: "" } : backdrop(ctx, kit, { focusY: 820 });
  const css = `
${bd.css}
#${c}-wrap{position:absolute;${top ? `left:50px;right:50px;top:232px;height:356px;${glass(ctx, kit, { radius: 32, alpha: 0.82, lift: 0.8 })}` : "left:60px;right:60px;top:420px;bottom:420px;"}
  display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;}
#${c}-wrap::before{content:"";position:absolute;left:${top ? 40 : 0}px;right:${top ? 40 : 0}px;top:0;height:2px;opacity:${top ? 1 : 0};
  background:linear-gradient(90deg, transparent, ${kit.rgba(C.accent, 0.9)}, transparent);}
${kickerCss(`#${c}-kick`, top ? 30 : 40)}
#${c}-kick{margin-bottom:${top ? 4 : 18}px;max-width:900px;white-space:nowrap;}
#${c}-numbox{position:relative;filter:drop-shadow(0 0 ${top ? 18 : 40}px ${kit.rgba(C.accent, 0.38)}) drop-shadow(0 18px 30px rgba(0,0,0,.6));display:flex;align-items:flex-end;justify-content:center;gap:${top ? 22 : 0}px;${top ? "" : "flex-direction:column;align-items:center;"}}
#${c}-ghost{position:absolute;left:50%;top:50%;width:960px;margin-left:-480px;overflow:hidden;height:${Math.round(big * 1.6)}px;margin-top:${-Math.round(big * 0.8)}px;
  display:flex;align-items:center;justify-content:center;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${ghostSize}px;line-height:1;
  color:transparent;-webkit-text-stroke:2px ${kit.rgba(C.ink, 0.07)};white-space:nowrap;opacity:${top ? 0 : 1};}
#${c}-num{position:relative;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${big}px;line-height:.9;white-space:nowrap;letter-spacing:-.005em;
  background-image:linear-gradient(100deg, transparent 38%, ${kit.rgba("#FFFFFF", 0.95)} 50%, transparent 62%), linear-gradient(180deg, ${C.ink} 30%, ${kit.rgba(C.ink, 0.72)} 100%);
  background-size:300% 100%, 100% 100%;background-position:130% 0, 0 0;background-repeat:no-repeat;
  -webkit-background-clip:text;background-clip:text;color:transparent;}
#${c}-unit{position:relative;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${unitSize}px;line-height:1;color:var(--accent);letter-spacing:.04em;white-space:nowrap;
  ${top ? "padding-bottom:16px;" : "margin-top:8px;"}text-shadow:0 0 30px ${kit.rgba(C.accent, 0.45)};}
#${c}-ruler{position:relative;width:${rulerW}px;height:44px;margin-top:${top ? 18 : 46}px;}
#${c}-ruler svg{position:absolute;left:0;top:0;overflow:visible;}
#${c}-ruler line{stroke:${kit.rgba(C.ink, 0.28)};stroke-width:2;}
#${c}-base{position:absolute;left:0;top:34px;width:${rulerW}px;height:2px;background:${kit.rgba(C.ink, 0.16)};}
#${c}-fill{position:absolute;left:0;top:32px;width:${rulerW}px;height:6px;border-radius:3px;
  background:linear-gradient(90deg, ${kit.rgba(C.accent, 0.15)}, ${C.accent});box-shadow:0 0 18px ${kit.rgba(C.accent, 0.7)};}
#${c}-head{position:absolute;left:-11px;top:24px;width:22px;height:22px;border-radius:50%;background:${C.ink};
  box-shadow:0 0 0 6px ${kit.rgba(C.accent, 0.35)}, 0 0 30px 6px ${kit.rgba(C.accent, 0.8)};}
#${c}-flare{position:absolute;left:${rulerW - 160}px;top:-46px;width:320px;height:160px;border-radius:50%;
  background:radial-gradient(closest-side, ${kit.rgba(C.accent, 0.55)}, transparent);opacity:0;}
#${c}-label{margin-top:${top ? 14 : 40}px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${labelSize}px;line-height:1.15;color:var(--ink);opacity:.92;max-width:${top ? 900 : 920}px;
  ${top ? "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" : ""}}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
  <div id="${c}-numbox">
    ${top ? "" : `<div id="${c}-ghost">${kit.esc(final)}</div>`}
    <div id="${c}-num">${kit.esc(co ? "" : final)}</div>
    ${P.unit ? `<div id="${c}-unit">${kit.esc(P.unit)}</div>` : ""}
  </div>
  <div id="${c}-ruler">
    <svg width="${rulerW}" height="40" viewBox="0 0 ${rulerW} 40">${ticks}</svg>
    <div id="${c}-base"></div>
    <div id="${c}-fill"></div>
    <div id="${c}-head"></div>
    <div id="${c}-flare"></div>
  </div>
  ${P.label ? `<div id="${c}-label">${kit.esc(P.label)}</div>` : ""}
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  const script = `
${COUNTER_JS}
${bd.script}
${top ? `VB.riseIn(tl, "${s}-wrap", 0, {d:0.32, y:-40});` : ""}
${P.kicker ? `VB.riseIn(tl, "${s}-kick", 0.04, {d:0.35, y:24});` : ""}
${top ? "" : `VB.fadeIn(tl, "${s}-ghost", 0.05, {d:0.5});`}
tl.fromTo("${s}-num", {opacity:0, scale:0.9, filter:"blur(12px)"}, {opacity:1, scale:1, filter:"blur(0px)", duration:0.28, ease:"power3.out"}, ${(t0 - 0.06).toFixed(3)});
${co ? `vbRoll(tl, document.querySelector("${s}-num"), ${t0.toFixed(3)}, ${JSON.stringify({ ...co, d: +(land - t0).toFixed(3), ease: "power3.out" })});` : ""}
VB.fadeIn(tl, "${s}-ruler svg, ${s}-base", 0.08, {d:0.3});
tl.fromTo("${s}-fill", {width:0}, {width:${rulerW}, duration:${(land - t0).toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-head", {x:0, opacity:0}, {x:${rulerW}, opacity:1, duration:${(land - t0).toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-num", {backgroundPosition:"130% 0, 0 0"}, {backgroundPosition:"-30% 0, 0 0", duration:0.55, ease:"power2.inOut"}, ${(land - 0.05).toFixed(3)});
tl.fromTo("${s}-numbox", {scale:1}, {scale:1.07, duration:0.09, yoyo:true, repeat:1, ease:"power2.out"}, ${(land - 0.02).toFixed(3)});
tl.fromTo("${s}-flare", {opacity:0, scale:0.4}, {opacity:1, scale:1.2, duration:0.14, ease:"power2.out"}, ${land.toFixed(3)});
tl.to("${s}-flare", {opacity:0.35, scale:1, duration:0.5, ease:"power2.out"}, ${(land + 0.14).toFixed(3)});
${P.unit ? `VB.blurPop(tl, "${s}-unit", ${(land + 0.04).toFixed(3)}, {d:0.24});` : ""}
${P.label ? `VB.riseIn(tl, "${s}-label", ${(land + 0.12).toFixed(3)}, {y:28, d:0.36});` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.2).toFixed(3)}, {from:1, to:${top ? 1.02 : 1.045}, d:${hold.toFixed(3)}});
${top ? "" : `tl.fromTo("${s}-ghost", {scale:1.04}, {scale:0.98, duration:${Math.max(0.5, D - 0.1).toFixed(3)}, ease:"none"}, 0);`}
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
