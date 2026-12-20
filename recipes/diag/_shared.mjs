// Shared helpers for diag.* recipes (and any recipe that needs an icon).
// icon(name, size, strokeWidth) -> inline Lucide SVG (ISC licence, assets/icons/lucide/), read at build time.
// Unknown names never crash: aliases first, then a sensible default icon.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export { backdrop, glass, kickerCss, pal, fitCaption, emphWidth } from "../data/_shared.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LUCIDE = join(HERE, "..", "..", "assets", "icons", "lucide");
export const DEFAULT_ICON = "sparkles";

// Plain words a planner is likely to say -> real Lucide names.
const ALIASES = {
  ai: "bot", robot: "bot", money: "banknote", cash: "banknote", dollar: "dollar-sign", rupee: "indian-rupee",
  euro: "euro", time: "clock", idea: "lightbulb", email: "mail", phone: "smartphone", mobile: "smartphone",
  growth: "trending-up", decline: "trending-down", chart: "chart-column", graph: "chart-line", search: "search",
  code: "code", laptop: "laptop", computer: "monitor", book: "book-open", learn: "graduation-cap", school: "graduation-cap",
  people: "users", team: "users", person: "user", heart: "heart", love: "heart", star: "star", fire: "flame",
  rocket: "rocket", target: "target", goal: "target", lock: "lock", security: "shield", shield: "shield-check",
  world: "globe", globe: "globe", travel: "plane", home: "house", house: "house", video: "video", camera: "camera",
  music: "music", chat: "message-circle", message: "message-circle", calendar: "calendar", gym: "dumbbell",
  health: "heart-pulse", food: "utensils", coffee: "coffee", sleep: "moon", write: "pen-line", writing: "pen-line",
  cloud: "cloud", data: "database", settings: "settings", tool: "wrench", tools: "wrench", work: "briefcase",
  job: "briefcase", business: "building-2", shop: "store", cart: "shopping-cart", gift: "gift", check: "check",
  yes: "check", no: "x", warning: "triangle-alert", danger: "triangle-alert", question: "circle-help", win: "trophy",
};

const cache = new Map();

export function iconName(name) {
  let n = String(name || "").trim().toLowerCase().replace(/\.svg$/, "").replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "");
  if (n && existsSync(join(LUCIDE, `${n}.svg`))) return n;
  if (ALIASES[n] && existsSync(join(LUCIDE, `${ALIASES[n]}.svg`))) return ALIASES[n];
  // "trending-up-icon" / "lucide-rocket" style slips
  const trimmed = n.replace(/^lucide-/, "").replace(/-icon$/, "");
  if (trimmed && existsSync(join(LUCIDE, `${trimmed}.svg`))) return trimmed;
  return DEFAULT_ICON;
}

// Inner markup (paths/circles) of a Lucide icon, 24x24 viewBox.
export function iconInner(name) {
  const n = iconName(name);
  if (cache.has(n)) return cache.get(n);
  let inner = "";
  try {
    const raw = readFileSync(join(LUCIDE, `${n}.svg`), "utf8");
    const m = raw.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
    inner = m ? m[1].replace(/\s+/g, " ").trim() : "";
  } catch {
    inner = '<circle cx="12" cy="12" r="9" />';
  }
  cache.set(n, inner);
  return inner;
}

// Full inline <svg>. Colour follows CSS `color` (stroke="currentColor").
// opts: {id, cls, style}
export function icon(name, size = 96, strokeWidth = 1.75, opts = {}) {
  const id = opts.id ? ` id="${opts.id}"` : "";
  const cls = opts.cls ? ` class="${opts.cls}"` : "";
  const style = opts.style ? ` style="${opts.style}"` : "";
  return `<svg${id}${cls}${style} xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconInner(name)}</svg>`;
}

// Stagger helper: n beats from t0, last one landing exactly on `land` (spacing clamped).
export function beats(n, t0, land, minGap = 0.12, maxGap = 0.45) {
  if (n <= 1) return [land];
  const gap = Math.min(maxGap, Math.max(minGap, (land - t0) / (n - 1)));
  const start = land - gap * (n - 1);
  const s0 = Math.max(0.05, start);
  return Array.from({ length: n }, (_, i) => +(s0 + i * gap).toFixed(3));
}
