// 3d.extruded_word (live, WebGL): real extruded + bevelled glyphs in three.js. Outlines are read from the look's
// emphasis font with fontkit at build time and baked into the scene as path commands (no font loader at runtime).
// Seek-safe: one linear GSAP clock calls render(t); every frame is a pure function of t.
import { fit, glyphPaths } from "../../ovl/_shared.mjs";
import { stage, threeHost } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const D = ctx.duration;
  const word = String(P.word).trim().toUpperCase().slice(0, 12);
  const gp = glyphPaths(S, "emphasis", word, { ls: 0.04 });
  const WY = 860;
  // Pixels per world unit (1 unit = cap height): fit 880 px wide, cap height <= 290 px.
  const ppu = Math.min(880 / Math.max(0.5, gp.width), 290);
  const capPx = ppu;
  const st = stage(ctx, kit, { horizon: Math.round(WY + capPx * 0.5) });
  const land = Math.max(0.7, Math.min(kit.keyTime(ctx, "land_at", 0.35), D - 0.8));
  const n = gp.glyphs.length;
  const stag = Math.min(0.08, Math.max(0.035, (land - 0.55) / Math.max(1, n - 1)));
  const t0 = Math.max(0.05, land - 0.5 - stag * (n - 1));
  const subPx = P.sub ? fit(S, "caption", P.sub, 900, 52, 40) : 0;
  const host = threeHost(ctx);

  const css = `
${st.css}
#${c}-gl{position:absolute;left:0;top:0;width:1080px;height:1920px;display:block;}
#${c}-shadow{position:absolute;left:140px;width:800px;top:${Math.round(WY + capPx * 0.5 - 30)}px;height:90px;border-radius:50%;
  background:radial-gradient(closest-side, rgba(0,0,0,.75), transparent);}
#${c}-sub{position:absolute;left:60px;right:60px;top:${Math.round(WY + capPx * 0.5 + 70)}px;text-align:center;font-family:var(--font-caption);font-weight:var(--w-caption);
  font-size:${subPx}px;line-height:1.2;color:${kit.rgba(pal.ink, 0.82)};white-space:nowrap;}
`;
  const cfg = { glyphs: gp.glyphs, width: gp.width, ppu, WY, t0, stag, land, D, ink: pal.ink, accent: pal.accent, bg: pal.bg };
  const module = `${host.moduleOpen}
const CFG = ${JSON.stringify(cfg)};
const canvas = document.getElementById("${c}-gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
// Softbox studio for reflections (core three only).
const studio = new THREE.Scene();
studio.background = new THREE.Color(0x050506);
const box = (w, h, x, y, z, col, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(p), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
box(10, 2.2, 0, 7, 2, 0xffffff, 2.6);
box(1.4, 7, -7, 1, 3, 0xffffff, 1.8);
box(1.4, 7, 7, 1, -2, CFG.accent, 2.2);
box(12, 1.6, 0, -1, -8, CFG.accent, 1.6);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studio, 0.02).texture;

const FOV = 30;
const dist = 1920 / (2 * Math.tan((FOV / 2) * Math.PI / 180) * CFG.ppu);
const camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 0.1, 200);
camera.position.set(0, 0.9, dist);
camera.lookAt(0, 0.9 * 0.6, 0);

const key = new THREE.DirectionalLight(0xffffff, 2.8); key.position.set(-4, 5, 7); scene.add(key);
const rim = new THREE.DirectionalLight(new THREE.Color(CFG.accent), 6); rim.position.set(3, 2, -6); scene.add(rim);
scene.add(new THREE.AmbientLight(0xffffff, 0.15));

const faceMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(CFG.ink), roughness: 0.3, metalness: 0.1, envMapIntensity: 0.9, emissive: new THREE.Color(CFG.ink), emissiveIntensity: 0.16 });
const sideMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(CFG.accent).multiplyScalar(0.45), roughness: 0.42, metalness: 0.55, envMapIntensity: 0.9 });

// World layout: word centred on x; screen y of its centre = CFG.WY.
const word = new THREE.Group();
scene.add(word);
const yOff = (960 - CFG.WY) / CFG.ppu; // frame centre is y 960
word.position.set(0, yOff + 0.9 * 0.6 - 0.5, 0);
const letters = [];
for (const g of CFG.glyphs) {
  if (!g.cmds.length) continue;
  const sp = new THREE.ShapePath();
  for (const cm of g.cmds) {
    const [op, ...a] = cm;
    if (op === "M") sp.moveTo(a[0], a[1]);
    else if (op === "L") sp.lineTo(a[0], a[1]);
    else if (op === "Q") sp.quadraticCurveTo(a[0], a[1], a[2], a[3]);
    else if (op === "C") sp.bezierCurveTo(a[0], a[1], a[2], a[3], a[4], a[5]);
  }
  const shapes = sp.toShapes(false);
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.26, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.022, bevelSegments: 4 });
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const cx = (b.min.x + b.max.x) / 2;
  geo.translate(-cx, 0, -0.13);
  const pivot = new THREE.Group();
  pivot.position.x = g.x + cx - CFG.width / 2;
  pivot.add(new THREE.Mesh(geo, [faceMat, sideMat]));
  word.add(pivot);
  letters.push(pivot);
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const backOut = (x) => { const u = clamp01(x) - 1; return 1 + 2.6 * u * u * u + 1.6 * u * u; };
const p3out = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const sineIO = (x) => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2;
const R = Math.PI / 180;

host.render = (t) => {
  letters.forEach((p, i) => {
    const u = (t - CFG.t0 - i * CFG.stag) / 0.5;
    const e = backOut(u);
    p.rotation.x = (1 - e) * (-96 * R);
    p.position.y = (1 - clamp01(u)) * -0.1;
    p.visible = u > 0;
  });
  const a = p3out((t - CFG.t0) / (CFG.land - CFG.t0 + 0.4));
  let ry = -40 + 24 * a, rx = 18 - 7 * a, z = -2.2 * (1 - a);
  if (t > CFG.land + 0.4) ry = -16 + 30 * sineIO((t - CFG.land - 0.4) / Math.max(0.3, CFG.D - CFG.land - 0.6));
  word.rotation.set(rx * R * 0.6, ry * R, 0);
  word.position.z = z;
  const push = 1 + 0.05 * clamp01((t - CFG.t0) / Math.max(0.4, CFG.D - CFG.t0 - 0.25));
  word.scale.setScalar(push);
  renderer.render(scene, camera);
};
host.render(host.t || 0);
${host.moduleClose}`;
  const html = `
${st.html}
<div id="${c}-shadow"></div>
<canvas id="${c}-gl" width="1080" height="1920"></canvas>
${P.sub ? `<div id="${c}-sub">${kit.esc(P.sub)}</div>` : ""}
${module}`;
  const s = `#${c}`;
  const script = `
${host.pre}
${st.script}
tl.fromTo("${s}-shadow", {opacity:0, scaleX:0.5}, {opacity:1, scaleX:1, duration:0.6, ease:"power2.out"}, ${t0.toFixed(3)});
${P.sub ? `VB.riseIn(tl, "${s}-sub", ${(land + 0.15).toFixed(3)}, {y:30, d:0.4});` : ""}
${kit.exitAll(`${s}-gl, ${s}-shadow${P.sub ? `, ${s}-sub` : ""}`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
