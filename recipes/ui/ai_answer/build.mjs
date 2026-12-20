// ui.ai_answer: a generic AI-assistant card. The question types into the prompt field (irregular key rhythm,
// caret), sends, a shimmer "thinking" state, then the answer streams in word by word (grey ink -> full ink).
// One key phrase of the answer gets an accent marker sweep on land_at.
// Motion rhythm adapted from the HyperFrames ai-chat-reveal block (Apache-2.0); chrome is VBase-original and unbranded.
import { shell, icon, lines, fit, clamp, glyphW } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 900 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const q = String(P.question || "");
  const ans = String(P.answer || "");
  const W = top ? 960 : 900;
  const padX = top ? 26 : 46;

  // sizes
  const qFs = top ? 28 : fit(q, W - 2 * padX - 130, 3, 46, 40, glyphW(q));
  const qLines = top ? 1 : Math.min(3, lines(q, W - 2 * padX - 130, qFs, "auto"));
  const aW = W - 2 * padX;
  const aFs = top ? (lines(ans, aW, 30, "auto") <= 4 ? 30 : 28) : fit(ans, aW, 7, 50, 40, glyphW(ans) + 0.02);
  const aMax = top ? 4 : 8;

  // answer words; highlight phrase wrapped in a marker span
  const words = ans.split(/\s+/).filter(Boolean);
  let hi = [-1, -1];
  const h = String(P.highlight || "").trim();
  if (h) {
    const hw = h.split(/\s+/);
    const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}%$€£₹]/gu, "");
    for (let i = 0; i + hw.length <= words.length; i++) {
      if (hw.every((w, j) => norm(words[i + j]) === norm(w))) {
        hi = [i, i + hw.length - 1];
        break;
      }
    }
  }
  let wordHtml = "";
  words.forEach((w, i) => {
    if (i === hi[0]) wordHtml += `<span class="${c}-mark" id="${c}-mark">`;
    wordHtml += `<span class="${c}-w">${kit.esc(w)}</span>${i === hi[1] ? "" : " "}`;
    if (i === hi[1]) wordHtml += `</span> `;
  });

  const css = `
${ui.css}
#${c}-q{display:flex;align-items:${top ? "center" : "flex-start"};gap:${top ? 14 : 20}px;padding:${top ? "14px 22px 12px" : "34px 40px 30px"};}
#${c}-field{flex:1;min-width:0;border-radius:${top ? 20 : 30}px;border:1.5px solid ${I(0.16)};background:${I(0.045)};
  padding:${top ? "10px 18px" : "20px 28px"};box-shadow:inset 0 2px 10px rgba(0,0,0,.25);}
#${c}-qt{position:relative;font-family:var(--font-caption);font-weight:500;font-size:${qFs}px;line-height:1.3;color:var(--ink);
  ${top ? "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" : `min-height:${Math.round(qLines * qFs * 1.3)}px;overflow-wrap:anywhere;`}}
#${c}-ph{position:absolute;left:0;top:0;color:${top ? "var(--ink)" : I(0.35)};white-space:nowrap;${top ? "position:static;" : ""}}
#${c}-caret{display:inline-block;width:${top ? 3 : 4}px;height:${Math.round(qFs * 1.05)}px;margin-left:3px;vertical-align:${top ? "-4px" : "-7px"};background:var(--ink);border-radius:2px;}
#${c}-send{width:${top ? 48 : 76}px;height:${top ? 48 : 76}px;flex:none;border-radius:50%;background:${I(0.92)};color:${pal.bg};display:flex;align-items:center;justify-content:center;${top ? "" : "margin-top:4px;"}}
#${c}-sep{height:1.5px;margin:0 ${padX}px;background:linear-gradient(90deg, transparent, ${I(0.12)}, transparent);}
#${c}-a{position:relative;padding:${top ? "12px 26px 16px" : "30px 46px 26px"};}
#${c}-who{display:flex;align-items:center;gap:${top ? 12 : 18}px;margin-bottom:${top ? 8 : 20}px;}
#${c}-orb{width:${top ? 38 : 64}px;height:${top ? 38 : 64}px;border-radius:${top ? 12 : 20}px;display:flex;align-items:center;justify-content:center;color:var(--ink);
  background:linear-gradient(145deg, ${A(0.55)}, ${A(0.12)});border:1.5px solid ${A(0.6)};box-shadow:0 0 ${top ? 18 : 34}px ${A(0.45)};}
#${c}-name{font-family:var(--font-caption);font-weight:700;font-size:${top ? 24 : 38}px;color:${I(0.88)};}
#${c}-state{font-family:var(--font-label);font-weight:var(--w-label);font-size:${top ? 20 : 34}px;color:${I(0.42)};margin-left:auto;letter-spacing:.04em;}
#${c}-skel{position:absolute;left:${padX}px;right:${padX}px;top:${top ? 62 : 120}px;display:flex;flex-direction:column;gap:${top ? 12 : 20}px;}
#${c}-skel i{display:block;height:${top ? 14 : 24}px;border-radius:12px;
  background:linear-gradient(90deg, ${I(0.06)} 0%, ${I(0.06)} 30%, ${I(0.2)} 50%, ${I(0.06)} 70%, ${I(0.06)} 100%);background-size:300% 100%;}
#${c}-ans{font-family:var(--font-caption);font-weight:500;font-size:${aFs}px;line-height:1.36;color:var(--ink);${clamp(aMax)}overflow-wrap:anywhere;}
.${c}-w{opacity:0;}
.${c}-mark{font-weight:700;padding:0 .12em;margin:0 -.12em;border-radius:.18em;
  background-image:linear-gradient(90deg, ${A(0.42)}, ${A(0.3)});background-repeat:no-repeat;background-size:0% 100%;background-position:0 0;
  -webkit-box-decoration-break:clone;box-decoration-break:clone;}
#${c}-acts{display:flex;gap:${top ? 18 : 30}px;color:${I(0.38)};margin-top:${top ? 6 : 26}px;}
`;
  const inner = `
${top ? "" : ui.bar(P.app_name || "Assistant")}
<div id="${c}-q"><div id="${c}-field"><div id="${c}-qt"><span id="${c}-ph">${kit.esc(top ? q : "Ask anything")}</span><span id="${c}-qtext" data-text="${kit.esc(q)}"></span><span id="${c}-caret"></span></div></div>
  <div id="${c}-send">${icon("arrow-up", top ? 26 : 40, 2.6)}</div></div>
<div id="${c}-sep"></div>
<div id="${c}-a">
  <div id="${c}-who"><div id="${c}-orb">${icon("sparkles", top ? 22 : 36, 2)}</div><div id="${c}-name">${kit.esc(P.app_name || "Assistant")}</div>${top ? "" : `<div id="${c}-state">thinking…</div>`}</div>
  <div id="${c}-skel"><i style="width:94%"></i><i style="width:82%"></i>${top ? "" : '<i style="width:58%"></i>'}</div>
  <div id="${c}-ans">${wordHtml}</div>
  ${top ? "" : `<div id="${c}-acts">${icon("copy", 36, 2)}${icon("thumbs-up", 36, 2)}${icon("refresh-cw", 36, 2)}</div>`}
</div>`;

  // ---- timeline (phases compress to fit any duration) ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const rnd = kit.rng(ctx.seed || 1);
  const land = kit.keyTime(ctx, "land_at", 0.75);
  const budget = Math.max(0.8, D - 0.55 - 0.25); // from first key to end of hold before exit
  let tType = top ? 0 : Math.min(1.0, 0.03 * q.length + 0.15);
  let tThink = 0.35;
  let tStream = Math.min(1.5, 0.045 * words.length + 0.2);
  const need = tType + 0.12 + tThink + tStream + 0.35;
  if (need > budget) {
    const k = budget / need;
    tType *= k;
    tThink *= k;
    tStream *= k;
  }
  const T0 = 0.3;
  let js = ui.script;
  // typing: irregular key rhythm, baked
  if (!top) {
    const n = q.length;
    const gaps = Array.from({ length: n }, () => 0.6 + rnd() * 0.8);
    const sum = gaps.reduce((a, b) => a + b, 0) || 1;
    let t = T0;
    js += `tl.set("${s}-qtext", {textContent:""}, 0);\n`;
    js += `tl.set("${s}-ph", {opacity:1}, 0);\ntl.set("${s}-ph", {opacity:0}, ${f(T0)});\n`;
    const step = Math.max(1, Math.ceil(n / 60));
    for (let i = step; i <= n; i += step) {
      t += (gaps.slice(i - step, i).reduce((a, b) => a + b, 0) / sum) * tType;
      js += `tl.set("${s}-qtext", {textContent:${JSON.stringify(q.slice(0, i))}}, ${f(t)});\n`;
    }
    if (n % step) js += `tl.set("${s}-qtext", {textContent:${JSON.stringify(q)}}, ${f(T0 + tType)});\n`;
  } else {
    js += `tl.set("${s}-qtext", {textContent:""}, 0);\n`;
  }
  const send = T0 + tType + 0.1;
  // caret blink until send
  for (let t = 0, on = true; t < send; t += 0.27, on = !on) js += `tl.set("${s}-caret", {opacity:${on ? 1 : 0}}, ${f(t)});\n`;
  js += `tl.set("${s}-caret", {opacity:0}, ${f(send)});\n`;
  js += `tl.fromTo("${s}-send", {scale:1}, {scale:0.82, duration:0.08, yoyo:true, repeat:1, ease:"power2.inOut"}, ${f(send - 0.04)});\n`;
  // thinking
  js += `tl.fromTo("${s}-who", {opacity:0, y:12}, {opacity:1, y:0, duration:0.25, ease:"power3.out"}, ${f(send + 0.02)});\n`;
  js += `tl.fromTo("${s}-skel", {opacity:0}, {opacity:1, duration:0.15}, ${f(send + 0.06)});\n`;
  js += `tl.fromTo("${s}-skel i", {backgroundPosition:"100% 0"}, {backgroundPosition:"0% 0", duration:${f(Math.max(0.35, tThink + 0.25))}, ease:"none", stagger:0.06}, ${f(send + 0.06)});\n`;
  js += `tl.fromTo("${s}-orb", {scale:1, rotation:0}, {scale:1.12, rotation:20, duration:${f(Math.max(0.15, tThink / 2))}, yoyo:true, repeat:1, ease:"sine.inOut"}, ${f(send + 0.04)});\n`;
  const s0 = send + 0.06 + tThink;
  js += `tl.to("${s}-skel", {opacity:0, duration:0.15}, ${f(s0)});\n`;
  if (!top) js += `tl.set("${s}-state", {textContent:"thinking…"}, 0);\ntl.set("${s}-state", {textContent:""}, ${f(s0 + tStream)});\n`;
  // stream: words appear grey and ink to full colour
  const ws = words.length || 1;
  const per = tStream / ws;
  js += `(function(){var w=document.querySelectorAll("${s}-ans .${c}-w");for(var i=0;i<w.length;i++){var t=${f(s0)}+i*${per.toFixed(4)};` +
    `tl.fromTo(w[i],{opacity:0,color:"${kit.rgba(pal.muted, 1)}"},{opacity:1,duration:0.06,ease:"none"},t);` +
    `tl.fromTo(w[i],{color:"${kit.rgba(pal.muted, 1)}"},{color:"${kit.rgba(pal.ink, 1)}",duration:0.3,ease:"none",immediateRender:false},t+0.06);}})();\n`;
  if (!top) js += `tl.fromTo("${s}-acts", {opacity:0, y:10}, {opacity:1, y:0, duration:0.25}, ${f(s0 + tStream + 0.05)});\n`;
  // highlight lands at land_at, but never before its words have streamed in
  if (hi[0] >= 0) {
    const after = s0 + (hi[1] + 1) * per + 0.15;
    const tm = Math.min(Math.max(land, after), D - 0.55);
    js += `tl.fromTo("${s}-mark", {backgroundSize:"0% 100%"}, {backgroundSize:"100% 100%", duration:0.4, ease:"power2.inOut"}, ${f(tm)});\n`;
    js += `tl.fromTo("${s}-mark", {color:"${kit.rgba(pal.ink, 1)}"}, {color:"#FFFFFF", duration:0.3, immediateRender:false}, ${f(tm)});\n`;
  }
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
