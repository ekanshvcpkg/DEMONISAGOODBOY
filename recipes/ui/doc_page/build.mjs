// ui.doc_page: a document in a dark editor window, tilted in space. Title and paragraphs settle in,
// the page scrolls gently, then one key sentence gets a word-by-word marker sweep in the accent colour on land_at
// while the rest of the page dims (focus pull).
import { shell, icon, lines, fit, clamp, onAccent } from "../_shared.mjs";

function findSpan(paras, h) {
  if (!h) return null;
  for (let p = 0; p < paras.length; p++) {
    let i = paras[p].indexOf(h);
    if (i < 0) i = paras[p].toLowerCase().indexOf(h.toLowerCase());
    if (i >= 0) return { p, i, len: h.length };
  }
  return null;
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 880 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const paras = (P.paragraphs || []).slice(0, top ? 1 : 3).map(String);
  const W = top ? 960 : 880;
  const padX = top ? 30 : 56;
  const tw = W - 2 * padX;
  const hit = findSpan(top ? (P.paragraphs || []).map(String) : paras, String(P.highlight || "").trim());
  // In the top card show only the paragraph that holds the highlight
  const shown = top && hit ? [(P.paragraphs || [])[hit.p]] : paras;
  const hp = top && hit ? 0 : hit ? hit.p : -1;

  const titleFs = top ? 32 : fit(P.title, tw, 2, 64, 46, 0.56);
  let shownP = shown.slice();
  let bodyFs = top ? 28 : 46;
  let ghost = !top;
  const LH = 1.42;
  const GAP = 22;
  if (!top) {
    const titleH = titleFs * 1.08 * Math.min(2, lines(P.title, tw, titleFs, 0.56));
    const fixed = 88 + 90 + titleH + (P.meta ? 18 + 30 + 46 : 18) + 31;
    const height = (ps, fs, g) => fixed + ps.reduce((a, t) => a + lines(t, tw, fs, 0.52) * fs * LH + GAP, 0) + (g ? 110 : 0);
    const LIMIT = 1150;
    while (bodyFs > 40 && height(shownP, bodyFs, ghost) > LIMIT) bodyFs -= 2;
    if (height(shownP, bodyFs, ghost) > LIMIT) ghost = false;
    while (shownP.length > 1 && height(shownP, bodyFs, ghost) > LIMIT) {
      // drop the last paragraph that does not hold the highlight
      let k = shownP.length - 1;
      if (k === hp) k--;
      if (k < 0) break;
      shownP.splice(k, 1);
    }
  }
  const hpi = hit ? shownP.indexOf(shown[hp]) : -1;
  const paraHtml = shownP
    .map((t, pi) => {
      if (pi !== hpi || !hit) return `<p class="${c}-p">${kit.esc(t)}</p>`;
      const i = top ? t.toLowerCase().indexOf(String(P.highlight).trim().toLowerCase()) : hit.i;
      const pre = t.slice(0, i);
      const mid = t.slice(i, i + hit.len);
      const post = t.slice(i + hit.len);
      const words = mid.split(/\s+/).filter((x) => x.length);
      const m = words.map((w, k) => `<span class="${c}-mk">${kit.esc(w)}${k < words.length - 1 ? " " : ""}</span>`).join("");
      return `<p class="${c}-p ${c}-hp">${kit.esc(pre)}<span id="${c}-mark">${m}</span>${kit.esc(post)}</p>`;
    })
    .join("");

  const css = `
${ui.css}
#${c}-page{position:relative;padding:${top ? "18px 30px 20px" : "50px 56px 40px"};}
#${c}-scroll{position:relative;}
#${c}-title{font-family:var(--font-caption);font-weight:800;font-size:${titleFs}px;line-height:1.08;letter-spacing:-.015em;color:var(--ink);${clamp(top ? 1 : 2)}}
#${c}-meta{display:flex;align-items:center;gap:14px;margin:${top ? "6px 0 10px" : "18px 0 30px"};font-family:var(--font-label);font-weight:var(--w-label);
  font-size:${top ? 20 : 34}px;color:${I(0.45)};letter-spacing:.02em;white-space:nowrap;overflow:hidden;}
#${c}-meta .pill{padding:${top ? "2px 10px" : "4px 16px"};border-radius:999px;border:1.5px solid ${I(0.16)};color:${I(0.6)};}
#${c}-rule{height:1.5px;background:${I(0.1)};margin-bottom:${top ? 10 : 30}px;}
.${c}-p{font-family:var(--font-caption);font-weight:450;font-size:${bodyFs}px;line-height:${LH};color:${I(0.62)};margin-bottom:${top ? 0 : GAP}px;
  ${top ? clamp(3) : ""}overflow-wrap:break-word;}
.${c}-hp{color:${I(0.8)};}
.${c}-mk{color:var(--ink);font-weight:650;border-radius:.16em;padding:0 .1em;margin:0 -.1em;
  background-image:linear-gradient(180deg, transparent 6%, ${A(0.95)} 6%, ${A(0.85)} 94%, transparent 94%);background-repeat:no-repeat;background-size:0% 100%;
  -webkit-box-decoration-break:clone;box-decoration-break:clone;}
#${c}-ghost{display:flex;flex-direction:column;gap:22px;margin-top:6px;
  -webkit-mask-image:linear-gradient(180deg,#000,transparent);mask-image:linear-gradient(180deg,#000,transparent);}
#${c}-ghost i{display:block;height:22px;border-radius:11px;background:${I(0.07)};}
#${c}-side{position:absolute;left:${top ? 12 : 22}px;width:${top ? 4 : 6}px;border-radius:3px;background:${kit.rgba(pal.accent, 1)};box-shadow:0 0 18px ${A(0.8)};}
`;
  const inner = `
${top ? "" : ui.bar(P.doc_name || "notes.md")}
<div id="${c}-page"><div id="${c}-scroll">
  <div id="${c}-title">${kit.esc(P.title)}</div>
  ${top ? "" : `${P.meta ? `<div id="${c}-meta"><span>${kit.esc(P.meta)}</span><span class="pill">${icon("pencil-line", 26, 2)}</span></div>` : `<div style="height:18px"></div>`}<div id="${c}-rule"></div>`}
  ${top ? `<div style="height:8px"></div>` : ""}
  ${paraHtml}
  ${!ghost ? "" : `<div id="${c}-ghost"><i style="width:96%"></i><i style="width:88%"></i><i style="width:64%"></i></div>`}
</div></div>`;

  // ---- timeline ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const land = kit.keyTime(ctx, "land_at", 0.45);
  let js = ui.script;
  js += `tl.fromTo("${s}-title", {opacity:0, y:24}, {opacity:1, y:0, duration:0.4, ease:"power3.out"}, 0.14);\n`;
  if (!top && P.meta) js += `tl.fromTo("${s}-meta", {opacity:0}, {opacity:1, duration:0.3}, 0.24);\n`;
  if (!top) js += `tl.fromTo("${s}-rule", {scaleX:0, transformOrigin:"0% 50%"}, {scaleX:1, duration:0.5, ease:"power3.inOut"}, 0.24);\n`;
  js += `tl.fromTo("${s}-page .${c}-p", {opacity:0, y:20}, {opacity:1, y:0, duration:0.4, ease:"power3.out", stagger:0.08}, 0.26);\n`;
  if (ghost) js += `tl.fromTo("${s}-ghost", {opacity:0}, {opacity:1, duration:0.4}, 0.45);\n`;
  js += `tl.fromTo("${s}-scroll", {y:${top ? 0 : 16}}, {y:${top ? -4 : -18}, duration:${f(D)}, ease:"none"}, 0);\n`;
  if (hit) {
    const nW = (String(P.highlight).match(/\S+/g) || []).length;
    const sweep = Math.min(0.7, 0.12 + nW * 0.06);
    const tm = Math.max(0.55, Math.min(land, D - sweep - 0.35));
    js += `tl.fromTo("${s}-page .${c}-p:not(.${c}-hp), ${s}-title", {opacity:1}, {opacity:0.4, duration:0.4, ease:"power2.out", immediateRender:false}, ${f(tm)});\n`;
    js += `tl.fromTo("${s}-mark .${c}-mk", {backgroundSize:"0% 100%"}, {backgroundSize:"100% 100%", duration:${f(sweep / Math.max(1, nW) * 1.6)}, ease:"none", stagger:${f(sweep / Math.max(1, nW))}}, ${f(tm)});\n`;
    js += `tl.fromTo("${s}-mark .${c}-mk", {color:"${kit.rgba(pal.ink, 1)}"}, {color:"${onAccent(pal)}", duration:0.12, ease:"none", stagger:${f(sweep / Math.max(1, nW))}}, ${f(tm + 0.05)});\n`;
    js += `tl.fromTo("${s}-mark", {scale:1}, {scale:1.012, duration:0.35, yoyo:true, repeat:1, ease:"sine.inOut"}, ${f(tm + sweep)});\n`;
  }
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
