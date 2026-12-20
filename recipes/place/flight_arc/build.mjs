// place.flight_arc: two cities on a dark dot-matrix map (or a globe for long hauls); a curved flight arc draws
// from origin to destination with a plane riding its tip; the destination pin lands on the key word and the
// great-circle distance counts up. Plane position is a pure function of time (seek-safe property setter).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeMap, resolvePlace, mapCss, pinCss, pinMarkup, grainSvg, distanceKm, placeChip, textW } from "../_shared.mjs";
import { geoInterpolate } from "d3-geo";

const HERE = dirname(fileURLToPath(import.meta.url));

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const D = ctx.duration;
  const land = Math.max(kit.keyTime(ctx, "land_at", 0.6), Math.min(0.9, D * 0.5));

  let a = resolvePlace(P.from), b = resolvePlace(P.to);
  const both = a.known && b.known;
  // Unknown ends: place them on a generic stylised hop so the scene still reads (labels stay true).
  const syn = !both;
  if (!a.known && b.known) a = { ...a, lat: b.lat - 4, lon: b.lon - 14 };
  else if (a.known && !b.known) b = { ...b, lat: a.lat + 4, lon: a.lon + 14 };
  else if (!both) { a = { ...a, lat: 20, lon: 0 }; b = { ...b, lat: 30, lon: 30 }; }

  const km = both ? distanceKm(a, b) : 0;
  const longHaul = km > 7000;
  const [mLon, mLat] = geoInterpolate([a.lon, a.lat], [b.lon, b.lat])(0.5);
  const GR = km > 11000 ? 430 : 480;
  const map = longHaul
    ? makeMap({ globe: { rotate: [-mLon, -Math.max(-50, Math.min(50, mLat - 6))], radius: GR, center: [540, 980] }, over: 1.25 })
    : makeMap({ points: [[a.lon, a.lat], [b.lon, b.lat]], box: [[150, 720], [930, 1300]], minSpan: 10, pad: 0.22, over: 1.35 });
  const arc = map.arc(a, b, 90, longHaul ? 0.05 : 0.22);
  const A = arc.pts[0], B = arc.pts[arc.pts.length - 1];

  // plane icon (Lucide, ISC) inlined at build time; its nose points to the upper right (-45deg)
  let plane = readFileSync(join(HERE, "..", "..", "..", "assets", "icons", "lucide", "plane.svg"), "utf8").replace(/<!--.*?-->/s, "");
  plane = plane.replace(/class="[^"]*"/, `id="${c}-planeico"`).replace(/width="24"/, 'width="64"').replace(/height="24"/, 'height="64"').replace(/stroke-width="2"/, 'stroke-width="1.6"');

  // labels
  const kmTxt = both ? Math.round(km / 10) * 10 : 0;
  const taken = [];
  const Zm = 1.04, sz = (v, o) => o + (v - o) / Zm;
  const SAFE2 = { top: sz(220, 980), bottom: sz(1470, 980), left: sz(35, 540), right: sz(1045, 540), railX: sz(980, 540), railY: sz(1155, 980) };
  const arcAvoid = arc.pts.filter((q, k) => k % 6 === 0);
  const endChip = (id, p, lab, sub) => {
    const fs = 48;
    const cw = Math.min(560, Math.max(textW(lab, fs, 0.56), sub ? textW(sub, 40, 0.62) : 0) + 48);
    const chh = 64 + (sub ? 50 : 0) + 8;
    const [L, T] = placeChip(p, cw, chh, SAFE2, { avoid: [A, B, ...arcAvoid], taken, minTop: 600 });
    taken.push([L, T, cw, chh]);
    return `<div id="${id}" class="chip" style="left:${L.toFixed(0)}px;top:${T.toFixed(0)}px;"><div class="cn" style="font-size:${fs}px">${kit.esc(lab)}</div>${sub ? `<div class="cs">${kit.esc(sub)}</div>` : ""}</div>`;
  };
  const aSub = a.known && a.country && a.country !== a.label ? a.country : "";
  const bSub = b.known && b.country && b.country !== b.label ? b.country : "";

  const headFrom = P.from_label || a.label, headTo = P.to_label || b.label;
  const hfs = Math.max(56, Math.min(96, Math.floor(880 / (Math.max(headFrom.length, headTo.length) * 0.5))));
  const bg = !ctx.loop;
  const css = `
${mapCss(c, kit, ctx.style, { gx: 50, gy: 55 })}
${pinCss(c, kit, ctx.style)}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.5)};}
${s}-cam{position:absolute;inset:0;transform-origin:540px 980px;}
${w} .vb-dots{stroke-width:4.4;}
${syn ? `${s}-geo{filter:blur(5px);opacity:.5;}` : ""}
${s}-trail{fill:none;stroke:${kit.rgba(pal.ink, 0.16)};stroke-width:3;stroke-dasharray:2 12;stroke-linecap:round;}
${s}-arc{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round;filter:drop-shadow(0 0 8px ${pal.accent}) drop-shadow(0 0 22px ${kit.rgba(pal.accent, 0.55)});}
${s}-plane{position:absolute;left:0;top:0;width:64px;height:64px;margin:-32px 0 0 -32px;color:${pal.ink};filter:drop-shadow(0 0 10px ${kit.rgba(pal.ink, 0.6)}) drop-shadow(0 6px 10px rgba(0,0,0,.6));}
${s}-plane svg{display:block;fill:${kit.rgba(pal.ink, 0.95)};}
${s}-shadow{position:absolute;left:0;top:0;width:90px;height:90px;margin:-45px 0 0 -45px;border-radius:50%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.55)}, transparent);}
${w} .chip{position:absolute;padding:14px 24px 16px;border-radius:18px;background:${kit.rgba(pal.bg, 0.74)};border:1px solid ${kit.rgba(pal.ink, 0.16)};box-shadow:0 18px 44px rgba(0,0,0,.55);}
${w} .cn{font-family:var(--font-caption);font-weight:var(--w-caption);line-height:1.05;color:var(--ink);white-space:nowrap;}
${w} .cs{margin-top:8px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;color:var(--muted);white-space:nowrap;}
${s}-head{position:absolute;left:70px;right:70px;top:262px;}
${s}-kick{display:flex;align-items:center;gap:16px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);width:fit-content;}
${s}-kick i{display:block;width:14px;height:14px;border-radius:50%;background:var(--accent);box-shadow:0 0 14px var(--accent);}
${s}-route{margin-top:16px;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${hfs}px;line-height:.98;text-transform:uppercase;color:var(--ink);}
${s}-route div{width:fit-content;max-width:940px;}
${s}-route .to{display:flex;align-items:center;gap:22px;}
${s}-route .ar{color:var(--accent);font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${Math.round(hfs * 0.7)}px;}
${s}-dist{position:absolute;left:70px;top:1330px;display:flex;align-items:baseline;gap:18px;}
${s}-km{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:96px;line-height:1;color:var(--ink);letter-spacing:.01em;width:fit-content;}
${s}-kmu{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;color:var(--muted);letter-spacing:.1em;width:fit-content;}
`;
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-mapbg"></div>` : `<div id="${c}-scrim"></div>`}
<div id="${c}-cam">
  <svg id="${c}-geo" class="vb-map" viewBox="0 0 1080 1920">
    ${longHaul ? `<circle cx="540" cy="980" r="${GR + 30}" fill="none" stroke="${kit.rgba(pal.accent, 0.10)}" stroke-width="40" style="filter:blur(24px)"/><path d="${map.sphere()}" fill="${kit.rgba(pal.ink, 0.035)}" stroke="${kit.rgba(pal.ink, 0.22)}" stroke-width="2"/>` : ""}
    <path class="vb-grat" d="${map.graticule(longHaul ? 15 : 5)}"/>
    <path class="vb-landfill" d="${map.land()}"/>
    <path class="vb-dots" d="${map.landDots(13)}"/>
    <path class="vb-borders" d="${map.borders()}"/>
  </svg>
  <svg class="vb-map" viewBox="0 0 1080 1920">
    <path id="${c}-trail" d="${arc.d}"/>
    <path id="${c}-arc" d="${arc.d}" style="stroke-dasharray:${arc.len.toFixed(1)};stroke-dashoffset:${arc.len.toFixed(1)}"/>
  </svg>
  ${pinMarkup(`${c}-pA`, A[0], A[1], { size: 0.8, dim: true })}
  ${pinMarkup(`${c}-pB`, B[0], B[1], { size: 1.3 })}
  <div id="${c}-shadow"></div>
  <div id="${c}-plane">${plane}</div>
  ${endChip(`${c}-cA`, A, a.label, aSub)}
  ${endChip(`${c}-cB`, B, b.label, bSub)}
</div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 19) : ""}
<div id="${c}-head">
  <div id="${c}-kick"><i></i><span>${kit.esc(P.kicker || "Flight path")}</span></div>
  <div id="${c}-route"><div>${kit.esc(headFrom)}</div><div class="to"><span class="ar">&#8594;</span><span>${kit.esc(headTo)}</span></div></div>
</div>
${both ? `<div id="${c}-dist"><div id="${c}-km">0</div><div id="${c}-kmu">KM</div></div>` : ""}
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const t0 = 0.3, fly = Math.max(0.5, land - t0);
  // arc polyline -> cumulative length table for the plane driver
  const pts = arc.pts.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]);
  const script = `
var PTS = ${JSON.stringify(pts)};
var CUM = [0]; for (var i = 1; i < PTS.length; i++) CUM.push(CUM[i-1] + Math.hypot(PTS[i][0]-PTS[i-1][0], PTS[i][1]-PTS[i-1][1]));
var TOT = CUM[CUM.length-1];
var plane = document.getElementById("${c}-plane"), shadow = document.getElementById("${c}-shadow"), kmEl = document.getElementById("${c}-km");
function at(u) {
  var d = Math.max(0, Math.min(1, u)) * TOT, k = 1;
  while (k < CUM.length - 1 && CUM[k] < d) k++;
  var f = (d - CUM[k-1]) / Math.max(1e-6, CUM[k] - CUM[k-1]);
  var x = PTS[k-1][0] + (PTS[k][0]-PTS[k-1][0]) * f, y = PTS[k-1][1] + (PTS[k][1]-PTS[k-1][1]) * f;
  var ang = Math.atan2(PTS[k][1]-PTS[k-1][1], PTS[k][0]-PTS[k-1][0]) * 180 / Math.PI;
  return [x, y, ang];
}
function paint(u) {
  var p = at(u);
  var sc = 0.75 + 0.5 * Math.sin(Math.PI * Math.max(0, Math.min(1, u)));
  plane.style.transform = "translate(" + p[0].toFixed(1) + "px," + p[1].toFixed(1) + "px) rotate(" + (p[2] + 45).toFixed(1) + "deg) scale(" + sc.toFixed(3) + ")";
  shadow.style.transform = "translate(" + p[0].toFixed(1) + "px," + p[1].toFixed(1) + "px) scale(" + sc.toFixed(3) + ")";
  plane.style.opacity = (u <= 0.001 || u >= 0.999) ? "0" : "1";
  shadow.style.opacity = plane.style.opacity;
  if (kmEl) kmEl.textContent = String(Math.round(${kmTxt} * Math.max(0, Math.min(1, u)) / 10) * 10).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");
}
var drvU = 0, drv = {};
Object.defineProperty(drv, "u", { configurable: true, get: function () { return drvU; }, set: function (v) { drvU = v; paint(v); } });
paint(0);
tl.fromTo(drv, {u:0}, {u:1, duration:${fly.toFixed(3)}, ease:"power1.inOut"}, ${t0});
tl.fromTo("${s}-arc", {strokeDashoffset:${arc.len.toFixed(1)}}, {strokeDashoffset:0, duration:${fly.toFixed(3)}, ease:"power1.inOut"}, ${t0});
${bg ? `VB.fadeIn(tl, "${s}-mapbg", 0, {d:0.3});` : ""}
tl.fromTo("${s}-geo", {opacity:0}, {opacity:${syn ? 0.5 : 1}, duration:0.5, ease:"power2.out"}, 0);
tl.fromTo("${s}-cam", {scale:0.92}, {scale:1.04, duration:${(D - 0.1).toFixed(3)}, ease:"power2.out"}, 0);
VB.fadeIn(tl, "${s}-trail", 0.15, {d:0.4});
tl.fromTo("${s}-pA", {opacity:0, scale:0.3}, {opacity:1, scale:1, duration:0.3, ease:"back.out(2)"}, 0.12);
tl.fromTo("${s}-cA", {opacity:0, y:14}, {opacity:1, y:0, duration:0.3, ease:"power3.out"}, 0.18);
tl.fromTo("${s}-pB", {opacity:0, y:-80}, {opacity:1, y:0, duration:0.32, ease:"bounce.out"}, ${t(land - 0.06)});
tl.fromTo("${s}-pB-ring", {scale:0.4, opacity:1}, {scale:2.8, opacity:0, duration:0.9, ease:"power2.out"}, ${t(land + 0.1)});
tl.fromTo("${s}-pB-halo", {scale:0.3, opacity:0}, {scale:1, opacity:1, duration:0.5, ease:"power2.out"}, ${t(land + 0.05)});
tl.fromTo("${s}-cB", {opacity:0, y:14, filter:"blur(8px)"}, {opacity:1, y:0, filter:"blur(0px)", duration:0.32, ease:"power3.out"}, ${t(land + 0.08)});
VB.riseIn(tl, "${s}-kick", 0.05, {y:20, d:0.35});
VB.riseIn(tl, "${s}-route div", 0.1, {y:40, d:0.4, stagger:0.08});
${both ? `VB.riseIn(tl, "${s}-dist", ${t0}, {y:30, d:0.4}); VB.pulse(tl, "${s}-km", ${t(land)}, {to:1.08, d:0.4});` : ""}
${kit.exitAll(`${s}-cam, ${s}-head${both ? `, ${s}-dist` : ""}`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
