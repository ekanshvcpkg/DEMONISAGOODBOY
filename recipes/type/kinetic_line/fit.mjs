// Fit lines of display type to a width with the real font metrics (fontkit, MIT). Breaks long lines into rows.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FONTS = JSON.parse(readFileSync(join(ROOT, "assets", "fonts", "fonts.json"), "utf8")).families;
const cache = {};

function font(fam) {
  const f = FONTS[fam] || FONTS["Anton"];
  return (cache[f.file] ||= fontkit.openSync(join(ROOT, "assets", "fonts", f.file)));
}

export function width(text, fam, size) {
  const f = font(fam);
  return (f.layout(text.toUpperCase()).advanceWidth / f.unitsPerEm) * size;
}

export function fitLines(lines, famSpec, maxW, maxSize, maxRows) {
  const fam = String(famSpec).replace(/\s+\d{3}$/, "");
  const words = lines.join(" / ").split(" ").filter(Boolean);
  for (let size = maxSize; size >= 60; size -= 4) {
    const rows = [];
    let cur = [];
    for (const w of words) {
      if (w === "/") { if (cur.length) rows.push(cur); cur = []; continue; }
      const t = [...cur, w].join(" ");
      if (cur.length && width(t, fam, size) > maxW) { rows.push(cur); cur = [w]; } else cur.push(w);
    }
    if (cur.length) rows.push(cur);
    if (rows.length <= maxRows && rows.every((r) => width(r.join(" "), fam, size) <= maxW)) return { size, rows };
  }
  return { size: 60, rows: [words.filter((w) => w !== "/")] };
}
