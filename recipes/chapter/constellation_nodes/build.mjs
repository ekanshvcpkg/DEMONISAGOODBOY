// chapter.constellation_nodes: the list as a glowing constellation. Every item is a star node joined in order;
// on the key word the active node ignites, its incoming edge draws in the accent and its label grows.
import { labels, activeIdx, pad2, fitFont, grainSvg, hash } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid, s = `#${c}`, w = `#${c}-w`;
  const pal = ctx.style.palette;
  const items = labels(P.items).slice(0, 7);
  const n = items.length;
  const ai = activeIdx(P, n);
  const land = kit.keyTime(ctx, "land_at", 0.3);
  const D = ctx.duration;
  // Same list -> same constellation on every return (seed from the list, not the beat).
  const rnd = kit.rng(hash(items.join("|")) ^ 0x9e3779b9);

  // Node layout: a wandering vertical chain on the left third; labels to the right.
  const y0 = n <= 3 ? 700 : 560, y1 = n <= 3 ? (n === 2 ? 1120 : 1220) : 1370;
  const nodes = items.map((t, i) => {
    const f = n === 1 ? 0.5 : i / (n - 1);
    const x = 205 + Math.sin(f * Math.PI * 1.6 + 0.6) * 70 + (rnd() - 0.5) * 40;
    const y = y0 + f * (y1 - y0) + (rnd() - 0.5) * 24;
    return { x, y, t };
  });

  // Decorative background constellation (faint, parallax) + minor stars tied to the chain.
  const minor = [];
  for (let i = 0; i < 16; i++) minor.push({ x: 60 + rnd() * 960, y: 260 + rnd() * 1450, r: 2 + rnd() * 3 });
  let deco = "";
  for (let i = 0; i < minor.length; i++) {
    const a = minor[i], b = minor[(i + 1 + Math.floor(rnd() * 3)) % minor.length];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 420) deco += `<line x1="${a.x.toFixed(0)}" y1="${a.y.toFixed(0)}" x2="${b.x.toFixed(0)}" y2="${b.y.toFixed(0)}"/>`;
  }
  const decoDots = minor.map((m) => `<circle cx="${m.x.toFixed(0)}" cy="${m.y.toFixed(0)}" r="${m.r.toFixed(1)}"/>`).join("");
  // spokes: each main node gets 1-2 faint links to nearby minor stars
  let spokes = "";
  nodes.forEach((nd) => {
    const near = minor.map((m) => [Math.hypot(m.x - nd.x, m.y - nd.y), m]).sort((p, q) => p[0] - q[0]).slice(0, 2);
    for (const [dd, m] of near) if (dd < 380) spokes += `<line x1="${nd.x.toFixed(0)}" y1="${nd.y.toFixed(0)}" x2="${m.x.toFixed(0)}" y2="${m.y.toFixed(0)}"/>`;
  });

  // Starfield: two layers.
  const stars = (k, rmax) => {
    let o = "";
    for (let i = 0; i < k; i++) o += `<circle cx="${(rnd() * 1180 - 50).toFixed(0)}" cy="${(rnd() * 2000 - 40).toFixed(0)}" r="${(0.6 + rnd() * rmax).toFixed(1)}" opacity="${(0.2 + rnd() * 0.7).toFixed(2)}"/>`;
    return o;
  };

  const edges = [];
  for (let i = 0; i + 1 < n; i++) {
    const a = nodes[i], b = nodes[i + 1];
    edges.push({ i, d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`, len: Math.hypot(b.x - a.x, b.y - a.y) });
  }
  const edgeSvg = edges.map((e) => {
    const st = e.i + 1 < ai ? "done" : e.i + 1 === ai ? "in" : "todo";
    return `<path id="${c}-e${e.i}" class="e ${st}" d="${e.d}" style="stroke-dasharray:${e.len.toFixed(1)};stroke-dashoffset:0"/>`
      + (st === "in" ? `<path id="${c}-elit" class="elit" d="${e.d}" style="stroke-dasharray:${e.len.toFixed(1)};stroke-dashoffset:${e.len.toFixed(1)}"/>` : "");
  }).join("");

  const nodeHtml = nodes.map((nd, i) => {
    const on = i === ai;
    const lx = nd.x + (on ? 74 : 56);
    const avail = ((nd.y > 1060 ? kit.SAFE.railX - 30 : kit.SAFE.right - 25) - lx) / 1.08;
    const fs = on ? fitFont(nd.t, avail, n <= 3 ? 96 : 66, 40, 0.54) : fitFont(nd.t, avail, n <= 3 ? 60 : 46, 40, 0.54);
    const st = i < ai ? "done" : on ? "on" : "todo";
    return `<div id="${c}-n${i}" class="node ${st}" style="left:${nd.x.toFixed(1)}px;top:${nd.y.toFixed(1)}px;">
  ${on ? `<div id="${c}-halo" class="halo"></div><div id="${c}-ring1" class="ring"></div><div id="${c}-ring2" class="ring"></div>` : ""}
  <div id="${c}-core${i}" class="core"></div>
</div>
<div id="${c}-l${i}" class="lab ${st}" style="left:${lx.toFixed(0)}px;top:${nd.y.toFixed(0)}px;margin-top:${-Math.round((46 + fs * 1.04) / 2 + 20)}px;max-width:${avail.toFixed(0)}px;">
  <div class="idx">${pad2(i + 1)}</div><div id="${c}-lt${i}" class="lt" style="font-size:${fs}px;">${kit.esc(nd.t)}</div>
</div>`;
  }).join("\n");

  const A = nodes[ai];
  const bg = !ctx.loop;
  const css = `
${s}-bg{position:absolute;inset:0;background:
  radial-gradient(55% 35% at ${(A.x / 10.8).toFixed(0)}% ${(A.y / 19.2).toFixed(0)}%, ${kit.rgba(pal.accent, 0.16)}, transparent 70%),
  radial-gradient(80% 50% at 80% 20%, ${kit.rgba(pal.ink, 0.05)}, transparent 70%),
  radial-gradient(120% 80% at 50% 50%, #0c0f16 0%, ${pal.bg} 75%);}
${s}-scrim{position:absolute;inset:0;background:${kit.rgba(pal.bg, 0.5)};}
${w} svg{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;}
${s}-stars1 circle{fill:${pal.ink};}
${s}-stars2 circle{fill:${pal.ink};}
${s}-deco line{stroke:${kit.rgba(pal.ink, 0.07)};stroke-width:1.5;}
${s}-deco circle{fill:${kit.rgba(pal.ink, 0.28)};}
${s}-spokes line{stroke:${kit.rgba(pal.ink, 0.10)};stroke-width:1.5;stroke-dasharray:4 8;}
${w} .e{fill:none;stroke-width:3;stroke-linecap:round;}
${w} .e.done{stroke:${kit.rgba(pal.ink, 0.42)};}
${w} .e.in{stroke:${kit.rgba(pal.ink, 0.16)};}
${w} .e.todo{stroke:${kit.rgba(pal.ink, 0.14)};stroke-dasharray:3 12 !important;}
${w} .elit{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round;filter:drop-shadow(0 0 10px ${pal.accent}) drop-shadow(0 0 24px ${kit.rgba(pal.accent, 0.7)});}
${w} .node{position:absolute;width:0;height:0;}
${w} .node > div{position:absolute;left:0;top:0;border-radius:50%;}
${w} .core{width:26px;height:26px;margin:-13px 0 0 -13px;background:${kit.rgba(pal.ink, 0.55)};box-shadow:0 0 12px ${kit.rgba(pal.ink, 0.4)};}
${w} .node.done .core{background:${kit.rgba(pal.ink, 0.85)};box-shadow:0 0 16px ${kit.rgba(pal.ink, 0.6)};}
${w} .node.todo .core{width:20px;height:20px;margin:-10px 0 0 -10px;background:transparent;border:3px solid ${kit.rgba(pal.ink, 0.35)};box-shadow:none;}
${w} .node.on .core{width:40px;height:40px;margin:-20px 0 0 -20px;background:${pal.ink};box-shadow:0 0 0 7px ${kit.rgba(pal.accent, 0.9)}, 0 0 34px ${pal.accent}, 0 0 90px ${kit.rgba(pal.accent, 0.8)};}
${w} .halo{width:360px;height:360px;margin:-180px 0 0 -180px;background:radial-gradient(circle, ${kit.rgba(pal.accent, 0.42)} 0%, ${kit.rgba(pal.accent, 0.12)} 35%, transparent 68%);}
${w} .ring{width:90px;height:90px;margin:-45px 0 0 -45px;border:3px solid ${kit.rgba(pal.accent, 0.85)};}
${w} .lab{position:absolute;display:flex;flex-direction:column;gap:6px;transform-origin:0 50%;}
${w} .idx{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1;letter-spacing:.1em;color:var(--muted);width:fit-content;}
${w} .lt{font-family:var(--font-caption);font-weight:var(--w-caption);line-height:1.04;letter-spacing:-.01em;width:fit-content;}
${w} .lab.done .lt{color:${kit.rgba(pal.ink, 0.62)};}
${w} .lab.todo .lt{color:${kit.rgba(pal.ink, 0.36)};}
${w} .lab.todo .idx{color:${kit.rgba(pal.ink, 0.28)};}
${w} .lab.on .lt{color:var(--ink);text-shadow:0 0 30px ${kit.rgba(pal.accent, 0.45)}, 0 4px 24px rgba(0,0,0,.8);}
${w} .lab.on .idx{color:var(--accent);}
${s}-head{position:absolute;left:90px;right:90px;bottom:${1920 - 370}px;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding-bottom:20px;border-bottom:2px solid ${kit.rgba(pal.ink, 0.14)};}
${s}-kick{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;line-height:1.18;letter-spacing:.12em;color:var(--ink);opacity:.86;text-transform:uppercase;max-width:640px;}
${s}-count{font-family:var(--font-label);font-weight:var(--w-label);font-size:40px;letter-spacing:.08em;color:var(--muted);white-space:nowrap;}
${s}-count b{color:var(--ink);font-weight:var(--w-label);}
${s}-vig{position:absolute;inset:0;background:radial-gradient(95% 65% at 50% 48%, transparent 50%, rgba(0,0,0,.8) 100%);}
${s}-grain{position:absolute;inset:0;opacity:.3;mix-blend-mode:overlay;}
`;
  // label vertical centring: shift up by half its height via margin (idx 40 + gap + text)
  const body = `<div id="${c}-w" style="position:absolute;inset:0;">
${bg ? `<div id="${c}-bg"></div>` : `<div id="${c}-scrim"></div>`}
<svg id="${c}-stars1" viewBox="0 0 1080 1920">${stars(110, 1.2)}</svg>
<svg id="${c}-stars2" viewBox="0 0 1080 1920">${stars(28, 2.4)}</svg>
<div id="${c}-field" style="position:absolute;inset:0;transform-origin:${A.x.toFixed(0)}px ${A.y.toFixed(0)}px;">
  <svg id="${c}-deco" viewBox="0 0 1080 1920">${deco}${decoDots}</svg>
  <svg id="${c}-spokes" viewBox="0 0 1080 1920">${spokes}</svg>
  <svg id="${c}-edges" viewBox="0 0 1080 1920">${edgeSvg}</svg>
  ${nodeHtml}
</div>
<div id="${c}-head">
  <div id="${c}-kick">${kit.esc(P.title || "The map")}</div>
  <div id="${c}-count"><b>${pad2(ai + 1)}</b> / ${pad2(n)}</div>
</div>
<div id="${c}-vig"></div>
${bg ? grainSvg(c, 9) : ""}
</div>`;
  const t = (x) => Math.max(0, x).toFixed(3);
  const hold = Math.max(0.3, D - land - 0.3);
  const inEdge = edges.find((e) => e.i + 1 === ai);
  const script = `
${bg ? `VB.fadeIn(tl, "${s}-bg", 0, {d:0.3});` : ""}
VB.fadeIn(tl, "${s}-stars1, ${s}-stars2", 0, {d:0.4});
VB.drift(tl, "${s}-stars1", 0, {x0:0, y0:0, x1:-10, y1:-24, d:D});
VB.drift(tl, "${s}-stars2", 0, {x0:0, y0:0, x1:-24, y1:-60, d:D});
VB.fadeIn(tl, "${s}-deco, ${s}-spokes", 0.05, {d:0.5});
VB.drift(tl, "${s}-deco", 0, {x0:0, y0:0, x1:-14, y1:-36, d:D});
VB.fadeIn(tl, "${s}-edges", 0.05, {d:0.35});
tl.fromTo("${w} .node", {opacity:0, scale:0.2}, {opacity:1, scale:1, duration:0.32, ease:"back.out(2)", stagger:${(0.25 / n).toFixed(3)}}, 0.04);
tl.fromTo("${w} .lab", {opacity:0, x:-24}, {opacity:1, x:0, duration:0.36, ease:"power3.out", stagger:${(0.25 / n).toFixed(3)}}, 0.1);
VB.riseIn(tl, "${s}-head", 0.06, {y:20, d:0.35});
${inEdge ? `tl.fromTo("${s}-elit", {strokeDashoffset:${inEdge.len.toFixed(1)}}, {strokeDashoffset:0, duration:0.4, ease:"power2.inOut"}, ${t(land - 0.42)});` : ""}
tl.fromTo("${s}-core${ai}", {scale:0.5}, {scale:1, duration:0.34, ease:"back.out(3)"}, ${t(land - 0.04)});
tl.fromTo("${s}-halo", {opacity:0, scale:0.3}, {opacity:1, scale:1, duration:0.4, ease:"power2.out"}, ${t(land - 0.04)});
tl.fromTo("${s}-halo", {scale:1}, {scale:1.12, duration:${(hold / 2).toFixed(3)}, yoyo:true, repeat:1, ease:"sine.inOut"}, ${t(land + 0.36)});
tl.fromTo("${s}-ring1", {opacity:1, scale:0.6}, {opacity:0, scale:3.2, duration:0.9, ease:"power2.out"}, ${t(land)});
tl.fromTo("${s}-ring2", {opacity:0.9, scale:0.6}, {opacity:0, scale:3.2, duration:0.9, ease:"power2.out"}, ${t(land + 0.45)});
tl.fromTo("${s}-l${ai}", {scale:0.86}, {scale:1, duration:0.36, ease:"back.out(2)"}, ${t(land - 0.04)});
tl.fromTo("${s}-lt${ai}", {filter:"blur(10px)"}, {filter:"blur(0px)", duration:0.22, ease:"power2.out"}, ${t(land - 0.04)});
tl.fromTo("${s}-field", {scale:1}, {scale:1.07, duration:${(D - 0.2).toFixed(3)}, ease:"power1.inOut"}, 0);
${kit.exitAll(`${s}-field, ${s}-head, ${s}-stars1, ${s}-stars2`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
