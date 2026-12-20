import { vignette } from "../_shared.mjs";
// aroll.punch_in: overlay = a soft vignette that breathes in with the cut punch (the scale is done on #aroll-wrap).
export default function build(ctx, kit) {
  const s = `#${ctx.cid}`;
  return kit.scene(ctx, { body: vignette(ctx, kit, 0.6), script: `VB.fadeIn(tl, "${s}-vig", 0, {d:0.25}); ${kit.exitAll(`${s}-vig`, ctx)}` });
}
