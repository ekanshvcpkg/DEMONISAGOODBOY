// place.skyline_svg: a procedural night skyline (seeded by the city name) in three parallax layers with lit
// windows, blinking roof beacons and drifting haze; the location label slams in on the key word.
// Stylised on purpose: silhouettes, never a real-photo pretence.
import { resolvePlace, fmtCoord, grainSvg, hash } from "../_shared.mjs";

function layer(rnd, o) {
  // Returns {sil, win, acc, beacons} SVG path strings for one skyline band.
  let x = o.x0, sil = `M${o.x0} 1920`, win = "", acc = "", beacons = [];
  while (x < o.x1) {
    const bw = o.wMin + rnd() * (o.wMax - o.wMin);
    const tall = rnd() < o.towerP;
    const h = (tall ? o.hMax * (0.75 + rnd() * 0.25) : o.hMin + rnd() * (o.hMax - o.hMin) * 0.6);
    const top = o.base - h;
    const style = rnd();
    // silhouette with occasional stepped crown / spire
    sil += `L${x.toFixed(0)} ${o.base}L${x.toFixed(0)} ${top.toFixed(0)}`;
    if (tall && style < 0.35) {
      const sw = bw * 0.55, sx = x + (bw - sw) / 2, sh = h * 0.08;
      sil += `L${sx.toFixed(0)} ${top.toFixed(0)}L${sx.toFixed(0)} ${(top - sh).toFixed(0)}L${(sx + sw).toFixed(0)} ${(top - sh).toFixed(0)}L${(sx + sw).toFixed(0)} ${top.toFixed(0)}`;
      if (style < 0.18) {
        const mx = x + bw / 2;
        sil += `L${(mx + 3).toFixed(0)} ${top.toFixed(0)}`;
        sil += `L${(mx + 3).toFixed(0)} ${(top - sh - h * 0.12).toFixed(0)}L${(mx - 3).toFixed(0)} ${(top - sh - h * 0.12).toFixed(0)}L${(mx - 3).toFixed(0)} ${top.toFixed(0)}`;
        beacons.push([mx, top - sh - h * 0.12]);
      }
    } else if (style > 0.8) {
      sil += `L${(x + bw * 0.5).toFixed(0)} ${(top - bw * 0.25).toFixed(0)}`;
    } else if (tall) {
      beacons.push([x + bw / 2, top - 6]);
    }
    sil += `L${(x + bw).toFixed(0)} ${top.toFixed(0)}L${(x + bw).toFixed(0)} ${o.base}`;
    // windows
    if (o.win) {
      const cols = Math.max(2, Math.floor((bw - 10) / o.win.pitchX));
      const rows = Math.floor((h - 20) / o.win.pitchY);
      const ox = x + (bw - cols * o.win.pitchX) / 2 + 2;
      const density = 0.12 + rnd() * 0.3;
      for (let r = 0; r < rows; r++) {
        const rowLit = rnd() < 0.85;
        for (let k = 0; k < cols; k++) {
          if (!rowLit || rnd() > density) continue;
          const wx = ox + k * o.win.pitchX, wy = top + 14 + r * o.win.pitchY;
          const seg = `M${wx.toFixed(0)} ${wy.toFixed(0)}h${o.win.w}v${o.win.h}h-${o.win.w}z`;
          if (rnd() < 0.035) acc += seg; else win += seg;
        }
      }
    }
    x += bw + (rnd() < 0.3 ? 4 + rnd() * 18 : 0);
  }
  sil += `L${x.toFixed(0)} 1920Z`;
  return { sil, win, acc, beacons };
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const land = kit.keyTime(ctx, "land_at", 0.25);
  const D = ctx.duration;
  const place = resolvePlace(P.city ? { city: P.city, label: P.label || P.city } : { city: P.label, label: P.label });
  const label = P.label || place.label || "";
  const rnd = kit.rng(hash(label.toLowerCase()) ^ 0x5bd1e995);

  const far = layer(rnd, { x0: -120, x1: 1220, base: 1560, hMin: 180, hMax: 520, wMin: 50, wMax: 120, towerP: 0.25, win: { pitchX: 14, pitchY: 18, w: 5, h: 7 } });
  const mid = layer(rnd, { x0: -140, x1: 1240, base: 1680, hMin: 220, hMax: 720, wMin: 70, wMax: 160, towerP: 0.22, win: { pitchX: 18, pitchY: 24, w: 7, h: 10 } });
  const near = layer(rnd, { x0: -160, x1: 1260, base: 1920, hMin: 260, hMax: 640, wMin: 110, wMax: 230, towerP: 0.2, win: { pitchX: 24, pitchY: 32, w: 9, h: 14 } });
  const beacons = [...far.beacons, ...mid.beacons].filter((b) => b[1] > 760).slice(0, 8);

  // stars in the upper sky
  let stars = "";
  for (let i = 0; i < 90; i++) stars += `<circle cx="${(rnd() * 1080).toFixed(0)}" cy="${(rnd() * 1000).toFixed(0)}" r="${(0.6 + rnd() * 1.4).toFixed(1)}" opacity="${(0.15 + rnd() * 0.6).toFixed(2)}"/>`;

  const coord = place.known ? fmtCoord(place.lat, place.lon) : "";
  const kicker = P.kicker || (place.known && place.country && place.country !== label ? place.country : "Tonight in");
  const tPx = Math.max(96, Math.min(200, Math.floor(950 / (Math.max(4, label.length) * 0.47))));
  const moonX = 700 + rnd() * 200, moonY = 700 + rnd() * 120;
  const bg = !ctx.loop;
  const css = `
${s}-sky{position:absolute;inset:0;background:
  radial-gradient(60% 22% at 50% 78%, ${kit.rgba(pal.accent, 0.38)}, transparent 70%),
  radial-gradient(120% 40% at 50% 86%, ${kit.rgba(pal.accent, 0.16)}, transparent 70%),
  linear-gradient(180deg, ${pal.bg} 0%, #0c0e14 45%, ${kit.rgba(pal.accent, 0.10)} 78%, ${pal.bg} 100%);}
${s}-scrim{position:absolute;inset:0;background:linear-gradient(180deg, ${kit.rgba(pal.bg, 0.6)}, transparent 60%);}
${w} svg{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;}
${s}-stars circle{fill:${pal.ink};}
${s}-moon{position:absolute;left:${(moonX - 44).toFixed(0)}px;top:${(moonY - 44).toFixed(0)}px;width:88px;height:88px;border-radius:50%;
  background:radial-gradient(circle at 42% 40%, ${kit.rgba(pal.ink, 0.92)}, ${kit.rgba(pal.ink, 0.7)} 70%, ${kit.rgba(pal.ink, 0.55)});
  box-shadow:0 0 40px ${kit.rgba(pal.ink, 0.25)}, 0 0 180px ${kit.rgba(pal.ink, 0.12)};opacity:.55;}
${s}-far .sil{fill:url(#${c}-gfar);}
${s}-mid .sil{fill:url(#${c}-gmid);}
${s}-near .sil{fill:url(#${c}-gnear);}
${s}-far .win{fill:${kit.rgba(pal.ink, 0.28)};}
${s}-mid .win{fill:${kit.rgba(pal.ink, 0.42)};}
${s}-near .win{fill:${kit.rgba(pal.ink, 0.5)};}
${w} .acc{fill:var(--accent);filter:drop-shadow(0 0 6px ${pal.accent});}
${s}-haze1, ${s}-haze2{position:absolute;left:-200px;width:1480px;border-radius:50%;filter:blur(30px);}
${s}-haze1{top:1400px;height:260px;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.34)}, transparent);}
${s}-haze2{top:1600px;height:260px;background:radial-gradient(closest-side, ${kit.rgba(pal.ink, 0.08)}, transparent);}
${w} .beacon{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--accent);box-shadow:0 0 10px var(--accent), 0 0 26px ${kit.rgba(pal.accent, 0.8)};}
${s}-head{position:absolute;left:70px;right:70px;top:300px;}
${s}-kick{display:flex;align-items:center;gap:16px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);width:fit-content;}
${s}-kick i{display:block;width:14px;height:14px;border-radius:50%;background:var(--accent);box-shadow:0 0 14px var(--accent);}
${s}-title{margin-top:20px;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${tPx}px;line-height:.9;text-transform:uppercase;color:var(--ink);width:fit-content;max-width:940px;text-shadow:0 12px 50px rgba(0,0,0,.7);}
${s}-sub{margin-top:22px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:52px;line-height:1.1;color:var(--ink);opacity:.8;width:fit-content;max-width:900px;}
${s}-coord{margin-top:22px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;color:var(--ink);opacity:.55;letter-spacing:.04em;width:fit-content;}
${s}-rule{margin-top:28px;width:240px;height:5px;background:var(--accent);box-shadow:0 0 18px ${kit.rgba(pal.accent, 0.8)};transform-origin:left center;}
${s}-vig{position:absolute;inset:0;background:radial-gradient(100% 70% at 50% 45%, transparent 55%, rgba(0,0,0,.75) 100%);}
${s}-grain{position:absolute;inset:0;opacity:.35;mix-blend-mode:overlay;}
`;
  const grads = `<svg width="0" height="0" style="position:absolute"><defs>
<linearGradient id="${c}-gfar" x1="0" y1="900" x2="0" y2="1560" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#1c1e25"/><stop offset=".7" stop-color="#15161b"/><stop offset="1" stop-color="${kit.rgba(pal.accent, 0.35)}"/></linearGradient>
<linearGradient id="${c}-gmid" x1="0" y1="960" x2="0" y2="1680" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#121318"/><stop offset=".75" stop-color="#0d0e11"/><stop offset="1" stop-color="${kit.rgba(pal.accent, 0.18)}"/></linearGradient>
<linearGradient id="${c}-gnear" x1="0" y1="1280" x2="0" y2="1920" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#08080a"/><stop offset="1" stop-color="#020203"/></linearGradient>
</defs></svg>`;
  const L = (id, l) => `<svg id="${c}-${id}" viewBox="0 0 1080 1920"><path class="sil" d="${l.sil}"/><path class="win" d="${l.win}"/>${l.acc ? `<path class="acc" d="${l.acc}"/>` : ""}</svg>`;
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-sky"></div>` : `<div id="${c}-scrim"></div>`}
${bg ? `<svg id="${c}-stars" viewBox="0 0 1080 1920">${stars}</svg><div id="${c}-moon"></div>` : ""}
${grads}
${L("far", far)}
<div id="${c}-haze1"></div>
${L("mid", mid)}
<div id="${c}-beacons">${beacons.map((b, i) => `<div id="${c}-b${i}" class="beacon" style="left:${b[0].toFixed(0)}px;top:${b[1].toFixed(0)}px;"></div>`).join("")}</div>
<div id="${c}-haze2"></div>
${L("near", near)}
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 21) : ""}
<div id="${c}-head">
  <div id="${c}-kick"><i></i><span>${kit.esc(kicker)}</span></div>
  <div id="${c}-title">${kit.esc(label)}</div>
  <div id="${c}-rule"></div>
  ${P.sublabel ? `<div id="${c}-sub">${kit.esc(P.sublabel)}</div>` : ""}
  ${coord ? `<div id="${c}-coord">${kit.esc(coord)}</div>` : ""}
</div>
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  let blink = "";
  beacons.forEach((b, i) => {
    const t0 = 0.2 + rnd() * 0.8;
    blink += `tl.fromTo("${s}-b${i}", {opacity:0.15}, {opacity:1, duration:0.12, yoyo:true, repeat:${Math.max(1, Math.floor((D - t0) / 0.9) * 2 - 1)}, repeatDelay:0.65, ease:"power1.inOut"}, ${t0.toFixed(3)});\n`;
  });
  const script = `
${bg ? `VB.fadeIn(tl, "${s}-sky", 0, {d:0.3}); VB.fadeIn(tl, "${s}-stars, ${s}-moon", 0.05, {d:0.5});` : ""}
${bg ? `VB.drift(tl, "${s}-moon", 0, {x0:0, y0:0, x1:-12, y1:-16, d:D});` : ""}
tl.fromTo("${s}-far", {opacity:0, y:120, x:0}, {opacity:1, y:0, x:0, duration:0.6, ease:"power3.out"}, 0);
tl.fromTo("${s}-mid", {opacity:0, y:220}, {opacity:1, y:0, duration:0.6, ease:"power3.out"}, 0.04);
tl.fromTo("${s}-near", {opacity:0, y:360}, {opacity:1, y:0, duration:0.6, ease:"power3.out"}, 0.08);
tl.fromTo("${s}-far", {x:0}, {x:-14, duration:${(D - 0.6).toFixed(3)}, ease:"none", immediateRender:false}, 0.6);
tl.fromTo("${s}-mid, ${s}-beacons", {x:0}, {x:-34, duration:${(D - 0.6).toFixed(3)}, ease:"none", immediateRender:false}, 0.6);
tl.fromTo("${s}-near", {x:0, scale:1}, {x:-70, scale:1.04, duration:${(D - 0.6).toFixed(3)}, ease:"none", immediateRender:false}, 0.6);
tl.fromTo("${s}-haze1", {x:-60, opacity:0}, {x:60, opacity:1, duration:D, ease:"none"}, 0);
tl.fromTo("${s}-haze2", {x:50, opacity:0}, {x:-50, opacity:1, duration:D, ease:"none"}, 0);
${blink}
VB.riseIn(tl, "${s}-kick", ${t(land - 0.3)}, {y:20, d:0.35});
VB.slam(tl, "${s}-title", ${t(land - 0.16)}, {from:1.6, d:0.16});
VB.drawX(tl, "${s}-rule", ${t(land + 0.1)}, {d:0.45});
${P.sublabel ? `VB.riseIn(tl, "${s}-sub", ${t(land + 0.18)}, {y:30, d:0.35});` : ""}
${coord ? `VB.fadeIn(tl, "${s}-coord", ${t(land + 0.28)}, {d:0.3});` : ""}
tl.fromTo("${s}-head", {scale:1}, {scale:1.03, duration:${Math.max(0.3, D - land - 0.3).toFixed(3)}, ease:"none"}, ${t(land + 0.1)});
${kit.exitAll(`${s}-head, ${s}-far, ${s}-mid, ${s}-near, ${s}-beacons`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
