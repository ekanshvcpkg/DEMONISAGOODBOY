// Shared helpers for data.* recipes (and reused by diag.*): number parsing/formatting, the rich
// full-graphic backdrop, glass panel CSS, and a deterministic in-scene counter.
// Pure build-time code: no Math.random, no Date.

// ---------------------------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------------------------

// "₹1.5L" / 1500 / "75%" / "$2.4M" / "1,200+" -> {prefix, num, decimals, suffix}
// An explicit `prefix` prop wins over a currency sign found in the string.
export function parseValue(value, prefix = "", suffix = "") {
  let pre = "";
  let post = "";
  let num = 0;
  let decimals = 0;
  if (typeof value === "number" && Number.isFinite(value)) {
    num = value;
    const s = String(value);
    decimals = s.includes(".") ? Math.min(2, s.split(".")[1].length) : 0;
  } else {
    const s = String(value ?? "").trim();
    const m = s.match(/^([^\d\-.]*?)\s*(-?[\d,]*\.?\d+)\s*(.*)$/);
    if (m) {
      pre = m[1];
      const digits = m[2].replace(/,/g, "");
      num = Number(digits);
      decimals = digits.includes(".") ? Math.min(2, digits.split(".")[1].length) : 0;
      post = m[3];
    } else {
      // Not a number at all ("ALL", "Zero"): show it as-is, no counting.
      return { prefix: prefix || "", num: null, decimals: 0, suffix: suffix || "", raw: s };
    }
  }
  return { prefix: prefix || pre, num, decimals, suffix: (post || "") + (suffix || ""), raw: null };
}

// Group digits: western 1,234,567 or Indian 12,34,567 (used with ₹).
export function group(intStr, indian = false) {
  if (!indian) return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const neg = intStr.startsWith("-");
  const s = neg ? intStr.slice(1) : intStr;
  if (s.length <= 3) return intStr;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + rest + "," + last3;
}

export function formatNum(n, decimals = 0, indian = false) {
  const s = Number(n).toFixed(decimals);
  const [i, d] = s.split(".");
  return group(i, indian) + (d ? "." + d : "");
}

// Final display string for a parsed value.
export function display(pv) {
  if (pv.num == null) return `${pv.prefix}${pv.raw}${pv.suffix}`;
  return `${pv.prefix}${formatNum(pv.num, pv.decimals, pv.prefix.includes("₹"))}${pv.suffix}`;
}

// Approx rendered width of a string in a condensed display face (Anton) at size 1px.
export function emphWidth(text) {
  let w = 0;
  for (const ch of String(text)) {
    if (/[0-9]/.test(ch)) w += 0.56;
    else if (/[.,:]/.test(ch)) w += 0.26;
    else if (/[%₹$€£]/.test(ch)) w += 0.66;
    else if (/[A-Z]/.test(ch)) w += 0.58;
    else if (ch === " ") w += 0.22;
    else w += 0.5;
  }
  return Math.max(w, 0.5);
}
// Largest font size (<= max) at which `text` fits `maxW` px.
export function fitEmph(text, maxW, max) {
  return Math.max(40, Math.min(max, Math.floor(maxW / emphWidth(text))));
}
// Same for the caption face (Inter Tight 800), rough average 0.56em per char.
export function fitCaption(text, maxW, max, min = 40) {
  const w = Math.max(1, String(text).length) * 0.56;
  return Math.max(min, Math.min(max, Math.floor(maxW / w)));
}

// In-scene counter source (inline into the scene script once). Counts with `decimals` while rolling
// and writes the exact final string at the end, so "1L" rolls 0.0 -> 1.0 and lands on "1L".
export const COUNTER_JS = `
function vbRoll(tl, el, t, o) {
  var obj = {v: o.from || 0};
  var dec = o.rollDecimals != null ? o.rollDecimals : (o.decimals || 0);
  function grp(i){ if (!o.indian) return i.replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); var neg = i.charAt(0)==="-"; var s = neg ? i.slice(1) : i; if (s.length<=3) return i; return (neg?"-":"") + s.slice(0,-3).replace(/\\B(?=(\\d{2})+(?!\\d))/g, ",") + "," + s.slice(-3); }
  function fmt(v){ var s = Number(v).toFixed(dec).split("."); return (o.prefix||"") + grp(s[0]) + (s[1] ? "." + s[1] : "") + (o.suffix||""); }
  el.textContent = fmt(o.from || 0);
  tl.to(obj, {v:o.to, duration:o.d||0.9, ease:o.ease||"power2.out", onUpdate:function(){
    el.textContent = (this.progress() >= 1 && o.final != null) ? o.final : fmt(obj.v);
  }}, t);
}
`;

// Parsed value -> counter options (JSON-safe), or null when the value cannot count.
export function counterOpts(pv, from = 0) {
  if (pv.num == null) return null;
  const small = Math.abs(pv.num) < 10 && pv.decimals === 0 && pv.num !== Math.round(from);
  return {
    from,
    to: pv.num,
    decimals: pv.decimals,
    rollDecimals: small && Math.abs(pv.num) > 1 ? 1 : pv.decimals,
    prefix: pv.prefix,
    suffix: pv.suffix,
    indian: pv.prefix.includes("₹"),
    final: display(pv),
  };
}

// ---------------------------------------------------------------------------------------------
// Look-aware styling
// ---------------------------------------------------------------------------------------------

export function pal(ctx) {
  const p = (ctx.style && ctx.style.palette) || {};
  return {
    bg: p.bg || "#0B0B0D",
    ink: p.ink || "#F4F1EC",
    muted: p.muted || "#8A8680",
    accent: p.accent || "#E0352B",
    deep: (p.gradient_map && p.gradient_map[1]) || "#1a1a1f",
  };
}

// Full-graphic backdrop: layered radial light, a masked hairline grid, film noise and a vignette.
// Returns {css, html, script}. With ctx.loop set it is only a soft scrim (the loop shows through).
// focusY = where the light pools (px). Elements: <cid>-bg, -glow, -grid, -noise, -vig.
export function backdrop(ctx, kit, { focusY = 860, strength = 1, grid = true } = {}) {
  const c = ctx.cid;
  const P = pal(ctx);
  const fy = ((focusY / 1920) * 100).toFixed(1);
  if (ctx.loop) {
    return {
      css: `#${c}-bg{position:absolute;inset:0;background:radial-gradient(90% 60% at 50% ${fy}%, ${kit.rgba(P.bg, 0.35)}, ${kit.rgba(P.bg, 0.72)} 80%);}`,
      html: `<div id="${c}-bg"></div>`,
      script: `VB.fadeIn(tl, "#${c}-bg", 0, {d:0.2});`,
    };
  }
  const a = (x) => kit.rgba(P.accent, +(x * strength).toFixed(3));
  const css = `
#${c}-bg{position:absolute;inset:0;background:
  radial-gradient(60% 34% at 50% ${fy}%, ${a(0.16)}, transparent 72%),
  radial-gradient(120% 50% at 50% 108%, ${kit.rgba(P.deep, 0.9)}, transparent 70%),
  radial-gradient(140% 90% at 50% 38%, ${kit.rgba(P.deep, 0.55)}, ${P.bg} 70%);}
#${c}-glow{position:absolute;left:90px;top:${focusY - 520}px;width:900px;height:1040px;border-radius:50%;
  background:radial-gradient(closest-side, ${a(0.22)}, ${a(0.06)} 55%, transparent 100%);filter:blur(30px);}
#${c}-grid{position:absolute;left:-90px;top:-90px;width:1260px;height:2100px;opacity:${grid ? 1 : 0};
  background-image:linear-gradient(${kit.rgba(P.ink, 0.055)} 1px, transparent 1px),linear-gradient(90deg, ${kit.rgba(P.ink, 0.055)} 1px, transparent 1px);
  background-size:90px 90px;
  -webkit-mask-image:radial-gradient(52% 36% at 50% ${(((focusY + 90) / 2100) * 100).toFixed(1)}%, #000 20%, transparent 85%);
  mask-image:radial-gradient(52% 36% at 50% ${(((focusY + 90) / 2100) * 100).toFixed(1)}%, #000 20%, transparent 85%);}
#${c}-noise{position:absolute;inset:0;opacity:.07;mix-blend-mode:overlay;}
#${c}-vig{position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 46%, transparent 52%, rgba(0,0,0,.72) 100%);}
`;
  const html = `
<div id="${c}-bg"></div>
<div id="${c}-glow"></div>
<div id="${c}-grid"></div>
<svg id="${c}-noise" width="1080" height="1920" viewBox="0 0 1080 1920" aria-hidden="true">
  <filter id="${c}-nf"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${(ctx.seed || 1) % 97}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  <rect width="1080" height="1920" filter="url(#${c}-nf)"/>
</svg>
<div id="${c}-vig"></div>`;
  const D = Number(ctx.duration);
  const script = `
VB.fadeIn(tl, "#${c}-bg, #${c}-grid, #${c}-vig", 0, {d:0.22});
tl.fromTo("#${c}-glow", {opacity:0, scale:0.85}, {opacity:1, scale:1, duration:0.5, ease:"power2.out"}, 0);
tl.fromTo("#${c}-glow", {x:-30, y:20}, {x:30, y:-30, duration:${Math.max(0.5, D).toFixed(3)}, ease:"sine.inOut"}, 0);
tl.fromTo("#${c}-grid", {y:0}, {y:-60, duration:${Math.max(0.5, D).toFixed(3)}, ease:"none"}, 0);`;
  return { css, html, script };
}

// Glass panel: layered fill, hairline border, deep shadow. Use as a CSS declaration block body.
export function glass(ctx, kit, { radius = 36, alpha = 0.72, lift = 1 } = {}) {
  const P = pal(ctx);
  return `border-radius:${radius}px;
background:linear-gradient(180deg, ${kit.rgba(P.ink, 0.075)}, ${kit.rgba(P.ink, 0.02)} 40%, ${kit.rgba(P.ink, 0.01)}),${kit.rgba(P.bg, alpha)};
border:1.5px solid ${kit.rgba(P.ink, 0.10)};
box-shadow:0 ${Math.round(40 * lift)}px ${Math.round(90 * lift)}px rgba(0,0,0,.55), 0 ${Math.round(8 * lift)}px ${Math.round(24 * lift)}px rgba(0,0,0,.35), inset 0 1.5px 0 ${kit.rgba(P.ink, 0.10)};`;
}

// Small caps kicker style (mono).
export function kickerCss(sel, size = 40) {
  return `${sel}{font-family:var(--font-label);font-weight:var(--w-label);font-size:${size}px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);line-height:1.1;}`;
}

// Compact big numbers for tight spaces: 1,450,000 -> 1.45M ; with ₹ 1,50,000 -> 1.5L, 2,00,00,000 -> 2Cr.
// Returns {num, decimals, suffix}; small numbers pass through.
export function compact(n, prefix = "", minAbs = 100000) {
  const a = Math.abs(n);
  const steps = String(prefix).includes("₹")
    ? [[1e7, "Cr"], [1e5, "L"], [1e3, "K"]]
    : [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  if (a < minAbs) {
    const s = String(n);
    return { num: n, decimals: s.includes(".") ? Math.min(2, s.split(".")[1].length) : 0, suffix: "" };
  }
  for (const [v, sfx] of steps) {
    if (a >= v) {
      const q = n / v;
      const decimals = Math.abs(q) >= 100 ? 0 : Math.abs(q - Math.round(q)) < 0.05 ? 0 : (Math.abs(q * 10 - Math.round(q * 10)) < 0.05 ? 1 : 2);
      return { num: +q.toFixed(decimals), decimals, suffix: sfx };
    }
  }
  return { num: n, decimals: 0, suffix: "" };
}
