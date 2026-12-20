// diag.icon_row: 2-5 Lucide icons on glass tiles pop in one by one along a drawn hairline; on the key word
// the active tile floods with the accent (border, glow, icon colour) and the others step back.
import { icon, backdrop, glass, kickerCss, pal, fitCaption, beats } from "../_shared.mjs";

const LAYOUT = {
  2: { rows: [2], tile: 340, gap: 110 },
  3: { rows: [3], tile: 272, gap: 52 },
  4: { rows: [2, 2], tile: 290, gap: 120 },
  5: { rows: [3, 2], tile: 256, gap: 62 },
};

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const items = P.items.slice(0, 5);
  const n = items.length;
  const L = LAYOUT[n] || LAYOUT[3];
  const act = P.active == null ? n - 1 : P.active >= 0 && P.active < n ? P.active : -1;

  const T = L.tile;
  const labelSize = n <= 3 ? 48 : 44;
  const labelH = Math.round(labelSize * 1.12 * 2);
  const rowH = T + 30 + labelH;
  const rowGap = L.rows.length > 1 ? 50 : 0;
  const blockH = L.rows.length * rowH + (L.rows.length - 1) * rowGap;
  const hasHead = !!(P.title || P.kicker);
  const centerY = hasHead ? 1000 : 900;
  const top0 = Math.round(centerY - blockH / 2);

  // tile positions
  const pos = [];
  let k = 0;
  L.rows.forEach((cnt, r) => {
    const rowW = cnt * T + (cnt - 1) * L.gap;
    const x0 = Math.round((1080 - rowW) / 2);
    for (let j = 0; j < cnt; j++) pos.push({ x: x0 + j * (T + L.gap), y: top0 + r * (rowH + rowGap), row: r, idx: k++ });
  });

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.55), 0.7);
  const tIn = beats(n, 0.12, Math.min(land - 0.2, 0.12 + 0.16 * (n - 1)), 0.1, 0.2);

  const bd = backdrop(ctx, kit, { focusY: centerY });
  const rad = Math.round(T * 0.24);
  const lines = L.rows.map((cnt, r) => {
    const rowW = cnt * T + (cnt - 1) * L.gap;
    const x0 = Math.round((1080 - rowW) / 2) + T / 2;
    const y = top0 + r * (rowH + rowGap) + T / 2;
    return `<div class="${c}-ln" style="left:${x0}px;top:${y - 1}px;width:${rowW - T}px"></div>`;
  }).join("");

  const tiles = items.map((it, i) => {
    const p = pos[i];
    return `
  <div class="${c}-cell" id="${c}-c${i}" style="left:${p.x}px;top:${p.y}px">
    ${i === act ? `<div id="${c}-halo"></div>` : ""}
    <div class="${c}-tile" id="${c}-t${i}">
      ${i === act ? `<div id="${c}-acc"></div>` : ""}
      <div class="${c}-ic" id="${c}-i${i}">${icon(it.icon, Math.round(T * 0.42), 1.6)}</div>
      <div class="${c}-num">${String(i + 1).padStart(2, "0")}</div>
    </div>
    <div class="${c}-lab" id="${c}-l${i}">${kit.esc(it.label)}</div>
  </div>`;
  }).join("");

  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
${kickerCss(`#${c}-kick`, 40)}
#${c}-kick{position:absolute;left:80px;right:80px;top:${top0 - (P.title ? 250 : 130)}px;text-align:center;white-space:nowrap;}
#${c}-title{position:absolute;left:80px;right:80px;top:${top0 - (P.kicker ? 190 : 200)}px;text-align:center;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${fitCaption(P.title, 920, 64, 48)}px;line-height:1.08;color:var(--ink);white-space:nowrap;}
.${c}-ln{position:absolute;height:2px;background:repeating-linear-gradient(90deg, ${kit.rgba(C.ink, 0.28)} 0 10px, transparent 10px 20px);}
.${c}-cell{position:absolute;width:${T}px;display:flex;flex-direction:column;align-items:center;}
.${c}-tile{position:relative;width:${T}px;height:${T}px;display:flex;align-items:center;justify-content:center;${glass(ctx, kit, { radius: rad, alpha: 0.86 })}}
.${c}-ic{color:${C.ink};display:flex;filter:drop-shadow(0 6px 14px rgba(0,0,0,.5));}
.${c}-num{position:absolute;left:${Math.round(T * 0.09)}px;top:${Math.round(T * 0.07)}px;font-family:var(--font-label);font-weight:var(--w-label);font-size:${n <= 3 ? 30 : 28}px;color:var(--muted);letter-spacing:.06em;}
#${c}-acc{position:absolute;inset:-1.5px;border-radius:${rad}px;border:3px solid ${C.accent};opacity:0;
  background:radial-gradient(80% 80% at 50% 40%, ${kit.rgba(C.accent, 0.26)}, ${kit.rgba(C.accent, 0.04)} 70%);
  box-shadow:0 0 50px ${kit.rgba(C.accent, 0.55)}, inset 0 0 40px ${kit.rgba(C.accent, 0.25)};}
#${c}-halo{position:absolute;left:${-T * 0.6}px;top:${-T * 0.6}px;width:${T * 2.2}px;height:${T * 2.2}px;border-radius:50%;opacity:0;
  background:radial-gradient(closest-side, ${kit.rgba(C.accent, 0.35)}, transparent);}
.${c}-lab{margin-top:30px;width:${T + L.gap - 16}px;text-align:center;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${labelSize}px;line-height:1.12;color:var(--ink);}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  ${lines}
  ${tiles}
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  let seq = "";
  items.forEach((_, i) => {
    seq += `
tl.fromTo("${s}-t${i}", {opacity:0, scale:0.6, y:40}, {opacity:1, scale:1, y:0, duration:0.4, ease:"back.out(1.9)"}, ${tIn[i].toFixed(3)});
tl.fromTo("${s}-i${i}", {opacity:0, scale:0.5, rotation:-12}, {opacity:1, scale:1, rotation:0, duration:0.4, ease:"back.out(2.4)"}, ${(tIn[i] + 0.08).toFixed(3)});
VB.riseIn(tl, "${s}-l${i}", ${(tIn[i] + 0.1).toFixed(3)}, {y:24, d:0.32});`;
  });
  const others = items.map((_, i) => i).filter((i) => i !== act);
  const script = `
${bd.script}
${P.kicker ? `VB.riseIn(tl, "${s}-kick", 0.02, {y:24, d:0.35});` : ""}
${P.title ? `VB.riseIn(tl, "${s}-title", 0.05, {y:30, d:0.38});` : ""}
VB.drawX(tl, ".${c}-ln", 0.08, {d:0.6});
${seq}
${act >= 0 ? `
tl.fromTo("${s}-acc", {opacity:0}, {opacity:1, duration:0.22, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-halo", {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:0.4, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-i${act}", {color:"${C.ink}"}, {color:"${C.accent}", duration:0.2, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-c${act}", {scale:1}, {scale:1.08, duration:0.28, ease:"back.out(2.2)"}, ${(land - 0.02).toFixed(3)});
${others.length ? `tl.fromTo("${others.map((i) => `${s}-c${i}`).join(", ")}", {opacity:1}, {opacity:0.55, duration:0.3, ease:"power2.out"}, ${(land + 0.05).toFixed(3)});` : ""}
` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.1).toFixed(3)}, {from:1, to:1.035, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
