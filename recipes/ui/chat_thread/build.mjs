// ui.chat_thread: a generic messaging thread on a tilted glass card. Bubbles arrive in sequence (the thread
// scrolls up as it grows), a typing indicator precedes the key message, which lands in the accent colour on land_at.
// Motion adapted from the HyperFrames thread-message-stack block (Apache-2.0): per-row offset restack.
import { shell, icon, initials, lines, clamp, onAccent } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 880 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const msgs = (P.messages || []).slice(0, 6);
  const n = msgs.length;
  const k = Math.min(n - 1, Math.max(0, P.key_index == null || P.key_index < 0 ? n - 1 : P.key_index));

  // Metrics (build-time layout so the scroll offsets are deterministic).
  const M = top
    ? { fs: 30, lh: 1.26, py: 13, px: 22, gap: 10, inner: 960 - 40, maxW: 0.7, head: 70, comp: 0, vMin: 282, vMax: 282, pt: 12, pb: 14, stamp: 0 }
    : { fs: 44, lh: 1.28, py: 22, px: 32, gap: 18, inner: 880 - 64, maxW: 0.8, head: 128, comp: 118, vMin: 380, vMax: 820, pt: 26, pb: 26, stamp: 64 };
  const bubbleMax = Math.round(M.inner * M.maxW);
  const textW = bubbleMax - 2 * M.px;
  const maxLines = top ? 2 : 4;
  const rows = msgs.map((m, i) => {
    const nl = Math.min(maxLines, lines(m.text, textW, M.fs, "auto"));
    const h = Math.round(nl * M.fs * M.lh + 2 * M.py);
    return { ...m, nl, h, me: m.from === "me", key: i === k };
  });
  let y = M.stamp;
  for (const r of rows) {
    r.top = y;
    y += r.h + M.gap;
  }
  const total = y - M.gap;
  const V = Math.round(Math.min(M.vMax, Math.max(M.vMin, total + M.pt + M.pb)));
  const dotsH = Math.round(M.fs * M.lh + 2 * M.py);
  // column offset so that `bottom` sits at the viewport bottom (never pushes content below the top)
  const offFor = (bottom) => Math.min(0, V - M.pb - M.pt - bottom);

  const keyText = onAccent(pal);
  const css = `
${ui.css}
#${c}-head{display:flex;align-items:center;gap:${top ? 14 : 22}px;height:${M.head}px;padding:0 ${top ? 22 : 32}px;border-bottom:1.5px solid ${I(0.08)};
  background:linear-gradient(180deg, ${I(0.06)}, ${I(0)});}
#${c}-head .back{color:${I(0.55)};display:flex;}
#${c}-av{width:${top ? 46 : 76}px;height:${top ? 46 : 76}px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(145deg, ${I(0.3)}, ${I(0.08)});border:1.5px solid ${I(0.16)};
  font-family:var(--font-caption);font-weight:700;font-size:${top ? 19 : 30}px;color:var(--ink);letter-spacing:.02em;}
#${c}-who{flex:1;min-width:0;display:flex;flex-direction:column;gap:${top ? 0 : 2}px;}
#${c}-name{font-family:var(--font-caption);font-weight:700;font-size:${top ? 28 : 44}px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#${c}-stat{font-family:var(--font-caption);font-weight:500;font-size:${top ? 22 : 34}px;line-height:1.15;color:${I(0.5)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#${c}-head .ic{color:${I(0.5)};display:flex;gap:${top ? 18 : 30}px;}
#${c}-view{position:relative;height:${V}px;overflow:hidden;
  -webkit-mask-image:linear-gradient(180deg, transparent 0, #000 ${top ? 18 : 40}px, #000 100%);mask-image:linear-gradient(180deg, transparent 0, #000 ${top ? 18 : 40}px, #000 100%);}
#${c}-col{position:absolute;left:${top ? 20 : 32}px;right:${top ? 20 : 32}px;top:${M.pt}px;height:${total}px;}
.${c}-stamp{position:absolute;left:0;right:0;top:0;text-align:center;font-family:var(--font-label);font-weight:var(--w-label);font-size:34px;color:${I(0.42)};letter-spacing:.04em;}
.${c}-row{position:absolute;left:0;right:0;display:flex;}
.${c}-row.me{justify-content:flex-end;}
.${c}-b{position:relative;max-width:${bubbleMax}px;padding:${M.py}px ${M.px}px;display:flex;align-items:center;
  font-family:var(--font-caption);font-weight:500;font-size:${M.fs}px;line-height:${M.lh};letter-spacing:-.005em;}
.${c}-b span{${clamp(maxLines)}overflow-wrap:anywhere;}
.${c}-row.them .${c}-b{background:linear-gradient(180deg, ${I(0.13)}, ${I(0.085)});border:1.5px solid ${I(0.08)};color:var(--ink);
  border-radius:${top ? 24 : 36}px ${top ? 24 : 36}px ${top ? 24 : 36}px ${top ? 8 : 12}px;transform-origin:0% 100%;}
.${c}-row.me .${c}-b{background:linear-gradient(180deg, ${I(0.95)}, ${I(0.82)});color:${pal.bg};
  border-radius:${top ? 24 : 36}px ${top ? 24 : 36}px ${top ? 8 : 12}px ${top ? 24 : 36}px;transform-origin:100% 100%;}
.${c}-row .${c}-b.key{background:linear-gradient(180deg, ${kit.rgba(pal.accent, 1)}, ${A(0.86)});color:${keyText};border-color:transparent;
  box-shadow:0 0 0 0 ${A(0)}, 0 ${top ? 8 : 18}px ${top ? 30 : 60}px -10px ${A(0.55)};font-weight:600;}
#${c}-dots{position:absolute;left:0;display:flex;gap:${top ? 8 : 12}px;align-items:center;height:${dotsH}px;padding:0 ${M.px + 4}px;
  background:linear-gradient(180deg, ${I(0.13)}, ${I(0.085)});border:1.5px solid ${I(0.08)};border-radius:${top ? 24 : 36}px ${top ? 24 : 36}px ${top ? 24 : 36}px ${top ? 8 : 12}px;transform-origin:0% 100%;}
#${c}-dots.me{left:auto;right:0;background:${I(0.85)};}
#${c}-dots i{display:block;width:${top ? 11 : 15}px;height:${top ? 11 : 15}px;border-radius:50%;background:${I(0.7)};}
#${c}-dots.me i{background:${kit.rgba(pal.bg, 0.6)};}
#${c}-comp{display:flex;align-items:center;gap:20px;height:${M.comp}px;padding:0 32px;border-top:1.5px solid ${I(0.08)};}
#${c}-field{flex:1;height:72px;border-radius:36px;border:1.5px solid ${I(0.14)};background:${I(0.04)};display:flex;align-items:center;padding:0 30px;
  font-family:var(--font-caption);font-weight:500;font-size:36px;color:${I(0.38)};}
#${c}-send{width:72px;height:72px;border-radius:50%;background:${I(0.9)};color:${pal.bg};display:flex;align-items:center;justify-content:center;flex:none;}
`;
  const rowHtml = rows
    .map(
      (r, i) => `<div class="${c}-row ${r.me ? "me" : "them"}" id="${c}-r${i}" style="top:${r.top}px;height:${r.h}px">` +
        `<div class="${c}-b${r.key ? " key" : ""}" id="${c}-b${i}" style="height:${r.h}px"><span>${kit.esc(r.text)}</span></div></div>`
    )
    .join("");
  const keyRow = rows[k];
  const dots = `<div id="${c}-dots" class="${keyRow.me ? "me" : ""}" style="top:${keyRow.top}px"><i></i><i></i><i></i></div>`;
  const inner = `
<div id="${c}-head"><span class="back">${icon("chevron-left", top ? 30 : 46, 2.4)}</span>
  <div id="${c}-av">${kit.esc(initials(P.name))}</div>
  <div id="${c}-who"><div id="${c}-name">${kit.esc(P.name)}</div>${P.status && !top ? `<div id="${c}-stat">${kit.esc(P.status)}</div>` : ""}</div>
  <span class="ic">${icon("phone", top ? 28 : 42, 2)}${top ? "" : icon("video", 42, 2)}</span></div>
<div id="${c}-view"><div id="${c}-col">${!top ? `<div class="${c}-stamp">${kit.esc(P.time)}</div>` : ""}${rowHtml}${dots}</div></div>
${top ? "" : `<div id="${c}-comp"><div id="${c}-field">Message</div><div id="${c}-send">${icon("arrow-up", 38, 2.6)}</div></div>`}`;

  // ---- timeline ----
  const D = ctx.duration;
  const land = kit.keyTime(ctx, "land_at", 0.62);
  const dotsLead = Math.min(0.5, Math.max(0.22, land - 0.3));
  const preEnd = land - dotsLead - 0.04;
  const t0 = 0.22;
  const arr = new Array(n);
  if (k > 0) {
    const sp = Math.max(0.07, Math.min(0.62, (preEnd - t0) / Math.max(1, k - 1)));
    for (let i = 0; i < k; i++) arr[i] = t0 + i * sp;
  }
  arr[k] = land;
  const after = n - 1 - k;
  if (after > 0) {
    const room = Math.max(0.2, D - 0.5 - (land + 0.35));
    const sp = Math.min(0.55, room / after);
    for (let j = 1; j <= after; j++) arr[k + j] = land + 0.2 + j * sp;
  }
  const f = (x) => Number(x).toFixed(3);
  let js = ui.script;
  // initial column offset
  js += `tl.fromTo("${s}-col", {y:0}, {y:0, duration:0.01}, 0);\n`;
  let prevOff = 0;
  const shiftTo = (off, t, d = 0.3) => {
    if (Math.abs(off - prevOff) < 0.5) return;
    js += `tl.fromTo("${s}-col", {y:${prevOff}}, {y:${off}, duration:${d}, ease:"power3.out", immediateRender:false}, ${f(t)});\n`;
    prevOff = off;
  };
  rows.forEach((r, i) => {
    const t = arr[i];
    if (i === k) {
      // typing indicator, then the key bubble replaces it
      const td = Math.max(0.1, land - dotsLead);
      shiftTo(offFor(r.top + dotsH), td - 0.02, 0.26);
      js += `tl.fromTo("${s}-dots", {opacity:0, scale:0.5}, {opacity:1, scale:1, duration:0.22, ease:"back.out(2)"}, ${f(td)});\n`;
      js += `tl.fromTo("${s}-dots i", {y:0, opacity:0.45}, {y:${top ? -5 : -8}, opacity:1, duration:0.16, ease:"sine.inOut", stagger:0.08, yoyo:true, repeat:${Math.max(1, Math.round((dotsLead - 0.1) / 0.16) | 1)}}, ${f(td + 0.08)});\n`;
      js += `tl.fromTo("${s}-dots", {opacity:1}, {opacity:0, scale:0.7, duration:0.12, ease:"power2.in", immediateRender:false}, ${f(t - 0.06)});\n`;
      shiftTo(offFor(r.top + r.h), t - 0.04, 0.34);
      js += `tl.fromTo("${s}-b${i}", {opacity:0, scale:0.55, y:${top ? 6 : 14}}, {opacity:1, scale:1, y:0, duration:0.34, ease:"back.out(1.7)"}, ${f(t)});\n`;
      js += `tl.fromTo("${s}-b${i}", {boxShadow:"0 0 0 0px ${A(0.55)}, 0 ${top ? 8 : 18}px ${top ? 30 : 60}px -10px ${A(0.55)}"}, {boxShadow:"0 0 0 ${top ? 10 : 18}px ${A(0)}, 0 ${top ? 8 : 18}px ${top ? 30 : 60}px -10px ${A(0.55)}", duration:0.6, ease:"power2.out", immediateRender:false}, ${f(t + 0.12)});\n`;
    } else {
      shiftTo(offFor(r.top + r.h), t - 0.02, 0.3);
      js += `tl.fromTo("${s}-b${i}", {opacity:0, scale:0.7, x:${r.me ? 30 : -30}}, {opacity:1, scale:1, x:0, duration:0.3, ease:"back.out(1.5)"}, ${f(t)});\n`;
    }
  });
  if (!top) js += `tl.fromTo("${s}-head", {opacity:0, y:-16}, {opacity:1, y:0, duration:0.35, ease:"power3.out"}, 0.12);\n`;
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
