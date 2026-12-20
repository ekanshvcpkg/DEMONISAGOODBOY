// ui.table_card: a compact data table on a tilted glass card. Header draws in, rows reveal top to bottom,
// then one cell is marked in the accent colour (pill sweep + row lift) on land_at.
import { shell, icon, fit, clamp, onAccent } from "../_shared.mjs";

const NUMERIC = /^[\s$€£₹¥+\-−~≈]*[\d.,]+\s*(%|k|K|m|M|b|B|x|X|h|hrs?|min|s|\/\w+)?\s*$/;

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 860 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const cols = (P.columns || []).slice(0, 4);
  const nc = cols.length;
  const rows = (P.rows || []).slice(0, top ? 4 : 6).map((r) => {
    const a = (r || []).slice(0, nc).map((x) => String(x ?? ""));
    while (a.length < nc) a.push("");
    return a;
  });
  const nr = rows.length;
  let hr = P.highlight_row == null ? nr - 1 : Math.min(nr - 1, Math.max(0, P.highlight_row));
  let hc = P.highlight_col == null ? nc - 1 : Math.min(nc - 1, Math.max(0, P.highlight_col));
  if (P.highlight_row === -1) hr = -1;

  // column widths ~ content length; numeric columns right-aligned
  const W = top ? 960 : 860;
  const padX = top ? 26 : 40;
  const inner = W - 2 * padX;
  const numeric = cols.map((_, j) => j > 0 && rows.filter((r) => NUMERIC.test(r[j]) || r[j] === "").length >= Math.ceil(nr * 0.6));
  const cellPad = top ? 12 : 18;
  const fsMax = top ? 30 : 54;
  const fsMin = top ? 24 : 34; // 34 only for dense 4-column tables that cannot fit larger
  const thFs = top ? 20 : 32;
  const isNum = (v) => NUMERIC.test(v);
  const maxLen = cols.map((h, j) => Math.max(1, ...rows.map((r) => (numeric[j] && !isNum(r[j]) ? Math.ceil(r[j].length / 2) : r[j].length))));
  const longWord = cols.map((h, j) => Math.max(1, ...rows.map((r) => Math.max(...r[j].split(/\s+/).map((w) => w.length)))));
  const thW = cols.map((h) => {
    // header may wrap to 2 lines: width of its longest word or half its length, whichever is larger
    const lw = Math.max(...h.split(/\s+/).map((w) => w.length));
    return Math.max(lw, top ? h.length : Math.ceil(h.length / 2)) * thFs * 0.66 + 2 * cellPad;
  });
  // pick the largest size where numeric columns fit unwrapped and text columns fit in <= 2 lines
  let fs = fsMax;
  let widths = [];
  let textLines = top ? 1 : 2;
  const solve = (L, size) => {
    const cw = size * 0.56;
    return cols.map((h, j) => numeric[j]
      ? Math.max(maxLen[j] * size * 0.53 + 2 * cellPad + 4, thW[j])
      : Math.max(longWord[j] * cw, ((maxLen[j] * cw) / L) * 1.12) + 2 * cellPad);
  };
  let need = solve(textLines, fs);
  for (; fs > fsMin; fs -= 2) {
    need = solve(textLines, fs);
    if (need.reduce((a, b) => a + b, 0) <= inner) break;
  }
  if (need.reduce((a, b) => a + b, 0) > inner && !top) {
    textLines = 3;
    need = solve(3, fs);
  }
  {
    const tot = need.reduce((a, b) => a + b, 0);
    const textCols = cols.map((_, j) => j).filter((j) => !numeric[j]);
    const spare = Math.max(0, inner - tot);
    const tw = textCols.reduce((a, j) => a + need[j], 0) || 1;
    widths = need.map((w, j) => (numeric[j] ? w : w + (spare * w) / tw));
    if (!textCols.length) widths = need.map((w) => w + spare / nc);
    const scale = Math.min(1, inner / widths.reduce((a, b) => a + b, 0));
    widths = widths.map((w) => Math.floor(w * scale));
  }
  fs = Math.max(fsMin, fs);
  const fr = widths.map((w) => w + "px").join(" ");
  const titleFs = top ? 30 : fit(P.title, inner - 90, 2, 58, 44, 0.56);
  const twoLine = !top && rows.some((r) => r.some((v, j) => !numeric[j] && v.length * fs * 0.54 > widths[j] - 2 * cellPad));
  const rowH = top ? Math.round(fs * 1.55) : twoLine ? Math.round(fs * 1.2 * Math.min(2, textLines) + 26) : Math.round(fs * 1.2 + 40);

  const css = `
${ui.css}
#${c}-head{display:flex;align-items:center;gap:${top ? 14 : 22}px;padding:${top ? "16px 26px 10px" : "40px 40px 22px"};}
#${c}-ico{width:${top ? 40 : 70}px;height:${top ? 40 : 70}px;border-radius:${top ? 12 : 20}px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--ink);
  background:linear-gradient(145deg, ${I(0.16)}, ${I(0.05)});border:1.5px solid ${I(0.14)};}
#${c}-tt{flex:1;min-width:0;}
#${c}-title{font-family:var(--font-caption);font-weight:800;font-size:${titleFs}px;line-height:1.08;letter-spacing:-.01em;${clamp(top ? 1 : 2)}}
#${c}-sub{margin-top:${top ? 2 : 8}px;font-family:var(--font-label);font-weight:var(--w-label);font-size:${top ? 20 : 34}px;color:${I(0.48)};letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#${c}-tbl{padding:${top ? "4px 26px 18px" : P.title ? "6px 40px 40px" : "36px 40px 40px"};}
.${c}-tr{position:relative;display:grid;grid-template-columns:${fr};align-items:center;}
.${c}-th{font-family:var(--font-label);font-weight:var(--w-label);font-size:${thFs}px;letter-spacing:.06em;text-transform:uppercase;color:${I(0.5)};
  padding:${top ? 8 : 14}px ${cellPad}px;align-self:end;line-height:1.15;${top ? "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" : clamp(2)}}
#${c}-hline{height:2px;background:linear-gradient(90deg, ${I(0.3)}, ${I(0.1)});}
.${c}-row{min-height:${rowH}px;border-bottom:1.5px solid ${I(0.07)};}
.${c}-row:nth-child(even) .${c}-zebra{opacity:1;}
.${c}-zebra{position:absolute;inset:0;border-radius:${top ? 10 : 16}px;background:${I(0.03)};opacity:0;}
.${c}-lift{position:absolute;inset:-2px -10px;border-radius:${top ? 12 : 20}px;background:linear-gradient(90deg, ${I(0.1)}, ${I(0.04)});border:1.5px solid ${I(0.14)};opacity:0;
  box-shadow:0 18px 40px -16px rgba(0,0,0,.8);}
.${c}-td{position:relative;padding:${top ? 4 : 8}px ${cellPad}px;font-family:var(--font-caption);font-weight:500;font-size:${fs}px;line-height:1.2;color:${I(0.86)};
  overflow-wrap:break-word;}
.${c}-td > span{position:relative;z-index:1;${clamp(top ? 1 : textLines)}}
.${c}-td.hot > span{overflow:visible;}
.${c}-td.num > span.n{display:block;white-space:nowrap;}
.${c}-pill{position:relative;display:inline-block;}
.${c}-td:first-child{font-weight:650;color:var(--ink);}
.${c}-td.num{text-align:right;font-variant-numeric:tabular-nums;}
.${c}-th.num{text-align:right;}
.${c}-hl{position:absolute;inset:${top ? "-3px -10px" : "-6px -16px"};border-radius:${top ? 10 : 16}px;background:linear-gradient(180deg, ${kit.rgba(pal.accent, 1)}, ${A(0.85)});
  box-shadow:0 0 ${top ? 24 : 50}px ${A(0.55)};z-index:0;transform-origin:${numeric[hc] ? "100%" : "0%"} 50%;}
.${c}-td.hot{font-weight:800;}
`;
  const th = cols.map((h, j) => `<div class="${c}-th${numeric[j] ? " num" : ""}">${kit.esc(h)}</div>`).join("");
  const body = rows
    .map((r, i) =>
      `<div class="${c}-tr ${c}-row" id="${c}-r${i}"><div class="${c}-zebra"></div>${i === hr ? `<div class="${c}-lift" id="${c}-lift"></div>` : ""}` +
      r.map((v, j) => {
        const hot = i === hr && j === hc;
        return `<div class="${c}-td${numeric[j] ? " num" : ""}${hot ? " hot" : ""}"${hot ? ` id="${c}-hot"` : ""}><span${numeric[j] && isNum(v) ? ` class="n"` : ""}>${hot ? `<span class="${c}-pill"><span class="${c}-hl" id="${c}-hl"></span><span style="position:relative">${kit.esc(v)}</span></span>` : kit.esc(v)}</span></div>`;
      }).join("") + `</div>`)
    .join("");
  const innerHtml = `
${P.title ? "" : "<!--"}<div id="${c}-head"><div id="${c}-ico">${icon(P.icon || "table-2", top ? 24 : 40, 2)}</div>
  <div id="${c}-tt"><div id="${c}-title">${kit.esc(P.title)}</div>${P.subtitle ? `<div id="${c}-sub">${kit.esc(P.subtitle)}</div>` : ""}</div></div>${P.title ? "" : "-->"}
<div id="${c}-tbl"><div class="${c}-tr" id="${c}-thr">${th}</div><div id="${c}-hline"></div><div id="${c}-rows">${body}</div></div>`;

  // ---- timeline ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const land = kit.keyTime(ctx, "land_at", 0.55);
  const r0 = 0.32;
  const rEnd = Math.max(r0 + 0.1, Math.min(land - 0.12, D - 0.8));
  const sp = Math.max(0.06, Math.min(0.22, (rEnd - r0) / Math.max(1, nr)));
  let js = ui.script;
  if (P.title) js += `tl.fromTo("${s}-head", {opacity:0, y:18}, {opacity:1, y:0, duration:0.35, ease:"power3.out"}, 0.12);\n`;
  js += `tl.fromTo("${s}-thr .${c}-th", {opacity:0, y:10}, {opacity:1, y:0, duration:0.25, ease:"power2.out", stagger:0.04}, 0.2);\n`;
  js += `tl.fromTo("${s}-hline", {scaleX:0, transformOrigin:"0% 50%"}, {scaleX:1, duration:0.45, ease:"power3.inOut"}, 0.22);\n`;
  rows.forEach((_, i) => {
    js += `tl.fromTo("${s}-r${i}", {opacity:0, x:-40}, {opacity:1, x:0, duration:0.32, ease:"power3.out"}, ${f(r0 + i * sp)});\n`;
  });
  if (hr >= 0) {
    const tm = Math.max(land, r0 + nr * sp + 0.05);
    js += `tl.fromTo("${s}-lift", {opacity:0, scaleY:0.7}, {opacity:1, scaleY:1, duration:0.3, ease:"power3.out"}, ${f(tm - 0.08)});\n`;
    js += `tl.fromTo("${s}-r${hr}", {scale:1}, {scale:1.035, duration:0.3, ease:"back.out(2)", immediateRender:false}, ${f(tm - 0.08)});\n`;
    js += `tl.fromTo("${s}-hl", {scaleX:0, opacity:1}, {scaleX:1, opacity:1, duration:0.32, ease:"power3.out"}, ${f(tm)});\n`;
    js += `tl.fromTo("${s}-hot", {color:"${kit.rgba(pal.ink, 0.86)}"}, {color:"${onAccent(pal)}", duration:0.15, ease:"none"}, ${f(tm + 0.08)});\n`;
    js += `tl.fromTo("${s}-hl", {boxShadow:"0 0 0px ${A(0.9)}"}, {boxShadow:"0 0 ${top ? 24 : 50}px ${A(0.55)}", duration:0.5, ease:"power2.out", immediateRender:false}, ${f(tm + 0.1)});\n`;
  }
  return kit.scene(ctx, { css, body: ui.wrap(innerHtml), script: js });
}
