// chapter.dark_map_pins: the list as pins on a dark dot-matrix map. Every item is a city pin joined by a faint
// route; each return the camera leans toward the next pin, its route segment draws in the accent and it pops
// with its label. Unknown places never crash: the active one gets a centred pin, the others are skipped.
import { labels, activeIdx, pad2, fitFont } from "../_shared.mjs";
import { makeMap, resolvePlace, mapCss, pinCss, pinMarkup, grainSvg, fmtCoord, clampBox, textW } from "../../place/_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const raw = (P.items || []).slice(0, 7);
  const names = labels(raw);
  const n = raw.length;
  const ai = activeIdx(P, n);
  const land = kit.keyTime(ctx, "land_at", 0.3);
  const D = ctx.duration;

  const places = raw.map((it) => resolvePlace(it));
  const known = places.filter((p) => p.known);
  const unknownActive = !places[ai].known;

  // Spread of the known pins decides flat map vs globe.
  const lons = known.map((p) => p.lon), lats = known.map((p) => p.lat);
  const mLon = known.length ? Math.atan2(lons.reduce((q, l) => q + Math.sin(l * Math.PI / 180), 0), lons.reduce((q, l) => q + Math.cos(l * Math.PI / 180), 0)) * 180 / Math.PI : 20;
  const rel = lons.map((l) => ((l - mLon + 540) % 360) - 180);
  const lonSpan = rel.length ? Math.max(...rel) - Math.min(...rel) : 0;
  const latSpan = lats.length ? Math.max(...lats) - Math.min(...lats) : 0;
  const globe = lonSpan > 95 || latSpan > 70;
  const focus = unknownActive ? { lon: mLon, lat: lats.length ? lats.reduce((q, l) => q + l, 0) / lats.length : 20 } : places[ai];
  const box = [[110, 540], [970, 1320]];
  const map = globe
    ? makeMap({ globe: { rotate: [-focus.lon, -Math.max(-50, Math.min(50, focus.lat - 12))], radius: 500, center: [540, 960] }, over: 1.3 })
    : makeMap({ points: known.map((p) => [p.lon, p.lat]), box, minSpan: 18, pad: 0.28, over: 1.5 });
  const cx = 540, cy = 900;
  const xy = places.map((p) => (p.known && map.visible(p.lon, p.lat) ? map.project(p.lon, p.lat) : null));
  if (unknownActive) xy[ai] = [cx, cy];
  const A = xy[ai];

  // Route through pins in list order (flat: gentle arcs; globe: great circles clipped at the limb).
  let route = "", lit = null, litPts = [];
  let prev = -1;
  for (let i = 0; i < n; i++) {
    if (!places[i].known) continue;
    if (prev >= 0) {
      let d, len;
      if (globe) {
        d = map.line(places[prev], places[i]);
        const ar = map.arc(places[prev], places[i], 48, 0);
        len = ar.len;
        if (i === ai) litPts = ar.pts.filter((q, k) => k % 6 === 3);
      } else if (xy[prev] && xy[i]) {
        const a2 = xy[prev], b2 = xy[i];
        const mx = (a2[0] + b2[0]) / 2, my = (a2[1] + b2[1]) / 2;
        const dx = b2[0] - a2[0], dy = b2[1] - a2[1], L = Math.hypot(dx, dy) || 1;
        const qx = mx - (dy / L) * L * 0.18, qy = my + (dx / L) * L * 0.18 * (dx > 0 ? -1 : 1);
        d = `M${a2[0].toFixed(1)} ${a2[1].toFixed(1)}Q${qx.toFixed(1)} ${qy.toFixed(1)} ${b2[0].toFixed(1)} ${b2[1].toFixed(1)}`;
        len = L * 1.08;
        if (i === ai) litPts = [0.2, 0.35, 0.5, 0.65, 0.8].map((u) => [(1 - u) ** 2 * a2[0] + 2 * u * (1 - u) * qx + u * u * b2[0], (1 - u) ** 2 * a2[1] + 2 * u * (1 - u) * qy + u * u * b2[1]]);
      }
      if (d) {
        if (i === ai && xy[prev]) lit = { d, len };
        if (!unknownActive) route += `<path class="rt ${i <= ai ? "done" : "todo"}" d="${d}"/>`;
      }
    }
    prev = i;
  }

  const pins = unknownActive ? "" : xy.map((p, i) => (p && i !== ai ? pinMarkup(`${c}-p${i}`, p[0], p[1], { size: 0.5, dim: true }) : "")).join("");
  const activePin = pinMarkup(`${c}-pa`, A[0], A[1], { size: 1.5 });

  // Label card next to the active pin.
  const lab = names[ai] || places[ai].label || "";
  const fs = fitFont(lab, 600, 76, 44, 0.54);
  const coord = places[ai].known ? fmtCoord(places[ai].lat, places[ai].lon) : "";
  const cw = Math.min(680, Math.max(textW(lab, fs, 0.54), coord ? textW(coord, 40, 0.62) : 0, 200) + 64);
  const chh = fs * 1.05 + (coord ? 62 : 0) + 56;
  // camera: lean toward the active pin (pan a third of the way to centre) and push in around it
  const px = (540 - A[0]) * 0.3, py = (900 - A[1]) * 0.3;
  const Z = 1.12;
  const F = [A[0] + px, A[1] + py];
  const others = xy.map((p, i) => (p && i !== ai ? [A[0] + (p[0] - A[0]) * Z + px, A[1] + (p[1] - A[1]) * Z + py] : null)).filter(Boolean);
  const cands = [[F[0] - cw / 2, F[1] - 120 - chh], [F[0] - cw / 2, F[1] + 110], [F[0] - cw - 70, F[1] - chh / 2], [F[0] + 70, F[1] - chh / 2]];
  let best = null;
  for (const [l0, t0] of cands) {
    const [L1, T1] = clampBox(l0, t0, cw, chh, kit.SAFE, 12);
    const cover = (x, y, m) => x > L1 - m && x < L1 + cw + m && y > T1 - m && y < T1 + chh + m;
    let score = Math.hypot(L1 - l0, T1 - t0) * 0.5;
    if (cover(F[0], F[1], 50)) score += 5000;
    for (const o of others) if (cover(o[0], o[1], 40)) score += 400;
    for (const q of litPts) if (cover(A[0] + (q[0] - A[0]) * Z + px, A[1] + (q[1] - A[1]) * Z + py, 10)) score += 120;
    if (T1 < 470) score += 300;
    if (!best || score < best[2]) best = [L1, T1, score];
  }
  const [L0, T0] = best;
  const above = T0 + chh / 2 < F[1];

  const R2 = 500 * 500;
  const dots = globe ? map.landDots(12, (x, y) => (x - 540) ** 2 + (y - 960) ** 2 < R2 * 0.72) : map.landDots(13);
  const dotsRim = globe ? map.landDots(12, (x, y) => (x - 540) ** 2 + (y - 960) ** 2 >= R2 * 0.72) : "";
  const bg = !ctx.loop;
  const css = `
${mapCss(c, kit, ctx.style, { gx: (A[0] / 10.8).toFixed(0), gy: (A[1] / 19.2).toFixed(0) })}
${pinCss(c, kit, ctx.style)}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.55)};}
${s}-cam{position:absolute;inset:0;transform-origin:${A[0].toFixed(0)}px ${A[1].toFixed(0)}px;}
${w} .vb-dots{stroke-width:4.4;}
${w} .vb-dots.rim{stroke:${kit.rgba(pal.ink, 0.11)};stroke-width:3.6;}
${unknownActive ? `${s}-map{filter:blur(5px);}` : ""}
${w} .rt{fill:none;stroke-width:3;stroke-linecap:round;}
${w} .rt.done{stroke:${kit.rgba(pal.ink, 0.42)};stroke-dasharray:2 10;}
${w} .rt.todo{stroke:${kit.rgba(pal.ink, 0.18)};stroke-dasharray:2 10;}
${s}-lit{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round;filter:drop-shadow(0 0 8px ${pal.accent}) drop-shadow(0 0 22px ${kit.rgba(pal.accent, 0.6)});}
${s}-card{position:absolute;left:${L0.toFixed(0)}px;top:${T0.toFixed(0)}px;width:${cw.toFixed(0)}px;padding:26px 32px 30px;border-radius:22px;
  background:linear-gradient(160deg, ${kit.rgba(pal.ink, 0.10)}, ${kit.rgba(pal.ink, 0.03)});border:1px solid ${kit.rgba(pal.ink, 0.16)};
  box-shadow:0 30px 70px rgba(0,0,0,.6), inset 0 1px 0 ${kit.rgba(pal.ink, 0.18)};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);}
${s}-cidx{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;letter-spacing:.1em;color:var(--accent);margin-bottom:12px;width:fit-content;}
${s}-cname{font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${fs}px;line-height:1.02;letter-spacing:-.015em;color:var(--ink);width:fit-content;}
${s}-ccoord{margin-top:14px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;color:var(--muted);letter-spacing:.02em;width:fit-content;white-space:nowrap;}
${s}-head{position:absolute;left:90px;right:90px;bottom:${1920 - 380}px;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding-bottom:20px;border-bottom:2px solid ${kit.rgba(pal.ink, 0.14)};}
${s}-kick{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1.18;letter-spacing:.12em;color:var(--ink);opacity:.86;text-transform:uppercase;max-width:640px;}
${s}-count{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;letter-spacing:.08em;color:var(--muted);white-space:nowrap;}
${s}-count b{color:var(--ink);font-weight:var(--w-label);}
${s}-prog{position:absolute;left:90px;right:90px;top:1408px;display:flex;gap:10px;}
${s}-prog i{flex:1;height:6px;border-radius:3px;background:${kit.rgba(pal.ink, 0.14)};}
${s}-prog i.d{background:${kit.rgba(pal.ink, 0.5)};}
${s}-prog i.a{background:var(--accent);box-shadow:0 0 16px var(--accent);}
`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-mapbg"></div>` : `<div id="${c}-scrim"></div>`}
<div id="${c}-cam">
  <svg id="${c}-map" class="vb-map" viewBox="0 0 1080 1920">
    ${globe ? `<defs><radialGradient id="${c}-sph" cx="42%" cy="36%" r="70%"><stop offset="0" stop-color="${kit.rgba(pal.ink, 0.10)}"/><stop offset=".7" stop-color="${kit.rgba(pal.ink, 0.03)}"/><stop offset="1" stop-color="${kit.rgba(pal.bg, 0.0)}"/></radialGradient></defs>
    <circle cx="540" cy="960" r="530" fill="none" stroke="${kit.rgba(pal.accent, 0.10)}" stroke-width="40" style="filter:blur(24px)"/>
    <path d="${map.sphere()}" fill="url(#${c}-sph)" stroke="${kit.rgba(pal.ink, 0.22)}" stroke-width="2"/>` : ""}
    <path class="vb-grat" d="${map.graticule(globe ? 15 : 10)}"/>
    <path class="vb-landfill" d="${map.land()}"/>
    <path class="vb-dots" d="${dots}"/>
    ${dotsRim ? `<path class="vb-dots rim" d="${dotsRim}"/>` : ""}
    <path class="vb-borders" d="${map.borders()}"/>
    <g id="${c}-route">${route}</g>
    ${lit ? `<path id="${c}-lit" d="${lit.d}" style="stroke-dasharray:${lit.len.toFixed(1)};stroke-dashoffset:${lit.len.toFixed(1)}"/>` : ""}
  </svg>
  <div id="${c}-pins">${pins}</div>
  ${activePin}
</div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 13) : ""}
<div id="${c}-cardw" style="position:absolute;inset:0;"><div id="${c}-card">
  <div id="${c}-cidx">${pad2(ai + 1)} / ${pad2(n)}</div>
  <div id="${c}-cname">${kit.esc(lab)}</div>
  ${coord ? `<div id="${c}-ccoord">${kit.esc(coord)}</div>` : ""}
</div></div>
<div id="${c}-head">
  <div id="${c}-kick">${kit.esc(P.title || "On the map")}</div>
  <div id="${c}-count"><b>${pad2(ai + 1)}</b> / ${pad2(n)}</div>
</div>
<div id="${c}-prog">${Array.from({ length: n }, (_, i) => `<i class="${i < ai ? "d" : i === ai ? "a" : ""}"></i>`).join("")}</div>
</div>`;
  const hold = Math.max(0.3, D - land - 0.3);
  const camD = (D - 0.15).toFixed(3);
  const script = `
${bg ? `VB.fadeIn(tl, "${s}-mapbg", 0, {d:0.3});` : ""}
tl.fromTo("${s}-map", {opacity:0}, {opacity:${unknownActive ? 0.45 : 1}, duration:0.45, ease:"power2.out"}, 0);
tl.fromTo("${s}-cam", {scale:1.02, x:0, y:0}, {scale:${Z}, x:${px.toFixed(1)}, y:${py.toFixed(1)}, duration:${camD}, ease:"power2.inOut"}, 0);
${pins ? "" : "//"}tl.fromTo("${w} .vb-pin.dim", {opacity:0, scale:0.3}, {opacity:1, scale:1, duration:0.3, ease:"back.out(2)", stagger:0.04}, 0.12);
VB.riseIn(tl, "${s}-head", 0.06, {y:20, d:0.35});
tl.fromTo("${s}-prog i", {opacity:0, scaleX:0}, {opacity:1, scaleX:1, duration:0.3, ease:"power3.out", stagger:0.03}, 0.1);
${lit ? `tl.fromTo("${s}-lit", {strokeDashoffset:${lit.len.toFixed(1)}}, {strokeDashoffset:0, duration:0.5, ease:"power2.inOut"}, ${t(land - 0.5)});` : ""}
tl.fromTo("${s}-pa", {opacity:0, y:-60}, {opacity:1, y:0, duration:0.3, ease:"bounce.out"}, ${t(land - 0.12)});
tl.fromTo("${s}-pa-halo", {scale:0.2, opacity:0}, {scale:1, opacity:1, duration:0.45, ease:"power2.out"}, ${t(land)});
tl.fromTo("${s}-pa-halo", {scale:1}, {scale:1.15, duration:${(hold / 2).toFixed(3)}, yoyo:true, repeat:1, ease:"sine.inOut"}, ${t(land + 0.45)});
tl.fromTo("${s}-pa-ring", {scale:0.4, opacity:1}, {scale:2.6, opacity:0, duration:0.9, ease:"power2.out"}, ${t(land)});
tl.fromTo("${s}-card", {opacity:0, y:${above ? 30 : -30}, scale:0.92, filter:"blur(12px)"}, {opacity:1, y:0, scale:1, filter:"blur(0px)", duration:0.36, ease:"power3.out"}, ${t(land + 0.04)});
tl.fromTo("${s}-cardw", {x:${(-px).toFixed(1)}, y:${(-py).toFixed(1)}}, {x:0, y:0, duration:${camD}, ease:"power2.inOut"}, 0);
${kit.exitAll(`${s}-cam, ${s}-card, ${s}-head, ${s}-prog`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
