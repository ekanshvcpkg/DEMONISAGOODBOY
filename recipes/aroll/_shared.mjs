// A-roll treatments: the compositor moves #aroll-wrap (recipe.json "treatment"); these scenes only add the
// transparent overlay that sells the move (vignette, streaks, flash edge, label). Nothing here covers the face.
export function vignette(ctx, kit, strength = 0.55) {
  return `<div id="${ctx.cid}-vig" data-layout-ignore style="position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 42%, rgba(0,0,0,0) 55%, rgba(0,0,0,${strength}) 100%);"></div>`;
}
