// place.city_pin_map: a stylised dark dot-matrix map zooms in toward one or more cities; pins drop on the key
// word with labels; a thin targeting reticle locks onto the first city. Unknown names fall back to a defocused
// map with a centred pin and the label only.
import { makeMap, resolvePlace, mapCss, pinCss, pinMarkup, grainSvg, fmtCoord, clampBox, textW } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const land = kit.keyTime(ctx, "land_at", 0.35);
  const D = ctx.duration;

  const places = (P.cities || []).slice(0, 5).map((p) => resolvePlace(p));
  const known = places.filter((p) => p.known);
  const allUnknown = !known.length;
  const single = places.length === 1;

  const box = [[130, 700], [950, 1300]];
  const Z0 = 0.62; // start zoom (camera pulls in from Z0 to 1)
  const map = makeMap({
    points: known.map((p) => [p.lon, p.lat]), box, minSpan: single ? 9 : 8, pad: single ? 0.5 : 0.22,
    over: 1 / Z0 + 0.1, maxScale: 9000,
  });
  const ctr = [540, 1000];
  const pts = places.map((p) => (p.known ? map.project(p.lon, p.lat) : null));
  if (allUnknown) pts[0] = ctr;
  const vis = places.map((p, i) => (pts[i] ? i : -1)).filter((i) => i >= 0);
  const A = pts[vis[0]];

  // Heading: explicit title, else the single city's label.
  const head = P.title || (single ? places[0].label : "");
  const headPx = head ? Math.max(84, Math.min(170, Math.floor(920 / (head.length * 0.5)))) : 0;
  const kicker = P.kicker || (single && places[0].known ? [places[0].country].filter(Boolean).join("") : (known.length ? `${places.length} cities` : "Location"));
  const coord = single && places[0].known ? fmtCoord(places[0].lat, places[0].lon) : "";

  // Pin labels (multi-city only; a single city is named by the heading).
  const chips = [];
  if (!single || !head) {
    const taken = [];
    const ov = (r1, r2) => Math.max(0, Math.min(r1[0] + r1[2], r2[0] + r2[2]) - Math.max(r1[0], r2[0])) * Math.max(0, Math.min(r1[1] + r1[3], r2[1] + r2[3]) - Math.max(r1[1], r2[1]));
    // place bigger clusters first: order by x so neighbours alternate sides naturally
    vis.forEach((i) => {
      const p = pts[i];
      const lab = places[i].label;
      const fs = 44;
      const cw = Math.min(520, textW(lab, fs, 0.56) + 44), chh = 74;
      const cands = [
        [p[0] + 34, p[1] - chh / 2], [p[0] - 34 - cw, p[1] - chh / 2],
        [p[0] - cw / 2, p[1] - 40 - chh], [p[0] - cw / 2, p[1] + 40],
        [p[0] + 30, p[1] - chh - 30], [p[0] - cw - 30, p[1] + 30], [p[0] + 30, p[1] + 30], [p[0] - cw - 30, p[1] - chh - 30],
      ];
      let best = null;
      cands.forEach(([l0, t0], ci) => {
        const [L, T] = clampBox(l0, t0, cw, chh, kit.SAFE, 10);
        const r = [L, T, cw, chh];
        let sc = ci * 30 + Math.hypot(L - l0, T - t0);
        for (const q of taken) sc += ov(r, q) * 0.2;
        for (const j of vis) sc += ov(r, [pts[j][0] - 22, pts[j][1] - 22, 44, 44]) * 2;
        if (T < 640) sc += 2000;
        if (!best || sc < best[2]) best = [L, T, sc];
      });
      taken.push([best[0], best[1], cw, chh]);
      chips.push(`<div id="${c}-chip${i}" class="chip" style="left:${best[0].toFixed(0)}px;top:${best[1].toFixed(0)}px;font-size:${fs}px;">${kit.esc(lab)}</div>`);
    });
  }

  const pinsHtml = vis.map((i, k) => pinMarkup(`${c}-p${k}`, pts[i][0], pts[i][1], { size: single ? 1.3 : 0.85 })).join("");
  const bg = !ctx.loop;
  const css = `
${mapCss(c, kit, ctx.style, { gx: (A[0] / 10.8).toFixed(0), gy: (A[1] / 19.2).toFixed(0) })}
${pinCss(c, kit, ctx.style)}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.5)};}
${s}-cam{position:absolute;inset:0;transform-origin:${A[0].toFixed(0)}px ${A[1].toFixed(0)}px;}
${w} .vb-dots{stroke-width:4.6;}
${allUnknown ? `${s}-map{filter:blur(6px);}` : ""}
${s}-retx, ${s}-rety{position:absolute;background:${kit.rgba(pal.ink, 0.22)};}
${s}-retx{left:0;width:1080px;top:${A[1].toFixed(0)}px;height:2px;margin-top:-1px;-webkit-mask-image:linear-gradient(90deg, transparent, #000 25%, #000 75%, transparent);mask-image:linear-gradient(90deg, transparent, #000 25%, #000 75%, transparent);}
${s}-rety{top:560px;height:1000px;left:${A[0].toFixed(0)}px;width:2px;margin-left:-1px;-webkit-mask-image:linear-gradient(180deg, transparent, #000 25%, #000 75%, transparent);mask-image:linear-gradient(180deg, transparent, #000 25%, #000 75%, transparent);}
${s}-box{position:absolute;left:${(A[0] - 90).toFixed(0)}px;top:${(A[1] - 90).toFixed(0)}px;width:180px;height:180px;
  background:
   linear-gradient(${pal.ink},${pal.ink}) 0 0/28px 3px no-repeat, linear-gradient(${pal.ink},${pal.ink}) 0 0/3px 28px no-repeat,
   linear-gradient(${pal.ink},${pal.ink}) 100% 0/28px 3px no-repeat, linear-gradient(${pal.ink},${pal.ink}) 100% 0/3px 28px no-repeat,
   linear-gradient(${pal.ink},${pal.ink}) 0 100%/28px 3px no-repeat, linear-gradient(${pal.ink},${pal.ink}) 0 100%/3px 28px no-repeat,
   linear-gradient(${pal.ink},${pal.ink}) 100% 100%/28px 3px no-repeat, linear-gradient(${pal.ink},${pal.ink}) 100% 100%/3px 28px no-repeat;opacity:.7;}
${w} .chip{position:absolute;padding:12px 22px;border-radius:16px;font-family:var(--font-caption);font-weight:var(--w-caption);line-height:1.1;color:var(--ink);white-space:nowrap;
  background:${kit.rgba(pal.bg, 0.72)};border:1px solid ${kit.rgba(pal.ink, 0.18)};box-shadow:0 18px 40px rgba(0,0,0,.55);}
${s}-head{position:absolute;left:70px;right:70px;top:270px;}
${s}-kick{display:flex;align-items:center;gap:16px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);width:fit-content;}
${s}-kick i{display:block;width:14px;height:14px;border-radius:50%;background:var(--accent);box-shadow:0 0 14px var(--accent);}
${s}-title{margin-top:18px;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${headPx}px;line-height:.92;letter-spacing:.005em;text-transform:uppercase;color:var(--ink);width:fit-content;max-width:940px;text-shadow:0 10px 40px rgba(0,0,0,.6);}
${s}-coord{margin-top:20px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;color:var(--ink);opacity:.62;letter-spacing:.04em;width:fit-content;}
`;
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-mapbg"></div>` : `<div id="${c}-scrim"></div>`}
<div id="${c}-cam">
  <svg id="${c}-map" class="vb-map" viewBox="0 0 1080 1920">
    <path class="vb-grat" d="${map.graticule(5)}"/>
    <path class="vb-landfill" d="${map.land()}"/>
    <path class="vb-dots" d="${map.landDots(13)}"/>
    <path class="vb-borders" d="${map.borders()}"/>
  </svg>
</div>
<div id="${c}-retx"></div><div id="${c}-rety"></div><div id="${c}-box"></div>
<div id="${c}-pins">${pinsHtml}</div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 17) : ""}
<div id="${c}-chips">${chips.join("")}</div>
<div id="${c}-head">
  <div id="${c}-kick"><i></i><span>${kit.esc(kicker)}</span></div>
  ${head ? `<div id="${c}-title">${kit.esc(head)}</div>` : ""}
  ${coord ? `<div id="${c}-coord">${kit.esc(coord)}</div>` : ""}
</div>
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const zoomEnd = Math.max(0.5, land - 0.08);
  let pinScript = "";
  vis.forEach((i, k) => {
    const tk = land - 0.12 + k * 0.12;
    pinScript += `tl.fromTo("${s}-p${k}", {opacity:0, y:-90}, {opacity:1, y:0, duration:0.32, ease:"bounce.out"}, ${t(tk)});
tl.fromTo("${s}-p${k}-ring", {scale:0.4, opacity:1}, {scale:2.8, opacity:0, duration:0.9, ease:"power2.out"}, ${t(tk + 0.2)});
tl.fromTo("${s}-p${k}-halo", {scale:0.3, opacity:0}, {scale:1, opacity:1, duration:0.5, ease:"power2.out"}, ${t(tk + 0.15)});
${chips.length ? `tl.fromTo("${s}-chip${i}", {opacity:0, x:${pts[i][0] < 620 ? -20 : 20}}, {opacity:1, x:0, duration:0.3, ease:"power3.out"}, ${t(tk + 0.18)});` : ""}
`;
  });
  // The pins/reticle live outside the camera: they ride the same zoom with a matching transform.
  const script = `
${bg ? `VB.fadeIn(tl, "${s}-mapbg", 0, {d:0.3});` : ""}
tl.fromTo("${s}-map", {opacity:0}, {opacity:${allUnknown ? 0.45 : 1}, duration:0.5, ease:"power2.out"}, 0);
tl.fromTo("${s}-cam", {scale:${Z0}}, {scale:1, duration:${zoomEnd.toFixed(3)}, ease:"power3.inOut"}, 0);
tl.fromTo("${s}-cam", {y:0}, {y:-18, duration:${(D - zoomEnd).toFixed(3)}, ease:"none", immediateRender:false}, ${zoomEnd.toFixed(3)});
tl.fromTo("${s}-pins, ${s}-chips", {y:0}, {y:-18, duration:${(D - zoomEnd).toFixed(3)}, ease:"none"}, ${zoomEnd.toFixed(3)});
tl.fromTo("${s}-retx", {scaleX:0, opacity:0}, {scaleX:1, opacity:1, duration:0.5, ease:"power3.out"}, ${t(land - 0.45)});
tl.fromTo("${s}-rety", {scaleY:0, opacity:0}, {scaleY:1, opacity:1, duration:0.5, ease:"power3.out"}, ${t(land - 0.4)});
tl.fromTo("${s}-box", {scale:1.8, opacity:0, rotation:45}, {scale:1, opacity:0.7, rotation:0, duration:0.4, ease:"power3.out"}, ${t(land - 0.3)});
tl.fromTo("${s}-box", {scale:1}, {scale:0.86, duration:${Math.max(0.3, D - land - 0.3).toFixed(3)}, ease:"sine.inOut"}, ${t(land + 0.1)});
${pinScript}
VB.riseIn(tl, "${s}-kick", 0.05, {y:20, d:0.35});
${head ? `VB.blurPop(tl, "${s}-title", ${t(Math.min(land, 0.5) - 0.05)}, {from:1.15, d:0.3});` : ""}
${coord ? `VB.fadeIn(tl, "${s}-coord", ${t(Math.min(land, 0.5) + 0.25)}, {d:0.3});` : ""}
tl.fromTo("${s}-head", {y:0}, {y:-10, duration:${(D - 0.3).toFixed(3)}, ease:"none"}, 0.3);
${kit.exitAll(`${s}-cam, ${s}-pins, ${s}-chips, ${s}-head, ${s}-retx, ${s}-rety, ${s}-box`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
