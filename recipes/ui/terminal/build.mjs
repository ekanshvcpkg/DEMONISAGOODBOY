// ui.terminal: a generic terminal window. Commands type in after the prompt (irregular key rhythm, block cursor),
// output lines print in quick bursts, and the key line (e.g. the success / result line) lands in the accent colour
// with a soft scan glow on land_at. Monospace = the look's label font.
// Typing rhythm adapted from the HyperFrames code-typing / terminal blocks (Apache-2.0).
import { shell, lines } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const ui = shell(ctx, kit, { cardW: 880 });
  const { top, c, s, I, A } = ui;
  const pal = ctx.style.palette;
  let items = (P.lines || []).slice(0, 8).map((l) => ({ kind: l.kind || "out", text: String(l.text || "") }));
  const k0 = P.key_index == null ? items.length - 1 : Math.min(items.length - 1, Math.max(0, P.key_index));
  // top card: show the last few lines around the key line
  let k = k0;
  if (top && items.length > 3) {
    const from = Math.max(0, Math.min(k0 - 1, items.length - 3));
    items = items.slice(from, from + 3);
    k = k0 - from;
  }
  const n = items.length;
  const prompt = String(P.prompt || "$");
  const W = top ? 960 : 880;
  const padX = top ? 24 : 40;
  const tw = W - 2 * padX;
  const shown = (it) => (it.kind === "cmd" ? prompt + " " + it.text : (it.kind === "ok" ? "✓ " : it.kind === "err" ? "✗ " : "") + it.text);
  let fs = top ? 32 : 46;
  if (!top) {
    while (fs > 40 && items.reduce((a, it) => a + lines(shown(it), tw, fs, 0.62), 0) * fs * 1.42 > 860) fs -= 2;
  } else {
    while (fs > 26 && items.some((it) => lines(shown(it), tw, fs, 0.62) > 1)) fs -= 2;
  }
  const css = `
${ui.css}
#${c}-card{background:linear-gradient(180deg, ${I(0.05)}, ${I(0.0)} 30%), ${kit.rgba(pal.bg, 0.97)} !important;}
#${c}-term{position:relative;padding:${top ? "12px 24px 16px" : "30px 40px 40px"};font-family:var(--font-label);font-weight:var(--w-label);font-size:${fs}px;line-height:1.42;
  ${top ? "max-height:" + (352 - 58) + "px;overflow:hidden;" : ""}}
#${c}-term::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;
  background:repeating-linear-gradient(180deg, ${I(0.025)} 0 2px, transparent 2px 5px);}
.${c}-l{position:relative;white-space:pre-wrap;overflow-wrap:anywhere;color:${I(0.62)};${top ? "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" : ""}}
.${c}-l.cmd{color:var(--ink);}
.${c}-l.cmd .pr{color:${I(0.45)};}
.${c}-l.ok{color:var(--ink);font-weight:700;}
.${c}-l.err{color:${I(0.5)};}
.${c}-l.key{color:${kit.rgba(pal.accent, 1)};text-shadow:0 0 18px ${A(0.55)};font-weight:700;}
.${c}-band{position:absolute;left:-${padX}px;right:-${padX}px;top:-2px;bottom:-2px;background:linear-gradient(90deg, ${A(0.16)}, ${A(0.04)} 70%, transparent);border-left:${top ? 3 : 5}px solid ${kit.rgba(pal.accent, 1)};opacity:0;}
.${c}-cur{display:inline-block;width:.58em;height:1.08em;vertical-align:-.18em;margin-left:.08em;background:${I(0.85)};opacity:0;}
`;
  const lineHtml = items
    .map((it, i) => {
      const key = i === k;
      const band = key ? `<span class="${c}-band" id="${c}-band"></span>` : "";
      if (it.kind === "cmd")
        return `<div class="${c}-l cmd${key ? " key" : ""}" id="${c}-l${i}">${band}<span class="pr">${kit.esc(prompt)} </span><span class="tx" id="${c}-t${i}"></span><span class="${c}-cur" id="${c}-c${i}"></span></div>`;
      const pre = it.kind === "ok" ? "✓ " : it.kind === "err" ? "✗ " : "";
      return `<div class="${c}-l ${it.kind}${key ? " key" : ""}" id="${c}-l${i}">${band}<span>${kit.esc(pre + it.text)}</span></div>`;
    })
    .join("");
  const inner = `${ui.bar(P.title || "~/project — zsh")}
<div id="${c}-term">${lineHtml}<div class="${c}-l cmd" id="${c}-end"><span class="pr">${kit.esc(prompt)} </span><span class="${c}-cur" id="${c}-ce"></span></div></div>`;

  // ---- timeline: natural schedule, then scaled so the key line lands on land_at ----
  const D = ctx.duration;
  const f = (x) => Number(x).toFixed(3);
  const rnd = kit.rng((ctx.seed || 1) * 5 + 2);
  const land = kit.keyTime(ctx, "land_at", 0.7);
  const T0 = 0.32;
  const nat = []; // [start, typeDur]
  let t = 0;
  items.forEach((it, i) => {
    if (it.kind === "cmd") {
      const d = Math.min(0.7, Math.max(0.22, it.text.length * 0.03));
      nat.push([t, d]);
      t += d + 0.16;
    } else {
      nat.push([t, 0]);
      t += 0.07;
    }
  });
  const natKey = nat[k][0] + nat[k][1];
  const end = Math.max(0.3, D - 0.55);
  // scale everything up to the key line so it lands at land_at (never compressing below 35% speed-up limits)
  let sc = natKey > 0 ? (Math.min(land, end) - T0) / natKey : 1;
  sc = Math.max(0.35, Math.min(2.2, sc));
  const after = Math.max(0.05, Math.min(1, (end - (T0 + natKey * sc)) / Math.max(0.05, t - natKey)));
  const at = (x) => (x <= natKey ? T0 + x * sc : T0 + natKey * sc + (x - natKey) * after);
  let js = ui.script;
  items.forEach((it, i) => {
    const st = at(nat[i][0]);
    js += `tl.fromTo("${s}-l${i}", {opacity:0}, {opacity:1, duration:0.04, ease:"none"}, ${f(st)});\n`;
    if (it.kind === "cmd") {
      const dur = Math.max(0.12, at(nat[i][0] + nat[i][1]) - st);
      const txt = it.text;
      const gaps = Array.from({ length: txt.length }, () => 0.5 + rnd());
      const sum = gaps.reduce((a, b) => a + b, 0) || 1;
      const step = Math.max(1, Math.ceil(txt.length / 40));
      js += `tl.set("${s}-t${i}", {textContent:""}, 0);\n`;
      let tt = st;
      for (let j = step; j <= txt.length; j += step) {
        tt += (gaps.slice(j - step, j).reduce((a, b) => a + b, 0) / sum) * dur;
        js += `tl.set("${s}-t${i}", {textContent:${JSON.stringify(txt.slice(0, j))}}, ${f(tt)});\n`;
      }
      js += `tl.set("${s}-t${i}", {textContent:${JSON.stringify(txt)}}, ${f(st + dur)});\n`;
      js += `tl.set("${s}-c${i}", {opacity:1}, ${f(st)});\ntl.set("${s}-c${i}", {opacity:0}, ${f(st + dur + 0.08)});\n`;
    } else {
      js += `tl.fromTo("${s}-l${i}", {x:-10}, {x:0, duration:0.18, ease:"power2.out", immediateRender:false}, ${f(st)});\n`;
    }
    if (i === k) {
      const tk = it.kind === "cmd" ? at(nat[i][0] + nat[i][1]) : st;
      js += `tl.fromTo("${s}-band", {opacity:0, scaleX:0, transformOrigin:"0% 50%"}, {opacity:1, scaleX:1, duration:0.35, ease:"power3.out"}, ${f(tk)});\n`;
      js += `tl.fromTo("${s}-l${i}", {color:"${kit.rgba(pal.ink, 0.7)}", textShadow:"0 0 0px ${A(0)}"}, {color:"${kit.rgba(pal.accent, 1)}", textShadow:"0 0 18px ${A(0.55)}", duration:0.2, immediateRender:false}, ${f(tk)});\n`;
      js += `tl.set("${s}-l${i}", {color:"${kit.rgba(pal.ink, 0.7)}", textShadow:"0 0 0px ${A(0)}"}, 0);\n`;
    }
  });
  // final prompt with blinking cursor
  const tEnd = at(t);
  js += `tl.fromTo("${s}-end", {opacity:0}, {opacity:1, duration:0.04}, ${f(Math.min(tEnd, D - 0.35))});\n`;
  for (let x = Math.min(tEnd, D - 0.35), on = true; x < D - 0.2; x += 0.28, on = !on) js += `tl.set("${s}-ce", {opacity:${on ? 1 : 0}}, ${f(x)});\n`;
  return kit.scene(ctx, { css, body: ui.wrap(inner), script: js });
}
