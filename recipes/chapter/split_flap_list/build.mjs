// chapter.split_flap_list: the list on a split-flap departure board. Rows clatter in at the start; on the key
// word the active row re-flips through the drum and lands in the accent.
// Flap mechanism adapted from the HyperFrames split-flap-board block (Apache-2.0): paint(t) is a pure function of
// time driven by a GSAP-tweened property setter, so seeking renders any frame exactly.
import { labels, activeIdx, pad2, grainSvg, hash } from "../_shared.mjs";

const DRUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const items = labels(P.items).slice(0, 7).map((t) => t.toUpperCase().slice(0, 14));
  const n = items.length;
  const ai = activeIdx(P, n);
  const land = kit.keyTime(ctx, "land_at", 0.3);
  const D = ctx.duration;
  const rnd = kit.rng(hash(items.join("|")) + (ctx.seed || 1));

  const L = Math.max(8, ...items.map((t) => t.length));
  const cells = 2 + L;
  const GAP = 5, SPLIT = 20, PADX = 26;
  const cw = Math.min(70, Math.floor((990 - 2 * PADX - SPLIT - (cells - 1) * GAP) / cells));
  const chh = Math.round(cw * 1.42);
  const fsz = Math.round(cw * 0.8);
  const rowGap = n > 5 ? 12 : 18;
  const boardW = cells * cw + (cells - 1) * GAP + SPLIT + 2 * PADX;
  const boardH = n * chh + (n - 1) * rowGap + 2 * 30;
  const boardTop = Math.round(Math.max(440, 840 - boardH / 2));

  // Per-cell flap sequences: [start char, ...random, target], start time and flap duration.
  const FD = 0.065;
  const cellData = [];
  let rowsHtml = "";
  items.forEach((t, r) => {
    const txt = pad2(r + 1) + t.padEnd(L, " ");
    const on = r === ai;
    let row = `<div id="${c}-row${r}" class="row${on ? " on" : ""}">`;
    if (on) row += `<div id="${c}-rowlit" class="rowlit"></div>`;
    for (let k = 0; k < cells; k++) {
      const ch = txt[k];
      const seq = [" "];
      const flips = ch === " " ? 0 : 1 + Math.floor(rnd() * 3);
      for (let f = 0; f < flips; f++) seq.push(DRUM[Math.floor(rnd() * DRUM.length)]);
      if (ch !== " ") seq.push(ch);
      const intro = { seq, t0: 0.08 + r * 0.05 + k * 0.012 + rnd() * 0.03 };
      let again = null;
      if (on && ch !== " ") {
        const s2 = [ch];
        const fl2 = 3 + Math.floor(rnd() * 4);
        for (let f = 0; f < fl2; f++) s2.push(DRUM[Math.floor(rnd() * DRUM.length)]);
        s2.push(ch);
        again = { seq: s2, t0: Math.max(intro.t0 + seq.length * FD + 0.05, land - 0.2 + k * 0.022) };
      }
      cellData.push({ id: `${c}-c${r}_${k}`, a: intro.seq, ta: +intro.t0.toFixed(3), b: again ? again.seq : null, tb: again ? +again.t0.toFixed(3) : null, on });
      row += `<div id="${c}-c${r}_${k}" class="cell${k === 2 ? " split" : ""}${k < 2 ? " numc" : ""}" data-layout-allow-overlap data-layout-allow-occlusion data-layout-allow-overflow>
<div class="face top"><span class="g"></span></div><div class="face bot"><span class="g"></span></div><div class="face la"><span class="g"></span></div><div class="face lb"><span class="g"></span></div><div class="seam"></div></div>`;
    }
    row += `</div>`;
    rowsHtml += row + "\n";
  });

  const [ar, ag, ab] = kit.hexToRgb(pal.accent);
  const litInk = (0.299 * ar + 0.587 * ag + 0.114 * ab) / 255 > 0.55 ? pal.bg : pal.ink;
  const bg = !ctx.loop;
  const css = `
${s}-bg{position:absolute;inset:0;background:
  radial-gradient(70% 30% at 50% ${((boardTop + boardH / 2) / 19.2).toFixed(0)}%, ${kit.rgba(pal.ink, 0.07)}, transparent 70%),
  radial-gradient(60% 40% at 50% 0%, ${kit.rgba(pal.accent, 0.12)}, transparent 70%),
  linear-gradient(180deg, #101013 0%, ${pal.bg} 60%);}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.5)};}
${s}-stage{position:absolute;inset:0;perspective:2200px;perspective-origin:50% 30%;}
${s}-board{position:absolute;left:${Math.round(540 - boardW / 2)}px;top:${boardTop}px;width:${boardW}px;height:${boardH}px;
  padding:30px ${PADX}px;border-radius:22px;display:flex;flex-direction:column;gap:${rowGap}px;transform-origin:50% 0;
  background:linear-gradient(180deg, #1a1a1d 0%, #0e0e10 100%);
  box-shadow:0 60px 120px rgba(0,0,0,.75), 0 0 0 1px ${kit.rgba(pal.ink, 0.08)}, inset 0 2px 0 ${kit.rgba(pal.ink, 0.08)}, inset 0 -20px 40px rgba(0,0,0,.5);
  -webkit-box-reflect:below 18px linear-gradient(transparent 62%, rgba(255,255,255,.10));}
${w} .row{position:relative;display:flex;gap:${GAP}px;height:${chh}px;}
${w} .rowlit{position:absolute;left:-14px;right:-14px;top:-8px;bottom:-8px;border-radius:14px;opacity:0;
  background:linear-gradient(90deg, ${kit.rgba(pal.accent, 0.30)}, ${kit.rgba(pal.accent, 0.10)});
  box-shadow:0 0 0 2px ${kit.rgba(pal.accent, 0.8)}, 0 0 50px ${kit.rgba(pal.accent, 0.45)};}
${w} .cell{position:relative;flex:0 0 auto;width:${cw}px;height:${chh}px;perspective:600px;border-radius:7px;background:#0a0a0b;
  box-shadow:0 8px 16px rgba(0,0,0,.6), 0 0 0 1px ${kit.rgba(pal.ink, 0.05)};}
${w} .cell.split{margin-left:${SPLIT}px;}
${w} .face{position:absolute;left:0;width:100%;height:50%;overflow:hidden;background:linear-gradient(180deg, #26262b 0%, #1b1b1f 100%);}
${w} .face.top, ${w} .face.la{top:0;border-radius:7px 7px 0 0;}
${w} .face.bot, ${w} .face.lb{top:50%;border-radius:0 0 7px 7px;background:linear-gradient(180deg, #18181c 0%, #222227 100%);}
${w} .face.la{transform-origin:50% 100%;z-index:3;backface-visibility:hidden;opacity:0;}
${w} .face.lb{transform-origin:50% 0%;z-index:3;backface-visibility:hidden;opacity:0;}
${w} .g{position:absolute;left:0;width:100%;height:${chh}px;line-height:${chh}px;display:block;text-align:center;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${fsz}px;color:${kit.rgba(pal.ink, 0.66)};white-space:pre;}
${w} .face.bot .g, ${w} .face.lb .g{top:-${Math.round(chh / 2)}px;}
${w} .face.top .g, ${w} .face.la .g{top:0;}
${w} .numc .g{color:${kit.rgba(pal.ink, 0.36)};}
${w} .seam{position:absolute;left:0;top:50%;width:100%;height:3px;margin-top:-1.5px;background:#050506;z-index:4;}
${w} .cell.lit .g{color:${litInk};}
${w} .cell.lit .face{background:linear-gradient(180deg, ${kit.rgba(pal.accent, 0.95)} 0%, ${kit.rgba(pal.accent, 0.78)} 100%);}
${w} .cell.lit .face.bot, ${w} .cell.lit .face.lb{background:linear-gradient(180deg, ${kit.rgba(pal.accent, 0.7)} 0%, ${kit.rgba(pal.accent, 0.86)} 100%);}
${w} .cell.lit{box-shadow:0 8px 22px ${kit.rgba(pal.accent, 0.4)}, 0 0 0 1px ${kit.rgba(pal.accent, 0.5)};}
${s}-head{position:absolute;left:${Math.round(540 - boardW / 2) + 6}px;right:${Math.round(540 - boardW / 2) + 6}px;bottom:${1920 - (boardTop - 36)}px;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;}
${s}-kick{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1.18;letter-spacing:.12em;color:var(--ink);opacity:.86;text-transform:uppercase;max-width:620px;}
${s}-count{display:flex;align-items:center;gap:16px;font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;letter-spacing:.08em;color:var(--muted);white-space:nowrap;}
${s}-count b{color:var(--ink);font-weight:var(--w-label);}
${s}-lamp{width:18px;height:18px;border-radius:50%;background:var(--accent);box-shadow:0 0 14px var(--accent), 0 0 30px ${kit.rgba(pal.accent, 0.7)};}
${s}-vig{position:absolute;inset:0;background:radial-gradient(95% 62% at 50% 44%, transparent 50%, rgba(0,0,0,.8) 100%);}
${s}-grain{position:absolute;inset:0;opacity:.3;mix-blend-mode:overlay;}
`;
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-bg"></div>` : `<div id="${c}-scrim"></div>`}
<div id="${c}-stage"><div id="${c}-board">
${rowsHtml}</div></div>
<div id="${c}-head">
  <div id="${c}-kick">${kit.esc(P.title || "Up next")}</div>
  <div id="${c}-count"><div id="${c}-lamp"></div><span><b>${pad2(ai + 1)}</b> / ${pad2(n)}</span></div>
</div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 11) : ""}
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const hold = Math.max(0.3, D - land - 0.3);
  const script = `
var CELLS = ${JSON.stringify(cellData)};
var FD = ${FD};
var DEG = Math.PI / 180;
CELLS.forEach(function (cd) {
  var el = document.getElementById(cd.id);
  var f = el.querySelectorAll(".face");
  cd.el = el; cd.top = f[0].firstChild; cd.bot = f[1].firstChild; cd.la = f[2]; cd.lb = f[3]; cd.ga = f[2].firstChild; cd.gb = f[3].firstChild;
});
function clr(leaf, g) { leaf.style.opacity = "0"; leaf.style.transform = ""; leaf.style.filter = ""; g.textContent = ""; }
function show(leaf, g, ch, ang, sh) { g.textContent = ch; leaf.style.opacity = "1"; leaf.style.transform = "rotateX(" + ang.toFixed(2) + "deg)"; leaf.style.filter = "brightness(" + sh + ")"; }
function seqAt(seq, t0, t) {
  var raw = t <= t0 ? 0 : (t - t0) / FD; var k = Math.floor(raw); var p = raw - k; var last = seq.length - 1;
  if (k >= last) return {out: seq[last], inc: seq[last], p: 0};
  return {out: seq[k], inc: seq[k + 1], p: p};
}
function paint(t) {
  for (var i = 0; i < CELLS.length; i++) {
    var cd = CELLS[i];
    var st = (cd.b && t >= cd.tb) ? seqAt(cd.b, cd.tb, t) : seqAt(cd.a, cd.ta, t);
    var lit = !!(cd.b && t >= cd.tb);
    if (lit !== cd.lit) { cd.el.classList.toggle("lit", lit); cd.lit = lit; }
    if (st.p <= 0) { cd.top.textContent = st.out; cd.bot.textContent = st.out; clr(cd.la, cd.ga); clr(cd.lb, cd.gb); continue; }
    cd.top.textContent = st.inc; cd.bot.textContent = st.out;
    var th = 180 * st.p * st.p; var sh = (1 - 0.5 * Math.sin(th * DEG)).toFixed(3);
    if (th < 90) { show(cd.la, cd.ga, st.out, -th, sh); clr(cd.lb, cd.gb); }
    else { clr(cd.la, cd.ga); show(cd.lb, cd.gb, st.inc, 180 - th, sh); }
  }
}
var drvT = 0, drv = {};
Object.defineProperty(drv, "t", { configurable: true, get: function () { return drvT; }, set: function (v) { drvT = v; paint(v); } });
paint(0);
tl.fromTo(drv, {t:0}, {t:D, duration:D, ease:"none"}, 0);
${bg ? `VB.fadeIn(tl, "${s}-bg", 0, {d:0.25});` : ""}
tl.fromTo("${s}-board", {opacity:0, rotationX:24, y:60}, {opacity:1, rotationX:14, y:0, duration:0.45, ease:"power3.out"}, 0);
tl.fromTo("${s}-board", {rotationX:14}, {rotationX:5, duration:${(D - 0.45).toFixed(3)}, ease:"sine.inOut", immediateRender:false}, 0.45);
VB.riseIn(tl, "${s}-head", 0.06, {y:20, d:0.35});
tl.fromTo("${s}-rowlit", {opacity:0, scaleX:0.96}, {opacity:1, scaleX:1, duration:0.3, ease:"power2.out"}, ${t(land - 0.18)});
VB.pulse(tl, "${s}-lamp", ${t(land)}, {to:1.5, d:0.5});
tl.fromTo("${s}-stage", {scale:1}, {scale:1.045, duration:${(D - 0.2).toFixed(3)}, ease:"none"}, 0);
${kit.exitAll(`${s}-stage, ${s}-head`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
