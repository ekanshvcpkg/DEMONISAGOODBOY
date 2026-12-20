// chapter.red_room_cards: a deck of numbered cards standing in a dark red room. The whole list is shown as a
// perspective stack; on the key word the active card slides toward camera and lights up in the accent.
import { labels, activeIdx, pad2, fitFont, dust, grainSvg } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const items = labels(P.items).slice(0, 7);
  const n = items.length;
  const ai = activeIdx(P, n);
  const land = kit.keyTime(ctx, "land_at", 0.3);
  const D = ctx.duration;
  const rnd = kit.rng(ctx.seed || 1);

  // Deck geometry: cards get taller when there are fewer of them.
  const gap = Math.max(128, Math.min(290, Math.floor(930 / n)));
  const ch = Math.round(gap * 0.8);
  const cw = 800;
  const deckH = gap * (n - 1) + ch;
  const deckTop = Math.round(Math.max(430, 850 - deckH / 2));
  const numPx = Math.round(Math.min(150, ch * 0.66));
  const labW = cw - numPx * 1.25 - 90;

  const cards = items.map((t, i) => {
    const fs = fitFont(t, labW, Math.max(50, Math.min(80, Math.round(ch * 0.34))), 40, 0.55);
    const st = i < ai ? "done" : i === ai ? "on" : "next";
    return `<div id="${c}-card${i}" class="card ${st}" style="top:${deckTop + i * gap}px;height:${ch}px;">
  <div id="${c}-lit${i}" class="lit"></div>
  <div id="${c}-bar${i}" class="bar"></div>
  <div class="num" style="font-size:${numPx}px;width:${Math.round(numPx * 1.25)}px;">${pad2(i + 1)}</div>
  ${i === ai ? `<div id="${c}-numon" class="num numon" style="font-size:${numPx}px;width:${Math.round(numPx * 1.25)}px;">${pad2(i + 1)}</div>` : ""}
  <div id="${c}-lab${i}" class="lab" style="font-size:${fs}px;max-width:${labW}px;">${kit.esc(t)}</div>
</div>`;
  }).join("\n");

  const bg = !ctx.loop;
  const motes = dust(c, kit, rnd, kit.rgba(pal.accent, 0.9), 26, D, [60, 1020, 260, 1700]);
  const css = `
${s}-bg{position:absolute;inset:0;background:
  radial-gradient(60% 34% at 50% 6%, ${kit.rgba(pal.accent, 0.34)}, transparent 70%),
  radial-gradient(90% 55% at 50% 52%, ${kit.rgba(pal.accent, 0.10)}, transparent 72%),
  linear-gradient(180deg, ${kit.rgba(pal.accent, 0.10)} 0%, ${pal.bg} 46%, ${pal.bg} 100%);}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.45)};}
${s}-rays{position:absolute;left:90px;top:-60px;width:900px;height:1500px;
  clip-path:polygon(40% 0, 60% 0, 100% 100%, 0 100%);
  background:linear-gradient(180deg, ${kit.rgba(pal.accent, 0.26)} 0%, ${kit.rgba(pal.accent, 0.06)} 55%, transparent 90%);filter:blur(26px);}
${s}-floorwrap{position:absolute;left:-400px;right:-400px;top:1330px;height:900px;perspective:700px;perspective-origin:50% 0;}
${s}-floor{position:absolute;inset:0;transform:rotateX(68deg);transform-origin:50% 0;
  background-image:linear-gradient(${kit.rgba(pal.ink, 0.07)} 2px, transparent 2px), linear-gradient(90deg, ${kit.rgba(pal.ink, 0.07)} 2px, transparent 2px);
  background-size:120px 120px;-webkit-mask-image:linear-gradient(180deg, #000 0%, transparent 85%);mask-image:linear-gradient(180deg, #000 0%, transparent 85%);}
${s}-pool{position:absolute;left:140px;top:1260px;width:800px;height:260px;border-radius:50%;
  background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.28)}, transparent);filter:blur(20px);}
${w} .vb-mote{position:absolute;border-radius:50%;}
${s}-head{position:absolute;left:110px;right:110px;bottom:${1920 - 372}px;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding-bottom:22px;}
${s}-kick{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1.18;letter-spacing:.12em;color:var(--ink);opacity:.86;text-transform:uppercase;max-width:620px;}
${s}-count{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;letter-spacing:.08em;color:var(--muted);white-space:nowrap;}
${s}-count b{color:var(--ink);font-weight:var(--w-label);}
${s}-rule{position:absolute;left:110px;right:110px;top:372px;height:2px;background:linear-gradient(90deg, ${kit.rgba(pal.ink, 0.5)}, ${kit.rgba(pal.ink, 0.04)});}
${s}-stage{position:absolute;inset:0;perspective:1900px;perspective-origin:50% 40%;transform-origin:50% 42%;}
${s}-deck{position:absolute;left:${Math.round(540 - cw / 2)}px;top:0;width:${cw}px;height:1920px;transform-style:preserve-3d;}
${w} .card{position:absolute;left:0;width:${cw}px;border-radius:24px;display:flex;align-items:center;gap:28px;padding:0 44px 0 40px;overflow:hidden;
  background:linear-gradient(160deg, #1b1a1d 0%, #111013 60%, #0c0b0d 100%);
  border:1px solid ${kit.rgba(pal.ink, 0.07)};
  box-shadow:0 30px 60px rgba(0,0,0,.6), 0 2px 0 ${kit.rgba(pal.ink, 0.05)} inset;}
${w} .card .lit{position:absolute;inset:0;opacity:0;border-radius:24px;
  background:linear-gradient(115deg, ${kit.rgba(pal.accent, 0.42)} 0%, ${kit.rgba(pal.accent, 0.14)} 45%, ${kit.rgba(pal.accent, 0.04)} 100%);
  box-shadow:inset 0 0 0 2px ${kit.rgba(pal.accent, 0.75)}, inset 0 0 60px ${kit.rgba(pal.accent, 0.25)};}
${w} .card .bar{position:absolute;left:0;top:0;bottom:0;width:10px;background:var(--accent);box-shadow:0 0 30px var(--accent);opacity:0;}
${w} .num{position:relative;flex:0 0 auto;font-family:var(--font-emph);font-weight:var(--w-emph);line-height:1;color:${kit.rgba(pal.ink, 0.16)};letter-spacing:-.01em;text-align:left;}
${w} .numon{position:absolute;left:40px;top:50%;margin-top:-${Math.round(numPx / 2)}px;color:var(--ink);text-shadow:0 0 40px ${kit.rgba(pal.accent, 0.9)};opacity:0;}
${w} .lab{position:relative;width:fit-content;font-family:var(--font-caption);font-weight:var(--w-caption);line-height:1.04;color:var(--muted);letter-spacing:-.01em;}
${w} .card.done .lab{color:${kit.rgba(pal.ink, 0.42)};}
${w} .card.next .lab{color:${kit.rgba(pal.ink, 0.34)};}
${w} .card.on .lab{color:var(--ink);}
${s}-glow{position:absolute;left:60px;width:960px;top:${deckTop + ai * gap - 60}px;height:${ch + 120}px;border-radius:60px;
  background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.45)}, transparent);filter:blur(30px);opacity:0;}
${s}-vig{position:absolute;inset:0;background:radial-gradient(90% 62% at 50% 46%, transparent 50%, rgba(0,0,0,.82) 100%);}
${s}-grain{position:absolute;inset:0;opacity:.35;mix-blend-mode:overlay;}
`;
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-bg"></div>` : `<div id="${c}-scrim"></div>`}
<div id="${c}-rays"></div>
${bg ? `<div id="${c}-floorwrap"><div id="${c}-floor"></div></div>` : ""}
<div id="${c}-pool"></div>
<div id="${c}-motes">${motes.html}</div>
<div id="${c}-glow"></div>
<div id="${c}-stage"><div id="${c}-deck">
${cards}
</div></div>
<div id="${c}-head">
  <div id="${c}-kick">${kit.esc(P.title || "Chapter")}</div>
  <div id="${c}-count"><b>${pad2(ai + 1)}</b> / ${pad2(n)}</div>
</div>
<div id="${c}-rule"></div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 5) : ""}
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const hold = Math.max(0.3, D - land - 0.35);
  const script = `
${bg ? `VB.fadeIn(tl, "${s}-bg", 0, {d:0.3});` : ""}
tl.fromTo("${s}-rays", {opacity:0}, {opacity:1, duration:0.6, ease:"power2.out"}, 0);
tl.fromTo("${s}-rays", {scaleX:0.9}, {scaleX:1.08, duration:D, ease:"sine.inOut"}, 0);
tl.fromTo("${s}-deck", {rotationX:16, rotationY:-26, y:40}, {rotationX:9, rotationY:-11, y:0, duration:D, ease:"power2.out"}, 0);
tl.fromTo("${s}-deck .card", {opacity:0, z:-420, y:90}, {opacity:1, z:0, y:0, duration:0.45, ease:"power3.out", stagger:${(0.22 / n).toFixed(3)}}, 0.02);
VB.riseIn(tl, "${s}-head", 0.08, {y:24, d:0.35});
VB.drawX(tl, "${s}-rule", 0.12, {d:0.5});
${motes.script}
tl.fromTo("${s}-card${ai}", {z:0, x:0, scale:1}, {z:150, x:26, scale:1.04, duration:0.38, ease:"back.out(1.6)"}, ${t(land - 0.1)});
tl.fromTo("${s}-lit${ai}", {opacity:0}, {opacity:1, duration:0.22, ease:"power2.out"}, ${t(land - 0.06)});
tl.fromTo("${s}-bar${ai}", {opacity:0, scaleY:0}, {opacity:1, scaleY:1, duration:0.3, ease:"power3.out"}, ${t(land - 0.04)});
VB.blurPop(tl, "${s}-numon", ${t(land - 0.04)}, {from:1.4, d:0.22});
tl.fromTo("${s}-glow", {opacity:0, scale:0.7}, {opacity:1, scale:1, duration:0.4, ease:"power2.out"}, ${t(land - 0.05)});
tl.fromTo("${s}-glow", {scaleX:1}, {scaleX:1.06, duration:${(hold / 2).toFixed(3)}, yoyo:true, repeat:1, ease:"sine.inOut"}, ${t(land + 0.35)});
tl.fromTo("${s}-stage", {scale:1}, {scale:1.05, duration:${hold.toFixed(3)}, ease:"none"}, ${t(land + 0.2)});
${kit.exitAll(`${s}-stage, ${s}-head, ${s}-rule, ${s}-glow, ${s}-motes, ${s}-rays, ${s}-pool`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
