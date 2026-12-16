// The cast. Every character hangs off the same animation rig and uses the same hitbox and movement, so
// the choice is purely how you look. The suit, trims and some signature piece take the player / team
// colour, which keeps sides readable at a glance.
import * as THREE from 'three';

const G = {
  ball: new THREE.SphereGeometry(1, 14, 10), small: new THREE.SphereGeometry(1, 8, 6), half: new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2),
  cone: new THREE.ConeGeometry(1, 1, 10), cyl: new THREE.CylinderGeometry(1, 1, 1, 12), tor: new THREE.TorusGeometry(1, 0.22, 7, 16),
  cap: new THREE.CapsuleGeometry(1, 1, 4, 10), box: new THREE.BoxGeometry(1, 1, 1),
};
// add(parent, shape, material, scale, position, rotation)
export function add(parent, shape, m, s, p = [0, 0, 0], r = [0, 0, 0]) {
  // small round details use the light sphere: nobody can count their polygons
  if (shape === 'ball' && Math.max(...[].concat(s)) < 0.075) shape = 'small';
  const o = new THREE.Mesh(G[shape], m); o.scale.set(...(Array.isArray(s) ? s : [s, s, s])); o.position.set(...p); o.rotation.set(...r); o.castShadow = true; parent.add(o); return o;
}
const both = (f) => { f(-1); f(1); };

// big friendly eyes; `lid` colours a sleepy / angry upper lid
function eyes(h, c, { x = 0.11, y = 0.23, z = -0.185, r = 0.066, white = '#ffffff', iris = null, lid = null, tilt = 0 } = {}) {
  both(s => {
    add(h, 'ball', c(white), [r, r * 1.12, r * 0.55], [s * x, y, z]);
    if (iris) add(h, 'ball', c(iris), [r * 0.78, r * 0.86, r * 0.4], [s * x, y, z - r * 0.3]);
    add(h, 'ball', c('#15171d'), [r * 0.5, r * 0.64, r * 0.35], [s * x * 0.97, y, z - r * 0.45]);
    add(h, 'small', c('#ffffff'), r * 0.2, [s * x * 0.97 - r * 0.22, y + r * 0.3, z - r * 0.75]);
    if (lid) add(h, 'half', c(lid), [r * 1.12, r * 0.95, r * 0.75], [s * x, y + r * 0.35, z], [0, 0, s * tilt]);
  });
}
function ears(h, c, col, inner, { x = 0.13, y = 0.4, w = 0.085, l = 0.2, tilt = 0.25 } = {}) {
  both(s => { add(h, 'cone', c(col), [w, l, w * 0.6], [s * x, y, 0.02], [0, 0, -s * tilt]); add(h, 'cone', c(inner), [w * 0.6, l * 0.7, w * 0.4], [s * x, y - 0.015, -0.02], [0, 0, -s * tilt]); });
}

// head(h, c, team) and extra(parts, c, team): c(hex) gives a material, `team` is the player / team colour
export const CHARACTERS = {
  hopbot: {
    name: 'Bolt-Hop', kind: 'WIND-UP ROBOT', line: 'The original. Still under warranty.', fur: '#dfe5ee', belly: '#b9c3d2', limb: '#59637a', boot: '#2b303b', sleeve: '#59637a', hand: '#2b303b',
    head(h, c, team, glow) {
      add(h, 'cap', c('#e9eef5'), [0.19, 0.1, 0.175], [0, 0.2, 0], [0, 0, Math.PI / 2]); add(h, 'ball', c('#12151c'), [0.17, 0.115, 0.07], [0, 0.21, -0.15]);
      both(s => { add(h, 'ball', glow, [0.035, 0.05, 0.02], [s * 0.065, 0.215, -0.212]); add(h, 'cap', c(team), [0.035, 0.2, 0.025], [s * 0.1, 0.52, 0.03], [0.15, 0, -s * 0.16]); add(h, 'cyl', c('#59637a'), [0.06, 0.05, 0.06], [s * 0.2, 0.2, 0], [0, 0, Math.PI / 2]); });
    },
    extra({ torso }, c, team) { const k = c('#e8b94a'); add(torso, 'tor', k, [0.1, 0.1, 0.12], [-0.1, 0.3, 0.32]); add(torso, 'tor', k, [0.1, 0.1, 0.12], [0.1, 0.3, 0.32]); add(torso, 'cyl', k, [0.03, 0.14, 0.03], [0, 0.3, 0.25], [Math.PI / 2, 0, 0]); },
  },
  frog: {
    name: 'Ribbert', kind: 'POND COMMANDO', line: 'Jumps first. Asks nothing.', fur: '#63b944', belly: '#e8f0b0', limb: '#57a83c', boot: '#3b7d2b', sleeve: '#57a83c', hand: '#3b7d2b',
    head(h, c) {
      add(h, 'ball', c('#63b944'), [0.235, 0.165, 0.21], [0, 0.17, 0]); add(h, 'ball', c('#e8f0b0'), [0.2, 0.1, 0.17], [0, 0.11, -0.055]); add(h, 'ball', c('#2f6624'), [0.17, 0.012, 0.12], [0, 0.155, -0.115]);
      both(s => add(h, 'ball', c('#63b944'), [0.1, 0.1, 0.1], [s * 0.125, 0.32, -0.03])); eyes(h, c, { x: 0.13, y: 0.335, z: -0.1, r: 0.07, iris: '#ffc72e' });
      both(s => add(h, 'small', c('#2f6624'), 0.012, [s * 0.035, 0.21, -0.2])); for (const [x, z] of [[0, 0.1], [0.08, 0.16], [-0.09, 0.14]]) add(h, 'small', c('#418a2e'), [0.035, 0.02, 0.035], [x, 0.31 - z * 0.3, z]);
    },
  },
  fox: {
    name: 'Cinder', kind: 'HEDGEROW FOX', line: 'You will hear the tail. Too late.', fur: '#ec7a2c', belly: '#fff1dd', limb: '#d96a20', boot: '#3a2a26', sleeve: '#ec7a2c', hand: '#3a2a26', tail: 'fox',
    head(h, c) {
      add(h, 'ball', c('#ec7a2c'), [0.2, 0.18, 0.185], [0, 0.2, 0.01]); both(s => add(h, 'ball', c('#fff1dd'), [0.1, 0.1, 0.1], [s * 0.1, 0.14, -0.08]));
      add(h, 'cone', c('#fff1dd'), [0.08, 0.2, 0.07], [0, 0.14, -0.21], [-Math.PI / 2, 0, 0]); add(h, 'ball', c('#221a1c'), [0.035, 0.028, 0.03], [0, 0.155, -0.305]);
      ears(h, c, '#ec7a2c', '#3a2a26', { l: 0.24, w: 0.09 }); eyes(h, c, { x: 0.085, y: 0.24, z: -0.15, r: 0.048, lid: '#ec7a2c', tilt: 0.35 });
    },
  },
  bee: {
    name: 'Bumble', kind: 'HIVE SECURITY', line: 'Small wings. Enormous grudge.', fur: '#ffc629', belly: '#2b2420', limb: '#2b2420', boot: '#2b2420', sleeve: '#ffc629', hand: '#2b2420', wings: 'bee', stripes: '#2b2420',
    head(h, c, team) {
      add(h, 'ball', c('#2b2420'), [0.205, 0.195, 0.19], [0, 0.2, 0]); add(h, 'ball', c('#ffe08a'), [0.165, 0.15, 0.1], [0, 0.185, -0.11]);
      eyes(h, c, { x: 0.085, y: 0.205, z: -0.19, r: 0.05, white: '#2a1a12', lid: '#2b2420', tilt: 0.35 }); add(h, 'ball', c('#b5452b'), [0.045, 0.014, 0.02], [0, 0.11, -0.205]); both(s => add(h, 'ball', c('#ff9f6b'), [0.03, 0.018, 0.015], [s * 0.125, 0.14, -0.17]));
      both(s => { add(h, 'cyl', c('#2b2420'), [0.012, 0.2, 0.012], [s * 0.1, 0.45, -0.05], [-0.4, 0, -s * 0.4]); add(h, 'ball', c(team), 0.042, [s * 0.14, 0.55, -0.09]); });
    },
  },
  gnome: {
    name: 'Brambleby', kind: 'RETIRED ORNAMENT', line: 'Stood on that lawn for forty years. No more.', fur: '#f2bf98', belly: '#f2bf98', limb: '#5b6f8f', boot: '#5a3a24', sleeve: '#5b6f8f', hand: '#a06a3c',
    head(h, c, team) {
      add(h, 'ball', c('#f2bf98'), [0.18, 0.17, 0.17], [0, 0.17, 0]); add(h, 'ball', c('#f7f5ef'), [0.19, 0.17, 0.12], [0, 0.03, -0.08]); add(h, 'cone', c('#f7f5ef'), [0.15, 0.26, 0.09], [0, -0.1, -0.12], [Math.PI, 0, 0]);
      both(s => { add(h, 'cap', c('#ffffff'), [0.04, 0.07, 0.035], [s * 0.065, 0.115, -0.175], [0, 0, Math.PI / 2 - s * 0.35]); add(h, 'cap', c('#f7f5ef'), [0.016, 0.06, 0.016], [s * 0.075, 0.265, -0.165], [0, 0, Math.PI / 2 + s * 0.25]); });
      add(h, 'ball', c('#e88f74'), [0.05, 0.045, 0.055], [0, 0.165, -0.19]); eyes(h, c, { x: 0.075, y: 0.21, z: -0.15, r: 0.034 });
      add(h, 'cyl', c(team), [0.215, 0.07, 0.215], [0, 0.29, 0.01]); add(h, 'cone', c(team), [0.2, 0.36, 0.2], [0, 0.49, 0.03], [0.14, 0, 0.1]);
    },
  },
  owl: {
    name: 'Professor Hoot', kind: 'NIGHT LIBRARIAN', line: 'Shhh. He can see you from here.', fur: '#8a6546', belly: '#ead7b5', limb: '#6f4f36', boot: '#d9922e', sleeve: '#8a6546', hand: '#6f4f36', wings: 'owl',
    head(h, c) {
      add(h, 'ball', c('#8a6546'), [0.225, 0.2, 0.19], [0, 0.2, 0]); both(s => { add(h, 'ball', c('#ead7b5'), [0.115, 0.125, 0.05], [s * 0.095, 0.22, -0.155]); add(h, 'cone', c('#5d412b'), [0.05, 0.18, 0.04], [s * 0.155, 0.4, 0], [0, 0, -s * 0.5]); });
      eyes(h, c, { x: 0.095, y: 0.225, z: -0.195, r: 0.082, white: '#ffb52e', lid: '#6f4f36', tilt: 0.2 }); add(h, 'cone', c('#e8902a'), [0.035, 0.1, 0.05], [0, 0.14, -0.215], [Math.PI * 0.92, 0, 0]);
    },
  },
  cat: {
    name: 'Midnight', kind: 'SHELF CRITIC', line: 'Knocks things over. Mostly you.', fur: '#37344a', belly: '#f3eef5', limb: '#37344a', boot: '#f3eef5', sleeve: '#37344a', hand: '#f3eef5', tail: 'cat',
    head(h, c) {
      add(h, 'ball', c('#37344a'), [0.21, 0.18, 0.18], [0, 0.2, 0]); both(s => add(h, 'ball', c('#f3eef5'), [0.065, 0.05, 0.05], [s * 0.04, 0.135, -0.16])); add(h, 'ball', c('#ff8fa8'), [0.025, 0.018, 0.02], [0, 0.17, -0.205]);
      ears(h, c, '#37344a', '#ff9db2', { l: 0.17, w: 0.08, x: 0.14, tilt: 0.3 }); eyes(h, c, { x: 0.095, y: 0.23, z: -0.155, r: 0.062, white: '#b8f04a', lid: '#37344a', tilt: 0.3 });
      both(s => { for (const a of [-0.12, 0.12]) add(h, 'cyl', c('#d7d0e0'), [0.004, 0.17, 0.004], [s * 0.16, 0.14 + a * 0.2, -0.17], [0, s * 0.5, Math.PI / 2 + a * s]); });
    },
  },
  axolotl: {
    name: 'Lotl', kind: 'BATHTUB LEGEND', line: 'Cannot stop smiling. Will not stop shooting.', fur: '#ffa9c0', belly: '#ffe0e6', limb: '#ff98b4', boot: '#f2708f', sleeve: '#ffa9c0', hand: '#f2708f', tail: 'fin',
    head(h, c, team) {
      add(h, 'ball', c('#ffa9c0'), [0.245, 0.17, 0.19], [0, 0.19, 0]); add(h, 'ball', c('#d94f74'), [0.11, 0.01, 0.07], [0, 0.14, -0.135], [0.15, 0, 0]); both(s => add(h, 'ball', c('#ff7f9f'), [0.035, 0.022, 0.02], [s * 0.16, 0.16, -0.135]));
      eyes(h, c, { x: 0.135, y: 0.225, z: -0.14, r: 0.04, white: '#22191f' });
      both(s => [0.55, 0.05, -0.45].forEach((a, i) => { const l = 0.26 - i * 0.02; add(h, 'cap', c('#f2557f'), [0.026, l / 0.052, 0.026].map((v, k) => k === 1 ? 0.085 : v), [s * (0.29 + i * 0.005), 0.21 + a * 0.22, 0.05], [0, 0, s * (a - Math.PI / 2)]); add(h, 'ball', c(team), 0.042, [s * 0.4, 0.21 + a * 0.4, 0.05]); }));
    },
  },
  shroom: {
    name: 'Sporeo', kind: 'FUN GUY', line: 'Grew overnight. Trained all morning.', fur: '#f4e8d2', belly: '#f4e8d2', limb: '#dccbab', boot: '#8c5f3d', sleeve: '#f4e8d2', hand: '#8c5f3d',
    head(h, c, team) {
      add(h, 'cap', c('#f7ecd8'), [0.16, 0.12, 0.15], [0, 0.16, 0]); eyes(h, c, { x: 0.075, y: 0.17, z: -0.14, r: 0.038, white: '#241d1b' }); both(s => add(h, 'ball', c('#f2a58a'), [0.035, 0.02, 0.02], [s * 0.115, 0.115, -0.125])); add(h, 'ball', c('#7a3b32'), [0.03, 0.02, 0.015], [0, 0.11, -0.15]);
      add(h, 'half', c(team), [0.33, 0.25, 0.33], [0, 0.26, 0.01]); add(h, 'ball', c('#efe0c2'), [0.31, 0.035, 0.31], [0, 0.262, 0.01]);
      for (const [a, e, r] of [[0.2, 0.75, 0.06], [1.6, 0.6, 0.05], [2.9, 0.8, 0.065], [4.2, 0.6, 0.055], [5.3, 0.75, 0.05], [1, 1.45, 0.06]]) add(h, 'ball', c('#fffaf0'), [r, r * 0.6, r], [Math.sin(a) * Math.cos(e) * 0.32, 0.26 + Math.sin(e) * 0.24, 0.01 - Math.cos(a) * Math.cos(e) * 0.32], [Math.cos(a) * -0.7, 0, -Math.sin(a) * 0.7]);
    },
  },
  beetle: {
    name: 'Sir Scarab', kind: 'KNIGHT OF THE COMPOST', line: 'Polished this morning, in your honour.', fur: '#24506b', belly: '#1a2836', limb: '#1a2836', boot: '#101923', sleeve: '#24506b', hand: '#101923', wings: 'shell',
    head(h, c, team) {
      add(h, 'ball', c('#24506b'), [0.205, 0.175, 0.19], [0, 0.19, 0]); add(h, 'ball', c('#101923'), [0.15, 0.06, 0.08], [0, 0.17, -0.135]); eyes(h, c, { x: 0.075, y: 0.175, z: -0.195, r: 0.036, white: '#ffd86b' });
      add(h, 'cone', c('#e8b94a'), [0.05, 0.36, 0.05], [0, 0.46, -0.13], [-0.45, 0, 0]); add(h, 'cone', c('#e8b94a'), [0.03, 0.14, 0.03], [0, 0.5, -0.235], [-1.3, 0, 0]);
      add(h, 'tor', c(team), [0.19, 0.16, 0.16], [0, 0.27, 0.01], [Math.PI / 2, 0, 0]); both(s => add(h, 'cone', c('#101923'), [0.03, 0.14, 0.03], [s * 0.075, 0.06, -0.19], [-1.9, 0, s * 0.35]));
    },
  },
};
export const CHAR_IDS = Object.keys(CHARACTERS);
export const charOf = (id) => (Object.hasOwn(CHARACTERS, id) ? id : 'hopbot');

// body, limbs, tail and wings from the character's palette
export function dress(av, C, c, team, glow) {
  const suit = c(team), fur = c(C.fur), limb = c(C.limb), boot = c(C.boot), dark = c('#262b36'), strap = c('#4a3b30');
  add(av.hips, 'ball', dark, [0.22, 0.13, 0.165], [0, 0.0, 0]);
  av.legs.forEach(({ th, kn }) => {
    add(th, 'cap', limb, [0.1, 0.21, 0.108], [0, -0.2, 0]); add(th, 'cyl', dark, [0.118, 0.15, 0.126], [0, -0.1, 0]);
    add(kn, 'cap', limb, [0.088, 0.19, 0.094], [0, -0.17, 0]); add(kn, 'cyl', suit, [0.112, 0.07, 0.118], [0, -0.27, 0]);
    add(kn, 'ball', boot, [0.118, 0.092, 0.185], [0, -0.395, -0.05]); add(kn, 'cyl', boot, [0.102, 0.14, 0.108], [0, -0.335, 0]);
  });
  const T = av.torso;
  add(T, 'ball', fur, [0.245, 0.3, 0.19], [0, 0.22, 0]); add(T, 'ball', c(C.belly), [0.17, 0.2, 0.06], [0, 0.17, -0.155]);
  if (C.stripes) for (const y of [0.1, 0.22]) add(T, 'cyl', c(C.stripes), [y < 0.2 ? 0.232 : 0.25, 0.055, y < 0.2 ? 0.183 : 0.196], [0, y, 0]);
  // vest + scarf in the player's colour
  add(T, 'cyl', suit, [0.235, 0.2, 0.185], [0, 0.365, 0.004]); add(T, 'ball', suit, [0.235, 0.09, 0.185], [0, 0.465, 0.004]); add(T, 'tor', c('#ffffff'), [0.125, 0.115, 0.14], [0, 0.515, 0], [Math.PI / 2, 0, 0]);
  add(T, 'cyl', strap, [0.246, 0.05, 0.195], [0, 0.255, 0]); add(T, 'box', c('#e8c15a'), [0.07, 0.06, 0.03], [0, 0.255, -0.195]);
  both(s => add(T, 'ball', suit, [0.1, 0.08, 0.105], [s * 0.27, 0.45, 0]));
  if (!C.wings) { add(T, 'cap', strap, [0.135, 0.11, 0.08], [0, 0.28, 0.215]); add(T, 'cap', c('#d8c7a2'), [0.055, 0.17, 0.055], [0, 0.47, 0.22], [0, 0, Math.PI / 2]); }
  add(av.head, 'cyl', limb, [0.07, 0.09, 0.07], [0, 0.02, 0]);
  C.head(av.head, c, team, glow); if (C.extra) C.extra(av, c, team);
  av.head.scale.setScalar(1.22);
  av.arms.forEach(({ sh, el }) => {
    add(sh, 'cap', fur, [0.064, 0.17, 0.064], [0, -0.14, 0]); add(el, 'cap', fur, [0.058, 0.15, 0.058], [0, -0.12, 0]);
    add(el, 'cyl', suit, [0.072, 0.06, 0.072], [0, -0.2, 0]); add(el, 'ball', c(C.hand), [0.075, 0.08, 0.08], [0, -0.285, 0]);
  });
  if (C.tail) {
    const t = av.tail = new THREE.Group(); t.position.set(0, 0.02, 0.15); av.hips.add(t);
    if (C.tail === 'fox') { add(t, 'ball', fur, [0.1, 0.1, 0.16], [0, 0.02, 0.1], [-0.4, 0, 0]); add(t, 'ball', fur, [0.13, 0.13, 0.21], [0, 0.14, 0.27], [-0.8, 0, 0]); add(t, 'cone', c('#fff1dd'), [0.11, 0.24, 0.11], [0, 0.33, 0.42], [0.7, 0, 0]); }
    if (C.tail === 'cat') for (let i = 0; i < 7; i++) add(t, 'ball', i === 6 ? c('#f3eef5') : fur, 0.044, [Math.sin(i * 0.5) * 0.03, 0.02 + i * i * 0.011, 0.05 + i * 0.05 - i * i * 0.003]);
    if (C.tail === 'fin') { add(t, 'ball', fur, [0.07, 0.08, 0.22], [0, 0.0, 0.17]); add(t, 'ball', c('#f2557f'), [0.018, 0.15, 0.26], [0, 0.04, 0.22]); }
  }
  if (C.wings) {
    av.wings = [-1, 1].map(s => {
      const w = new THREE.Group(); w.position.set(s * 0.07, 0.4, 0.2); T.add(w); w.userData.s = s; w.userData.kind = C.wings;
      if (C.wings === 'bee') { add(w, 'ball', c('#dff3ff'), [0.2, 0.1, 0.012], [s * 0.2, 0.08, 0.03], [0, 0, s * 0.5]); add(w, 'ball', c('#c8e6f7'), [0.13, 0.07, 0.012], [s * 0.15, -0.07, 0.03], [0, 0, -s * 0.2]); }
      if (C.wings === 'owl') { add(w, 'ball', c('#6f4f36'), [0.11, 0.26, 0.04], [s * 0.08, -0.12, 0.01], [0.1, 0, s * 0.18]); add(w, 'ball', c('#523826'), [0.07, 0.22, 0.035], [s * 0.1, -0.22, 0.03], [0.15, 0, s * 0.2]); }
      if (C.wings === 'shell') { add(w, 'ball', c('#2f6f8f'), [0.13, 0.3, 0.09], [s * 0.05, -0.12, 0.0]); add(w, 'ball', c('#58a7c4'), [0.03, 0.12, 0.02], [s * 0.07, -0.02, 0.08]); }
      return w;
    });
  }
}
