// ui.social_post: a generic social post card (initials avatar, name/handle, post text, engagement row).
// The post rises in, text reveals word-cascade, then like/comment/repost counts tick up and the heart pops
// filled in the accent colour on land_at. Unbranded: no platform marks, colours or layout clones.
import { shell, icon, fit, clamp, initials, glyphW } from "../_shared.mjs";

function compact(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "K";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 880 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  const W = top ? 960 : 880;
  const padX = top ? 28 : 50;
  const tw = W - 2 * padX;
  const text = String(P.text || "");
  const tFs = top ? fit(text, tw, 3, 32, 28, glyphW(text)) : fit(text, tw, 7, 72, 42, glyphW(text) + 0.02);
  const words = text.split(/\s+/).filter(Boolean);
  const handle = String(P.handle || "").replace(/^@/, "");
  const metrics = [
    { id: "cm", ic: "message-circle", v: P.comments },
    { id: "rp", ic: "repeat-2", v: P.reposts },
    { id: "lk", ic: "heart", v: P.likes },
  ];
  const css = `
${ui.css}
#${c}-in{padding:${top ? "20px 28px 18px" : "44px 50px 36px"};}
#${c}-hd{display:flex;align-items:center;gap:${top ? 14 : 22}px;}
#${c}-av{flex:none;width:${top ? 54 : 96}px;height:${top ? 54 : 96}px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  font-family:var(--font-caption);font-weight:800;font-size:${top ? 22 : 38}px;color:var(--ink);letter-spacing:.02em;
  background:conic-gradient(from 200deg, ${I(0.38)}, ${I(0.1)}, ${I(0.28)}, ${I(0.38)});box-shadow:0 0 0 ${top ? 3 : 5}px ${kit.rgba(pal.bg, 0.9)}, 0 0 0 ${top ? 5 : 8}px ${I(0.18)};}
#${c}-who{flex:1;min-width:0;}
#${c}-nm{display:flex;align-items:center;gap:10px;font-family:var(--font-caption);font-weight:800;font-size:${top ? 28 : 46}px;line-height:1.1;color:var(--ink);}
#${c}-nm span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#${c}-nm svg{flex:none;color:${I(0.7)};}
#${c}-hn{margin-top:${top ? 0 : 4}px;font-family:var(--font-caption);font-weight:500;font-size:${top ? 24 : 36}px;color:${I(0.5)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#${c}-more{flex:none;color:${I(0.45)};}
#${c}-tx{margin-top:${top ? 12 : 32}px;font-family:var(--font-caption);font-weight:550;font-size:${tFs}px;line-height:1.3;letter-spacing:-.005em;color:var(--ink);${clamp(top ? 3 : 7)}overflow-wrap:break-word;}
.${c}-w{display:inline-block;}
#${c}-rule{height:1.5px;background:${I(0.09)};margin:${top ? "12px 0 10px" : "34px 0 26px"};}
#${c}-act{display:flex;align-items:center;gap:${top ? 30 : 46}px;font-family:var(--font-caption);font-weight:650;font-size:${top ? 28 : 40}px;color:${I(0.62)};}
.${c}-m{display:flex;align-items:center;gap:${top ? 10 : 14}px;font-variant-numeric:tabular-nums;}
.${c}-m svg{color:${I(0.6)};}
#${c}-lkic{position:relative;display:flex;}
#${c}-heart{position:absolute;inset:0;display:flex;color:${kit.rgba(pal.accent, 1)};filter:drop-shadow(0 0 10px ${A(0.7)});}
#${c}-heart svg{fill:${kit.rgba(pal.accent, 1)};color:${kit.rgba(pal.accent, 1)};}
#${c}-burst{position:absolute;left:50%;top:50%;width:${top ? 64 : 96}px;height:${top ? 64 : 96}px;margin:-${top ? 32 : 48}px 0 0 -${top ? 32 : 48}px;border-radius:50%;border:${top ? 3 : 4}px solid ${A(0.9)};opacity:0;}
#${c}-lk .num{color:${I(0.62)};}
#${c}-share{margin-left:auto;color:${I(0.5)};display:flex;gap:${top ? 22 : 34}px;}
`;
  const isz = top ? 30 : 44;
  const act = metrics
    .map((m) => m.id === "lk"
      ? `<div class="${c}-m" id="${c}-lk"><span id="${c}-lkic">${icon("heart", isz, 2.2)}<span id="${c}-heart">${icon("heart", isz, 2.2)}</span><span id="${c}-burst"></span></span><span class="num" id="${c}-n-lk">${compact(m.v)}</span></div>`
      : `<div class="${c}-m">${icon(m.ic, isz, 2.2)}<span class="num" id="${c}-n-${m.id}">${compact(m.v)}</span></div>`)
    .join("");
  const inner = `<div id="${c}-in">
  <div id="${c}-hd"><div id="${c}-av">${kit.esc(initials(P.name))}</div>
    <div id="${c}-who"><div id="${c}-nm"><span>${kit.esc(P.name)}</span>${P.verified ? icon("badge-check", top ? 26 : 40, 2.2) : ""}</div>
      <div id="${c}-hn">${handle ? "@" + kit.esc(handle) + " · " : ""}${kit.esc(P.time || "2h")}</div></div>
    <div id="${c}-more">${icon("ellipsis", top ? 30 : 44, 2.2)}</div></div>
  <div id="${c}-tx">${words.map((w) => `<span class="${c}-w">${kit.esc(w)}</span>`).join(" ")}</div>
  <div id="${c}-rule"></div>
  <div id="${c}-act">${act}<div id="${c}-share">${top ? "" : icon("bookmark", isz, 2.2)}${icon("share", isz, 2.2)}</div></div>
</div>`;

  // ---- timeline ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const land = kit.keyTime(ctx, "land_at", 0.55);
  const tm = Math.max(0.75, Math.min(land, D - 0.6));
  let js = ui.script;
  js += `tl.fromTo("${s}-hd", {opacity:0, y:20}, {opacity:1, y:0, duration:0.35, ease:"power3.out"}, 0.12);\n`;
  js += `tl.fromTo("${s}-av", {scale:0.6}, {scale:1, duration:0.4, ease:"back.out(2)"}, 0.12);\n`;
  const wd = Math.min(0.5, 0.02 * words.length + 0.1);
  js += `tl.fromTo("${s}-tx .${c}-w", {opacity:0, y:14, filter:"blur(6px)"}, {opacity:1, y:0, filter:"blur(0px)", duration:0.3, ease:"power2.out", stagger:${f(wd / Math.max(1, words.length))}}, 0.22);\n`;
  js += `tl.fromTo("${s}-rule", {scaleX:0, transformOrigin:"0% 50%"}, {scaleX:1, duration:0.4, ease:"power3.inOut"}, 0.3);\n`;
  js += `tl.fromTo("${s}-act > *", {opacity:0, y:12}, {opacity:1, y:0, duration:0.3, ease:"power3.out", stagger:0.05}, 0.34);\n`;
  // counts tick up from ~70% to the final value, ending around the key moment
  js += `var FMT=function(n){n=Math.max(0,Math.round(n));if(n>=1e6)return (n/1e6).toFixed(n>=1e7?0:1).replace(/\\.0$/,"")+"M";if(n>=1e4)return (n/1e3).toFixed(n>=1e5?0:1).replace(/\\.0$/,"")+"K";if(n>=1e3)return (n/1e3).toFixed(1).replace(/\\.0$/,"")+"K";return String(n);};\n`;
  metrics.forEach((m, i) => {
    const v = Math.max(0, Math.round(Number(m.v) || 0));
    const from = Math.round(v * (m.id === "lk" ? 0.62 : 0.8));
    const start = 0.4 + i * 0.05;
    const dur = Math.max(0.4, tm + (m.id === "lk" ? 0.4 : 0.1) - start);
    js += `(function(){var el=document.querySelector("${s}-n-${m.id}");VB.driver(tl, ${f(start)}, ${f(dur)}, "power1.out", function(x){el.textContent=FMT(x);}, ${from}, ${v});})();\n`;
  });
  // heart pop on the key moment
  js += `tl.fromTo("${s}-heart", {scale:0, opacity:0}, {scale:1, opacity:1, duration:0.36, ease:"back.out(3)"}, ${f(tm)});\n`;
  js += `tl.fromTo("${s}-burst", {scale:0.3, opacity:1}, {scale:1.6, opacity:0, duration:0.5, ease:"power2.out"}, ${f(tm + 0.02)});\n`;
  js += `tl.fromTo("${s}-n-lk", {color:"${kit.rgba(pal.ink, 0.62)}"}, {color:"${kit.rgba(pal.accent, 1)}", duration:0.2, immediateRender:false}, ${f(tm + 0.05)});\n`;
  js += `tl.fromTo("${s}-lk", {scale:1}, {scale:1.12, duration:0.14, yoyo:true, repeat:1, ease:"sine.inOut"}, ${f(tm + 0.05)});\n`;
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
