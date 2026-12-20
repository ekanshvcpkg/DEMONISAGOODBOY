// ui.search_bar: a generic search box. The query types in (irregular key rhythm, caret), suggestion rows drop
// in under it while typing (typed prefix in bold), then a selection bar steps down the list and locks onto the
// key suggestion in the accent colour on land_at.
import { shell, icon, fit, glyphW, lines, clamp } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 880 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const q = String(P.query || "");
  const sugg = (P.suggestions || []).slice(0, top ? 3 : 5).map(String);
  const n = sugg.length;
  const k = Math.min(n - 1, Math.max(0, P.key_index == null ? 0 : P.key_index));
  const W = top ? 960 : 880;
  const padX = top ? 22 : 34;
  const qFs = top ? fit(q, W - 2 * padX - 130, 1, 34, 28, glyphW(q)) : fit(q, W - 2 * padX - 190, 1, 54, 38, glyphW(q));
  const stW = W - 2 * padX - (top ? 100 : 150);
  const rowFs = top ? 28 : Math.min(46, ...sugg.map((x) => fit(x, stW, 1, 46, 40, glyphW(x))));
  const rowLines = top ? 1 : Math.max(...sugg.map((x) => Math.min(2, lines(x, stW, rowFs, glyphW(x)))));
  const rowH = top ? 62 : rowLines > 1 ? Math.round(rowFs * 1.22 * 2 + 34) : 104;
  const css = `
${ui.css}
#${c}-field{display:flex;align-items:center;gap:${top ? 14 : 22}px;height:${top ? 84 : 140}px;padding:0 ${padX + (top ? 6 : 10)}px;}
#${c}-field > svg{flex:none;color:${I(0.6)};}
#${c}-q{flex:1;min-width:0;position:relative;font-family:var(--font-caption);font-weight:550;font-size:${qFs}px;color:var(--ink);white-space:nowrap;overflow:hidden;}
#${c}-ph{position:absolute;left:0;top:0;color:${I(0.34)};}
#${c}-caret{display:inline-block;width:${top ? 3 : 4}px;height:${Math.round(qFs * 1.05)}px;margin-left:3px;vertical-align:-${Math.round(qFs * 0.16)}px;background:${kit.rgba(pal.accent, 1)};border-radius:2px;}
#${c}-mic{flex:none;width:${top ? 48 : 76}px;height:${top ? 48 : 76}px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${I(0.08)};color:${I(0.7)};}
#${c}-sep{height:1.5px;margin:0 ${padX}px;background:${I(0.1)};}
#${c}-list{position:relative;padding:${top ? "6px" : "14px"} ${padX - (top ? 8 : 14)}px ${top ? "8px" : "16px"};}
#${c}-sel{position:absolute;left:${padX - (top ? 8 : 14)}px;right:${padX - (top ? 8 : 14)}px;top:${top ? 6 : 14}px;height:${rowH}px;border-radius:${top ? 14 : 24}px;
  background:linear-gradient(90deg, ${A(0.24)}, ${A(0.08)});border:1.5px solid ${A(0.5)};box-shadow:0 0 ${top ? 20 : 40}px -8px ${A(0.6)};opacity:0;}
#${c}-sel::before{content:"";position:absolute;left:-1.5px;top:18%;bottom:18%;width:${top ? 4 : 6}px;border-radius:3px;background:${kit.rgba(pal.accent, 1)};}
.${c}-row{position:relative;display:flex;align-items:center;gap:${top ? 14 : 24}px;height:${rowH}px;padding:0 ${top ? 14 : 24}px;}
.${c}-row > svg{flex:none;color:${I(0.42)};}
.${c}-st{flex:1;min-width:0;font-family:var(--font-caption);font-weight:450;font-size:${rowFs}px;line-height:1.22;color:${I(0.66)};${rowLines > 1 ? clamp(2) : "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"}}
.${c}-st b{font-weight:750;color:var(--ink);}
.${c}-go{flex:none;color:${I(0.3)};display:flex;}
#${c}-foot{display:flex;align-items:center;gap:14px;padding:${top ? "0" : "6px 34px 28px"};font-family:var(--font-label);font-weight:var(--w-label);font-size:34px;color:${I(0.38)};letter-spacing:.03em;}
#${c}-foot .key{display:inline-flex;align-items:center;justify-content:center;min-width:52px;height:46px;padding:0 10px;border-radius:10px;border:1.5px solid ${I(0.2)};color:${I(0.6)};}
`;
  const ql = q.toLowerCase();
  const rows = sugg
    .map((t, i) => {
      const tl = t.toLowerCase();
      let html = kit.esc(t);
      const j = ql ? tl.indexOf(ql) : -1;
      if (j >= 0) html = kit.esc(t.slice(0, j)) + "<b>" + kit.esc(t.slice(j, j + q.length)) + "</b>" + kit.esc(t.slice(j + q.length));
      else {
        // bold the longest common prefix
        let p = 0;
        while (p < t.length && p < q.length && tl[p] === ql[p]) p++;
        if (p > 0) html = "<b>" + kit.esc(t.slice(0, p)) + "</b>" + kit.esc(t.slice(p));
      }
      const ic = i === 0 && P.trending ? "trending-up" : "search";
      return `<div class="${c}-row" id="${c}-r${i}">${icon(ic, top ? 26 : 38, 2.2)}<div class="${c}-st">${html}</div><span class="${c}-go">${icon("arrow-up-right", top ? 26 : 36, 2.2)}</span></div>`;
    })
    .join("");
  const inner = `
<div id="${c}-field">${icon("search", top ? 32 : 50, 2.4)}<div id="${c}-q"><span id="${c}-ph">${kit.esc(P.placeholder || "Search")}</span><span id="${c}-qt"></span><span id="${c}-caret"></span></div>
  <div id="${c}-mic">${icon("mic", top ? 24 : 36, 2.2)}</div></div>
<div id="${c}-sep"></div>
<div id="${c}-list"><div id="${c}-sel"></div>${rows}</div>
${top ? "" : `<div id="${c}-foot"><span class="key">${icon("corner-down-left", 28, 2.2)}</span><span>to search</span></div>`}`;

  // ---- timeline ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const rnd = kit.rng((ctx.seed || 1) * 3 + 1);
  const land = kit.keyTime(ctx, "land_at", 0.7);
  const T0 = 0.32;
  let tType = Math.min(1.1, 0.045 * q.length + 0.1);
  const room = Math.max(0.5, Math.min(land, D - 0.7) - T0 - 0.35);
  if (tType > room) tType = room;
  let js = ui.script;
  js += `tl.set("${s}-qt", {textContent:""}, 0);\ntl.set("${s}-ph", {opacity:1}, 0);\ntl.set("${s}-ph", {opacity:0}, ${f(T0)});\n`;
  const gaps = Array.from({ length: q.length }, () => 0.5 + rnd());
  const sum = gaps.reduce((a, b) => a + b, 0) || 1;
  const step = Math.max(1, Math.ceil(q.length / 50));
  let t = T0;
  for (let i = step; i <= q.length; i += step) {
    t += (gaps.slice(i - step, i).reduce((a, b) => a + b, 0) / sum) * tType;
    js += `tl.set("${s}-qt", {textContent:${JSON.stringify(q.slice(0, i))}}, ${f(t)});\n`;
  }
  js += `tl.set("${s}-qt", {textContent:${JSON.stringify(q)}}, ${f(T0 + tType)});\n`;
  const typed = T0 + tType;
  for (let x = 0, on = true; x < D - 0.25; x += 0.3, on = !on) js += `tl.set("${s}-caret", {opacity:${on || x < typed ? 1 : 0}}, ${f(x)});\n`;
  // rows drop in once a few characters are typed
  const r0 = T0 + tType * 0.35;
  js += `tl.fromTo("${s}-list .${c}-row", {opacity:0, y:-18}, {opacity:1, y:0, duration:0.3, ease:"power3.out", stagger:${f(Math.min(0.09, 0.4 / n))}}, ${f(r0)});\n`;
  if (!top) js += `tl.fromTo("${s}-foot", {opacity:0}, {opacity:1, duration:0.3}, ${f(r0 + 0.3)});\n`;
  // selection bar steps down to the key row
  const tm = Math.max(typed + 0.12 + 0.12 * k, Math.min(land, D - 0.6));
  const startSel = Math.max(typed + 0.05, tm - 0.14 * k - 0.1);
  js += `tl.fromTo("${s}-sel", {opacity:0, y:0, scaleY:0.6}, {opacity:1, y:0, scaleY:1, duration:0.18, ease:"power2.out"}, ${f(startSel)});\n`;
  let prev = 0;
  for (let i = 1; i <= k; i++) {
    const at = startSel + 0.06 + (i - 1) * ((tm - startSel - 0.06) / Math.max(1, k));
    js += `tl.fromTo("${s}-sel", {y:${prev}}, {y:${i * rowH}, duration:0.12, ease:"power2.out", immediateRender:false}, ${f(at)});\n`;
    prev = i * rowH;
  }
  js += `tl.fromTo("${s}-r${k} .${c}-st", {color:"${kit.rgba(pal.ink, 0.66)}"}, {color:"${kit.rgba(pal.ink, 1)}", duration:0.15, immediateRender:false}, ${f(tm)});\n`;
  js += `tl.fromTo("${s}-r${k} .${c}-go", {color:"${kit.rgba(pal.ink, 0.3)}", x:-8}, {color:"${kit.rgba(pal.accent, 1)}", x:0, duration:0.25, ease:"back.out(2)", immediateRender:false}, ${f(tm)});\n`;
  js += `tl.fromTo("${s}-sel", {scale:1}, {scale:1.025, duration:0.12, yoyo:true, repeat:1, ease:"sine.inOut", immediateRender:false}, ${f(tm)});\n`;
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
