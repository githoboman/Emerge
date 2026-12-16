// LIGHTS OUT: a study desk long after bedtime. 128 x 84 m of keyboard, matchboxes, dominoes and a
// chess game nobody finished. 180 degree symmetric.
import * as THREE from 'three';
import { createKit, mirrorList, tp, STAIR_LOG } from '../mapkit.js';
import { createOrganics, lathe, rngOf, GEO } from '../organics.js';
import { autoNav } from '../autonav.js';

export const info = { id: 'desk', name: 'LIGHTS OUT', blurb: 'A cluttered study desk, long after bedtime.', size: 'LARGE', tags: ['CHESSBOARD', 'KEYBOARD', 'FIRECRACKERS'] };

const IX = 64, IZ = 42, BOOKS = ['bookR', 'bookB', 'bookG', 'bookY', 'bookP'];

export function build(world, scene, opts = {}) {
  const K = createKit(world), { B, wall, stairs } = K;
  const O = createOrganics(K, world), { put, P, cylCol } = O;

  // a closed book lying flat: coloured covers, paper block, spine on one side
  function book(x0, z0, w, d, y, h, mat, spine = 'z') {
    B.collider([x0, y, z0], [x0 + w, y + h, z0 + d], undefined, 'paper');
    const c = Math.min(0.14, h * 0.2);
    B.visual([x0, y, z0], [x0 + w, y + c, z0 + d], mat); B.visual([x0, y + h - c, z0], [x0 + w, y + h, z0 + d], mat);
    B.visual([x0 + 0.2, y + c, z0 + 0.2], [x0 + w - 0.2, y + h - c, z0 + d - 0.2], 'paper');
    if (spine === 'z') B.visual([x0, y + c, z0], [x0 + w, y + h - c, z0 + 0.25], mat); else B.visual([x0, y + c, z0], [x0 + 0.25, y + h - c, z0 + d], mat);
  }
  function pencil(x0, x1, z, color) {
    const L = x1 - x0, g = () => new THREE.CylinderGeometry(0.62, 0.62, 1, 6), o = { r: [0, 0, Math.PI / 2], shade: 0.2, kind: 'gloss' };
    put(g(), color, { p: [(x0 + x1) / 2, 0.56, z], s: [1, L, 1], ...o });
    put(new THREE.CylinderGeometry(0.16, 0.62, 1.3, 6), '#e8c79a', { p: [x1 + 0.65, 0.56, z], r: [0, 0, -Math.PI / 2], shade: 0 }); put(GEO.cone, '#2a2a2e', { p: [x1 + 1.45, 0.56, z], s: [0.17, 0.36, 0.17], r: [0, 0, -Math.PI / 2] });
    put(GEO.cyl, '#c9ced6', { p: [x0 - 0.35, 0.56, z], s: [0.66, 0.7, 0.66], ...o }); put(GEO.cyl, '#f08f9c', { p: [x0 - 1, 0.56, z], s: [0.6, 0.7, 0.6], ...o });
    B.collider([x0 - 1.3, 0, z - 0.55], [x1 + 1, 1.1, z + 0.55], undefined, 'wood');
  }
  // chess pieces: lathe profile + simple crown
  function piece(x, z, kind, dark) {
    const c = dark ? '#4a3028' : '#eeddbb', t = dark ? '#7a5244' : '#fff6e2', y = 0.4;
    const prof = { pawn: [[1.15, 0], [1.2, 0.3], [0.9, 0.5], [0.5, 1.1], [0.42, 1.9], [0.78, 2.05], [0.3, 2.2]], rook: [[1.35, 0], [1.4, 0.4], [1.05, 0.7], [0.85, 1.4], [0.8, 3.1], [1.15, 3.5], [1.2, 4.5], [0.85, 4.5], [0.85, 4.1], [0.01, 4.1]], bishop: [[1.3, 0], [1.35, 0.4], [0.95, 0.7], [0.5, 1.6], [0.45, 3], [0.9, 3.2], [0.45, 3.4], [0.8, 4.1], [0.65, 4.8], [0.08, 5.5]], king: [[1.45, 0], [1.5, 0.45], [1.1, 0.8], [0.62, 2], [0.55, 4], [1.05, 4.25], [0.6, 4.5], [1.1, 5.8], [0.7, 6.1], [0.01, 6.2]] }[kind];
    put(lathe(prof, 24), c, { p: [x, y, z], kind: 'gloss', top: t, shade: 0.35 });
    if (kind === 'pawn') put(GEO.sph, t, { p: [x, y + 2.7, z], s: 0.66, kind: 'gloss' });
    if (kind === 'bishop') put(GEO.sphLo, t, { p: [x, y + 5.6, z], s: 0.2, kind: 'gloss' });
    if (kind === 'king') { put(GEO.box, t, { p: [x, y + 6.8, z], s: [0.22, 1.3, 0.22], kind: 'gloss' }); put(GEO.box, t, { p: [x, y + 6.95, z], s: [0.85, 0.22, 0.22], kind: 'gloss' }); }
    cylCol(x, z, kind === 'pawn' ? 0.85 : 1.1, y, y + { pawn: 3.2, rook: 4.5, bishop: 5, king: 6 }[kind], dark ? 'ebony' : 'ivory');
  }

  function side(rot) {
    B.rot = rot; const A = rot === 0, team = A ? 'bookR' : 'bookB', rnd = rngOf(A ? 3 : 4);
    // ---------------- home: shoebox with the lid off ----------------
    B.visual([-64, 0, -15], [-47, 0.03, 15], 'card');
    wall('z', -47.5, -47, -15, 15, 0, 4.6, [[-3.2, 3.2, 0, 3.5], [-12, -8.6, 0, 3], [8.6, 12, 0, 3], [-7.2, -4.8, 1.1, 2.3], [4.8, 7.2, 1.1, 2.3]], 'card', null);
    wall('x', -15, -14.5, -64, -47, 0, 4.6, [[-56, -52, 0, 3.2]], 'card', null); wall('x', 14.5, 15, -64, -47, 0, 4.6, [[-56, -52, 0, 3.2]], 'card', null);
    B.visual([-46.98, 3.7, -15], [-46.94, 4.3, 15], A ? 'paintA' : 'paintB');
    book(-64, -7, 5, 14, 0, 1.2, team, 'x'); book(-64, -6, 4.2, 12, 1.2, 1.0, 'bookY', 'x');
    stairs(-63.6, 9.4, 2.6, '-z', 5, 0.44, 0.5, 0, 'card'); B.box([-63.6, 0, 5.9], [-61, 2.2, 6.95], 'card'); stairs(-63.6, -9.4, 2.6, '+z', 5, 0.44, 0.5, 0, 'card'); B.box([-63.6, 0, -6.95], [-61, 2.2, -5.9], 'card');
    P.die(-51, 12.2, 1, 0.3); P.coins(-50.5, -12.6, 4);

    // ---------------- mid: dominoes + pencils ----------------
    [[-41, -6.5, 'z', 6, 3], [-39.6, -2.6, 'z', 5, 2], [-39.6, 2.6, 'z', 4, 4], [-41, 6.5, 'z', 1, 5], [-30, 0, 'z', 6, 6], [-24, -7, 'x', 2, 3], [-24, 7, 'x', 5, 4]].forEach(q => P.domino(...q));
    B.box([-36.2, 0, -5.4], [-31.8, 0.48, -3.2], 'domino'); B.visual([-34.05, 0.48, -5.2], [-33.95, 0.5, -3.4], 'ivory');
    pencil(-35, -24, 12, '#f0b72f'); pencil(-34, -23, -12.4, '#d8433c');
    P.spool(-19.5, 12.6, A ? '#e0457b' : '#3aa7c9'); P.marble(-18.6, -11.6, 1.5, A ? '#ff8a4c' : '#4ca8ff');
    P.coins(-33, 5.6, 3); P.coins(-20.5, 4.4, 5);

    // ---------------- keyboard ----------------
    B.box([-46, 0, -38], [-9, 0.4, -20], 'plastic');
    const kw = 2.6, n = 13;
    for (let r = 0; r < 6; r++) for (let i = 0; i < n; i++) {
      if (r === 5 && i > 3 && i < 9) { if (i === 4) { const x = -45 + 4 * 2.76; B.box([x, 0.4, -37.4 + r * 2.9], [x + 2.76 * 5 - 0.2, 0.82, -37.4 + r * 2.9 + kw], 'keycap'); } continue; }
      const x = -45 + i * 2.76, z = -37.4 + r * 2.9, tall = rnd() < 0.13, h = tall ? 1.65 : 0.8 + (rnd() < 0.3 ? -0.18 : 0);
      B.box([x, 0.4, z], [x + kw, h, z + kw], tall ? (rnd() < 0.5 ? team : 'bookG') : 'keycap');
      B.visual([x + 0.4, h, z + 0.4], [x + 0.62, h + 0.015, z + 1.2 + rnd() * 0.5], 'plastic'); if (rnd() < 0.6) B.visual([x + 0.4, h, z + 0.4], [x + 1.2, h + 0.015, z + 0.62], 'plastic');
    }
    B.visual([-46.05, 0.12, -38.05], [-8.95, 0.24, -19.95], 'keyglow');
    P.domino(-27, -28.6, 'x', 3, 3, 0.8); book(-8, -38.5, 7, 9, 0, 1.3, 'bookG'); book(-7, -38, 5.6, 7, 1.3, 1.2, 'bookP'); stairs(-4.6, -25.8, 2.6, '-z', 6, 0.417, 0.6, 0, 'card');
    B.box([-4.6, 0, -31], [-2, 2.5, -29.4], 'card');
    P.bouncer(-48.5, -31, [-43, 1.7, -36], { color: '#ffb03a', lift: 2.5 });

    // ---------------- matchbox town ----------------
    P.matchbox(-45, 21, 6.5, 4, 2.9); P.matchbox(-34.5, 18.5, 4, 6, 2.2, team); P.matchbox(-24, 33.5, 7, 4.2, 3.4, 'bookG');
    // hollow box: walk-through tray with a roof you can stand on
    wall('x', 28, 28.35, -42, -31, 0, 3.0, [[-38.5, -35.5, 0, 2.6]], 'card', null); wall('x', 35.65, 36, -42, -31, 0, 3.0, [[-38.5, -35.5, 0, 2.6], [-34.5, -32.5, 1.1, 2.2]], 'card', null);
    wall('z', -42, -41.65, 28.35, 35.65, 0, 3.0, [[30.5, 33.5, 0, 2.6]], 'card', null); wall('z', -31.35, -31, 28.35, 35.65, 0, 3.0, [[30.5, 33.5, 0, 2.6]], 'card', null);
    B.box([-42.1, 3.0, 27.9], [-30.9, 3.2, 36.1], team); B.visual([-40, 3.2, 29.6], [-33, 3.22, 34.4], 'ivory');
    stairs(-50.0, 33.6, 2.4, '+x', 8, 0.4, 0.75, 0, 'paper'); B.box([-44, 0, 33.6], [-42.1, 3.2, 36], 'paper');
    B.box([-33, 3.2, 28], [-31, 4.2, 28.4], 'card'); B.box([-41.8, 3.2, 28], [-39, 4.2, 28.4], 'card');
    // ruler bridge to a stack of books
    B.box([-30.9, 2.95, 31], [-15, 3.2, 33.2], 'stick'); for (let x = -30; x < -15; x += 0.8) B.visual([x, 3.2, 31], [x + 0.06, 3.21, 31.5 + (Math.round((x + 30) / 0.8) % 5 ? 0 : 0.4)], 'plastic');
    book(-15, 27.5, 8, 9.6, 0, 1.2, 'bookB'); book(-15, 28, 7, 8.4, 1.2, 1.1, 'bookY', 'x'); book(-15, 28.6, 6.4, 7, 2.3, 0.9, 'bookR');
    stairs(-5, 30.5, 3, '-x', 8, 0.4, 0.425, 0, 'paper');
    P.die(-26.6, 22.5, 1.2, 0.5); P.die(-29, 24.6, 0.9, 1.1); P.coins(-18, 22, 6); P.spool(-49, 24, '#f0bd3c'); P.coins(-52, 30, 3);
    P.candle(-56, 24, 6, 1.4); P.candle(-53.6, 21.6, 3.6, 1.1); P.candle(-11, -15.5, 4.6, 1.1); P.candle(-55, -24, 5, 1.3);
    P.marble(-57, 34, 2.2, '#58c98a'); P.domino(-52, -34, 'x', 1, 6); P.die(-58, -33, 1.3, 0.4);
    P.bouncer(-27.5, 28.2, [-33, 3.2, 30], { color: '#ffb03a' }); P.bouncer(-4.5, 15.5, [-2.6, 3.6, 2.6], { color: '#ffb03a', lift: 2.2 });
    // chess pieces on this side
    piece(-10.5, -10.5, 'rook', !A); piece(-10.5, -4.5, 'bishop', !A); piece(-10.5, 10.5, 'rook', !A); piece(-7.5, 7.5, 'pawn', !A); piece(-7.5, -7.5, 'pawn', !A); piece(-13.2 + 2.7, 4.5, 'king', !A); piece(-1.5, -10.5, 'pawn', A);
  }

  B.rot = 0;
  B.box([-IX - 2, -1, -IZ - 2], [IX + 2, 0, IZ + 2], 'desk'); B.visual([-100, -2.4, -62], [100, -0.1, 62], 'desk');
  K.perimeter(IX, IZ, 45, 'bookP', 7);
  side(0); side(2);

  // ---------------- chessboard + the book tower in the middle ----------------
  B.rot = 0;
  B.box([-12.6, 0, -12.6], [12.6, 0.36, 12.6], 'ebony'); B.collider([-12, 0.36, -12], [12, 0.4, 12], undefined, 'ivory');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) B.visual([-12 + i * 3, 0.36, -12 + j * 3], [-9 + i * 3, 0.4, -9 + j * 3], (i + j) % 2 ? 'ivory' : 'bookG');
  // two-storey folly of books with an open middle
  for (const rot of [0, 2]) {
    B.rot = rot;
    B.box([-5, 0.4, -5], [-2, 3.3, -3.6], 'bookB'); B.box([-5, 0.4, -3.6], [-3.6, 3.3, -2], 'bookY'); B.box([2, 0.4, -5], [5, 3.3, -3.6], 'bookR'); B.box([3.6, 0.4, -3.6], [5, 3.3, -2], 'bookP');
    B.box([-5.2, 3.3, -5.2], [5.2, 3.6, 0], 'bookG');
    stairs(-5.0, -11.6 + 0.4, 2.8, '+z', 8, 0.4, 0.75, 0.4, 'paper');
    B.box([1.4, 3.6, -5.1], [4.8, 4.6, -4.8], 'paper'); B.box([4.8, 3.6, -5.1], [5.1, 4.6, -1.2], 'paper');
  }
  B.rot = 0; B.box([-0.9, 3.6, -0.9], [0.9, 4.7, 0.9], 'gold');

  // ---------------- walls of books, the lamp, the window ----------------
  const rnd = rngOf(77);
  for (const s of [-1, 1]) {
    for (let x = -IX - 4; x < IX + 4;) { const w = 2.4 + rnd() * 2.6, h = 13 + rnd() * 9, m = BOOKS[Math.floor(rnd() * 5)], z0 = s * (IZ - 0.02), z1 = s * (IZ + 10); B.visual([x, 0, Math.min(z0, z1)], [x + w - 0.08, h, Math.max(z0, z1)], m); for (const y of [2, h - 2.6]) B.visual([x + 0.15, y, s > 0 ? z0 - 0.04 : z0], [x + w - 0.25, y + 0.35, s > 0 ? z0 : z0 + 0.04], 'gold'); x += w; }
    for (let z = -IZ; z < IZ;) { const w = 2.6 + rnd() * 3, h = 9 + rnd() * 5, m = BOOKS[Math.floor(rnd() * 5)], x0 = s * (IX - 0.02), x1 = s * (IX + 9); B.visual([Math.min(x0, x1), 0, z], [Math.max(x0, x1), h, Math.min(IZ, z + w - 0.08)], m); B.visual([s > 0 ? x0 - 0.04 : x0, h - 2, z + 0.2], [s > 0 ? x0 : x0 + 0.04, h - 1.6, Math.min(IZ, z + w - 0.3)], 'gold'); z += w; }
  }
  put(GEO.half, '#d8b04c', { p: [0, 50, -30], s: [20, 15, 20], r: [0.5, 0, 0], kind: 'gloss' }); put(GEO.sph, '#fff2c8', { p: [0, 49, -28], s: 9, kind: 'glow', shade: 0 });
  put(GEO.cyl, '#8a7030', { p: [0, 40, -58], s: [1.3, 80, 1.3], kind: 'gloss' }); put(GEO.cyl, '#8a7030', { p: [0, 66, -46], s: [1.2, 34, 1.2], r: [1.15, 0, 0], kind: 'gloss' });
  // window with a moon, on the far wall
  put(GEO.box, '#1d2b5c', { p: [40, 62, -150], s: [90, 70, 1], kind: 'glow', shade: 0.3, top: '#3c5aa8' }); put(GEO.sph, '#fff6dc', { p: [56, 74, -148], s: [9, 9, 1], kind: 'glow', shade: 0 });
  for (const [x, y, w, h] of [[40, 62, 3, 72], [40, 62, 92, 3], [40, 27, 98, 4], [40, 97, 98, 4], [-6, 62, 4, 74], [86, 62, 4, 74]]) put(GEO.box, '#59402f', { p: [x, y, -147], s: [w, h, 3] });
  for (let i = 0; i < 60; i++) put(GEO.sphLo, '#fff6dc', { p: [-3 + rnd() * 86, 30 + rnd() * 66, -149], s: 0.25 + rnd() * 0.3, kind: 'glow', shade: 0 });
  // mug and globe at the ends
  put(lathe([[13, 0], [14, 2], [14, 27], [15, 28], [13, 28], [12.6, 26], [0.01, 25]], 40), '#d8574a', { p: [-96, -2, 12], kind: 'gloss', shade: 0.45 }); put(GEO.tor, '#d8574a', { p: [-96, 12, -4], r: [0, Math.PI / 2, 0], s: [8, 8, 12], kind: 'gloss' });
  put(GEO.sph, '#2f78b8', { p: [98, 24, -6], s: 19, kind: 'gloss', shade: 0.5 }); for (let i = 0; i < 9; i++) { const a = 2 + rnd() * 2.6, b = (rnd() - 0.5) * 1.8; put(GEO.sphLo, '#6fae5a', { p: [98 + Math.cos(a) * Math.cos(b) * 17, 24 + Math.sin(b) * 17, -6 + Math.sin(a) * Math.cos(b) * 17], s: 3 + rnd() * 4 }); } put(GEO.torThin, '#d8b04c', { p: [98, 24, -6], r: [0, 0.6, 0.3], s: [22, 22, 12], kind: 'gloss' });

  const afkSpawns = K.afkBox(70);
  const { group, padRings } = K.finalize(scene);
  O.build(group);

  const spawns = mirrorList([[-57, 0, -9], [-57, 0, 9], [-44, 0, 12], [-36, 0, 32], [-38, 3.2, 31], [-28, 0.85, -31.5], [-52, 0, -20], [-12, 3.2, 31], [-20, 0, 17], [-15, 0, -18], [-52, 0, 36]]);
  const teamA = [[-56, 0, -8], [-56, 0, 8], [-53, 0, -4], [-53, 0, 4], [-58, 0, -11], [-58, 0, 11], [-62, 2.2, 0], [-62, 2.2, 3.4], [-62, 2.2, -3.4], [-50, 0, 6], [-50, 0, -7]];
  const both = (l) => l.flatMap(q => [q, { ...q, pos: tp(2, q.pos) }]);
  const nav = opts.nav === false ? null : autoNav(world, { minX: -IX + 1.5, maxX: IX - 1.5, minZ: -IZ + 1.5, maxZ: IZ - 1.5, maxY: 12, root: [-56, 0, 8], step: 2.8, stairs: STAIR_LOG });
  return {
    group, padRings, spawns, teamSpawns: { A: teamA, B: teamA.map(p => tp(2, p)) }, flags: { A: [-36.4, 0, 2.8], B: [36.4, 0, -2.8] }, afkSpawns, nav,
    bounds: { minY: -15 }, mmBounds: { minX: -IX, maxX: IX, minZ: -IZ, maxZ: IZ }, mmGround: '#c8a27a',
    zones: [
      { id: 'A', name: 'WEST KEYS', pos: [-27, 0, -29], r: 8, h: 6 }, { id: 'B', name: 'WEST MATCHTOWN', pos: [-33, 0, 30], r: 8, h: 8 },
      { id: 'C', name: 'CHECKMATE', pos: [0, 0, 0], r: 9, h: 10 },
      { id: 'D', name: 'EAST MATCHTOWN', pos: [33, 0, -30], r: 8, h: 8 }, { id: 'E', name: 'EAST KEYS', pos: [27, 0, 29], r: 8, h: 6 },
    ],
    zips: [{ a: [-11, 3.2, 31], b: [0.4, 3.6, 3.2] }, { a: [11, 3.2, -31], b: [-0.4, 3.6, -3.2] }],
    puffs: mirrorList([[-37, 0, -8.5], [-28.5, 0, 14.5], [-22, 0, 27], [-16.5, 0, -16], [-47, 0, 31], [-8, 0.4, 0], [-50, 0, -27]]).map(pos => ({ pos, look: 'cracker' })),
    jets: [[-30, 0, -14], [30, 0, 14], [-8, 0, 22], [8, 0, -22]],
    pickups: [{ kind: 'amp', pos: [0, 0.4, 0] }, ...both([{ kind: 'nectar', pos: [-36.5, 0, 32] }, { kind: 'nectar', pos: [-25, 0, 0] }, { kind: 'nectar', pos: [-36, 0.85, -22] }, { kind: 'kit', pos: [-12, 3.2, 33.5] }, { kind: 'kit', pos: [-4.5, 2.5, -34] }])],
    toys: { kinds: ['marble', 'peg', 'cap'], spots: mirrorList([[-43, 1, -14], [-28, 1, 18], [-16, 1, 8], [-30, 2, -24], [-46, 1, 18], [-20, 1, -16.5], [-25, 1, 28], [-54, 1, -19], [-8, 1.5, -2], [-38, 1, 14]]) },
    env: { ambient: 'motes', dust: '#c9a27a', cloud: '#2a3158', cloudAlpha: 0, top: '#0d1230', mid: '#2a2f5e', bot: '#4a3350', fog: '#39325a', fogNear: 55, fogFar: 250, hemiSky: '#8f9fe8', hemiGround: '#7a4f36', hemiI: 1.7, sun: '#ffd08a', sunI: 3.1, sunDisc: 0 },
    preview: { radius: 52, height: 22, look: 1 },
  };
}
