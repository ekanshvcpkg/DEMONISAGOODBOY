// data.percent_ring: a glowing SVG ring sweeps to `percent` around a big centre number counting on
// the same ease. Outer tick dial turns slowly; ring closes on the key word with a head flare.
import { parseValue, display, counterOpts, COUNTER_JS, fitEmph, fitCaption, backdrop, glass, kickerCss, pal } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const top = ctx.layout === "AROLL_TOP_CARD";
  const C = pal(ctx);
  const D = ctx.duration;
  const pctv = Math.max(0, Math.min(100, Number(P.percent) || 0));
  const pv = parseValue(pctv, "", "%");
  const final = display(pv);
  const co = counterOpts(pv, 0);

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.4), 0.65);
  const t0 = Math.max(0.16, land - 1.3);
  const roll = land - t0;

  // Geometry (SVG box is square, ring centred in it)
  const box = top ? 300 : 900;
  const cx = box / 2;
  const r = top ? 112 : 318;
  const sw = top ? 24 : 52;
  const circ = 2 * Math.PI * r;
  const end = circ * (1 - pctv / 100);
  const solo = top && !P.label && !P.kicker;
  const boxLeft = top ? (solo ? 540 - box / 2 : 96) : (1080 - box) / 2;
  const boxTop = top ? 260 : 360;
  const ringCY = boxTop + cx;

  let ticks = "";
  if (!top) {
    const n = 72;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r0 = 392;
      const r1 = i % 6 === 0 ? 424 : 408;
      ticks += `<line x1="${(cx + r0 * Math.sin(a)).toFixed(1)}" y1="${(cx - r0 * Math.cos(a)).toFixed(1)}" x2="${(cx + r1 * Math.sin(a)).toFixed(1)}" y2="${(cx - r1 * Math.cos(a)).toFixed(1)}" stroke-width="${i % 6 === 0 ? 3 : 2}"/>`;
    }
  }

  const numSize = top ? fitEmph(final, 2 * r - sw - 64, 80) : fitEmph(final, 2 * r - sw - 90, 250);
  const labelSize = top ? 42 : fitCaption(P.label, 1800, 60, 48);
  const bd = top ? { css: "", html: "", script: "" } : backdrop(ctx, kit, { focusY: ringCY });

  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
#${c}-card{position:absolute;left:50px;right:50px;top:232px;height:356px;${glass(ctx, kit, { radius: 32, alpha: 0.82, lift: 0.8 })}}
#${c}-dial{position:absolute;left:${boxLeft}px;top:${boxTop}px;width:${box}px;height:${box}px;overflow:visible;}
#${c}-dial .tk line{stroke:${kit.rgba(C.ink, 0.22)};stroke-linecap:round;}
#${c}-disc{position:absolute;left:${boxLeft + cx - r + sw / 2 + 6}px;top:${boxTop + cx - r + sw / 2 + 6}px;width:${2 * r - sw - 12}px;height:${2 * r - sw - 12}px;border-radius:50%;
  background:radial-gradient(circle at 50% 30%, ${kit.rgba(C.ink, 0.07)}, ${kit.rgba(C.bg, 0.6)} 70%);
  box-shadow:inset 0 2px 0 ${kit.rgba(C.ink, 0.08)}, inset 0 -20px 60px rgba(0,0,0,.5), 0 30px 80px rgba(0,0,0,.5);}
#${c}-numbox{position:absolute;left:${boxLeft}px;top:${boxTop}px;width:${box}px;height:${box}px;display:flex;align-items:center;justify-content:center;}
#${c}-num{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${numSize}px;line-height:1;color:var(--ink);white-space:nowrap;
  text-shadow:0 0 ${top ? 16 : 40}px ${kit.rgba(C.accent, 0.35)}, 0 14px 30px rgba(0,0,0,.6);padding-top:${Math.round(numSize * 0.04)}px;}
${kickerCss(`#${c}-kick`, top ? 30 : 40)}
#${c}-col{position:absolute;left:440px;right:96px;top:232px;height:356px;display:flex;flex-direction:column;justify-content:center;gap:12px;}
#${c}-kick{${top ? "" : `position:absolute;left:60px;right:60px;top:270px;text-align:center;`}white-space:nowrap;overflow:hidden;}
#${c}-label{position:absolute;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${labelSize}px;line-height:1.14;color:var(--ink);opacity:.94;
  ${top ? `position:relative;max-height:150px;overflow:hidden;` : `left:120px;right:120px;top:${boxTop + box + 40}px;text-align:center;`}}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${top ? `<div id="${c}-card"></div>` : ""}
  ${P.kicker && !top ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
  <div id="${c}-disc"></div>
  <svg id="${c}-dial" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" aria-hidden="true">
    <defs>
      <linearGradient id="${c}-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${kit.rgba("#FFFFFF", 0.95)}"/>
        <stop offset=".35" stop-color="${C.accent}"/>
        <stop offset="1" stop-color="${kit.rgba(C.accent, 0.55)}"/>
      </linearGradient>
      <filter id="${c}-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${top ? 8 : 18}"/></filter>
    </defs>
    <g class="tk" id="${c}-ticks">${ticks}</g>
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${kit.rgba(C.ink, 0.08)}" stroke-width="${sw}"/>
    <circle cx="${cx}" cy="${cx}" r="${r + sw / 2}" fill="none" stroke="${kit.rgba(C.ink, 0.10)}" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cx}" r="${r - sw / 2}" fill="none" stroke="${kit.rgba("#000000", 0.5)}" stroke-width="2"/>
    <circle id="${c}-glowarc" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${C.accent}" stroke-width="${sw}" stroke-linecap="round"
      stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${circ.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})" filter="url(#${c}-blur)" opacity=".75"/>
    <circle id="${c}-arc" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="url(#${c}-grad)" stroke-width="${sw}" stroke-linecap="round"
      stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${circ.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>
    <g id="${c}-head"><circle cx="${cx}" cy="${cx - r}" r="${sw * 0.62}" fill="${C.accent}" opacity=".45" filter="url(#${c}-blur)"/><circle cx="${cx}" cy="${cx - r}" r="${sw * 0.3}" fill="#FFFFFF"/></g>
  </svg>
  <div id="${c}-numbox"><div id="${c}-num">${kit.esc(co ? "" : final)}</div></div>
  ${top ? (solo ? "" : `<div id="${c}-col">${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}${P.label ? `<div id="${c}-label">${kit.esc(P.label)}</div>` : ""}</div>`)
        : (P.label ? `<div id="${c}-label">${kit.esc(P.label)}</div>` : "")}
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  const deg = (pctv / 100) * 360;
  const script = `
${COUNTER_JS}
${bd.script}
${top ? `VB.riseIn(tl, "${s}-card", 0, {d:0.32, y:-40});` : ""}
${P.kicker ? `VB.riseIn(tl, "${s}-kick", 0.04, {y:24, d:0.35});` : ""}
tl.fromTo("${s}-dial, ${s}-disc", {opacity:0, scale:0.86}, {opacity:1, scale:1, duration:0.42, ease:"power3.out"}, 0.02);
${top ? "" : `tl.fromTo("${s}-ticks", {rotation:-8, svgOrigin:"${cx} ${cx}"}, {rotation:10, svgOrigin:"${cx} ${cx}", duration:${Math.max(0.5, D).toFixed(3)}, ease:"none"}, 0);`}
tl.fromTo("${s}-num", {opacity:0, scale:0.8, filter:"blur(10px)"}, {opacity:1, scale:1, filter:"blur(0px)", duration:0.3, ease:"power3.out"}, ${(t0 - 0.08).toFixed(3)});
vbRoll(tl, document.querySelector("${s}-num"), ${t0.toFixed(3)}, ${JSON.stringify({ ...co, d: +roll.toFixed(3), ease: "power3.out" })});
tl.fromTo("${s}-arc, ${s}-glowarc", {attr:{"stroke-dashoffset":${circ.toFixed(2)}}}, {attr:{"stroke-dashoffset":${end.toFixed(2)}}, duration:${roll.toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-head", {rotation:0, svgOrigin:"${cx} ${cx}", opacity:0}, {rotation:${deg.toFixed(2)}, svgOrigin:"${cx} ${cx}", opacity:1, duration:${roll.toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-glowarc", {opacity:0.75}, {opacity:1, duration:0.12, yoyo:true, repeat:1, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-numbox", {scale:1}, {scale:1.08, duration:0.09, yoyo:true, repeat:1, ease:"power2.out"}, ${(land - 0.02).toFixed(3)});
${P.label ? `VB.riseIn(tl, "${s}-label", ${(top ? t0 + 0.06 : land + 0.08).toFixed(3)}, {y:28, d:0.36});` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.2).toFixed(3)}, {from:1, to:${top ? 1.015 : 1.035}, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
