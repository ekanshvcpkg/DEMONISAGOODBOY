// 3d.extruded_word_css: CSS-3D extruded word. Each letter = a preserve-3d stack of N text layers (accent-tinted
// depth, darkening to the back) + a lit front face. Letters flip up from the floor one by one (stagger lands on
// the key word), the word swings slowly so the extrusion reads, a light band sweeps the faces.
import { fit, vmetrics } from "../../ovl/_shared.mjs";
import { stage } from "../_shared.mjs";

function mix(a, b, t) {
  const pa = a.match(/\w\w/g).map((h) => parseInt(h, 16)), pb = b.match(/\w\w/g).map((h) => parseInt(h, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const D = ctx.duration;
  const word = String(P.word).trim().toUpperCase().slice(0, 12);
  const letters = [...word];
  const px = fit(S, "emphasis", word, 880, 340, 120, { ls: 0.02 });
  const vm = vmetrics(S, "emphasis");
  const N = 28, step = +(px * 0.0125).toFixed(2);
  const WY = 860; // word centre y
  const acc = pal.accent.replace("#", "").slice(0, 6), bg = "050506";
  const layerColor = (i) => "#" + mix(acc, bg, 0.35 + 0.6 * (i / N)).slice(1);
  const st = stage(ctx, kit, { horizon: WY + px * 0.42 });
  const land = Math.max(0.7, Math.min(kit.keyTime(ctx, "land_at", 0.35), D - 0.8));
  const stag = Math.min(0.08, Math.max(0.035, (land - 0.55) / Math.max(1, letters.length - 1)));
  const t0 = Math.max(0.05, land - 0.5 - stag * (letters.length - 1));
  const subPx = P.sub ? fit(S, "caption", P.sub, 900, 52, 40) : 0;

  const css = `
${st.css}
#${c}-scene{position:absolute;inset:0;perspective:1500px;perspective-origin:50% 38%;}
#${c}-word{position:absolute;left:0;width:1080px;top:${Math.round(WY - (px * vm.content) / 2)}px;display:flex;justify-content:center;transform-style:preserve-3d;}
#${c}-word .L{position:relative;display:inline-block;transform-style:preserve-3d;margin:0 ${(px * 0.01).toFixed(1)}px;}
#${c}-word .ly,#${c}-word .fr{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${px}px;line-height:${vm.content.toFixed(3)};letter-spacing:0;white-space:pre;}
#${c}-word .ly{position:absolute;left:0;top:0;}
#${c}-word .fr{position:relative;color:transparent;-webkit-background-clip:text;background-clip:text;
  background-image:linear-gradient(100deg, ${pal.ink} 0%, ${pal.ink} 38%, #ffffff 46%, ${pal.ink} 54%, ${mix(pal.ink.replace("#", "").slice(0, 6), "8a8680", 0.35)} 100%);
  background-size:300% 100%;background-position:100% 0;}
#${c}-word .bk{position:absolute;left:0;top:0;color:#000;filter:blur(1px);}
#${c}-shadow{position:absolute;left:140px;width:800px;top:${Math.round(WY + px * 0.38)}px;height:90px;border-radius:50%;
  background:radial-gradient(closest-side, rgba(0,0,0,.75), transparent);}
#${c}-sub{position:absolute;left:60px;right:60px;top:${Math.round(WY + px * 0.62 + 40)}px;text-align:center;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${subPx}px;line-height:1.2;color:${kit.rgba(pal.ink, 0.82)};white-space:nowrap;}
`;
  const letterHtml = letters
    .map((ch, i) => {
      if (ch === " ") return `<span class="L" style="width:${px * 0.25}px"></span>`;
      const e = kit.esc(ch);
      let ly = `<span class="ly bk" data-layout-allow-overlap style="transform:translateZ(${(-N * step - 2).toFixed(1)}px)">${e}</span>`;
      for (let k = N; k >= 1; k--) ly += `<span class="ly" data-layout-allow-overlap style="color:${layerColor(k)};transform:translateZ(${(-k * step).toFixed(1)}px)">${e}</span>`;
      return `<span id="${c}-l${i}" class="L">${ly}<span class="fr" data-layout-allow-overlap>${e}</span></span>`;
    })
    .join("");
  const html = `
${st.html}
<div id="${c}-shadow"></div>
<div id="${c}-scene"><div id="${c}-word">${letterHtml}</div></div>
${P.sub ? `<div id="${c}-sub">${kit.esc(P.sub)}</div>` : ""}`;
  const s = `#${c}`;
  const swingD = Math.max(0.4, D - t0 - 0.25);
  const script = `
${st.script}
tl.fromTo("${s}-word", {rotationY:-40, rotationX:18, z:-260}, {rotationY:-16, rotationX:11, z:0, duration:${(land - t0 + 0.4).toFixed(3)}, ease:"power3.out"}, ${t0.toFixed(3)});
tl.fromTo("${s}-word", {rotationY:-16}, {rotationY:14, duration:${Math.max(0.3, D - land - 0.2).toFixed(3)}, ease:"sine.inOut", immediateRender:false}, ${(land + 0.4).toFixed(3)});
${letters.map((ch, i) => (ch === " " ? "" : `tl.fromTo("${s}-l${i}", {rotationX:-96, y:${Math.round(px * 0.1)}, opacity:0, transformOrigin:"50% 88%"}, {rotationX:0, y:0, opacity:1, duration:0.5, ease:"back.out(1.6)"}, ${(t0 + i * stag).toFixed(3)});`)).join("\n")}
tl.fromTo("${s}-word .fr", {backgroundPosition:"100% 0"}, {backgroundPosition:"0% 0", duration:1.1, ease:"power2.inOut"}, ${(land + 0.1).toFixed(3)});
tl.fromTo("${s}-shadow", {opacity:0, scaleX:0.5}, {opacity:1, scaleX:1, duration:0.6, ease:"power2.out"}, ${t0.toFixed(3)});
${P.sub ? `VB.riseIn(tl, "${s}-sub", ${(land + 0.15).toFixed(3)}, {y:30, d:0.4});` : ""}
tl.fromTo("${s}-scene", {scale:1}, {scale:1.05, duration:${swingD.toFixed(3)}, ease:"none"}, ${t0.toFixed(3)});
${kit.exitAll(`${s}-scene, ${s}-shadow${P.sub ? `, ${s}-sub` : ""}`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
