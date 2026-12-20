// place.country_highlight: a stylised dark dot-matrix map pulls in on one country; on the key word the country
// floods with the accent (radial wipe from its centre), its dots ignite and the name lands big above.
// Unknown country names fall back to a defocused world map with the name only.
import { geoCentroid } from "d3-geo";
import { makeMap, findCountry, framingFeature, mapCss, grainSvg } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const land = kit.keyTime(ctx, "land_at", 0.35);
  const D = ctx.duration;

  const k = findCountry(P.country);
  const name = P.label || (k ? k.name.replace(/^United States of America$/, "United States") : String(P.country || ""));
  const box = [[120, 700], [960, 1330]];
  let map, f = null, frameF = null;
  if (k) {
    f = k.feature("50m");
    frameF = framingFeature(f);
    map = makeMap({ feature: frameF, box, featurePad: 0.18, over: 1.45, maxScale: 7000, res: "50m" });
  } else {
    map = makeMap({ points: [], box: [[60, 760], [1020, 1260]], over: 1.3 });
  }
  const C = k ? map.project(...geoCentroid(frameF)) : [540, 1010];
  const fx = Math.max(140, Math.min(940, C[0])), fy = Math.max(720, Math.min(1320, C[1]));

  // radius that covers the whole country from its centroid (for the flood wipe)
  const fillD = k ? map.country(f) : "";
  let R = 900;
  if (k) {
    const nums = (fillD.match(/-?\d+(\.\d+)?/g) || []).map(Number);
    let m = 0;
    for (let i = 0; i + 1 < nums.length; i += 2) m = Math.max(m, Math.hypot(nums[i] - fx, nums[i + 1] - fy));
    R = Math.min(2200, m + 30);
  }

  const tPx = Math.max(90, Math.min(190, Math.floor(950 / (Math.max(4, name.length) * 0.47))));
  const bg = !ctx.loop;
  const css = `
${mapCss(c, kit, ctx.style, { gx: (fx / 10.8).toFixed(0), gy: (fy / 19.2).toFixed(0) })}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.5)};}
${s}-cam{position:absolute;inset:0;transform-origin:${fx.toFixed(0)}px ${fy.toFixed(0)}px;}
${w} .vb-dots{stroke-width:4.6;}
${k ? "" : `${s}-map{filter:blur(5px);}`}
${s}-fill{fill:url(#${c}-fg);stroke:none;}
${s}-cdots{fill:none;stroke:${kit.rgba(pal.ink, 0.9)};stroke-width:4.8;stroke-linecap:round;opacity:.55;}
${s}-edge{fill:none;stroke:var(--accent);stroke-width:3;stroke-linejoin:round;filter:drop-shadow(0 0 8px ${pal.accent}) drop-shadow(0 0 26px ${kit.rgba(pal.accent, 0.7)});}
${s}-glow{position:absolute;left:${(fx - 420).toFixed(0)}px;top:${(fy - 420).toFixed(0)}px;width:840px;height:840px;border-radius:50%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.35)}, transparent);filter:blur(10px);}
${s}-head{position:absolute;left:70px;right:70px;top:282px;}
${s}-kick{display:flex;align-items:center;gap:16px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);width:fit-content;}
${s}-kick i{display:block;width:14px;height:14px;border-radius:50%;background:var(--accent);box-shadow:0 0 14px var(--accent);}
${s}-title{margin-top:18px;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${tPx}px;line-height:.9;text-transform:uppercase;color:var(--ink);width:fit-content;max-width:940px;text-shadow:0 12px 50px rgba(0,0,0,.7);}
${s}-sub{margin-top:22px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:52px;line-height:1.1;color:var(--ink);opacity:.82;width:fit-content;max-width:900px;}
`;
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-mapbg"></div>` : `<div id="${c}-scrim"></div>`}
<div id="${c}-cam">
  <svg id="${c}-map" class="vb-map" viewBox="0 0 1080 1920">
    <defs>
      <radialGradient id="${c}-fg" gradientUnits="userSpaceOnUse" cx="${fx.toFixed(0)}" cy="${fy.toFixed(0)}" r="${R.toFixed(0)}">
        <stop offset="0" stop-color="${kit.rgba(pal.accent, 0.62)}"/><stop offset="1" stop-color="${kit.rgba(pal.accent, 0.26)}"/>
      </radialGradient>
      ${k ? `<clipPath id="${c}-wipe"><circle id="${c}-wc" cx="${fx.toFixed(0)}" cy="${fy.toFixed(0)}" r="0"/></clipPath>` : ""}
    </defs>
    <path class="vb-grat" d="${map.graticule(k ? 5 : 15)}"/>
    <path class="vb-landfill" d="${map.land()}"/>
    <path class="vb-dots" d="${map.landDots(13)}"/>
    <path class="vb-borders" d="${map.borders()}"/>
    ${k ? `<g clip-path="url(#${c}-wipe)"><path id="${c}-fill" d="${fillD}"/><path id="${c}-cdots" d="${map.featureDots(f, 13)}"/></g>
    <path id="${c}-edge" d="${map.country(frameF)}"/>` : ""}
  </svg>
  ${k ? `<div id="${c}-glow"></div>` : ""}
</div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 23) : ""}
<div id="${c}-head">
  <div id="${c}-kick"><i></i><span>${kit.esc(P.kicker || "Country")}</span></div>
  <div id="${c}-title">${kit.esc(name)}</div>
  ${P.sublabel ? `<div id="${c}-sub">${kit.esc(P.sublabel)}</div>` : ""}
</div>
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const script = `
${bg ? `VB.fadeIn(tl, "${s}-mapbg", 0, {d:0.3});` : ""}
tl.fromTo("${s}-map", {opacity:0}, {opacity:${k ? 1 : 0.5}, duration:0.45, ease:"power2.out"}, 0);
tl.fromTo("${s}-cam", {scale:0.72}, {scale:1, duration:${Math.max(0.5, land).toFixed(3)}, ease:"power3.inOut"}, 0);
tl.fromTo("${s}-cam", {y:0}, {y:-16, duration:${Math.max(0.2, D - land).toFixed(3)}, ease:"none", immediateRender:false}, ${t(land)});
${k ? `tl.fromTo("${s}-edge", {opacity:0}, {opacity:1, duration:0.3, ease:"power2.out"}, ${t(land - 0.35)});
tl.fromTo("${s}-wc", {attr:{r:0}}, {attr:{r:${R.toFixed(0)}}, duration:0.55, ease:"power2.out", immediateRender:false}, ${t(land - 0.08)});
tl.fromTo("${s}-glow", {opacity:0, scale:0.5}, {opacity:1, scale:1, duration:0.6, ease:"power2.out"}, ${t(land)});
tl.fromTo("${s}-glow", {scale:1}, {scale:1.1, duration:${Math.max(0.3, D - land - 0.6).toFixed(3)}, ease:"sine.inOut", immediateRender:false}, ${t(land + 0.6)});
tl.fromTo("${s}-cdots", {opacity:0.2}, {opacity:0.75, duration:0.18, yoyo:true, repeat:1, ease:"power2.out"}, ${t(land + 0.3)});` : ""}
VB.riseIn(tl, "${s}-kick", 0.05, {y:20, d:0.35});
VB.slam(tl, "${s}-title", ${t(land - 0.16)}, {from:1.6, d:0.16});
${P.sublabel ? `VB.riseIn(tl, "${s}-sub", ${t(land + 0.15)}, {y:30, d:0.35});` : ""}
tl.fromTo("${s}-head", {y:0}, {y:-10, duration:${Math.max(0.2, D - land).toFixed(3)}, ease:"none"}, ${t(land)});
${kit.exitAll(`${s}-cam, ${s}-head`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
