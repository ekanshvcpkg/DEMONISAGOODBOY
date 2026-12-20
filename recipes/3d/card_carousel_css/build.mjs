// 3d.card_carousel_css: glass cards on a CSS preserve-3d arc (cover-flow ring). The ring spins in and decelerates
// so the active card lands at the front on the key word; the active card gets the accent edge + glow, neighbours
// dim into depth, far cards fade out. Optional heading above.
import { icon, fit } from "../../ovl/_shared.mjs";
import { stage, cardContent, ringVisibility } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const D = ctx.duration;
  const cards = P.cards.slice(0, 6);
  const n = cards.length;
  const act = P.active == null || P.active < 0 ? Math.floor((n - 1) / 2) : Math.min(P.active, n - 1);
  const W = 480, H = 580, PAD = 38, CY = 930;
  // Hexagonal prism: 60 deg faces at the apothem, so neighbours never intersect and stay inside x 40..1040.
  const STEP = 60, R = Math.round(W / (2 * Math.tan(Math.PI / 6)) + 8), PERSP = 2200;
  const items = cardContent(S, cards, W - PAD * 2);
  const headPx = P.heading ? fit(S, "emphasis", P.heading.toUpperCase(), 940, 96, 56, { ls: 0.01 }) : 0;
  const st = stage(ctx, kit, { horizon: CY + H / 2 + 40 });
  const land = Math.max(1.0, Math.min(kit.keyTime(ctx, "land_at", 0.4), D - 0.9));
  const spinStart = 0.1;
  const spin = STEP * 2;

  const css = `
${st.css}
#${c}-head{position:absolute;left:60px;right:60px;top:${CY - H / 2 - 96 - headPx}px;text-align:center;font-family:var(--font-emph);font-weight:var(--w-emph);
  font-size:${headPx}px;line-height:1;letter-spacing:.01em;text-transform:uppercase;color:var(--ink);white-space:nowrap;text-shadow:0 8px 40px rgba(0,0,0,.6);}
#${c}-persp{position:absolute;left:0;top:0;width:1080px;height:1920px;perspective:${PERSP}px;perspective-origin:540px ${CY - 120}px;}
#${c}-ring{position:absolute;left:540px;top:${CY}px;width:0;height:0;transform-style:preserve-3d;}
#${c}-ring .cd{position:absolute;left:${-W / 2}px;top:${-H / 2}px;width:${W}px;height:${H}px;-webkit-backface-visibility:hidden;backface-visibility:hidden;}
#${c}-ring .cin{position:absolute;inset:0;border-radius:34px;overflow:hidden;
  background:linear-gradient(160deg, ${kit.rgba(pal.ink, 0.13)}, ${kit.rgba(pal.ink, 0.03)} 50%), ${kit.rgba(pal.bg, 0.94)};
  border:1px solid ${kit.rgba(pal.ink, 0.16)};box-shadow:0 40px 80px rgba(0,0,0,.6), inset 0 1px 0 ${kit.rgba(pal.ink, 0.2)};}
#${c}-ring .glow{position:absolute;left:-30%;top:-30%;width:160%;height:90%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.28)}, transparent);opacity:0;}
#${c}-ring .edge{position:absolute;inset:0;border-radius:34px;border:3px solid var(--accent);box-shadow:0 0 40px ${kit.rgba(pal.accent, 0.55)}, inset 0 0 30px ${kit.rgba(pal.accent, 0.2)};opacity:0;}
#${c}-ring .sheen{position:absolute;top:-40px;bottom:-40px;left:0;width:160px;background:linear-gradient(90deg, transparent, ${kit.rgba(pal.ink, 0.12)}, transparent);}
#${c}-ring .dim{position:absolute;inset:0;border-radius:34px;background:#000;opacity:0;}
#${c}-ring .wm{position:absolute;right:${PAD - 10}px;top:${Math.round(H * 0.16)}px;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:270px;line-height:1;color:transparent;-webkit-text-stroke:2px ${kit.rgba(pal.ink, 0.09)};}
#${c}-ring .wm::after{content:attr(data-n);}
#${c}-ring .num{position:absolute;left:${PAD}px;top:${PAD - 4}px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1.2;letter-spacing:.06em;color:var(--muted);}
#${c}-ring .ic{position:absolute;right:${PAD}px;top:${PAD}px;width:92px;height:92px;border-radius:26px;display:flex;align-items:center;justify-content:center;color:var(--ink);
  background:linear-gradient(160deg, ${kit.rgba(pal.ink, 0.18)}, ${kit.rgba(pal.ink, 0.05)});border:1px solid ${kit.rgba(pal.ink, 0.16)};}
#${c}-ring .cd.on .ic{color:var(--accent);border-color:${kit.rgba(pal.accent, 0.5)};background:${kit.rgba(pal.accent, 0.14)};}
#${c}-ring .bt{position:absolute;left:${PAD}px;right:${PAD}px;bottom:${PAD}px;}
#${c}-ring .ti{font-family:var(--font-emph);font-weight:var(--w-emph);line-height:1;letter-spacing:.01em;text-transform:uppercase;color:var(--ink);white-space:nowrap;}
#${c}-ring .tx{margin-top:16px;font-family:var(--font-caption);font-weight:600;line-height:1.2;color:${kit.rgba(pal.ink, 0.72)};}
#${c}-ring .tx span{display:block;white-space:nowrap;}
#${c}-ring .rule{margin-top:20px;height:4px;width:90px;border-radius:2px;background:${kit.rgba(pal.ink, 0.25)};}
#${c}-ring .cd.on .rule{background:var(--accent);}
#${c}-floorglow{position:absolute;left:190px;width:700px;top:${CY + H / 2 + 10}px;height:120px;border-radius:50%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.3)}, transparent);}
`;
  const cardHtml = items
    .map((it, i) => `<div id="${c}-c${i}" class="cd${i === act ? " on" : ""}" style="transform:rotateY(${i * STEP}deg) translateZ(${R}px)">
  <div class="cin">
    <div class="glow"></div>${i === act ? `<div class="sheen"></div>` : ""}
    <div class="wm" aria-hidden="true" data-n="${it.num}"></div>
    <div class="num">${it.num}</div>
    ${it.iconName ? `<div class="ic">${icon(it.iconName, { size: 50, stroke: 1.9 })}</div>` : ""}
    <div class="bt"><div class="ti" style="font-size:${it.tpx}px">${kit.esc(it.title)}</div>${it.lines.length ? `<div class="tx" style="font-size:${it.bpx}px">${it.lines.map((l) => `<span>${kit.esc(l)}</span>`).join("")}</div>` : ""}<div class="rule"></div></div>
    <div class="dim"></div>
  </div>
  <div class="edge"></div>
</div>`)
    .join("\n");
  const html = `
${st.html}
<div id="${c}-floorglow"></div>
${P.heading ? `<div id="${c}-head">${kit.esc(P.heading)}</div>` : ""}
<div id="${c}-persp"><div id="${c}-ring">${cardHtml}</div></div>`;
  const s = `#${c}`;
  const endA = -act * STEP;
  const ease = (u) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
  const ringAt = (t) => { const e = ease((t - spinStart) / (land - spinStart)); return { rot: endA + spin * (1 - e), z: -R - 500 * (1 - e) }; };
  const vis = ringVisibility({ n, step: STEP, R, W: W * 1.04, persp: PERSP, D, ringAt, sel: (i) => `${s}-c${i}` });
  const near = items.map((_, i) => i).filter((i) => Math.abs(i - act) === 1);
  const script = `
${st.script}
${P.heading ? `VB.riseIn(tl, "${s}-head", 0.05, {y:40, d:0.4});` : ""}
tl.fromTo("${s}-ring", {z:${-R - 500}, rotationY:${endA + spin}, rotationX:-4}, {z:${-R}, rotationY:${endA}, rotationX:-4, duration:${(land - spinStart).toFixed(3)}, ease:"power3.out"}, ${spinStart});
tl.fromTo("${s}-persp", {opacity:0}, {opacity:1, duration:0.3}, 0);
${vis}
tl.fromTo("${s}-c${act} .cin", {y:0}, {y:-10, duration:${Math.max(0.3, (D - land - 0.4) / 2).toFixed(3)}, yoyo:true, repeat:1, ease:"sine.inOut", immediateRender:false}, ${(land + 0.25).toFixed(3)});
tl.fromTo("${s}-c${act} .sheen", {x:-200}, {x:${W + 200}, duration:1.0, ease:"power2.inOut"}, ${(land + 0.2).toFixed(3)});
tl.fromTo("${s}-c${act} .edge", {opacity:0}, {opacity:1, duration:0.3, ease:"power2.out"}, ${(land - 0.15).toFixed(3)});
tl.fromTo("${s}-c${act} .glow", {opacity:0}, {opacity:1, duration:0.5, ease:"power2.out"}, ${(land - 0.15).toFixed(3)});
tl.fromTo("${s}-c${act} .rule", {scaleX:0, transformOrigin:"left center"}, {scaleX:1, duration:0.4, ease:"power3.out"}, ${(land - 0.05).toFixed(3)});
tl.fromTo("${s}-c${act} .cin", {scale:1}, {scale:1.04, duration:0.35, ease:"back.out(2)"}, ${(land - 0.1).toFixed(3)});
${near.length ? `tl.fromTo([${near.map((i) => `"${s}-c${i} .dim"`).join(",")}].join(","), {opacity:0}, {opacity:0.5, duration:0.4}, ${(land - 0.2).toFixed(3)});` : ""}
tl.fromTo("${s}-floorglow", {opacity:0}, {opacity:1, duration:0.6}, ${(land - 0.3).toFixed(3)});
${kit.exitAll(`${s}-persp${P.heading ? `, ${s}-head` : ""}, ${s}-floorglow`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
