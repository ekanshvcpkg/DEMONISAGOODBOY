// Shared helpers for chapter.* maps (a recurring list map; same recipe, next item active each time).
export { grainSvg, hash, textW } from "../place/_shared.mjs";

// items may be strings or {label, ...}; returns plain labels.
export function labels(items) {
  return (items || []).map((it) => (typeof it === "string" ? it : (it && (it.label || it.city || it.name)) || "")).map((s) => String(s).trim());
}

// 1-based active -> 0-based index clamped into the list.
export function activeIdx(P, n) {
  const a = Math.round(Number(P.active) || 1);
  return Math.min(Math.max(a, 1), Math.max(1, n)) - 1;
}

export const pad2 = (i) => String(i).padStart(2, "0");

// Font size so that `text` fits `width` px (rough width model), between lo and hi.
export function fitFont(text, width, hi, lo, k = 0.56) {
  const n = Math.max(1, String(text).length);
  return Math.max(lo, Math.min(hi, Math.floor(width / (n * k))));
}

// Seeded dust motes: absolutely positioned dots that drift upward. Returns {html, script}.
export function dust(cid, kit, rnd, color, n, D, area = [0, 1080, 200, 1700]) {
  let html = "", script = "";
  for (let i = 0; i < n; i++) {
    const x = area[0] + rnd() * (area[1] - area[0]);
    const y = area[2] + rnd() * (area[3] - area[2]);
    const s = 2 + rnd() * 4;
    const o = 0.15 + rnd() * 0.5;
    const b = rnd() < 0.3 ? 2 : 0;
    html += `<div id="${cid}-mote${i}" class="vb-mote" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;opacity:${o.toFixed(2)};${b ? "filter:blur(1.5px);" : ""}background:${color};"></div>`;
    script += `VB.drift(tl, "#${cid}-mote${i}", 0, {x0:0, y0:0, x1:${((rnd() - 0.5) * 40).toFixed(0)}, y1:${(-30 - rnd() * 90).toFixed(0)}, d:D});\n`;
  }
  return { html, script };
}
