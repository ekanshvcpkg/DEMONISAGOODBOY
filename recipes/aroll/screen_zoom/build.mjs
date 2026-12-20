// aroll.screen_zoom: the compositor scales #aroll-wrap about (focus_x, focus_y) — that point stays put on screen —
// so the ring and the callout are drawn at the same point. Clean white ring, one accent pill. No card chrome.
export default function build(ctx, kit) {
  const P = ctx.props, c = ctx.cid, s = `#${c}`;
  const x = Math.round(P.focus_x * 1080), y = Math.round(P.focus_y * 1920);
  const at = kit.keyTime(ctx, "at", 0.3);
  const r = 120;
  const pillLeft = Math.min(1045 - 40 - P.callout.length * 34, Math.max(40, x - P.callout.length * 17));
  const pillTop = Math.min(1360, Math.max(240, y + r + 30)); // pill bottom stays above y 1470
  const css = `
${s}-ring{position:absolute;left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;border:6px solid #fff;
  box-shadow:0 0 0 2000px rgba(0,0,0,.28), 0 0 30px rgba(255,255,255,.35);}
${s}-pill{position:absolute;left:${pillLeft}px;top:${pillTop}px;padding:12px 26px;border-radius:999px;background:var(--accent);color:#fff;
  font-family:var(--font-caption);font-weight:800;font-size:56px;white-space:nowrap;box-shadow:0 12px 34px rgba(0,0,0,.4);}
`;
  const body = `<div id="${c}-ring" data-layout-ignore></div>${P.callout ? `<div id="${c}-pill">${kit.esc(P.callout)}</div>` : ""}`;
  const script = `
tl.fromTo("${s}-ring", {opacity:0, scale:1.6}, {opacity:1, scale:1, duration:0.3, ease:"power3.out"}, ${(at + 0.15).toFixed(3)});
${P.callout ? `tl.fromTo("${s}-pill", {opacity:0, y:20, scale:0.9}, {opacity:1, y:0, scale:1, duration:0.25, ease:"back.out(2)"}, ${(at + 0.3).toFixed(3)});` : ""}
${kit.exitAll(`${s}-ring`, ctx)}
${P.callout ? kit.exitAll(`${s}-pill`, ctx) : ""}
`;
  return kit.scene(ctx, { css, body, script });
}
