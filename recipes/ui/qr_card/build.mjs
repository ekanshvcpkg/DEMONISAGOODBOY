// ui.qr_card: a scannable QR code (encoded at build time by ../_qr.mjs: byte mode, ECC M, v1-6) on a light plate
// inside a glass card with a title and the short URL. The code irises in, accent corner brackets lock on and a
// scan line sweeps across it on land_at. The code stays fully visible and flat-enough to scan while held.
import { shell, icon, fit, clamp } from "../_shared.mjs";
import { qrSvg } from "../_qr.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const top = ctx.layout === "AROLL_TOP_CARD";
  // gentle tilt only: the code must stay scannable on screen
  const ui = shell(ctx, kit, { cardW: 800, tilt: top ? [10, -4, 1, -1, 0, 1] : [22, -12, 4, -3, 1, 2], push: top ? 1.02 : 1.05 });
  const { c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const url = String(P.url || "");
  const label = String(P.label || url.replace(/^https?:\/\//i, "").replace(/\/$/, ""));
  const qrPx = top ? 250 : 540;
  const plateBg = pal.ink;
  const qr = qrSvg(url, qrPx, pal.bg, plateBg, { quiet: 3 });
  const W = top ? 960 : 800;
  const tw = top ? W - qrPx - 3 * 26 - 28 : W - 2 * 56;
  const titleFs = P.title ? (top ? fit(P.title, tw, 2, 46, 30, 0.55) : fit(P.title, tw, 2, 66, 46, 0.55)) : 0;
  const urlFs = top ? fit(label, tw - 60, 1, 32, 28, 0.56) : fit(label, W - 2 * 56 - 110, 1, 44, 34, 0.56);
  const br = top ? 22 : 40; // bracket arm
  const css = `
${ui.css}
#${c}-in{display:flex;${top ? "flex-direction:row;align-items:center;gap:34px;padding:30px 32px;" : "flex-direction:column;align-items:center;padding:48px 56px 50px;"}}
#${c}-txt{${top ? "flex:1;min-width:0;display:flex;flex-direction:column;gap:14px;" : "display:flex;flex-direction:column;align-items:center;text-align:center;"}}
#${c}-eye{display:inline-flex;align-items:center;gap:12px;font-family:var(--font-label);font-weight:var(--w-label);font-size:${top ? 28 : 34}px;letter-spacing:.16em;text-transform:uppercase;color:${I(0.55)};}
#${c}-eye i{display:block;width:${top ? 10 : 14}px;height:${top ? 10 : 14}px;border-radius:50%;background:${kit.rgba(pal.accent, 1)};box-shadow:0 0 14px ${A(0.9)};}
#${c}-title{margin-top:${top ? 0 : 16}px;font-family:var(--font-caption);font-weight:800;font-size:${titleFs}px;line-height:1.06;letter-spacing:-.015em;color:var(--ink);${clamp(2)}}
#${c}-sub{margin-top:${top ? 0 : 12}px;font-family:var(--font-caption);font-weight:500;font-size:${top ? 26 : 40}px;line-height:1.25;color:${I(0.6)};${clamp(2)}}
#${c}-plate{position:relative;flex:none;${top ? "order:-1;" : "margin:38px 0 34px;"}width:${qrPx + (top ? 24 : 40)}px;height:${qrPx + (top ? 24 : 40)}px;padding:${top ? 12 : 20}px;border-radius:${top ? 20 : 34}px;
  background:${plateBg};box-shadow:0 ${top ? 10 : 24}px ${top ? 30 : 60}px -10px rgba(0,0,0,.8), 0 0 0 ${top ? 5 : 8}px ${I(0.06)};}
#${c}-code{width:${qrPx}px;height:${qrPx}px;}
#${c}-code svg{display:block;width:100%;height:100%;border-radius:${top ? 8 : 14}px;}
.${c}-br{position:absolute;width:${br}px;height:${br}px;border-color:${kit.rgba(pal.accent, 1)};border-style:solid;border-width:0;filter:drop-shadow(0 0 8px ${A(0.8)});}
#${c}-b1{left:-${top ? 12 : 18}px;top:-${top ? 12 : 18}px;border-left-width:${top ? 5 : 8}px;border-top-width:${top ? 5 : 8}px;border-top-left-radius:${top ? 14 : 22}px;}
#${c}-b2{right:-${top ? 12 : 18}px;top:-${top ? 12 : 18}px;border-right-width:${top ? 5 : 8}px;border-top-width:${top ? 5 : 8}px;border-top-right-radius:${top ? 14 : 22}px;}
#${c}-b3{left:-${top ? 12 : 18}px;bottom:-${top ? 12 : 18}px;border-left-width:${top ? 5 : 8}px;border-bottom-width:${top ? 5 : 8}px;border-bottom-left-radius:${top ? 14 : 22}px;}
#${c}-b4{right:-${top ? 12 : 18}px;bottom:-${top ? 12 : 18}px;border-right-width:${top ? 5 : 8}px;border-bottom-width:${top ? 5 : 8}px;border-bottom-right-radius:${top ? 14 : 22}px;}
#${c}-scan{position:absolute;left:${top ? 6 : 10}px;right:${top ? 6 : 10}px;top:0;height:${top ? 4 : 6}px;border-radius:3px;background:${kit.rgba(pal.accent, 1)};
  box-shadow:0 0 ${top ? 14 : 24}px ${top ? 4 : 8}px ${A(0.55)};mix-blend-mode:normal;}
#${c}-url{display:inline-flex;align-items:center;gap:${top ? 10 : 16}px;max-width:100%;padding:${top ? "8px 16px" : "16px 30px"};border-radius:999px;border:1.5px solid ${I(0.16)};background:${I(0.05)};
  font-family:var(--font-caption);font-weight:600;font-size:${urlFs}px;letter-spacing:.005em;color:var(--ink);${top ? "align-self:flex-start;" : ""}}
#${c}-url span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#${c}-url svg{flex:none;color:${I(0.6)};}
`;
  const txt = `<div id="${c}-eye"><i></i>${kit.esc(P.eyebrow || "Scan me")}</div>
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  ${P.subtitle && !top ? `<div id="${c}-sub">${kit.esc(P.subtitle)}</div>` : ""}`;
  const plate = `<div id="${c}-plate"><div id="${c}-code">${qr}</div><div id="${c}-scan"></div>
  <div class="${c}-br" id="${c}-b1"></div><div class="${c}-br" id="${c}-b2"></div><div class="${c}-br" id="${c}-b3"></div><div class="${c}-br" id="${c}-b4"></div></div>`;
  const urlPill = `<div id="${c}-url">${icon("link", top ? 24 : 36, 2.2)}<span>${kit.esc(label)}</span></div>`;
  const inner = top
    ? `<div id="${c}-in">${plate}<div id="${c}-txt">${txt}${urlPill}</div></div>`
    : `<div id="${c}-in"><div id="${c}-txt">${txt}</div>${plate}${urlPill}</div>`;

  // ---- timeline ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const land = kit.keyTime(ctx, "land_at", 0.4);
  const tm = Math.max(0.6, Math.min(land, D - 0.9));
  const plateH = qrPx + (top ? 24 : 40);
  let js = ui.script;
  js += `tl.fromTo("${s}-txt > *", {opacity:0, y:16}, {opacity:1, y:0, duration:0.35, ease:"power3.out", stagger:0.06}, 0.12);\n`;
  js += `tl.fromTo("${s}-plate", {scale:0.85, opacity:0}, {scale:1, opacity:1, duration:0.4, ease:"back.out(1.6)"}, 0.16);\n`;
  js += `tl.fromTo("${s}-code", {clipPath:"circle(0% at 50% 50%)"}, {clipPath:"circle(75% at 50% 50%)", duration:0.5, ease:"power2.out"}, 0.26);\n`;
  js += `tl.fromTo("${s}-url", {opacity:0, y:14}, {opacity:1, y:0, duration:0.3, ease:"power3.out"}, 0.38);\n`;
  // brackets lock on (from outside, inward), then scan line sweeps once
  const off = top ? 26 : 50;
  [["b1", -off, -off], ["b2", off, -off], ["b3", -off, off], ["b4", off, off]].forEach(([id, x, y]) => {
    js += `tl.fromTo("${s}-${id}", {opacity:0, x:${x}, y:${y}}, {opacity:1, x:0, y:0, duration:0.28, ease:"power3.out"}, ${f(tm - 0.2)});\n`;
  });
  js += `tl.fromTo("${s}-plate .${c}-br", {scale:1}, {scale:1.08, duration:0.12, yoyo:true, repeat:1, ease:"sine.inOut"}, ${f(tm + 0.08)});\n`;
  js += `tl.fromTo("${s}-scan", {y:${top ? 6 : 10}, opacity:0}, {y:${plateH - (top ? 10 : 16)}, opacity:1, duration:0.7, ease:"power1.inOut"}, ${f(tm)});\n`;
  js += `tl.to("${s}-scan", {opacity:0, duration:0.15}, ${f(tm + 0.7)});\n`;
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
