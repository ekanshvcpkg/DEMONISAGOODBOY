// ui.notification_stack: lock-screen style notifications cascade in from the top; each new banner pushes the
// stack down, older ones collapse into a deck behind the third. The key notification lands on land_at with an
// accent app icon and glow. Generic app icons are Lucide (ISC), inlined at build time.
// Restack motion adapted from the HyperFrames notification-cascade block (Apache-2.0).
import { shell, icon, clamp, lines } from "../_shared.mjs";

const DEFAULT_ICONS = ["message-circle", "mail", "calendar", "trending-up", "wallet"];

export default function build(ctx, kit) {
  const P = ctx.props;
  const top = ctx.layout === "AROLL_TOP_CARD";
  const ui = shell(ctx, kit, { cardW: 880, tilt: top ? [10, -4, 2, -2, 1, 2] : [24, -12, 7, -6, 3, 5], push: top ? 1.02 : 1.04 });
  const { c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const list = (P.notifications || []).slice(0, 5);
  const n = list.length;
  const k = Math.min(n - 1, Math.max(0, P.key_index == null ? n - 1 : P.key_index));
  const showClock = !top && P.clock !== "";

  // geometry (fixed heights -> deterministic restack)
  const M = top
    ? { H: 150, gap: 12, pad: 18, ico: 56, appFs: 22, tFs: 30, bFs: 28, bLines: 1, deck: 16, slots: 2, W: 940 }
    : { H: 262, gap: 22, pad: 30, ico: 84, appFs: 32, tFs: 44, bFs: 40, bLines: 2, deck: 26, slots: 3, W: 880 };
  // banner height from content: body lines actually needed (0..bLines)
  const textW = M.W - 2 * (M.pad + 4) - M.ico - (top ? 16 : 24);
  const bl = Math.max(0, ...list.map((it) => (it.body ? Math.min(M.bLines, lines(it.body, textW, M.bFs, "auto")) : 0)));
  M.H = Math.round(2 * M.pad + M.appFs * 1.3 + (top ? 2 : 8) + M.tFs * 1.18 + (bl ? (top ? 0 : 4) + bl * M.bFs * 1.28 : 0) + (top ? 4 : 10));
  M.H = Math.max(M.H, M.ico + 2 * M.pad);
  const pitch = M.H + M.gap;
  const slotY = (sl) => (sl < M.slots ? sl * pitch : (M.slots - 1) * pitch + M.deck);
  const slotS = (sl) => (sl < M.slots ? 1 : 0.94);
  const slotO = (sl) => (sl < M.slots ? 1 : sl === M.slots ? 0.6 : 0);
  const stackH = slotY(Math.min(n - 1, M.slots)) + M.H;
  const clockH = showClock ? 236 : 0;

  const css = `
${ui.css}
#${c}-card{background:none !important;border:0 !important;box-shadow:none !important;overflow:visible !important;}
#${c}-sheen{display:none;}
#${c}-clock{height:${clockH}px;text-align:center;color:var(--ink);}
#${c}-time{font-family:var(--font-caption);font-weight:250;font-size:150px;line-height:1;letter-spacing:-.02em;}
#${c}-date{margin-top:10px;font-family:var(--font-caption);font-weight:600;font-size:40px;color:${I(0.66)};}
#${c}-stack{position:relative;height:${top ? 330 : stackH}px;${top ? "margin-top:10px;" : ""}}
.${c}-n{position:absolute;left:0;right:0;top:0;height:${M.H}px;border-radius:${top ? 26 : 40}px;padding:${M.pad}px ${M.pad + 4}px;
  display:flex;gap:${top ? 16 : 24}px;align-items:flex-start;transform-origin:50% 100%;
  background:linear-gradient(180deg, ${kit.rgba(mixHex(pal.bg, pal.ink, 0.16), 0.96)}, ${kit.rgba(mixHex(pal.bg, pal.ink, 0.1), 0.96)});
  border:1.5px solid ${I(0.13)};box-shadow:inset 0 1.5px 0 ${I(0.12)}, 0 ${top ? 14 : 30}px ${top ? 30 : 60}px -12px rgba(0,0,0,.85);}
.${c}-ic{flex:none;width:${M.ico}px;height:${M.ico}px;border-radius:${top ? 16 : 24}px;display:flex;align-items:center;justify-content:center;color:var(--ink);
  background:linear-gradient(150deg, ${I(0.28)}, ${I(0.08)});border:1.5px solid ${I(0.16)};}
.${c}-n.key .${c}-ic{background:linear-gradient(150deg, ${kit.rgba(pal.accent, 1)}, ${A(0.55)});border-color:${A(0.9)};box-shadow:0 0 ${top ? 20 : 34}px ${A(0.6)};color:#fff;}
.${c}-glow{position:absolute;inset:-2px;border-radius:inherit;border:2px solid ${A(0.7)};box-shadow:0 0 ${top ? 24 : 50}px ${A(0.35)};opacity:0;}
.${c}-tx{flex:1;min-width:0;}
.${c}-hd{display:flex;align-items:baseline;gap:16px;font-family:var(--font-label);font-weight:var(--w-label);font-size:${M.appFs}px;letter-spacing:.08em;text-transform:uppercase;color:${I(0.52)};height:${Math.round(M.appFs * 1.3)}px;}
.${c}-app{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.${c}-tm{flex:none;text-transform:none;letter-spacing:.02em;}
.${c}-t{margin-top:${top ? 2 : 8}px;font-family:var(--font-caption);font-weight:750;font-size:${M.tFs}px;line-height:1.18;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.${c}-b{margin-top:${top ? 0 : 4}px;font-family:var(--font-caption);font-weight:450;font-size:${M.bFs}px;line-height:1.28;color:${I(0.72)};${clamp(M.bLines)}}
`;
  const items = list
    .map((it, i) => {
      const ic = icon(it.icon || DEFAULT_ICONS[i % DEFAULT_ICONS.length], top ? 30 : 44, 2);
      return `<div class="${c}-n${i === k ? " key" : ""}" id="${c}-n${i}" style="z-index:${i + 1}">${i === k ? `<div class="${c}-glow" id="${c}-glow"></div>` : ""}
  <div class="${c}-ic">${ic}</div>
  <div class="${c}-tx"><div class="${c}-hd"><span class="${c}-app">${kit.esc(it.app || "App")}</span><span class="${c}-tm">${kit.esc(it.time || "now")}</span></div>
  <div class="${c}-t">${kit.esc(it.title)}</div>${it.body ? `<div class="${c}-b">${kit.esc(it.body)}</div>` : ""}</div></div>`;
    })
    .join("");
  const inner = `${showClock ? `<div id="${c}-clock"><div id="${c}-time">${kit.esc(P.clock || "9:41")}</div>${P.date ? `<div id="${c}-date">${kit.esc(P.date)}</div>` : ""}</div>` : ""}
<div id="${c}-stack">${items}</div>`;

  // ---- timeline: arrival order = list order; newest goes to slot 0 ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const land = kit.keyTime(ctx, "land_at", 0.6);
  const t0 = 0.28;
  const arr = new Array(n);
  if (k > 0) {
    const sp = Math.max(0.12, Math.min(0.55, (land - 0.2 - t0) / k));
    for (let i = 0; i < k; i++) arr[i] = t0 + i * sp;
  }
  arr[k] = Math.max(land, k > 0 ? arr[k - 1] + 0.14 : t0);
  for (let i = k + 1; i < n; i++) arr[i] = Math.min(D - 0.6, arr[i - 1] + Math.max(0.18, Math.min(0.5, (D - 0.7 - arr[k]) / (n - k))));
  let js = ui.script;
  if (showClock) js += `tl.fromTo("${s}-clock", {opacity:0, y:-30, filter:"blur(10px)"}, {opacity:1, y:0, filter:"blur(0px)", duration:0.45, ease:"power3.out"}, 0.05);\n`;
  // initial hidden state for all
  for (let i = 0; i < n; i++) js += `tl.set("${s}-n${i}", {opacity:0, y:${-(top ? 60 : 120)}, scale:0.92}, 0);\n`;
  const state = new Array(n).fill(null); // current slot per notification
  for (let m = 0; m < n; m++) {
    const t = arr[m];
    // newcomer drops into slot 0
    js += `tl.fromTo("${s}-n${m}", {opacity:0, y:${-(top ? 40 : 70)}, scale:0.86}, {opacity:1, y:0, scale:1, duration:0.4, ease:"back.out(1.4)", immediateRender:false}, ${f(t)});\n`;
    state[m] = 0;
    // everyone older shifts one slot down
    for (let i = m - 1; i >= 0; i--) {
      const from = state[i];
      const to = from + 1;
      js += `tl.fromTo("${s}-n${i}", {y:${slotY(from)}, scale:${slotS(from).toFixed(3)}, opacity:${slotO(from).toFixed(2)}}, {y:${slotY(to)}, scale:${slotS(to).toFixed(3)}, opacity:${slotO(to).toFixed(2)}, duration:0.38, ease:"power3.out", immediateRender:false}, ${f(t)});\n`;
      state[i] = to;
    }
    if (m === k) {
      js += `tl.fromTo("${s}-glow", {opacity:0, scale:1}, {opacity:1, scale:1.0, duration:0.25, ease:"power2.out"}, ${f(t + 0.18)});\n`;
      js += `tl.fromTo("${s}-n${k} .${c}-ic", {scale:0.6, rotation:-12}, {scale:1, rotation:0, duration:0.45, ease:"back.out(2.4)", immediateRender:false}, ${f(t + 0.08)});\n`;
    }
  }
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}

function mixHex(a, b, t) {
  const h = (x) => {
    const s = x.replace("#", "");
    const n = parseInt(s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const A = h(a), B = h(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
