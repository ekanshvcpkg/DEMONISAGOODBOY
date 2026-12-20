// diag.vs_compare: A over B as two stacked glass panels; a VS badge slams in at the seam. On the key
// word the winner floods with the accent (border, glow, check icons, WINNER chip) and the loser steps back.
import { icon, backdrop, glass, pal, emphWidth } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const sides = [
    { k: "a", ...P.a, points: (P.a.points || []).slice(0, 3), stat: P.a.stat || "" },
    { k: "b", ...P.b, points: (P.b.points || []).slice(0, 3), stat: P.b.stat || "" },
  ];
  const win = P.winner === "a" ? 0 : P.winner === "b" ? 1 : -1;

  const W = 940, X = 70, pad = 52;
  const maxPts = Math.max(sides[0].points.length, sides[1].points.length);
  const statSize = 96;
  const titleMax = maxPts ? 120 : 160;
  const tSize = sides.map((sd) => {
    const room = W - pad * 2 - (sd.stat ? emphWidth(sd.stat) * statSize + 40 : 0);
    return Math.max(64, Math.min(titleMax, Math.floor(room / emphWidth(sd.title.toUpperCase()))));
  });
  const ts = Math.min(...tSize);
  const ptSize = 46;
  const panelH = Math.round(pad * 2 + 44 + 12 + ts * 0.95 + (maxPts ? 26 + maxPts * 70 : 0));
  const seam = 100;
  const total = panelH * 2 + seam;
  const top0 = Math.round(Math.max(250, 860 - total / 2));
  const ys = [top0, top0 + panelH + seam];
  const seamY = top0 + panelH + seam / 2;

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.55), 0.75);

  const bd = backdrop(ctx, kit, { focusY: win >= 0 ? ys[win] + panelH / 2 : seamY });
  const panels = sides.map((sd, i) => {
    const isWin = i === win;
    const pts = sd.points.map((p, j) => `
        <div class="${c}-pt" id="${c}-p${i}${j}">
          <span class="${c}-pi" id="${c}-pi${i}${j}">${icon(isWin ? "check" : win >= 0 ? "x" : "dot", 40, 2.4)}</span>
          <span>${kit.esc(p)}</span>
        </div>`).join("");
    return `
  <div class="${c}-panel" id="${c}-${sd.k}" style="top:${ys[i]}px">
    ${isWin ? `<div id="${c}-acc"></div>` : ""}
    <div class="${c}-tag">OPTION ${sd.k.toUpperCase()}</div>
    <div class="${c}-trow">
      <div class="${c}-title">${kit.esc(sd.title)}</div>
      ${sd.stat ? `<div class="${c}-stat" id="${c}-st${i}">${kit.esc(sd.stat)}</div>` : ""}
    </div>
    ${pts ? `<div class="${c}-pts">${pts}</div>` : ""}
    ${isWin ? `<div id="${c}-chip">${icon("trophy", 34, 2.2)}<span>${kit.esc(P.winner_tag || "WINNER")}</span></div>` : ""}
  </div>`;
  }).join("");

  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
.${c}-panel{position:absolute;left:${X}px;width:${W}px;height:${panelH}px;padding:${pad}px;${glass(ctx, kit, { radius: 40, alpha: 0.82 })}}
#${c}-acc{position:absolute;inset:-1.5px;border-radius:40px;border:3px solid ${C.accent};opacity:0;
  background:radial-gradient(90% 90% at 0% 0%, ${kit.rgba(C.accent, 0.20)}, transparent 60%);box-shadow:0 0 70px ${kit.rgba(C.accent, 0.4)};}
.${c}-tag{position:relative;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:44px;letter-spacing:.18em;color:var(--muted);}
.${c}-trow{position:relative;display:flex;align-items:flex-end;justify-content:space-between;gap:30px;margin-top:12px;}
.${c}-title{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${ts}px;line-height:.95;color:var(--ink);text-transform:uppercase;white-space:nowrap;letter-spacing:.01em;}
.${c}-stat{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${statSize}px;line-height:.95;color:${kit.rgba(C.ink, 0.75)};white-space:nowrap;}
.${c}-pts{position:relative;margin-top:26px;display:flex;flex-direction:column;gap:16px;}
.${c}-pt{display:flex;align-items:center;gap:22px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${ptSize}px;line-height:54px;color:var(--ink);opacity:.9;white-space:nowrap;}
.${c}-pi{display:flex;color:${kit.rgba(C.ink, 0.5)};}
#${c}-chip{position:absolute;right:${pad - 12}px;top:${pad - 14}px;display:flex;align-items:center;gap:12px;padding:10px 22px 10px 16px;border-radius:999px;
  background:${C.accent};color:#FFFFFF;font-family:var(--font-label);font-weight:var(--w-label);font-size:36px;letter-spacing:.12em;box-shadow:0 10px 30px ${kit.rgba(C.accent, 0.5)};}
#${c}-vs{position:absolute;left:${540 - 78}px;top:${seamY - 78}px;width:156px;height:156px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 50% 30%, ${kit.rgba(C.ink, 0.22)}, ${kit.rgba(C.bg, 0.96)} 70%);border:3px solid ${kit.rgba(C.ink, 0.35)};
  box-shadow:0 20px 50px rgba(0,0,0,.7), 0 0 0 12px ${kit.rgba(C.bg, 0.85)};font-family:var(--font-emph);font-weight:var(--w-emph);font-size:72px;color:var(--ink);letter-spacing:.02em;}
#${c}-seam{position:absolute;left:${X + 60}px;width:${W - 120}px;top:${seamY - 1}px;height:2px;background:linear-gradient(90deg, transparent, ${kit.rgba(C.ink, 0.25)}, transparent);}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  <div id="${c}-seam"></div>
  ${panels}
  <div id="${c}-vs">VS</div>
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  const lose = win === 0 ? 1 : 0;
  let seq = "";
  sides.forEach((sd, i) => {
    sd.points.forEach((_, j) => {
      seq += `VB.riseIn(tl, "${s}-p${i}${j}", ${(0.22 + i * 0.12 + j * 0.06).toFixed(3)}, {y:20, d:0.3});\n`;
    });
  });
  const winSide = win >= 0 ? sides[win].k : null;
  const loseSide = win >= 0 ? sides[lose].k : null;
  const script = `
${bd.script}
tl.fromTo("${s}-a", {opacity:0, x:-120}, {opacity:1, x:0, duration:0.42, ease:"power3.out"}, 0.04);
tl.fromTo("${s}-b", {opacity:0, x:120}, {opacity:1, x:0, duration:0.42, ease:"power3.out"}, 0.14);
VB.drawX(tl, "${s}-seam", 0.2, {d:0.4});
VB.slam(tl, "${s}-vs", 0.3, {from:2.2, d:0.16});
tl.fromTo("${s}-vs", {rotation:-20}, {rotation:0, duration:0.3, ease:"back.out(2)"}, 0.3);
${seq}
${win >= 0 ? `
tl.fromTo("${s}-acc", {opacity:0}, {opacity:1, duration:0.22, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-${winSide}", {scale:1}, {scale:1.03, duration:0.3, ease:"back.out(2)"}, ${(land - 0.02).toFixed(3)});
tl.fromTo("${s}-${loseSide}", {scale:1, opacity:1, filter:"saturate(1) brightness(1)"}, {scale:0.96, opacity:0.55, filter:"saturate(0) brightness(.8)", duration:0.35, ease:"power2.out", immediateRender:false}, ${(land + 0.02).toFixed(3)});
tl.fromTo("${s}-chip", {opacity:0, scale:0.5, x:30}, {opacity:1, scale:1, x:0, duration:0.32, ease:"back.out(2.4)"}, ${(land + 0.06).toFixed(3)});
${sides[win].points.length ? `tl.fromTo("#${c} [id^='${c}-pi${win}']", {color:"${kit.rgba(C.ink, 0.5)}"}, {color:"${C.accent}", duration:0.2, stagger:0.05}, ${(land + 0.05).toFixed(3)});` : ""}
${sides[win].stat ? `tl.fromTo("${s}-st${win}", {color:"${kit.rgba(C.ink, 0.75)}"}, {color:"${C.accent}", duration:0.2}, ${(land + 0.05).toFixed(3)});` : ""}
` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.15).toFixed(3)}, {from:1, to:1.025, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
