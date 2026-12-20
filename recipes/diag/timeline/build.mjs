// diag.timeline: a glowing line draws downward; each milestone node pops and its date/label cascade in
// as the line reaches it. The active milestone lights up in the accent (node, date, glass band) on the key word.
import { backdrop, glass, pal, fitCaption } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const items = P.items.slice(0, 6);
  const n = items.length;
  const act = P.active != null && P.active < n ? P.active : n - 1;

  const LX = 176; // line x
  const top = P.title ? 520 : 380;
  const bot = 1420;
  const rowH = Math.min(260, (bot - top) / n);
  const blockH = rowH * n;
  const y0 = top + (bot - top - blockH) / 2;
  const ys = items.map((_, i) => Math.round(y0 + (i + 0.5) * rowH));
  const lineTop = Math.round(y0 + 10), lineBot = Math.round(y0 + blockH - 10);

  const dateSize = n <= 2 ? 110 : n === 3 ? 96 : n === 4 ? 80 : 62;
  const labSize = n <= 3 ? 54 : n === 4 ? 50 : 44;
  const node = n <= 4 ? 34 : 28;

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.6), 0.7);
  const gap = Math.min(0.45, Math.max(0.13, (land - 0.25) / Math.max(1, act)));
  const tn = items.map((_, i) => +Math.min(D - 0.45, Math.max(0.15 + i * 0.05, land + (i - act) * gap)).toFixed(3));
  // piecewise path for the line head: (time, y)
  const tStart = Math.max(0.05, tn[0] - 0.25);
  const pts = [[tStart, lineTop], ...items.map((_, i) => [tn[i], ys[i]]), [tn[n - 1] + 0.25, lineBot]];

  const bd = backdrop(ctx, kit, { focusY: ys[act] });
  const rows = items.map((it, i) => `
  <div class="${c}-row" id="${c}-r${i}" style="top:${Math.round(ys[i] - rowH / 2)}px;height:${Math.round(rowH)}px">
    <div class="${c}-date" id="${c}-d${i}">${kit.esc(it.date)}</div>
    <div class="${c}-lab" id="${c}-l${i}">${kit.esc(it.label)}</div>
  </div>
  <div class="${c}-tick" id="${c}-k${i}" style="top:${ys[i] - 1}px"></div>
  <div class="${c}-node" id="${c}-n${i}" style="top:${ys[i] - node / 2}px"></div>`).join("");

  const bandH = Math.min(rowH - 16, Math.round(dateSize * 0.95 + labSize * 1.2 * 2 + 40));
  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
#${c}-title{position:absolute;left:${LX - 30}px;right:80px;top:${top - 170}px;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${fitCaption(P.title, 860, 64, 48)}px;line-height:1.08;color:var(--ink);white-space:nowrap;}
#${c}-band{position:absolute;left:${LX - 60}px;right:70px;top:${Math.round(ys[act] - bandH / 2)}px;height:${bandH}px;opacity:0;
  ${glass(ctx, kit, { radius: 30, alpha: 0.6 })}
  background:linear-gradient(90deg, ${kit.rgba(C.accent, 0.20)}, ${kit.rgba(C.ink, 0.03)} 60%), ${kit.rgba(C.bg, 0.6)};}
#${c}-track{position:absolute;left:${LX - 2}px;top:${lineTop}px;width:4px;height:${lineBot - lineTop}px;border-radius:2px;background:${kit.rgba(C.ink, 0.10)};}
#${c}-prog{position:absolute;left:${LX - 2}px;top:${lineTop}px;width:4px;height:0px;border-radius:2px;
  background:linear-gradient(180deg, ${kit.rgba(C.ink, 0.2)}, ${kit.rgba(C.ink, 0.85)});box-shadow:0 0 14px ${kit.rgba(C.ink, 0.35)};}
#${c}-head{position:absolute;left:${LX - 40}px;top:${lineTop - 40}px;width:80px;height:80px;border-radius:50%;
  background:radial-gradient(closest-side, ${kit.rgba("#FFFFFF", 0.9)}, ${kit.rgba(C.accent, 0.55)} 35%, transparent);}
.${c}-node{position:absolute;left:${LX - node / 2}px;width:${node}px;height:${node}px;border-radius:50%;background:${C.bg};border:4px solid ${kit.rgba(C.ink, 0.85)};
  box-shadow:0 0 0 8px ${kit.rgba(C.bg, 0.9)};}
#${c}-n${act}{border-color:${C.accent};}
#${c}-pulse{position:absolute;left:${LX - 50}px;top:${ys[act] - 50}px;width:100px;height:100px;border-radius:50%;border:3px solid ${C.accent};opacity:0;}
.${c}-tick{position:absolute;left:${LX + node / 2 + 10}px;width:30px;height:2px;background:${kit.rgba(C.ink, 0.3)};}
.${c}-row{position:absolute;left:${LX + 64}px;right:120px;display:flex;flex-direction:column;justify-content:center;gap:${n <= 4 ? 8 : 4}px;}
.${c}-date{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${dateSize}px;line-height:.95;color:${kit.rgba(C.ink, 0.55)};letter-spacing:.02em;white-space:nowrap;}
#${c}-d${act}{color:var(--ink);}
.${c}-lab{font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${labSize}px;line-height:1.1;color:var(--ink);}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  <div id="${c}-band"></div>
  <div id="${c}-track"></div>
  <div id="${c}-prog"></div>
  ${rows}
  <div id="${c}-pulse"></div>
  <div id="${c}-head"></div>
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  let seq = "";
  items.forEach((_, i) => {
    const t = tn[i];
    seq += `
tl.fromTo("${s}-n${i}", {scale:0, opacity:0}, {scale:1, opacity:1, duration:0.3, ease:"back.out(3)"}, ${(t - 0.04).toFixed(3)});
VB.drawX(tl, "${s}-k${i}", ${t.toFixed(3)}, {d:0.2});
tl.fromTo("${s}-d${i}", {opacity:0, x:-40}, {opacity:1, x:0, duration:0.34, ease:"power3.out"}, ${(t + 0.02).toFixed(3)});
tl.fromTo("${s}-l${i}", {opacity:0, x:-30}, {opacity:1, x:0, duration:0.34, ease:"power3.out"}, ${(t + 0.08).toFixed(3)});`;
  });
  const script = `
${bd.script}
${P.title ? `VB.riseIn(tl, "${s}-title", 0.02, {y:30, d:0.38});` : ""}
tl.fromTo("${s}-track", {scaleY:0, transformOrigin:"center top"}, {scaleY:1, duration:0.5, ease:"power2.out"}, 0.02);
(function(){
  var PT = ${JSON.stringify(pts)}, prog = document.querySelector("${s}-prog"), head = document.querySelector("${s}-head"), o = {v:0};
  function yAt(t){ if (t <= PT[0][0]) return PT[0][1]; for (var i = 1; i < PT.length; i++){ if (t <= PT[i][0]) { var a = PT[i-1], b = PT[i], f = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); f = f < .5 ? 2*f*f : 1 - Math.pow(-2*f + 2, 2)/2; return a[1] + (b[1] - a[1]) * f; } } return PT[PT.length-1][1]; }
  function upd(){ var y = yAt(tl.time()); prog.style.height = (y - ${lineTop}) + "px"; head.style.top = (y - 40) + "px"; }
  upd();
  tl.fromTo(o, {v:0}, {v:1, duration:${(pts[pts.length - 1][0] - tStart + 0.02).toFixed(3)}, ease:"none", onUpdate:upd}, ${tStart.toFixed(3)});
})();
tl.fromTo("${s}-head", {opacity:0}, {opacity:1, duration:0.15}, ${tStart.toFixed(3)});
tl.to("${s}-head", {opacity:0, duration:0.3}, ${(pts[pts.length - 1][0]).toFixed(3)});
${seq}
tl.fromTo("${s}-band", {opacity:0, x:-30}, {opacity:1, x:0, duration:0.3, ease:"power3.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-n${act}", {backgroundColor:"${C.bg}", boxShadow:"0 0 0 8px ${kit.rgba(C.bg, 0.9)}"}, {backgroundColor:"${C.accent}", boxShadow:"0 0 0 8px ${kit.rgba(C.bg, 0.9)}, 0 0 40px 10px ${kit.rgba(C.accent, 0.6)}", duration:0.2}, ${land.toFixed(3)});
tl.fromTo("${s}-pulse", {opacity:0}, {opacity:1, duration:0.04}, ${land.toFixed(3)});
tl.fromTo("${s}-pulse", {scale:0.3}, {scale:1.6, duration:0.6, ease:"power2.out"}, ${land.toFixed(3)});
tl.to("${s}-pulse", {opacity:0, duration:0.45, ease:"power2.in"}, ${(land + 0.12).toFixed(3)});
tl.fromTo("${s}-d${act}", {color:"${C.ink}"}, {color:"${C.accent}", duration:0.2}, ${land.toFixed(3)});
VB.pushIn(tl, "${s}-wrap", ${(land + 0.12).toFixed(3)}, {from:1, to:1.03, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
