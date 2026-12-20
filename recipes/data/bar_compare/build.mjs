// data.bar_compare: 2-5 horizontal bars race from a glowing baseline; counting values ride the tips.
// On the key word the winner floods with the accent (glow + light strip) and the rest step back.
import { compact, display, counterOpts, COUNTER_JS, emphWidth, fitCaption, backdrop, kickerCss, pal } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const s = `#${c}`;
  const C = pal(ctx);
  const D = ctx.duration;
  const items = P.items.slice(0, 5);
  const n = items.length;
  const vals = items.map((it) => Number(it.value) || 0);
  const vmax = Math.max(...vals.map(Math.abs), 1e-9);
  let win = P.highlight != null && P.highlight < n ? P.highlight : vals.indexOf(Math.max(...vals));
  const useCompact = vmax >= 100000;

  const pvs = vals.map((v) => {
    const k = useCompact ? compact(v, P.prefix, 0) : compact(v, P.prefix, Infinity);
    return { prefix: P.prefix || "", num: k.num, decimals: k.decimals, suffix: k.suffix + (P.suffix || ""), raw: null };
  });
  const finals = pvs.map(display);

  const land = Math.max(kit.keyTime(ctx, "land_at", 0.45), 0.9);
  const t0 = Math.max(0.3, land - 1.5);

  // Geometry
  const X0 = 96; // baseline x
  const valSize = n <= 2 ? 96 : n === 3 ? 84 : n === 4 ? 70 : 62;
  const valW = Math.max(...finals.map((f) => emphWidth(f) * valSize)) + 28;
  const barMax = Math.min(680, 960 - X0 - valW);
  const th = n <= 2 ? 112 : n === 3 ? 96 : n === 4 ? 74 : 62;
  const labelSize = n <= 3 ? 52 : 46;
  const areaTop = P.title ? 560 : 470;
  const areaBot = 1390;
  const rowH = Math.min(n <= 2 ? 280 : 250, (areaBot - areaTop) / n);
  const blockH = rowH * n;
  const y0 = areaTop + (areaBot - areaTop - blockH) / 2;
  const widths = vals.map((v) => Math.max(th * 0.5, Math.round((Math.max(0, v) / vmax) * barMax)));

  const bd = backdrop(ctx, kit, { focusY: y0 + blockH / 2 });
  const gridLines = [0.25, 0.5, 0.75, 1].map((f) => `<div class="${c}-gl" style="left:${(X0 + f * barMax).toFixed(0)}px"></div>`).join("");

  const rows = items.map((it, i) => `
  <div class="${c}-row" id="${c}-r${i}" style="top:${(y0 + i * rowH).toFixed(0)}px;height:${rowH.toFixed(0)}px">
    <div class="${c}-lab" id="${c}-l${i}"><span class="${c}-idx">${String(i + 1).padStart(2, "0")}</span>${kit.esc(it.label)}</div>
    <div class="${c}-line">
      <div class="${c}-bar${i === win ? ` ${c}-win` : ""}" id="${c}-b${i}" style="width:${widths[i]}px">
        ${i === win ? `<div class="${c}-acc" id="${c}-acc"></div>` : ""}
        <div class="${c}-shine"></div>
      </div>
      <div class="${c}-val" id="${c}-v${i}"></div>
    </div>
  </div>`).join("");

  const css = `
${bd.css}
#${c}-wrap{position:absolute;inset:0;}
#${c}-title{position:absolute;left:${X0}px;right:90px;top:${P.title ? areaTop - 170 : 0}px;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${fitCaption(P.title, 1700, 62, 48)}px;line-height:1.1;color:var(--ink);}
${kickerCss(`#${c}-kick`, 40)}
#${c}-kick{position:absolute;left:${X0}px;top:${areaTop - 230}px;}
#${c}-axis{position:absolute;left:${X0 - 2}px;top:${(y0 - 20).toFixed(0)}px;width:3px;height:${(blockH + 40).toFixed(0)}px;
  background:linear-gradient(180deg, transparent, ${kit.rgba(C.ink, 0.5)} 15%, ${kit.rgba(C.ink, 0.5)} 85%, transparent);}
.${c}-gl{position:absolute;top:${(y0 - 10).toFixed(0)}px;width:0;height:${(blockH + 20).toFixed(0)}px;border-left:2px dashed ${kit.rgba(C.ink, 0.07)};}
#${c}-strip{position:absolute;left:0;width:1080px;top:${(y0 + win * rowH + rowH * 0.5 - 30).toFixed(0)}px;height:${rowH.toFixed(0)}px;
  background:radial-gradient(60% 50% at 40% 50%, ${kit.rgba(C.accent, 0.22)}, transparent 75%);opacity:0;}
.${c}-row{position:absolute;left:${X0}px;width:${960 - X0}px;display:flex;flex-direction:column;justify-content:center;gap:${n <= 3 ? 16 : 10}px;}
.${c}-lab{font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${labelSize}px;line-height:1.05;color:var(--ink);opacity:.86;white-space:nowrap;padding-left:22px;}
.${c}-idx{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;color:var(--muted);margin-right:20px;letter-spacing:.04em;}
.${c}-line{display:flex;align-items:center;gap:24px;height:${th}px;}
.${c}-bar{position:relative;flex:none;height:${th}px;border-radius:0 ${Math.round(th * 0.22)}px ${Math.round(th * 0.22)}px 0;overflow:hidden;
  background:linear-gradient(90deg, ${kit.rgba(C.ink, 0.10)}, ${kit.rgba(C.ink, 0.30)});
  box-shadow:inset 0 2px 0 ${kit.rgba(C.ink, 0.18)}, 0 18px 40px rgba(0,0,0,.45);}
.${c}-acc{position:absolute;inset:0;background:linear-gradient(90deg, ${kit.rgba(C.accent, 0.45)}, ${C.accent} 80%, ${kit.rgba("#FFFFFF", 0.85)});opacity:0;}
.${c}-shine{position:absolute;left:0;right:0;top:0;height:45%;background:linear-gradient(180deg, ${kit.rgba("#FFFFFF", 0.16)}, transparent);}
.${c}-val{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${valSize}px;line-height:1;color:var(--ink);white-space:nowrap;text-shadow:0 10px 24px rgba(0,0,0,.6);}
`;
  const body = `
${bd.html}
<div id="${c}-wrap">
  ${P.title ? `<div id="${c}-title">${kit.esc(P.title)}</div>` : ""}
  ${gridLines}
  <div id="${c}-strip"></div>
  <div id="${c}-axis"></div>
  ${rows}
</div>`;

  const hold = Math.max(0.3, D - land - 0.25);
  const co = pvs.map((pv, i) => counterOpts(pv, 0));
  let race = "";
  items.forEach((_, i) => {
    // winner lands exactly on the key word; others finish slightly earlier, in rank order
    const rank = [...vals].sort((a, b) => b - a).indexOf(vals[i]);
    const end = i === win ? land : land - 0.08 - rank * 0.05;
    const st = t0 + i * 0.05;
    const d = Math.max(0.3, end - st);
    race += `
VB.riseIn(tl, "${s}-l${i}", ${(0.1 + i * 0.06).toFixed(3)}, {y:30, d:0.35});
tl.fromTo("${s}-b${i}", {width:0}, {width:${widths[i]}, duration:${d.toFixed(3)}, ease:"power3.out"}, ${st.toFixed(3)});
VB.fadeIn(tl, "${s}-v${i}", ${st.toFixed(3)}, {d:0.2});
vbRoll(tl, document.querySelector("${s}-v${i}"), ${st.toFixed(3)}, ${JSON.stringify({ ...co[i], d: +d.toFixed(3), ease: "power3.out" })});`;
  });
  const others = items.map((_, i) => i).filter((i) => i !== win);
  const script = `
${COUNTER_JS}
${bd.script}
${P.title ? `VB.riseIn(tl, "${s}-title", 0.02, {y:30, d:0.38});` : ""}
tl.fromTo("${s}-axis", {scaleY:0, transformOrigin:"center top"}, {scaleY:1, duration:0.45, ease:"power3.out"}, 0.05);
VB.fadeIn(tl, ".${c}-gl", 0.15, {d:0.4, stagger:0.05});
${race}
tl.fromTo("${s}-acc", {opacity:0}, {opacity:1, duration:0.2, ease:"power2.out"}, ${(land - 0.06).toFixed(3)});
tl.fromTo("${s}-b${win}", {boxShadow:"0 0 0px ${kit.rgba(C.accent, 0)}, 0 18px 40px rgba(0,0,0,.45)"}, {boxShadow:"0 0 46px ${kit.rgba(C.accent, 0.65)}, 0 18px 40px rgba(0,0,0,.45)", duration:0.25, ease:"power2.out"}, ${(land - 0.04).toFixed(3)});
tl.fromTo("${s}-strip", {opacity:0}, {opacity:1, duration:0.3, ease:"power2.out"}, ${land.toFixed(3)});
tl.fromTo("${s}-v${win}", {scale:1}, {scale:1.14, duration:0.1, yoyo:true, repeat:1, ease:"power2.out", transformOrigin:"left center"}, ${land.toFixed(3)});
tl.to("${s}-l${win}", {opacity:1, duration:0.2}, ${land.toFixed(3)});
${others.length ? `tl.to("${others.map((i) => `${s}-r${i}`).join(", ")}", {opacity:0.5, duration:0.3, ease:"power2.out"}, ${(land + 0.05).toFixed(3)});` : ""}
VB.pushIn(tl, "${s}-wrap", ${(land + 0.15).toFixed(3)}, {from:1, to:1.03, d:${hold.toFixed(3)}});
${kit.exitAll(`${s}-wrap`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
