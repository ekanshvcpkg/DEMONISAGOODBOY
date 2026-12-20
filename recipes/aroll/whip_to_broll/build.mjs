// aroll.whip_to_broll: horizontal motion-blur streaks sweep across in the last 0.3 s (the A-roll itself slides out
// on #aroll-wrap); seeded streak layout.
export default function build(ctx, kit) {
  const r = kit.rng(ctx.seed || 7);
  const dir = (ctx.props.direction || "left") === "left" ? -1 : 1;
  const D = ctx.duration, t0 = Math.max(0, D - 0.32);
  let streaks = "";
  for (let i = 0; i < 14; i++) {
    const y = Math.round(200 + r() * 1500), h = Math.round(6 + r() * 40), w = Math.round(500 + r() * 900), o = (0.15 + r() * 0.35).toFixed(2);
    streaks += `<div class="${ctx.cid}-st" data-layout-ignore style="position:absolute;top:${y}px;left:${dir < 0 ? 1080 : -w}px;width:${w}px;height:${h}px;border-radius:${h}px;background:linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,${o}), rgba(255,255,255,0));filter:blur(6px);"></div>`;
  }
  const body = `<div id="${ctx.cid}-w" style="position:absolute;inset:0">${streaks}</div>`;
  const script = `tl.fromTo("#${ctx.cid}-w .${ctx.cid}-st", {x:0, opacity:0}, {x:${dir * 1900}, opacity:1, duration:0.3, ease:"power2.in", stagger:0.008}, ${t0.toFixed(3)});`;
  return kit.scene(ctx, { body, script });
}
