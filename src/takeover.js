// TAKEOVER: five zones, two big teams. Stand in a zone to take it; every zone you hold pays points each
// second and the centre pays double. The host owns the state and broadcasts it.
import * as THREE from 'three';
import { TEAMS } from './modes.js';
import { sfx } from './audio.js';

const RATE = 1 / 5;                     // one attacker flips a neutral zone in 5 s
const GREY = new THREE.Color('#f4f1ea');

function letter(id) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(64, 4); x.lineTo(124, 64); x.lineTo(64, 124); x.lineTo(4, 64); x.closePath(); x.fill();
  x.lineWidth = 7; x.strokeStyle = 'rgba(20,24,34,0.85)'; x.stroke(); x.fillStyle = '#141822'; x.font = '900 62px "Bowlby One", Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(id, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Takeover {
  constructor(game) {
    this.g = game; this.acc = 0; this.sendT = 0;
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.zones = game.map.zones.map(z => {
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, 1.5, 56, 1, true), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(GREY) }, k: { value: 0.5 }, t: { value: 0 } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 col; uniform float k; uniform float t; varying vec2 vU; void main(){ float s = 0.75 + 0.25 * sin(vU.x * 180.0 + t * 3.0); gl_FragColor = vec4(col, pow(1.0 - vU.y, 2.2) * k * s); }',
      }));
      wall.position.set(z.pos[0], z.pos[1] + 0.8, z.pos[2]); this.group.add(wall);
      const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: letter(z.id), transparent: true, depthTest: false, fog: false, sizeAttenuation: false })); mark.scale.setScalar(0.065); mark.renderOrder = 20;
      mark.position.set(z.pos[0], z.pos[1] + z.h + 2.6, z.pos[2]); this.group.add(mark);
      return { ...z, owner: null, p: 0, A: 0, B: 0, wall, mark, value: z.id === 'C' ? 2 : 1 };
    });
  }
  reset() { for (const z of this.zones) { z.owner = null; z.p = 0; z.A = z.B = 0; } this.acc = 0; if (this.g.net && this.g.isHost) this.send(); }
  inZone(z, q) { return Math.hypot(q[0] - z.pos[0], q[2] - z.pos[2]) < z.r && q[1] > z.pos[1] - 1.5 && q[1] < z.pos[1] + z.h; }
  zoneOf(p) { const q = this.g.posOf(p); return this.zones.find(z => this.inZone(z, q)) || null; }
  held(t) { return this.zones.filter(z => z.owner === t); }

  host(dt) {
    const g = this.g; if (g.match.phase !== 'play') return;
    for (const z of this.zones) { z.A = z.B = 0; }
    const inside = new Map();
    for (const p of g.players.values()) { if (!p.alive || p.afk || !p.team) continue; const z = this.zoneOf(p); if (z) { z[p.team]++; if (!inside.has(z)) inside.set(z, []); inside.get(z).push(p); } }
    for (const z of this.zones) {
      const n = z.A - z.B;
      if (z.A && z.B && n === 0) continue;                         // evenly contested: frozen
      if (!z.A && !z.B) { const home = z.owner === 'A' ? 1 : z.owner === 'B' ? -1 : 0; z.p += Math.sign(home - z.p) * Math.min(Math.abs(home - z.p), dt * 0.08); continue; }
      const team = n > 0 ? 'A' : 'B', dir = n > 0 ? 1 : -1, prev = z.p;
      z.p = Math.max(-1, Math.min(1, z.p + dir * RATE * (1 + 0.4 * (Math.min(4, Math.abs(n)) - 1)) * dt));
      if (z.owner && z.owner !== team && Math.sign(z.p) === dir && Math.sign(prev) !== dir) this.flip(z, null, team);
      if (z.owner !== team && z.p === dir) {
        const by = (inside.get(z) || []).filter(p => p.team === team);
        for (const p of by) { p.score += 150; p.caps = (p.caps || 0) + 1; }
        this.flip(z, team, team, by[0] && by[0].id);
      }
    }
    this.acc += dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      for (const z of this.zones) if (z.owner) g.teamScore[z.owner] += z.value;
      const L = g.match.killLimit;
      if (L && Math.max(g.teamScore.A, g.teamScore.B) >= L) { g._endRound(); return; }
    }
    if (g.net && g.time - this.sendT > 0.2) this.send();
  }
  flip(z, owner, team, by) {
    z.owner = owner;
    if (this.g.net) { this.send(); this.g.net.send('tzf', { z: z.id, o: owner, t: team, by }); }
    this.onFlip(z.id, owner, team, by);
  }
  send() { this.sendT = this.g.time; this.g.net.send('tz', this.zones.map(z => [z.owner || 0, Math.round(z.p * 100), z.A, z.B])); }
  onNet(d) { d.forEach((v, i) => { const z = this.zones[i]; if (z) { z.owner = v[0] || null; z.p = v[1] / 100; z.A = v[2]; z.B = v[3]; } }); }
  onFlip(id, owner, team, by) {
    const g = this.g, z = this.zones.find(q => q.id === id); if (!z) return;
    const mine = g.local.team, p = by && g.players.get(by), T = TEAMS[owner || team];
    if (owner) {
      g.hud.feedText(`${T.name} took ${z.name}`, T.color);
      g.effects.ring([z.pos[0], z.pos[1] + 1, z.pos[2]], T.color);
      if (p && g.local.alive && g.local.team === owner && this.zoneOf(g.local) === z) { g.hud.announce('ZONE SECURED', `${z.name} · +150`); }
      sfx.zone(owner === mine);
      if (this.held(owner).length === 5) g.hud.announce(`${T.name} HOLDS EVERYTHING`, 'All five zones');
    } else if (mine !== team) { g.hud.notice(`LOSING ${z.name}`); sfx.zone(false); }
  }

  // spawn points near zones the team already holds, so nobody jogs across the whole map every time
  spawnPool(team, base) {
    const near = this.g.map.spawns.filter(s => this.zones.some(z => z.owner === team && Math.hypot(z.pos[0] - s[0], z.pos[2] - s[2]) < 24 && !(team === 'A' ? z.B : z.A)));
    return near.length >= 2 ? [...near, ...base.slice(0, 3)] : base;
  }

  botObjective(bot) {
    const g = this.g, p = bot.p, me = p.ms.pos; let z = bot.zone && this.zones.find(q => q.id === bot.zone);
    const safe = (q) => q.owner === p.team && !(p.team === 'A' ? q.B : q.A) && Math.abs(q.p) > 0.95;
    if (!z || (safe(z) && g.time > (bot.zoneT || 0))) {
      let best = null, bs = Infinity;
      for (const q of this.zones) {
        const d = Math.hypot(q.pos[0] - me[0], q.pos[2] - me[2]);
        const mates = g.bots.filter(b => b !== bot && b.p.team === p.team && b.zone === q.id).length;
        const s = d + mates * 22 + (safe(q) ? 70 : 0) - (q.value > 1 ? 14 : 0) + Math.random() * 26; if (s < bs) { bs = s; best = q; }
      }
      z = best; bot.zone = z.id; bot.zoneT = g.time + 4 + Math.random() * 5; bot.spot = null;
    }
    if (!bot.spot || bot.spotZ !== z.id) {
      const near = g.map.nav.nodes.filter(n => Math.hypot(n.p[0] - z.pos[0], n.p[2] - z.pos[2]) < z.r - 1.2 && n.p[1] >= z.pos[1] - 1 && n.p[1] < z.pos[1] + z.h - 1 && n.id[0] !== 'p');
      bot.spot = near.length ? near[Math.floor(Math.random() * near.length)].p : z.pos; bot.spotZ = z.id;
    }
    const inside = this.inZone(z, me);
    if (inside && g.time > (bot.spotT || 0)) { bot.spotT = g.time + 2.5 + Math.random() * 3; bot.spotZ = null; }
    return { pos: bot.spot, urgent: !inside && !bot.target, idle: inside };
  }

  hudState() {
    const L = this.g.local, here = L.alive ? this.zoneOf(L) : null;
    return { mine: L.team, zones: this.zones.map(z => ({ id: z.id, owner: z.owner, p: z.p, hot: !!(z.A && z.B), here: z === here })), here: here && { name: here.name, owner: here.owner, p: here.p, contested: here.A > 0 && here.B > 0 } };
  }
  update(dt) {
    const c = new THREE.Color();
    for (const z of this.zones) {
      const t = z.p > 0 ? 'A' : 'B'; c.set(TEAMS[t].color).lerp(GREY, 1 - Math.min(1, Math.abs(z.p) * 1.1));
      const u = z.wall.material.uniforms; u.col.value.lerp(c, Math.min(1, dt * 6)); u.t.value = this.g.time; u.k.value = z.A && z.B ? 0.6 + 0.35 * Math.sin(this.g.time * 10) : 0.62;
      z.mark.material.color.copy(z.owner ? c.set(TEAMS[z.owner].color) : GREY); z.mark.material.opacity = 0.9;
    }
  }
  dispose() { this.g.scene.remove(this.group); for (const z of this.zones) { z.wall.geometry.dispose(); z.wall.material.dispose(); z.mark.material.map.dispose(); z.mark.material.dispose(); } }
}
