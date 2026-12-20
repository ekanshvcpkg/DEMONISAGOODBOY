// diag.flow_steps: vertical flow of glass step cards; each connector draws down with a travelling light
// pulse before the next card pops. The final step lands in the accent on the key word.
import { icon, backdrop, glass, pal, fitCaption, beats } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const steps = P.steps.slice(0, 5);
  const n = steps.length;

  const cardW = 840, X = (1080 - cardW) / 2;
  const cardH = n <= 3 ? 160 : n === 4 ? 140 : 124;
  const gap = n <= 3 ? 120 : n === 4 ? 96 : 80;
  const badge = n <= 3 ? 100 : n === 4 ? 88 : 80;
  const longest = Math.max(...steps.map((x) => x.label.length));
  const lab = Math.min(n <= 3 ? 58 : 50, fitCaption("x".repeat(Math.ceil(longest / 2) + 1), cardW - badge - 120, 58, 44));
  const titleH = P.title ? 150 : 0;
  const blockH = n * cardH + (n - 1) * gap;
  const top0 = Math.round(Math.max(240 + titleH, 880 - blockH / 2 + titleH / 2));
  const ys = steps.map((_, i) => top0 + i * (cardH + gap));

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.6), 0.8);
  const b = beats(n, 0.1, land, 0.16, 0.5);

  const bd = backdrop(ctx, kit, { focusY: top0 + blockH / 2 });
  const cards = steps.map((st, i) => {
    const last = i === n - 1;
    const inner = st.icon ? icon(st.icon, Math.round(badge * 0.52), 1.8) : `<span class="${c}-n">${i + 1}</span>`;
    return `
  <div class="${c}-card${last ? ` ${c}-last` : ""}" id="${c}-s${i}" style="top:${ys[i]}px">
    ${last ? `<div id="${c}-acc"></div>` : ""}
    <div class="${c}-badge" id="${c}-g${i}">${inner}</div>
    <div class="${c}-lab">${kit.esc(st.label)}</div>
    <div class="${c}-step">${String(i + 1).padStart(2, "0")}</div>
  </div>`;
  }).join("");

  let arrows = "";
  for (let i = 0; i < n - 1; i++) {
    const y1 = ys[i] + cardH + 12, y2 = ys[i + 1] - 16;
    arrows += `
    <path id="${c}-a${i}" d="M540,${y1} L540,${y2}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" class="${c}-ar"/>
    <path id="${c}-h${i}" d="M524,${y2 - 14} L540,${y2} L556,${y2 - 14}" class="${c}-ar" opacity="0"/>
    <circle id="${c}-p${i}" cx="540" cy="${y1}" r="7" fill="#FFFFFF" opacity="0" filter="url(#${c}-pg)"/>`;
  }

  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
#${c}-title{position:absolute;left:80px;right:80px;top:${top0 - titleH}px;text-align:center;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${fitCaption(P.title, 920, 64, 48)}px;line-height:1.08;color:var(--ink);white-space:nowrap;}
#${c}-title::after{content:"";display:block;width:90px;height:4px;margin:22px auto 0;border-radius:2px;background:var(--accent);}
#${c}-svg{position:absolute;left:0;top:0;overflow:visible;}
.${c}-ar{fill:none;stroke:${kit.rgba(C.ink, 0.55)};stroke-width:5;stroke-linecap:round;stroke-linejoin:round;}
.${c}-card{position:absolute;left:${X}px;width:${cardW}px;height:${cardH}px;display:flex;align-items:center;gap:36px;padding:0 40px 0 ${Math.round((cardH - badge) / 2)}px;
  ${glass(ctx, kit, { radius: Math.round(cardH / 2), alpha: 0.84 })}}
#${c}-acc{position:absolute;inset:-1.5px;border-radius:${Math.round(cardH / 2)}px;border:3px solid ${C.accent};opacity:0;
  background:linear-gradient(90deg, ${kit.rgba(C.accent, 0.18)}, transparent 70%);box-shadow:0 0 60px ${kit.rgba(C.accent, 0.45)};}
.${c}-badge{position:relative;flex:none;width:${badge}px;height:${badge}px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:${C.ink};
  background:radial-gradient(circle at 50% 30%, ${kit.rgba(C.ink, 0.16)}, ${kit.rgba(C.ink, 0.04)});border:2px solid ${kit.rgba(C.ink, 0.16)};}
.${c}-n{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${Math.round(badge * 0.52)}px;line-height:1;}
.${c}-lab{position:relative;flex:1;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${lab}px;line-height:1.08;color:var(--ink);}
.${c}-step{position:relative;flex:none;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;color:var(--muted);letter-spacing:.04em;}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  <svg id="${c}-svg" width="1080" height="1920" viewBox="0 0 1080 1920" aria-hidden="true">
    <defs><filter id="${c}-pg" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    ${arrows}
  </svg>
  ${cards}
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  let seq = "";
  steps.forEach((_, i) => {
    seq += `
tl.fromTo("${s}-s${i}", {opacity:0, y:40, scale:0.94}, {opacity:1, y:0, scale:1, duration:0.36, ease:"back.out(1.6)"}, ${(b[i] - 0.08).toFixed(3)});
tl.fromTo("${s}-g${i}", {scale:0.4, rotation:-30}, {scale:1, rotation:0, duration:0.4, ease:"back.out(2.4)"}, ${(b[i] - 0.02).toFixed(3)});`;
    if (i < n - 1) {
      const a0 = b[i] + 0.06, a1 = Math.max(a0 + 0.1, b[i + 1] - 0.08);
      const d = (a1 - a0).toFixed(3);
      const y1 = ys[i] + cardH + 12, y2 = ys[i + 1] - 16;
      seq += `
tl.fromTo("${s}-a${i}", {attr:{"stroke-dashoffset":1}}, {attr:{"stroke-dashoffset":0}, duration:${d}, ease:"power2.inOut"}, ${a0.toFixed(3)});
tl.fromTo("${s}-p${i}", {attr:{cy:${y1}}}, {attr:{cy:${y2}}, duration:${d}, ease:"power2.inOut"}, ${a0.toFixed(3)});
tl.fromTo("${s}-p${i}", {opacity:0}, {opacity:1, duration:0.05}, ${a0.toFixed(3)});
tl.to("${s}-p${i}", {opacity:0, duration:0.12}, ${a1.toFixed(3)});
tl.fromTo("${s}-h${i}", {opacity:0}, {opacity:1, duration:0.1}, ${(a1 - 0.04).toFixed(3)});`;
    }
  });
  const script = `
${bd.script}
${P.title ? `VB.riseIn(tl, "${s}-title", 0.02, {y:30, d:0.38});` : ""}
${seq}
tl.fromTo("${s}-acc", {opacity:0}, {opacity:1, duration:0.22, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-g${n - 1}", {backgroundColor:"${kit.rgba(C.accent, 0)}", color:"${C.ink}"}, {backgroundColor:"${C.accent}", color:"#FFFFFF", duration:0.2}, ${land.toFixed(3)});
tl.fromTo("${s}-s${n - 1}", {x:0}, {x:10, duration:0.06, yoyo:true, repeat:1, ease:"power2.out"}, ${(land + 0.02).toFixed(3)});
VB.pushIn(tl, "${s}-wrap", ${(land + 0.12).toFixed(3)}, {from:1, to:1.03, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
