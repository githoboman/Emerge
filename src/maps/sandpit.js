// THE SANDPIT: a whole playground sandpit, seen from four centimetres up. 120 x 120 m.
// Built for Battle Royale: a big sandcastle in the middle (the high ground), four smaller forts, upturned
// buckets, a dump truck, a rubber ball and sand walls for cover, and loot crates everywhere. 180 degree
// symmetry, so free-for-all and team fights are fair on it too. The wooden frame keeps everyone in.
import { createKit, mirrorList, tp, STAIR_LOG } from '../mapkit.js';
import { createOrganics, plantGrass, lathe, GEO } from '../organics.js';
import { autoNav } from '../autonav.js';

export const info = { id: 'sandpit', name: 'THE SANDPIT', blurb: 'A playground sandpit. Loot up, beat the storm, be the last one standing.', size: 'HUGE', tags: ['BATTLE ROYALE', 'SANDCASTLES', 'LOOT CRATES'] };

// walkways sit high enough (2.9) that the bigger characters walk under them without their heads going through
const IX = 60, IZ = 60, WALL = 4.0, RAMP = 2.9;

export function build(world, scene, opts = {}) {
  const K = createKit(world), { B, wall, stairs } = K;
  const O = createOrganics(K, world), { put, cylCol } = O;
  const solid = [];                                     // circles the grass keeps out of
  const at = (rot, x, z) => { const q = tp(rot, [x, 0, z]); return [q[0], q[2]]; };

  // ---- ground and the wooden frame
  B.rot = 0;
  B.box([-IX - 2, -1, -IZ - 2], [IX + 2, 0, IZ + 2], 'sand');
  K.perimeter(IX, IZ, 30, 'plankM', 1.6);
  for (const s of [-1, 1]) {                            // the frame's thick top rails
    B.visual([-IX - 1.6, 1.6, s > 0 ? IZ : -IZ - 1.6], [IX + 1.6, 1.9, s > 0 ? IZ + 1.6 : -IZ], 'plankM');
    B.visual([s > 0 ? IX : -IX - 1.6, 1.6, -IZ], [s > 0 ? IX + 1.6 : -IX, 1.9, IZ], 'plankM');
  }

  // ---- a sandcastle fort: walls with a gate on each side, a walkway inside the walls, towers on the corners
  function fort(rot, cx, cz, half, towerH, gates = [1, 1, 1, 1]) {
    B.rot = rot;
    const x0 = cx - half, x1 = cx + half, z0 = cz - half, z1 = cz + half, T = 1, G = 1.6;
    const gate = (c) => [[c - G, c + G, 0, 2.8]];
    wall('x', z0, z0 + T, x0, x1, 0, WALL, gates[0] ? gate(cx) : [], 'sandstone', null);
    wall('x', z1 - T, z1, x0, x1, 0, WALL, gates[1] ? gate(cx) : [], 'sandstone', null);
    wall('z', x0, x0 + T, z0 + T, z1 - T, 0, WALL, gates[2] ? gate(cz) : [], 'sandstone', null);
    wall('z', x1 - T, x1, z0 + T, z1 - T, 0, WALL, gates[3] ? gate(cz) : [], 'sandstone', null);
    // walkway round the inside, at a height you can see (and shoot) over the wall from
    const w = 1.7;
    B.box([x0 + T, RAMP - 0.25, z0 + T], [x1 - T, RAMP, z0 + T + w], 'sandstoneDark');
    B.box([x0 + T, RAMP - 0.25, z1 - T - w], [x1 - T, RAMP, z1 - T], 'sandstoneDark');
    B.box([x0 + T, RAMP - 0.25, z0 + T + w], [x0 + T + w, RAMP, z1 - T - w], 'sandstoneDark');
    B.box([x1 - T - w, RAMP - 0.25, z0 + T + w], [x1 - T, RAMP, z1 - T - w], 'sandstoneDark');
    // steps up to the walkway, against the north and south walls
    stairs(cx + 3.2, z0 + T + w, 1.5, '+z', 8, RAMP / 8, 0.42, 0, 'sandstoneDark');
    stairs(cx - 4.7, z1 - T - w, 1.5, '-z', 8, RAMP / 8, 0.42, 0, 'sandstoneDark');
    // crenellations along the top
    for (let s = x0 + 0.5; s < x1 - 0.6; s += 2.2) for (const z of [z0, z1 - T]) B.visual([s, WALL, z], [s + 1.1, WALL + 0.7, z + T], 'sandstone');
    for (let s = z0 + 1.5; s < z1 - 1.6; s += 2.2) for (const x of [x0, x1 - T]) B.visual([x, WALL, s], [x + T, WALL + 0.7, s + 1.1], 'sandstone');
    // round towers on the corners (bucket-moulded, so a little ridged)
    for (const [tx, tz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      const [wx, wz] = at(rot, tx, tz);
      put(lathe([[2.3, 0], [2.1, towerH * 0.3], [2.25, towerH * 0.32], [2.0, towerH * 0.65], [2.15, towerH * 0.67], [1.9, towerH], [0.01, towerH]], 22), '#d9b578', { p: [wx, 0, wz], top: '#ecd2a0', shade: 0.35 });
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; put(GEO.box, '#d9b578', { p: [wx + Math.cos(a) * 1.6, towerH + 0.35, wz + Math.sin(a) * 1.6], s: [0.8, 0.7, 0.8], r: [0, -a, 0] }); }
      cylCol(wx, wz, 2.1, 0, towerH, 'sandstone'); solid.push([wx, wz, 2.8]);
    }
    const [mx, mz] = at(rot, cx, cz); solid.push([mx, mz, half + 1]);
    B.rot = 0;
  }

  // ---- the big castle in the middle: a keep you reach with a jump pad, and the widest walls on the map
  fort(0, 0, 0, 13, 6.8);
  B.box([-3.4, 0, -3.4], [3.4, 5.2, 3.4], 'sandstoneDark');                       // the keep
  for (let s = -3.4; s < 3.2; s += 1.7) for (const z of [-3.4, 3.0]) B.box([s, 5.2, z], [s + 0.85, 6.1, z + 0.4], 'sandstone');
  for (let s = -3.0; s < 2.8; s += 1.7) for (const x of [-3.4, 3.0]) B.box([x, 5.2, s], [x + 0.4, 6.1, s + 0.85], 'sandstone');
  B.visual([-0.6, 0, 3.4], [0.6, 2.4, 3.45], 'dark'); B.visual([-0.6, 0, -3.45], [0.6, 2.4, -3.4], 'dark');   // painted doors
  put(GEO.cyl, '#e8e1d0', { p: [0, 7.6, 0], s: [0.07, 3, 0.07] });                                           // lolly-stick flagpole
  put(GEO.box, '#ff5a5f', { p: [0.75, 8.6, 0], s: [1.4, 0.9, 0.05] });
  K.pad([-0.9, 0, -7.6], [0.9, 0.35, -5.8], [0, 15.8, 3.0]);
  K.pad([-0.9, 0, 5.8], [0.9, 0.35, 7.6], [0, 15.8, -3.0]);

  // ---- everything else, once for each half (the second copy turned 180 degrees)
  for (const rot of [0, 2]) {
    fort(rot, -32, -30, 8, 5.4, [1, 1, 1, 1]);
    fort(rot, 33, -34, 7, 5.0, [1, 1, 1, 0]);
    B.rot = rot;
    // upturned buckets: big round cover
    for (const [x, z, r, h, c] of [[-8, -42, 3.2, 6.2, '#e94b3c'], [-50, -6, 2.6, 5.2, '#2f8fe0'], [14, -20, 2.2, 4.4, '#ffd23f'], [48, -12, 2.8, 5.6, '#3fbf6a'], [-18, -14, 2.0, 3.8, '#ff8a3d']]) {
      const [wx, wz] = at(rot, x, z);
      put(lathe([[r, 0], [r * 1.02, 0.25], [r * 0.82, h * 0.96], [r * 0.84, h], [0.01, h]], 26), c, { p: [wx, 0, wz], kind: 'gloss', shade: 0.25 });
      put(GEO.tor, c, { p: [wx, h * 0.55, wz], r: [Math.PI / 2, 0, 0], s: [r * 0.93, r * 0.93, 0.6], kind: 'gloss' });
      cylCol(wx, wz, r * 0.9, 0, h, 'plastic'); solid.push([wx, wz, r + 0.6]);
    }
    // the dump truck, its bed open at the back: climb in for cover
    B.box([-14, 0.5, 18], [-9.4, 0.8, 21], 'truckRed');
    B.box([-14, 0.8, 18], [-13.8, 2.3, 21], 'truckRed'); B.box([-14, 0.8, 18], [-9.4, 2.3, 18.2], 'truckRed'); B.box([-14, 0.8, 20.8], [-9.4, 2.3, 21], 'truckRed');
    B.box([-9.4, 0.5, 18.2], [-7.2, 2.9, 20.8], 'carYellow'); B.visual([-7.25, 1.7, 18.5], [-7.18, 2.6, 20.5], 'glass');
    for (const x of [-12.6, -8.3]) for (const z of [17.8, 21.2]) { const [wx, wz] = at(rot, x, z); put(GEO.cyl, '#2a2d33', { p: [wx, 0.6, wz], s: [0.6, 0.45, 0.6], r: [Math.PI / 2, 0, 0] }); }
    { const [wx, wz] = at(rot, -11, 19.5); solid.push([wx, wz, 4.5]); }
    // a spade lying in the sand, and a rake
    B.box([24, 0, 8], [27.5, 0.35, 11], 'carBlue'); B.box([27.5, 0.1, 9.2], [36, 0.45, 9.8], 'carBlue');
    B.box([-44, 0, 24], [-36, 0.3, 24.6], 'carYellow'); for (let x = -43.6; x < -36; x += 1.1) B.box([x, 0, 24.6], [x + 0.3, 0.5, 25.6], 'carYellow');
    // sand walls: low cover across the open sand
    for (const [a, b] of [[[-26, -50], [-18, -49]], [[2, -52], [4, -44]], [[-50, -26], [-49, -18]], [[18, -2], [19, 6]], [[-4, -22], [4, -21]], [[40, -24], [46, -23]], [[-36, -10], [-28, -9]], [[50, 30], [51, 38]]])
      B.box([a[0], 0, a[1]], [b[0], 1.2, b[1]], 'sandstone');
    // a puddle with a toy boat in it
    { const [wx, wz] = at(rot, 40, 10); put(GEO.cyl, '#2f93b5', { p: [wx, 0.03, wz], s: [6.5, 0.04, 4.2], kind: 'gloss', shade: 0 }); }
    B.box([38, 0, 9], [42.5, 0.9, 11], 'buoy'); B.box([39.5, 0.9, 9.4], [41.2, 2.0, 10.6], 'white');
    { const [wx, wz] = at(rot, 41, 10); put(GEO.cyl, '#8a6a4a', { p: [wx, 3.1, wz], s: [0.06, 2.4, 0.06] }); put(GEO.cone, '#f6f3ec', { p: [wx + 0.6, 3.2, wz], s: [0.7, 1.8, 0.08] }); }
    // shells, pebbles and a lost marble
    for (const [x, z, s, c] of [[-24, -38, 1.1, '#f6d8c4'], [10, -36, 0.8, '#f3c7d6'], [-40, 10, 1.3, '#efe3cc'], [30, -50, 0.9, '#f6d8c4'], [52, -40, 1.0, '#e8d2b8']]) {
      const [wx, wz] = at(rot, x, z); put(GEO.half, c, { p: [wx, 0, wz], s: [s * 1.3, s * 0.7, s], kind: 'gloss' });
    }
    { const [wx, wz] = at(rot, 6, -30); put(GEO.sph, '#4fa8ff', { p: [wx, 0.9, wz], s: 0.9, kind: 'gloss', shade: 0 }); }
    B.rot = 0;
  }
  // the rubber ball, rolled into one corner
  put(GEO.sph, '#ff4f6d', { p: [22, 2.6, -10], s: 2.6, kind: 'gloss', shade: 0.2 }); put(GEO.tor, '#ffd23f', { p: [22, 2.6, -10], s: [2.62, 2.62, 0.5], r: [0.3, 0.6, 0], kind: 'gloss' });
  cylCol(22, -10, 2.2, 0, 4.6, 'plastic'); solid.push([22, -10, 3]);
  put(GEO.sph, '#3ec1ff', { p: [-22, 2.6, 10], s: 2.6, kind: 'gloss', shade: 0.2 }); put(GEO.tor, '#ffffff', { p: [-22, 2.6, 10], s: [2.62, 2.62, 0.5], r: [0.3, 0.6, 0], kind: 'gloss' });
  cylCol(-22, 10, 2.2, 0, 4.6, 'plastic'); solid.push([-22, 10, 3]);

  // ---- outside the frame: the playground, giant and far off
  B.visual([-200, -1.5, -200], [200, -0.06, 200], 'lawn');
  for (const s of [-1, 1]) {                                            // swing frame and slide
    B.visual([s * 92 - 1, -0.06, -30], [s * 92 + 1, 44, -28], 'carBlue'); B.visual([s * 92 - 1, -0.06, 28], [s * 92 + 1, 44, 30], 'carBlue');
    B.visual([s * 92 - 1, 43, -30], [s * 92 + 1, 46, 30], 'carBlue');
    B.visual([-30, -0.06, s * 96 - 1], [30, 2, s * 96 + 1], 'carYellow');
  }
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, d = 120 + (i % 3) * 14; put(GEO.sphLo, i % 2 ? '#4b8f3a' : '#3f7d33', { p: [Math.cos(a) * d, 18, Math.sin(a) * d], s: [16, 22, 16], shade: 0.4 }); put(GEO.cyl, '#6b4a2e', { p: [Math.cos(a) * d, 4, Math.sin(a) * d], s: [2.4, 10, 2.4] }); }

  const afkSpawns = K.afkBox(60);
  const { group, padRings } = K.finalize(scene, { hill: '#86ad6f' });
  O.build(group);
  const pal = ['#86b548', '#6f9f3a', '#9cc95a'];
  const wind = plantGrass(group, opts.lite ? 1400 : 2600, (r) => {
    // a lawn ring outside the frame, and a few tufts that crept in round the edges
    const x = (r() * 2 - 1) * (IX + 22), z = (r() * 2 - 1) * (IZ + 22), m = Math.max(Math.abs(x), Math.abs(z));
    if (m < IX + 2.5 && m > IX - 6) { if (r() > 0.25) return null; }
    else if (m <= IX - 6) return null;
    for (const [a, b, q] of solid) if ((x - a) ** 2 + (z - b) ** 2 < q * q) return null;
    return [x, m > IX ? -0.06 : 0, z, 0.5 + r() * 0.5, pal[Math.floor(r() * 3)]];
  });

  // spawns: a ring round the sand, so a royale starts spread out
  const ring = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI + 0.13; ring.push([Math.cos(a) * 48, 0, -Math.abs(Math.sin(a)) * 46 - 3]); }
  const spawns = mirrorList([...ring, [-32, 0, -30], [33, 0, -34], [-8, 0, -30], [0, 0, -18]]);
  const teamA = [[-20, 0, -54], [-12, 0, -54], [-4, 0, -54], [4, 0, -54], [12, 0, -54], [20, 0, -54], [-28, 0, -52], [28, 0, -52]];
  const nav = opts.nav === false ? null : autoNav(world, { minX: -IX + 1.5, maxX: IX - 1.5, minZ: -IZ + 1.5, maxZ: IZ - 1.5, maxY: 8, root: [0, 0, -50], stairs: STAIR_LOG });

  // loot crates (Battle Royale only), health, gear
  const crates = mirrorList([[-32, 0, -30], [33, 0, -34], [0, 0, -9], [-8, 0, -46], [-46, 0, -8], [14, 0, -26], [40, 0, -20], [-22, 0, -48], [24, 0, -6], [-14, 0, -22], [48, 0, -46], [-52, 0, -44], [-4, RAMP, -10.4], [-11, 0, 15]]);
  return {
    group, padRings, spawns, teamSpawns: { A: teamA, B: teamA.map(p => tp(2, p)) }, flags: { A: [-2, 0, -52], B: [2, 0, 52] }, afkSpawns, nav,
    bounds: { minY: -15 }, mmBounds: { minX: -IX, maxX: IX, minZ: -IZ, maxZ: IZ }, mmGround: '#ead9b4',
    jets: [[-40, 0, -40], [40, 0, 40], [44, 0, -44], [-44, 0, 44]],
    pickups: [
      { kind: 'amp', pos: [0, 5.2, 0] },
      ...mirrorList([[-26, 0, -20], [18, 0, -40], [-50, 0, 20]]).map(pos => ({ kind: 'nectar', pos })),
      ...mirrorList([[-38, 0, -2], [8, 0, -56]]).map(pos => ({ kind: 'kit', pos })),
      ...crates.map(pos => ({ kind: 'crate', pos })),
    ],
    // the storm: starts outside the frame, closes in five steps to a point; dps is per step
    storm: { c: [0, 0], r: 88, steps: [{ wait: 50, shrink: 40, r: 56 }, { wait: 40, shrink: 35, r: 34 }, { wait: 35, shrink: 30, r: 18 }, { wait: 30, shrink: 25, r: 8 }, { wait: 20, shrink: 25, r: 0 }], dps: [1, 2, 4, 7, 12] },
    tick: (t) => { wind.value = t; },
    env: { ambient: 'pollen', dust: '#d8c08e', cloud: '#ffffff', top: '#3f97e0', mid: '#bfe6f2', bot: '#f4ecd4', fog: '#e8e2cc', fogNear: 70, fogFar: 260, hemiSky: '#e4f4ff', hemiGround: '#c9b07a', hemiI: 1.4, sun: '#fff0cc', sunI: 2.9 },
    preview: { radius: 58, height: 24, look: 2 },
  };
}
