// Bot AI: waypoint navigation (A*), target acquisition, aim with reaction time and error,
// strafing, jumping, sliding and the occasional grenade.
import { stepMovement, emptyInput } from './movement.js';
import { WEAPONS, CHAR_SCALE } from './config.js';
import { other } from './modes.js';

export const BOT_NAMES = ['Sprocket', 'Rivet', 'Nova', 'Bolt', 'Pixel', 'Ziggy', 'Comet', 'Gizmo', 'Blitz', 'Orbit', 'Turbo', 'Echo', 'Pickle', 'Waffle', 'Mochi', 'Biscuit', 'Noodle', 'Pesto', 'Tango', 'Fig'];

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'legendary'];
const DIFF = {
  // react: seconds before first shot · err: initial aim error · turn: rad/s · cone: fire when within
  // head: chance to aim for the head · spread: multiplier on weapon spread · pause: gaps between bursts
  // aggro: how readily they close in and chase · cap: how many may shoot at the same human at once
  // pace: how fast they run (a share of full speed; only their stick, never the movement rules)
  easy:      { aggro: 0.08, cap: 1, snipe: 0.04, react: 1.15, err: 0.21, turn: 1.7, cone: 0.06, head: 0.02, view: 32, strafe: 0.3, nade: 0.01, spread: 3.6, burst: 0.25, pause: 1.05, decay: 0.9, pace: 0.74 },
  medium:    { aggro: 0.5, cap: 2, snipe: 0.018, react: 0.55, err: 0.1, turn: 3.6, cone: 0.05, head: 0.12, view: 52, strafe: 0.7, nade: 0.07, spread: 2.2, burst: 0.5, pause: 0.45, decay: 1.6, pace: 0.9 },
  hard:      { aggro: 0.75, cap: 3, snipe: 0.01, react: 0.34, err: 0.06, turn: 5.5, cone: 0.04, head: 0.28, view: 68, strafe: 0.9, nade: 0.12, spread: 1.5, burst: 0.8, pause: 0.25, decay: 2.2 },
  legendary: { aggro: 0.95, cap: 5, snipe: 0.005, react: 0.2, err: 0.035, turn: 9, cone: 0.035, head: 0.5, view: 85, strafe: 1, nade: 0.2, spread: 1.0, burst: 1.5, pause: 0.12, decay: 3 },
};
DIFF.normal = DIFF.medium;
// the distance each gun likes to fight at
const RANGE = { rifle: 15, smg: 8, shotgun: 4.5, sniper: 30, volt: 11, lmg: 18, rail: 24, pistol: 10, hcannon: 14, firefly: 7, knife: 1.5 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

export class Bot {
  constructor(game, p, difficulty = 'normal') {
    this.g = game; this.p = p; this.d = DIFF[difficulty] || DIFF.medium;
    this.burstT = 0; this.pauseT = 0; this.role = 'rifle';
    this.ctfRole = Math.random() < 0.65 ? 'attack' : 'defend';
    this.objT = 0;
    this.path = []; this.pi = 0; this.target = null; this.lastSeen = null; this.lastSeenT = -99;
    this.reactUntil = 0; this.strafe = 1; this.strafeT = 0; this.err = [0, 0];
    this.nextThink = 0; this.stuckT = 0; this.checkPos = [0, 0, 0]; this.checkT = 0;
    this.jumpHold = 0; this.crouchHold = 0; this.wantJump = false;
    this.headAim = Math.random() < this.d.head;
    this.nextNade = 0;
    this.temper = (Math.random() - 0.5) * 0.36;      // some are braver than others
    this.plan = 'hold'; this.planT = 0; this.side = 0; this.push = 0; this.mayFire = true; this.lastFoe = null; this.lookT = 0;
  }
  get aggro() { return clamp(this.d.aggro + this.temper, 0.05, 1); }

  setDifficulty(name) { this.d = DIFF[name] || DIFF.medium; }

  // ---- navigation
  nearestNode(pos) {
    const nav = this.g.map.nav;
    if (nav.near) {   // big maps: grid lookup
      const i = nav.near(pos, ({ p: n }) => this.g.world.lineOfSight([pos[0], pos[1] + 0.8, pos[2]], [n[0], n[1] + 0.8, n[2]]));
      if (i >= 0) return i;
    }
    const nodes = this.g.map.nav.nodes;
    const cand = nodes.map((n, i) => ({ i, d: Math.hypot(n.p[0] - pos[0], (n.p[1] - pos[1]) * 2.5, n.p[2] - pos[2]) })).sort((a, b) => a.d - b.d);
    for (let k = 0; k < Math.min(6, cand.length); k++) {
      const n = nodes[cand[k].i];
      if (this.g.world.lineOfSight([pos[0], pos[1] + 0.8, pos[2]], [n.p[0], n.p[1] + 0.8, n.p[2]])) return cand[k].i;
    }
    return cand[0].i;
  }

  astar(from, to) {
    const nodes = this.g.map.nav.nodes;
    const heap = [[0, from]], came = new Map(), gs = new Map([[from, 0]]);
    const h = (i) => { const a = nodes[i].p, b = nodes[to].p; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    const push = (f, i) => { let k = heap.length; heap.push([f, i]); while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
      return top[1];
    };
    const seen = new Set();
    while (heap.length) {
      let cur = pop(); if (seen.has(cur)) continue; seen.add(cur);
      if (cur === to) {
        const out = [cur];
        while (came.has(cur)) { cur = came.get(cur); out.unshift(cur); }
        return out;
      }
      for (const nb of nodes[cur].links) {
        if (nodes[cur].blk && this.g.brk.edgeBlocked(cur, nb)) continue;   // shut blast door
        const a = nodes[cur].p, b = nodes[nb].p;
        const t = gs.get(cur) + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (t < (gs.get(nb) ?? Infinity)) { came.set(nb, cur); gs.set(nb, t); push(t + h(nb), nb); }
      }
    }
    return null;
  }

  goTo(pos) {
    const a = this.nearestNode(this.p.ms.pos), b = this.nearestNode(pos);
    const path = this.astar(a, b);
    this.path = path ? path.map(i => this.g.map.nav.nodes[i].p) : [];
    if (path) this.path.push([...pos]);
    this.pi = 0; this.cutT = 0;
  }

  // Paths come off a grid: walk straight to the furthest point that is clear instead of zig-zagging between nodes.
  _shortcut() {
    const nav = this.g.map.nav, pos = this.p.ms.pos; if (!nav.walk || !this.p.ms.onGround) return;
    for (let k = Math.min(this.path.length - 1, this.pi + 5); k > this.pi; k--) {
      const n = this.path[k]; if (Math.abs(n[1] - pos[1]) > 2.5 || Math.hypot(n[0] - pos[0], n[2] - pos[2]) > 16) continue;
      const w = nav.walk(pos, n, 1.2); if (w && Math.abs(w.y - n[1]) < 0.4) { this.pi = k; return; }
    }
  }
  // is there room (and floor) a step away in world direction x,z?
  _clear(x, z, d = 1.3) {
    const w = this.g.world, q = this.p.ms.pos;
    if (w.raycast(q[0], q[1] + 0.7, q[2], x, 0, z, d + 0.35)) return false;
    return !!w.raycast(q[0] + x * d, q[1] + 0.6, q[2] + z * d, 0, -1, 0, 2.4);
  }
  // somewhere close by that the enemy can't see
  _cover(T) {
    const g = this.g, me = this.p.ms.pos, tp = g.posOf(T), eye = [tp[0], tp[1] + 1.5, tp[2]], nodes = g.map.nav.nodes; let best = null, bs = Infinity;
    for (let k = 0, n = nodes.length; k < 90; k++) {
      const q = nodes[Math.floor(Math.random() * n)].p, d = Math.hypot(q[0] - me[0], q[2] - me[2]); if (d > 16 || d < 2 || Math.abs(q[1] - me[1]) > 3) continue;
      const sc = d - Math.hypot(q[0] - tp[0], q[2] - tp[2]) * 0.4; if (sc >= bs || g.world.lineOfSight(eye, [q[0], q[1] + 1.1, q[2]])) continue;
      bs = sc; best = q;
    }
    return best;
  }
  // what to do about the enemy in front of us, rethought every second or so
  _decide(t, T, dist) {
    const p = this.p, A = this.aggro, foe = T.hp ?? 100, best = RANGE[p.weapon] || 12, friends = this.g.bots.filter(b => b !== this && b.p.alive && b.p.team && b.p.team === p.team && Math.hypot(b.p.ms.pos[0] - p.ms.pos[0], b.p.ms.pos[2] - p.ms.pos[2]) < 14).length;
    this.planT = t + 0.9 + Math.random() * 1.1;
    const nerve = A + (p.hp - foe) / 140 + friends * 0.08 - (t < p.reloadUntil ? 0.35 : 0);
    if (nerve < 0.12 + Math.random() * 0.2 && !this.urgent) { const c = this._cover(T); if (c) { this.plan = 'back'; this.planT = t + 2.6; this.goTo(c); return; } }
    this.plan = dist > best * 1.25 && nerve > 0.35 + Math.random() * 0.5 ? 'push' : 'hold';
  }

  wander() {
    const enemies = [...this.g.players.values()].filter(o => o !== this.p && o.alive && !o.afk && this.g.isEnemy(this.p, o));
    if (enemies.length && Math.random() < 0.25 + this.aggro * 0.6) {
      const e = enemies[Math.floor(Math.random() * enemies.length)];
      const ep = this.g.posOf(e);
      this.goTo([ep[0], ep[1], ep[2]]);
    } else {
      const nodes = this.g.map.nav.nodes.filter(n => !n.id.includes('pad') && !n.id.includes('roof'));
      const n = nodes[Math.floor(Math.random() * nodes.length)];
      this.goTo(n.p);
    }
  }

  // Wedged somewhere the nav graph can't recover from: put the bot back on the nearest walkable node.
  _rescue() {
    const g = this.g, p = this.p, pos = p.ms.pos, R = 0.38;
    let best = null, bd = Infinity;
    for (const n of g.map.nav.nodes) {
      const d = Math.hypot(n.p[0] - pos[0], n.p[1] - pos[1], n.p[2] - pos[2]);
      if (d < 0.8 || d > bd) continue;
      if (g.world.overlaps([n.p[0] - R, n.p[1] + 0.05, n.p[2] - R], [n.p[0] + R, n.p[1] + 1.7, n.p[2] + R])) continue;
      best = n; bd = d;
    }
    if (best) { p.ms.pos = [best.p[0], best.p[1] + 0.05, best.p[2]]; p.ms.vel = [0, 0, 0]; p.prevPos = [...p.ms.pos]; }
    this.stuckTotal = 0; this.path = []; this.pi = 0;
  }

  // PLANT: carrier walks to the team's target site, others escort; defenders hold a site, rush a planted charge.
  plantObjective() {
    const g = this.g, P = g.plant, p = this.p;
    if (this.round !== P.round) { this.round = P.round; this.defSite = Math.random() < 0.5 ? 'A' : 'B'; this.spot = null; }
    const sites = g.map.plant.sites, site = (id) => sites.find(x => x.id === id);
    const nodeNear = (c, r) => {
      const near = g.map.nav.nodes.filter(n => Math.hypot(n.p[0] - c[0], n.p[2] - c[2]) < r && Math.abs(n.p[1] - c[1]) < 2.5);
      return near.length ? near[Math.floor(Math.random() * near.length)].p : c;
    };
    const centre = (s) => [(s.min[0] + s.max[0]) / 2, s.mark[1], (s.min[2] + s.max[2]) / 2];
    if (p.team === P.atk) {
      if (P.ch.s === 'carried' && P.ch.c === p.id) return { pos: site(P.targetSite).mark, urgent: true };
      if (P.ch.s === 'dropped') return { pos: P.ch.p, urgent: true };
      if (P.ch.s === 'planted') { if (!this.spot || this.spotFor !== 'post') { this.spot = nodeNear(P.ch.p, 9); this.spotFor = 'post'; } return { pos: this.spot, urgent: false, idle: true }; }
      return { pos: centre(site(P.targetSite)), urgent: false };
    }
    if (P.ch.s === 'planted' && P.ch.p) return { pos: P.ch.p, urgent: true };
    if (!this.spot || this.spotFor !== this.defSite) { this.spot = nodeNear(centre(site(this.defSite)), 10); this.spotFor = this.defSite; }
    return { pos: this.spot, urgent: false, idle: true };
  }

  // CTF: where should this bot be heading?
  objective() {
    const g = this.g;
    if (this.p.hp < 45 && g.inter.active && !g.carrying(this.p)) {   // hurt: go for nearby nectar
      const q = this.p.ms.pos; let best = null, bd = 20;
      for (const it of g.inter.items) if (it.kind === 'nectar' && g.inter.ready(it)) { const d = Math.hypot(it.pos[0] - q[0], it.pos[2] - q[2]); if (d < bd) { bd = d; best = it; } }
      if (best) return { pos: best.pos, urgent: true };
    }
    if (g.royale) return g.royale.botObjective(this);
    if (g.zones && this.p.team) return g.zones.botObjective(this);
    if (g.plant && this.p.team && g.map.plant) return this.plantObjective();
    if (g.mode !== 'ctf' || !g.flags || !this.p.team) return null;
    const my = this.p.team, en = other(my);
    if (g.carrying(this.p)) return { pos: g.map.flags[my], urgent: true };
    const of = g.flags[my], ef = g.flags[en];
    if (of.state === 'carried') { const c = g.players.get(of.carrier); if (c) return { pos: [...g.posOf(c)], urgent: true }; }
    if (of.state === 'dropped') return { pos: of.pos, urgent: true };
    if (this.ctfRole === 'defend') {
      const b = g.map.flags[my];
      const near = g.map.nav.nodes.filter(n => Math.hypot(n.p[0] - b[0], n.p[2] - b[2]) < 11 && Math.abs(n.p[1] - b[1]) < 1);
      const n = near.length ? near[Math.floor(Math.random() * near.length)] : null;
      return { pos: n ? n.p : b, urgent: false, idle: true };
    }
    if (ef.state === 'carried') { const c = g.players.get(ef.carrier); if (c && c !== this.p) return { pos: [...g.posOf(c)], urgent: false }; }
    return { pos: ef.pos, urgent: !!g.map.zones };   // the big maps are too long to stop for every fight on the way
  }

  onHurt(attackerId) {
    const a = this.g.players.get(attackerId);
    if (!a || a === this.p) return;
    if (!this.target) { const ap = this.g.posOf(a); this.lastSeen = [...ap]; this.lastSeenT = this.g.time; this.alertYaw = Math.atan2(-(ap[0] - this.p.ms.pos[0]), -(ap[2] - this.p.ms.pos[2])); }
  }

  // ---- perception (~8 Hz)
  think(t) {
    const p = this.p;
    if (!p.alive) { this.path = []; this.target = null; return; }
    if (t < this.nextThink) return;
    this.nextThink = t + 0.12 + Math.random() * 0.05;
    const eye = this.g.eyeOf(p);
    let best = null, bestD = Infinity;
    for (const o of this.g.players.values()) {
      if (o === p || !o.alive || o.afk || !this.g.isEnemy(p, o)) continue;
      if (this.g.match.phase === 'warmup') continue;
      const op = this.g.posOf(o);
      const d = Math.hypot(op[0] - eye[0], op[1] - eye[1], op[2] - eye[2]);
      if (d > this.d.view) continue;
      // field of view check (wide) unless very close or it's our current target
      const yawTo = Math.atan2(-(op[0] - eye[0]), -(op[2] - eye[2]));
      if (o !== this.target && Math.abs(angDiff(yawTo, p.yaw)) > 1.9 && d > 8) continue;
      const tgt = [op[0], op[1] + (this.g.crouchOf(o) ? 0.8 : 1.3), op[2]];
      if (!this.g.world.lineOfSight(eye, tgt)) continue;
      const score = d * (o === this.target ? 0.6 : 1);
      if (score < bestD) { bestD = score; best = o; }
    }
    if (best && best !== this.target) {
      const again = best === this.lastFoe && t - this.lastSeenT < 2.5;      // only just lost sight of them: still ready
      this.reactUntil = t + this.d.react * (0.7 + Math.random() * 0.6) * (again ? 0.35 : 1); this.planT = 0;
      this.err = [(Math.random() - 0.5) * this.d.err * 6, (Math.random() - 0.5) * this.d.err * 4];
      this.headAim = Math.random() < this.d.head;
    }
    this.target = best;
    if (best) {
      const bp = this.g.posOf(best);
      this.lastSeen = [...bp]; this.lastSeenT = t; this.lastFoe = best;
      const dist = bestD, idle = !this.path.length || this.pi >= this.path.length;
      if (t > this.planT) this._decide(t, best, dist);
      if (this.plan === 'push' && !this.urgent && dist > 9 && (idle || t > (this.chaseT || 0))) { this.chaseT = t + 1.2; this.goTo(bp); }
      // a crowd takes turns: the rest keep moving instead of all firing at one player
      this.mayFire = best.isBot || this.g.bots.some(b => b.p === best) || dist < 6 || this.g.bots.filter(b => b !== this && b.target === best && b.p.alive && t - (b.shotT ?? -9) < 0.7).length < this.d.cap;
      // grenade
      if (this.p.nades > 0 && t > this.nextNade && dist > 9 && dist < 26 && Math.random() < this.d.nade) {
        this.nextNade = t + 6;
        const dx = bp[0] - eye[0], dz = bp[2] - eye[2], dh = Math.hypot(dx, dz);
        this.g.throwGrenade(p, Math.atan2(-dx, -dz), Math.min(0.7, 0.18 + dh * 0.012));
      }
    }
    const obj = this.objective();
    this.urgent = !!(obj && obj.urgent);
    if (best && this.plan === 'back') return;
    if (obj && (!best || obj.urgent)) {
      const end = this.path.length ? this.path[this.path.length - 1] : null;
      const moved = !end || Math.hypot(end[0] - obj.pos[0], end[2] - obj.pos[2]) > 4;
      const done = !this.path.length || this.pi >= this.path.length;
      if ((moved && !obj.idle) || (done && (!obj.idle || t > this.objT))) { this.goTo(obj.pos); this.objT = t + 3 + Math.random() * 4; }
    } else if (!best && this.lastSeen && t - this.lastSeenT < 2 + this.aggro * 5) {
      // lost them: the bold go and look, the careful watch the corner for a moment
      if (this.hunt !== this.lastSeenT) { this.hunt = this.lastSeenT; this.bold = Math.random() < 0.25 + this.aggro; if (this.bold && this.plan !== 'back') this.goTo(this.lastSeen); }
    } else if (!best && (!this.path.length || this.pi >= this.path.length)) {
      this.wander();
    }
  }

  // ---- per-sim-step control
  step(dt) {
    const p = this.p, ms = p.ms, g = this.g;
    const inp = emptyInput();
    let moveYaw = p.yaw, fwd = 0, right = 0;

    // follow path
    if (this.path.length && (this.cutT -= dt) <= 0) { this.cutT = 0.22 + Math.random() * 0.1; this._shortcut(); }
    let wp = null;
    while (this.pi < this.path.length) {
      const n = this.path[this.pi];
      const dh = Math.hypot(n[0] - ms.pos[0], n[2] - ms.pos[2]);
      if (dh < 0.9 && Math.abs(n[1] - ms.pos[1]) < 1.6) { this.pi++; continue; }
      wp = n; break;
    }
    if (wp) { moveYaw = Math.atan2(-(wp[0] - ms.pos[0]), -(wp[2] - ms.pos[2])); fwd = 1; }

    const frozen = !!(g.plant && g.plant.frozen);
    if (frozen) { wp = null; fwd = 0; }
    let desiredYaw = wp ? moveYaw : p.yaw, desiredPitch = 0;
    if (!this.target && this.lastSeen && g.time - this.lastSeenT < 1.6) desiredYaw = Math.atan2(-(this.lastSeen[0] - ms.pos[0]), -(this.lastSeen[2] - ms.pos[2]));      // keep the gun on the corner they went round
    else if (!this.target && !wp) {      // holding a spot: look around
      if ((this.lookT -= dt) <= 0) { this.lookT = 1.4 + Math.random() * 2.2; this.look = p.yaw + (Math.random() - 0.5) * 2.4; }
      desiredYaw = this.look ?? p.yaw;
    }
    if (this.alertYaw !== undefined && !this.target) { desiredYaw = this.alertYaw; if (Math.abs(angDiff(p.yaw, this.alertYaw)) < 0.1) this.alertYaw = undefined; }

    const T = this.target && this.target.alive ? this.target : null;
    if (T) {
      p.botAim = g.time + 0.8;
      const eye = g.eyeOf(p), tp = g.posOf(T);
      const th = (g.crouchOf(T) ? 1.15 : 1.8) * CHAR_SCALE;
      const aimY = tp[1] + (this.headAim ? th - 0.2 : th * 0.62);
      const dx = tp[0] - eye[0], dy = aimY - eye[1], dz = tp[2] - eye[2];
      const dh = Math.hypot(dx, dz);
      desiredYaw = Math.atan2(-dx, -dz) + this.err[0];
      desiredPitch = Math.atan2(dy, dh) + this.err[1];
      // error decays while tracking
      this.err[0] *= Math.exp(-dt * this.d.decay); this.err[1] *= Math.exp(-dt * this.d.decay);
      // combat movement
      const dist = Math.hypot(dx, dy, dz), back = this.plan === 'back' && wp;
      if (!back && !(this.urgent && wp) && !(this.plan === 'push' && wp && dist > 9)) {
        const yawT = Math.atan2(-dx, -dz), f = [-Math.sin(yawT), -Math.cos(yawT)], rt = [Math.cos(yawT), -Math.sin(yawT)], best = RANGE[p.weapon] || 12, stride = this.d.strafe;
        this.strafeT -= dt;
        if (this.strafeT <= 0) {
          this.strafe = this.strafe > 0 ? -1 : 1; if (Math.random() < 0.25) this.strafe = -this.strafe;
          this.strafeT = 0.55 + Math.random() * 1.1; if (Math.random() < 0.1 * stride) this.wantJump = true;
          if (Math.random() < 0.12 * stride && ms.onGround && Math.hypot(ms.vel[0], ms.vel[2]) > 5.5) this.crouchHold = 0.5;      // slide
        }
        // look where we are stepping: turn round at walls and ledges instead of scraping along them
        if ((this.feelT = (this.feelT || 0) - dt) <= 0) {
          this.feelT = 0.1;
          if (!this._clear(rt[0] * this.strafe, rt[1] * this.strafe)) { this.strafe = -this.strafe; this.strafeT = 0.5 + Math.random() * 0.6; this.boxed = !this._clear(rt[0] * this.strafe, rt[1] * this.strafe); } else this.boxed = false;
          let want = clamp((dist - best) / 5, -0.8, this.plan === 'push' ? 1 : 0.5); if (Math.abs(want) < 0.22) want = 0;
          if (want && !this._clear(f[0] * Math.sign(want), f[1] * Math.sign(want))) want = 0;
          this.wantFwd = want;
        }
        moveYaw = yawT;
        const e = Math.min(1, dt * 9); this.side += ((this.boxed ? 0 : this.strafe * stride) - this.side) * e; this.push += ((this.wantFwd || 0) - this.push) * e;
        fwd = this.push; right = this.side;
      }
      // weapon logic
      const lo = g.loadoutOf(p), prim = lo.primary, sec = lo.secondary;
      const want = prim && !((prim === 'sniper' || prim === 'rail') && dist < 9) && !(prim === 'shotgun' && dist > 26) ? prim : sec;
      if (p.weapon !== want && g.time >= p.reloadUntil && !(p.weapon === sec && want === prim && p.mag[prim] === 0)) g.switchWeapon(p, want);
      if (prim && p.weapon === prim && p.mag[prim] === 0 && dist < 12 && g.time < p.reloadUntil) g.switchWeapon(p, sec);
      if (p.weapon === sec && p.mag[sec] === 0 && prim) g.switchWeapon(p, prim);
      if (p.weapon === 'knife') g.switchWeapon(p, want);
      const yawErr = Math.abs(angDiff(p.yaw, desiredYaw - this.err[0]));
      const pitchErr = Math.abs(p.pitch - (desiredPitch - this.err[1]));
      const cone = this.d.cone + 0.4 / Math.max(3, dist);
      // burst / pause rhythm so lower difficulties don't laser you
      if (this.pauseT > 0) this.pauseT -= dt;
      else { this.burstT += dt; if (this.burstT > this.d.burst * (0.6 + Math.random() * 0.8)) { this.burstT = 0; this.pauseT = this.d.pause * (0.6 + Math.random() * 0.8); } }
      if (dist < 2.1 && g.match.phase === 'play' && g.time > this.reactUntil) {
        g.melee(p, Math.atan2(-dx, -dz), Math.atan2(dy, dh));
      } else if (g.time > this.reactUntil && this.mayFire && this.pauseT <= 0 && yawErr < cone && pitchErr < cone && g.match.phase === 'play' && g.canShoot(p)) {
        const W = WEAPONS[p.weapon];
        const settled = !W.scope || (g.time > this.reactUntil + 0.35 && yawErr < cone * 0.5);
        if ((W.auto || Math.random() < 0.3) && settled) {
          const eyeNow = g.eyeOf(p); this.shotT = g.time;
          if (W.scope) { p.spreadAdd = this.d.snipe; g.fire(p, p.yaw, p.pitch, 1, eyeNow); p.spreadAdd = 0; }
          else { p.spreadMul = this.d.spread; g.fire(p, p.yaw, p.pitch, 0.2, eyeNow); p.spreadMul = 1; }
          p.pitch += W.recoilPitch * 0.5;
        }
      }
    } else if (WEAPONS[p.weapon].mag && p.mag[p.weapon] < WEAPONS[p.weapon].mag * 0.5) {
      const prim = g.loadoutOf(p).primary;
      if (prim && p.weapon !== prim) g.switchWeapon(p, prim);
      g.reload(p);
    }
    // plant / defuse: stop and hold when it's available and nobody is shooting at us
    if (g.plant && g.isHost && g.plant.botHold(this, dt, !!T)) { fwd = 0; right = 0; this.crouchHold = 0.05; }
    if (frozen) { fwd = 0; right = 0; }

    // turn toward desired angles at limited rate
    const turn = this.d.turn * dt * (T ? 1 : 0.7);
    const dyaw = angDiff(desiredYaw, p.yaw);
    p.yaw += Math.max(-turn, Math.min(turn, dyaw * Math.min(1, dt * 14)));
    p.pitch += (desiredPitch - p.pitch) * Math.min(1, dt * 8);
    p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch));

    // stuck detection -> jump, then repath
    this.checkT += dt;
    if (this.checkT > 0.7) {
      const moved = Math.hypot(ms.pos[0] - this.checkPos[0], ms.pos[2] - this.checkPos[2]);
      if ((fwd !== 0 || right !== 0) && moved < 0.6) {
        // stuck: hop and side-step, then repath, and as a last resort snap to the nearest nav node
        this.stuckT++; this.stuckTotal = (this.stuckTotal || 0) + 1; this.wantJump = true;
        this.unstickT = 0.45; this.unstickDir = Math.random() < 0.5 ? -1 : 1;
        if (this.stuckT > 2) { this.path = []; this.pi = 0; this.stuckT = 0; }
        if (this.stuckTotal >= 6 && g.isHost) this._rescue();
      } else { this.stuckT = 0; if (moved > 1.5) this.stuckTotal = 0; }
      this.checkPos = [...ms.pos]; this.checkT = 0;
    }
    if (this.unstickT > 0) { this.unstickT -= dt; right = this.unstickDir; fwd = -0.4; }
    // occasional bunny hop when running a long path
    if (!T && wp && this.path.length - this.pi > 3 && ms.onGround && Math.random() < 0.0009) this.wantJump = true;

    if (this.wantJump) { this.jumpHold = 0.12; this.wantJump = false; }
    if (this.jumpHold > 0) { this.jumpHold -= dt; inp.jump = true; }
    if (this.crouchHold > 0) { this.crouchHold -= dt; inp.crouch = true; }

    // convert move intent (in moveYaw frame) to the movement yaw
    inp.yaw = moveYaw; inp.fwd = fwd; inp.right = right; inp.speedMul = this.d.pace || 1;
    // a bot with a jetpack hops over cover in short bursts when there is open sky above a fight
    if (p.jet > 0 && !frozen) {
      this.jetT = (this.jetT || 0) - dt;
      if (this.jetT <= 0) { this.jetOn = !this.jetOn && !!T && !g.world.raycast(ms.pos[0], ms.pos[1] + 1.8, ms.pos[2], 0, 1, 0, 8); this.jetT = this.jetOn ? 0.9 + Math.random() * 0.7 : 0.8 + Math.random() * 1.4; if (this.jetOn) inp.jump = true; }
      if (this.jetOn && !ms.onGround) inp.jump = true; else if (this.jetOn) inp.jump = Math.random() < 0.5;
    }
    g.inter.jet(p, inp, dt);
    stepMovement(ms, inp, dt, g.world);
  }
}
