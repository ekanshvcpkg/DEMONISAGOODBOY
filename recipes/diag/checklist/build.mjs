// diag.checklist: a glass card; rows cascade in, then each box ticks with a hand-drawn check and the
// n/N counter steps up. The last tick lands in the accent on the key word.
import { backdrop, glass, kickerCss, pal, fitCaption, beats } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const items = P.items.slice(0, 6).map((x) => String(x));
  const n = items.length;
  const longest = Math.max(...items.map((x) => x.length));
  const txt = n <= 2 && longest <= 18 ? 68 : n <= 3 && longest <= 22 ? 56 : n <= 4 ? 50 : 44;
  const box = n <= 2 ? 88 : n <= 4 ? 76 : 64;
  const rowPad = n <= 2 ? 36 : n <= 4 ? 26 : 18;
  const hasHead = !!(P.title || P.kicker);

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.6), 0.8);
  const ticks = beats(n, 0.5, land, 0.14, 0.42);
  const rowsIn = items.map((_, i) => +(0.14 + i * 0.06).toFixed(3));

  const bd = backdrop(ctx, kit, { focusY: 860 });
  const check = "M5 12.5 L10 17.5 L19.5 7";
  const rows = items.map((it, i) => `
    <div class="${c}-row" id="${c}-r${i}">
      <div class="${c}-box${i === n - 1 ? ` ${c}-last` : ""}" id="${c}-b${i}">
        <div class="${c}-fill" id="${c}-f${i}"></div>
        <svg width="${box}" height="${box}" viewBox="0 0 24 24" aria-hidden="true"><path id="${c}-k${i}" d="${check}" pathLength="1" fill="none" stroke="${i === n - 1 ? "#FFFFFF" : C.ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="1"/></svg>
      </div>
      <div class="${c}-txt" id="${c}-x${i}">${kit.esc(it)}</div>
    </div>`).join("");

  const css = `
${bd.css}
#${c}-stage{position:absolute;left:0;right:0;top:230px;bottom:480px;display:flex;align-items:center;justify-content:center;}
#${c}-card{position:relative;width:940px;padding:${hasHead ? 50 : 40}px 56px ${n <= 4 ? 44 : 34}px;${glass(ctx, kit, { radius: 44, alpha: 0.8 })}}
#${c}-card::before{content:"";position:absolute;left:56px;right:56px;top:0;height:2px;background:linear-gradient(90deg, transparent, ${kit.rgba(C.ink, 0.35)}, transparent);}
#${c}-head{display:flex;align-items:center;justify-content:space-between;}
${kickerCss(`#${c}-kick`, 40)}
#${c}-count{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;color:var(--ink);letter-spacing:.06em;padding:8px 20px;border-radius:999px;
  background:${kit.rgba(C.ink, 0.06)};border:1.5px solid ${kit.rgba(C.ink, 0.12)};margin-left:auto;}
#${c}-title{margin-top:${P.kicker ? 18 : 22}px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${fitCaption(P.title, 820, 62, 48)}px;line-height:1.08;color:var(--ink);white-space:nowrap;}
#${c}-sep{height:2px;margin:${hasHead ? 30 : 0}px 0 ${hasHead ? 10 : 0}px;background:${kit.rgba(C.ink, 0.10)};${hasHead ? "" : "display:none;"}}
.${c}-row{display:flex;align-items:center;gap:34px;padding:${rowPad}px 0;border-bottom:1.5px solid ${kit.rgba(C.ink, 0.06)};}
.${c}-row:last-child{border-bottom:none;}
.${c}-box{position:relative;flex:none;width:${box}px;height:${box}px;border-radius:${Math.round(box * 0.28)}px;border:3px solid ${kit.rgba(C.ink, 0.30)};overflow:hidden;
  box-shadow:inset 0 2px 6px rgba(0,0,0,.5);}
.${c}-box svg{position:absolute;left:-3px;top:-3px;}
.${c}-fill{position:absolute;inset:0;background:${kit.rgba(C.ink, 0.14)};opacity:0;}
.${c}-last .${c}-fill{background:linear-gradient(180deg, ${kit.rgba("#FFFFFF", 0.25)}, transparent 60%), ${C.accent};}
.${c}-txt{font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${txt}px;line-height:1.12;color:var(--ink);}
`;
  const body = `
${bd.html}
<div id="${c}-stage"><div id="${c}-card">
  ${hasHead ? `<div id="${c}-head">${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}<div id="${c}-count">0/${n}</div></div>` : ""}
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  <div id="${c}-sep"></div>
  ${rows}
</div></div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  let seq = "";
  items.forEach((_, i) => {
    const t = ticks[i];
    const last = i === n - 1;
    seq += `
VB.slideIn(tl, "${s}-r${i}", ${rowsIn[i]}, {x:-50, d:0.36});
tl.fromTo("${s}-b${i}", {scale:1}, {scale:${last ? 1.22 : 1.12}, duration:0.08, yoyo:true, repeat:1, ease:"power2.out"}, ${(t - 0.02).toFixed(3)});
tl.fromTo("${s}-f${i}", {opacity:0}, {opacity:1, duration:0.12, ease:"power2.out"}, ${t.toFixed(3)});
tl.fromTo("${s}-k${i}", {attr:{"stroke-dashoffset":1}}, {attr:{"stroke-dashoffset":0}, duration:0.22, ease:"power2.out"}, ${t.toFixed(3)});
${last ? `tl.fromTo("${s}-b${i}", {borderColor:"${kit.rgba(C.ink, 0.3)}", boxShadow:"0 0 0px ${kit.rgba(C.accent, 0)}"}, {borderColor:"${C.accent}", boxShadow:"0 0 34px ${kit.rgba(C.accent, 0.75)}", duration:0.2}, ${t.toFixed(3)});`
          : `tl.fromTo("${s}-x${i}", {opacity:1}, {opacity:0.6, duration:0.25}, ${(t + 0.1).toFixed(3)});`}`;
  });
  const script = `
${bd.script}
tl.fromTo("${s}-card", {opacity:0, y:60, scale:0.96}, {opacity:1, y:0, scale:1, duration:0.42, ease:"power3.out"}, 0.02);
${P.title ? `VB.riseIn(tl, "${s}-title", 0.1, {y:24, d:0.35});` : ""}
${seq}
${hasHead ? `(function(){
  var el = document.querySelector("${s}-count"), T = ${JSON.stringify(ticks)}, o = {v:0};
  function upd(){ var t = tl.time(), k = 0; for (var i = 0; i < T.length; i++) if (t >= T[i]) k++; el.textContent = k + "/${n}"; }
  tl.fromTo(o, {v:0}, {v:1, duration:${(ticks[n - 1] - ticks[0] + 0.05).toFixed(3)}, ease:"none", onUpdate:upd}, ${ticks[0].toFixed(3)});
})();
tl.fromTo("${s}-count", {color:"${C.ink}", borderColor:"${kit.rgba(C.ink, 0.12)}"}, {color:"${C.accent}", borderColor:"${kit.rgba(C.accent, 0.6)}", duration:0.2}, ${land.toFixed(3)});` : ""}
VB.pushIn(tl, "${s}-card", ${(land + 0.15).toFixed(3)}, {from:1, to:1.03, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-card`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
