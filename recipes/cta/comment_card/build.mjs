// cta.comment_card — editorial CTA: the question as bold type over the footage (no fake app widget), a small
// white "reply" sticker with a speech-bubble glyph, and one accent underline. Lower third, never over the face.
export default function build(ctx, kit) {
  const P = ctx.props, c = ctx.cid, s = `#${c}`;
  const label = P.label || (P.keyword ? `Comment "${P.keyword}"` : "Comment below");
  const q = P.question;
  const size = q.length > 40 ? 64 : q.length > 26 ? 76 : 88;
  const D = ctx.duration;
  const css = `
${s}-scrim{position:absolute;left:0;right:0;top:1060px;height:860px;background:linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.62) 45%, rgba(0,0,0,.78));}
${s}-wrap{position:absolute;left:70px;right:110px;top:1150px;}
${s}-sticker{display:inline-flex;align-items:center;gap:14px;padding:12px 22px 12px 16px;border-radius:999px;background:#fff;color:#111;
  font-family:var(--font-caption);font-weight:800;font-size:34px;box-shadow:0 10px 30px rgba(0,0,0,.35);}
${s}-sticker svg{width:38px;height:38px;}
${s}-q{margin-top:26px;font-family:var(--font-caption);font-weight:800;font-size:${size}px;line-height:1.04;letter-spacing:-.01em;color:#fff;
  text-shadow:0 4px 24px rgba(0,0,0,.5);}
${s}-rule{margin-top:22px;width:200px;height:8px;border-radius:4px;background:var(--accent);}
`;
  const glyph = `<svg viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.8-.9L3 20l1.1-4.4A8.4 8.4 0 1 1 21 11.5z"/></svg>`;
  const body = `<div id="${c}-scrim" data-layout-ignore></div>
<div id="${c}-wrap"><div id="${c}-sticker">${glyph}<span>${kit.esc(label)}</span></div>
<div id="${c}-q">${kit.esc(q)}</div><div id="${c}-rule"></div></div>`;
  const script = `
VB.fadeIn(tl, "${s}-scrim", 0, {d:0.3});
tl.fromTo("${s}-sticker", {opacity:0, y:24, scale:0.92}, {opacity:1, y:0, scale:1, duration:0.32, ease:"back.out(1.8)"}, 0.05);
VB.riseIn(tl, "${s}-q", 0.18, {y:36, d:0.4});
VB.drawX(tl, "${s}-rule", 0.5, {d:0.45});
tl.fromTo("${s}-sticker", {rotation:0}, {rotation:-2, duration:${Math.max(0.4, D - 0.6).toFixed(3)}, ease:"sine.inOut"}, 0.4);
`;
  return kit.scene(ctx, { css, body, script });
}
