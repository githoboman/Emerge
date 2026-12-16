// Turns a pile of primitive shapes into one continuous sculpted surface: every ball, capsule, cone and box
// becomes a signed distance field, neighbours are blended with a smooth minimum, and the result is meshed
// with surface nets. Colour, surface type and fur length blend along with the shape.
import * as THREE from 'three';
import { FAR_GEO } from './characters.js';

const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);   // much faster than Math.hypot
// distance-like function of each unit shape (same sizes as the geometries in characters.js)
const UNIT = {
  ball: (x, y, z) => hyp(x, y, z) - 1,
  cap: (x, y, z) => hyp(x, y - Math.max(-0.5, Math.min(0.5, y)), z) - 1,
  cyl: (x, y, z) => { const r = hyp(x, z) - 1, h = Math.abs(y) - 0.5; return Math.min(Math.max(r, h * 2), 0) + hyp(Math.max(r, 0), Math.max(h * 2, 0)); },
  cone: (x, y, z) => { const r = hyp(x, z) - (0.5 - y), h = -0.5 - y; return Math.max(r * 0.72, h); },
  half: (x, y, z) => Math.max(hyp(x, y, z) - 1, -y),
  box: (x, y, z) => { const e = 0.36, a = Math.abs(x) - e, b = Math.abs(y) - e, c = Math.abs(z) - e; return hyp(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - (0.5 - e); },
};
UNIT.small = UNIT.ball;
const BOUND = { cap: [1, 1.5, 1], cyl: [1, 0.5, 1], cone: [1, 0.5, 1], box: [0.5, 0.5, 0.5] };

function prim(mesh) {
  mesh.updateMatrix();
  const inv = mesh.matrix.clone().invert().elements, s = mesh.scale, f = UNIT[mesh.userData.shape];
  const E = 1e-3;
  const b = new THREE.Box3(), B = BOUND[mesh.userData.shape] || [1, 1, 1];
  for (let i = 0; i < 8; i++) b.expandByPoint(new THREE.Vector3(i & 1 ? B[0] : -B[0], i & 2 ? B[1] : -B[1], i & 4 ? B[2] : -B[2]).applyMatrix4(mesh.matrix));
  const c = mesh.material.color, u = mesh.material.userData;
  return {
    b, col: [c.r, c.g, c.b], surf: u.surf || 0, fur: mesh.userData.fur ?? u.fur ?? 0,
    // f(q) / |grad f| in real units: a good distance estimate even for strongly squashed shapes
    d(x, y, z) {
      const qx = inv[0] * x + inv[4] * y + inv[8] * z + inv[12], qy = inv[1] * x + inv[5] * y + inv[9] * z + inv[13], qz = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
      const v = f(qx, qy, qz);
      const gx = (f(qx + E, qy, qz) - v) / E / s.x, gy = (f(qx, qy + E, qz) - v) / E / s.y, gz = (f(qx, qy, qz + E) - v) / E / s.z;
      const g = hyp(gx, gy, gz); return g > 1e-6 ? v / g : v * Math.min(s.x, s.y, s.z);
    },
  };
}

// meshes: siblings in one group. k: blend radius in metres. h: grid size.
export function sculpt(meshes, k, h) {
  const P = meshes.map(prim), box = new THREE.Box3(); for (const p of P) box.union(p.b);
  box.expandByScalar(h * 2.2);
  const o = box.min, n = [0, 1, 2].map(i => Math.ceil((box.max.getComponent(i) - o.getComponent(i)) / h) + 1), [nx, ny, nz] = n;
  const blend = (d, a) => { const m = Math.max(k - Math.abs(a - d), 0) / k; return Math.min(a, d) - m * m * k * 0.25; };
  const F = new Float32Array(nx * ny * nz).fill(1e3), R = k + h * 2.5;
  for (const p of P) {      // each shape only touches the cells around itself
    const lo = [0, 1, 2].map(i => Math.max(0, Math.floor((p.b.min.getComponent(i) - R - o.getComponent(i)) / h))), hi = [0, 1, 2].map(i => Math.min(n[i] - 1, Math.ceil((p.b.max.getComponent(i) + R - o.getComponent(i)) / h)));
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0], i = x + y * nx + z * nx * ny; x <= hi[0]; x++, i++) F[i] = blend(F[i], p.d(o.x + x * h, o.y + y * h, o.z + z * h));
  }
  const id = new Int32Array(F.length).fill(-1), pos = [], idx = [], SX = 1, SY = nx, SZ = nx * ny;
  const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i = x + y * SY + z * SZ, c = []; let neg = 0;
    for (let q = 0; q < 8; q++) { const v = F[i + (q & 1) * SX + (q >> 1 & 1) * SY + (q >> 2) * SZ]; c.push(v); if (v < 0) neg++; }
    if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of EDGE) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++; }
    id[i] = pos.length / 3; pos.push(o.x + (x + sx / m) * h, o.y + (y + sy / m) * h, o.z + (z + sz / m) * h);
  }
  // one quad per grid edge that crosses the surface
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = x + y * SY + z * SZ, s = F[i] < 0;
    if (s !== F[i + SX] < 0) quad(id[i - SY - SZ], id[i - SZ], id[i], id[i - SY], !s);
    if (s !== F[i + SY] < 0) quad(id[i - SX - SZ], id[i - SX], id[i], id[i - SZ], !s);
    if (s !== F[i + SZ] < 0) quad(id[i - SX - SY], id[i - SY], id[i], id[i - SX], !s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), surf = new Float32Array(N), fur = new Float32Array(N), e = h * 0.3, kc = Math.max(0.008, k * 0.28);      // colours blend over a tighter band than the shape
  for (let i = 0; i < N; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], near = P.filter(p => x > p.b.min.x - R && x < p.b.max.x + R && y > p.b.min.y - R && y < p.b.max.y + R && z > p.b.min.z - R && z < p.b.max.z + R);
    const field = (x, y, z) => { let d = 1e3; for (const p of near) d = blend(d, p.d(x, y, z)); return d; };
    const v = field(x, y, z), gx = field(x + e, y, z) - v, gy = field(x, y + e, z) - v, gz = field(x, y, z + e) - v || 1e-9, g = hyp(gx, gy, gz), t = Math.max(-h * 0.6, Math.min(h * 0.6, v));
    nor[i * 3] = gx / g; nor[i * 3 + 1] = gy / g; nor[i * 3 + 2] = gz / g; pos[i * 3] -= gx / g * t; pos[i * 3 + 1] -= gy / g * t; pos[i * 3 + 2] -= gz / g * t;
    let wt = 0, best = 1e3;
    const D = near.map(p => p.d(x, y, z)), lo = Math.min(...D);
    near.forEach((p, q) => { const w = Math.exp(-Math.max(0, D[q] - lo) / kc * 1.6); wt += w; for (let j = 0; j < 3; j++) col[i * 3 + j] += p.col[j] * w; fur[i] += p.fur * w; if (D[q] < best) { best = D[q]; surf[i] = p.surf; } });
    for (let j = 0; j < 3; j++) col[i * 3 + j] /= wt; fur[i] /= wt;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 1)); g.setAttribute('fur', new THREE.BufferAttribute(fur, 1));
  g.setIndex(idx); return g;
}

const cache = new Map();
const K = { flesh: 0.06, suit: 0.035, boot: 0.04, plate: 0.014, wear: 0.03 };
const white = new THREE.Color('#ffffff');
// Merge everything directly under `parent` into one mesh (plus a fur-only copy for the strands).
// far: coarse body, and details too small to see from a distance are left out.
export function fusePart(parent, key, tint, material, far = false) {
  const groups = {}, rest = [];
  for (const m of parent.children.filter(c => c.isMesh)) { const cls = m.userData.solid ? null : m.material.userData.cls; if (m.material.emissiveIntensity > 0) continue; if (cls) (groups[cls] = groups[cls] || []).push(m); else rest.push(m); }
  const geos = [], all = [...Object.values(groups).flat(), ...rest]; if (!all.length) return null;
  for (const cls in groups) {
    const ck = key + cls + far; let g = cache.get(ck);
    if (!g) { g = sculpt(groups[cls], K[cls], (groups[cls].some(m => m.userData.fine) ? 0.0155 : 0.022) * (far ? 2 : 1)); if (cls === 'flesh' && !far) {      // no fur where clothes or kit sit on top
        const over = all.filter(m => m.material.userData.cls !== 'flesh' && UNIT[m.userData.shape] && Math.max(m.scale.x, m.scale.y, m.scale.z) > 0.04).map(prim), p = g.attributes.position, f = g.attributes.fur;
        for (let i = 0; i < p.count; i++) if (f.getX(i) > 0.003 && over.some(q => q.d(p.getX(i), p.getY(i), p.getZ(i)) < 0.012)) f.setX(i, 0);
      }
      cache.set(ck, g); }
    geos.push([g, cls === 'suit' ? tint : white, null]);
  }
  for (const m of rest) { if (far && [m.scale.x, m.scale.y, m.scale.z].sort((a, b) => b - a)[1] < 0.02) continue; m.updateMatrix(); geos.push([(far && FAR_GEO.get(m.geometry)) || m.geometry, m.material.color, m]); }
  let nv = 0, ni = 0; for (const [g] of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), surf = new Float32Array(nv), fur = new Float32Array(nv), idx = new Uint32Array(ni), hair = [];
  let v = 0, t = 0; const V = new THREE.Vector3(), NM = new THREE.Matrix3();
  for (const [g, c, m] of geos) {
    const p = g.attributes.position, n = g.attributes.normal, gc = g.attributes.color, N = p.count;
    if (m) NM.getNormalMatrix(m.matrix);
    for (let i = 0; i < N; i++) {
      V.fromBufferAttribute(p, i); if (m) V.applyMatrix4(m.matrix); V.toArray(pos, (v + i) * 3);
      V.fromBufferAttribute(n, i); if (m) V.applyMatrix3(NM).normalize(); V.toArray(nor, (v + i) * 3);
      const tinted = !m || !gc;
      col[(v + i) * 3] = (gc ? gc.getX(i) : 1) * (tinted ? c.r : 1); col[(v + i) * 3 + 1] = (gc ? gc.getY(i) : 1) * (tinted ? c.g : 1); col[(v + i) * 3 + 2] = (gc ? gc.getZ(i) : 1) * (tinted ? c.b : 1);
      surf[v + i] = g.attributes.surf ? g.attributes.surf.getX(i) : m ? m.material.userData.surf || 0 : 0; fur[v + i] = g.attributes.fur ? g.attributes.fur.getX(i) : 0;
    }
    const q = g.index ? g.index.count : N;
    for (let i = 0; i < q; i++) idx[t + i] = v + (g.index ? g.index.getX(i) : i);
    if (g.attributes.fur && !far) for (let i = 0; i < q; i += 3) { const a = idx[t + i], b = idx[t + i + 1], d = idx[t + i + 2]; if (fur[a] + fur[b] + fur[d] > 0.012) hair.push(a, b, d); }
    v += N; t += q;
  }
  const out = new THREE.BufferGeometry();
  for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['surf', surf, 1], ['fur', fur, 1]]) out.setAttribute(n, new THREE.BufferAttribute(a, s));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(out, material); mesh.userData.parts = all;
  return { mesh, hair: hair.length ? hair : null };
}
