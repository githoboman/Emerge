// Over-the-shoulder camera. It only changes where you look from: movement, spread, damage and hitboxes
// are the first-person ones, and shots still leave from your character's eyes, never from the camera.
import * as THREE from 'three';
import { PLAYER, WEAPONS } from './config.js';
import { rayBox } from './physics.js';

// sized for the bigger characters (CHAR_SCALE): higher and further back so they never cover the crosshair
const SIDE = 0.78, UP = 0.62, BACK = 3.5, SIDE_ADS = 0.66, BACK_ADS = 1.8, PAD = 0.16;
const lerp = (a, b, k) => a + (b - a) * k;
const SWITCH = 0.34;                                    // seconds for the camera to travel between views
const smooth = (x) => x * x * (3 - 2 * x);

export class ThirdPerson {
  // blend: 0 is first person, 1 is over the shoulder; the camera glides between them instead of cutting.
  // `on` (aim, muzzle, crosshair) flips halfway, once the camera is mostly there.
  constructor(game) {
    this.g = game; this.on = false; this.want = false; this.blend = 0; this.ease = 0; this.sh = 1; this.shTo = 1;
    this.dist = BACK; this.side = SIDE; this.mark = document.getElementById('aimblock'); this.blocked = null;
  }

  // your own body for third person; built hidden while the match loads so the first switch doesn't hitch
  body() {
    const g = this.g, L = g.local; if (L.avatar) return; g._newAvatar(L); const r = L.avatar.root; L.avatar.tag.visible = false; L.avatar.own = true;
    // compile its shaders now (compile only looks at visible things, and only at the moment it is called)
    try { r.visible = true; const c = g.renderer.compileAsync ? g.renderer.compileAsync(r, g.camera, g.scene) : g.renderer.compile(r, g.camera, g.scene); if (c && c.catch) c.catch(() => { }); } catch { }
    r.visible = false;
  }

  // the other shoulder (hold the view button)
  swapShoulder() { this.shTo = -this.shTo; }

  // follow the setting
  sync(dt = 1 / 60) {
    const g = this.g, L = g.local, want = g.settings.view === 'tp';
    if (want && !L.avatar) this.body();
    if (want && !this.want && this.blend === 0) { this.dist = BACK; this.side = SIDE; }
    this.want = want;
    const step = Math.min(dt, 1 / 30);   // one slow frame can't skip the move
    this.blend = Math.max(0, Math.min(1, this.blend + (want ? step : -step) / SWITCH)); this.ease = smooth(this.blend);
    this.on = this.blend > 0.5;
    this.sh += (this.shTo - this.sh) * Math.min(1, dt * 9);
    if (this.blend === 0 && L.avatar && L.avatar.root.visible) L.avatar.root.visible = false;
    if (!this.on && this.mark.style.display !== 'none') this.mark.style.display = 'none';
  }
  // how far the first-person gun has dipped out of view (0 = fully shown)
  get dip() { return smooth(Math.min(1, this.blend * 2)); }

  // clear distance from a towards a + d * len, keeping a small body around the camera
  _free(a, d, len) {
    let t = len;
    const r = [d[2], 0, -d[0]], rl = Math.hypot(r[0], r[2]) || 1;
    for (const [s, u] of [[0, 0], [1, 0.7], [-1, 0.7], [1, -0.7], [-1, -0.7]]) {
      const h = this.g.world.raycast(a[0] + r[0] / rl * s * PAD, a[1] + u * PAD, a[2] + r[2] / rl * s * PAD, d[0], d[1], d[2], len + PAD);
      if (h) t = Math.min(t, Math.max(0, h.t - PAD));
    }
    return t;
  }

  // cam already sits at the first-person eye with the right rotation; pull it back over the shoulder
  place(cam, v, W, dt) {
    const scope = W.scope ? Math.max(0, (v.ads - 0.45) / 0.55) : 0;        // scoped rifles move in to the eye, so the scope itself stays the same
    const ads = W.scope ? 0 : v.ads, keep = 1 - scope;
    const e = [cam.position.x, cam.position.y, cam.position.z], yaw = v.yaw + v.recoilYaw, pitch = v.pitch + v.recoil;
    const k = this.ease, s = this.sh >= 0 ? 1 : -1, sa = Math.abs(this.sh);
    cam.rotation.z *= lerp(1, 0.35, k);
    const right = [Math.cos(yaw) * s, 0, -Math.sin(yaw) * s], f = this.g.forward(yaw, pitch);
    const up = this._free(e, [0, 1, 0], UP * keep * k); e[1] += up;
    // walls are measured at the full distances; the switch then scales them, so gliding in never snaps
    const side = this._free(e, right, lerp(SIDE, SIDE_ADS, ads) * keep * sa);
    this.side = side < this.side ? side : lerp(this.side, side, Math.min(1, dt * 8));
    const sd = this.side * k, p = [e[0] + right[0] * sd, e[1], e[2] + right[2] * sd];
    const back = this._free(p, [-f[0], -f[1], -f[2]], lerp(BACK, BACK_ADS, ads) * keep);
    this.dist = back < this.dist ? back : lerp(this.dist, back, Math.min(1, dt * 7));   // snap in front of walls, ease back out
    const d = this.dist * k;
    cam.position.set(p[0] - f[0] * d, p[1] - f[1] * d, p[2] - f[2] * d);
    this.pose = { c: [cam.position.x, cam.position.y, cam.position.z], yaw, pitch };
  }

  // direction from the character's eye to the point under the crosshair
  aim(yaw, pitch) {
    const g = this.g, L = g.local, e = g.eyeOf(L), d = g.forward(yaw, pitch), c = this.pose ? this.pose.c : e;
    this.blocked = null;
    const t0 = Math.max(0, (e[0] - c[0]) * d[0] + (e[1] - c[1]) * d[1] + (e[2] - c[2]) * d[2]) + 0.35;   // ignore anything between the camera and the character
    const o = [c[0] + d[0] * t0, c[1] + d[1] * t0, c[2] + d[2] * t0];
    const h = g.world.raycast(o[0], o[1], o[2], d[0], d[1], d[2], 250);
    let t = h ? h.t : 250;
    for (const q of g.players.values()) {
      if (q === L || !q.alive || q.afk || !g.isEnemy(L, q)) continue;
      const hb = g.hitboxes(q);
      for (const k of ['head', 'body']) { const r = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], hb[k][0], hb[k][1]); if (r && r.t < t) t = r.t; }
    }
    t = Math.max(t, 1.2);
    const x = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], v = [x[0] - e[0], x[1] - e[1], x[2] - e[2]], l = Math.hypot(...v);
    const b = g.world.raycast(e[0], e[1], e[2], v[0] / l, v[1] / l, v[2] / l, l - 0.5);
    if (b && l - b.t > 0.8) this.blocked = [e[0] + v[0] / l * b.t, e[1] + v[1] / l * b.t, e[2] + v[2] / l * b.t];
    return [Math.atan2(-v[0], -v[2]), Math.asin(Math.max(-1, Math.min(1, v[1] / l)))];
  }

  muzzle() { const v = this.g.local.avatar.muzzleWorld(); return [v.x, v.y, v.z]; }

  update(dt) {
    const g = this.g, L = g.local, av = L.avatar; if (this.blend <= 0 || !av) return;
    const a = g.acc / (1 / 120), pos = [0, 1, 2].map(i => L.prevPos[i] + (L.ms.pos[i] - L.prevPos[i]) * a);
    pos[1] += g.view.step;                                                // same stair smoothing as the camera
    av.update(dt, { pos, yaw: L.yaw, pitch: L.pitch, vel: L.ms.vel, crouched: L.ms.crouching, airborne: !L.ms.onGround, sliding: L.ms.sliding, zip: !!L.zip, jet: L.jet > 0, alive: L.alive, weapon: L.weapon, aim: g.view.ads > 0.3 || g.input.mouseL, reload: g.time < L.reloadUntil });
    av.tag.visible = false; av.setDetail(g.settings.quality === 'low' ? 1 : 2);
    av.root.visible = !(L.alive && (this.dist * this.ease < 0.75 || g.scoped || (g.view.ads > 0.6 && WEAPONS[L.weapon].scope)));   // too close: don't fill the screen with fur
    // a cross where the shot would really land when cover is in the way
    let show = false;
    if (this.blocked && L.alive && !g.scoped) {
      const q = new THREE.Vector3(...this.blocked).project(g.camera);
      if (q.z < 1) { show = true; this.mark.style.transform = `translate(${((q.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - q.y) / 2 * innerHeight).toFixed(1)}px)`; }
    }
    if ((this.mark.style.display === 'block') !== show) this.mark.style.display = show ? 'block' : 'none';
  }
}
