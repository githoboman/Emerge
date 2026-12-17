// Battle Royale: one life each, loot crates for guns, and a storm circle that closes in steps.
// The circle is worked out from the match clock and the round number alone, so every player's game
// agrees on it without sending anything; only the host deals storm damage and decides the winner.
import * as THREE from 'three';

const DEFAULT = { c: [0, 0], r: 90, steps: [{ wait: 50, shrink: 40, r: 55 }, { wait: 40, shrink: 35, r: 33 }, { wait: 35, shrink: 30, r: 17 }, { wait: 30, shrink: 25, r: 7 }, { wait: 20, shrink: 25, r: 0 }], dps: [1, 2, 4, 7, 12] };
export const LOOT = ['rifle', 'smg', 'shotgun', 'sniper', 'volt', 'lmg', 'rail'];

// small seeded random, so the circle's path is the same for everyone in a round
const rng = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Royale {
  constructor(g) {
    this.g = g; this.cfg = g.map.storm || DEFAULT; this.hurt = new Map(); this._round = -1; this._planned = 0;
    // the storm wall: a tall see-through cylinder, brightest at the bottom, with drifting bands
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color('#a25cff') } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uT; uniform vec3 uC; varying vec2 vU; void main(){ float band = 0.5 + 0.5 * sin(vU.x * 180.0 + vU.y * 9.0 - uT * 2.0); float a = (0.16 + 0.22 * band) * (1.0 - vU.y * 0.85); gl_FragColor = vec4(uC * (0.8 + 0.5 * band), a); }',
    });
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 96, 1, true), mat); this.wall.position.y = 28; this.wall.renderOrder = 5; this.wall.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.06;
    this.group = new THREE.Group(); this.group.add(this.wall, this.ring); g.scene.add(this.group);
    this.el = document.getElementById('storm'); this.tint = document.getElementById('storm-tint');
    this.state = { c: [...this.cfg.c], r: this.cfg.r, next: null, stage: -1, left: 0, shrinking: false, dps: 0 };
  }

  // the steps for this round, fitted into the match time (the last step ends at 85% of the clock)
  _plan() {
    const m = this.g.match; if (this._round === m.round && this._planned === m.roundTime) return this.plan;
    this._round = m.round; this._planned = m.roundTime;
    const C = this.cfg, total = C.steps.reduce((a, s) => a + s.wait + s.shrink, 0), k = m.roundTime ? (m.roundTime * 0.85) / total : 1;
    const r = rng(0x5eed + m.round * 977 + (this.g.mapId || '').length * 31);
    let t = 0, c = [...C.c], rad = C.r; this.plan = [];
    C.steps.forEach((s, i) => {
      const nr = s.r, room = Math.max(0, (rad - nr) * 0.75), a = r() * 6.283, d = i === 0 ? 0 : r() * room;   // the next circle lies inside this one
      const nc = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d];
      this.plan.push({ t0: t, t1: t + s.wait * k, t2: t + (s.wait + s.shrink) * k, c0: c, r0: rad, c1: nc, r1: nr, dps: C.dps[i] || 10 });
      t += (s.wait + s.shrink) * k; c = nc; rad = nr;
    });
    return this.plan;
  }

  // where the circle is `e` seconds into the round
  at(e) {
    const P = this._plan(); let st = this.state;
    if (e <= 0) { const p = P[0]; return Object.assign(st, { c: p.c0, r: p.r0, next: { c: p.c1, r: p.r1 }, stage: -1, left: p.t1 - e, shrinking: false, dps: 0 }); }
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (e >= p.t2 && i < P.length - 1) continue;
      if (e < p.t1) return Object.assign(st, { c: p.c0, r: p.r0, next: { c: p.c1, r: p.r1 }, stage: i, left: p.t1 - e, shrinking: false, dps: i ? P[i - 1].dps : 1 });
      const k = Math.min(1, (e - p.t1) / (p.t2 - p.t1));
      return Object.assign(st, { c: [p.c0[0] + (p.c1[0] - p.c0[0]) * k, p.c0[1] + (p.c1[1] - p.c0[1]) * k], r: p.r0 + (p.r1 - p.r0) * k, next: i < P.length - 1 ? { c: P[i + 1].c1, r: P[i + 1].r1 } : null, stage: i, left: Math.max(0, p.t2 - e), shrinking: k < 1, dps: p.dps });
    }
    return st;
  }
  elapsed() { const m = this.g.match; return m.phase === 'play' ? m.roundTime - m.t : m.phase === 'end' ? 1e9 : 0; }
  outside(pos, s = this.state) { return Math.hypot(pos[0] - s.c[0], pos[2] - s.c[1]) > s.r; }

  update(dt) {
    const g = this.g, s = this.at(this.elapsed()), L = g.local, playing = g.match.phase === 'play';
    this.group.visible = playing || g.match.phase === 'end';
    this.wall.position.x = this.ring.position.x = s.c[0]; this.wall.position.z = this.ring.position.z = s.c[1];
    const r = Math.max(0.01, s.r); this.wall.scale.set(r, 1, r); this.ring.scale.set(r, r, 1);
    this.wall.material.uniforms.uT.value = g.time;
    // the HUD line: what the storm is doing and how far you are from safety
    const out = playing && L.alive && this.outside(g.posOf(L), s);
    if (this.el) {
      this.el.hidden = !playing;
      if (playing) {
        const alive = [...g.players.values()].filter(p => p.alive && !p.afk).length, sec = Math.ceil(s.left);
        const what = s.shrinking ? 'STORM CLOSING' : s.next ? 'STORM MOVES IN' : 'FINAL CIRCLE';
        const pos = g.posOf(L), far = Math.max(0, Math.hypot(pos[0] - s.c[0], pos[2] - s.c[1]) - s.r);
        const txt = `<b>${alive}</b> LEFT · ${what}${s.next || s.shrinking ? ` <b>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</b>` : ''}${out ? ` · <i>${Math.ceil(far)} m TO SAFETY</i>` : ''}`;
        if (txt !== this._txt) { this._txt = txt; this.el.innerHTML = txt; }
        this.el.classList.toggle('out', out);
      }
    }
    if (this.tint && this.tint.classList.contains('on') !== out) this.tint.classList.toggle('on', out);
    if (!g.isHost || !playing) return;
    // storm damage, in whole points as it adds up
    for (const p of g.players.values()) {
      if (!p.alive || p.afk) { this.hurt.delete(p.id); continue; }
      if (!this.outside(g.posOf(p), s)) { this.hurt.delete(p.id); continue; }
      const a = (this.hurt.get(p.id) || 0) + s.dps * dt;
      if (a >= 1) { const n = Math.floor(a); this.hurt.set(p.id, a - n); g.damage(p, n, p.id, 'storm', false, null); }
      else this.hurt.set(p.id, a);
    }
  }

  // host: the round ends when one player (or nobody) is left
  host() {
    const g = this.g; if (g.match.phase !== 'play' || this.started < 2) return;
    const alive = [...g.players.values()].filter(p => p.alive && !p.afk);
    if (alive.length <= 1) g._endRound();
  }
  // play has begun: count who is in it
  begin() { this.started = [...this.g.players.values()].filter(p => !p.afk).length; this.hurt.clear(); }

  // placing for the end of the round: last alive first, then whoever lasted longest
  ranked() { return [...this.g.players.values()].filter(p => !p.afk).sort((a, b) => (b.alive - a.alive) || ((b.outAt || 0) - (a.outAt || 0)) || (b.kills - a.kills)); }

  // where a bot should go: back inside the circle first, then to a crate if it still has only a pistol
  botObjective(bot) {
    const g = this.g, p = bot.p, q = p.ms.pos, s = this.state, tgt = s.next && !s.shrinking && s.left < 12 ? s.next : s;
    const d = Math.hypot(q[0] - tgt.c[0], q[2] - tgt.c[1]);
    if (d > tgt.r * 0.85 - 2) return { pos: this._nodeNear([tgt.c[0], 0, tgt.c[1]], Math.max(4, tgt.r * 0.5)), urgent: d > tgt.r };
    if (!p.brGun && g.inter.active) {
      let best = null, bd = 45;
      for (const it of g.inter.items) if (it.kind === 'crate' && g.inter.ready(it)) { const dd = Math.hypot(it.pos[0] - q[0], it.pos[2] - q[2]); if (dd < bd && !this.outside(it.pos, tgt)) { bd = dd; best = it; } }
      if (best) return { pos: best.pos, urgent: false };
    }
    return null;
  }
  _nodeNear(p, r) {
    const nav = this.g.map.nav; if (!nav) return p;
    const near = nav.nodes.filter(n => Math.hypot(n.p[0] - p[0], n.p[2] - p[2]) < r);
    return near.length ? near[Math.floor(Math.random() * near.length)].p : p;
  }
  dispose() { this.g.scene.remove(this.group); this.wall.geometry.dispose(); this.wall.material.dispose(); this.ring.geometry.dispose(); this.ring.material.dispose(); }
}
