// VBase QR encoder (build time, no dependencies).
// Byte mode (UTF-8), error correction level M, versions 1-6 picked automatically (up to 106 bytes),
// 7 of the 8 masks scored with the standard penalty rules and the lowest one kept.
// Written from the ISO/IEC 18004 tables; structure follows the well-known public-domain/MIT approach
// (Nayuki's "QR Code generator" algorithm description).
//
// Exports:
//   qrMatrix(text)                      -> {size, modules: boolean[][] (row-major, true = dark), version, mask}
//   qrSvg(text, sizePx, fg, bg, opts)   -> "<svg ...>" string (square, 4-module quiet zone by default)
//
// Scannability: keep fg dark and bg light (most scanners, incl. OpenCV, do not read inverted codes).

// ECC level M, versions 1..6: [ecCodewordsPerBlock, numBlocks, totalCodewords]
const TABLE_M = {
  1: [10, 1, 26],
  2: [16, 1, 44],
  3: [26, 1, 70],
  4: [18, 2, 100],
  5: [24, 2, 134],
  6: [16, 4, 172],
};
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };
const FORMAT_BITS_M = 0; // L=1, M=0, Q=3, H=2

function utf8Bytes(s) {
  return Array.from(new TextEncoder().encode(String(s)));
}

function dataCodewords(v) {
  const [ec, blocks, total] = TABLE_M[v];
  return total - ec * blocks;
}

// --- Reed-Solomon over GF(256), primitive polynomial 0x11D ---
function rsMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
function rsDivisor(degree) {
  const r = new Array(degree).fill(0);
  r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = rsMul(r[j], root);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    root = rsMul(root, 0x02);
  }
  return r;
}
function rsRemainder(data, divisor) {
  const r = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ r.shift();
    r.push(0);
    for (let i = 0; i < divisor.length; i++) r[i] ^= rsMul(divisor[i], factor);
  }
  return r;
}

// --- Bit stream -> codewords (with padding) ---
function encodeData(bytes, v) {
  const cap = dataCodewords(v);
  const bits = [];
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, 8); // char count (8 bits for versions 1-9)
  for (const b of bytes) push(b, 8);
  const capBits = cap * 8;
  push(0, Math.min(4, capBits - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    out.push(b);
  }
  for (let pad = 0xec; out.length < cap; pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
}

function addEccAndInterleave(data, v) {
  const [ec, numBlocks] = TABLE_M[v];
  const blockLen = data.length / numBlocks; // all blocks are equal for M, v1-6
  const div = rsDivisor(ec);
  const blocks = [];
  const eccs = [];
  for (let b = 0; b < numBlocks; b++) {
    const d = data.slice(b * blockLen, (b + 1) * blockLen);
    blocks.push(d);
    eccs.push(rsRemainder(d, div));
  }
  const out = [];
  for (let i = 0; i < blockLen; i++) for (const d of blocks) out.push(d[i]);
  for (let i = 0; i < ec; i++) for (const e of eccs) out.push(e[i]);
  return out;
}

// --- Matrix construction ---
function makeGrid(size, fill) {
  return Array.from({ length: size }, () => new Array(size).fill(fill));
}

function buildBase(v) {
  const size = v * 4 + 17;
  const mod = makeGrid(size, false);
  const fn = makeGrid(size, false);
  const set = (x, y, dark) => {
    mod[y][x] = dark;
    fn[y][x] = true;
  };
  // timing
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  // finders (+ separators)
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, dist !== 2 && dist !== 4);
      }
  }
  // alignment
  const al = ALIGN[v];
  for (let i = 0; i < al.length; i++)
    for (let j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  // reserve format areas (real bits drawn per mask)
  drawFormat(mod, fn, size, 0);
  return { size, mod, fn };
}

function drawFormat(mod, fn, size, mask) {
  const data = (FORMAT_BITS_M << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i) => ((bits >>> i) & 1) !== 0;
  const set = (x, y, d) => {
    mod[y][x] = d;
    fn[y][x] = true;
  };
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true); // dark module
}

function placeData(mod, fn, size, cw) {
  let i = 0;
  const total = cw.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fn[y][x] && i < total) {
          mod[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
    }
  }
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(mod, fn, size, m) {
  const f = MASKS[m];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && f(x, y)) mod[y][x] = !mod[y][x];
}

function penalty(mod, size) {
  let score = 0;
  const lines = [];
  for (let y = 0; y < size; y++) lines.push(mod[y]);
  for (let x = 0; x < size; x++) lines.push(mod.map((r) => r[x]));
  for (const line of lines) {
    // N1: runs of 5+
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    // N3: finder-like 1:1:3:1:1 with 4 light modules on one side
    const s = line.map((d) => (d ? "1" : "0")).join("");
    const padded = "0000" + s + "0000";
    for (const pat of ["10111010000", "00001011101"]) {
      let k = padded.indexOf(pat);
      while (k !== -1) {
        score += 40;
        k = padded.indexOf(pat, k + 1);
      }
    }
  }
  // N2: 2x2 blocks
  for (let y = 0; y < size - 1; y++)
    for (let x = 0; x < size - 1; x++) {
      const c = mod[y][x];
      if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) score += 3;
    }
  // N4: dark balance
  let dark = 0;
  for (const r of mod) for (const d of r) if (d) dark++;
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  score += Math.max(0, k) * 10;
  return score;
}

export function qrMatrix(text) {
  const bytes = utf8Bytes(text);
  let v = 1;
  while (v <= 6 && bytes.length > dataCodewords(v) - 2) v++;
  if (v > 6) throw new Error(`QR text too long (${bytes.length} bytes; max 106 for version 6-M)`);
  const cw = addEccAndInterleave(encodeData(bytes, v), v);
  let best = null;
  // Mask 2 (column stripes) is spec-legal but trips some weaker detectors (e.g. OpenCV's classic one), so skip it.
  for (const m of [0, 1, 3, 4, 5, 6, 7]) {
    const { size, mod, fn } = buildBase(v);
    placeData(mod, fn, size, cw);
    applyMask(mod, fn, size, m);
    drawFormat(mod, fn, size, m);
    const p = penalty(mod, size);
    if (!best || p < best.p) best = { p, size, modules: mod, mask: m };
  }
  return { size: best.size, modules: best.modules, version: v, mask: best.mask };
}

// SVG string. One <path> of merged horizontal runs (crisp, small). opts.quiet = quiet-zone modules (default 4),
// opts.radius = corner radius of the background plate in px, opts.attrs = extra attributes on <svg>.
export function qrSvg(text, sizePx = 400, fg = "#000000", bg = "#FFFFFF", opts = {}) {
  const { size, modules } = qrMatrix(text);
  const q = opts.quiet ?? 4;
  const n = size + q * 2;
  let d = "";
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!modules[y][x]) {
        x++;
        continue;
      }
      let x2 = x;
      while (x2 < size && modules[y][x2]) x2++;
      d += `M${x + q} ${y + q}h${x2 - x}v1h${-(x2 - x)}z`;
      x = x2;
    }
  }
  const r = opts.radius ? ` rx="${(opts.radius * n) / sizePx}"` : "";
  const bgRect = bg && bg !== "none" ? `<rect width="${n}" height="${n}" fill="${bg}"${r}/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"${opts.attrs ? " " + opts.attrs : ""}>${bgRect}<path d="${d}" fill="${fg}"/></svg>`;
}
