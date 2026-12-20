// data.line_trend: a smooth glowing line draws left->right over a light-filled area; a bright head rides
// the curve. On the key word the end point flares, a dashed drop line draws and the value callout pops.
import { compact, display, emphWidth, fitCaption, backdrop, kickerCss, pal } from "../_shared.mjs";

function smoothPath(pts) {
  if (pts.length === 2) return `M${pts[0][0]},${pts[0][1]} L${pts[1][0]},${pts[1][1]}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const t = 0.18 * 6 / 6;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
function bez(a, b, c, d, t) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}
// Sample the same curve as smoothPath, N per segment -> [[x,y],...]
function samples(pts, N = 12) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const t = pts.length === 2 ? 0 : 0.18;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    for (let k = i === 0 ? 0 : 1; k <= N; k++) {
      const s = k / N;
      out.push([+bez(p1[0], c1[0], c2[0], p2[0], s).toFixed(1), +bez(p1[1], c1[1], c2[1], p2[1], s).toFixed(1)]);
    }
  }
  return out;
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const vals = P.values.map(Number).filter(Number.isFinite);
  if (vals.length < 2) vals.push(vals[0] ?? 0, (vals[0] ?? 0) + 1);
  const first = vals[0];
  const last = vals[vals.length - 1];
  const up = last >= first;

  // Plot box
  const hasHead = !!(P.title || P.kicker);
  const X0 = 110, X1 = 900;
  const Y0 = hasHead ? 800 : 640, Y1 = hasHead ? 1260 : 1240;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  const pts = vals.map((v, i) => [X0 + (i / (vals.length - 1)) * (X1 - X0), Y1 - ((v - lo) / (hi - lo)) * (Y1 - Y0)]);
  const d = smoothPath(pts);
  const area = `${d} L${X1},${Y1 + 40} L${X0},${Y1 + 40} Z`;
  const smp = samples(pts);
  const [ex, ey] = pts[pts.length - 1];

  // Callout text
  const k = compact(last, P.prefix, 100000);
  const valText = P.callout || display({ prefix: P.prefix || "", num: k.num, decimals: k.decimals, suffix: k.suffix + (P.suffix || ""), raw: null });
  const chg = first !== 0 ? ((last - first) / Math.abs(first)) * 100 : null;
  const chgText = chg == null ? "" : `${chg >= 0 ? "+" : "−"}${Math.abs(chg) >= 100 ? Math.round(Math.abs(chg)).toLocaleString("en-US") : Math.abs(chg).toFixed(Math.abs(chg) < 10 ? 1 : 0)}%`;
  const showChip = P.show_change && chgText;
  const valSize = 104;
  const coW = Math.max(emphWidth(valText) * valSize, showChip ? chgText.length * 26 + 90 : 0) + 64;
  const coH = showChip ? 210 : 150;
  const coRight = Math.min(960, ex + 50);
  const coLeft = Math.max(60, coRight - coW);
  const inSpan = smp.filter((p) => p[0] >= coLeft - 30 && p[0] <= coRight + 10);
  const spanMin = Math.min(ey, ...inSpan.map((p) => p[1]));
  const spanMax = Math.max(ey, ...inSpan.map((p) => p[1]));
  const limit = hasHead ? (P.title && P.title.length > 24 ? 560 : 500) : 290;
  let coTop = Math.min(ey - 56, spanMin - 34) - coH;
  let above = coTop >= limit;
  if (!above) coTop = Math.min(spanMax + 40, Y1 + 30 - coH);

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.5), 1.0);
  const t0 = Math.max(0.3, land - 1.6);
  const draw = land - t0;

  const bd = backdrop(ctx, kit, { focusY: (Y0 + Y1) / 2 });
  let grid = "";
  for (let i = 0; i <= 4; i++) {
    const y = Y0 + (i / 4) * (Y1 - Y0);
    grid += `<line x1="${X0 - 20}" y1="${y.toFixed(1)}" x2="${X1 + 40}" y2="${y.toFixed(1)}" />`;
  }

  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
#${c}-svg{position:absolute;left:0;top:0;overflow:visible;}
#${c}-grid line{stroke:${kit.rgba(C.ink, 0.07)};stroke-width:2;}
${kickerCss(`#${c}-kick`, 40)}
#${c}-kick{position:absolute;left:${X0 - 14}px;right:90px;top:330px;white-space:nowrap;}
#${c}-title{position:absolute;left:${X0 - 14}px;right:90px;top:${P.kicker ? 392 : 360}px;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${fitCaption(P.title, 1700, 64, 50)}px;line-height:1.08;color:var(--ink);}
.${c}-xl{position:absolute;top:${Y1 + 70}px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;color:var(--muted);letter-spacing:.06em;white-space:nowrap;}
#${c}-co{position:absolute;left:${coLeft.toFixed(0)}px;top:${coTop.toFixed(0)}px;width:${(coRight - coLeft).toFixed(0)}px;height:${coH}px;
  border-radius:28px;padding:22px 32px;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:10px;
  background:linear-gradient(180deg, ${kit.rgba(C.ink, 0.10)}, ${kit.rgba(C.ink, 0.03)}), ${kit.rgba(C.bg, 0.78)};
  border:1.5px solid ${kit.rgba(C.accent, 0.45)};box-shadow:0 30px 70px rgba(0,0,0,.55), 0 0 40px ${kit.rgba(C.accent, 0.22)}, inset 0 1.5px 0 ${kit.rgba(C.ink, 0.12)};}
#${c}-cov{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${valSize}px;line-height:.95;color:var(--ink);white-space:nowrap;}
#${c}-chip{display:flex;align-items:center;gap:10px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:42px;line-height:1;color:var(--accent);white-space:nowrap;}
`;
  const tri = up ? "M0,16 L10,0 L20,16 Z" : "M0,0 L20,0 L10,16 Z";
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  <svg id="${c}-svg" width="1080" height="1920" viewBox="0 0 1080 1920" aria-hidden="true">
    <defs>
      <linearGradient id="${c}-ag" x1="0" y1="${Y0}" x2="0" y2="${Y1 + 40}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${C.accent}" stop-opacity=".42"/>
        <stop offset="1" stop-color="${C.accent}" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="${c}-lg" x1="${X0}" y1="0" x2="${X1}" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${C.accent}" stop-opacity=".55"/>
        <stop offset=".8" stop-color="${C.accent}"/>
        <stop offset="1" stop-color="#FFFFFF"/>
      </linearGradient>
      <filter id="${c}-bl" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
      <clipPath id="${c}-clip"><rect id="${c}-cr" x="0" y="0" width="0" height="1920"/></clipPath>
    </defs>
    <g id="${c}-grid">${grid}</g>
    <line id="${c}-base" x1="${X0 - 20}" y1="${Y1 + 40}" x2="${X1 + 40}" y2="${Y1 + 40}" stroke="${kit.rgba(C.ink, 0.35)}" stroke-width="3"/>
    <g clip-path="url(#${c}-clip)">
      <path d="${area}" fill="url(#${c}-ag)"/>
      <path d="${d}" fill="none" stroke="${C.accent}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" filter="url(#${c}-bl)" opacity=".8"/>
      <path d="${d}" fill="none" stroke="url(#${c}-lg)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.slice(0, -1).map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="7" fill="${C.bg}" stroke="${kit.rgba(C.ink, 0.6)}" stroke-width="3"/>`).join("")}
    </g>
    <line id="${c}-drop" x1="${ex.toFixed(1)}" y1="${ey.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${Y1 + 40}" stroke="${kit.rgba(C.accent, 0.7)}" stroke-width="3" stroke-dasharray="8 10" opacity="0"/>
    <circle id="${c}-ring" cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="40" fill="none" stroke="${C.accent}" stroke-width="3" opacity="0"/>
    <g id="${c}-head">
      <circle id="${c}-hg" cx="${pts[0][0].toFixed(1)}" cy="${pts[0][1].toFixed(1)}" r="30" fill="${C.accent}" opacity=".5" filter="url(#${c}-bl)"/>
      <circle id="${c}-hd" cx="${pts[0][0].toFixed(1)}" cy="${pts[0][1].toFixed(1)}" r="13" fill="#FFFFFF"/>
    </g>
  </svg>
  ${P.start_label ? `<div class="${c}-xl" id="${c}-xs" style="left:${X0 - 14}px">${kit.esc(P.start_label)}</div>` : ""}
  ${P.end_label ? `<div class="${c}-xl" id="${c}-xe" style="right:${1080 - X1 - 40}px">${kit.esc(P.end_label)}</div>` : ""}
  <div id="${c}-co">
    <div id="${c}-cov">${kit.esc(valText)}</div>
    ${showChip ? `<div id="${c}-chip"><svg width="20" height="16" viewBox="0 0 20 16"><path d="${tri}" fill="${C.accent}"/></svg>${kit.esc(chgText)}</div>` : ""}
  </div>
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  const script = `
${bd.script}
${P.kicker ? `VB.riseIn(tl, "${s}-kick", 0.02, {y:24, d:0.35});` : ""}
${P.title ? `VB.riseIn(tl, "${s}-title", 0.06, {y:30, d:0.38});` : ""}
VB.fadeIn(tl, "${s}-grid line", 0.05, {d:0.3, stagger:0.04});
tl.fromTo("${s}-base", {attr:{x2:${X0 - 20}}}, {attr:{x2:${X1 + 40}}, duration:0.5, ease:"power3.out"}, 0.08);
VB.fadeIn(tl, ".${c}-xl", 0.25, {d:0.3, stagger:0.1});
(function(){
  var S = ${JSON.stringify(smp)};
  var cr = document.querySelector("${s}-cr"), hd = document.querySelector("${s}-hd"), hg = document.querySelector("${s}-hg");
  var o = {p:0};
  function upd(){
    var f = o.p * (S.length - 1), i = Math.min(S.length - 2, Math.floor(f)), r = f - i;
    var x = S[i][0] + (S[i+1][0] - S[i][0]) * r, y = S[i][1] + (S[i+1][1] - S[i][1]) * r;
    cr.setAttribute("width", o.p > 0 ? x + 2 : 0);
    hd.setAttribute("cx", x); hd.setAttribute("cy", y); hg.setAttribute("cx", x); hg.setAttribute("cy", y);
  }
  upd();
  tl.to(o, {p:1, duration:${draw.toFixed(3)}, ease:"power1.inOut", onUpdate:upd}, ${t0.toFixed(3)});
})();
VB.fadeIn(tl, "${s}-head", ${(t0 - 0.1).toFixed(3)}, {d:0.2});
tl.fromTo("${s}-cr", {attr:{width:${(ex + 4).toFixed(1)}}}, {attr:{width:1080}, duration:0.01}, ${(land + 0.01).toFixed(3)});
tl.fromTo("${s}-ring", {opacity:0}, {opacity:1, duration:0.04}, ${land.toFixed(3)});
tl.fromTo("${s}-ring", {attr:{r:14}}, {attr:{r:70}, duration:0.6, ease:"power2.out"}, ${land.toFixed(3)});
tl.to("${s}-ring", {opacity:0, duration:0.5, ease:"power2.in"}, ${(land + 0.08).toFixed(3)});
tl.fromTo("${s}-hg", {attr:{r:30}}, {attr:{r:48}, duration:0.12, yoyo:true, repeat:1, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-drop", {opacity:0, attr:{y2:${ey.toFixed(1)}}}, {opacity:1, attr:{y2:${Y1 + 40}}, duration:0.35, ease:"power2.out"}, ${(land + 0.02).toFixed(3)});
tl.fromTo("${s}-co", {opacity:0, y:${above ? 30 : -30}, scale:0.9, transformOrigin:"right ${above ? "bottom" : "top"}"}, {opacity:1, y:0, scale:1, duration:0.32, ease:"back.out(1.8)"}, ${(land + 0.02).toFixed(3)});
${showChip ? `VB.slideIn(tl, "${s}-chip", ${(land + 0.14).toFixed(3)}, {x:30, d:0.3});` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.15).toFixed(3)}, {from:1, to:1.03, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
