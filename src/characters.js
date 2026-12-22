// The cast. Every character hangs off the same animation rig and uses the same hitbox and movement, so
// the choice is purely how you look. The vest, trims and some signature piece take the player / team
// colour, which keeps sides readable at a glance.
//
// Shapes whose colour is listed as flesh (fur, belly, limbs...) are melted into one sculpted body by
// sculpt.js; everything else (eyes, buckles, whiskers) stays a separate crisp detail.
import * as THREE from 'three';
import { SURF } from './surface.js';
import { CHAR_BULK } from './config.js';
import { XMAS } from './season.js';

const G = {
  ball: new THREE.SphereGeometry(1, 18, 13), small: new THREE.SphereGeometry(1, 9, 7), half: new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  cone: new THREE.ConeGeometry(1, 1, 12), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), tor: new THREE.TorusGeometry(1, 0.22, 8, 20),
  cap: new THREE.CapsuleGeometry(1, 1, 4, 12), box: new THREE.BoxGeometry(1, 1, 1),
  orb: new THREE.SphereGeometry(1, 24, 14).rotateX(Math.PI / 2),      // eyes: poles front and back, so irises are round
};
// cheaper stand-ins for the far-away version
export const FAR_GEO = new Map([[G.ball, new THREE.SphereGeometry(1, 7, 5)], [G.small, new THREE.OctahedronGeometry(1)], [G.orb, new THREE.SphereGeometry(1, 7, 5).rotateX(Math.PI / 2)], [G.half, new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)], [G.cone, new THREE.ConeGeometry(1, 1, 5)], [G.cyl, new THREE.CylinderGeometry(1, 1, 1, 7)], [G.cap, new THREE.CapsuleGeometry(1, 1, 2, 6)], [G.tor, new THREE.TorusGeometry(1, 0.22, 4, 10)]]);
// add(parent, shape, material, scale, position, rotation, extras)
function add(parent, shape, m, s, p = [0, 0, 0], r = [0, 0, 0], x = null) {
  if (shape === 'ball' && Math.max(...[].concat(s)) < 0.045) shape = 'small';
  const o = new THREE.Mesh(G[shape], m); o.scale.set(...(Array.isArray(s) ? s : [s, s, s])); o.position.set(...p); o.rotation.set(...r); o.userData.shape = shape; if (x) Object.assign(o.userData, x); parent.add(o); return o;
}
const both = (f) => { f(-1); f(1); };
const SOLID = { solid: true };

// Eyes set into the head: glossy ball, iris with a dark rim, pupil, two catch-lights, and upper + lower lids.
function eyes(h, c, { x = 0.1, y = 0.22, z = -0.16, r = 0.05, white = '#efe9dc', iris = '#8a5a22', pupil = [0.42, 0.42], lid = null, tilt = 0, open = 0.35, out = 0.32 } = {}) {
  both(s => {
    const e = new THREE.Group(); e.position.set(s * x, y, z); e.rotation.set(0, -s * out, 0); h.add(e);
    add(e, 'orb', c(white, 'eye'), r);
    if (iris) { add(e, 'orb', c('#1c1410', 'eye'), [r * 0.82, r * 0.82, r * 0.3], [0, 0, -r * 0.7]); add(e, 'orb', c(iris, 'eye'), [r * 0.7, r * 0.7, r * 0.26], [0, 0, -r * 0.83]); }
    add(e, 'orb', c('#07080a', 'eye'), [r * pupil[0], r * pupil[1], r * 0.2], [0, 0, -r * 1.02]);
    add(e, 'small', c('#ffffff', 'eye'), r * 0.15, [-r * 0.26, r * 0.3, -r * 1.2]); add(e, 'small', c('#cfdbe4', 'eye'), r * 0.07, [r * 0.24, -r * 0.24, -r * 1.17]);
    if (lid) { add(e, 'half', c(lid), [r * 1.13, r * 1.13, r * 1.13], [0, 0, 0], [-open, 0, s * tilt], SOLID); add(e, 'half', c(lid), [r * 1.1, r * 1.1, r * 1.1], [0, 0, 0], [Math.PI + 0.62, 0, s * tilt * 0.4], SOLID); }
  });
}
function ears(h, c, col, inner, { x = 0.12, y = 0.39, w = 0.075, l = 0.2, tilt = 0.25, z = 0.02 } = {}) {
  both(s => {
    add(h, 'cone', c(col), [w, l, w * 0.48], [s * x, y, z], [-0.08, -s * 0.25, -s * tilt]);
    add(h, 'cone', c(inner, 'skin'), [w * 0.62, l * 0.76, w * 0.3], [s * x, y - 0.012, z - w * 0.34], [-0.08, -s * 0.25, -s * tilt], SOLID);
  });
}
function whiskers(h, c, col, x, y, z) { both(s => { for (const a of [-0.22, 0, 0.2]) add(h, 'cyl', c(col), [0.0016, 0.17, 0.0016], [s * (x + 0.08), y + a * 0.1, z + 0.015], [0, s * 0.45, Math.PI / 2 + a * s]); }); }

// head(h, c, team) and extra(parts, c, team): c(hex, finish?) gives a material, `team` is the player / team colour.
// fur / belly / limb / sleeve: body colours. skin: finish of the body. len: fur length in metres. mats: other flesh colours.
export const CHARACTERS = {
  hopbot: {
    name: 'Bolt-Hop', kind: 'WIND-UP ROBOT', line: 'The original. Still under warranty.', fur: '#d3dae4', belly: '#8f9bae', limb: '#59637a', boot: '#2b303b', sleeve: '#c3ccd8', hand: '#2b303b', skin: 'paint', limbSkin: 'metal', cls: 'plate', head1: 1.16,
    head(h, c, team, glow) {
      add(h, 'cap', c('#d3dae4'), [0.165, 0.1, 0.16], [0, 0.2, 0.005], [0, 0, Math.PI / 2]); add(h, 'cap', c('#d3dae4'), [0.07, 0.12, 0.05], [0, 0.31, 0.02], [0, 0, Math.PI / 2]); add(h, 'cap', c('#8f9bae'), [0.075, 0.1, 0.06], [0, 0.085, -0.075], [0, 0, Math.PI / 2]);
      add(h, 'cap', c('#0b0e14', 'eye'), [0.092, 0.11, 0.06], [0, 0.215, -0.125], [0, 0, Math.PI / 2]);
      both(s => {
        add(h, 'ball', glow, [0.03, 0.042, 0.016], [s * 0.062, 0.22, -0.178]); add(h, 'cyl', c('#59637a', 'metal'), [0.058, 0.06, 0.058], [s * 0.235, 0.2, 0], [0, 0, Math.PI / 2]); add(h, 'cyl', c('#22262e', 'metal'), [0.03, 0.075, 0.03], [s * 0.238, 0.2, 0], [0, 0, Math.PI / 2]);
        add(h, 'cyl', c('#22262e', 'metal'), [0.02, 0.07, 0.02], [s * 0.095, 0.355, 0.03], [0.12, 0, -s * 0.14]); add(h, 'cap', c(team, 'paint'), [0.036, 0.2, 0.022], [s * 0.118, 0.52, 0.055], [0.12, 0, -s * 0.14], SOLID); add(h, 'cap', c('#22262e', 'metal'), [0.017, 0.2, 0.01], [s * 0.117, 0.515, 0.035], [0.12, 0, -s * 0.14]);
      });
      for (let i = -2; i <= 2; i++) add(h, 'box', c('#22262e', 'metal'), [0.012, 0.045, 0.01], [i * 0.026, 0.085, -0.134]);
    },
    extra({ torso }, c) { const k = c('#b9913a', 'metal'); both(s => add(torso, 'tor', k, [0.095, 0.095, 0.11], [s * 0.1, 0.3, 0.33])); add(torso, 'cyl', k, [0.028, 0.16, 0.028], [0, 0.3, 0.26], [Math.PI / 2, 0, 0]); },
  },
  frog: {
    name: 'Ribbert', kind: 'POND COMMANDO', line: 'Jumps first. Asks nothing.', fur: '#5d9a35', belly: '#d9dba0', limb: '#54902f', boot: '#39591f', sleeve: '#5d9a35', hand: '#7a9a3a', wear: '#5b5238', skin: 'wet', barefoot: true,
    head(h, c) {
      add(h, 'ball', c('#5d9a35'), [0.2, 0.125, 0.17], [0, 0.19, 0.01]); add(h, 'ball', c('#5d9a35'), [0.15, 0.085, 0.14], [0, 0.185, -0.1]); add(h, 'ball', c('#d9dba0'), [0.185, 0.075, 0.185], [0, 0.11, -0.035]); add(h, 'ball', c('#d9dba0'), [0.12, 0.08, 0.1], [0, 0.04, -0.03]);
      both(s => { add(h, 'ball', c('#5d9a35'), [0.07, 0.07, 0.075], [s * 0.115, 0.285, -0.03]); add(h, 'ball', c('#4a7d2a'), [0.045, 0.04, 0.014], [s * 0.186, 0.205, 0.05], [0, s * 1.2, 0]); add(h, 'small', c('#26401a'), [0.008, 0.006, 0.006], [s * 0.03, 0.222, -0.232]); });
      for (let i = -6; i <= 6; i++) { const a = i / 6 * 1.18; add(h, 'ball', c('#33521f', 'wet'), [0.021, 0.0055, 0.012], [Math.sin(a) * 0.19, 0.143 - Math.abs(i) * 0.0012 + (Math.abs(i) > 4 ? 0.004 : 0), -0.035 - Math.cos(a) * 0.192], [0, -a, 0]); }
      eyes(h, c, { x: 0.137, y: 0.312, z: -0.068, r: 0.058, white: '#c99a2a', iris: '#d9a52c', pupil: [0.6, 0.24], lid: '#4f8730', open: -0.15, out: 0.5 });
    },
  },
  fox: {
    name: 'Cinder', kind: 'HEDGEROW FOX', line: 'You will hear the tail. Too late.', fur: '#c9602a', belly: '#f1e3cf', limb: '#b9541f', boot: '#2a211f', sleeve: '#c9602a', hand: '#2a211f', tail: 'fox', skin: 'fur', len: 0.022, wear: '#3f4a38', mats: { '#2b1f1c': ['fur', 0.012] },
    head(h, c) {
      add(h, 'ball', c('#c9602a'), [0.155, 0.14, 0.16], [0, 0.225, 0.02]); add(h, 'ball', c('#c9602a'), [0.075, 0.06, 0.1], [0, 0.195, -0.13]); add(h, 'cap', c('#c9602a'), [0.036, 0.075, 0.034], [0, 0.17, -0.215], [Math.PI / 2 - 0.12, 0, 0], { fur: 0.006 });
      both(s => { add(h, 'ball', c('#f1e3cf'), [0.075, 0.085, 0.075], [s * 0.125, 0.135, -0.015], [0, 0, s * 0.5], { fur: 0.04 }); add(h, 'ball', c('#f1e3cf'), [0.034, 0.03, 0.07], [s * 0.026, 0.135, -0.18], [0, 0, 0], { fur: 0.006 }); add(h, 'ball', c('#c9602a'), [0.05, 0.026, 0.04], [s * 0.065, 0.285, -0.095], [0, 0, s * 0.3], { fur: 0.008 }); });
      add(h, 'ball', c('#f1e3cf'), [0.032, 0.02, 0.06], [0, 0.112, -0.17], [0, 0, 0], { fur: 0.004 }); add(h, 'ball', c('#15100f', 'wet'), [0.025, 0.02, 0.02], [0, 0.185, -0.293]); add(h, 'ball', c('#1a1210'), [0.034, 0.004, 0.05], [0, 0.126, -0.215]);
      both(s => { add(h, 'cone', c('#c9602a'), [0.078, 0.22, 0.038], [s * 0.108, 0.41, 0.03], [-0.08, -s * 0.3, -s * 0.22], { fur: 0.01 }); add(h, 'cone', c('#2b1f1c'), [0.036, 0.075, 0.024], [s * 0.128, 0.49, 0.026], [-0.08, -s * 0.3, -s * 0.22]); add(h, 'cone', c('#e9cdb6', 'skin'), [0.042, 0.15, 0.02], [s * 0.107, 0.405, -0.002], [-0.08, -s * 0.3, -s * 0.22], SOLID); });
      eyes(h, c, { x: 0.079, y: 0.238, z: -0.131, r: 0.036, white: '#b5701c', iris: '#d8902a', pupil: [0.26, 0.56], lid: '#3a2620', tilt: 0.3, open: 0.4, out: 0.45 }); whiskers(h, c, '#1c1513', 0.03, 0.15, -0.22);
    },
  },
  bee: {
    name: 'Bumble', kind: 'HIVE SECURITY', line: 'Small wings. Enormous grudge.', fur: '#dda01f', belly: '#2b2119', limb: '#241c17', boot: '#1c1613', sleeve: '#241c17', hand: '#241c17', wings: 'bee', stripes: '#2b2119', skin: 'fur', len: 0.03, limbSkin: 'chitin', mats: { '#2b2119': ['fur', 0.022] },
    head(h, c, team) {
      add(h, 'ball', c('#241c17'), [0.165, 0.155, 0.15], [0, 0.2, -0.01]); add(h, 'ball', c('#dda01f'), [0.15, 0.08, 0.12], [0, 0.3, 0.035], [0, 0, 0], { fur: 0.04 }); add(h, 'ball', c('#dda01f'), [0.1, 0.06, 0.06], [0, 0.225, -0.13], [0, 0, 0], { fur: 0.012 }); add(h, 'ball', c('#241c17'), [0.075, 0.06, 0.06], [0, 0.115, -0.12]);
      both(s => {
        add(h, 'ball', c('#3a1d12', 'chitin'), [0.056, 0.092, 0.075], [s * 0.135, 0.215, -0.075], [0, s * 0.35, s * 0.18]); add(h, 'small', c('#ffffff', 'eye'), [0.008, 0.012, 0.004], [s * 0.15 - 0.012, 0.262, -0.143]);
        add(h, 'cone', c('#4a2d18', 'chitin'), [0.02, 0.06, 0.016], [s * 0.028, 0.075, -0.16], [Math.PI, 0, -s * 0.5]);
        const A = [[0.05, 0.3, -0.12], [0.075, 0.43, -0.14], [0.135, 0.5, -0.215]]; for (const i of [0, 1]) { const a = new THREE.Vector3(s * A[i][0], A[i][1], A[i][2]), b = new THREE.Vector3(s * A[i + 1][0], A[i + 1][1], A[i + 1][2]), m = add(h, 'cyl', c('#17120f', 'chitin'), [0.009, a.distanceTo(b) + 0.012, 0.009], a.clone().add(b).multiplyScalar(0.5).toArray()); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); } add(h, 'ball', c(team, 'gloss'), 0.024, [s * 0.14, 0.507, -0.222]);
      });
    },
  },
  gnome: {
    name: 'Brambleby', kind: 'RETIRED ORNAMENT', line: 'Stood on that lawn for forty years. No more.', fur: '#d9a180', belly: '#d9a180', limb: '#43536c', boot: '#4a2f1d', sleeve: '#54657f', hand: '#d9a180', skin: 'skin', limbSkin: 'cloth', wear: '#6b5a41', mats: { '#e9e5da': ['fur', 0.034], '#54657f': ['cloth', 0] },
    head(h, c, team) {
      add(h, 'ball', c('#d9a180'), [0.135, 0.155, 0.14], [0, 0.2, 0]); both(s => { add(h, 'ball', c('#d9a180'), [0.05, 0.045, 0.045], [s * 0.072, 0.165, -0.105]); add(h, 'ball', c('#d9a180'), [0.024, 0.042, 0.03], [s * 0.142, 0.195, 0.01]); add(h, 'cap', c('#d9a180'), [0.022, 0.05, 0.02], [s * 0.055, 0.253, -0.115], [0, 0, Math.PI / 2 + s * 0.12]); });
      add(h, 'ball', c('#d9a180'), [0.024, 0.035, 0.03], [0, 0.215, -0.135]); add(h, 'ball', c('#c98068', 'skin'), [0.037, 0.034, 0.038], [0, 0.183, -0.163]);
      const B = '#e9e5da'; add(h, 'ball', c(B), [0.125, 0.085, 0.07], [0, 0.08, -0.07]); add(h, 'cone', c(B), [0.13, 0.3, 0.07], [0, -0.06, -0.105], [Math.PI - 0.06, 0, 0]);
      both(s => { add(h, 'cap', c(B), [0.026, 0.07, 0.024], [s * 0.052, 0.128, -0.152], [0, 0, Math.PI / 2 + s * 0.45], { fur: 0.016 }); add(h, 'cap', c(B, 'fur', 0.012), [0.013, 0.05, 0.012], [s * 0.06, 0.262, -0.158], [0, 0, Math.PI / 2 + s * 0.2], SOLID); add(h, 'ball', c(B), [0.03, 0.08, 0.045], [s * 0.128, 0.13, -0.02]); });
      add(h, 'ball', c('#7e453c', 'skin'), [0.036, 0.012, 0.016], [0, 0.112, -0.146]);
      eyes(h, c, { x: 0.058, y: 0.212, z: -0.137, r: 0.029, iris: '#4f7da0', lid: '#cf9474', open: 0.3, out: 0.15 });
      add(h, 'cyl', c(team, 'cloth', 0, 'suit'), [0.172, 0.07, 0.18], [0, 0.3, 0.01], [0.05, 0, 0]); add(h, 'cone', c(team, 'cloth', 0, 'suit'), [0.17, 0.32, 0.175], [0, 0.45, 0.03], [0.14, 0, 0.05]); add(h, 'cone', c(team, 'cloth', 0, 'suit'), [0.075, 0.2, 0.075], [-0.045, 0.6, 0.1], [0.75, 0, 0.5]);
    },
  },
  owl: {
    name: 'Professor Hoot', kind: 'NIGHT LIBRARIAN', line: 'Shhh. He can see you from here.', fur: '#7d5e42', belly: '#d8c3a0', limb: '#6a4d36', boot: '#b98a3a', sleeve: '#7d5e42', hand: '#6a4d36', wings: 'owl', skin: 'feather', len: 0.016, wear: '#4b4a55', mats: { '#4f3827': ['feather', 0.02], '#cdb48d': ['feather', 0.008] }, barefoot: true, bootSkin: 'leather',
    head(h, c) {
      add(h, 'ball', c('#7d5e42'), [0.185, 0.17, 0.165], [0, 0.215, 0.01]); both(s => { add(h, 'ball', c('#cdb48d'), [0.088, 0.1, 0.035], [s * 0.078, 0.215, -0.128], [0, s * 0.3, 0]); add(h, 'ball', c('#4f3827'), [0.075, 0.02, 0.04], [s * 0.085, 0.31, -0.115], [0, s * 0.25, s * 0.42]); add(h, 'cone', c('#4f3827'), [0.042, 0.16, 0.034], [s * 0.145, 0.4, -0.01], [-0.1, 0, -s * 0.45]); });
      add(h, 'ball', c('#d8c3a0'), [0.06, 0.04, 0.05], [0, 0.075, -0.1]);
      eyes(h, c, { x: 0.077, y: 0.222, z: -0.146, r: 0.052, white: '#e08a1c', iris: '#f0a024', pupil: [0.46, 0.46], lid: '#5d4430', tilt: 0.28, open: 0.3, out: 0.18 });
      add(h, 'cone', c('#2c2620', 'chitin'), [0.026, 0.09, 0.036], [0, 0.155, -0.178], [Math.PI * 0.92, 0, 0]); add(h, 'ball', c('#2c2620', 'chitin'), [0.024, 0.026, 0.03], [0, 0.188, -0.165]);
    },
  },
  cat: {
    name: 'Midnight', kind: 'SHELF CRITIC', line: 'Knocks things over. Mostly you.', fur: '#2b2a33', belly: '#e9e4e2', limb: '#2b2a33', wear: '#46524f', boot: '#2a2a30', sleeve: '#2b2a33', hand: '#e9e4e2', tail: 'cat', skin: 'fur', len: 0.015,
    head(h, c) {
      add(h, 'ball', c('#2b2a33'), [0.16, 0.14, 0.15], [0, 0.215, 0.015]); both(s => { add(h, 'ball', c('#2b2a33'), [0.07, 0.07, 0.07], [s * 0.105, 0.155, -0.035]); add(h, 'ball', c('#e9e4e2'), [0.044, 0.034, 0.04], [s * 0.032, 0.142, -0.143], [0, 0, 0], { fur: 0.006 }); add(h, 'ball', c('#2b2a33'), [0.045, 0.022, 0.035], [s * 0.068, 0.28, -0.1], [0, 0, s * 0.25], { fur: 0.006 }); });
      add(h, 'cap', c('#2b2a33'), [0.03, 0.06, 0.028], [0, 0.205, -0.135], [0.5, 0, 0], { fur: 0.005 }); add(h, 'ball', c('#e9e4e2'), [0.04, 0.028, 0.035], [0, 0.11, -0.12], [0, 0, 0], { fur: 0.006 }); add(h, 'ball', c('#d98a94', 'wet'), [0.017, 0.012, 0.012], [0, 0.17, -0.182]); add(h, 'box', c('#3a2a2c'), [0.003, 0.018, 0.004], [0, 0.152, -0.181]);
      ears(h, c, '#2b2a33', '#b98488', { l: 0.17, w: 0.078, x: 0.112, y: 0.375, tilt: 0.28 });
      eyes(h, c, { x: 0.076, y: 0.225, z: -0.124, r: 0.041, white: '#9fb83a', iris: '#a9c23e', pupil: [0.2, 0.62], lid: '#1d1c23', tilt: 0.3, open: 0.3, out: 0.3 }); whiskers(h, c, '#d9d6dc', 0.035, 0.145, -0.16);
    },
  },
  axolotl: {
    name: 'Lotl', kind: 'BATHTUB LEGEND', line: 'Cannot stop smiling. Will not stop shooting.', fur: '#e79aae', belly: '#f3d3d6', limb: '#df8ca2', boot: '#c9677f', sleeve: '#e79aae', hand: '#df8ca2', tail: 'fin', wear: '#3d5266', skin: 'wet', mats: { '#b8405f': ['wet', 0] }, barefoot: true,
    head(h, c) {
      add(h, 'ball', c('#e79aae'), [0.205, 0.12, 0.165], [0, 0.2, 0]); add(h, 'ball', c('#e79aae'), [0.15, 0.08, 0.11], [0, 0.185, -0.1]); add(h, 'ball', c('#f3d3d6'), [0.17, 0.06, 0.16], [0, 0.125, -0.04]);
      for (let i = -6; i <= 6; i++) { const a = i / 6 * 1.05; add(h, 'ball', c('#a84a62', 'wet'), [0.018, 0.0045, 0.01], [Math.sin(a) * 0.172, 0.148 + (i * i) * 0.0009, -0.04 - Math.cos(a) * 0.17], [0, -a, 0]); }
      both(s => {
        add(h, 'small', c('#a84a62'), [0.006, 0.005, 0.005], [s * 0.028, 0.212, -0.205]);
        [0.6, 0.08, -0.45].forEach((a) => {       // feathery gills: a stalk with paired filaments
          const w = s * (a - Math.PI / 2); add(h, 'cap', c('#e79aae'), [0.018, 0.1, 0.016], [s * 0.235, 0.21 + a * 0.16, 0.045], [0.25, 0, w]);
          for (let q = 0; q < 5; q++) { const l = 0.05 + q * 0.034; both(u => add(h, 'cone', c('#b8405f', 'wet'), [0.014, 0.075, 0.009], [s * (0.2 + l * Math.cos(a)) - u * s * Math.sin(a) * 0.022, 0.2 + a * 0.1 + l * Math.sin(a) + u * Math.cos(a) * 0.022, 0.05 + l * 0.22], [0.25, 0, w + u * s * 0.95], SOLID)); }
        });
      });
      eyes(h, c, { x: 0.138, y: 0.238, z: -0.122, r: 0.03, white: '#1c1418', iris: '#6b3b48', pupil: [0.5, 0.5], lid: '#d4879b', open: -0.1, out: 0.5 });
    },
  },
  shroom: {
    name: 'Sporeo', kind: 'FUN GUY', line: 'Grew overnight. Trained all morning.', fur: '#e3d3b6', belly: '#e3d3b6', limb: '#cdb993', wear: '#56603f', boot: '#6d4a30', sleeve: '#d8c6a4', hand: '#cdb993', skin: 'spore',
    head(h, c, team) {
      add(h, 'cap', c('#e3d3b6'), [0.115, 0.14, 0.11], [0, 0.17, 0]); both(s => { add(h, 'ball', c('#e3d3b6'), [0.045, 0.035, 0.035], [s * 0.06, 0.135, -0.09]); add(h, 'cap', c('#e3d3b6'), [0.018, 0.05, 0.016], [s * 0.05, 0.245, -0.1], [0, 0, Math.PI / 2 + s * 0.2]); }); add(h, 'ball', c('#e3d3b6'), [0.022, 0.026, 0.022], [0, 0.17, -0.115]); add(h, 'ball', c('#6b3a30'), [0.034, 0.006, 0.01], [0, 0.108, -0.135]);
      eyes(h, c, { x: 0.056, y: 0.2, z: -0.128, r: 0.032, iris: '#5d7a3a', lid: '#cfbb96', open: 0.45, out: 0.2 });
      add(h, 'half', c(team, 'gloss'), [0.31, 0.2, 0.31], [0, 0.29, 0.01]); add(h, 'ball', c(team, 'gloss'), [0.312, 0.045, 0.312], [0, 0.292, 0.01]);
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; add(h, 'box', c(i % 2 ? '#e9dcc2' : '#c9b894'), [0.007, 0.05, 0.17], [Math.sin(a) * 0.195, 0.262, 0.01 + Math.cos(a) * 0.195], [0.12, a, 0]); }
      add(h, 'cyl', c('#eadfc8', 'spore'), [0.128, 0.018, 0.125], [0, 0.235, 0]);
      for (const [a, e, r] of [[0.2, 0.75, 0.05], [0.9, 0.35, 0.036], [1.6, 0.6, 0.045], [2.3, 1.1, 0.04], [2.9, 0.5, 0.052], [3.6, 0.85, 0.03], [4.2, 0.6, 0.046], [5.3, 0.85, 0.04], [5.8, 0.3, 0.032], [1, 1.45, 0.045]]) add(h, 'ball', c('#efe6d2', 'spore'), [r, r * 0.35, r], [Math.sin(a) * Math.cos(e) * 0.31, 0.29 + Math.sin(e) * 0.2, 0.01 - Math.cos(a) * Math.cos(e) * 0.31], [Math.cos(a) * -(1.35 - e * 0.8), 0, -Math.sin(a) * (1.35 - e * 0.8)]);
    },
  },
  beetle: {
    name: 'Sir Scarab', kind: 'KNIGHT OF THE COMPOST', line: 'Polished this morning, in your honour.', fur: '#1f5a52', belly: '#16262a', limb: '#16262a', boot: '#0f191c', sleeve: '#1f5a52', hand: '#16262a', wings: 'shell', skin: 'chitin',
    head(h, c, team) {
      add(h, 'ball', c('#1f5a52'), [0.165, 0.12, 0.155], [0, 0.215, 0]); add(h, 'ball', c('#1f5a52'), [0.11, 0.06, 0.09], [0, 0.2, -0.11]); add(h, 'ball', c('#16262a'), [0.085, 0.06, 0.07], [0, 0.135, -0.1]);
      both(s => {
        add(h, 'ball', c('#0d1112', 'chitin'), [0.04, 0.045, 0.05], [s * 0.128, 0.21, -0.085]); add(h, 'small', c('#ffffff', 'eye'), [0.006, 0.008, 0.004], [s * 0.134 - 0.01, 0.23, -0.132]);
        add(h, 'cone', c('#16262a', 'chitin'), [0.024, 0.13, 0.02], [s * 0.05, 0.12, -0.17], [-1.75, 0, s * 0.5]); add(h, 'cap', c('#16262a', 'chitin'), [0.0075, 0.1, 0.0075], [s * 0.11, 0.27, -0.14], [-0.9, 0, -s * 0.9]); add(h, 'ball', c('#16262a', 'chitin'), [0.016, 0.03, 0.008], [s * 0.185, 0.315, -0.215], [-0.9, 0, -s * 0.9]);
        add(h, 'ball', c('#1f5a52'), [0.05, 0.022, 0.05], [s * 0.1, 0.265, -0.075], [0, 0, s * 0.3]);
      });
      add(h, 'cone', c('#1f5a52'), [0.06, 0.16, 0.06], [0, 0.34, -0.1], [-0.4, 0, 0]); add(h, 'cap', c('#16262a'), [0.024, 0.14, 0.024], [0, 0.42, -0.15], [-0.55, 0, 0]); both(s => add(h, 'cap', c('#16262a'), [0.018, 0.07, 0.018], [s * 0.034, 0.525, -0.225], [-0.8, 0, -s * 0.75]));
    },
  },
};
export const CHAR_IDS = Object.keys(CHARACTERS);
export const charOf = (id) => (Object.hasOwn(CHARACTERS, id) ? id : 'hopbot');

// Thicken what hangs off a bone without making it longer: every piece grows sideways (the bone runs along y),
// whichever way that piece itself is turned. Heads grow a little so they still sit right on the shoulders.
const AX = new THREE.Vector3();
function fatten(bone, k) {
  for (const o of bone.children) {
    if (!o.isMesh) continue;
    o.position.x *= k; o.position.z *= k;
    for (const a of ['x', 'y', 'z']) { AX.set(0, 0, 0); AX[a] = 1; AX.applyQuaternion(o.quaternion); o.scale[a] *= Math.hypot(AX.x * k, AX.y, AX.z * k); }
  }
}
function bulk(av, k) {
  fatten(av.hips, k); fatten(av.torso, k);
  for (const { th, kn } of av.legs) { fatten(th, k * 1.05); fatten(kn, k * 1.05); th.position.x *= k; }
  for (const { sh, el } of av.arms) { fatten(sh, k * 1.1); fatten(el, k * 1.05); sh.position.x *= 1 + (k - 1) * 0.8; }
  av.head.scale.multiplyScalar(1 + (k - 1) * 0.35);
}

// body, limbs, gear, tail and wings from the character's palette
// A Santa hat on the crown of the head: red cone flopping back, white fur brim and bobble. Characters that already
// wear a tall hat (the gnome) keep theirs. Only the big centred parts of the head count, so ears and antennae don't lift it.
function santaHat(h, c) {
  const kids = h.children.filter(o => o.isMesh);
  if (kids.some(o => o.userData.shape === 'cone' && o.position.y > 0.35 && o.scale.x > 0.12)) return;
  let top = -1, z = 0, R = 0.1;
  const HALF = { ball: 0.82, half: 0.9, cap: 1.3, box: 0.5, cyl: 0.5 };   // how far each shape reaches above its centre
  for (const o of kids) {
    const side = Math.abs(Math.abs(o.rotation.z) - Math.PI / 2) < 0.3;      // lying on its side: its width is now its height
    if (!HALF[o.userData.shape] || Math.abs(o.position.x) > 0.04 || (side ? o.scale.y : o.scale.x) < 0.09 || (!side && Math.abs(o.rotation.z) > 0.6)) continue;
    const t = o.position.y + (side ? o.scale.x : o.scale.y * HALF[o.userData.shape]);
    if (t > top) { top = t; z = o.position.z; }
    R = Math.max(R, Math.min(side ? o.scale.y * 1.3 : o.scale.x, o.scale.z));
  }
  if (top < 0) return;
  const red = c('#d3263a', 'cloth'), white = c('#f6f2ea', 'fur', 0.014), r = Math.min(0.13, R * 0.8), y = top + 0.012;
  // brim, a short wide base, then the tip bent back over it with the bobble hanging off the end
  add(h, 'cyl', white, [r * 1.12, 0.04, r * 1.12], [0, y, z], [0.1, 0, 0], { fur: 0.014 });
  add(h, 'cyl', red, [r * 0.98, 0.07, r * 0.98], [0, y + 0.05, z + 0.004], [0.12, 0, 0]);
  add(h, 'cone', red, [r * 0.86, 0.15, r * 0.86], [0, y + 0.15, z + 0.03], [0.45, 0, 0]);
  add(h, 'cone', red, [r * 0.42, 0.11, r * 0.42], [0, y + 0.21, z + 0.12], [1.5, 0, 0]);
  add(h, 'ball', white, 0.036, [0, y + 0.2, z + 0.18], [0, 0, 0], { fur: 0.016 });
}

export function dress(av, C, mat, team, glow, shirt = null) {
  // which colours are flesh, and what they are made of
  const L = C.len || 0, cls = C.cls || 'flesh', K = {};
  K[C.hand] = [C.limbSkin === 'cloth' ? C.skin : C.limbSkin || C.skin, 0]; K[C.limb] = [C.limbSkin || C.skin, C.limbSkin ? 0 : L * 0.7]; K[C.sleeve] = [C.limbSkin || C.skin, C.limbSkin ? 0 : L * 0.7]; K[C.belly] = [C.skin, L]; K[C.fur] = [C.skin, L]; Object.assign(K, C.mats || {});
  const c = (hex, surf, fur = 0, group = null) => {
    const k = surf ? [surf, fur, group] : K[hex] ? [...K[hex], cls] : ['plain', 0, null];
    return mat(hex, null, { userData: { surf: SURF[k[0]], fur: k[1], cls: k[2] } });
  };
  const suit = c(team, 'cloth', 0, 'suit'), fur = c(C.fur), limb = c(C.limb), sleeve = c(C.sleeve), hand = c(C.hand), boot = c(C.boot, C.bootSkin || (C.barefoot ? C.skin : 'leather'), 0, 'boot');
  const wear = C.wear ? c(C.wear, 'cloth', 0, 'wear') : null;
  const dark = c('#2c3038', 'cloth'), strap = c('#4a3826', 'leather'), brass = c('#b9913a', 'metal'), pad = c('#23272e', 'leather');
  // hips + legs
  add(av.hips, 'ball', wear || limb, [0.185, 0.115, 0.135]); add(av.hips, 'cyl', strap, [0.2, 0.05, 0.152], [0, 0.055, 0]); add(av.hips, 'box', brass, [0.052, 0.044, 0.02], [0, 0.055, -0.155]);
  both(s => { add(av.hips, 'box', pad, [0.05, 0.085, 0.085], [s * 0.205, 0.005, -0.02], [0, 0, s * 0.08]); add(av.hips, 'box', pad, [0.055, 0.022, 0.092], [s * 0.208, 0.052, -0.02], [0, 0, s * 0.08]); });
  av.legs.forEach(({ th, kn }, i) => {
    add(th, 'ball', limb, [0.1, 0.13, 0.105], [0, -0.08, 0.005]);
    if (wear) { add(th, 'cyl', wear, [0.108, 0.27, 0.112], [0, -0.13, 0.004]); add(th, 'ball', wear, [0.112, 0.1, 0.115], [0, -0.03, 0.004]); add(th, 'box', wear, [0.05, 0.1, 0.1], [i ? 0.1 : -0.1, -0.17, 0.005]); } add(th, 'cap', limb, [0.076, 0.21, 0.082], [0, -0.24, 0]);
    add(kn, 'ball', limb, [0.07, 0.07, 0.074]); add(kn, 'cap', limb, [0.06, 0.2, 0.064], [0, -0.17, 0.005]); add(kn, 'ball', limb, [0.068, 0.09, 0.07], [0, -0.12, 0.02]);
    add(kn, 'ball', pad, [0.064, 0.068, 0.036], [0, -0.005, -0.056]); add(kn, 'cyl', strap, [0.078, 0.018, 0.08], [0, -0.005, 0]); if (!wear) add(th, 'cyl', strap, [0.096, 0.022, 0.1], [0, -0.21, 0]);
    if (C.barefoot) { add(kn, 'ball', boot, [0.075, 0.05, 0.1], [0, -0.42, -0.02]); for (const t of [-1, 0, 1]) add(kn, 'cap', boot, [0.026, 0.09, 0.021], [t * 0.052, -0.437, -0.13], [Math.PI / 2, 0, -t * 0.32]); add(kn, 'cap', boot, [0.052, 0.08, 0.055], [0, -0.35, 0.01]); }
    else {
      add(kn, 'cap', boot, [0.077, 0.1, 0.08], [0, -0.33, 0.005]); add(kn, 'ball', boot, [0.08, 0.06, 0.125], [0, -0.405, -0.055]); add(kn, 'ball', boot, [0.072, 0.05, 0.07], [0, -0.415, 0.02]);
      add(kn, 'box', c('#17181b', 'leather'), [0.135, 0.026, 0.24], [0, -0.448, -0.05]); add(kn, 'cyl', strap, [0.087, 0.02, 0.09], [0, -0.28, 0.005]); for (const y of [0, 1]) add(kn, 'cyl', strap, [0.011, 0.1, 0.011], [0, -0.335 - y * 0.032, -0.083 - y * 0.018], [0, 0, Math.PI / 2]);
    }
    if (i) add(th, 'box', c('#1b1e24', 'leather'), [0.035, 0.16, 0.075], [0.1, -0.13, 0], [0, 0, 0.05]);      // holster
  });
  // torso: ribcage, belly, shoulders
  const T = av.torso;
  add(T, 'ball', fur, [0.205, 0.2, 0.155], [0, 0.3, 0.005]); add(T, 'ball', fur, [0.175, 0.17, 0.14], [0, 0.1, 0]); if (!wear) add(T, 'ball', c(C.belly), [0.13, 0.17, 0.07], [0, 0.12, -0.095]); both(s => add(T, 'ball', fur, [0.085, 0.08, 0.085], [s * 0.2, 0.415, 0.005]));
  if (wear) { add(T, 'cyl', wear, [0.192, 0.2, 0.158], [0, 0.08, 0]); add(T, 'ball', wear, [0.185, 0.14, 0.155], [0, 0.17, 0]); }
  if (C.stripes) for (const y of [0.03, 0.15]) add(T, 'cyl', c(C.stripes), [0.182, 0.05, 0.145], [0, y, 0]);
  if (C.len) add(T, 'ball', c(C.belly), [0.1, 0.07, 0.06], [0, 0.46, -0.1], [0, 0, 0], { fur: C.len * 1.5 });
  // plate vest in the player's colour, with pouches, straps and a radio
  add(T, 'cyl', suit, [0.205, 0.2, 0.165], [0, 0.3, 0]); add(T, 'ball', suit, [0.16, 0.11, 0.07], [0, 0.34, -0.12]); add(T, 'ball', suit, [0.17, 0.14, 0.07], [0, 0.33, 0.125]);
  both(s => { add(T, 'cap', suit, [0.05, 0.16, 0.055], [s * 0.135, 0.46, 0], [Math.PI / 2, 0, 0]); add(T, 'ball', suit, [0.088, 0.06, 0.095], [s * 0.255, 0.475, 0], [0, 0, -s * 0.35]); });
  add(T, 'cyl', dark, [0.212, 0.035, 0.172], [0, 0.205, 0]);
  if (shirt === 'xmas') {
    // the 2026 Christmas shirt: red knit below the vest and on the sleeves, white and green bands, snowflakes;
    // the vest and shoulder pads keep the team colour
    const knit = c('#c81f33', 'cloth'), snow = c('#f6f2ea', 'cloth'), pine = c('#1f6b3a', 'cloth');
    add(T, 'cyl', knit, [0.2, 0.19, 0.166], [0, 0.11, 0]); add(T, 'ball', knit, [0.198, 0.07, 0.164], [0, 0.02, 0]);
    add(T, 'cyl', snow, [0.204, 0.026, 0.17], [0, 0.03, 0]); add(T, 'cyl', pine, [0.204, 0.022, 0.17], [0, 0.17, 0]);
    for (const x of [-0.1, 0, 0.1]) { add(T, 'small', snow, [0.016, 0.016, 0.01], [x, 0.1, -0.168]); add(T, 'box', snow, [0.007, 0.05, 0.006], [x, 0.1, -0.17]); add(T, 'box', snow, [0.05, 0.007, 0.006], [x, 0.1, -0.17]); }
    av.sweater = { knit, snow };
  }
  for (const x of [-1, 0, 1]) { add(T, 'box', pad, [0.072, 0.088, 0.045], [x * 0.084, 0.222, -0.185 + Math.abs(x) * 0.018], [0, -x * 0.32, 0]); add(T, 'box', strap, [0.074, 0.02, 0.05], [x * 0.084, 0.262, -0.186 + Math.abs(x) * 0.018], [0, -x * 0.32, 0]); }
  add(T, 'box', c('#15181d'), [0.042, 0.08, 0.03], [-0.11, 0.385, -0.188], [0.12, 0, 0]); add(T, 'cyl', c('#15181d'), [0.005, 0.13, 0.005], [-0.125, 0.475, -0.18]); for (const y of [0.34, 0.375]) add(T, 'cyl', strap, [0.006, 0.13, 0.006], [0.07, y, -0.192], [0, 0, Math.PI / 2]);
  if (!C.wings && !C.extra) {
    add(T, 'box', c('#5a5340', 'cloth'), [0.25, 0.28, 0.12], [0, 0.3, 0.235]); add(T, 'box', c('#4d4737', 'cloth'), [0.2, 0.12, 0.05], [0, 0.23, 0.31]); add(T, 'cap', c('#8a7a58', 'cloth'), [0.052, 0.22, 0.052], [0, 0.475, 0.225], [0, 0, Math.PI / 2]);
    both(s => add(T, 'cyl', strap, [0.056, 0.02, 0.056], [s * 0.085, 0.475, 0.225], [0, 0, Math.PI / 2]));
  }
  // head
  add(av.head, 'cap', C.skin === 'paint' ? c('#59637a', 'metal') : fur, [0.07, 0.07, 0.07], [0, 0.04, 0.01]);
  C.head(av.head, c, team, glow); if (XMAS) santaHat(av.head, c); if (C.extra) C.extra(av, c, team);
  av.head.traverse(o => { if (o.isMesh) o.userData.fine = true; }); av.head.scale.setScalar(C.head1 || 1.14);
  // arms + gloved or bare hands
  av.arms.forEach(({ sh, el }, i) => {
    const s = i ? 1 : -1;
    const sl = av.sweater ? av.sweater.knit : sleeve;
    add(sh, 'ball', sl, [0.072, 0.079, 0.074], [0, -0.01, 0]); add(sh, 'cap', sl, [0.056, 0.16, 0.059], [0, -0.15, 0]);
    if (av.sweater) add(el, 'cyl', av.sweater.snow, [0.054, 0.035, 0.056], [0, -0.17, 0]); add(el, 'ball', sleeve, [0.05, 0.05, 0.052]); add(el, 'cap', sleeve, [0.045, 0.14, 0.048], [0, -0.11, 0]);
    add(sh, 'cyl', suit, [0.066, 0.05, 0.07], [0, -0.12, 0], [0, 0, 0], SOLID); add(el, 'cyl', pad, [0.055, 0.045, 0.057], [0, -0.195, 0]);
    add(el, 'ball', hand, [0.042, 0.05, 0.048], [0, -0.258, -0.005]); for (const f of [-1, 0, 1]) add(el, 'cap', hand, [0.015, 0.052, 0.016], [f * 0.026, -0.297, -0.028], [0.9, 0, 0]); add(el, 'cap', hand, [0.015, 0.04, 0.016], [-s * 0.045, -0.268, -0.03], [0.6, 0, -s * 0.6]);
  });
  bulk(av, CHAR_BULK);
  if (C.tail) {
    const t = av.tail = new THREE.Group(); t.position.set(0, 0.02, 0.13); av.hips.add(t);
    if (C.tail === 'fox') { add(t, 'cap', fur, [0.045, 0.12, 0.045], [0, 0.01, 0.07], [-1.1, 0, 0]); add(t, 'ball', fur, [0.085, 0.085, 0.16], [0, 0.07, 0.2], [-0.5, 0, 0], { fur: 0.06 }); add(t, 'ball', fur, [0.1, 0.1, 0.16], [0, 0.19, 0.32], [-0.9, 0, 0], { fur: 0.07 }); add(t, 'ball', c('#f1e3cf'), [0.07, 0.075, 0.13], [0, 0.34, 0.4], [-1.15, 0, 0], { fur: 0.055 }); }
    if (C.tail === 'cat') for (let i = 0; i < 9; i++) add(t, 'ball', i > 7 ? c('#e9e4e2') : fur, [0.034, 0.034, 0.042], [Math.sin(i * 0.5) * 0.025, 0.01 + i * i * 0.0065, 0.03 + i * 0.05 - i * i * 0.0032]);
    if (C.tail === 'fin') { add(t, 'ball', fur, [0.055, 0.065, 0.24], [0, 0, 0.16]); add(t, 'ball', c('#b8405f'), [0.013, 0.12, 0.25], [0, 0.035, 0.22]); }
  }
  if (C.wings) {
    av.wings = [-1, 1].map(s => {
      const w = new THREE.Group(); w.position.set(s * 0.07, 0.4, 0.17); T.add(w); w.userData.s = s; w.userData.kind = C.wings;
      if (C.wings === 'bee') {
        const m = c('#cfdcdf', 'eye'), vein = c('#4d4030'); add(w, 'ball', m, [0.21, 0.085, 0.005], [s * 0.21, 0.1, 0.03], [0, 0, s * 0.45]); add(w, 'ball', m, [0.13, 0.06, 0.005], [s * 0.15, -0.05, 0.03], [0, 0, -s * 0.25]);
        for (const [a, l] of [[0.62, 0.36], [0.45, 0.38], [0.28, 0.33], [-0.2, 0.25], [-0.38, 0.22]]) add(w, 'cyl', vein, [0.0035, l, 0.008], [s * Math.cos(a) * l / 2, Math.sin(a) * l / 2, 0.03], [0, 0, s * (a - Math.PI / 2)]);
      }
      if (C.wings === 'owl') { add(w, 'ball', fur, [0.11, 0.2, 0.045], [s * 0.1, -0.08, 0.02], [0.1, 0, s * 0.18]); for (let i = 0; i < 5; i++) add(w, 'ball', c(i % 2 ? '#4f3827' : C.fur), [0.03, 0.17, 0.012], [s * (0.03 + i * 0.037), -0.27 + i * 0.026, 0.05 - i * 0.008], [0.15, 0, s * (0.05 + i * 0.07)], SOLID); }
      if (C.wings === 'shell') { add(w, 'ball', fur, [0.125, 0.28, 0.085], [s * 0.052, -0.12, 0]); for (let i = 0; i < 4; i++) add(w, 'ball', c('#123a35', 'chitin'), [0.005, 0.2 - i * 0.02, 0.06], [s * (0.03 + i * 0.03), -0.12, 0.042 - i * 0.008], [0, s * i * 0.25, 0]); }
      return w;
    });
  }
}
