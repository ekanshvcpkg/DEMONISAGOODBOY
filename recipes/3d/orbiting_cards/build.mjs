// 3d.orbiting_cards (live, WebGL): glossy orb hub + accent orbit tube + glass slab cards orbiting in real 3D.
// Shares layout/timing with 3d.orbiting_cards_css (orbitLayout); the camera reproduces the CSS perspective
// (distance PERSP, vanishing point at the hub) via setViewOffset, so both versions frame identically.
import { icon, roleFont } from "../../ovl/_shared.mjs";
import { stage, threeHost } from "../_shared.mjs";
import { orbitLayout } from "../orbiting_cards_css/build.mjs";

export default function build(ctx, kit) {
  const P = ctx.props;
  const c = ctx.cid;
  const S = ctx.style;
  const pal = S.palette;
  const L = orbitLayout(ctx, kit);
  const st = stage(ctx, kit, { horizon: L.CY + 330 });
  const host = threeHost(ctx);
  const fonts = { emph: roleFont(S, "emphasis"), cap: roleFont(S, "caption") };
  const icons = {};
  for (const it of L.items) if (it.icon) icons[it.icon] = icon(it.icon, { size: 100, stroke: 2 }).replace(/currentColor/g, pal.ink);
  const hubIcon = L.hasHubIcon ? icon(P.center_icon, { size: 100, stroke: 1.8 }).replace(/currentColor/g, pal.accent) : "";

  const css = `
${st.css}
#${c}-gl{position:absolute;left:0;top:0;width:1080px;height:1920px;display:block;}
#${c}-halo{position:absolute;left:${L.CX - 330}px;top:${L.CY - 330}px;width:660px;height:660px;border-radius:50%;background:radial-gradient(closest-side, ${kit.rgba(pal.accent, 0.22)}, transparent);}
`;
  const cfg = { ...L, fonts, icons, hubIcon, accent: pal.accent, ink: pal.ink, bg: pal.bg.slice(0, 7) };
  const module = `${host.moduleOpen}
const C = ${JSON.stringify(cfg)};
await Promise.all([document.fonts.load(C.fonts.emph.weight + ' 100px "' + C.fonts.emph.family + '"'), document.fonts.load('800 40px "' + C.fonts.cap.family + '"')]).catch(() => {});
const hexA = (h, a) => { const n = parseInt(h.slice(1, 7), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
async function svgImg(svg) { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); try { await im.decode(); } catch (e) {} return im; }
const K = 2;
async function cardCanvas(it) {
  const W = C.CW, H = C.CH, cv = document.createElement('canvas'); cv.width = W * K; cv.height = H * K;
  const g = cv.getContext('2d'); g.scale(K, K);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const gr = g.createLinearGradient(0, 0, W * 0.5, H); gr.addColorStop(0, hexA(C.ink, 0.16)); gr.addColorStop(0.6, hexA(C.ink, 0.04)); gr.addColorStop(1, hexA(C.ink, 0.02));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = hexA(C.ink, 0.2); g.lineWidth = 2; rr(g, 1, 1, W - 2, H - 2, 26); g.stroke();
  let x = C.CP;
  if (it.icon) {
    const ty = (H - C.TILE) / 2; rr(g, x, ty, C.TILE, C.TILE, 18); g.fillStyle = hexA(C.ink, 0.1); g.fill(); g.strokeStyle = hexA(C.ink, 0.14); g.lineWidth = 1.5; g.stroke();
    const im = await svgImg(C.icons[it.icon] || ''); if (im.naturalWidth) g.drawImage(im, x + (C.TILE - 34) / 2, ty + (C.TILE - 34) / 2, 34, 34);
    x += C.TILE + 14;
  }
  g.fillStyle = C.ink; g.textBaseline = 'middle'; g.font = '800 ' + it.px + 'px "' + C.fonts.cap.family + '"';
  const lh = it.px * 1.08, y0 = H / 2 - (lh * (it.lines.length - 1)) / 2;
  it.lines.forEach((l, i) => g.fillText(l, x, y0 + i * lh));
  return cv;
}
async function hubCanvas() {
  const S = 512, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d'); const sc = S / C.HUB; g.scale(sc, sc);
  const iconH = C.hasHubIcon ? 64 + 6 : 0, total = iconH + C.hubPx * 0.86, y0 = (C.HUB - total) / 2;
  if (C.hasHubIcon) { const im = await svgImg(C.hubIcon); g.shadowColor = C.accent; g.shadowBlur = 14; if (im.naturalWidth) g.drawImage(im, C.HUB / 2 - 32, y0, 64, 64); g.shadowBlur = 0; }
  g.fillStyle = C.ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = C.fonts.emph.weight + ' ' + C.hubPx + 'px "' + C.fonts.emph.family + '"';
  g.fillText(C.word, C.HUB / 2, y0 + iconH + C.hubPx * 0.86);
  return cv;
}
const canvas = document.getElementById("${c}-gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(1080, 1920, false); renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const studio = new THREE.Scene(); studio.background = new THREE.Color(0x040405);
const box = (w, h, x, y, z, col, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(p), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
box(3, 0.8, 4, 6, 3, 0xffffff, 1.6); box(1.2, 7, 7, 0, 1, C.accent, 1.4); box(10, 1.2, 0, -5, -6, C.accent, 1.0);
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(studio, 0.02).texture;
// Camera = CSS perspective: eye PERSP px in front of the hub, vanishing point at (CX, CY).
const fullH = 2 * Math.max(C.CY, 1920 - C.CY);
const camera = new THREE.PerspectiveCamera(2 * Math.atan((fullH / 2) / C.PERSP) * 180 / Math.PI, 1080 / fullH, 10, 6000);
camera.setViewOffset(1080, fullH, 0, fullH / 2 - C.CY, 1080, 1920);
camera.position.set(0, 0, C.PERSP);
scene.add(new THREE.AmbientLight(0xffffff, 0.5));
const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-500, 700, 1200); scene.add(key);
const rim = new THREE.DirectionalLight(new THREE.Color(C.accent), 2.2); rim.position.set(300, 400, -900); scene.add(rim);
// Hub orb + label + glow shell
const R0 = C.HUB / 2;
const orb = new THREE.Mesh(new THREE.SphereGeometry(R0, 64, 48), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(C.bg).lerp(new THREE.Color(C.accent), 0.12), roughness: 0.22, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.25, envMapIntensity: 0.8 }));
scene.add(orb);
const shell = new THREE.Mesh(new THREE.SphereGeometry(R0 * 1.06, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.accent), transparent: true, opacity: 0.18, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(shell);
const hubTex = new THREE.CanvasTexture(await hubCanvas()); hubTex.colorSpace = THREE.SRGBColorSpace;
const label = new THREE.Mesh(new THREE.PlaneGeometry(C.HUB, C.HUB), new THREE.MeshBasicMaterial({ map: hubTex, transparent: true, depthWrite: false }));
label.position.z = R0 + 2; label.renderOrder = 2; scene.add(label);
const LBL = (C.PERSP - R0 - 2) / C.PERSP;
// Orbit tube (planar tilted ellipse)
const pts = []; for (let i = 0; i <= 128; i++) { const a = i / 128 * Math.PI * 2; pts.push(new THREE.Vector3(C.RX * Math.cos(a), -C.TY * Math.sin(a), C.RZ * Math.sin(a))); }
const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, 1.6, 8, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.accent), transparent: true, opacity: 0, depthWrite: false }));
tube.renderOrder = -1;
scene.add(tube);
// Cards
function roundRect(w, h, r) { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
const slab = new THREE.ExtrudeGeometry(roundRect(C.CW, C.CH, 26), { depth: 10, curveSegments: 8, bevelEnabled: true, bevelThickness: 2, bevelSize: 2, bevelSegments: 2 });
slab.translate(0, 0, -5);
const cards = [];
for (const it of C.items) {
  const tex = new THREE.CanvasTexture(await cardCanvas(it)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.repeat.set(1 / C.CW, 1 / C.CH); tex.offset.set(0.5, 0.5);
  const face = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1, envMapIntensity: 0.5, transparent: true });
  const side = new THREE.MeshStandardMaterial({ color: 0x18181d, roughness: 0.3, metalness: 0.6, transparent: true });
  const m = new THREE.Mesh(slab, [face, side]); m.renderOrder = 1; scene.add(m); cards.push({ m, face, side });
}
const cl = (x) => Math.min(1, Math.max(0, x));
const backOut = (x) => { const u = cl(x) - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; };
const p3 = (x) => 1 - Math.pow(1 - cl(x), 3);
host.render = (t) => {
  const h = backOut((t - 0.05) / 0.45);
  orb.scale.setScalar(0.4 + 0.6 * h); shell.scale.setScalar(0.4 + 0.6 * h); label.scale.setScalar((0.4 + 0.6 * h) * LBL);
  label.material.opacity = cl((t - 0.05) / 0.3);
  const pulse = Math.sin(Math.PI * cl((t - C.land) / 0.7));
  shell.material.opacity = 0.18 + 0.25 * pulse;
  orb.rotation.y = t * 0.25;
  tube.material.opacity = 0.55 * p3((t - 0.2) / 0.6);
  cards.forEach((o, i) => {
    const u = (t - C.t0 - i * C.stag) / 0.6, k = backOut(u), a = (C.phi0[i] + C.W0 * t) * Math.PI / 180;
    o.m.position.set(C.RX * Math.cos(a) * k, -C.TY * Math.sin(a) * k, C.RZ * Math.sin(a) * k);
    o.m.scale.setScalar(0.35 + 0.65 * cl(k));
    const op = cl(u * 3) * (0.55 + 0.45 * (Math.sin(a) + 1) / 2);
    o.face.opacity = op; o.side.opacity = op; o.m.visible = op > 0.001;
  });
  renderer.render(scene, camera);
};
host.render(host.t || 0);
${host.moduleClose}`;
  const html = `
${st.html}
<div id="${c}-halo"></div>
<canvas id="${c}-gl" width="1080" height="1920"></canvas>
${module}`;
  const s = `#${c}`;
  const script = `
${host.pre}
${st.script}
tl.fromTo("${s}-halo", {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:0.7, ease:"power2.out"}, 0.1);
${kit.exitAll(`${s}-gl, ${s}-halo`, ctx)}
`;
  return kit.scene(ctx, { css, body: html, script });
}
