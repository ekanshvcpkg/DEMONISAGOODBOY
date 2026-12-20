// 3d.orbiting_cards_css: a glowing hub (word + optional icon) with 3-6 glass billboard cards on a tilted 3D orbit.
// One linear GSAP clock drives everything: each card's fly-out radius and orbit angle are pure functions of t,
// applied with gsap.set (translate3d + scale) inside a preserve-3d stage so cards sort in front of / behind the hub.
import { icon, fit, wrapFit } from "../../ovl/_shared.mjs";
import { stage } from "../_shared.mjs";

export function orbitLayout(ctx, kit) {
  const P = ctx.props, S = ctx.style;
  const cards = P.cards.slice(0, 6);
  const n = cards.length;
  const CX = 540, CY = 880, PERSP = 1600, RX = 300, RZ = 240, TY = 330;
  const CW = 320, CH = 124, CP = 20, TILE = 56;
  const HUB = 290;
  const items = cards.map((cd) => {
    const hasI = !!cd.icon;
    const tw = CW - CP * 2 - (hasI ? TILE + 14 : 0);
    const t = wrapFit(S, "caption", cd.title, tw, 2, 44, 40);
    return { title: cd.title, icon: cd.icon || "", lines: t.lines, px: t.px, tw };
  });
  const word = String(P.center).toUpperCase();
  const hasHubIcon = !!P.center_icon;
  const hubPx = fit(S, "emphasis", word, HUB * 0.74, hasHubIcon ? 104 : 130, 48, { ls: 0.01 });
  const D = ctx.duration;
  const land = Math.max(1.0, Math.min(kit.keyTime(ctx, "land_at", 0.35), D - 0.8));
  const stag = Math.min(0.12, 0.5 / n);
  const t0 = Math.max(0.25, land - 0.55 - stag * (n - 1));
  const W0 = 26; // deg per second
  const phi0 = items.map((_, i) => 90 - 180 / n + (i * 360) / n);
  return { items, n, CX, CY, PERSP, RX, RZ, TY, CW, CH, CP, TILE, HUB, word, hasHubIcon, hubPx, land, stag, t0, W0, phi0, D };
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const pal = ctx.style.palette;
  const L = orbitLayout(ctx, kit);
  const { CX, CY, PERSP, RX, RZ, TY, CW, CH, CP, TILE, HUB } = L;
  const st = stage(ctx, kit, { horizon: CY + 330 });
  // Projected orbit ellipse (back half behind the hub, front half in front of it).
  const proj = (phi) => {
    const a = (phi * Math.PI) / 180, x = RX * Math.cos(a), z = RZ * Math.sin(a), y = TY * Math.sin(a);
    const s = PERSP / (PERSP - z);
    return [CX + x * s, CY + y * s];
  };
  const arc = (a0, a1) => { let d = ""; for (let a = a0; a <= a1; a += 4) { const [x, y] = proj(a); d += `${d ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; } return d; };
  const backD = arc(180, 360), frontD = arc(0, 180);
  const ZF = 40, SF = ((PERSP - ZF) / PERSP).toFixed(4);

  const css = `
${st.css}
#${c}-st{position:absolute;inset:0;perspective:${PERSP}px;perspective-origin:${CX}px ${CY}px;}
#${c}-w{position:absolute;left:0;top:0;width:1080px;height:1920px;transform-style:preserve-3d;}
#${c}-back,#${c}-front{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;}
#${c}-front{transform:translateZ(${ZF}px) scale(${SF});transform-origin:${CX}px ${CY}px;}
#${c}-back{transform:translateZ(-2px);}
#${c}-hub{position:absolute;left:${CX - HUB / 2}px;top:${CY - HUB / 2}px;width:${HUB}px;height:${HUB}px;border-radius:50%;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
  background:radial-gradient(70% 70% at 35% 28%, ${kit.rgba(pal.ink, 0.22)}, ${kit.rgba(pal.ink, 0.04)} 55%), radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.25)}, ${kit.rgba(pal.bg, 0.95)});
  border:2px solid ${kit.rgba(pal.accent, 0.55)};
  box-shadow:0 0 80px ${kit.rgba(pal.accent, 0.45)}, 0 0 0 14px ${kit.rgba(pal.accent, 0.07)}, inset 0 2px 0 ${kit.rgba(pal.ink, 0.25)}, inset 0 -30px 60px rgba(0,0,0,.5);}
#${c}-hub svg{color:var(--accent);filter:drop-shadow(0 0 12px ${kit.rgba(pal.accent, 0.8)});}
#${c}-hw{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${L.hubPx}px;line-height:1;letter-spacing:.01em;text-transform:uppercase;color:var(--ink);white-space:nowrap;}
#${c}-halo{position:absolute;left:${CX - 330}px;top:${CY - 330}px;width:660px;height:660px;border-radius:50%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.22)}, transparent);}
#${c}-w .oc{position:absolute;left:${CX - CW / 2}px;top:${CY - CH / 2}px;width:${CW}px;height:${CH}px;border-radius:26px;display:flex;align-items:center;gap:14px;padding:0 ${CP}px;
  background:linear-gradient(160deg, ${kit.rgba(pal.ink, 0.14)}, ${kit.rgba(pal.ink, 0.04)} 60%), ${kit.rgba(pal.bg, 0.92)};
  border:1px solid ${kit.rgba(pal.ink, 0.18)};box-shadow:0 24px 50px rgba(0,0,0,.55), inset 0 1px 0 ${kit.rgba(pal.ink, 0.2)};}
#${c}-w .ti{flex:0 0 ${TILE}px;height:${TILE}px;border-radius:18px;display:flex;align-items:center;justify-content:center;color:var(--ink);
  background:${kit.rgba(pal.ink, 0.1)};border:1px solid ${kit.rgba(pal.ink, 0.14)};}
#${c}-w .tt{font-family:var(--font-caption);font-weight:800;line-height:1.08;color:var(--ink);letter-spacing:-.01em;}
#${c}-w .tt span{display:block;white-space:nowrap;}
`;
  const cardsHtml = L.items
    .map((it, i) => `<div id="${c}-o${i}" class="oc">${it.icon ? `<div class="ti">${icon(it.icon, { size: 34, stroke: 2 })}</div>` : ""}<div class="tt" style="font-size:${it.px}px">${it.lines.map((l) => `<span>${kit.esc(l)}</span>`).join("")}</div></div>`)
    .join("");
  const html = `
${st.html}
<div id="${c}-halo"></div>
<div id="${c}-st"><div id="${c}-w">
  <svg id="${c}-back" viewBox="0 0 1080 1920"><path d="${backD}" fill="none" stroke="${kit.rgba(pal.ink, 0.16)}" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round"/></svg>
  <div id="${c}-hub">${L.hasHubIcon ? icon(P.center_icon, { size: 64, stroke: 1.8 }) : ""}<div id="${c}-hw">${kit.esc(L.word)}</div></div>
  <svg id="${c}-front" viewBox="0 0 1080 1920"><path id="${c}-fp" d="${frontD}" fill="none" stroke="${kit.rgba(pal.accent, 0.55)}" stroke-width="3" stroke-linecap="round"/></svg>
  ${cardsHtml}
</div></div>`;
  const s = `#${c}`;
  const cfg = { n: L.n, RX, RZ, TY, PERSP, t0: L.t0, stag: L.stag, W0: L.W0, phi0: L.phi0 };
  const script = `
${st.script}
var OC = ${JSON.stringify(cfg)};
var cardsEl = []; for (var i = 0; i < OC.n; i++) cardsEl.push(document.querySelector("${s}-o" + i));
function cl(x){ return Math.min(1, Math.max(0, x)); }
function backOut(x){ var u = cl(x) - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; }
function place(t){
  for (var i = 0; i < OC.n; i++) {
    var u = (t - OC.t0 - i * OC.stag) / 0.6, k = backOut(u), a = (OC.phi0[i] + OC.W0 * t) * Math.PI / 180;
    var z = OC.RZ * Math.sin(a) * k, depth = (Math.sin(a) + 1) / 2;
    gsap.set(cardsEl[i], {x: OC.RX * Math.cos(a) * k, y: OC.TY * Math.sin(a) * k, z: z, scale: 0.35 + 0.65 * cl(k), opacity: cl(u * 3) * (0.55 + 0.45 * depth)});
  }
}
var clock = {t:0};
tl.to(clock, {t:D, duration:D, ease:"none", onUpdate:function(){ place(clock.t); }}, 0);
place(0);
tl.fromTo("${s}-hub", {opacity:0, scale:0.4, filter:"blur(16px)"}, {opacity:1, scale:1, filter:"blur(0px)", duration:0.45, ease:"back.out(1.8)"}, 0.05);
tl.fromTo("${s}-halo", {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:0.7, ease:"power2.out"}, 0.1);
tl.fromTo("${s}-hub", {boxShadow:"0 0 80px ${kit.rgba(pal.accent, 0.45)}, 0 0 0 14px ${kit.rgba(pal.accent, 0.07)}, inset 0 2px 0 ${kit.rgba(pal.ink, 0.25)}, inset 0 -30px 60px rgba(0,0,0,.5)"}, {boxShadow:"0 0 130px ${kit.rgba(pal.accent, 0.7)}, 0 0 0 26px ${kit.rgba(pal.accent, 0.1)}, inset 0 2px 0 ${kit.rgba(pal.ink, 0.25)}, inset 0 -30px 60px rgba(0,0,0,.5)", duration:0.35, yoyo:true, repeat:1, ease:"sine.inOut", immediateRender:false}, ${L.land.toFixed(3)});
tl.fromTo(["${s}-back", "${s}-front"], {opacity:0}, {opacity:1, duration:0.5}, 0.2);
tl.fromTo("${s}-fp", {strokeDasharray:"0 2000"}, {strokeDasharray:"2000 0", duration:0.9, ease:"power2.inOut"}, 0.25);
${kit.exitAll(`${s}-st, ${s}-halo`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
