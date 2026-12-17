// Automatic navigation graph for big maps: samples every walkable surface on a grid, tests real
// walking lines between neighbours (steps up, drops down), adds bouncer flights, and keeps only the
// part of the map that can be reached from the spawns AND walked back from.
import { PLAYER } from './config.js';
import { stepMovement, makeMoveState, emptyInput } from './movement.js';

const R = PLAYER.radius, H = 1.75;

export function autoNav(world, { minX, maxX, minZ, maxZ, maxY = 20, step = 3, root, maxDrop = 9, stairs = [] }) {
  const free = (x, y, z) => !world.overlaps([x - R, y + 0.04, z - R], [x + R, y + H, z + R]);
  const buf = [];
  // highest surface under the footprint that is no higher than `lim`
  const support = (x, z, lim) => {
    let best = -Infinity;
    for (const b of world.query(x - R, z - R, x + R, z + R, buf)) {
      if (b.max[1] > lim || b.max[1] <= best || b.tag === 'invisible') continue;
      if (b.min[0] < x + R - 0.02 && b.max[0] > x - R + 0.02 && b.min[2] < z + R - 0.02 && b.max[2] > z - R + 0.02) best = b.max[1];
    }
    return best;
  };
  const onPad = (x, z, y, g) => { for (const p of world.pads) if (p !== g && x > p.min[0] - R && x < p.max[0] + R && z > p.min[2] - R && z < p.max[2] + R && Math.abs(y - p.min[1]) < 1) return true; return false; };
  // walk a straight line; returns null if blocked, else { y, drop } (drop: biggest fall on the way)
  const walk = (a, b, allowDrop = maxDrop, pad = null) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(d / 0.3));
    let y = a[1], drop = 0;
    for (let i = 1; i <= n; i++) {
      const x = a[0] + dx * i / n, z = a[2] + dz * i / n;
      let s = support(x, z, y + PLAYER.stepHeight);
      if (s > y && !free(x, s, z)) s = support(x, z, s + PLAYER.stepHeight);   // steep stairs: two risers per sample
      if (s === -Infinity || onPad(x, z, s, pad)) return null;
      if (y - s > 0.55) { drop = Math.max(drop, y - s); if (drop > allowDrop) return null; if (!free(x, y, z)) return null; }
      y = s;
      if (!free(x, y, z)) return null;
    }
    return { y, drop };
  };

  const nodes = [], grid = new Map();
  const gk = (i, j) => i * 4096 + j;
  const nx = Math.floor((maxX - minX) / step), nz = Math.floor((maxZ - minZ) / step);
  const ox = (maxX - minX - nx * step) / 2, oz = (maxZ - minZ - nz * step) / 2;
  const tops = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = minX + ox + i * step, z = minZ + oz + j * step;
    tops.length = 0;
    for (const b of world.query(x - 0.05, z - 0.05, x + 0.05, z + 0.05, [])) {
      if (b.tag === 'invisible' || b.max[1] > maxY || x < b.min[0] || x > b.max[0] || z < b.min[2] || z > b.max[2]) continue;
      if (!tops.some(t => Math.abs(t - b.max[1]) < 0.3)) tops.push(b.max[1]);
    }
    const list = [];
    for (const t of tops) {
      const y = support(x, z, t + 0.45);
      if (!free(x, y, z) || onPad(x, z, y) || list.some(k => Math.abs(nodes[k].p[1] - y) < 0.3)) continue;
      list.push(nodes.length); nodes.push({ id: 'g' + nodes.length, p: [x, y, z], links: [], i, j });
    }
    if (list.length) grid.set(gk(i, j), list);
  }
  for (let a = 0; a < nodes.length; a++) {
    const A = nodes[a];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const list = grid.get(gk(A.i + di, A.j + dj)); if (!list) continue;
      const w = walk(A.p, [A.p[0] + di * step, 0, A.p[2] + dj * step]); if (!w) continue;
      const b = list.find(k => Math.abs(nodes[k].p[1] - w.y) < 0.3);
      if (b !== undefined) A.links.push(b);
    }
  }

  let K = 1;   // the map can be stretched across the ground after the graph is built: cells are looked up in the old units
  const near = (p, maxD = 6, dyW = 2.5, test = null) => {
    const ci = Math.round((p[0] / K - minX - ox) / step), cj = Math.round((p[2] / K - minZ - oz) / step), span = Math.ceil(maxD / step);
    let best = -1, bd = Infinity;
    for (let i = ci - span; i <= ci + span; i++) for (let j = cj - span; j <= cj + span; j++) {
      const list = grid.get(gk(i, j)); if (!list) continue;
      for (const k of list) {
        const n = nodes[k]; if (n.dead) continue;
        const d = Math.hypot(n.p[0] - p[0], (n.p[1] - p[1]) * dyW, n.p[2] - p[2]);
        if (d < bd && (!test || test(n))) { bd = d; best = k; }
      }
    }
    return best;
  };

  // stairs can be narrower than the grid: give each one a node at its foot and its head
  for (const s of stairs) {
    const mid = (z) => [(z[0][0] + z[1][0]) / 2, 0, (z[0][2] + z[1][2]) / 2], ids = [];
    for (const z of [s.bottom, s.top]) {
      const p = mid(z); p[1] = support(p[0], p[2], z[0][1] + 0.3);
      if (p[1] === -Infinity || !free(...p)) continue;
      const id = nodes.length; nodes.push({ id: 's' + id, p, links: [], i: -1, j: -1 }); ids.push(id);
      for (let k = 0; k < id; k++) {
        const n = nodes[k]; if (Math.hypot(n.p[0] - p[0], n.p[2] - p[2]) > step * 1.7 || Math.abs(n.p[1] - p[1]) > 3) continue;
        const w = walk(n.p, p), v = walk(p, n.p);
        if (w && Math.abs(w.y - p[1]) < 0.3) n.links.push(id);
        if (v && Math.abs(v.y - n.p[1]) < 0.3) nodes[id].links.push(k);
      }
    }
    if (ids.length === 2) for (const [a, b] of [ids, [ids[1], ids[0]]]) { const w = walk(nodes[a].p, nodes[b].p); if (w && Math.abs(w.y - nodes[b].p[1]) < 0.3) nodes[a].links.push(b); }
  }

  // bouncers: fly one, see where it lands, link ground -> pad -> landing
  world.pads.forEach((pad, i) => {
    const c = [(pad.min[0] + pad.max[0]) / 2, pad.max[1], (pad.min[2] + pad.max[2]) / 2];
    const s = makeMoveState([c[0], c[1] + 0.05, c[2]]), inp = emptyInput();
    let t = 0, left = false;
    for (; t < 720; t++) { stepMovement(s, inp, 1 / 120, world); if (t > 20) left = true; if (left && s.onGround) break; }
    if (t >= 720) return;
    const to = near(s.pos, 6, 3);
    if (to < 0) return;
    const id = nodes.length;
    nodes.push({ id: 'pad' + i, p: c, links: [to], i: -1, j: -1 });
    for (let k = 0; k < id; k++) {
      const n = nodes[k]; if (n.id[0] === 'p') continue;
      if (Math.abs(n.p[1] - pad.min[1]) < 0.6 && Math.hypot(n.p[0] - c[0], n.p[2] - c[2]) < step * 1.5 && walk(n.p, c, 0.6, pad)) n.links.push(id);
    }
  });

  // keep only nodes in the same strongly connected part as the root
  const r0 = near(root, 8);
  const flood = (adj) => { const seen = new Uint8Array(nodes.length); const q = [r0]; if (r0 >= 0) seen[r0] = 1; while (q.length) { const i = q.pop(); for (const j of adj(i)) if (!seen[j]) { seen[j] = 1; q.push(j); } } return seen; };
  const rev = nodes.map(() => []); nodes.forEach((n, i) => n.links.forEach(j => rev[j].push(i)));
  const f = flood(i => nodes[i].links), g = flood(i => rev[i]);
  const remap = new Int32Array(nodes.length).fill(-1), out = [];
  nodes.forEach((n, i) => { if (f[i] && g[i]) { remap[i] = out.length; out.push(n); } else n.dead = true; });
  for (const n of out) n.links = n.links.filter(j => remap[j] >= 0).map(j => remap[j]);
  for (const [k, list] of grid) grid.set(k, list.filter(i => remap[i] >= 0));
  const oldNear = near;
  return {
    nodes: out, index: {}, walk, stretch: (k) => { K = k; },
    near: (p, test) => { const k = oldNear(p, 9, 2.5, test); return k >= 0 ? remap[k] : -1; },
  };
}
