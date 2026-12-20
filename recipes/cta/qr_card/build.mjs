// cta.qr_card: glass card in the lower area (bottom y 1450, right edge x 964). Left: a scannable QR plate
// (dark on light, quiet zone kept) revealed top-down by an accent scan line, corner brackets snap in.
// Right: kicker, title, short URL with a scan hint. Transparent root.
import { icon, wrapFit, fit, measure } from "../../ovl/_shared.mjs";
import { qrSvg } from "../../ui/_qr.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const D = ctx.duration;
  const L = 56, W = 908, PAD = 32, BOTTOM = 1450, QR = 300, GAP = 34;
  const enc = P.qr_text || (/^[a-z]+:\/\//i.test(P.url) ? P.url : "https://" + P.url);
  const svg = qrSvg(enc, QR - 24, "#0B0B0D", "#FFFFFF", { quiet: 3 });
  const textW = W - PAD * 2 - QR - GAP;
  const title = wrapFit(S, "emphasis", P.title, textW, 3, 76, 40, { upper: true, ls: 0.01 });
  const kickPx = fit(S, "label", (P.kicker || "").toUpperCase(), textW, 28, 28, { ls: 0.12 });
  const urlPx = fit(S, "caption", P.url, textW - 32 * 1.15 - 12 - 12, 34, 28);
  const urlIcon = measure(S, "caption", P.url, urlPx) + urlPx * 1.15 + 12 <= textW - 12;
  const H = QR + PAD * 2;
  const TOP = BOTTOM - H;

  const css = `
#${c}-scrim{position:absolute;left:0;top:${TOP - 240}px;width:1080px;height:${H + 480}px;
  background:radial-gradient(70% 50% at 50% 60%, rgba(0,0,0,.5), transparent 75%);}
#${c}-card{position:absolute;left:${L}px;top:${TOP}px;width:${W}px;height:${H}px;border-radius:36px;overflow:hidden;
  background:linear-gradient(165deg, ${kit.rgba(pal.ink, 0.11)}, ${kit.rgba(pal.ink, 0.03)} 55%), var(--panel);
  border:1px solid ${kit.rgba(pal.ink, 0.14)};box-shadow:0 40px 90px rgba(0,0,0,.6), inset 0 1px 0 ${kit.rgba(pal.ink, 0.16)};
  -webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);}
#${c}-glow{position:absolute;left:-80px;top:-80px;width:${QR + 160}px;height:${QR + 160}px;border-radius:50%;
  background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.22)}, transparent);}
#${c}-qrw{position:absolute;left:${PAD}px;top:${PAD}px;width:${QR}px;height:${QR}px;}
#${c}-plate{position:absolute;inset:0;border-radius:26px;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;
  box-shadow:0 18px 40px rgba(0,0,0,.45);}
#${c}-cover{position:absolute;left:0;top:0;width:100%;height:100%;background:#fff;}
#${c}-scan{position:absolute;left:-6px;right:-6px;top:0;height:4px;border-radius:2px;background:var(--accent);
  box-shadow:0 0 18px ${kit.rgba(pal.accent, 0.95)}, 0 0 46px ${kit.rgba(pal.accent, 0.55)};}
#${c}-qrw .br{position:absolute;width:46px;height:46px;border:5px solid var(--accent);}
#${c}-b0{left:-14px;top:-14px;border-right:none!important;border-bottom:none!important;border-radius:16px 0 0 0;}
#${c}-b1{right:-14px;top:-14px;border-left:none!important;border-bottom:none!important;border-radius:0 16px 0 0;}
#${c}-b2{left:-14px;bottom:-14px;border-right:none!important;border-top:none!important;border-radius:0 0 0 16px;}
#${c}-b3{right:-14px;bottom:-14px;border-left:none!important;border-top:none!important;border-radius:0 0 16px 0;}
#${c}-txt{position:absolute;left:${PAD + QR + GAP}px;top:${PAD}px;width:${textW}px;height:${QR}px;display:flex;flex-direction:column;justify-content:center;}
#${c}-kick{font-family:var(--font-label);font-weight:var(--w-label);font-size:${kickPx}px;line-height:1.2;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-bottom:12px;white-space:nowrap;}
#${c}-title{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${title.px}px;line-height:1;letter-spacing:.01em;text-transform:uppercase;color:var(--ink);}
#${c}-title span{display:block;white-space:nowrap;}
#${c}-url{margin-top:22px;display:flex;align-items:center;gap:12px;font-family:var(--font-caption);font-weight:700;font-size:${urlPx}px;line-height:1.2;color:var(--ink);white-space:nowrap;letter-spacing:.01em;}
#${c}-url svg{color:var(--accent);flex:0 0 auto;}
#${c}-uline{margin-top:8px;height:2px;width:100%;background:${kit.rgba(pal.ink, 0.18)};}
`;
  const html = `
<div id="${c}-scrim"></div>
<div id="${c}-card">
  <div id="${c}-glow"></div>
  <div id="${c}-qrw">
    <div id="${c}-plate">${svg}<div id="${c}-cover"></div></div>
    <div id="${c}-scan"></div>
    <div id="${c}-b0" class="br"></div><div id="${c}-b1" class="br"></div><div id="${c}-b2" class="br"></div><div id="${c}-b3" class="br"></div>
  </div>
  <div id="${c}-txt">
    ${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}
    <div id="${c}-title">${title.lines.map((l) => `<span>${kit.esc(l)}</span>`).join("")}</div>
    <div id="${c}-url">${!urlIcon ? "" : icon("scan-line", { size: Math.round(urlPx * 1.15), stroke: 2.2 })}<span>${kit.esc(P.url)}</span></div>
    <div id="${c}-uline"></div>
  </div>
</div>`;
  const s = `#${c}`;
  const tScan = 0.3, scanD = 0.75;
  const tSweep = Math.max(tScan + scanD + 0.4, D - 1.3);
  const script = `
VB.fadeIn(tl, "${s}-scrim", 0, {d:0.3});
tl.fromTo("${s}-card", {opacity:0, y:70, scale:0.96, filter:"blur(12px)"}, {opacity:1, y:0, scale:1, filter:"blur(0px)", duration:0.45, ease:"power3.out"}, 0);
tl.fromTo("${s}-plate", {opacity:0, scale:0.85}, {opacity:1, scale:1, duration:0.36, ease:"back.out(1.8)"}, 0.08);
tl.fromTo("${s}-cover", {scaleY:1, transformOrigin:"50% 100%"}, {scaleY:0, duration:${scanD}, ease:"power2.inOut"}, ${tScan});
tl.fromTo("${s}-scan", {y:0, opacity:1}, {y:${QR - 4}, duration:${scanD}, ease:"power2.inOut"}, ${tScan});
tl.to("${s}-scan", {opacity:0, duration:0.15}, ${(tScan + scanD).toFixed(3)});
tl.fromTo("${s}-qrw .br", {opacity:0, scale:1.6}, {opacity:1, scale:1, duration:0.3, ease:"back.out(2.5)", stagger:0.05}, ${(tScan + scanD - 0.05).toFixed(3)});
${P.kicker ? `VB.fadeIn(tl, "${s}-kick", 0.2, {d:0.3});` : ""}
VB.riseIn(tl, "${s}-title span", 0.24, {y:26, d:0.38, stagger:0.06});
VB.riseIn(tl, "${s}-url", 0.42, {y:16, d:0.34});
VB.drawX(tl, "${s}-uline", 0.5, {d:0.5});
${tSweep + 1.05 < D - 0.2 ? `tl.fromTo("${s}-scan", {y:0, opacity:0}, {y:${QR - 4}, opacity:0.7, duration:0.9, ease:"sine.inOut", immediateRender:false}, ${tSweep.toFixed(3)});
tl.to("${s}-scan", {opacity:0, duration:0.12}, ${(tSweep + 0.9).toFixed(3)});` : ""}
tl.fromTo("${s}-qrw .br", {scale:1}, {scale:1.06, duration:0.4, yoyo:true, repeat:1, ease:"sine.inOut", immediateRender:false}, ${(tScan + scanD + 0.5).toFixed(3)});
tl.fromTo("${s}-glow", {opacity:0.4}, {opacity:1, duration:${Math.max(0.3, D - 0.6).toFixed(3)}, ease:"sine.inOut"}, 0.2);
tl.fromTo("${s}-txt", {x:0}, {x:8, duration:${Math.max(0.3, D - 0.6).toFixed(3)}, ease:"none"}, 0.4);
${kit.exitAll(`${s}-card, ${s}-scrim`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
