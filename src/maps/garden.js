// OVERGROWN: you are four centimetres tall and this is somebody's back garden. 156 x 104 m.
// West grove and pond mirror the east ones (180 degree symmetry); the old stump in the middle is
// the high ground everybody wants. Garden fence all round, two very large gnomes looking on.
import * as THREE from 'three';
import { createKit, mirrorList, tp, STAIR_LOG } from '../mapkit.js';
import { createOrganics, plantGrass, lathe, rngOf, GEO } from '../organics.js';
import { autoNav } from '../autonav.js';

export const info = { id: 'garden', name: 'OVERGROWN', blurb: 'A back garden, seen from four centimetres up.', size: 'HUGE', tags: ['TOADSTOOLS', 'ZIPLINES', 'PUFFBALLS'] };

const IX = 78, IZ = 52;

// turn a closed shell inside out so its inner face can be drawn with normal culling
export function inner(g) {
  const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  const n = g.attributes.normal; for (let k = 0; k < n.array.length; k++) n.array[k] *= -1;
  return g;
}

export function build(world, scene, opts = {}) {
  const K = createKit(world), { B, wall, stairs } = K;
  const O = createOrganics(K, world), { put, P, cylCol, tunnelCol } = O;
  const solid = [];          // circles the grass keeps out of
  const keep = (x, z, r) => { solid.push([x, z, r], [-x, -z, r]); };

  function rock(x, z, rx, h, rz, seed = 1) {
    const g = new THREE.IcosahedronGeometry(1, 2), r = rngOf(seed * 31), off = [r() * 9, r() * 9, r() * 9], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + 0.09 * Math.sin(a * 5 + off[0]) * Math.cos(c * 4 + off[1]) + 0.06 * Math.sin(b * 7 + off[2]); p.setXYZ(i, a * k, b * k, c * k); }
    g.computeVertexNormals(); g.setIndex([...Array(p.count).keys()]);
    put(g, '#7d8077', { p: [x, h * 0.28, z], s: [rx, h * 0.72, rz], top: '#b9bba9', shade: 0.4 });
    cylCol(x, z, Math.min(rx, rz) * 0.86, 0, h * 0.86, 'stoneM');
    if (rx > rz * 1.2) for (const s of [-1, 1]) cylCol(x + s * (rx - rz) * 0.8, z, rz * 0.72, 0, h * 0.7, 'stoneM');
    keep(x, z, Math.max(rx, rz));
  }
  // terracotta pot, rim up
  function pot(x, z, r, h, y = 0) {
    put(lathe([[r * 0.7, 0], [r * 0.92, h * 0.78], [r * 1.08, h * 0.78], [r * 1.1, h], [r * 0.94, h], [r * 0.88, h * 0.86], [0.01, h * 0.86]], 32), '#b9623a', { p: [x, y, z], top: '#d98a5e', shade: 0.3 });
    put(GEO.cyl, '#4a3020', { p: [x, y + h * 0.87, z], s: [r * 0.9, 0.1, r * 0.9] });
    cylCol(x, z, r * 0.98, y, y + h * 0.9, 'clay'); keep(x, z, r + 0.6);
  }
  function log(x0, x1, z, yc, ri, ro) {
    const L = x1 - x0, xc = (x0 + x1) / 2, open = (r) => new THREE.CylinderGeometry(r, r, L, 30, 6, true);
    const og = open(ro), op = og.attributes.position;
    for (let i = 0; i < op.count; i++) { const a = Math.atan2(op.getZ(i), op.getX(i)), k = 1 + 0.018 * Math.sin(a * 11) + 0.012 * Math.sin(a * 23 + op.getY(i)); op.setX(i, op.getX(i) * k); op.setZ(i, op.getZ(i) * k); }
    og.computeVertexNormals();
    put(og, '#6b4729', { p: [xc, yc, z], r: [0, 0, Math.PI / 2], shade: -0.15, top: '#7d5733' });
    put(inner(open(ri)), '#b98551', { p: [xc, yc, z], r: [0, 0, Math.PI / 2], shade: 0 });
    for (const s of [-1, 1]) for (const [a, b, c] of [[ri, ri + (ro - ri) * 0.5, '#e0b680'], [ri + (ro - ri) * 0.5, ro * 1.015, '#8a5c34']])
      put(new THREE.RingGeometry(a, b, 30), c, { p: [s > 0 ? x1 : x0, yc, z], r: [0, s * Math.PI / 2, 0], shade: 0 });
    for (let i = 0; i < 7; i++) put(GEO.sphLo, '#6f9a3c', { p: [x0 + L * (0.1 + i * 0.13), yc + ro * 0.97, z + Math.sin(i * 2.3) * 1.4], s: [1.5, 0.14, 1.1], top: '#95bd52' });
    tunnelCol(x0, x1, z, yc, ri, ro, 'barkM', 0.45);
    keep(xc, z, 0); for (let x = x0; x < x1; x += 2.5) keep(x, z, ro + 0.2);
  }
  function snail(x, z, yaw, shell) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, y, w = 0) => [x + u * c - w * s, y, z + u * s + w * c];
    put(GEO.sph, '#d6b48a', { p: at(0, 0.5), s: [3.3, 0.62, 1.05], r: [0, -yaw, 0], top: '#efd7b2' });
    put(GEO.sph, '#d6b48a', { p: at(2.9, 1.5), s: [0.75, 1.25, 0.75], top: '#efd7b2' });
    for (const w of [-0.35, 0.35]) { put(GEO.cylLo, '#e3c69d', { p: at(3.1, 3.1, w), s: [0.1, 1.3, 0.1] }); put(GEO.sphLo, '#23201d', { p: at(3.1, 3.8, w), s: 0.22, kind: 'gloss', shade: 0 }); }
    for (let i = 0; i < 5; i++) put(GEO.sph, i % 2 ? '#f3dcae' : shell, { p: at(-0.5 + i * 0.1, 2.1 + i * 0.07, 0), s: [1.9 - i * 0.36, 1.9 - i * 0.36, 1.0 + i * 0.13], r: [0, -yaw, 0], kind: 'gloss', shade: 0.35 });
    for (const u of [-1.6, 0, 1.6]) cylCol(...[at(u, 0)[0], at(u, 0)[2]], 1.0, 0, u > 1 ? 1.1 : 3.4, 'shroomStem');
    keep(x, z, 3.4);
  }
  function stone(x, z, w, d, h) { B.box([x - w / 2, 0, z - d / 2], [x + w / 2, h, z + d / 2], 'stoneM'); keep(x, z, Math.max(w, d) / 2); }

  function side(rot) {
    B.rot = rot;
    const A = rot === 0, cap = A ? '#e2513c' : '#2f8fd8', cap2 = A ? '#f08a3c' : '#4cc0d8';
    // ---------------- home: the potting corner ----------------
    put(GEO.cyl, '#b9623a', { p: [-67, 0.02, 0], s: [13, 0.06, 13], shade: 0, top: '#c77a52' });
    put(GEO.torThin, A ? '#ff7a3d' : '#3ec1ff', { p: [-66, 0.07, 0], r: [Math.PI / 2, 0, 0], s: [3.2, 3.2, 0.5], shade: 0, kind: 'glow' });
    wall('z', -56.5, -55.2, -20, 20, 0, 4.4, [[-3.6, 3.6, 0, 3.5], [-15.5, -11.5, 0, 3.1], [11.5, 15.5, 0, 3.1], [-9, -6, 1.1, 2.5], [6, 9, 1.1, 2.5]], 'brick', null);
    for (const z of [-20.3, 20.3]) B.box([-56.9, 0, z - 0.8], [-54.8, 5.2, z + 0.8], 'brick');
    B.visual([-56.7, 4.4, -20], [-55, 4.65, 20], 'stoneM');
    B.box([-78, 0, -9], [-73.5, 2.4, 9], 'clay'); B.box([-73.7, 2.4, -6], [-73.5, 3.2, 6], 'clay');
    stairs(-77, 12, 3, '-z', 6, 0.4, 0.5, 0, 'clay'); stairs(-77, -12, 3, '+z', 6, 0.4, 0.5, 0, 'clay');
    pot(-73, -21, 3.6, 6); pot(-72, 22, 4, 7); pot(-61, 25, 2, 3.2);
    P.flower(-73, -21, 13, A ? '#ff8f5a' : '#6fc6ff', { y: 5, R: 4.2, petals: 12, seed: 3 });
    P.flower(-72, 22, 15, '#fff2d6', { y: 6, R: 4.6, petals: 14, seed: 8 });
    P.acorn(-61, -7, 0.9); P.acorn(-60, 7.5, 0.8); keep(-61, -7, 1); keep(-60, 7.5, 1);

    // ---------------- centre lane: a hollow log in two pieces ----------------
    log(-49, -38, 0, 2.3, 2.6, 3.3); log(-33.5, -22, 0, 2.3, 2.6, 3.3);
    P.bouncer(-35.7, 7, [-41, 5.6, 0.6], { color: cap2 });
    rock(-35.8, -8.5, 3, 2.6, 2.1, 3); rock(-19, 7.5, 2.4, 2, 2, 5); rock(-17.5, -9, 1.7, 1.35, 1.5, 6);
    P.acorn(-27, 6.5, 1.1); P.acorn(-24.8, 7.6, 0.7); keep(-26, 7, 2);

    // ---------------- grove: toadstool platforms ----------------
    const caps = [[-50, -24, 2.6, 4.6], [-38.5, -33, 4.4, 5.2], [-25, -26, 6.4, 5.8], [-10, -35, 4.4, 5]];
    caps.forEach(([x, z, h, R], i) => { P.toadstool(x, z, { h, R, color: i % 2 ? cap2 : cap, seed: i + 2 }); keep(x, z, R * 0.25); });
    P.bouncer(-56.5, -27.5, [-50.5, 2.6, -24.4], { color: cap }); P.bouncer(-44.5, -40, [-39, 4.4, -33.5], { color: cap2 });
    P.bouncer(-27, -36.5, [-25.2, 6.4, -27.5], { color: cap, lift: 2.4 }); P.bouncer(-16, -43, [-10.5, 4.4, -35.8], { color: cap2 });
    for (const [x, z, h, R, s] of [[-45, -18, 1.2, 1.1, 4], [-31, -40, 1.7, 1.3, 5], [-18, -19, 1.1, 1.0, 6], [-3, -44, 1.5, 1.4, 7]]) { P.toadstool(x, z, { h, R, color: '#e8b04a', seed: s + 9 }); keep(x, z, 0.5); }
    rock(-33, -20.5, 2.6, 1.5, 1.8, 8); rock(-18.5, -31, 2.2, 1.7, 1.9, 9); rock(-47, -44.5, 3.4, 3, 2.4, 10);
    P.acorn(-29, -44, 1.2); P.acorn(-6, -27, 1); keep(-29, -44, 1.2); keep(-6, -27, 1);

    // ---------------- seed crate: ground floor room, open deck on top ----------------
    const cx0 = -51, cx1 = -38, cz0 = 17, cz1 = 29, FL = 3.6;
    wall('x', cz0, cz0 + 0.4, cx0, cx1, 0, FL - 0.2, [[-46.5, -43, 0, 2.8], [-41.8, -39.6, 1.1, 2.3]], 'plankM', null);
    wall('x', cz1 - 0.4, cz1, cx0, cx1, 0, FL - 0.2, [[-44, -40.5, 0, 2.8], [-49.5, -47, 1.1, 2.3]], 'plankM', null);
    wall('z', cx1 - 0.4, cx1, cz0 + 0.4, cz1 - 0.4, 0, FL - 0.2, [[21, 24.5, 0, 2.8]], 'plankM', null);
    wall('z', cx0, cx0 + 0.4, cz0 + 0.4, cz1 - 0.4, 0, FL - 0.2, [[18.5, 20.5, 1.1, 2.3]], 'plankM', null);
    B.box([cx0 - 0.2, FL - 0.2, cz0 - 0.2], [cx1 + 0.2, FL, cz1 + 0.2], 'stick');
    for (const [a, b] of [[[cx0, cz0], [-46, cz0 + 0.3]], [[-43, cz0], [cx1, cz0 + 0.3]], [[cx0, cz1 - 0.3], [-45, cz1]], [[-42, cz1 - 0.3], [cx1, cz1]], [[cx1 - 0.3, cz0 + 0.3], [cx1, 21]], [[cx1 - 0.3, 25], [cx1, cz1 - 0.3]]]) B.box([a[0], FL, a[1]], [b[0], FL + 0.95, b[1]], 'plankM');
    stairs(-52.9, 18, 1.8, '+z', 9, 0.4, 0.55, 0, 'stick'); B.box([-52.9, 0, 22.95], [cx0 - 0.2, FL, 25.4], 'stick');
    B.box([-49.5, 0, 25.6], [-47.5, 1.1, 27.6], 'card'); B.box([-41.5, FL, 18.5], [-39.6, FL + 1.1, 20.4], 'card');
    for (let i = 0; i < 9; i++) put(GEO.sph, ['#e8c27a', '#b98546', '#7a9a44'][i % 3], { p: [-49 + (i % 3) * 0.8, 0.3 + FL * (i > 4 ? 1 : 0), 18.6 + Math.floor(i / 3) * 0.8], s: [0.5, 0.3, 0.34], r: [0, i, 0], kind: 'gloss' });
    keep(-44.5, 23, 9);

    // ---------------- pond with a lolly-stick bridge ----------------
    put(GEO.cyl, '#5d4a33', { p: [-21, 0.0, 34], s: [12.6, 0.05, 11.6], shade: 0 });
    put(GEO.cyl, '#2f93b5', { p: [-21, 0.02, 34], s: [11.6, 0.08, 10.6], kind: 'gloss', shade: 0, top: '#57bcd2' }); keep(-21, 34, 13);
    for (const [x, z, r] of [[-27, 28.5, 2.2], [-15.5, 40, 2.4], [-24.5, 39.5, 1.8], [-13.5, 30, 1.9]]) { put(GEO.cyl, '#4f9a43', { p: [x, 0.22, z], s: [r, 0.2, r], top: '#86c65a' }); cylCol(x, z, r * 0.9, 0, 0.32, 'petal'); }
    P.flower(-15.2, 40.4, 1.1, '#ffd2e6', { R: 1.5, petals: 10, lean: 0, seed: 2, y: 0.2 });
    B.box([-33, 2.4, 33], [-9, 2.65, 35.6], 'stick');
    stairs(-36, 33, 2.6, '+x', 6, 0.44, 0.5, 0, 'stoneM'); stairs(-6, 33, 2.6, '-x', 6, 0.44, 0.5, 0, 'stoneM');
    for (const x of [-27, -15]) for (const z of [33.2, 35.1]) B.box([x - 0.2, 0, z - 0.1], [x + 0.2, 3.5, z + 0.3], 'barkM');
    for (const z of [33.0, 35.45]) B.box([-24.5, 2.65, z], [-17.5, 3.5, z + 0.15], 'stick');
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + 0.2; if (Math.abs(Math.sin(a)) < 0.35) continue; const x = -21 + Math.cos(a) * 12.4, z = 34 + Math.sin(a) * 11.6; put(GEO.sphLo, '#8f9288', { p: [x, 0.25, z], s: [1.2, 0.55 + (i % 3) * 0.15, 0.9], r: [0, i, 0], top: '#c9cabb' }); cylCol(x, z, 0.75, 0, 0.6, 'stoneM'); }
    // cattails
    for (let i = 0; i < 6; i++) { const x = -31.5 + (i % 3) * 0.9, z = 40.5 + i * 0.6, h = 7 + (i % 3) * 1.5; put(GEO.cylLo, '#7c9a45', { p: [x, h / 2, z], s: [0.1, h, 0.1] }); put(GEO.cylLo, '#6b3f22', { p: [x, h * 0.86, z], s: [0.34, h * 0.2, 0.34] }); }
    snail(-60, 38, 0.5, A ? '#d9663c' : '#3c86d9'); rock(-38, 43, 3, 2.4, 2.2, 14); rock(-7, 24, 2, 1.4, 1.7, 15);
    P.toadstool(-30, 18.5, { h: 3, R: 3.6, color: '#c86bd6', seed: 22 }); keep(-30, 18.5, 1);
    P.bouncer(-24.5, 19.5, [-29.6, 3, 18.6], { color: '#c86bd6' });
    // watering can by the fence
    const wx = -56, wz = 46;
    put(lathe([[3, 0], [3.1, 0.3], [3, 5.6], [3.2, 5.7], [3.2, 6], [2.6, 6], [2.6, 5.4], [0.01, 5.4]], 30), '#4f9aa8', { p: [wx, 0, wz], kind: 'gloss', top: '#8fd0d6', shade: 0.4 });
    put(GEO.cyl, '#4f9aa8', { p: [wx + 4.6, 4.2, wz], s: [0.55, 6, 0.55], r: [0, 0, -0.85], kind: 'gloss' }); put(GEO.cone, '#8fd0d6', { p: [wx + 7.2, 6.5, wz], s: [1.4, 1.6, 1.4], r: [0, 0, 2.3], kind: 'gloss' });
    put(GEO.tor, '#3c7a88', { p: [wx - 2.4, 6, wz], s: [2.6, 2.6, 1.6], kind: 'gloss' }); cylCol(wx, wz, 3, 0, 6, 'metal'); keep(wx, wz, 3.6);

    // ---------------- tall flowers: landmarks with thin stems ----------------
    for (const [x, z, h, c, R, s] of [[-52, -38, 13, '#f7b7d0', 3.2, 1], [-31, -13.5, 11, '#fff2d6', 3, 4], [-12, -22, 14, '#b79cf2', 3.2, 6], [-33, 45, 12, '#ffcf4a', 3.4, 7], [-57, 29, 10, '#f77f8e', 2.8, 11], [-13, 18, 12, '#fff2d6', 3, 13]]) { P.flower(x, z, h, c, { R, seed: s }); cylCol(x, z, 0.28, 0, 4, 'veg', 0.3); }
    const r = rngOf(A ? 5 : 6);
    for (let i = 0; i < 60; i++) { const x = -77 + r() * 70, z = (r() < 0.5 ? -1 : 1) * (48.5 + r() * 3); P.blade(x, z, 3 + r() * 6, r() * 6.28, r() < 0.5 ? '#6da23a' : '#88b94a'); }
  }

  // ---------------- ground + fence ----------------
  B.rot = 0;
  B.box([-IX - 2, -1, -IZ - 2], [IX + 2, 0, IZ + 2], 'lawn');
  B.visual([-170, -1.4, -170], [170, -0.08, 170], 'lawn');
  K.perimeter(IX, IZ, 45, 'plankM', 10);
  side(0); side(2);

  // dirt paths
  for (const rot of [0, 2]) { B.rot = rot; B.visual([-55, 0, -2.6], [-10, 0.02, 2.6], 'soilbed'); B.visual([-54, 0, -17], [-51.5, 0.02, 17], 'soilbed'); B.visual([-51.5, 0, 13.5], [-12, 0.02, 15.8], 'soilbed'); B.visual([-51.5, 0, -17], [-12, 0.02, -15], 'soilbed'); }
  B.rot = 0;

  // ---------------- the stump ----------------
  const R = 10.5, H = 4.4, DW = 2.1, DH = 3.1;
  for (let i = 0; i < 42; i++) {
    const a = -R + i * 0.5, b = a + 0.5, half = Math.sqrt(Math.max(0, R * R - Math.max(Math.abs(a), Math.abs(b)) ** 2)); if (half < 0.4) continue;
    const m = (a + b) / 2;
    if (Math.abs(m) < DW) B.collider([a, DH, -half], [b, H, half], 'angled', 'barkM');
    else if (half > DW) { B.collider([a, 0, -half], [b, H, -DW], 'angled', 'barkM'); B.collider([a, 0, DW], [b, H, half], 'angled', 'barkM'); B.collider([a, DH, -DW], [b, H, DW], 'angled', 'barkM'); }
    else B.collider([a, DH, -half], [b, H, half], 'angled', 'barkM');
  }
  put(lathe([[R + 0.1, H - 0.35], [R - 0.1, H], [0.01, H]], 56), '#d8ab70', { p: [0, 0, 0], shade: 0.05, top: '#e6c08a' });
  for (let i = 1; i < 9; i++) put(new THREE.RingGeometry(i * 1.16, i * 1.16 + 0.1 + (i % 3) * 0.05, 48), '#a6733f', { p: [Math.sin(i) * 0.1, H + 0.015, Math.cos(i) * 0.1], r: [-Math.PI / 2, 0, 0], shade: 0 });
  for (let i = 0; i < 72; i++) {           // bark slabs, arched over the four doorways
    const a = i / 72 * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, door = Math.abs(x) < DW + 0.35 || Math.abs(z) < DW + 0.35, y0 = door ? DH : 0;
    put(GEO.box, i % 3 ? '#5f3f24' : '#74502f', { p: [x, (y0 + H - 0.12) / 2, z], s: [0.5 + (i % 4) * 0.12, H - 0.12 - y0, 1.02], r: [0, -a, 0], shade: 0.35, top: '#8a6239' });
  }
  for (const [a, b] of [[0, 1], [1, 0]]) for (const s of [-1, 1]) {   // corridor walls + ceiling
    const q = (u0, u1, v0, v1, y0, y1, m) => { const x = a ? [u0, u1] : [v0, v1], z = a ? [v0, v1] : [u0, u1]; B.visual([x[0], y0, z[0]], [x[1], y1, z[1]], m); };
    q(Math.min(s * DW, s * R), Math.max(s * DW, s * R), DW, DW + 0.1, 0, DH, 'barkM'); q(Math.min(s * DW, s * R), Math.max(s * DW, s * R), -DW - 0.1, -DW, 0, DH, 'barkM');
    if (b) q(-R + 0.3, R - 0.3, -DW, DW, DH, DH + 0.1, 'barkM');
  }
  B.visual([-R + 0.3, DH, -DW], [R - 0.3, DH + 0.1, DW], 'barkM'); B.visual([-R, 0, -DW], [R, 0.025, DW], 'soilbed'); B.visual([-DW, 0, -R], [DW, 0.025, R], 'soilbed');
  for (const [x, z] of [[2.2, 2.2], [-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2]]) put(GEO.sphLo, '#ffe08a', { p: [x * 0.93, 2.6, z * 0.93], s: 0.18, kind: 'glow', shade: 0 });
  for (const rot of [0, 2]) {
    B.rot = rot;
    stairs(4.2, -15.2, 3.2, '+z', 10, 0.44, 0.6, 0, 'barkM'); B.box([4.2, 0, -9.2], [7.4, H, -7.2], 'barkM');
    stairs(-15.2, -7.4, 3.2, '+x', 10, 0.44, 0.6, 0, 'barkM'); B.box([-9.2, 0, -7.4], [-7.2, H, -4.2], 'barkM');
    // wood chips and a splinter wall for cover on top
    B.box([-6.4, H, 2.2], [-3.4, H + 1.1, 3.2], 'ringwood'); B.box([1.6, H, 5.2], [2.8, H + 1.9, 6.6], 'ringwood'); B.box([-1.4, H, -5.6], [1.4, H + 1.0, -4.8], 'ringwood');
    P.toadstool(-7.3, 6.0, { h: H + 1.5, y: H, R: 1.4, color: '#e8b04a', seed: 31 });
    stone(-14, 12, 3, 1.2, 1.2); stone(14.5, 5, 1.2, 3, 1.2);
  }
  B.rot = 0; P.toadstool(0, 0, { h: H + 3.1, y: H, R: 2.7, color: '#e2513c', seed: 40 });
  keep(0, 0, 11.4); keep(5.8, -12.2, 3.8); keep(-12.2, -5.8, 3.8);

  // ---------------- beyond the fence ----------------
  const rnd = rngOf(99);
  for (let x = -IX - 4; x <= IX + 4; x += 6.1) for (const s of [-1, 1]) {
    const h = 25 + rnd() * 1.5, z = s * (IZ + 1.3);
    put(GEO.box, '#8f6a48', { p: [x, h / 2, z], s: [5.6, h, 1.1], top: '#c19a6e', shade: 0.35 }); put(GEO.cone, '#c19a6e', { p: [x, h + 1.5, z], s: [3.1, 3, 0.7] });
  }
  for (let z = -IZ; z <= IZ; z += 6.1) for (const s of [-1, 1]) { const h = 13 + rnd() * 1.2; put(GEO.box, '#8f6a48', { p: [s * (IX + 1.3), h / 2, z], s: [1.1, h, 5.6], top: '#c19a6e', shade: 0.35 }); }
  function gnome(x, z, yaw, hat, coat) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, y, w = 0) => [x + u * s + w * c, y, z + u * c - w * s];
    put(lathe([[9, 0], [10, 3], [9.4, 12], [6.5, 20], [5.2, 22]].map(p => p), 28), coat, { p: [x, -2, z], shade: 0.35 });
    put(GEO.tor, '#3a2a20', { p: [x, 8, z], r: [Math.PI / 2, 0, 0], s: [9.4, 9.4, 5] }); put(GEO.box, '#f0c24a', { p: at(9.8, 8), s: [3, 2.6, 1], r: [0, yaw, 0], kind: 'gloss' });
    put(GEO.sph, '#f0bd98', { p: [x, 23, z], s: [6, 6, 6], kind: 'gloss' }); put(GEO.sph, '#e89a82', { p: at(6.2, 23), s: 1.7, kind: 'gloss' });
    for (const w of [-2.4, 2.4]) { put(GEO.sph, '#ffffff', { p: at(5.2, 25, w), s: 1.1, kind: 'gloss', shade: 0 }); put(GEO.sph, '#20242c', { p: at(6.05, 25, w), s: 0.6, kind: 'gloss', shade: 0 }); put(GEO.sph, '#f3efe6', { p: at(5.6, 21.4, w * 0.8), s: [2.4, 0.9, 1.1], r: [0, yaw, w > 0 ? -0.3 : 0.3] }); }
    put(GEO.cone, '#f3efe6', { p: at(4.2, 16, 0), s: [5.2, 12, 3.2], r: [Math.PI - 0.15, yaw, 0], top: '#d8d3c8', shade: -0.1 });
    put(GEO.cyl, hat, { p: [x, 26.6, z], s: [6.9, 1.6, 6.9], kind: 'gloss' }); put(GEO.cone, hat, { p: [x, 36, z], s: [6.3, 18, 6.3], r: [0.06, 0, 0.08], kind: 'gloss', shade: 0.35 });
    for (const w of [-9.4, 9.4]) put(GEO.sph, coat, { p: at(2, 13, w), s: [2.8, 6, 2.8], r: [0, yaw, 0] });
  }
  gnome(-98, 6, Math.PI / 2, '#e2513c', '#3f7a46'); gnome(98, -6, -Math.PI / 2, '#2f7fd8', '#a8552f');
  for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rnd() * 0.1, d = 1 + rnd() * 0.22, s = 12 + rnd() * 12; const x = Math.cos(a) * 125 * d, z = Math.sin(a) * 96 * d; if (Math.abs(z) < 22 && Math.abs(x) > 80) continue; put(GEO.sphLo, rnd() < 0.5 ? '#4b7d3a' : '#5f9146', { p: [x, s * 0.5 + 6 * rnd(), z], s: [s, s * 1.05, s], shade: 0.5, top: '#9cc264' }); }
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, x = -72 + i * 6.8; P.flower(x, s * (IZ + 8 + rnd() * 8), 28 + rnd() * 14, ['#f7b7d0', '#ffcf4a', '#b79cf2', '#fff2d6', '#f77f8e'][i % 5], { R: 6 + rnd() * 3, petals: 11, seed: i + 3 }); }

  const afkSpawns = K.afkBox(70);
  const { group, padRings } = K.finalize(scene);
  O.build(group);
  const pal = ['#86b548', '#6f9f3a', '#9cc95a', '#5f8f33'];
  const wind = plantGrass(group, opts.lite ? 5200 : 9000, (r) => {
    const x = (r() * 2 - 1) * (IX - 0.5), z = (r() * 2 - 1) * (IZ - 0.5);
    if (Math.hypot(Math.abs(x) - 67, z) < 13.4 || (Math.abs(x) > 55 && Math.abs(x) < 57 && Math.abs(z) < 21) || (Math.abs(x) > 73 && Math.abs(z) < 13)) return null;
    if (Math.abs(z) < 2.8 && Math.abs(x) < 55) return null;
    for (const [a, b, q] of solid) if ((x - a) ** 2 + (z - b) ** 2 < q * q) return null;
    const edge = Math.max(0, (Math.abs(z) - 38) / 14);
    return [x, 0, z, 0.42 + r() * 0.45 + edge * r() * 1.3, pal[Math.floor(r() * 4)]];
  });

  const spawns = mirrorList([[-64, 0, -10], [-64, 0, 10], [-47, 0, -30], [-38, 4.4, -32], [-20, 0, -38], [-44, 0, 23], [-44, 3.6, 25], [-38, 0, 37], [-9, 0, 45], [-60, 0, 31], [-20, 0, -14], [-64, 0, -34]]);
  const teamA = [[-70, 0, -6], [-70, 0, 6], [-67, 0, -10], [-67, 0, 10], [-63, 0, -3], [-63, 0, 4], [-75.5, 2.4, 0], [-75.5, 2.4, 5], [-75.5, 2.4, -5], [-60, 0, 13], [-60, 0, -13]];
  const twin = (z) => ({ ...z, pos: tp(2, z.pos) });
  const nav = opts.nav === false ? null : autoNav(world, { minX: -IX + 1.5, maxX: IX - 1.5, minZ: -IZ + 1.5, maxZ: IZ - 1.5, maxY: 12, root: [-70, 0, 6], stairs: STAIR_LOG });
  return {
    group, padRings, spawns, teamSpawns: { A: teamA, B: teamA.map(p => tp(2, p)) }, flags: { A: [-40.5, 0, 7.5], B: [40.5, 0, -7.5] }, afkSpawns, nav,
    bounds: { minY: -15 }, mmBounds: { minX: -IX, maxX: IX, minZ: -IZ, maxZ: IZ }, mmGround: '#b9cf8b',
    zones: [
      { id: 'A', name: 'WEST GROVE', pos: [-31, 0, -28], r: 8.5, h: 9 }, { id: 'B', name: 'WEST POND', pos: [-21, 0, 34], r: 8.5, h: 6 },
      { id: 'C', name: 'THE STUMP', pos: [0, 0, 0], r: 9.5, h: 10 },
      { id: 'D', name: 'EAST POND', pos: [21, 0, -34], r: 8.5, h: 6 }, { id: 'E', name: 'EAST GROVE', pos: [31, 0, 28], r: 8.5, h: 9 },
    ],
    zips: [{ a: [-22, 6.4, -24], b: [-3.5, H, -8.2] }, { a: [22, 6.4, 24], b: [3.5, H, 8.2] }, { a: [-43.5, FLOOR, 20.5], b: [-26.5, 2.65, 34.3], hang: 0.8 }, { a: [43.5, FLOOR, -20.5], b: [26.5, 2.65, -34.3], hang: 0.8 }],
    puffs: mirrorList([[-43, 0, -11], [-20, 0, -24], [-34.5, 0, 29], [-11, 0, 13.5], [-53.5, 0, 9], [-14, 0, -46], [-36, 0, 3.6]]).map(pos => ({ pos, look: 'puff' })),
    jets: [[-33, 0, 12], [33, 0, -12], [0, 0, 34], [0, 0, -34]],
    pickups: [{ kind: 'amp', pos: [0, 0, 0] }, ...[{ kind: 'nectar', pos: [-28, 0, 0] }, { kind: 'nectar', pos: [-25, 0, -29.5] }, { kind: 'nectar', pos: [-41, 0, 26] }, { kind: 'kit', pos: [-10, 4.4, -33] }, { kind: 'kit', pos: [-21, 2.65, 34.3] }].flatMap(q => [q, twin(q)])],
    toys: { kinds: ['acorn', 'berry', 'cap'], spots: mirrorList([[-30, 1, 9], [-52, 1, -12], [-14, 1, -14], [-13, 1, 22], [-46, 1, 12], [-40, 1, -24], [-22, 1, 24], [-58, 1, 34], [-30, 2, -32], [-60, 1, -20]]) },
    tick: (t) => { wind.value = t; },
    env: { ambient: 'pollen', dust: '#a9a267', cloud: '#ffffff', top: '#3f97e0', mid: '#bfe6f2', bot: '#eaf4d4', fog: '#cfe8dc', fogNear: 70, fogFar: 260, hemiSky: '#e4f4ff', hemiGround: '#a3ad6a', hemiI: 1.45, sun: '#ffeec2', sunI: 2.9 },
    preview: { radius: 62, height: 21, look: 2 },
  };
}
const FLOOR = 3.6;
