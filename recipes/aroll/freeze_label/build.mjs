// aroll.freeze_label: at the key word the compositor overlays a still of that frame (the freeze); this scene adds
// a white flash edge, a slight desaturating scrim and a label card in the lower third (never over the face band).
export default function build(ctx, kit) {
  const P = ctx.props, s = `#${ctx.cid}`;
  const at = kit.keyTime(ctx, "at", 0.25);
  const css = `
${s}-edge{position:absolute;inset:18px;border:6px solid rgba(255,255,255,.92);border-radius:22px;box-shadow:0 0 60px rgba(255,255,255,.35) inset;}
${s}-scrim{position:absolute;inset:0;background:linear-gradient(180deg, rgba(0,0,0,0) 50%, rgba(0,0,0,.55) 100%);}
${s}-card{position:absolute;left:70px;right:110px;top:1190px;padding:30px 36px;border-radius:24px;background:var(--panel);box-shadow:0 30px 80px rgba(0,0,0,.6);}
${s}-tag{display:inline-block;padding:6px 14px;border-radius:999px;background:var(--accent);color:#000;font-family:var(--font-label);font-weight:var(--w-label);font-size:28px;letter-spacing:.08em;}
${s}-label{margin-top:16px;font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${P.label.length > 16 ? 70 : 92}px;line-height:.95;color:var(--ink);text-transform:uppercase;}
${s}-sub{margin-top:12px;font-family:var(--font-caption);font-weight:600;font-size:40px;color:var(--muted);}
`;
  const body = `<div id="${ctx.cid}-scrim" data-layout-ignore></div><div id="${ctx.cid}-edge" data-layout-ignore></div>
<div id="${ctx.cid}-card"><div id="${ctx.cid}-tag">FREEZE</div><div id="${ctx.cid}-label">${kit.esc(P.label)}</div>${P.sublabel ? `<div id="${ctx.cid}-sub">${kit.esc(P.sublabel)}</div>` : ""}</div>`;
  const script = `
tl.fromTo("${s}-edge", {opacity:0, scale:1.04}, {opacity:1, scale:1, duration:0.12, ease:"power2.out"}, ${at.toFixed(3)});
VB.fadeIn(tl, "${s}-scrim", ${at.toFixed(3)}, {d:0.2});
VB.riseIn(tl, "${s}-card", ${(at + 0.1).toFixed(3)}, {y:40, d:0.35});
VB.blurPop(tl, "${s}-label", ${(at + 0.18).toFixed(3)});
${kit.exitAll(`${s}-card`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
