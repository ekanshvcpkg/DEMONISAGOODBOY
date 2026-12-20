// cta.follow_card: generic profile card in the lower area (bottom y 1450, right edge x 964). Avatar ring draws,
// name/handle/line rise, then the Follow button is pressed on the key word: squash, accent fill, ripple,
// label flips to "Following" with a check. Transparent root.
import { icon, fit } from "../../ovl/_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const D = ctx.duration;
  const press = Math.min(Math.max(kit.keyTime(ctx, "press_at", 0.45), 0.9), Math.max(0.9, D - 0.75));
  const L = 56, W = 908, PAD = 32, BOTTOM = 1450, AV = 132, BTN_W = 236, BTN_H = 80;
  const handle = "@" + String(P.handle).replace(/^@+/, "");
  const nameTxt = P.name || String(P.handle).replace(/^@+/, "");
  const initials = (P.initials || nameTxt.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase().slice(0, 3);
  const textW = W - PAD * 2 - AV - 28 - BTN_W - 24;
  const namePx = fit(S, "caption", nameTxt, textW, 46, 30);
  const handlePx = fit(S, "label", handle, textW, 30, 28);
  const linePx = P.line ? fit(S, "caption", P.line, W - PAD * 2, 34, 28) : 0;
  const rowH = AV;
  const H = Math.round(PAD + rowH + (P.line ? 22 + linePx * 1.25 : 0) + PAD);
  const TOP = BOTTOM - H;
  const initPx = initials.length > 2 ? 44 : 54;
  const R = AV / 2 - 4, CIRC = +(2 * Math.PI * R).toFixed(1);

  const css = `
#${c}-scrim{position:absolute;left:0;top:${TOP - 240}px;width:1080px;height:${H + 480}px;
  background:radial-gradient(70% 50% at 50% 60%, rgba(0,0,0,.5), transparent 75%);}
#${c}-card{position:absolute;left:${L}px;top:${TOP}px;width:${W}px;height:${H}px;border-radius:36px;overflow:hidden;
  background:linear-gradient(165deg, ${kit.rgba(pal.ink, 0.11)}, ${kit.rgba(pal.ink, 0.03)} 55%), var(--panel);
  border:1px solid ${kit.rgba(pal.ink, 0.14)};box-shadow:0 40px 90px rgba(0,0,0,.6), inset 0 1px 0 ${kit.rgba(pal.ink, 0.16)};
  -webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);}
#${c}-row{position:absolute;left:${PAD}px;right:${PAD}px;top:${PAD}px;height:${rowH}px;display:flex;align-items:center;gap:28px;}
#${c}-avw{position:relative;flex:0 0 ${AV}px;height:${AV}px;}
#${c}-av{position:absolute;left:12px;top:12px;width:${AV - 24}px;height:${AV - 24}px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(120% 120% at 30% 20%, ${kit.rgba(pal.ink, 0.30)}, ${kit.rgba(pal.ink, 0.06)} 70%), var(--bg);
  font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${initPx}px;line-height:1;color:var(--ink);letter-spacing:.02em;}
#${c}-ring{position:absolute;left:0;top:0;width:${AV}px;height:${AV}px;overflow:visible;}
#${c}-txt{flex:1 1 auto;min-width:0;}
#${c}-name{font-family:var(--font-caption);font-weight:800;font-size:${namePx}px;line-height:1.15;color:var(--ink);white-space:nowrap;letter-spacing:-.01em;}
#${c}-handle{margin-top:6px;font-family:var(--font-label);font-weight:var(--w-label);font-size:${handlePx}px;line-height:1.2;color:var(--muted);white-space:nowrap;}
#${c}-btnw{position:relative;flex:0 0 ${BTN_W}px;height:${BTN_H}px;}
#${c}-btn{position:absolute;inset:0;border-radius:${BTN_H / 2}px;overflow:hidden;border:2px solid ${kit.rgba(pal.ink, 0.85)};}
#${c}-fill{position:absolute;inset:-2px;border-radius:${BTN_H / 2}px;background:var(--accent);}
#${c}-l1,#${c}-l2{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;font-family:var(--font-caption);font-weight:800;font-size:34px;line-height:1;white-space:nowrap;}
#${c}-l1{color:var(--ink);}
#${c}-l2{color:#fff;}
#${c}-ripple{position:absolute;left:50%;top:50%;width:${BTN_W}px;height:${BTN_H}px;margin-left:${-BTN_W / 2}px;margin-top:${-BTN_H / 2}px;border-radius:${BTN_H / 2}px;border:3px solid var(--accent);opacity:0;}
#${c}-line{position:absolute;left:${PAD}px;right:${PAD}px;bottom:${PAD}px;font-family:var(--font-caption);font-weight:600;font-size:${linePx}px;line-height:1.25;color:${kit.rgba(pal.ink, 0.76)};white-space:nowrap;}
`;
  const html = `
<div id="${c}-scrim"></div>
<div id="${c}-card">
  <div id="${c}-row">
    <div id="${c}-avw">
      <svg id="${c}-ring" viewBox="0 0 ${AV} ${AV}"><circle cx="${AV / 2}" cy="${AV / 2}" r="${R}" fill="none" stroke="${kit.rgba(pal.ink, 0.12)}" stroke-width="4"/>
      <circle id="${c}-arc" cx="${AV / 2}" cy="${AV / 2}" r="${R}" fill="none" stroke="${pal.accent}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC}" transform="rotate(-90 ${AV / 2} ${AV / 2})"/></svg>
      <div id="${c}-av">${kit.esc(initials)}</div>
    </div>
    <div id="${c}-txt"><div id="${c}-name">${kit.esc(nameTxt)}</div><div id="${c}-handle">${kit.esc(handle)}</div></div>
    <div id="${c}-btnw">
      <div id="${c}-ripple"></div>
      <div id="${c}-btn"><div id="${c}-fill"></div>
        <div id="${c}-l1">${icon("plus", { size: 30, stroke: 3 })}<span>Follow</span></div>
        <div id="${c}-l2">${icon("check", { size: 30, stroke: 3 })}<span>Following</span></div>
      </div>
    </div>
  </div>
  ${P.line ? `<div id="${c}-line">${kit.esc(P.line)}</div>` : ""}
</div>`;
  const s = `#${c}`;
  const script = `
VB.fadeIn(tl, "${s}-scrim", 0, {d:0.3});
tl.fromTo("${s}-card", {opacity:0, y:70, scale:0.96, filter:"blur(12px)"}, {opacity:1, y:0, scale:1, filter:"blur(0px)", duration:0.45, ease:"power3.out"}, 0);
tl.fromTo("${s}-av", {opacity:0, scale:0.5}, {opacity:1, scale:1, duration:0.4, ease:"back.out(2.2)"}, 0.1);
tl.fromTo("${s}-arc", {strokeDashoffset:${CIRC}}, {strokeDashoffset:0, duration:0.7, ease:"power2.inOut"}, 0.2);
VB.riseIn(tl, "${s}-name", 0.18, {y:20, d:0.34});
VB.riseIn(tl, "${s}-handle", 0.26, {y:16, d:0.32});
${P.line ? `VB.riseIn(tl, "${s}-line", 0.34, {y:14, d:0.32});` : ""}
tl.fromTo("${s}-btnw", {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:0.36, ease:"back.out(2.2)"}, 0.3);
tl.fromTo("${s}-fill", {scaleX:0, transformOrigin:"50% 50%"}, {scaleX:0, duration:0.01}, 0);
tl.fromTo("${s}-l2", {yPercent:100, opacity:0}, {yPercent:100, opacity:0, duration:0.01}, 0);
tl.fromTo("${s}-btnw", {scale:1}, {scale:1.05, duration:0.25, yoyo:true, repeat:1, ease:"sine.inOut", immediateRender:false}, ${(press - 0.6).toFixed(3)});
tl.fromTo("${s}-btnw", {scale:1}, {scale:0.86, duration:0.09, ease:"power2.in", immediateRender:false}, ${(press - 0.09).toFixed(3)});
tl.fromTo("${s}-btnw", {scale:0.86}, {scale:1, duration:0.35, ease:"back.out(3)", immediateRender:false}, ${press.toFixed(3)});
tl.fromTo("${s}-fill", {scaleX:0}, {scaleX:1, duration:0.26, ease:"power3.out", immediateRender:false}, ${press.toFixed(3)});
tl.fromTo("${s}-btn", {borderColor:"${kit.rgba(pal.ink, 0.85)}"}, {borderColor:"${kit.rgba(pal.accent, 1)}", duration:0.2, immediateRender:false}, ${press.toFixed(3)});
tl.fromTo("${s}-l1", {yPercent:0, opacity:1}, {yPercent:-100, opacity:0, duration:0.22, ease:"power2.in", immediateRender:false}, ${press.toFixed(3)});
tl.fromTo("${s}-l2", {yPercent:100, opacity:0}, {yPercent:0, opacity:1, duration:0.28, ease:"back.out(2)", immediateRender:false}, ${(press + 0.1).toFixed(3)});
tl.fromTo("${s}-ripple", {opacity:0.9, scale:1}, {opacity:0, scale:1.5, duration:0.6, ease:"power2.out", immediateRender:false}, ${press.toFixed(3)});
tl.fromTo("${s}-row", {x:0}, {x:6, duration:${Math.max(0.3, D - 0.6).toFixed(3)}, ease:"none"}, 0.4);
${kit.exitAll(`${s}-card, ${s}-scrim`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
