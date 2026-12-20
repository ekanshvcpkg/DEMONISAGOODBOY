import { vignette } from "../_shared.mjs";
// aroll.push_in_slow: the push itself is a linear scale on #aroll-wrap over the beat; overlay = faint vignette.
export default function build(ctx, kit) {
  const s = `#${ctx.cid}`;
  return kit.scene(ctx, { body: vignette(ctx, kit, 0.4), script: `VB.fadeIn(tl, "${s}-vig", 0, {d:0.6}); ${kit.exitAll(`${s}-vig`, ctx)}` });
}
