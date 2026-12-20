// 3d.card_carousel (live, WebGL): glossy rounded slabs on a hexagonal ring in three.js. Same geometry and timing
// as 3d.card_carousel_css (1 world unit = 1 px, camera at the CSS perspective distance), so both read the same.
// Card faces are painted in the browser to CanvasTexture with the look's fonts; render(t) is a pure function of t.
import { fit } from "../../ovl/_shared.mjs";
import { stage, cardContent, threeHost, cardPainterJS } from "../_shared.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const S = ctx.style;
  const c = ctx.cid;
  const pal = S.palette;
  const D = ctx.duration;
  const cards = P.cards.slice(0, 6);
  const n = cards.length;
  const act = P.active == null || P.active < 0 ? Math.floor((n - 1) / 2) : Math.min(P.active, n - 1);
  const W = 480, H = 580, PAD = 38, CY = 930, PERSP = 2200;
  const STEP = 60, R = Math.round(W / (2 * Math.tan(Math.PI / 6)) + 8);
  const items = cardContent(S, cards, W - PAD * 2);
  const headPx = P.heading ? fit(S, "emphasis", P.heading.toUpperCase(), 940, 96, 56, { ls: 0.01 }) : 0;
  const st = stage(ctx, kit, { horizon: CY + H / 2 + 40 });
  const land = Math.max(1.0, Math.min(kit.keyTime(ctx, "land_at", 0.4), D - 0.9));
  const host = threeHost(ctx);
  const painter = cardPainterJS(S, items, { iconColor: pal.ink, accent: pal.accent, ink: pal.ink, muted: pal.muted, bg: pal.bg.slice(0, 7) });

  const css = `
${st.css}
#${c}-gl{position:absolute;left:0;top:0;width:1080px;height:1920px;display:block;}
#${c}-head{position:absolute;left:60px;right:60px;top:${CY - H / 2 - 96 - headPx}px;text-align:center;font-family:var(--font-emph);font-weight:var(--w-emph);
  font-size:${headPx}px;line-height:1;letter-spacing:.01em;text-transform:uppercase;color:var(--ink);white-space:nowrap;text-shadow:0 8px 40px rgba(0,0,0,.6);}
#${c}-floorglow{position:absolute;left:190px;width:700px;top:${CY + H / 2 + 10}px;height:120px;border-radius:50%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.3)}, transparent);}
`;
  const cfg = { items, n, act, W, H, PAD, CY, PERSP, STEP, R, land, D, spin: STEP * 2, accent: pal.accent };
  const module = `${host.moduleOpen}
${painter}
const CFG = ${JSON.stringify(cfg)};
await loadFonts();
const canvas = document.getElementById("${c}-gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const studio = new THREE.Scene();
studio.background = new THREE.Color(0x040405);
const box = (w, h, x, y, z, col, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(p), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
box(10, 1.6, 0, 6, 3, 0xffffff, 1.8);
box(1.2, 8, -7, 0, 2, 0xffffff, 1.4);
box(1.2, 8, 7, 0, -1, CFG.accent, 0.7);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studio, 0.02).texture;
const camera = new THREE.PerspectiveCamera(2 * Math.atan(960 / CFG.PERSP) * 180 / Math.PI, 1080 / 1920, 10, 8000);
camera.position.set(0, 0, CFG.PERSP);
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-600, 900, 1400); scene.add(key);
const rim = new THREE.DirectionalLight(new THREE.Color(CFG.accent), 0.9); rim.position.set(200, 600, -1600); scene.add(rim);
const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(1200, 200, 900); scene.add(fill);
scene.add(new THREE.AmbientLight(0xffffff, 0.55));

function roundRect(w, h, r) { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
const slab = new THREE.ExtrudeGeometry(roundRect(CFG.W, CFG.H, 34), { depth: 14, curveSegments: 10, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 3 });
slab.translate(0, 0, -7);
const ring = new THREE.Group();
ring.position.y = 960 - CFG.CY;
scene.add(ring);
const cardsM = [];
let edge = null;
for (let i = 0; i < CFG.n; i++) {
  const cv = await paintCard(CFG.items[i], { W: CFG.W, H: CFG.H, PAD: CFG.PAD, active: i === CFG.act, scale: 2 });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.repeat.set(1 / CFG.W, 1 / CFG.H); tex.offset.set(0.5, 0.5);
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.15, envMapIntensity: 0.7, transparent: true });
  const side = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.3, metalness: 0.6, envMapIntensity: 1.0, transparent: true });
  const m = new THREE.Mesh(slab, [face, side]);
  const pivot = new THREE.Group();
  pivot.rotation.y = i * CFG.STEP * Math.PI / 180;
  m.position.z = CFG.R;
  pivot.add(m);
  ring.add(pivot);
  cardsM.push({ m, face, side });
  if (i === CFG.act) {
    const et = new THREE.CanvasTexture(edgeCanvas(CFG.W, CFG.H, 1)); et.colorSpace = THREE.SRGBColorSpace;
    edge = new THREE.Mesh(new THREE.PlaneGeometry(CFG.W + 80, CFG.H + 80), new THREE.MeshBasicMaterial({ map: et, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    edge.position.z = 12;
    m.add(edge);
  }
}
const cl = (x) => Math.min(1, Math.max(0, x));
const p3 = (u) => 1 - Math.pow(1 - cl(u), 3);
const sio = (u) => -(Math.cos(Math.PI * cl(u)) - 1) / 2;
const R2D = Math.PI / 180;
host.render = (t) => {
  const e = p3((t - 0.1) / (CFG.land - 0.1));
  const rot = -CFG.act * CFG.STEP + CFG.spin * (1 - e);
  ring.rotation.set(-4 * R2D, rot * R2D, 0);
  ring.position.z = -CFG.R - 500 * (1 - e);
  const dimP = cl((t - CFG.land + 0.2) / 0.4);
  const hold = Math.max(0.6, CFG.D - CFG.land - 0.4);
  cardsM.forEach((o, i) => {
    const th = (rot + i * CFG.STEP) * R2D;
    const vis = cl((Math.cos(th) - 0.2) / 0.15) * cl(t / 0.3);
    o.face.opacity = vis; o.side.opacity = vis; o.m.visible = vis > 0.001;
    const near = Math.abs(i - CFG.act) === 1;
    o.face.color.setScalar(near ? 1 - 0.5 * dimP : 1);
    if (i === CFG.act) {
      const pop = cl((t - CFG.land + 0.1) / 0.35);
      o.m.scale.setScalar(1 + 0.04 * (pop < 1 ? (1 - Math.pow(1 - pop, 3)) : 1));
      o.m.position.y = 10 * Math.sin(Math.PI * cl((t - CFG.land - 0.25) / hold));
    }
  });
  if (edge) edge.material.opacity = cl((t - CFG.land + 0.15) / 0.3);
  renderer.render(scene, camera);
};
host.render(host.t || 0);
${host.moduleClose}`;
  const html = `
${st.html}
<div id="${c}-floorglow"></div>
${P.heading ? `<div id="${c}-head">${kit.esc(P.heading)}</div>` : ""}
<canvas id="${c}-gl" width="1080" height="1920"></canvas>
${module}`;
  const s = `#${c}`;
  const script = `
${host.pre}
${st.script}
${P.heading ? `VB.riseIn(tl, "${s}-head", 0.05, {y:40, d:0.4});` : ""}
tl.fromTo("${s}-floorglow", {opacity:0}, {opacity:1, duration:0.6}, ${(land - 0.3).toFixed(3)});
${kit.exitAll(`${s}-gl${P.heading ? `, ${s}-head` : ""}, ${s}-floorglow`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
