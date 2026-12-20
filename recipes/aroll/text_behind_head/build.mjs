import { vignette } from "../_shared.mjs";
// aroll.text_behind_head: the behind-head word + matte are placed by the compositor (measured head top);
// this overlay adds depth (top haze so the big word reads, faint vignette).
export default function build(ctx, kit) {
  const s = `#${ctx.cid}`;
  const body = `${vignette(ctx, kit, 0.45)}<div id="${ctx.cid}-haze" data-layout-ignore style="position:absolute;left:0;top:0;width:1080px;height:760px;background:linear-gradient(180deg, rgba(0,0,0,.35), rgba(0,0,0,0));"></div>`;
  return kit.scene(ctx, { body, script: `VB.fadeIn(tl, "${s}-vig", 0, {d:0.4}); VB.fadeIn(tl, "${s}-haze", 0, {d:0.4}); ${kit.exitAll(`${s}-vig`, ctx)}` });
}
