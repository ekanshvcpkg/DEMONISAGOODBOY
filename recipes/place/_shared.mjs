// Shared map machinery for place.* and chapter.dark_map_pins.
// Everything here runs at BUILD time in node: geography -> static SVG path strings baked into the scene.
// Data: assets/geo/countries-{50m,110m}.json (Natural Earth via world-atlas, ISC/public domain),
//       assets/geo/cities.json (VBase city table, public coordinates).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as d3 from "d3-geo";
import * as topojson from "topojson-client";

const HERE = dirname(fileURLToPath(import.meta.url));
const GEO = join(HERE, "..", "..", "assets", "geo");

const cache = {};
function topo(res) {
  if (!cache[res]) {
    const t = JSON.parse(readFileSync(join(GEO, `countries-${res}.json`), "utf8"));
    cache[res] = {
      t,
      land: topojson.merge(t, t.objects.countries.geometries.filter((g) => g.id !== "010")),
      landAll: topojson.feature(t, t.objects.land),
      countries: topojson.feature(t, t.objects.countries).features,
      borders: topojson.mesh(t, t.objects.countries, (a, b) => a !== b),
    };
  }
  return cache[res];
}

// ---------- names ----------
export function norm(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

let CITY_IDX = null;
function cityIndex() {
  if (CITY_IDX) return CITY_IDX;
  const data = JSON.parse(readFileSync(join(GEO, "cities.json"), "utf8")).cities;
  CITY_IDX = new Map();
  for (const c of data) {
    for (const n of [c.name, ...(c.aliases || [])]) {
      const k = norm(n);
      if (k && !CITY_IDX.has(k)) CITY_IDX.set(k, c);
    }
  }
  return CITY_IDX;
}

// "Bangalore", "bengaluru, india", "São Paulo" -> city record or null.
export function findCity(name) {
  if (!name) return null;
  const idx = cityIndex();
  const k = norm(name);
  if (idx.has(k)) return idx.get(k);
  const head = norm(String(name).split(",")[0]);
  if (idx.has(head)) return idx.get(head);
  return null;
}

const ISO3 = {
  IND: "356", ARE: "784", SAU: "682", QAT: "634", KWT: "414", OMN: "512", BHR: "048", IRN: "364", IRQ: "368",
  JOR: "400", LBN: "422", ISR: "376", TUR: "792", PAK: "586", BGD: "050", NPL: "524", LKA: "144", AFG: "004",
  UZB: "860", KAZ: "398", GBR: "826", IRL: "372", FRA: "250", DEU: "276", NLD: "528", BEL: "056", LUX: "442",
  CHE: "756", AUT: "040", ESP: "724", PRT: "620", ITA: "380", GRC: "300", SWE: "752", NOR: "578", DNK: "208",
  FIN: "246", ISL: "352", POL: "616", CZE: "203", HUN: "348", ROU: "642", BGR: "100", SRB: "688", HRV: "191",
  SVN: "705", SVK: "703", EST: "233", LVA: "428", LTU: "440", UKR: "804", BLR: "112", RUS: "643", GEO: "268",
  ARM: "051", AZE: "031", USA: "840", CAN: "124", MEX: "484", CUB: "192", PAN: "591", PRI: "630", COL: "170",
  PER: "604", ECU: "218", VEN: "862", CHL: "152", ARG: "032", URY: "858", BRA: "076", BOL: "068", PRY: "600",
  AUS: "036", NZL: "554", SGP: "702", MYS: "458", THA: "764", IDN: "360", PHL: "608", VNM: "704", KHM: "116",
  MMR: "104", LAO: "418", JPN: "392", KOR: "410", PRK: "408", CHN: "156", HKG: "344", MAC: "446", TWN: "158",
  MNG: "496", EGY: "818", NGA: "566", GHA: "288", KEN: "404", ETH: "231", TZA: "834", UGA: "800", RWA: "646",
  ZAF: "710", MAR: "504", TUN: "788", DZA: "012", SEN: "686", CIV: "384", COD: "180", AGO: "024", ZWE: "716",
  ZMB: "894", MOZ: "508", MDG: "450", SDN: "729", MUS: "480", MDV: "462", SYC: "690", MLT: "470", SYR: "760",
  YEM: "887", LBY: "434", MLI: "466", NER: "562", TCD: "148", CMR: "120", SOM: "706", NAM: "516", BWA: "072",
  GRL: "304", CYP: "196", MNE: "499", ALB: "008", MKD: "807", BIH: "070", MDA: "498", KGZ: "417", TJK: "762",
  TKM: "795", BTN: "064", BRN: "096", PNG: "598", FJI: "242", CRI: "188", GTM: "320", HND: "340", NIC: "558",
  SLV: "222", DOM: "214", HTI: "332", JAM: "388", BHS: "044", GUY: "328", SUR: "740",
};
const COUNTRY_ALIAS = {
  "usa": "840", "us": "840", "u s": "840", "u s a": "840", "united states": "840", "america": "840", "the us": "840",
  "uk": "826", "u k": "826", "britain": "826", "great britain": "826", "england": "826", "scotland": "826", "wales": "826",
  "uae": "784", "emirates": "784", "the uae": "784", "korea": "410", "south korea": "410", "czech republic": "203",
  "ivory coast": "384", "cote d ivoire": "384", "drc": "180", "dr congo": "180", "democratic republic of the congo": "180",
  "bosnia": "070", "bosnia and herzegovina": "070", "north macedonia": "807", "holland": "528", "turkiye": "792",
  "swaziland": "748", "burma": "104", "dominican republic": "214", "central african republic": "140",
  "saudi": "682", "ksa": "682", "south sudan": "728", "russian federation": "643", "the netherlands": "528",
  "viet nam": "704", "laos": "418", "lao pdr": "418", "north korea": "408", "hongkong": "344", "macau": "446",
  "the philippines": "608", "new zealand": "554", "aotearoa": "554", "persia": "364", "deutschland": "276",
  "espana": "724", "nippon": "392", "bharat": "356", "hindustan": "356",
};

// Country name / alias / ISO-A3 / numeric id -> {id, name, feature(res)} or null.
export function findCountry(q) {
  if (q == null || q === "") return null;
  const raw = String(q).trim();
  let id = null;
  if (/^\d{1,3}$/.test(raw)) id = raw.padStart(3, "0");
  else if (/^[A-Za-z]{3}$/.test(raw) && ISO3[raw.toUpperCase()]) id = ISO3[raw.toUpperCase()];
  else {
    const k = norm(raw);
    if (COUNTRY_ALIAS[k]) id = COUNTRY_ALIAS[k];
    else {
      const hit = topo("50m").countries.find((f) => norm(f.properties.name) === k);
      if (hit) id = hit.id;
    }
  }
  if (!id) return null;
  const f50 = topo("50m").countries.find((f) => f.id === id);
  if (!f50) return null;
  return { id, name: f50.properties.name, feature: (res = "50m") => topo(res).countries.find((f) => f.id === id) || f50 };
}

export function iso3ToId(iso) {
  return iso ? ISO3[String(iso).toUpperCase()] || null : null;
}

// A place prop -> {label, lat, lon, known, city, country, iso_a3}. Never throws.
// Accepts "Pune" | {city:"Pune", label?} | {label, lat, lon} | {name, ...}.
export function resolvePlace(p) {
  if (p == null) return { label: "", lat: null, lon: null, known: false };
  if (typeof p === "string") p = { city: p };
  const cityName = p.city || p.name || p.label || "";
  const label = String(p.label || p.city || p.name || "").trim();
  if (Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)) && p.lat !== null && p.lon !== null && p.lat !== "" && p.lon !== "") {
    const c = findCity(cityName);
    return { label, lat: Number(p.lat), lon: Number(p.lon), known: true, city: c ? c.name : cityName, country: c ? c.country : (p.country || ""), iso_a3: c ? c.iso_a3 : null };
  }
  const c = findCity(cityName);
  if (c) return { label, lat: c.lat, lon: c.lon, known: true, city: c.name, country: c.country, iso_a3: c.iso_a3 };
  // Maybe it is a country name: use its centroid.
  const k = findCountry(cityName);
  if (k) {
    const [lon, lat] = d3.geoCentroid(k.feature("110m"));
    return { label, lat, lon, known: true, city: k.name, country: k.name, iso_a3: null, isCountry: true };
  }
  return { label, lat: null, lon: null, known: false };
}

export function fmtCoord(lat, lon) {
  if (lat == null || lon == null) return "";
  const a = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}`;
  const b = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
  return `${a}  ${b}`;
}

export function distanceKm(a, b) {
  return d3.geoDistance([a.lon, a.lat], [b.lon, b.lat]) * 6371;
}

// Circular mean of longitudes (handles the antimeridian).
function meanLon(lons) {
  let x = 0, y = 0;
  for (const l of lons) { x += Math.cos((l * Math.PI) / 180); y += Math.sin((l * Math.PI) / 180); }
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/**
 * Build a map for a frame.
 *  opts.points   [[lon,lat],...] to frame (may be empty -> world)
 *  opts.feature  GeoJSON feature to frame instead (country)
 *  opts.box      [[x0,y0],[x1,y1]] the screen box the framed content must fit (px)
 *  opts.minSpan  minimum degrees of longitude visible across the box width (zoom cap)
 *  opts.pad      fractional padding around the content (0.35 = 35% each side of the content span)
 *  opts.over     overscan factor of the rendered area around the frame (for zoom-out starts / drift), e.g. 1.6
 *  opts.step     dot-matrix pitch (px) at final scale
 */
export function makeMap(opts) {
  const W = opts.width || 1080, H = opts.height || 1920;
  const box = opts.box || [[90, 380], [990, 1300]];
  const pts = (opts.points || []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const lons = opts.feature ? [d3.geoCentroid(opts.feature)[0]] : pts.map((p) => p[0]);
  const rot = lons.length ? -meanLon(lons) : -20;

  // Frame target: a MultiPoint of the content, widened to the minimum span.
  let frame;
  const minSpan = opts.minSpan ?? 14;
  if (opts.feature) {
    frame = opts.feature;
  } else if (pts.length) {
    const rp = pts.map(([lo, la]) => [((lo + rot + 540) % 360) - 180, la]);
    let x0 = Math.min(...rp.map((p) => p[0])), x1 = Math.max(...rp.map((p) => p[0]));
    let y0 = Math.min(...rp.map((p) => p[1])), y1 = Math.max(...rp.map((p) => p[1]));
    const pad = opts.pad ?? 0.3;
    const sx = Math.max(x1 - x0, minSpan), sy = Math.max(y1 - y0, minSpan * 0.6);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    x0 = cx - sx * (0.5 + pad); x1 = cx + sx * (0.5 + pad);
    y0 = Math.max(-80, cy - sy * (0.5 + pad)); y1 = Math.min(84, cy + sy * (0.5 + pad));
    frame = { type: "MultiPoint", coordinates: [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [cx, cy]].map(([a, b]) => [a - rot, b]) };
  } else {
    frame = { type: "Sphere" };
  }

  const span = pts.length > 1 ? Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])) : 0;
  const world = !pts.length && !opts.feature;
  let proj;
  if (opts.globe) {
    const g = opts.globe;
    proj = d3.geoOrthographic().rotate(g.rotate).scale(g.radius).translate(g.center).clipAngle(90);
  } else {
    proj = (world || span > 140 ? d3.geoNaturalEarth1() : d3.geoMercator()).rotate([rot, 0]);
    proj.fitExtent(box, frame);
  }
  if (opts.feature && opts.featurePad) {
    // shrink so the feature sits inside the box with padding
    proj.scale(proj.scale() / (1 + opts.featurePad));
    const c = proj(d3.geoCentroid(opts.feature));
    const [tx, ty] = proj.translate();
    proj.translate([tx + ((box[0][0] + box[1][0]) / 2 - c[0]), ty + ((box[0][1] + box[1][1]) / 2 - c[1])]);
  }

  if (opts.maxScale && proj.scale() > opts.maxScale) {
    const mid = [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2];
    const ctr = proj.invert(mid);
    proj.scale(opts.maxScale);
    const q = proj(ctr);
    const [tx, ty] = proj.translate();
    proj.translate([tx + mid[0] - q[0], ty + mid[1] - q[1]]);
  }
  const over = opts.over ?? 1.5;
  const ex = [[W / 2 - (W * over) / 2, H / 2 - (H * over) / 2], [W / 2 + (W * over) / 2, H / 2 + (H * over) / 2]];
  proj.clipExtent(ex);

  // Scale in px per degree at the equator-ish: decide the resolution.
  const k = proj.scale();
  const res = opts.res || (k > (opts.globe ? 1400 : 900) ? "50m" : "110m");
  const T = topo(res);
  const path = d3.geoPath(proj);
  const r1 = (n) => Math.round(n * 10) / 10;
  const dPath = (g) => {
    const s = path(g);
    return s ? s.replace(/(\d+\.\d{2,})/g, (m) => String(r1(Number(m)))) : "";
  };

  // Dot matrix of land via scanline fill of the projected land polygons.
  const step = opts.step || 13;
  function rings(geo) {
    const out = [];
    let cur = null;
    const ctx = {
      moveTo(x, y) { cur = [[x, y]]; out.push(cur); },
      lineTo(x, y) { cur.push([x, y]); },
      closePath() {},
      arc() {}, beginPath() {},
    };
    d3.geoPath(proj, ctx)(geo);
    return out;
  }
  function dotsIn(geo, stepPx = step, filter) {
    const rs = rings(geo);
    const edges = [];
    for (const r of rs) for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      if (a[1] !== b[1]) edges.push(a[1] < b[1] ? [a, b] : [b, a]);
    }
    const pts = [];
    const y0 = Math.ceil(ex[0][1] / stepPx) * stepPx, y1 = ex[1][1];
    for (let y = y0; y <= y1; y += stepPx) {
      const xs = [];
      for (const [a, b] of edges) if (y >= a[1] && y < b[1]) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      xs.sort((p, q) => p - q);
      const row = Math.round(y / stepPx);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const off = (row % 2) * (stepPx / 2);
        let x = Math.ceil((xs[i] - off) / stepPx) * stepPx + off;
        for (; x <= xs[i + 1]; x += stepPx) if (!filter || filter(x, y)) pts.push([x, y]);
      }
    }
    return pts;
  }
  const dotsD = (pts) => pts.map(([x, y]) => `M${r1(x)} ${r1(y)}h0`).join("");

  return {
    proj,
    res,
    extent: ex,
    project: (lon, lat) => proj([lon, lat]),
    land: () => dPath(T.land),
    borders: () => dPath(T.borders),
    country: (f) => dPath(f),
    countryFeature: (id) => T.countries.find((f) => f.id === id) || null,
    graticule: (stepDeg = 10) => dPath(d3.geoGraticule().step([stepDeg, stepDeg])()),
    sphere: () => dPath({ type: "Sphere" }),
    // great-circle line a->b (clipped by the projection; on a globe the far side vanishes)
    line: (a, b) => dPath({ type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]] }),
    visible: (lon, lat) => !opts.globe || d3.geoDistance([lon, lat], [-opts.globe.rotate[0], -opts.globe.rotate[1]]) < Math.PI / 2 - 0.05,
    landDots: (stepPx, filter) => dotsD(dotsIn(T.land, stepPx, filter)),
    featureDots: (f, stepPx) => dotsD(dotsIn(f, stepPx)),
    // Great-circle arc a->b as projected polyline points (n samples) and an SVG path.
    arc: (a, b, n = 64, lift = 0.18) => {
      const ip = d3.geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
      const raw = [];
      for (let i = 0; i <= n; i++) raw.push(proj(ip(i / n)));
      // bow the projected curve sideways (screen space) so short hops still read as a flight arc
      const A = raw[0], B = raw[n];
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len, ny = dx / len;
      if (ny > 0) { nx = -nx; ny = -ny; } // bow upward
      const pts = raw.map((p, i) => {
        const t = i / n, h = Math.sin(Math.PI * t) * len * lift;
        return [p[0] + nx * h, p[1] + ny * h];
      });
      return { pts, d: "M" + pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L"), len: pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) };
    },
  };
}

// Main landmass(es) of a country for framing: polygons within 25 deg of the largest one (drops Alaska, Guiana...).
export function framingFeature(f) {
  if (!f || !f.geometry || f.geometry.type !== "MultiPolygon") return f;
  const polys = f.geometry.coordinates.map((c) => ({ type: "Polygon", coordinates: c }));
  const areas = polys.map((p) => d3.geoArea(p));
  const big = polys[areas.indexOf(Math.max(...areas))];
  const bc = d3.geoCentroid(big);
  const keep = polys.filter((p) => d3.geoDistance(d3.geoCentroid(p), bc) < (25 * Math.PI) / 180);
  return { type: "Feature", properties: f.properties, geometry: { type: "MultiPolygon", coordinates: keep.map((p) => p.coordinates) } };
}

// Shared visual language for every map frame (dot-matrix land, faint borders, graticule, vignette).
export function mapCss(cid, kit, style, o = {}) {
  const p = style.palette;
  return `
#${cid}-mapbg{position:absolute;inset:0;background:
  radial-gradient(70% 45% at ${o.gx ?? 50}% ${o.gy ?? 46}%, ${kit.rgba(p.accent, 0.10)}, transparent 70%),
  radial-gradient(120% 80% at 50% 40%, ${kit.rgba(p.ink, 0.045)}, transparent 70%),
  linear-gradient(180deg, ${p.bg} 0%, ${kit.rgba(p.bg, 1)} 100%);}
#${cid}-w .vb-map{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;}
#${cid}-w .vb-grat{fill:none;stroke:${kit.rgba(p.ink, 0.05)};stroke-width:1;}
#${cid}-w .vb-landfill{fill:${kit.rgba(p.ink, 0.035)};stroke:none;}
#${cid}-w .vb-dots{fill:none;stroke:${kit.rgba(p.ink, 0.22)};stroke-linecap:round;}
#${cid}-w .vb-borders{fill:none;stroke:${kit.rgba(p.ink, 0.12)};stroke-width:1.2;stroke-linejoin:round;}
#${cid}-w .vb-coast{fill:none;stroke:${kit.rgba(p.ink, 0.16)};stroke-width:1.4;stroke-linejoin:round;}
#${cid}-vig{position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(85% 60% at 50% 45%, transparent 45%, ${kit.rgba("#000000", 0.78)} 100%),
  linear-gradient(180deg, ${kit.rgba("#000000", 0.55)} 0%, transparent 16%, transparent 80%, ${kit.rgba("#000000", 0.7)} 100%);}
#${cid}-grain{position:absolute;inset:0;pointer-events:none;opacity:.5;mix-blend-mode:overlay;}
`;
}

// Inline SVG noise for a subtle film grain (static, deterministic).
export function grainSvg(cid, seed = 3) {
  return `<svg id="${cid}-grain" width="1080" height="1920" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg"><filter id="${cid}-gn"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${seed}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .55 0"/></filter><rect width="1080" height="1920" filter="url(#${cid}-gn)"/></svg>`;
}

// Map pin: glowing core + halo rings + stem. Returns markup for an absolutely positioned pin at (x,y).
export function pinMarkup(id, x, y, o = {}) {
  const s = o.size || 1;
  const sz = (n) => { const v = Math.round(n * s); return `width:${v}px;height:${v}px;margin:${-v / 2}px 0 0 ${-v / 2}px;`; };
  return `<div id="${id}" class="vb-pin${o.dim ? " dim" : ""}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;">
  <div id="${id}-halo" class="vb-pin-halo" style="${sz(150)}"></div>
  <div id="${id}-ring" class="vb-pin-ring" style="${sz(70)}"></div>
  <div id="${id}-core" class="vb-pin-core" style="${sz(22)}"></div>
</div>`;
}

export function pinCss(cid, kit, style) {
  const a = style.palette.accent, ink = style.palette.ink;
  return `
#${cid}-w .vb-pin{position:absolute;width:0;height:0;}
#${cid}-w .vb-pin > div{position:absolute;left:0;top:0;border-radius:50%;}
#${cid}-w .vb-pin-halo{background:radial-gradient(circle, ${kit.rgba(a, 0.55)} 0%, ${kit.rgba(a, 0.16)} 35%, transparent 68%);}
#${cid}-w .vb-pin-ring{border:3px solid ${kit.rgba(a, 0.9)};box-shadow:0 0 24px ${kit.rgba(a, 0.6)}, inset 0 0 14px ${kit.rgba(a, 0.4)};}
#${cid}-w .vb-pin-core{background:${ink};border:5px solid ${a};box-shadow:0 0 18px ${a}, 0 0 46px ${kit.rgba(a, 0.8)};}
#${cid}-w .vb-pin.dim .vb-pin-halo{display:none;}
#${cid}-w .vb-pin.dim .vb-pin-ring{border-color:${kit.rgba(ink, 0.35)};box-shadow:none;}
#${cid}-w .vb-pin.dim .vb-pin-core{background:${kit.rgba(ink, 0.75)};border-color:${kit.rgba(ink, 0.2)};box-shadow:0 0 10px ${kit.rgba(ink, 0.35)};}
`;
}

// Keep a label box (w x h, anchored around x,y) inside the safe zone; returns adjusted left/top.
export function clampBox(left, top, w, h, SAFE, margin = 8) {
  let L = Math.min(Math.max(left, SAFE.left + margin), SAFE.right - margin - w);
  let T = Math.min(Math.max(top, SAFE.top + margin), SAFE.bottom - margin - h);
  if (L + w > SAFE.railX - margin && T + h > SAFE.railY) L = Math.max(SAFE.left + margin, SAFE.railX - margin - w);
  return [L, T];
}

// Rough text width estimate (px) for layout decisions at build time.
export function textW(s, px, k = 0.56) {
  return String(s).length * px * k;
}

// Stable string hash -> uint32 (for seeding per-label variation).
export function hash(s) {
  let h = 2166136261 >>> 0;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

// Pick a label box position next to point p (w x h) that avoids other points and already-placed boxes.
// avoid: [[x,y],...] points to keep clear; taken: [[L,T,w,h],...]. Returns [L,T].
export function placeChip(p, w, h, SAFE, { avoid = [], taken = [], minTop = 470, gap = 36 } = {}) {
  const ov = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  const cands = [
    [p[0] + gap, p[1] - h / 2], [p[0] - gap - w, p[1] - h / 2], [p[0] - w / 2, p[1] - gap - 10 - h], [p[0] - w / 2, p[1] + gap + 10],
    [p[0] + gap - 10, p[1] - h - gap + 10], [p[0] - w - gap + 10, p[1] + gap - 10], [p[0] + gap - 10, p[1] + gap - 10], [p[0] - w - gap + 10, p[1] - h - gap + 10],
  ];
  let best = null;
  cands.forEach(([l0, t0], i) => {
    const [L, T] = clampBox(l0, t0, w, h, SAFE, 10);
    const r = [L, T, w, h];
    let sc = i * 20 + Math.hypot(L - l0, T - t0) * 1.5;
    sc += ov(r, [p[0] - 30, p[1] - 30, 60, 60]) * 4;
    for (const q of avoid) sc += ov(r, [q[0] - 16, q[1] - 16, 32, 32]) * 1.5;
    for (const q of taken) sc += ov(r, q) * 0.5;
    if (T < minTop) sc += 3000;
    if (!best || sc < best[2]) best = [L, T, sc];
  });
  return [best[0], best[1]];
}
