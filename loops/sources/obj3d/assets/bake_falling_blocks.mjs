// Bakes the rigid-body simulation for loops/sources/obj3d/falling_blocks.html (VBase, build-time only).
// Rapier (@dimforge/rapier3d-compat, Apache-2.0), seeded spawns, fixed 60 Hz step: deterministic.
// Blocks drop onto a tilted ramp, tumble down and fall off-frame, so the scene reaches a steady state;
// we record a 9 s window (t = 20..29 s) at 30 fps. Run from the repo root:
//   node loops/sources/obj3d/assets/bake_falling_blocks.mjs
import RAPIER from "../../../../node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
await RAPIER.init();
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const rnd = mulberry32(2024);
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 60;
const tilt = -0.30;
const ramp = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setRotation({ x: 0, y: 0, z: Math.sin(tilt / 2), w: Math.cos(tilt / 2) }));
world.createCollider(RAPIER.ColliderDesc.cuboid(3.4, 0.15, 1.6).setFriction(0.55), ramp);
const blocks = []; // {body, size}
const T0 = 20, T1 = 29, FPS = 30, SPAWN = 0.32;
let nextSpawn = 0, frames = [];
for (let step = 0; step <= T1 * 60; step++) {
  const t = step / 60;
  if (t >= nextSpawn) {
    nextSpawn += SPAWN;
    const s = [0.22 + rnd() * 0.3, 0.22 + rnd() * 0.3, 0.22 + rnd() * 0.3];
    const q = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]; const n = Math.hypot(...q);
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(-1.9 + rnd() * 1.4, 6.2 + rnd() * 0.8, (rnd() - 0.5) * 1.6)
      .setRotation({ x: q[0] / n, y: q[1] / n, z: q[2] / n, w: q[3] / n })
      .setAngvel({ x: (rnd() - 0.5) * 4, y: (rnd() - 0.5) * 4, z: (rnd() - 0.5) * 4 }));
    world.createCollider(RAPIER.ColliderDesc.cuboid(...s).setFriction(0.5).setRestitution(0.12).setDensity(1), b);
    blocks.push({ b, s, id: blocks.length, shade: rnd() });
  }
  world.step();
  for (const k of blocks) if (k.b && k.b.translation().y < -9) { world.removeRigidBody(k.b); k.b = null; }
  if (t >= T0 - 1e-9 && step % 2 === 0) {
    const f = [];
    for (const k of blocks) { if (!k.b) continue; const p = k.b.translation(), r = k.b.rotation();
      if (p.y > 7.5 || p.y < -8) continue;
      f.push([k.id, +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3), +r.x.toFixed(4), +r.y.toFixed(4), +r.z.toFixed(4), +r.w.toFixed(4)]); }
    frames.push(f);
  }
}
const sizes = {}; for (const k of blocks) sizes[k.id] = [...k.s.map(v => +v.toFixed(3)), +k.shade.toFixed(3)];
const out = fileURLToPath(new URL("./falling_blocks.json", import.meta.url));
writeFileSync(out, JSON.stringify({ note: "baked by bake_falling_blocks.mjs (Rapier 3D compat, seeded); frames at 30 fps from t=20 s; each entry [id,x,y,z,qx,qy,qz,qw]", fps: FPS, tilt, sizes, frames }));
console.log("frames", frames.length, "max active", Math.max(...frames.map(f => f.length)), "bytes", JSON.stringify(frames).length);
