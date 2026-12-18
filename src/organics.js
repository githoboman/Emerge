// Smooth, organic scenery on top of the box kit. Everything is vertex-coloured and merged into a few
// meshes per map cell, so thousands of shapes cost a handful of draw calls. Collision stays in the
// axis-aligned box world: curved things are approximated with thin strips ('angled' boxes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CELL = 44;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color(), _c2 = new THREE.Color();
const FLIP = new THREE.Matrix4().makeRotationY(Math.PI);

export const GEO = {
  sph: new THREE.SphereGeometry(1, 18, 12),
  sphLo: new THREE.SphereGeometry(1, 9, 6),
  half: new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20),
  cylLo: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 14),
  box: new THREE.BoxGeometry(1, 1, 1),
  tor: new THREE.TorusGeometry(1, 0.16, 8, 26),
  torThin: new THREE.TorusGeometry(1, 0.06, 6, 30),
};
for (const g of Object.values(GEO)) g.userData.shared = true;

export function lathe(points, seg = 24) { return new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), seg); }

export function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createOrganics(K, world) {
  const { B } = K;
  const cells = new Map();

  // kind: matte | gloss | glow | glass
  function put(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, kind = 'matte', shade = 0.3, top = null } = {}) {
    const g = geo.clone();
    const S = Array.isArray(s) ? s : [s, s, s];
    const pos = g.attributes.position, n = pos.count;
    g.computeBoundingBox();
    const y0 = g.boundingBox.min.y, h = Math.max(1e-4, g.boundingBox.max.y - y0);
    const col = new Float32Array(n * 3);
    _c.set(color); _c2.set(top || color);
    for (let i = 0; i < n; i++) {
      const t = (pos.getY(i) - y0) / h, k = 1 - shade * (1 - t);
      col[i * 3] = (_c.r + (_c2.r - _c.r) * t) * k; col[i * 3 + 1] = (_c.g + (_c2.g - _c.g) * t) * k; col[i * 3 + 2] = (_c.b + (_c2.b - _c.b) * t) * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    _m.compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')), new THREE.Vector3(...S));
    if (B.rot === 2) _m.premultiply(FLIP);
    g.applyMatrix4(_m);
    const x = B.rot === 2 ? -p[0] : p[0], z = B.rot === 2 ? -p[2] : p[2];
    const key = kind + ':' + Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(g);
    if (!geo.userData.shared) geo.dispose();
  }

  // ---- colliders
  function cylCol(x, z, r, y0, y1, mat = 'trunk', step = 0.5) {
    const n = Math.max(2, Math.ceil(2 * r / step)), w = 2 * r / n;
    for (let i = 0; i < n; i++) {
      const a = -r + i * w, b = a + w, m = Math.min(Math.abs(a), Math.abs(b));
      const half = Math.sqrt(Math.max(0, r * r - ((Math.abs(a) + Math.abs(b)) / 2) ** 2)) || Math.sqrt(Math.max(0, r * r - m * m));
      if (half < 0.08) continue;
      B.collider([x + a, y0, z - half], [x + b, y1, z + half], 'angled', mat);
    }
  }
  // hollow half-buried cylinder lying along x: you can run through it and stand on it
  function tunnelCol(x0, x1, z, yc, ri, ro, mat, step = 0.5) {
    for (let y = Math.max(0, yc - ro); y < yc + ro - 0.02; y += step) {
      const m = Math.abs(y + step / 2 - yc);
      const wo = Math.sqrt(Math.max(0, ro * ro - m * m)), wi = m < ri ? Math.sqrt(ri * ri - m * m) : 0;
      const top = Math.min(y + step, yc + ro);
      if (wo < 0.3 || top - y < 0.05) continue;
      if (wi > 0) { B.collider([x0, y, z - wo], [x1, y + step, z - wi], 'angled', mat); B.collider([x0, y, z + wi], [x1, y + step, z + wo], 'angled', mat); }
      else B.collider([x0, y, z - wo], [x1, top, z + wo], 'angled', mat);
    }
  }

  // ---- props (visual + collider)
  const P = {
    // a flat-topped toadstool you can stand on; top surface at `h`
    toadstool(x, z, { h, R, color = '#d8412f', spots = '#fff3da', y = 0, seed = 1 }) {
      const rnd = rngOf(seed * 977 + 3);
      const pts = [[0.001, 0]]; for (let i = 1; i <= 10; i++) { const t = i / 10; pts.push([R * t, -0.22 * R * t ** 4]); }
      pts.push([R * 0.99, -0.30 * R], [R * 0.9, -0.31 * R]);
      put(lathe(pts.reverse(), 32), color, { p: [x, h, z], kind: 'gloss', shade: 0.38 });
      put(lathe([[R * 0.2, -0.16 * R], [R * 0.6, -0.2 * R], [R * 0.93, -0.3 * R]].reverse(), 32), '#e9d8b0', { p: [x, h, z], shade: -0.1 });
      put(lathe([[R * 0.3, 0], [R * 0.2, (h - y) * 0.18], [R * 0.155, (h - y) * 0.6], [R * 0.21, (h - y) - 0.15 * R]], 18), '#f2e6c8', { p: [x, y, z], shade: 0.35 });
      put(lathe([[R * 0.17, 0], [R * 0.34, -0.1 * R], [R * 0.36, -0.15 * R]], 18), '#f7edd4', { p: [x, y + (h - y) * 0.66, z] });
      const ns = 7 + Math.floor(rnd() * 4);
      for (let i = 0; i < ns; i++) {
        const a = i / ns * 6.283 + rnd() * 0.6, d = R * (0.3 + rnd() * 0.56), sr = R * (0.07 + rnd() * 0.07), t = d / R;
        put(GEO.sphLo, spots, { p: [x + Math.cos(a) * d, h - 0.22 * R * t ** 4, z + Math.sin(a) * d], s: [sr, sr * 0.22, sr], r: [0, 0, 0], shade: 0.1 });
      }
      cylCol(x, z, R * 0.17, y, h - 0.4, 'shroomStem');
      cylCol(x, z, R * 0.72, h - 0.5, h, 'shroomCap'); cylCol(x, z, R * 0.95, h - 0.11 * R - 0.35, h - 0.11 * R, 'shroomCap');
    },
    // small springy mushroom: launches whoever steps on it towards `to`
    bouncer(x, z, to, { y = 0, color = '#ff4f81', lift = 2 } = {}) {
      const dy = Math.max(0.5, to[1] - y), vy = Math.sqrt(2 * 19 * (dy + lift)), t = vy / 19 + Math.sqrt(2 * lift / 19);
      const vel = [(to[0] - x) / t, vy, (to[2] - z) / t];
      put(lathe([[0.001, 0.42], [0.8, 0.4], [1.35, 0.26], [1.5, 0.08], [1.35, 0.02]].reverse(), 24), color, { p: [x, y, z], kind: 'gloss', shade: 0.45 });
      put(GEO.torThin, '#fff3da', { p: [x, y + 0.38, z], r: [Math.PI / 2, 0, 0], s: [0.85, 0.85, 1], shade: 0 });
      put(GEO.sphLo, '#fff3da', { p: [x, y + 0.4, z], s: [0.32, 0.08, 0.32], shade: 0 });
      const mn = [x - 1.15, y, z - 1.15], mx = [x + 1.15, y + 0.34, z + 1.15];
      B.collider(mn, mx, undefined, 'shroomCap');
      const a = B.p(mn), b = B.p(mx);
      world.pads.push({ min: [Math.min(a[0], b[0]), y, Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), y + 0.34, Math.max(a[2], b[2])], vel: B.p(vel) });
    },
    acorn(x, z, s = 1, y = 0) {
      put(GEO.sph, '#c58a3e', { p: [x, y + 0.8 * s, z], s: [0.78 * s, 0.95 * s, 0.78 * s], kind: 'gloss', shade: 0.45 });
      put(GEO.half, '#6b4a2a', { p: [x, y + 1.05 * s, z], s: [0.95 * s, 0.75 * s, 0.95 * s], shade: 0.3 });
      put(GEO.cylLo, '#4d351e', { p: [x, y + 1.95 * s, z], s: [0.1 * s, 0.5 * s, 0.1 * s], r: [0.2, 0, 0.15] });
      cylCol(x, z, 0.85 * s, y, y + 1.75 * s, 'acorn', 0.45);
    },
    spool(x, z, color = '#e0457b', y = 0) {
      for (const yy of [0.18, 2.42]) put(GEO.cyl, '#dfb980', { p: [x, y + yy, z], s: [1.35, 0.36, 1.35] });
      put(GEO.cyl, color, { p: [x, y + 1.3, z], s: [1.02, 1.9, 1.02], shade: 0.2 });
      for (let i = 0; i < 8; i++) put(GEO.torThin, color, { p: [x, y + 0.48 + i * 0.235, z], r: [Math.PI / 2, 0, 0], s: [1.03, 1.03, 1.6], shade: 0 });
      cylCol(x, z, 1.3, y, y + 2.6, 'wood');
    },
    coins(x, z, n = 4, y = 0) {
      for (let i = 0; i < n; i++) put(GEO.cyl, i % 2 ? '#f0bd3c' : '#d99f2b', { p: [x + Math.sin(i * 2.1) * 0.1, y + 0.15 + i * 0.3, z + Math.cos(i * 1.7) * 0.1], s: [1.35, 0.27, 1.35], kind: 'gloss', shade: 0.15 });
      cylCol(x, z, 1.3, y, y + n * 0.3, 'coin');
    },
    marble(x, z, r, color, y = 0) {
      put(GEO.sph, color, { p: [x, y + r, z], s: r, kind: 'gloss', shade: 0.5, top: '#ffffff' });
      cylCol(x, z, r * 0.86, y, y + r * 1.9, 'glass');
    },
    domino(x, z, axis, a, b, y = 0) {
      const [hx, hz] = axis === 'x' ? [1.1, 0.24] : [0.24, 1.1];
      B.box([x - hx, y, z - hz], [x + hx, y + 4.2, z + hz], 'domino');
      const dots = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
      for (const s of [-1, 1]) {
        const at = (u, v, w, h) => axis === 'x' ? [[x + u - w, y + v - h, z + s * hz - 0.02], [x + u + w, y + v + h, z + s * hz + 0.02]] : [[x + s * hx - 0.02, y + v - h, z + u - w], [x + s * hx + 0.02, y + v + h, z + u + w]];
        B.visual(...at(0, 2.1, 0.85, 0.04), 'ivory');
        for (const [num, cy] of [[a, 3.15], [b, 1.05]]) for (const [dx, dy] of dots[num]) B.visual(...at(dx * 0.6, cy + dy * 0.6, 0.15, 0.15), 'ivory');
      }
    },
    die(x, z, s = 1.1, yaw = 0, y = 0) {
      B.obox([x, y + s, z], [s, s, s], yaw, 'ivory');
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const dot = (u, v, w) => put(GEO.sphLo, '#c22f3d', { p: [x + u * cs - w * sn, y + s + v, z + u * sn + w * cs], s: 0.17 * s, shade: 0 });
      const e = s * 0.98, q = s * 0.5;
      dot(0, e, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) { dot(i * q, j * q, e); dot(e, i * q, j * q); dot(-e, i * q, j * q); } dot(-q, -q, -e); dot(0, 0, -e); dot(q, q, -e); dot(0, 0, e);
    },
    matchbox(x0, z0, w, d, h, mat = 'bookB', y = 0) {
      B.box([x0, y, z0], [x0 + w, y + h, z0 + d], mat);
      B.visual([x0 - 0.02, y + h * 0.12, z0 + d * 0.08], [x0 + w + 0.02, y + h * 0.88, z0 + d * 0.92], 'paper');
      B.visual([x0 + w * 0.1, y + h * 0.2, z0 - 0.02], [x0 + w * 0.9, y + h * 0.8, z0 + d + 0.02], 'striker');
      B.visual([x0 + w * 0.2, y + h - 0.01, z0 + d * 0.2], [x0 + w * 0.8, y + h + 0.02, z0 + d * 0.8], 'ivory');
    },
    // a row of upright books whose tops form stairs, rising along `dir`
    bookStairs(x0, z0, width, dir, steps, rise, run, y = 0) {
      const M = ['bookR', 'bookB', 'bookG', 'bookY', 'bookP'];
      const before = B.box;
      let i = 0;
      B.box = function (a, b, mat, c) { before.call(B, a, b, mat === '*' ? M[i++ % M.length] : mat, c); };
      K.stairs(x0, z0, width, dir, steps, rise, run, y, '*');
      B.box = before;
    },
    candle(x, z, h, r = 0.8, y = 0, collide = true) {
      put(GEO.cyl, '#f4e7c9', { p: [x, y + h / 2, z], s: [r, h, r], shade: 0.35 });
      put(GEO.sphLo, '#fff3d4', { p: [x + r * 0.5, y + h, z + r * 0.4], s: [r * 0.6, r * 0.35, r * 0.6] });
      put(GEO.cylLo, '#3a2b20', { p: [x, y + h + 0.15, z], s: [0.05, 0.4, 0.05] });
      put(GEO.cone, '#ffb13d', { p: [x, y + h + 0.75, z], s: [0.22, 1.1, 0.22], kind: 'glow', shade: 0 });
      put(GEO.sphLo, '#fff1b0', { p: [x, y + h + 0.45, z], s: [0.2, 0.28, 0.2], kind: 'glow', shade: 0 });
      if (collide) cylCol(x, z, r, y, y + h, 'wax');
    },
    flower(x, z, h, color, { petals = 9, R = 2.2, y = 0, lean = 0.12, seed = 1, centre = '#f6b92c' } = {}) {
      const a = seed * 2.4, lx = Math.cos(a) * lean * h, lz = Math.sin(a) * lean * h;
      const len = Math.hypot(lx, h, lz);
      put(GEO.cylLo, '#4f8a35', { p: [x + lx / 2, y + h / 2, z + lz / 2], s: [0.13 + h * 0.012, len, 0.13 + h * 0.012], r: [Math.atan2(lz, h), 0, -Math.atan2(lx, h)], shade: 0.4 });
      for (let i = 0; i < petals; i++) {
        const b = i / petals * 6.283;
        put(GEO.sphLo, color, { p: [x + lx + Math.cos(b) * R * 0.62, y + h + 0.1, z + lz + Math.sin(b) * R * 0.62], s: [R * 0.46, R * 0.07, R * 0.24], r: [0, -b, 0.22], shade: 0.15 });
      }
      put(GEO.sphLo, centre, { p: [x + lx, y + h + 0.15, z + lz], s: [R * 0.32, R * 0.2, R * 0.32] });
      for (const k of [0.3, 0.52]) put(GEO.sphLo, '#5d9c3d', { p: [x + lx * k + Math.cos(a + k * 9) * h * 0.1, y + h * k, z + lz * k + Math.sin(a + k * 9) * h * 0.1], s: [h * 0.14, h * 0.018, h * 0.05], r: [0, -(a + k * 9), 0.35] });
    },
    blade(x, z, h, yaw, color = '#6da23a', y = 0, w = 0.34) {
      put(GEO.cone, color, { p: [x + Math.cos(yaw) * h * 0.1, y + h / 2, z + Math.sin(yaw) * h * 0.1], s: [w, h, w * 0.28], r: [Math.sin(yaw) * 0.22, 0, -Math.cos(yaw) * 0.22], shade: 0.55 });
    },
  };

  const MATS = {};
  function build(group) {
    MATS.matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
    MATS.gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.04 });
    MATS.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    MATS.glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, transparent: true, opacity: 0.42, depthWrite: false });
    for (const [key, list] of cells) {
      const kind = key.split(':')[0];
      const g = mergeGeometries(list, false);
      for (const x of list) x.dispose();
      if (!g) { console.warn('organics merge failed', key); continue; }
      const m = new THREE.Mesh(g, MATS[kind]);
      m.castShadow = kind === 'matte' || kind === 'gloss'; m.receiveShadow = m.castShadow; m.name = 'org-' + key;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
    cells.clear();
  }

  return { put, P, cylCol, tunnelCol, build };
}

// Grass stays short on every device (ankle height on a character) so it never hides a player.
// Phones (and the Android app) also get about half the tufts and two blades a tuft.
export const GRASS = { lite: false };

// Wind-blown grass / clover tufts. place(rnd) -> [x, y, z, scale, colour] | null
export function plantGrass(group, count, place, seed = 5) {
  const rnd = rngOf(seed), lite = GRASS.lite, tall = lite ? 0.34 : 0.4;
  // maps are stretched 1.6x wider after they are built: a desktop gets more tufts to cover the bigger ground,
  // phones and the app keep the same small number (spread thinner) so they cost nothing extra
  count = Math.round(count * (lite ? 0.5 : 1.6));
  const blade = new THREE.BufferGeometry();
  const v = [], n = [], ix = [];
  for (let b = 0; b < (lite ? 2 : 3); b++) {
    const a = b * (lite ? 3.14 : 2.1), c = Math.cos(a), s = Math.sin(a), o = v.length / 3, w = 0.055, ox = c * 0.07, oz = s * 0.07;
    v.push(ox - s * w, 0, oz + c * w, ox + s * w, 0, oz - c * w, ox + c * 0.12 - s * w * 0.7, 0.55, oz + s * 0.12 + c * w * 0.7, ox + c * 0.12 + s * w * 0.7, 0.55, oz + s * 0.12 - c * w * 0.7, ox + c * 0.3, 1, oz + s * 0.3);
    for (let i = 0; i < 5; i++) n.push(0, 1, 0);
    ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); blade.setIndex(ix);
  const time = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time;
    sh.vertexShader = 'uniform float uT;\nvarying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vH = position.y; vec4 ip = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float sw = sin(uT * 1.7 + ip.x * 0.35 + ip.z * 0.22) * 0.13 + sin(uT * 3.1 + ip.x * 1.3) * 0.04;
      transformed.x += sw * position.y * position.y; transformed.z += sw * 0.6 * position.y * position.y;`);
    sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.5 + 0.62 * vH;');
  };
  const cells = new Map();
  for (let i = 0, guard = 0; i < count && guard < count * 4; guard++) {
    const q = place(rnd); if (!q) continue;
    i++;
    const k = Math.floor(q[0] / 36) + ':' + Math.floor(q[2] / 36);
    if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q);
  }
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(blade, mat, list.length);
    list.forEach((q, i) => {
      _m.compose(new THREE.Vector3(q[0], q[1], q[2]), _q.setFromEuler(_e.set(0, rnd() * 6.28, 0)), new THREE.Vector3(q[3], q[3] * (0.8 + rnd() * 0.6) * tall, q[3]));
      im.setMatrixAt(i, _m); im.setColorAt(i, _c.set(q[4]).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08));
    });
    im.receiveShadow = true; im.castShadow = false; im.name = 'grass'; im.computeBoundingSphere();
    group.add(im);
  }
  return time;
}
