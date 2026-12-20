// hook.title_card: a mixed-scale headline in the top band (y 230-560). Key words huge in the accent colour,
// the rest smaller caps; packed into centred lines at build time with real font metrics; all on screen by 0.3 s.
import { measure, vmetrics } from "../../ovl/_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const words = String(P.text).trim().split(/\s+/).filter(Boolean).slice(0, 12);
  let hi = new Set((P.highlight || []).filter((i) => i < words.length));
  if (!hi.size && words.length) {
    const d = words.findIndex((w) => /\d/.test(w));
    if (d >= 0) hi.add(d);
    else hi.add(words.reduce((b, w, i) => (w.replace(/\W/g, "").length > words[b].replace(/\W/g, "").length ? i : b), 0));
  }
  const MAXW = 960, MAXH = 316, TOP = 232, LS = 0.01, PUSH = 1.04;
  const wOf = (w, px) => measure(S, "emphasis", w, px, { upper: true, ls: LS });

  // Greedy pack at a width limit, then balance (narrowest limit with the same row count) to kill orphans.
  function packAt(small, big, gap, limit) {
    const rows = [];
    let cur = [], curW = 0;
    words.forEach((w, i) => {
      const isBig = hi.has(i);
      const px = isBig ? big : small;
      const ww = wOf(w, px);
      if (cur.length && curW + gap + ww > limit) { rows.push(cur); cur = []; curW = 0; }
      curW = cur.length ? curW + gap + ww : ww;
      cur.push({ w, px, ww, i, isBig });
    });
    if (cur.length) rows.push(cur);
    return rows;
  }
  const rowW = (r, gap) => r.reduce((a, x) => a + x.ww, 0) + gap * (r.length - 1);
  function pack(k, limit) {
    const small = Math.max(40, Math.round(76 * k)), big = Math.round(196 * k);
    const gap = Math.round(small * 0.3);
    const rows = packAt(small, big, gap, limit);
    const lh = rows.map((r) => Math.max(...r.map((x) => x.px)) * 0.88);
    const rg = Math.round(small * 0.26);
    const H = lh.reduce((a, b) => a + b, 0) + (rows.length - 1) * rg;
    const fits = H * PUSH <= MAXH && rows.every((r) => rowW(r, gap) <= MAXW) && rows.length <= 4;
    // Orphan penalty: a lone small word on the last row.
    const last = rows[rows.length - 1];
    const orphan = rows.length > 1 && last.length === 1 && !last[0].isBig;
    return { small, big, gap, rows, lh, rg, H, fits, score: big + small * 0.8 - (orphan ? 40 : 0) };
  }
  // Try every row-width target; for each, the largest scale that fits; keep the best-scoring layout.
  let L = null;
  for (let limit = 420; limit <= MAXW; limit += 30) {
    for (let k = 1.3; k > 0.3; k -= 0.03) {
      const t = pack(k, limit);
      if (t.fits) { if (!L || t.score > L.score) L = t; break; }
    }
  }
  if (!L) L = pack(0.3, MAXW);
  L.lines = L.rows;
  const vm = vmetrics(S, "emphasis");
  const over = Math.max(0, (vm.content - 0.88) / 2) * Math.max(...L.rows[0].map((x) => x.px));
  const y0 = TOP + over + (L.H * (PUSH - 1)) / 2 + Math.max(0, (MAXH - over - L.H * PUSH) / 2);

  const css = `
#${c}-scrim{position:absolute;left:0;top:0;width:1080px;height:760px;
  background:linear-gradient(180deg, rgba(0,0,0,.55), rgba(0,0,0,.32) 55%, transparent);}
#${c}-block{position:absolute;left:60px;top:${Math.round(y0)}px;width:${MAXW}px;transform-origin:50% 50%;}
#${c}-block .ln{display:flex;justify-content:center;align-items:flex-end;gap:${L.gap}px;white-space:nowrap;}
#${c}-block .w{display:inline-block;font-family:var(--font-emph);font-weight:var(--w-emph);text-transform:uppercase;letter-spacing:${LS}em;line-height:.88;
  color:var(--ink);text-shadow:0 6px 30px rgba(0,0,0,.55);}
#${c}-block .w.b{color:var(--accent);text-shadow:0 0 40px ${kit.rgba(pal.accent, 0.45)}, 0 8px 34px rgba(0,0,0,.6);}
`;
  const lines = L.lines
    .map((ln, li) => `<div class="ln" style="height:${Math.round(L.lh[li])}px;margin-top:${li ? L.rg : 0}px">${ln
      .map((x) => `<span id="${c}-w${x.i}" class="w${x.isBig ? " b" : ""}" style="font-size:${x.px}px">${kit.esc(x.w)}</span>`)
      .join("")}</div>`)
    .join("");
  const body = `<div id="${c}-scrim"></div><div id="${c}-block">${lines}</div>`;
  const s = `#${c}`;
  const D = ctx.duration;
  const smallIds = words.map((_, i) => i).filter((i) => !hi.has(i));
  const bigIds = [...hi];
  const script = `
VB.fadeIn(tl, "${s}-scrim", 0, {d:0.2});
${smallIds.length ? `tl.fromTo([${smallIds.map((i) => `"${s}-w${i}"`).join(",")}].join(","), {opacity:0, scale:1.25, filter:"blur(18px)"}, {opacity:1, scale:1, filter:"blur(0px)", duration:0.2, ease:"power3.out", stagger:${Math.min(0.03, 0.12 / Math.max(1, smallIds.length)).toFixed(3)}}, 0);` : ""}
${bigIds.map((i, k) => `VB.slam(tl, "${s}-w${i}", ${(0.1 + k * 0.04).toFixed(3)}, {from:1.8, d:0.16, kick:5});`).join("\n")}
VB.pushIn(tl, "${s}-block", 0.32, {from:1, to:${PUSH}, d:${Math.max(0.3, D - 0.55).toFixed(3)}});
${bigIds.map((i) => `tl.fromTo("${s}-w${i}", {textShadow:"0 0 40px ${kit.rgba(pal.accent, 0.45)}, 0 8px 34px rgba(0,0,0,.6)"}, {textShadow:"0 0 70px ${kit.rgba(pal.accent, 0.75)}, 0 8px 34px rgba(0,0,0,.6)", duration:${Math.max(0.2, (D - 0.9) / 2).toFixed(3)}, yoyo:true, repeat:1, ease:"sine.inOut"}, 0.4);`).join("\n")}
VB.blurOut(tl, "${s}-block", ${Math.max(0, D - 0.2).toFixed(3)}, {d:0.18});
VB.fadeOut(tl, "${s}-scrim", ${Math.max(0, D - 0.2).toFixed(3)}, {d:0.18});
`;
  return kit.scene(ctx, { css, body, script });
}
