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

// Headroom for the bigger drawn characters (CHAR_SCALE): anything a player walks under with less than CLEAR of
// space gets its underside raised. A thick piece (door header, wall over an arch) keeps its top and just gets
// thinner from below; a thin piece (a plank bridge, a mushroom cap, a shed roof) moves up a little, never more
// than a normal step, so whatever joins it can still be walked onto. The drawn map changes to match.
const CLEAR = 2.62, STEP = 0.45;
export function raiseHeadroom(built, world) {
  let total = 0;
  for (let pass = 0; pass < 4; pass++) { const n = headroomPass(built, world); total += n; if (!n) break; }   // stacked slices (a dome cap) clear one layer per pass
  built.headroom = total;
  return built;
}
function headroomPass(built, world) {
  const jobs = [];
  for (const B of world.boxes) {
    if (B.tag === 'invisible' || B.min[1] < 1.4 || B.min[1] > CLEAR) continue;
    const cx = (B.min[0] + B.max[0]) / 2, cz = (B.min[2] + B.max[2]) / 2;
    const h = world.raycast(cx, B.min[1] - 0.02, cz, 0, -1, 0, 4); if (!h) continue;
    const gap = h.t + 0.02; if (gap < 1.75 || gap >= CLEAR) continue;    // crawl spaces and tables stay as they are
    const d = CLEAR - gap;
    if (B.max[1] - (B.min[1] + d) >= 0.12) jobs.push({ B, y0: B.min[1], y1: B.min[1], d, lift: false });
    else if (d <= STEP || (B.max[0] - B.min[0]) * (B.max[2] - B.min[2]) < 1.2) jobs.push({ B, y0: B.min[1], y1: B.max[1], d, lift: true });   // small trim pieces nobody stands on may move further
  }
  if (!jobs.length) return 0;
  for (const j of jobs) { if (j.lift) { j.B.min[1] += j.d; j.B.max[1] += j.d; } else j.B.min[1] += j.d; }
  // bot path points and spawns standing on a lifted piece go up with it
  const onTop = (q) => { for (const j of jobs) if (j.lift && q[0] >= j.B.min[0] - 0.05 && q[0] <= j.B.max[0] + 0.05 && q[2] >= j.B.min[2] - 0.05 && q[2] <= j.B.max[2] + 0.05 && q[1] >= j.y0 - 0.05 && q[1] <= j.y1 + 0.3) { q[1] += j.d; return; } };
  if (built.nav) for (const n of built.nav.nodes) onTop(n.p);
  for (const k of ['spawns', 'afkSpawns']) for (const q of built[k] || []) if (Array.isArray(q) && q.length === 3) onTop(q);
  if (world.build) world.build();
  // move the matching vertices of the drawn map (world space, so any merged or placed mesh works)
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), e = 0.02;
  built.group.updateMatrixWorld(true);
  built.group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position, M = o.matrixWorld; inv.copy(M).invert(); let hit = false;
    const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
    const wb = bb.clone().applyMatrix4(M);
    const near = jobs.filter(j => j.B.max[0] + e >= wb.min.x && j.B.min[0] - e <= wb.max.x && j.B.max[2] + e >= wb.min.z && j.B.min[2] - e <= wb.max.z && j.y1 + e >= wb.min.y && j.y0 - e <= wb.max.y);
    if (!near.length) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      for (const j of near) {
        const B = j.B;
        if (v.x < B.min[0] - e || v.x > B.max[0] + e || v.z < B.min[2] - e || v.z > B.max[2] + e) continue;
        if (v.y < j.y0 - e || v.y > j.y1 + e) continue;
        v.y += j.d; v.applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); hit = true; break;
      }
    }
    if (hit) { pos.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); }
  });
  return jobs.length;
}
