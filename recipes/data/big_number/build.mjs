// data.big_number: number slams in on the key word, unit draws under it, label rises.
export default function build(ctx, kit) {
  const P = ctx.props;
  const top = ctx.layout === "AROLL_TOP_CARD";
  const land = kit.keyTime(ctx, "land_at", 0.25);
  const num = `${P.prefix || ""}${P.value}`;
  const big = top ? (num.length > 4 ? 120 : 150) : (num.length > 4 ? 340 : 460);
  const css = `
#${ctx.cid}-bg{position:absolute;inset:0;background:radial-gradient(120% 70% at 50% 45%, ${kit.rgba(ctx.style.palette.accent, 0.20)}, rgba(0,0,0,0) 70%), var(--bg);}
#${ctx.cid}-card{position:absolute;left:60px;right:60px;${top ? "top:250px;height:340px;border-radius:28px;background:var(--panel);box-shadow:0 24px 70px rgba(0,0,0,.55);" : "top:420px;bottom:520px;"}display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;}
#${ctx.cid}-num{font-family:var(--font-emph);font-weight:var(--w-emph);font-size:${big}px;line-height:.86;color:var(--ink);letter-spacing:-.01em;text-transform:uppercase;}
#${ctx.cid}-unit{margin-top:${top ? 4 : 18}px;font-family:var(--font-emph);font-size:${top ? 52 : 120}px;line-height:1;color:var(--accent);letter-spacing:.04em;}
#${ctx.cid}-rule{margin-top:${top ? 10 : 26}px;width:${top ? 220 : 420}px;height:${top ? 5 : 8}px;background:var(--accent);}
#${ctx.cid}-label{margin-top:${top ? 8 : 30}px;font-family:var(--font-caption);font-weight:var(--w-caption);font-size:${top ? 34 : 64}px;color:var(--ink);opacity:.92;}
`;
  const body = `
${top || ctx.loop ? "" : `<div id="${ctx.cid}-bg"></div>`}
<div id="${ctx.cid}-card">
  <div id="${ctx.cid}-num">${kit.esc(num)}</div>
  ${P.unit ? `<div id="${ctx.cid}-unit">${kit.esc(P.unit)}</div>` : ""}
  <div id="${ctx.cid}-rule"></div>
  ${P.label ? `<div id="${ctx.cid}-label">${kit.esc(P.label)}</div>` : ""}
</div>`;
  const s = `#${ctx.cid}`;
  const script = `
${top ? `VB.riseIn(tl, "${s}-card", 0, {d:0.3, y:-40});` : ""}
VB.slam(tl, "${s}-num", ${(land - 0.16).toFixed(3)}, {from:1.9, d:0.16});
${P.unit ? `VB.blurPop(tl, "${s}-unit", ${(land + 0.08).toFixed(3)});` : ""}
VB.drawX(tl, "${s}-rule", ${(land + 0.12).toFixed(3)}, {d:0.45});
${P.label ? `VB.riseIn(tl, "${s}-label", ${(land + 0.22).toFixed(3)}, {y:30, d:0.35});` : ""}
VB.pushIn(tl, "${s}-card", ${(land + 0.1).toFixed(3)}, {to:${top ? 1.015 : 1.04}, d:${Math.max(0.3, ctx.duration - land - 0.3).toFixed(3)}});
${kit.exitAll(`${s}-card`, ctx)}
`;
  return kit.scene(ctx, { css, body, script });
}
