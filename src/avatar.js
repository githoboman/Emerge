// Animated character: one procedural, direction-aware rig that every member of the cast hangs off.
import { jetMesh } from './interact.js';
import * as THREE from 'three';
import { CHARACTERS, charOf, dress } from './characters.js';
import { fusePart } from './sculpt.js';
import { CHAR_MAT, strandMesh } from './surface.js';
import { worldGun, warmWorldGuns } from './viewmodel.js';


const shared = {};
function mat(color, emissive, extra = {}) {
  const k = color + (emissive || '') + JSON.stringify(extra);
  if (!shared[k]) shared[k] = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.1, emissive: emissive || '#000', emissiveIntensity: emissive ? 1.3 : 0, ...extra });
  return shared[k];
}
function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
const lerp = (a, b, k) => a + (b - a) * k;

export function makeNameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '400 27px "Bowlby One", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(240, g.measureText(text).width + 28);
  g.fillStyle = 'rgba(10,14,24,0.55)';
  g.beginPath(); g.roundRect ? g.roundRect(128 - w / 2, 12, w, 40, 10) : g.rect(128 - w / 2, 12, w, 40); g.fill();
  g.fillStyle = color; g.fillRect(128 - w / 2, 12, 5, 40);
  g.fillStyle = '#fff'; g.fillText(text, 128 + 3, 33);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  s.scale.set(1.5, 0.375, 1);
  return s;
}

// Side markers over heads: a red arrow on every enemy (hidden behind walls), a small blue one on teammates
// (seen through walls, so you always know where your team is). Fixed size on screen, so far enemies still read.
const MARK_TEX = {};
// A red outline round a foe's whole body, the same few pixels wide at any distance (each body part drawn again,
// pushed out along its normals, back faces only, so just the rim shows). Walls still hide it.
function outlineMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 0.0055 }, uA: { value: 1 }, uC: { value: new THREE.Color('#ff2d45') } },
    vertexShader: `uniform float uW; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal);
      mv.xyz += n * uW * max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uA; uniform vec3 uC; void main() { gl_FragColor = vec4(uC, uA); }`,
    side: THREE.BackSide, transparent: true, depthWrite: false,
  });
}

function markTex(kind) {
  if (MARK_TEX[kind]) return MARK_TEX[kind];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const col = kind === 'foe' ? '#ff2d45' : '#3aa0ff';
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(10,10,20,0.85)'; g.fillStyle = col;
  g.beginPath();
  if (kind === 'foe') { g.moveTo(8, 12); g.lineTo(56, 12); g.lineTo(32, 54); } else { g.arc(32, 32, 16, 0, Math.PI * 2); }
  g.closePath(); g.stroke(); g.fill();
  if (kind === 'foe') { g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(17, 17); g.lineTo(47, 17); g.lineTo(32, 26); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (MARK_TEX[kind] = t);
}

// where each weapon sits and where the hands go (weapon space, before scaling)
const GUN = 0.84;
const HOLD = {
  rifle: { r: [0, -0.09, 0.065], l: [-0.008, -0.055, -0.38] }, sniper: { r: [0, -0.08, 0.1], l: [0, -0.03, -0.36] }, smg: { r: [0, -0.08, 0.03], l: [-0.004, -0.06, -0.31] },
  shotgun: { r: [0, -0.08, 0.115], l: [-0.006, -0.03, -0.38] }, pistol: { r: [0, -0.075, 0.04], l: [-0.03, -0.085, 0.035], z: -0.2 }, hcannon: { r: [0, -0.08, 0.04], l: [-0.034, -0.085, 0.035], z: -0.2 },
  volt: { r: [0, -0.085, 0.06], l: [-0.006, -0.05, -0.27] }, lmg: { r: [0, -0.09, 0.1], l: [-0.01, -0.06, -0.4] }, rail: { r: [0, -0.08, 0.09], l: [0, -0.045, -0.36] }, firefly: { r: [0, -0.075, 0.04], l: [-0.03, -0.085, 0.035], z: -0.2 },
  knife: { r: [0, 0, 0.02], l: null, z: -0.16 },
};
const UPPER = 0.29, LOWER = 0.285, THIGH = 0.41, SHIN = 0.455;
const E1 = new THREE.Euler(0, 0, 0, 'YXZ'), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QT = new THREE.Quaternion();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (x) => x * x * (3 - 2 * x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LEG = [0, 0];
// thigh and knee angles that put a foot `f` ahead of the hip and `d` below it
function leg(f, d) {
  const L = clamp(Math.hypot(f, d), 0.2, THIGH + SHIN - 0.004);
  LEG[0] = Math.atan2(f, d) + Math.acos(clamp((THIGH * THIGH + L * L - SHIN * SHIN) / (2 * THIGH * L), -1, 1));
  LEG[1] = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - L * L) / (2 * THIGH * SHIN), -1, 1)) - Math.PI;
  return LEG;
}
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), M1 = new THREE.Matrix4(), HALF = new THREE.Quaternion();

// two-bone IK: put the hand of `arm` at point t (torso space), elbow swinging towards `hint`
function reach(arm, t, hint) {
  const d = V1.copy(t).sub(arm.sh.position), L = Math.min(d.length(), UPPER + LOWER - 0.004); d.normalize();
  const ca = (UPPER * UPPER + L * L - LOWER * LOWER) / (2 * UPPER * L), a = Math.acos(Math.max(-1, Math.min(1, ca)));
  const n = V2.copy(hint).addScaledVector(d, -hint.dot(d)).normalize();                // elbow direction, square to the reach
  const up = V3.copy(d).multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)).negate();   // local +Y runs from elbow to shoulder
  const x = V4.copy(n).cross(d).normalize();
  M1.makeBasis(x, up, n.copy(x).cross(up)); arm.sh.quaternion.setFromRotationMatrix(M1);
  const cb = (UPPER * UPPER + LOWER * LOWER - L * L) / (2 * UPPER * LOWER);
  arm.el.rotation.set(Math.PI - Math.acos(Math.max(-1, Math.min(1, cb))), 0, 0);
}

export class Avatar {
  constructor(color, name, char = 'hopbot', bust = false, shirt = null) {
    this.color = color;
    this.char = charOf(char);
    this.root = new THREE.Group();
    this.body = group(this.root);                        // falls over on death
    this.hips = group(this.body, 0, 0.9, 0);
    // the rig: thigh -> knee, torso -> head, shoulder -> elbow (arms are posed to hold the weapon)
    this.legs = [-1, 1].map(sx => { const th = group(this.hips, sx * 0.13, -0.04, 0); return { th, kn: group(th, 0, -0.41, 0) }; });
    this.torso = group(this.hips, 0, 0.08, 0);
    this.head = group(this.torso, 0, 0.52, 0);
    this.arms = [-1, 1].map(sx => { const sh = group(this.torso, sx * 0.31, 0.42, 0); return { sh, el: group(sh, 0, -0.29, 0) }; });
    this.shirt = shirt; dress(this, CHARACTERS[this.char], mat, color, mat('#0b0c10', color), shirt);
    // weapon pivot at chest
    this.gunPivot = group(this.torso, 0.1, 0.33, -0.1); this.gunPivot.rotation.order = 'YXZ';
    this.guns = {}; if (!bust) warmWorldGuns(color, CHAR_MAT);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.02, -0.56); this.gunPivot.add(this.muzzle);

    this.tag = makeNameTag(name, color);
    this.tag.position.y = 2.35;
    this.root.add(this.tag);

    // fuse each animated part into one sculpted mesh, with fur strands as a second, close-up-only mesh
    const tint = new THREE.Color(color), parts = []; this.strands = []; this.lod = [[], []];
    (bust ? this.head : this.root).traverse(o => { if (o.children.some(c => c.isMesh)) parts.push(o); });
    if (bust) for (const o of [this.hips, this.torso]) for (const c of [...o.children]) if (c.isMesh) o.remove(c);
    parts.forEach((o, i) => {
      const key = this.char + (bust ? 'b' : '') + (shirt ? shirt : '') + i, f = fusePart(o, key, tint, CHAR_MAT); if (!f) return;
      const lo = bust ? null : fusePart(o, key, tint, CHAR_MAT, true);
      for (const m of f.mesh.userData.parts) o.remove(m);
      [f, lo].forEach((q, j) => { if (!q) return; q.mesh.userData.parts = null; q.mesh.castShadow = true; q.mesh.visible = j === 0; o.add(q.mesh); this.lod[j].push(q.mesh); });
      if (f.hair) { const h = strandMesh(f.mesh, f.hair); h.visible = false; o.add(h); this.strands.push(h); }
    });
    this.hand = { l: new THREE.Vector3(), r: new THREE.Vector3() }; this.handed = false;

    this.phase = 0; this.t = Math.random() * 20;
    this.w = { air: 0, slide: 0, crouch: 0, relax: 0 };     // how much of each state shows right now
    this.move = 0; this.lean = [0, 0]; this.land = 0; this.vy = 0; this.back = false;
    this.kick = 0; this.meleeT = 0; this.alert = 0;
    this.dead = false; this.deathT = 0; this.weapon = 'rifle';
  }

  // 'foe', 'mate' or null; called every frame by the game, cheap when nothing changes
  setSide(kind) {
    if (kind === this._side) return; this._side = kind;
    if (!kind) { if (this.mark) this.mark.visible = false; return; }
    if (!this.mark) { this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, sizeAttenuation: false })); this.mark.renderOrder = 6; this.root.add(this.mark); }
    const m = this.mark.material; m.map = markTex(kind); m.depthTest = kind === 'foe'; m.depthWrite = false; m.needsUpdate = true;
    const s = kind === 'foe' ? 0.04 : 0.022; this.mark.scale.set(s, s, 1); this.mark.visible = !this.dead;
    if (this.outline && kind !== 'foe') { this.outline.visible = false; for (const m of this.outline.meshes) m.visible = false; }
  }

  // dist: metres from the camera. Only foes get the outline: none up close, full from 17 m where they get lost in the scenery
  setFar(dist) {
    const a = this._side === 'foe' && !this.dead ? Math.min(1, Math.max(0, (dist - 7) / 10)) : 0;
    if (!a) { if (this.outline && this.outline.visible) { this.outline.visible = false; for (const m of this.outline.meshes) m.visible = false; } return; }
    if (!this.outline) {
      const m = this.outline = { mat: outlineMat(), meshes: [], visible: false };
      for (const src of [...this.lod[0], ...this.lod[1]]) { const o = new THREE.Mesh(src.geometry, m.mat); o.renderOrder = 2; o.raycast = () => { }; src.add(o); m.meshes.push(o); }
    }
    const o = this.outline;
    if (!o.visible) { o.visible = true; for (const m of o.meshes) m.visible = true; }
    o.mat.uniforms.uA.value = a;
  }

  setName(name, color) {
    this.root.remove(this.tag);
    this.tag.material.map.dispose(); this.tag.material.dispose();
    this.tag = makeNameTag(name, color); this.tag.position.y = 2.35; this.root.add(this.tag);
  }

  // jetpack on the back, only while someone carries one
  _jet(on) {
    if (!on && !this.pack) return;
    if (!this.pack) { this.pack = jetMesh(); this.pack.scale.setScalar(1.15); this.pack.position.set(0, 0.24, 0.31); this.torso.add(this.pack); }
    this.pack.visible = on;
  }
  shoot() { this.kick = 1; this.alert = 1.3; }
  melee() { this.meleeT = 0.32; this.alert = 0.8; }
  toss() { this.tossT = 0.36; }
  // 2: sculpted body with fur strands, 1: without strands, 0: the light far-away version
  setDetail(n) {
    if (this._det === n) return;
    this._det = n; for (const h of this.strands) h.visible = n > 1;
    if (this.lod[1].length) { for (const m of this.lod[0]) m.visible = n > 0; for (const m of this.lod[1]) m.visible = n < 1; }
  }
  _gun(id) {
    if (!HOLD[id]) return null;
    if (!this.guns[id]) { const w = worldGun(id, this.color, CHAR_MAT); w.mesh.scale.setScalar(GUN); this.gunPivot.add(w.mesh); this.guns[id] = w; }
    return this.guns[id];
  }

  // st: {pos, yaw, pitch, vel, crouched, airborne, sliding, alive, weapon, aim, reload, zip, wave}
  update(dt, st) {
    this._jet(!!st.jet && st.alive);
    const [LL, LR] = this.legs, [AL, AR] = this.arms, ease = (r) => 1 - Math.exp(-r * dt);
    // ---- death / respawn
    if (!st.alive) {
      if (!this.dead) { this.dead = true; this.deathT = 0; this.fallDir = Math.random() < 0.5 ? 1 : -1; }
      this.deathT += dt;
      const e = Math.min(1, this.deathT / 0.45) ** 2, j = ease(9);
      this.body.rotation.x = this.fallDir * e * 1.45;
      this.body.position.y = -e * 0.15;
      // limbs let go: knees fold, arms fly out
      LL.th.rotation.x = lerp(LL.th.rotation.x, 0.7, j); LL.kn.rotation.x = lerp(LL.kn.rotation.x, -1.2, j); LR.th.rotation.x = lerp(LR.th.rotation.x, -0.25, j); LR.kn.rotation.x = lerp(LR.kn.rotation.x, -0.6, j);
      [AL, AR].forEach((A, i) => { const s = i ? 1 : -1; Q1.setFromEuler(E1.set(-this.fallDir * 1.1, 0, s * 1.5)); A.sh.quaternion.slerp(Q1, j); A.el.rotation.x = lerp(A.el.rotation.x, 0.5, j); });
      this.tag.visible = false; if (this.mark) this.mark.visible = false;
      this.root.visible = this.deathT < 1.6;
      return;
    }
    if (this.dead) { this.dead = false; this.body.rotation.set(0, 0, 0); this.body.position.y = 0; this.tag.visible = true; if (this.mark) this.mark.visible = !!this._side; this.hipYaw = st.yaw; }
    this.root.visible = true;
    this.root.position.set(st.pos[0], st.pos[1], st.pos[2]);
    this.root.rotation.y = st.yaw;
    this.t += dt;

    // ---- what the body is doing, in its own frame
    const W = this.w, t = this.t, sy = Math.sin(st.yaw), cy = Math.cos(st.yaw);
    const fwd = st.vel[0] * -sy + st.vel[2] * -cy, side = st.vel[0] * cy + st.vel[2] * -sy, speed = Math.hypot(st.vel[0], st.vel[2]);
    W.air = lerp(W.air, st.airborne && !st.sliding ? 1 : 0, ease(st.airborne ? 16 : 22)); W.slide = lerp(W.slide, st.sliding ? 1 : 0, ease(14)); W.crouch = lerp(W.crouch, st.crouched && !st.sliding ? 1 : 0, ease(13));
    if (this.wasAir && !st.airborne) this.land = clamp(-this.vy / 11, 0.15, 1);          // knees take the landing
    this.wasAir = st.airborne; this.vy = st.vel[1]; this.land *= Math.exp(-dt * 7);
    this.move = lerp(this.move, clamp(speed / 1.6, 0, 1), ease(14));
    const run = clamp(speed / 7.2, 0, 1.1), M = this.move, cr = W.crouch;

    // ---- hips turn the way you run; standing, the feet stay planted and step round when the aim moves away
    if (this.hipYaw === undefined) this.hipYaw = st.yaw;
    if (speed > 0.8) {
      const way = Math.atan2(-side, fwd), lim = this.back ? 1.35 : 1.95; this.back = Math.abs(way) > lim;
      const h = this.back ? wrap(way + Math.PI) : way;
      this.hipYaw += wrap(st.yaw + clamp(h, -1.15, 1.15) - this.hipYaw) * ease(11); this.turning = false;
    } else {
      const off = wrap(st.yaw - this.hipYaw); if (Math.abs(off) > 0.5) this.turning = true; else if (Math.abs(off) < 0.06) this.turning = false;
      if (this.turning) this.hipYaw += off * ease(7);
    }
    this.hipYaw = st.yaw + clamp(wrap(this.hipYaw - st.yaw), -1.25, 1.25);
    this.shuffle = lerp(this.shuffle || 0, this.turning ? 1 : 0, ease(12));
    const H = this.hipYaw - st.yaw;

    // ---- legs: each foot is planted while it carries weight, then swings through
    const cycle = lerp(lerp(1.35, 3.05, clamp(run, 0, 1)), 1.15, cr), duty = lerp(0.62, 0.4, run);
    if (!st.airborne && !st.sliding) this.phase = (this.phase + speed * dt / cycle) % 1;
    const U = this.phase, reach1 = Math.min(cycle * duty, lerp(0.86, 0.56, cr)) / 2, dir = this.back ? -1 : 1, ph = U * Math.PI * 2, swing = Math.sin(ph - duty * Math.PI);
    const breathe = Math.sin(t * 1.9), drift = Math.sin(t * 0.55), mid = Math.cos((U - duty / 2) * Math.PI * 4);
    let hipY = lerp(0.885 - 0.035 * run * M - 0.04 * run * M * mid + breathe * 0.004 * (1 - M), 0.5 - 0.02 * M * mid, cr) - this.land * 0.2 * (1 - cr * 0.6);
    hipY = lerp(lerp(hipY, 0.9, W.air), 0.46, W.slide);
    const rise = clamp(st.vel[1] / 5, -1, 1), pedal = Math.sin(t * 7) * 0.12;
    [LL, LR].forEach((g, i) => {
      const s = i ? 1 : -1, u = (U + (i ? 0.5 : 0)) % 1, down = u < duty, q = down ? 0 : (u - duty) / (1 - duty);
      let f = down ? reach1 - 2 * reach1 * u / duty : -reach1 + 2 * reach1 * smooth(q); const up = down ? 0 : Math.sin(Math.PI * Math.pow(q, 0.75)) * lerp(0.1 + 0.3 * run, 0.12, cr);
      if (!down) f -= Math.sin(Math.PI * Math.min(1, q * 1.5)) * 0.16 * run * (1 - cr);      // heel comes up behind
      const still = -s * lerp(0.09, 0.2, cr), lift = Math.max(0, Math.sin(t * 13 + (i ? Math.PI : 0))) * 0.09 * this.shuffle;
      const y = lerp(lift, up, M), x = leg(lerp(still, f * dir, M), hipY - 0.04 - y);
      let th = x[0], kn = x[1];
      th = lerp(th, i ? lerp(0.12, -0.25, (rise + 1) / 2) - pedal : lerp(0.45, 1.05, (rise + 1) / 2) + pedal, W.air); kn = lerp(kn, i ? lerp(-0.45, -0.95, (rise + 1) / 2) : lerp(-0.6, -1.45, (rise + 1) / 2), W.air);
      th = lerp(th, i ? 0.35 : 1.35, W.slide); kn = lerp(kn, i ? -1.75 : -0.2, W.slide);
      g.th.rotation.set(th, 0, s * lerp(0.05, 0.16, cr) * (1 - M * 0.7) - drift * 0.03 * (1 - M)); g.kn.rotation.x = kn;
    });
    this.hips.position.set(drift * 0.026 * (1 - M) * (1 - W.air) + swing * 0.018 * run * M, hipY, 0);
    this.hips.rotation.set(0, H + swing * 0.1 * run * M * dir, swing * 0.05 * run * M);

    // ---- upper body: leans into the run and into turns, shoulders work against the hips
    const melee = this.meleeT > 0, show = melee ? 'knife' : st.weapon, gun = this._gun(show), hold = HOLD[show];
    if (show !== this.shown) { this.shown = show; for (const k in this.guns) this.guns[k].mesh.visible = k === show; if (gun) this.muzzle.position.copy(gun.muzzle).multiplyScalar(GUN); }
    this.kick = Math.max(0, this.kick - dt * 10); this.alert = Math.max(0, this.alert - dt);
    if (melee) this.meleeT -= dt;
    if (this.tossT > 0) this.tossT -= dt;
    this.load = lerp(this.load || 0, st.reload ? 1 : 0, ease(9));
    // running with nothing to shoot at: the weapon comes down and the arms swing; it is back on target the moment it is needed
    const easy = speed > 4 && !st.crouched && !st.sliding && !st.airborne && !st.aim && !st.reload && !st.zip && !melee && !(this.tossT > 0) && this.alert <= 0;
    W.relax = lerp(W.relax, easy ? 1 : 0, ease(easy ? 6 : 24));
    const rx = W.relax, pump = swing * run * M, two = hold && hold.l, small = hold && hold.z, knife = show === 'knife';
    const stance = (two && !small ? 0.42 : two ? 0.12 : 0.2) * (1 - rx * 0.6), arc = melee ? Math.sin((1 - this.meleeT / 0.32) * Math.PI) : 0;
    this.lean[0] = lerp(this.lean[0], st.sliding ? 0.38 : st.airborne ? -0.1 : -fwd * 0.024 - cr * 0.22, ease(9)); this.lean[1] = lerp(this.lean[1], -side * 0.022, ease(9));
    Q1.copy(this.hips.quaternion.setFromEuler(this.hips.rotation)).invert();
    QT.setFromEuler(E1.set(this.lean[0] + breathe * 0.012 * (1 - M) + this.kick * 0.035 - this.land * 0.22, -stance + H * 0.3 - pump * dir * (0.1 + rx * 0.16), this.lean[1] - drift * 0.012 * (1 - M)));
    this.torso.quaternion.copy(Q1).multiply(QT);
    Q2.copy(QT).invert();
    this.head.quaternion.copy(Q2).multiply(Q1.setFromEuler(E1.set(clamp(st.pitch * 0.65, -0.75, 0.75) + mid * 0.02 * run * M, this.alert || st.aim ? 0 : Math.sin(t * 0.43) * 0.12 * (1 - M), 0)));

    // ---- weapon: points exactly along the aim, whatever the body under it does
    const G = this.gunPivot, hint = this._hint || (this._hint = new THREE.Vector3()), sway = 1 - 0.75 * (this.alert > 0 || st.aim ? 1 : 0);
    if (st.zip) G.rotation.set(-1.2, 0, 0);
    else G.quaternion.copy(Q2).multiply(Q1.setFromEuler(E1.set(
      st.pitch * (1 - rx) - rx * (small ? 0.55 : 0.34) - this.load * 0.35 + (breathe * 0.008 * (1 - M) + mid * 0.02 * run * M) * sway,
      arc * 0.9 - (knife && melee ? 0.4 : 0) + rx * ((small ? 0.1 : 0.72) + pump * 0.2) + pump * 0.03 * sway,
      this.load * 0.5 + rx * (small ? 0 : 0.28) + pump * 0.05 * sway)));
    G.position.set((two ? 0.1 : 0.2) + pump * (0.02 * sway + 0.05 * rx), 0.33 - this.load * 0.07 - (knife ? 0.1 : 0) - (0.5 + mid * 0.5) * 0.022 * run * M * sway - rx * 0.1, -0.1 + (small ? hold.z : 0) + this.kick * 0.06 - arc * 0.32 + rx * 0.03);
    if (small && rx > 0.01) G.position.lerp(V1.set(0.3, 0.0 + Math.abs(pump) * 0.1, -0.12 - pump * 0.26), rx);           // one-handed: both arms pump
    if (hold) {
      const R = this.hand.r.fromArray(hold.r).multiplyScalar(GUN).applyEuler(G.rotation).add(G.position);
      reach(AR, st.zip ? R.set(0.12, 0.98, -0.12) : R, hint.set(0.7, -1, 0.35));
      const Lh = this.hand.l;
      if (st.zip) Lh.set(-0.12, 0.98, -0.12);
      else if (this.tossT > 0) { const k = 1 - this.tossT / 0.36; Lh.set(-0.3 + k * 0.16, 0.45 + Math.sin(k * 3.1) * 0.32, 0.22 - k * 0.72); }
      else if (two) {
        Lh.fromArray(hold.l).multiplyScalar(GUN).applyEuler(G.rotation).add(G.position);
        if (small && rx > 0.01) Lh.lerp(V1.set(-0.32, 0.0 + Math.abs(pump) * 0.1, -0.12 + pump * 0.28), rx);
        if (this.load > 0.02) { const m = this.load * (0.5 + 0.5 * Math.sin(t * 9)); Lh.lerp(V1.set(-0.16, -0.02, -0.16), m); }       // magazine hand works between belt and gun
      } else Lh.set(-0.34, -0.02 + Math.abs(pump) * 0.12 + W.air * 0.22, -0.1 + pump * 0.3);
      reach(AL, Lh, hint.set(-0.8, -1, 0.1));
    } else for (const [A, s] of [[AL, -1], [AR, 1]]) { A.sh.rotation.set(-s * pump * 0.6 + breathe * 0.02, 0, s * 0.12); A.el.rotation.set(0.25 + run * 0.6, 0, 0); }
    if (st.wave) { AL.sh.rotation.set(0.25, 0, -2.5 + Math.sin(st.wave * 9) * 0.28); AL.el.rotation.set(0, 0, -0.35 + Math.sin(st.wave * 9) * 0.35); }
    // secondary motion: tails swish, wings buzz
    if (this.tail) this.tail.rotation.set(clamp(-st.vel[1] * 0.05, -0.5, 0.6) + run * 0.25 + mid * 0.08 * run, Math.sin(t * 2.3) * (0.28 + run * 0.1) - pump * 0.3, 0);
    if (this.wings) for (const w of this.wings) {
      const s = w.userData.s, k = w.userData.kind, air = st.airborne || st.zip, e = ease(14);
      w.rotation.y = k === 'bee' ? s * (Math.sin(t * (air ? 70 : 26)) * 0.55 - 0.25) : 0;
      w.rotation.z = k === 'owl' ? lerp(w.rotation.z, s * (air ? 1.1 + Math.sin(t * 22) * 0.5 : 0.04 * mid * run), e) : k === 'shell' ? lerp(w.rotation.z, s * (air ? 0.75 : 0), e) : 0;
    }
    this.tag.position.y = 2.35 - (0.9 - hipY);
    if (this.mark) this.mark.position.y = this.tag.position.y + 0.42 + (this._side === 'foe' ? Math.sin(this.t * 5 || 0) * 0.04 : 0);
  }

  muzzleWorld(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.muzzle.getWorldPosition(out);
  }

  dispose(scene) {
    scene.remove(this.root);
    this.tag.material.map.dispose(); this.tag.material.dispose(); if (this.mark) this.mark.material.dispose();
    this.root.traverse(o => { if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose(); });
  }
}
