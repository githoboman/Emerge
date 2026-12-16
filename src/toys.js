// Loose props simulated with Rapier: marbles, acorns and bottle caps you can kick, shoot and blow about.
// Purely local set dressing. They never push players, so the movement physics stay exactly as they are,
// and nothing has to be sent over the network.
import * as THREE from 'three';
import { PLAYER } from './config.js';

const KINDS = {
  acorn: { r: 0.42, shape: 'ball', dens: 0.5, n: 1 }, berry: { r: 0.34, shape: 'ball', dens: 0.6, n: 2 }, marble: { r: 0.4, shape: 'ball', dens: 1.4, n: 2 },
  cap: { r: 0.5, h: 0.12, shape: 'cyl', dens: 0.6, n: 1 }, peg: { r: 0.3, h: 0.45, shape: 'cyl', dens: 0.5, n: 1 },
};
const TINT = { acorn: ['#b87a38', '#a86a2c'], berry: ['#d8345f', '#7a3fb8', '#3f62c8'], marble: ['#54c6ff', '#ff8a4c', '#8fe06a', '#c98cff'], cap: ['#e2513c', '#2f7fd8', '#f0bd3c'], peg: ['#e8b84a', '#4fae6a', '#d8574a'] };

export class Toys {
  constructor(game) { this.g = game; this.ready = false; this.dead = false; if (game.map.toys) this.init().catch(e => console.warn('toys off', e)); }
  async init() {
    const R = (await import('@dimforge/rapier3d-compat')).default; await R.init(); if (this.dead) return;
    this.R = R; const g = this.g, w = this.w = new R.World({ x: 0, y: -19, z: 0 }); w.timestep = 1 / 60;
    for (const b of g.world.boxes) {
      if (b.min[1] > 25 || b.puff) continue;
      const h = [0, 1, 2].map(i => (b.max[i] - b.min[i]) / 2); if (Math.min(...h) < 0.01) continue;
      w.createCollider(R.ColliderDesc.cuboid(...h).setTranslation(b.min[0] + h[0], b.min[1] + h[1], b.min[2] + h[2]).setFriction(0.7).setRestitution(0.3));
    }
    const spots = g.map.toys.spots, kinds = g.map.toys.kinds; this.list = []; const count = {};
    spots.forEach((s, i) => { const k = kinds[i % kinds.length]; for (let j = 0; j < KINDS[k].n; j++) { this.list.push({ k, home: [s[0] + j * 0.9, s[1] + 0.6, s[2] + j * 0.4], i: count[k] = (count[k] ?? -1) + 1 }); } });
    this.group = new THREE.Group(); this.mesh = {};
    for (const k of Object.keys(count)) {
      const K = KINDS[k], geo = K.shape === 'ball' ? new THREE.SphereGeometry(K.r, 16, 12) : new THREE.CylinderGeometry(K.r, K.r * (k === 'cap' ? 1.08 : 0.6), K.h * 2, 18);
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: k === 'marble' ? 0.08 : 0.4, metalness: k === 'cap' ? 0.4 : 0.05 }), count[k] + 1); m.castShadow = true; m.frustumCulled = false; this.mesh[k] = m; this.group.add(m);
    }
    for (const t of this.list) {
      const K = KINDS[t.k], d = R.RigidBodyDesc.dynamic().setTranslation(...t.home).setLinearDamping(0.25).setAngularDamping(0.6).setCcdEnabled(true);
      t.b = w.createRigidBody(d);
      const c = K.shape === 'ball' ? R.ColliderDesc.ball(K.r) : R.ColliderDesc.cylinder(K.h, K.r);
      w.createCollider(c.setDensity(K.dens).setRestitution(0.45).setFriction(0.5), t.b);
      const T = TINT[t.k]; this.mesh[t.k].setColorAt(t.i, new THREE.Color(T[t.i % T.length]));
    }
    g.scene.add(this.group); this.acc = 0; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.ready = true;
  }
  kick(t, dir, v) { const m = t.b.mass(); t.b.applyImpulse({ x: dir[0] * v * m, y: dir[1] * v * m, z: dir[2] * v * m }, true); }
  update(dt) {
    if (!this.ready) return;
    for (const t of this.list) {
      const p = t.b.translation();
      if (p.y < -4) { t.b.setTranslation({ x: t.home[0], y: t.home[1], z: t.home[2] }, true); t.b.setLinvel({ x: 0, y: 0, z: 0 }, true); continue; }
      for (const o of this.g.players.values()) {
        if (!o.alive || o.afk) continue;
        const q = this.g.posOf(o), dx = p.x - q[0], dz = p.z - q[2], d = Math.hypot(dx, dz), reach = PLAYER.radius + KINDS[t.k].r;
        if (d > reach || p.y < q[1] - 0.4 || p.y > q[1] + 1.7) continue;
        const vel = o.ms ? o.ms.vel : o.rvel, sp = Math.hypot(vel[0], vel[2]), n = [dx / (d || 1), dz / (d || 1)], lv = t.b.linvel(), into = lv.x * n[0] + lv.z * n[1], want = Math.max(1.5, sp * 1.15);
        if (into < want) this.kick(t, [n[0] * 0.95, 0.32, n[1] * 0.95], want - into);
      }
    }
    this.acc = Math.min(0.05, this.acc + dt); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.w.step(); }
    for (const t of this.list) { const p = t.b.translation(), r = t.b.rotation(); this.m4.compose(this.v.set(p.x, p.y, p.z), this.q.set(r.x, r.y, r.z, r.w), this.one); this.mesh[t.k].setMatrixAt(t.i, this.m4); }
    for (const m of Object.values(this.mesh)) m.instanceMatrix.needsUpdate = true;
  }
  // a bullet travelled `len` metres from o along d
  shot(o, d, len, dmg) {
    if (!this.ready) return;
    for (const t of this.list) {
      const p = t.b.translation(), v = [p.x - o[0], p.y - o[1], p.z - o[2]], k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (k < 0 || k > len + 0.5) continue;
      if (Math.hypot(v[0] - d[0] * k, v[1] - d[1] * k, v[2] - d[2] * k) < KINDS[t.k].r + 0.06) { this.kick(t, [d[0], d[1] + 0.25, d[2]], Math.min(16, 4 + dmg * 0.14)); return; }
    }
  }
  blast(pos, radius) {
    if (!this.ready) return;
    for (const t of this.list) { const p = t.b.translation(), v = [p.x - pos[0], p.y - pos[1] + 0.8, p.z - pos[2]], d = Math.hypot(...v); if (d < radius * 1.3) this.kick(t, v.map(x => x / (d || 1)), 17 * (1 - d / (radius * 1.5))); }
  }
  dispose() { this.dead = true; if (!this.ready) return; this.ready = false; this.g.scene.remove(this.group); for (const m of Object.values(this.mesh)) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } this.w.free(); }
}
