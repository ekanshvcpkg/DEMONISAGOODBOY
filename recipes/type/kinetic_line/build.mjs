// type.kinetic_line — big editorial type on the blurred footage. Words cut in one by one (fast ease-out, no bounce),
// the highlight word lands on its spoken word in the accent colour, then the block drifts. Sized with real metrics
// (85% of the frame width max); 1-3 lines, centred in the upper-middle band.
import { fitLines } from "./fit.mjs";

export default function build(ctx, kit) {
  const P = ctx.props, c = ctx.cid, s = `#${c}`;
  const lines = String(P.text).split("/").map((x) => x.trim()).filter(Boolean);
  const hl = (P.highlight || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const fam = (ctx.style.fonts && ctx.style.fonts.emphasis) || "Anton";
  const { size, rows } = fitLines(lines, fam, 918, 200, 3);
  const land = kit.keyTime(ctx, "land_at", 0.35);
  let wi = 0, words = [];
  const html = rows.map((row) => `<div class="${c}-row">` + row.map((w) => {
    const id = `${c}-w${wi++}`;
    const isHl = hl && w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") === hl;
    words.push({ id, isHl });
    return `<span id="${id}" class="${c}-w${isHl ? ` ${c}-hl` : ""}">${kit.esc(w)}</span>`;
  }).join(" ") + `</div>`).join("");
  const blockH = rows.length * size * 0.98;
  const top = Math.max(360, 820 - blockH / 2);
  const css = `
${s}-shade{position:absolute;inset:0;background:radial-gradient(80% 55% at 50% 45%, rgba(0,0,0,.28), rgba(0,0,0,.62));}
${s}-block{position:absolute;left:81px;right:81px;top:${Math.round(top)}px;text-align:center;}
${s}-kick{font-family:var(--font-caption);font-weight:700;font-size:40px;letter-spacing:.02em;color:rgba(255,255,255,.78);margin-bottom:18px;}
.${c}-row{font-family:"${fam.replace(/\s+\d{3}$/, "")}",var(--font-emph);font-weight:var(--w-emph);font-size:${size}px;line-height:.98;
  color:#fff;text-transform:uppercase;white-space:nowrap;text-shadow:0 6px 40px rgba(0,0,0,.45);}
.${c}-w{display:inline-block;}
.${c}-hl{color:var(--accent);}
`;
  const body = `<div id="${c}-shade" data-layout-ignore></div><div id="${c}-block">${P.kicker ? `<div id="${c}-kick">${kit.esc(P.kicker)}</div>` : ""}${html}</div>`;
  const n = words.length;
  const step = Math.min(0.09, Math.max(0.04, (land - 0.1) / Math.max(1, n)));
  let script = `VB.fadeIn(tl, "${s}-shade", 0, {d:0.18});\n`;
  if (P.kicker) script += `VB.fadeIn(tl, "${s}-kick", 0.02, {d:0.2});\n`;
  words.forEach((w, i) => {
    const t = w.isHl ? Math.max(0.05, land - 0.05) : 0.04 + i * step;
    script += w.isHl
      ? `tl.fromTo("#${w.id}", {opacity:0, y:18, scale:1.12}, {opacity:1, y:0, scale:1, duration:0.18, ease:"power3.out"}, ${t.toFixed(3)});\n`
      : `tl.fromTo("#${w.id}", {opacity:0, y:26}, {opacity:1, y:0, duration:0.2, ease:"power3.out"}, ${t.toFixed(3)});\n`;
  });
  script += kit.exitAll(`${s}-block`, ctx);
  return kit.scene(ctx, { css, body, script, families: [fam.replace(/\s+\d{3}$/, "")] });
}
