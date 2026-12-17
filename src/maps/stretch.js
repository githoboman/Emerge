// Every map is laid out at its original size and then stretched across the ground (x and z, never up):
// rooms, streets and the gaps between things all get wider, while stairs, ledges, jump heights and the
// way characters move stay exactly as they were. Nothing new is drawn, so it costs no performance.
// Colliders, jump pads, the bot path graph, spawns, pickups, zones, sites and the storm move with it.
import * as THREE from 'three';

export const DEFAULT_STRETCH = 1.6;

export function stretchMap(built, world, S) {
  if (!(S > 1.0001)) return built;
  const seen = new Set();
  const P = (a) => { if (!a || seen.has(a)) return; seen.add(a); a[0] *= S; a[2] *= S; };
  // collision boxes and jump pads (a pad throws you S times further, so you land where the stretched map expects)
  for (const b of world.boxes) { P(b.min); P(b.max); }
  for (const p of world.pads) { P(p.min); P(p.max); if (p.vel && !seen.has(p.vel)) { seen.add(p.vel); p.vel[0] *= S; p.vel[2] *= S; } }
  if (world.build) world.build();
  // the drawn map: merged geometry is stretched in place; separate pieces (grass, pad rings) only move, keeping their shape
  const St = new THREE.Matrix4().makeScale(S, 1, S), m = new THREE.Matrix4(), v = new THREE.Vector3();
  built.group.traverse(o => {
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m); m.setPosition(v.x * S, v.y, v.z * S); o.setMatrixAt(i, m); }
      o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); if (o.computeBoundingBox) o.computeBoundingBox();
    } else if (o.isMesh && !o.userData.keep && o.matrix.equals(m.identity())) {
      o.geometry.applyMatrix4(St); o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox();
    } else if (o !== built.group) { o.position.x *= S; o.position.z *= S; o.updateMatrix(); }
  });
  built.group.updateMatrixWorld(true);
  // positions in the map's data: any [x, y, z] list, wherever it sits
  const SKIP = new Set(['group', 'padRings', 'env', 'info', 'nav', 'tick', 'preview', 'storm', 'id', 'mmGround']);
  const walk = (x, key) => {
    if (!x || typeof x !== 'object' || SKIP.has(key) || x.isObject3D) return;
    if (Array.isArray(x)) {
      if (x.length === 3 && x.every(n => typeof n === 'number')) return P(x);
      for (const e of x) walk(e); return;
    }
    if (seen.has(x)) return; seen.add(x);
    for (const k of Object.keys(x)) walk(x[k], k);
  };
  walk(built);
  for (const z of built.zones || []) z.r *= S;
  const mb = built.mmBounds; if (mb) { mb.minX *= S; mb.maxX *= S; mb.minZ *= S; mb.maxZ *= S; }
  if (built.nav) { for (const n of built.nav.nodes) P(n.p); if (built.nav.stretch) built.nav.stretch(S); }
  if (built.storm) { const s = built.storm = { ...built.storm }; s.c = [s.c[0] * S, s.c[1] * S]; s.r *= S; s.steps = s.steps.map(t => ({ ...t, r: t.r * S })); }
  if (built.preview) built.preview = { ...built.preview, radius: (built.preview.radius || 40) * S };
  const e = built.env || {}; built.env = { ...e, fogNear: (e.fogNear || 45) * S, fogFar: (e.fogFar || 140) * S };
  built.stretch = S;
  return built;
}
