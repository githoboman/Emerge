// World interactions on the toy-scale maps: ziplines you can ride, pickups and exploding puffballs.
// None of this changes how walking, jumping, sliding or air-strafing work: a zipline simply carries
// you until you let go, and pickups only touch health, gear and damage.
import * as THREE from 'three';
import { GEO } from './organics.js';
import { PLAYER, GRENADE, WEAPONS } from './config.js';
import { sfx } from './audio.js';

export const PICKUPS = {
  nectar: { name: 'NECTAR', color: '#ffb52e', back: 16, text: 'FULL HEALTH' },
  kit: { name: 'GEAR CACHE', color: '#4fd1ff', back: 20, text: 'FRAGS + BLINK RELOADED' },
  amp: { name: 'SUGAR RUSH', color: '#ff4fa3', back: 45, text: '1.5x DAMAGE FOR 10 SECONDS' },
  jet: { name: 'JETPACK', color: '#ff7a2e', back: 30, text: 'HOLD JUMP IN THE AIR TO FLY' },
  crate: { name: 'LOOT CRATE', color: '#b07cff', back: 9999, text: 'NEW GUN' },     // Battle Royale only, once per round
};
const LOOT = ['rifle', 'smg', 'shotgun', 'sniper', 'volt', 'lmg', 'rail'];
export const AMP = { time: 10, mul: 1.5 };
// the jetpack only adds its own push on top of normal movement while it burns: src/movement.js knows nothing about it
export const JET = { fuel: 4.5, life: 20, push: 46, rise: 6.8, side: 15, speed: 10.5, ceiling: 9 };
const ZIP_SPEED = 15, HANG = 0.25, SAG = 0.9;

const mats = {};
const M = (k, o, T = THREE.MeshStandardMaterial) => mats[k] || (mats[k] = new T(o));

// the pack itself, worn on the back or spinning on its pickup spot
export function jetMesh() {
  const g = new THREE.Group(), red = M('jt-r', { color: '#e8452c', roughness: 0.35, metalness: 0.15 }), cream = M('jt-c', { color: '#fff3d6', roughness: 0.4 }), steel = M('jt-s', { color: '#8d98a5', roughness: 0.3, metalness: 0.8 }), sun = M('jt-y', { color: '#ffc629', emissive: '#c98a00', emissiveIntensity: 0.4, roughness: 0.4 });
  const add = (geo, mat, s, p, r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...s); m.position.set(...p); m.rotation.set(...r); m.castShadow = true; g.add(m); return m; };
  for (const x of [-0.12, 0.12]) { add(GEO.cyl, red, [0.095, 0.34, 0.095], [x, 0.02, 0]); add(GEO.sph, cream, [0.095, 0.1, 0.095], [x, 0.19, 0]); add(GEO.cyl, cream, [0.099, 0.05, 0.099], [x, 0.03, 0]); add(GEO.cone, steel, [0.085, 0.13, 0.085], [x, -0.2, 0]); add(GEO.box, red, [0.025, 0.16, 0.13], [x * 1.9, -0.06, 0.01], [0.3, 0, 0]); }
  add(GEO.box, steel, [0.13, 0.2, 0.08], [0, 0.04, -0.02]); add(GEO.sphLo, sun, [0.045, 0.045, 0.03], [0, 0.07, 0.05]);
  return g;
}

export class Interactions {
  constructor(game) {
    this.g = game; const map = game.map;
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.zips = (map.zips || []).map(z => this._zip(z));
    this.items = (map.pickups || []).concat((map.jets || []).map(q => ({ kind: 'jet', pos: this._stand(q) }))).map((p, i) => this._item(p, i));
    this.reset();
  }

  // the walkable spot nearest to a wish point, so a pack never hides inside a wall
  _stand(q) {
    let best = q, bd = Infinity;
    for (const n of (this.g.map.nav && this.g.map.nav.nodes) || []) { const p = n.p || n.pos || n; const d = Math.hypot(p[0] - q[0], (p[1] - q[1]) * 2, p[2] - q[2]); if (d < bd) { bd = d; best = [p[0], p[1], p[2]]; } }
    return best;
  }

  // ---------------------------------------------------------------- jetpack: one fixed step of thrust, before the normal movement step
  jet(p, inp, dt) {
    if (!p.jet) return;
    const ms = p.ms, g = this.g; p.jetOn = false; p.jetLeft -= dt;
    if (p.jetLeft <= 0 || p.jet < 0.01) { this.dropJet(p); return; }
    p.jetAir = ms.onGround || ms.onLadder ? 0 : (p.jetAir || 0) + dt;
    if (!inp.jump || p.jetAir < 0.14) return;
    const down = g.world.raycast(ms.pos[0], ms.pos[1] + 0.1, ms.pos[2], 0, -1, 0, JET.ceiling + 4), high = down ? down.t : JET.ceiling + 4;
    p.jet = Math.max(0.001, p.jet - dt); p.jetOn = true;
    const top = high > JET.ceiling ? -0.6 : JET.rise * Math.min(1, (JET.ceiling - high) / 2 + 0.15);
    if (ms.vel[1] < top) ms.vel[1] = Math.min(top, ms.vel[1] + JET.push * dt);
    const s = Math.sin(inp.yaw), c = Math.cos(inp.yaw), x = -s * inp.fwd + c * inp.right, z = -c * inp.fwd - s * inp.right, l = Math.hypot(x, z);
    if (l > 0.01) { const along = (ms.vel[0] * x + ms.vel[2] * z) / l; if (along < JET.speed) { ms.vel[0] += x / l * JET.side * dt; ms.vel[2] += z / l * JET.side * dt; } }
  }
  dropJet(p) {
    if (!p.jet) return; p.jet = 0; p.jetOn = false;
    const q = this.g.posOf(p); this.g.effects.burst([q[0], q[1] + 1.2, q[2]], 10, '#e8452c', 2.5, 0.7); this.g.effects.smoke([q[0], q[1] + 1.2, q[2]], [0, 0.6, 0], '#8a8580', 0.9, 0.4);
    if (p.isLocal && p.alive) { sfx.dry(); this.g.hud.notice('JETPACK EMPTY'); }
  }
  hasJet(p) { return p.ms ? p.jet > 0 : !!p.rj; }
  burning(p) { return p.alive && (p.ms ? p.jet > 0 && !!p.jetOn : p.rj === 2); }
  // fire, smoke and sound behind everyone who is flying
  _flames(p, dt) {
    if (!this.burning(p)) { p.jetSnd = 0; return; }
    const g = this.g, q = g.posOf(p), y = p.isLocal ? g.view.yaw : p.yaw, b = [Math.sin(y), Math.cos(y)], r = [Math.cos(y), -Math.sin(y)], low = g.settings.quality === 'low';
    p.jetAcc = (p.jetAcc || 0) + dt * (low ? 45 : 90);
    while (p.jetAcc > 1) {
      p.jetAcc--; const s = Math.random() < 0.5 ? -0.13 : 0.13, o = [q[0] + b[0] * 0.3 + r[0] * s, q[1] + 0.92, q[2] + b[1] * 0.3 + r[1] * s], j = () => (Math.random() - 0.5) * 0.9, v = p.ms ? p.ms.vel : p.rvel || [0, 0, 0];
      g.effects.glow.add(o, [v[0] * 0.6 + j(), v[1] * 0.4 - 5 - Math.random() * 3, v[2] * 0.6 + j()], Math.random() < 0.4 ? '#fff0a8' : Math.random() < 0.6 ? '#ff9a2e' : '#ff5a1e', 0.18 + Math.random() * 0.16, 0.2 + Math.random() * 0.14, { grav: 0, drag: 1.5 });
      if (Math.random() < 0.16) g.effects.smoke([o[0], o[1] - 0.7, o[2]], [j(), -1.4, j()], '#d9d2c6', 0.7, 0.28, 2.6, 0.3);
    }
    p.jetSnd = (p.jetSnd || 0) - dt; if (p.jetSnd <= 0) { p.jetSnd = 0.11; sfx.jet(p.isLocal ? null : q); }
  }

  // ---------------------------------------------------------------- ziplines
  zipPoint(z, k) { return [0, 1, 2].map(i => z.a[i] + (z.b[i] - z.a[i]) * k + (i === 1 ? (z.hang || HANG) + Math.sin(k * Math.PI) * SAG : 0)); }
  _zip(z) {
    const rope = M('rope', { color: '#f3e6c4', roughness: 0.9 }), post = M('post', { color: '#8a5c34', roughness: 0.8 }), knob = M('knob', { color: '#ffd23f', emissive: '#c98a00', emissiveIntensity: 0.6 });
    const pts = []; for (let i = 0; i <= 14; i++) { const p = this.zipPoint(z, i / 14); pts.push(new THREE.Vector3(p[0], p[1] + 2.25, p[2])); }
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.045, 5), rope));
    for (const e of [z.a, z.b]) {
      const m = new THREE.Mesh(GEO.cylLo, post); const ph = 2.45 + (z.hang || HANG); m.scale.set(0.11, ph, 0.11); m.position.set(e[0], e[1] + ph / 2, e[2]); m.castShadow = true; this.group.add(m);
      const k = new THREE.Mesh(GEO.sphLo, knob); k.scale.setScalar(0.24); k.position.set(e[0], e[1] + ph, e[2]); this.group.add(k);
    }
    return { a: z.a, b: z.b, hang: z.hang, len: Math.hypot(z.b[0] - z.a[0], z.b[1] - z.a[1], z.b[2] - z.a[2]) };
  }
  zipNear(p) {
    if (!p.alive || p.zip || !p.ms) return null;
    const q = p.ms.pos;
    for (const z of this.zips) for (const end of [0, 1]) { const e = end ? z.b : z.a; if (Math.hypot(q[0] - e[0], q[2] - e[2]) < 2.1 && Math.abs(q[1] - e[1]) < 1.6) return { z, end }; }
    return null;
  }
  useZip(p) {
    if (p.zip) { this.letGo(p); return true; }
    const n = this.zipNear(p); if (!n) return false;
    p.zip = { z: n.z, k: n.end, dir: n.end ? -1 : 1, t: 0, from: [...p.ms.pos] };
    sfx.zip(p.isLocal ? null : p.ms.pos); return true;
  }
  letGo(p, boost = true) {
    const r = p.zip; if (!r) return; p.zip = null;
    const s = ZIP_SPEED * (boost ? 0.72 : 0.3) / r.z.len * r.dir;   // letting go early keeps your speed; arriving brakes onto the platform
    p.ms.vel = [(r.z.b[0] - r.z.a[0]) * s, boost ? 4.5 : 1.5, (r.z.b[2] - r.z.a[2]) * s]; p.ms.onGround = false;
    p.prevPos = [...p.ms.pos];
  }
  // one fixed sim step of riding; replaces the movement step while attached
  ride(p, dt) {
    const r = p.zip, ms = p.ms; r.t += dt;
    const sp = ZIP_SPEED * Math.min(1, 0.35 + r.t * 1.6);
    r.k += r.dir * sp * dt / r.z.len;
    const k = Math.max(0, Math.min(1, r.k)), q = this.zipPoint(r.z, k), m = Math.min(1, r.t / 0.18);
    const next = [0, 1, 2].map(i => r.from[i] + (q[i] - r.from[i]) * m), R = PLAYER.radius;
    if (r.t > 0.2 && this.g.world.overlaps([next[0] - R, next[1] + 0.05, next[2] - R], [next[0] + R, next[1] + ms.height - 0.05, next[2] + R])) { this.letGo(p, false); return; }
    for (let i = 0; i < 3; i++) { ms.vel[i] = (next[i] - ms.pos[i]) / dt; ms.pos[i] = next[i]; }
    ms.onGround = false; ms.sliding = false; ms.events.length = 0;
    if ((r.dir > 0 && r.k >= 1) || (r.dir < 0 && r.k <= 0)) this.letGo(p, false);
  }

  // ---------------------------------------------------------------- pickups (host decides who got it)
  _item(def, i) {
    const P = PICKUPS[def.kind], g = new THREE.Group(); g.position.set(...def.pos); this.group.add(g);
    const spin = new THREE.Group(); spin.position.y = 0.95; g.add(spin);
    const add = (geo, mat, s, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); m.position.set(...p); m.rotation.set(...r); m.castShadow = true; spin.add(m); return m; };
    const body = M('it-' + def.kind, { color: P.color, emissive: P.color, emissiveIntensity: 0.45, roughness: 0.25 }), white = M('it-w', { color: '#fff8e8', roughness: 0.4 });
    if (def.kind === 'nectar') { add(GEO.sph, body, [0.32, 0.34, 0.32]); add(GEO.cone, body, [0.26, 0.42, 0.26], [0, 0.36, 0]); add(GEO.box, white, [0.3, 0.09, 0.05], [0, 0, 0.3]); add(GEO.box, white, [0.09, 0.3, 0.05], [0, 0, 0.3]); }
    if (def.kind === 'kit') { add(GEO.box, body, [0.62, 0.42, 0.42]); add(GEO.box, white, [0.66, 0.08, 0.46], [0, 0.08, 0]); add(GEO.tor, white, [0.14, 0.14, 0.2], [0, 0.26, 0]); }
    if (def.kind === 'amp') { add(new THREE.OctahedronGeometry(0.42), body, [0.8, 1.15, 0.8]); add(GEO.torThin, white, 0.55, [0, 0, 0], [Math.PI / 2, 0, 0]); add(GEO.torThin, white, 0.55, [0, 0, 0], [0.4, 0.5, 0]); }
    if (def.kind === 'jet') { const j = jetMesh(); j.scale.setScalar(1.75); spin.add(j); }
    if (def.kind === 'crate') {   // a toy chest: lid, gold straps, glowing seam
      const wood = M('it-cw', { color: '#7a4fd0', roughness: 0.45 }), gold = M('it-cg', { color: '#ffcf4a', metalness: 0.5, roughness: 0.3 });
      add(GEO.box, wood, [0.95, 0.55, 0.62], [0, -0.1, 0]); add(GEO.box, wood, [1.0, 0.2, 0.66], [0, 0.26, 0]);
      for (const x of [-0.3, 0.3]) add(GEO.box, gold, [0.1, 0.78, 0.68], [x, 0, 0]);
      add(GEO.box, body, [0.98, 0.04, 0.64], [0, 0.16, 0]); add(GEO.box, gold, [0.14, 0.14, 0.06], [0, 0.05, 0.33]);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 30), new THREE.MeshBasicMaterial({ color: P.color, transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    return { i, kind: def.kind, pos: def.pos, spin, ring, back: 0, ask: 0 };
  }
  get active() { return !this.g.plant; }
  ready(it) { return this.g.time >= it.back && (it.kind !== 'crate' || !!this.g.royale); }
  wants(p, it) { if (it.kind === 'crate') return !p.brGun; return it.kind === 'amp' || (it.kind === 'jet' && (p.ms ? !(p.jet > JET.fuel * 0.5) : !p.rj)) || it.kind !== 'jet' && (it.kind === 'nectar' ? p.hp < PLAYER.maxHealth - 1 : p.nades < GRENADE.max || p.blinkCd > 0.5); }
  reset() { for (const it of this.items) it.back = it.kind === 'amp' ? this.g.time + 20 : 0; for (const p of this.g.players.values()) { p.ampUntil = 0; p.jet = 0; p.jetOn = false; p.rj = 0; } }

  take(it, id) {        // host only
    const p = this.g.players.get(id); if (!p || !p.alive || p.afk || !this.ready(it) || !this.active) return;
    const q = this.g.posOf(p); if (Math.hypot(q[0] - it.pos[0], q[2] - it.pos[2]) > 5 || Math.abs(q[1] - it.pos[1]) > 4) return;
    const w = it.kind === 'crate' ? LOOT[Math.floor(Math.random() * LOOT.length)] : undefined;   // the host rolls the gun
    if (this.g.net) this.g.net.send('pk', { i: it.i, id, w });
    this.onTake(it.i, id, w);
  }
  onTake(i, id, w) {
    const it = this.items[i], g = this.g, p = g.players.get(id); if (!it) return;
    const P = PICKUPS[it.kind]; it.back = g.time + P.back;
    g.effects.burst([it.pos[0], it.pos[1] + 1, it.pos[2]], 16, P.color, 3, 0.6, null, 4);
    if (!p) return;
    if (it.kind === 'amp') { p.ampUntil = g.time + AMP.time; g.hud.feedText(`${p.name} grabbed ${P.name}`, P.color); }
    if (it.kind === 'crate' && w && WEAPONS[w]) {
      p.brGun = w; p.mag[w] = WEAPONS[w].mag;
      if (g.simulatedHere(p) && p.alive) g.switchWeapon(p, w);
      if (p.isLocal) { g.hud.pickup(WEAPONS[w].name.toUpperCase(), 'FROM A LOOT CRATE', P.color); sfx.pickup(null, true); }
      return;
    }
    if (g.simulatedHere(p)) {
      if (it.kind === 'nectar') p.hp = PLAYER.maxHealth;
      if (it.kind === 'jet' && p.ms) { p.jet = JET.fuel; p.jetLeft = JET.life; p.jetAir = 0; }
      if (it.kind === 'kit') { p.nades = GRENADE.max; p.nadeT = 0; if (!p.blink) p.blinkCd = 0; }
    }
    sfx.pickup(p.isLocal ? null : it.pos, it.kind === 'amp' || it.kind === 'jet');
    if (p.isLocal) g.hud.pickup(P.name, P.text, P.color);
  }
  snapshot() { return this.items.map(it => Math.max(0, Math.round((it.back - this.g.time) * 10) / 10)); }
  onAll(a) { if (Array.isArray(a)) a.forEach((v, i) => { if (this.items[i]) this.items[i].back = v > 0 ? this.g.time + v : 0; }); }

  update(dt) {
    const g = this.g, t = g.time, on = this.active;
    for (const it of this.items) {
      const up = on && this.ready(it);
      it.spin.visible = up; it.spin.rotation.y = t * 1.8 + it.i; it.spin.position.y = 0.95 + Math.sin(t * 2.4 + it.i) * 0.09;
      it.ring.visible = on && (it.kind !== 'crate' || !!g.royale); it.ring.material.opacity = up ? 0.55 + 0.25 * Math.sin(t * 4) : 0.15; it.ring.scale.setScalar(up ? 1 : Math.max(0.15, 1 - (it.back - t) / PICKUPS[it.kind].back));
      if (!up || g.match.phase !== 'play') continue;
      for (const p of g.players.values()) {
        if (!g.simulatedHere(p) || !p.alive || p.afk) continue;
        const q = p.ms.pos; if (Math.hypot(q[0] - it.pos[0], q[2] - it.pos[2]) > 1.25 || q[1] < it.pos[1] - 1 || q[1] > it.pos[1] + 1.7 || !this.wants(p, it)) continue;
        if (g.isHost) { this.take(it, p.id); break; }
        if (t > it.ask) { it.ask = t + 0.4; g.net.send('pkq', { i: it.i, id: p.id }, g.hostId); }
      }
    }
    for (const p of g.players.values()) this._flames(p, dt);
    for (const p of g.players.values()) if ((p.ampUntil || 0) > t && p.alive && !p.isLocal && Math.random() < dt * 14) { const q = g.posOf(p); g.effects.glow.add([q[0] + (Math.random() - 0.5) * 0.7, q[1] + Math.random() * 1.7, q[2] + (Math.random() - 0.5) * 0.7], [0, 1.2, 0], PICKUPS.amp.color, 0.5, 0.16, { grav: 0, drag: 1 }); }
  }
  dispose() { this.g.scene.remove(this.group); this.group.traverse(o => { if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose(); }); }
}

// breakable definitions for the exploding props (host-synced through the existing breakables system)
export function puffDefs(map, world) {
  return (map.puffs || []).map((p, i) => {
    const [x, y, z] = p.pos, r = p.look === 'cracker' ? 0.42 : 0.78, h = p.look === 'cracker' ? 1.5 : 1.25;
    const min = [x - r, y, z - r], max = [x + r, y + h, z + r];
    const b = world.add(min, max, 'angled'); b.mat = p.look === 'cracker' ? 'striker' : 'petal'; b.puff = true;
    return { id: 'puff' + i, kind: 'puff', look: p.look, hp: 30, min, max, boxes: [b] };
  });
}
export function puffMesh(look) {
  const g = new THREE.Group(), add = (geo, m, s, p, r = [0, 0, 0]) => { const x = new THREE.Mesh(geo, m); x.scale.set(...s); x.position.set(...p); x.rotation.set(...r); x.castShadow = true; g.add(x); };
  if (look === 'cracker') {
    const red = M('ck-r', { color: '#e0322f', roughness: 0.5 }), gold = M('ck-g', { color: '#ffcf4a', roughness: 0.4 }), fuse = M('ck-f', { color: '#ffb13d' }, THREE.MeshBasicMaterial);
    add(GEO.cyl, red, [0.4, 1.4, 0.4], [0, -0.02, 0]); for (const y of [-0.55, 0.5]) add(GEO.cyl, gold, [0.42, 0.14, 0.42], [0, y, 0]);
    add(GEO.cylLo, gold, [0.04, 0.45, 0.04], [0.06, 0.85, 0], [0, 0, -0.3]); add(GEO.sphLo, fuse, [0.11, 0.11, 0.11], [0.14, 1.07, 0]);
  } else {
    const skin = M('pf-s', { color: '#efe6d2', roughness: 0.9 }), spot = M('pf-d', { color: '#c9b48e', roughness: 1 }), core = M('pf-c', { color: '#ff7a4a' }, THREE.MeshBasicMaterial);
    add(GEO.sph, skin, [0.82, 0.66, 0.82], [0, 0, 0]); add(GEO.cyl, skin, [0.34, 0.4, 0.34], [0, -0.48, 0]); add(GEO.sphLo, core, [0.2, 0.1, 0.2], [0, 0.63, 0]);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, e = 0.15 + (i % 3) * 0.35; add(GEO.sphLo, spot, [0.11, 0.07, 0.11], [Math.cos(a) * 0.8 * Math.cos(e), 0.64 * Math.sin(e), Math.sin(a) * 0.8 * Math.cos(e)]); }
  }
  return g;
}
