// Animated character: one procedural, direction-aware rig that every member of the cast hangs off.
import * as THREE from 'three';
import { CHARACTERS, charOf, dress } from './characters.js';
import { fusePart } from './sculpt.js';
import { CHAR_MAT, strandMesh } from './surface.js';
import { worldGun } from './viewmodel.js';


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

const POSE_KEYS = ['hipY', 'lean', 'side', 'twist', 'thL', 'thR', 'knL', 'knR', 'thLz', 'thRz'];

// where each weapon sits and where the hands go (weapon space, before scaling)
const GUN = 0.84;
const HOLD = {
  rifle: { r: [0, -0.09, 0.065], l: [-0.008, -0.055, -0.38] }, sniper: { r: [0, -0.08, 0.1], l: [0, -0.03, -0.36] }, smg: { r: [0, -0.08, 0.03], l: [-0.004, -0.06, -0.31] },
  shotgun: { r: [0, -0.08, 0.115], l: [-0.006, -0.03, -0.38] }, pistol: { r: [0, -0.075, 0.04], l: [-0.03, -0.085, 0.035], z: -0.2 }, hcannon: { r: [0, -0.08, 0.04], l: [-0.034, -0.085, 0.035], z: -0.2 },
  knife: { r: [0, 0, 0.02], l: null, z: -0.16 },
};
const UPPER = 0.29, LOWER = 0.285;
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
  constructor(color, name, char = 'hopbot', bust = false) {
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
    dress(this, CHARACTERS[this.char], mat, color, mat('#0b0c10', color));
    // weapon pivot at chest
    this.gunPivot = group(this.torso, 0.1, 0.33, -0.1); this.gunPivot.rotation.order = 'YXZ';
    this.guns = {};
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.02, -0.56); this.gunPivot.add(this.muzzle);

    this.tag = makeNameTag(name, color);
    this.tag.position.y = 2.35;
    this.root.add(this.tag);

    // fuse each animated part into one sculpted mesh, with fur strands as a second, close-up-only mesh
    const tint = new THREE.Color(color), parts = []; this.strands = []; this.lod = [[], []];
    (bust ? this.head : this.root).traverse(o => { if (o.children.some(c => c.isMesh)) parts.push(o); });
    if (bust) for (const o of [this.hips, this.torso]) for (const c of [...o.children]) if (c.isMesh) o.remove(c);
    parts.forEach((o, i) => {
      const key = this.char + (bust ? 'b' : '') + i, f = fusePart(o, key, tint, CHAR_MAT); if (!f) return;
      const lo = bust ? null : fusePart(o, key, tint, CHAR_MAT, true);
      for (const m of f.mesh.userData.parts) o.remove(m);
      [f, lo].forEach((q, j) => { if (!q) return; q.mesh.userData.parts = null; q.mesh.castShadow = true; q.mesh.visible = j === 0; o.add(q.mesh); this.lod[j].push(q.mesh); });
      if (f.hair) { const h = strandMesh(f.mesh, f.hair); h.visible = false; o.add(h); this.strands.push(h); }
    });
    this.hand = { l: new THREE.Vector3(), r: new THREE.Vector3() }; this.handed = false;

    this.phase = 0;
    this.pose = Object.fromEntries(POSE_KEYS.map(k => [k, 0]));
    this.pose.hipY = 0.9;
    this.kick = 0; this.meleeT = 0;
    this.dead = false; this.deathT = 0; this.weapon = 'rifle';
  }

  setName(name, color) {
    this.root.remove(this.tag);
    this.tag.material.map.dispose(); this.tag.material.dispose();
    this.tag = makeNameTag(name, color); this.tag.position.y = 2.35; this.root.add(this.tag);
  }

  shoot() { this.kick = 1; }
  melee() { this.meleeT = 0.32; }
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

  // st: {pos, yaw, pitch, vel, crouched, airborne, sliding, alive, weapon}
  update(dt, st) {
    // ---- death / respawn
    if (!st.alive) {
      if (!this.dead) { this.dead = true; this.deathT = 0; this.fallDir = Math.random() < 0.5 ? 1 : -1; }
      this.deathT += dt;
      const k = Math.min(1, this.deathT / 0.45);
      const e = k * k;
      this.body.rotation.x = this.fallDir * e * 1.45;
      this.body.position.y = -e * 0.15;
      this.tag.visible = false;
      this.root.visible = this.deathT < 1.6;
      return;
    }
    if (this.dead) { this.dead = false; this.body.rotation.set(0, 0, 0); this.body.position.y = 0; this.tag.visible = true; }
    this.root.visible = true;
    this.root.position.set(st.pos[0], st.pos[1], st.pos[2]);
    this.root.rotation.y = st.yaw;

    // ---- locomotion values in the character's frame
    const sy = Math.sin(st.yaw), cy = Math.cos(st.yaw);
    const fwd = st.vel[0] * -sy + st.vel[2] * -cy;
    const side = st.vel[0] * cy + st.vel[2] * -sy;
    const speed = Math.hypot(st.vel[0], st.vel[2]);
    const amp = Math.min(1, speed / 6.5);
    const stride = st.crouched ? 0.9 : 1.5;
    if (!st.airborne && !st.sliding) this.phase += (speed * dt / stride) * Math.PI;
    const ph = this.phase;
    const fr = speed > 0.3 ? fwd / speed : 1, sr = speed > 0.3 ? side / speed : 0;
    const dirSign = fr >= -0.2 ? 1 : -1;

    // ---- target pose
    const T = {};
    const swing = Math.sin(ph) * 0.75 * amp;
    if (st.sliding) {
      Object.assign(T, { hipY: 0.46, lean: 0.38, side: 0, twist: 0.15, thL: 1.35, knL: -0.2, thR: 0.35, knR: -1.75, thLz: 0, thRz: 0 });
    } else if (st.airborne) {
      Object.assign(T, { hipY: 0.92, lean: -0.08, side: -sr * 0.1, twist: 0, thL: 0.95, knL: -1.3, thR: -0.25, knR: -0.5, thLz: 0, thRz: 0 });
    } else if (st.crouched) {
      Object.assign(T, {
        hipY: 0.42 - Math.abs(Math.cos(ph)) * 0.02 * amp, lean: -0.28, side: -sr * 0.08, twist: Math.sin(ph) * 0.06 * amp,
        thL: 1.35 + swing * 0.5 * fr, thR: 1.35 - swing * 0.5 * fr, knL: -2.1 + Math.max(0, Math.sin(ph)) * 0.4 * amp, knR: -2.1 + Math.max(0, -Math.sin(ph)) * 0.4 * amp,
        thLz: swing * 0.25 * sr, thRz: -swing * 0.25 * sr,
      });
    } else {
      const bob = Math.abs(Math.cos(ph)) * 0.06 * amp;
      Object.assign(T, {
        hipY: 0.9 - bob + 0.02, lean: -fwd * 0.022, side: -side * 0.02, twist: Math.sin(ph) * 0.14 * amp * dirSign,
        thL: swing * fr, thR: -swing * fr,
        knL: -(0.1 + Math.max(0, Math.sin(ph + 1.2)) * 1.1) * amp, knR: -(0.1 + Math.max(0, Math.sin(ph + 1.2 + Math.PI)) * 1.1) * amp,
        thLz: swing * 0.45 * sr - 0.02, thRz: -swing * 0.45 * sr + 0.02,
      });
    }
    const k = Math.min(1, dt * 14), k2 = k;
    for (const key of POSE_KEYS) this.pose[key] = lerp(this.pose[key], T[key], k);
    const P = this.pose;

    this.hips.position.y = P.hipY;
    this.hips.rotation.set(0, P.twist * 0.5, 0);
    const [L, R] = this.legs;
    L.th.rotation.set(P.thL, 0, P.thLz); L.kn.rotation.x = P.knL;
    R.th.rotation.set(P.thR, 0, P.thRz); R.kn.rotation.x = P.knR;
    this.torso.rotation.set(P.lean, -P.twist, P.side);
    this.head.rotation.x = Math.max(-0.6, Math.min(0.6, st.pitch * 0.5));

    // ---- weapon + arms follow aim pitch
    const melee = this.meleeT > 0, show = melee ? 'knife' : st.weapon, gun = this._gun(show), hold = HOLD[show];
    if (show !== this.shown) { this.shown = show; for (const k in this.guns) this.guns[k].mesh.visible = k === show; if (gun) this.muzzle.position.copy(gun.muzzle).multiplyScalar(GUN); }
    this.kick = Math.max(0, this.kick - dt * 10);
    if (melee) this.meleeT -= dt;
    if (this.tossT > 0) this.tossT -= dt;
    this.load = lerp(this.load || 0, st.reload ? 1 : 0, Math.min(1, dt * 9));
    const aim = st.pitch - P.lean; // keep the gun on the aim line, compensating torso lean
    const [AL, AR] = this.arms, hint = this._hint || (this._hint = new THREE.Vector3()), G = this.gunPivot;
    const arc = melee ? Math.sin((1 - this.meleeT / 0.32) * Math.PI) : 0, knife = show === 'knife', two = hold && hold.l, stance = two && !hold.z ? 0.42 : two ? 0.12 : 0.2;
    this.torso.rotation.y -= stance;                                       // bladed stance: off-hand shoulder forward
    this.head.rotation.y = stance; this.head.rotation.order = 'YXZ';
    G.rotation.set(aim - this.load * 0.35, stance + arc * 0.9 - (knife && melee ? 0.4 : 0), this.load * 0.5 - P.side);
    G.position.set(two ? 0.1 : 0.2, 0.33 - this.load * 0.07 - (knife ? 0.1 : 0), -0.1 + (hold && hold.z ? hold.z : 0) + this.kick * 0.05 - arc * 0.32);
    if (st.zip) G.rotation.set(-1.2, 0, 0);
    if (hold) {
      const R = this.hand.r.fromArray(hold.r).multiplyScalar(GUN).applyEuler(G.rotation).add(G.position);
      reach(AR, st.zip ? R.set(0.12, 0.98, -0.12) : R, hint.set(0.7, -1, 0.35));
      const Lh = this.hand.l;
      if (st.zip) Lh.set(-0.12, 0.98, -0.12);
      else if (this.tossT > 0) { const k = 1 - this.tossT / 0.36; Lh.set(-0.3 + k * 0.16, 0.45 + Math.sin(k * 3.1) * 0.32, 0.22 - k * 0.72); }
      else if (two) {
        Lh.fromArray(hold.l).multiplyScalar(GUN).applyEuler(G.rotation).add(G.position);
        if (this.load > 0.02) { const m = this.load * (0.5 + 0.5 * Math.sin((this.t || 0) * 9)); Lh.lerp(V1.set(-0.16, -0.02, -0.16), m); }       // magazine hand works between belt and gun
      } else Lh.set(-0.34, -0.02 + Math.abs(Math.sin(ph)) * 0.06 * amp, -0.08 + Math.sin(ph) * 0.22 * amp);
      reach(AL, Lh, hint.set(-0.8, -1, 0.1));
    } else for (const [A, s] of [[AL, -1], [AR, 1]]) { A.sh.rotation.set(Math.sin(ph) * 0.3 * amp, 0, s * 0.12); A.el.rotation.set(0.2, 0, 0); }
    if (st.wave) { AL.sh.rotation.set(0.25, 0, -2.5 + Math.sin(st.wave * 9) * 0.28); AL.el.rotation.set(0, 0, -0.35 + Math.sin(st.wave * 9) * 0.35); }
    // secondary motion: tails swish, wings buzz
    this.t = (this.t || 0) + dt;
    if (this.tail) this.tail.rotation.set(Math.max(-0.5, Math.min(0.6, -st.vel[1] * 0.05)) + amp * 0.25, Math.sin(this.t * 2.3 + ph) * (0.28 + amp * 0.25), 0);
    if (this.wings) for (const w of this.wings) {
      const s = w.userData.s, k = w.userData.kind, air = st.airborne || st.zip;
      w.rotation.y = k === 'bee' ? s * (Math.sin(this.t * (air ? 70 : 26)) * 0.55 - 0.25) : 0;
      w.rotation.z = k === 'owl' ? lerp(w.rotation.z, s * (air ? 1.1 + Math.sin(this.t * 22) * 0.5 : 0), k2) : k === 'shell' ? lerp(w.rotation.z, s * (air ? 0.75 : 0), k2) : 0;
    }
    this.tag.position.y = 2.35 - (0.9 - P.hipY);
  }

  muzzleWorld(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.muzzle.getWorldPosition(out);
  }

  dispose(scene) {
    scene.remove(this.root);
    this.tag.material.map.dispose(); this.tag.material.dispose();
    this.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  }
}
