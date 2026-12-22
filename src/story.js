// The opening story: a star falls into a toybox and the toys wake up. About 22 seconds, played live with the game's
// own characters and simple shapes, so there is no video or extra file to download. Skippable at any moment.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { CHAR_IDS } from './characters.js';
import { GEO } from './organics.js';
import { setReflections } from './surface.js';
import { initAudio, setVolume, sfx } from './audio.js';
import { music } from './music.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const span = (t, a, b) => clamp((t - a) / (b - a));
const LINES = [
  [0.5, 4.5, 'Every night, when the lights go out, the toys lie still.'], [5.1, 8.6, 'Until the night a star fell.'],
  [11.4, 15, 'It landed in the toybox, and everyone woke up.'], [15.4, 18.3, 'Hold the star at sunrise and it grants one wish.'], [18.6, 20.4, 'One star. One wish. Everyone wants it.'],
];
const END = 21.2, LAND = [[0, -6.6], [-2.7, -5.6], [2.7, -5.6], [-5.2, -4.4], [5.2, -4.4]], GUN = ['rifle', 'volt', 'lmg', 'rail', 'shotgun'];

// plays the story over the menu; resolves when it is finished or skipped
export function playStory({ hero = 'fox', color = '#3ec1ff', settings }) {
  const box = $('story'), canvas = $('story-cv').cloneNode(false); $('story-cv').replaceWith(canvas); box.hidden = false; box.classList.remove('end');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, settings.quality === 'high' ? 1.75 : 1.25)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  r.shadowMap.enabled = settings.quality !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 300), night = new THREE.Color('#0d1838'), dawn = new THREE.Color('#ff9d6b'), own = [];
  scene.background = night.clone(); setReflections('#5a6ea8', '#2c2438');
  const mat = (c, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o }); own.push(m); return m; };
  const glow = (c, o = 1) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); own.push(m); return m; };
  const add = (geo, m, s, p, rot = [0, 0, 0], to = scene) => { const o = new THREE.Mesh(geo, m); o.scale.set(...s); o.position.set(...p); o.rotation.set(...rot); o.castShadow = o.receiveShadow = !m.isMeshBasicMaterial; to.add(o); return o; };

  // ---- the room: floorboards, a wall with a window, a few forgotten toys
  for (let i = -9; i <= 9; i++) add(GEO.box, mat(i % 2 ? '#8a5f45' : '#7d543c'), [3.16, 0.4, 44], [i * 3.2, -0.2, -2]);
  const wall = mat('#4f5c8c'), frame = mat('#f2e6cf', { roughness: 0.5 });
  add(GEO.box, wall, [22, 34, 0.6], [-18, 15, 16]); add(GEO.box, wall, [22, 34, 0.6], [18, 15, 16]); add(GEO.box, wall, [14.2, 6, 0.6], [0, 3, 16]); add(GEO.box, wall, [14.2, 14, 0.6], [0, 25, 16]);
  for (const x of [-7, 0, 7]) add(GEO.box, frame, [x ? 0.8 : 0.35, 12.6, 1], [x, 12, 15.8]); for (const y of [6, 12, 18]) add(GEO.box, frame, [14.6, y === 12 ? 0.35 : 0.8, y === 6 ? 2.2 : 1], [0, y, 15.6]);
  const moon = add(GEO.sph, glow('#fff3cf'), [3.4, 3.4, 0.4], [8.5, 23, 62]); add(GEO.sph, glow('#8fa8ff', 0.16), [6.4, 6.4, 0.3], [8.5, 23, 63]);
  const sky = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) { sky[i * 3] = (Math.random() - 0.5) * 110; sky[i * 3 + 1] = Math.random() * 60; sky[i * 3 + 2] = 70; }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sky, 3)), new THREE.PointsMaterial({ color: '#dfe8ff', size: 0.32, transparent: true })); scene.add(stars);
  add(GEO.cyl, mat('#c4473a', { roughness: 0.95 }), [9.5, 0.1, 9.5], [0, 0.05, -1]); add(GEO.cyl, mat('#a9743f', { roughness: 0.95 }), [8.4, 0.12, 8.4], [0, 0.06, -1]);
  const cubes = [['#ffc629', [-9, 1.3, 2], 0.4], ['#3ec1ff', [-10.4, 1.3, 5.4], -0.2], ['#ff6a4d', [-9.4, 3.9, 3.4], 0.9], ['#55c46b', [10.5, 1.3, 5], 0.6]];
  for (const [c, p, y] of cubes) { add(GEO.box, mat(c, { roughness: 0.45 }), [2.6, 2.6, 2.6], p, [0, y, 0]); add(GEO.box, frame, [1.7, 1.7, 2.66], p, [0, y, 0]); add(GEO.box, frame, [2.66, 1.7, 1.7], p, [0, y, 0]); }
  add(GEO.sph, mat('#e8452c', { roughness: 0.3 }), [2, 2, 2], [9.6, 2, 0.6]); add(GEO.tor, frame, [1.75, 1.75, 1.75], [9.6, 2, 0.6], [1.2, 0.3, 0]);
  add(GEO.cyl, mat('#ffb52e'), [0.42, 9, 0.42], [7.5, 0.45, -9], [0, 0.5, Math.PI / 2]);

  // ---- the toybox
  const chest = new THREE.Group(); scene.add(chest); const red = mat('#2f8f6b', { roughness: 0.5 }), trim = mat('#ffc629', { roughness: 0.4, metalness: 0.2 }), dark = mat('#1a1420');
  for (const z of [-2, 2]) add(GEO.box, red, [6.4, 2.8, 0.3], [0, 1.4, z], [0, 0, 0], chest); for (const x of [-3.2, 3.2]) add(GEO.box, red, [0.3, 2.8, 4.3], [x, 1.4, 0], [0, 0, 0], chest); add(GEO.box, dark, [6.2, 0.2, 4], [0, 0.15, 0], [0, 0, 0], chest);
  for (const x of [-3.2, 3.2]) for (const z of [-2, 2]) add(GEO.box, trim, [0.55, 2.9, 0.55], [x, 1.42, z], [0, 0, 0], chest);
  add(GEO.cyl, trim, [0.95, 0.14, 0.95], [0, 1.45, -2.16], [Math.PI / 2, 0, 0], chest); add(GEO.sph, red, [0.5, 0.5, 0.12], [0, 1.45, -2.24], [0, 0, 0], chest);
  const lid = new THREE.Group(); lid.position.set(0, 2.85, 2.1); chest.add(lid); add(GEO.box, red, [6.8, 0.5, 4.6], [0, 0.25, -2.15], [0, 0, 0], lid); add(GEO.box, trim, [6.95, 0.2, 4.75], [0, 0.1, -2.15], [0, 0, 0], lid);
  const leak = add(GEO.box, glow('#ffd76a', 0), [7, 0.12, 4.8], [0, 2.85, -0.05], [0, 0, 0], chest), beam = add(new THREE.CylinderGeometry(6, 2.2, 1, 24, 1, true), glow('#ffd76a', 0), [1, 16, 0.75], [0, 10.6, 0]);

  // ---- light
  const hemi = new THREE.HemisphereLight('#7f95e0', '#3a2a35', 1.5); scene.add(hemi);
  const key = new THREE.DirectionalLight('#b9ccff', 2.2); key.position.set(9, 22, -16); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.001; key.shadow.normalBias = 0.04;
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 }); scene.add(key);
  const rim = new THREE.DirectionalLight('#8fb0ff', 1.6); rim.position.set(-4, 12, 18); scene.add(rim);

  // ---- the star and its sparks
  const star = new THREE.Group(), core = add(GEO.sph, glow('#fff6d0'), [0.34, 0.34, 0.34], [0, 0, 0], [0, 0, 0], star), lamp = new THREE.PointLight('#ffcf6a', 0, 40, 1.4); star.add(lamp); scene.add(star);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,220,130,.75)'); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.setScalar(3.4); star.add(halo);
  const rays = [0, 1].map(i => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(i ? 0.3 : 6, i ? 6 : 0.3, 1); star.add(s); return s; });
  const N = 220, sp = new Float32Array(N * 3), sc = new Float32Array(N * 3), sparks = Array.from({ length: N }, () => ({ l: 0 })); let si = 0;
  const pts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)).setAttribute('color', new THREE.BufferAttribute(sc, 3)), new THREE.PointsMaterial({ map: tex, size: 0.55, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); pts.frustumCulled = false; scene.add(pts);
  const spark = (p, v, life, c) => { const s = sparks[si++ % N]; Object.assign(s, { p: [...p], v, l: life, m: life, c: new THREE.Color(c) }); };
  const burst = (p, n, f) => { for (let i = 0; i < n; i++) spark(p, [(Math.random() - 0.5) * f, Math.random() * f, (Math.random() - 0.5) * f], 0.8 + Math.random(), ['#ffd76a', '#ff9a4a', '#8fe0ff', '#ff8fc4'][i % 4]); };

  // ---- the cast, sculpted one per frame while the window is on screen
  const ids = [hero, ...CHAR_IDS.filter(c => c !== hero)].slice(0, 5), cols = [color, '#ff5d5d', '#ffc629', '#55c46b', '#b98cff'], cast = [];
  function starAt(t) {
    if (t < 5) { const k = span(t, 2.9, 5); return [lerp(-20, 2.5, k), lerp(31, 13, k * k), lerp(60, 20, k)]; }
    if (t < 7.7) { const k = span(t, 5, 7.7), a = k * 5.6, w = (1 - k) * 8.5; return [Math.sin(a) * w + 2.5 * (1 - k), lerp(13, 5.6, ease(k)), Math.cos(a) * w + lerp(11.5, 0, k)]; }
    if (t < 8.2) return [0, lerp(5.6, 1.2, span(t, 7.7, 8.2) ** 2), 0];
    if (t < 11) return [0, 1.2, 0];
    if (t < 18.8) return [0, lerp(1.2, 6.6, ease(span(t, 11, 12.4))) + Math.sin(t * 2) * 0.16, -2.4 * ease(span(t, 12, 14))];
    const k = span(t, 18.8, 20.2), a = k * Math.PI * 2; return [Math.sin(a) * 4.6 * (1 - k * 0.4), lerp(6.6, t < 20.2 ? 1.6 : 4.1 + Math.sin(t * 1.7) * 0.15, t < 20.2 ? ease(k) : ease(span(t, 20.2, 21.4))), lerp(-2.4, t < 20.2 ? -6 : -4.6, k) - Math.sin(a * 0.5) * 4];
  }

  return new Promise((done) => {
    let t = 0, slow = 0, px = r.getPixelRatio(), last = performance.now(), raf = 0, line = -1, shut = false, over = false, w = 0, h = 0; const said = new Set(), once = (k, at, f) => { if (t >= at && !said.has(k)) { said.add(k); f(); } };
    const look = new THREE.Vector3(0, 11, 20), want = new THREE.Vector3();
    function sound() { initAudio(); setVolume(settings.volume); music.setVolume(settings.music); if (!music.playing) music.play('night'); $('story-sound').hidden = true; }
    function finish() {
      if (shut) return; shut = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey, true); box.removeEventListener('pointerdown', sound); music.stop(); box.classList.add('out');
      setTimeout(() => {
        cast.forEach(c => c.a.dispose(scene)); own.forEach(m => m.dispose()); tex.dispose(); scene.traverse(o => { if (o.isPoints || o === beam) o.geometry.dispose(); }); r.dispose(); r.forceContextLoss?.(); box.hidden = true; box.classList.remove('out', 'end'); done();
      }, 380);
    }
    const onKey = (e) => { if (['Escape', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); sfx.ui(); finish(); } };
    window.addEventListener('keydown', onKey, true); box.addEventListener('pointerdown', sound); $('story-skip').onclick = finish; $('story-go').onclick = () => { sfx.ui(); finish(); };
    $('story-sound').hidden = false; $('story-line').textContent = ''; if (navigator.userActivation && navigator.userActivation.isActive) sound();

    function frame(now) {
      if (shut) return; raf = requestAnimationFrame(frame);
      const real = (now - last) / 1000, dt = Math.min(t < 0.6 ? 0.05 : 0.25, real); last = now;   // keeps real time even at a few frames a second
      if (t > 1 && real < 0.5) { slow += ((real > 0.042 ? 1 : 0) - slow) * 0.06; if (slow > 0.75) { slow = 0; if (r.shadowMap.enabled) { r.shadowMap.enabled = false; r.shadowMap.needsUpdate = true; } else if (px > 1) { px = Math.max(1, px * 0.8); r.setPixelRatio(px); w = 0; } } }   // struggling: shadows off, then fewer pixels, never under 1x
      if (document.hidden || $('rotate-overlay').getClientRects().length) return;      // wait until the phone is turned
      t += dt; box.dataset.t = t.toFixed(1);
      const cw = canvas.clientWidth, ch = canvas.clientHeight; if (cw && (cw !== w || ch !== h)) { w = cw; h = ch; r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 1 ? 62 : 40; cam.updateProjectionMatrix(); }
      if (t > 0.4 && cast.length < ids.length) { const i = cast.length, a = new Avatar(cols[i], '', ids[i]); a.tag.visible = false; a.setDetail(2); a.root.traverse(o => { if (o.isMesh && !o.userData.strands) o.castShadow = true; }); scene.add(a.root); cast.push({ a, vy: 0 }); a.root.visible = false; }
      // captions
      const li = LINES.findIndex(l => t >= l[0] && t < l[1]); if (li !== line) { line = li; $('story-line').classList.toggle('on', li >= 0); if (li >= 0) $('story-line').textContent = LINES[li][2]; }
      // the star
      const S = starAt(t), inBox = t > 8.2 && t < 11, vis = t > 2.9 && !inBox; star.position.set(...S); halo.visible = core.visible = vis; rays.forEach((q, i) => { q.visible = vis; q.material.rotation = t * 0.5; q.scale.set(i ? 0.3 : 5 + Math.sin(t * 9), i ? 5 + Math.cos(t * 8) : 0.3, 1); }); halo.scale.setScalar((t < 5 ? 5 : 3.4) + Math.sin(t * 6) * 0.3);
      const pulse = inBox ? 0.5 + 0.5 * Math.sin(t * 9) : 1; lamp.intensity = t < 4.2 ? 0 : inBox ? 60 * pulse * span(t, 8.2, 10.5) : t < 11 ? 110 : 60;
      if (vis && t < 20.4) for (let i = 0; i < 3; i++) spark(S, [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6 - 0.4, (Math.random() - 0.5) * 1.6], 0.5 + Math.random() * 0.7, i ? '#ffb84a' : '#fff0b8');
      for (let i = 0; i < N; i++) { const s = sparks[i]; if (s.l > 0) { s.l -= dt; s.v[1] -= dt * 2.4; for (const j of [0, 1, 2]) { s.p[j] += s.v[j] * dt; sp[i * 3 + j] = s.p[j]; } const k = clamp(s.l / s.m); sc[i * 3] = s.c.r * k; sc[i * 3 + 1] = s.c.g * k; sc[i * 3 + 2] = s.c.b * k; } else sc[i * 3] = sc[i * 3 + 1] = sc[i * 3 + 2] = 0; }
      pts.geometry.attributes.position.needsUpdate = pts.geometry.attributes.color.needsUpdate = true;
      // the box: ajar, slams shut, rattles, flies open
      const open = t < 8.15 ? 0.95 : t < 8.4 ? 0.95 * (1 - span(t, 8.15, 8.35)) : t < 11 ? Math.max(0, Math.sin(t * 24)) * 0.07 * span(t, 8.8, 11) : 1.95 * (1 + Math.exp(-(t - 11) * 5) * Math.sin((t - 11) * 14) * 0.22) * span(t, 11, 11.18);
      chest.visible = t > 5; lid.rotation.x = open; const rattle = t > 8.8 && t < 11 ? span(t, 8.8, 11) : 0; chest.rotation.set(0, Math.sin(t * 37) * 0.02 * rattle, Math.sin(t * 31) * 0.025 * rattle); chest.position.y = Math.abs(Math.sin(t * 18)) * 0.16 * rattle;
      leak.material.opacity = inBox ? (0.35 + pulse * 0.65) * span(t, 8.3, 9.5) : 0; beam.material.opacity = 0.1 * span(t, 11, 11.2) * (1 - span(t, 13, 15.5)); beam.visible = beam.material.opacity > 0.01;
      once('whoosh', 3, () => sfx.pad(null)); once('in', 5, () => sfx.djump(null)); once('slam', 8.3, () => { sfx.door(null, true); burst([0, 3, -2], 14, 3); }); for (let i = 0; i < 4; i++) once('rat' + i, 9.1 + i * 0.45, () => sfx.land(null, 1));
      once('open', 11, () => { sfx.boom(null); sfx.pad(null); burst([0, 3.2, 0], 90, 11); });
      // the cast: jump out, land in a ring, look up, square up, then the star picks you
      cast.forEach((c, i) => {
        const t0 = 11.25 + i * 0.22, k = span(t, t0, t0 + 1), L = LAND[i]; if (t < t0) { c.a.root.visible = false; return; }
        const air = k < 1, p = [lerp(L[0] * 0.3, L[0], k), lerp(1.2, 0, k) + Math.sin(k * Math.PI) * 4.2, lerp(0, L[1], k)]; once('jump' + i, t0, () => sfx.djump(null)); once('land' + i, t0 + 1, () => { sfx.land(null, 1); burst([p[0], 0.1, p[2]], 5, 2); });
        let yaw = 0, pitch = 0, aim = false; const toStar = Math.atan2(p[0] - S[0], p[2] - S[2]);
        if (t > 15 && t < 17.3) { yaw = toStar; pitch = 0.7; }
        else if (t >= 17.3 && t < 18.9) { const o = LAND[[4, 3, 1, 2, 0][i]] || LAND[0]; yaw = Math.atan2(p[0] - o[0], p[2] - o[1]); aim = true; once('cock' + i, 17.35 + i * 0.09, () => sfx.pump()); }
        else if (t >= 18.9 && i) { yaw = L[0] < 0 ? -0.3 : 0.3; aim = true; }
        c.y = c.y === undefined ? yaw : c.y + Math.atan2(Math.sin(yaw - c.y), Math.cos(yaw - c.y)) * Math.min(1, dt * 8); c.p = lerp(c.p || 0, pitch, Math.min(1, dt * 6));
        c.a.update(dt, { pos: p, yaw: c.y, pitch: c.p, vel: [0, air ? 4.2 * Math.cos(k * Math.PI) * Math.PI : 0, 0], crouched: false, airborne: air, sliding: false, alive: true, weapon: GUN[i], aim });
      });
      once('pick', 20.2, () => { sfx.kill(); sfx.pad(null); burst([0, 1.6, -6.4], 90, 9); });
      // the sky turns while the title comes up
      const d = ease(span(t, 18.8, 23)); scene.background.copy(night).lerp(dawn, d); stars.material.opacity = 1 - d; moon.material.opacity = 1 - d * 0.8; rim.color.set('#8fb0ff').lerp(dawn, d); rim.intensity = 1.6 + d * 2.6; hemi.intensity = 1.5 + d * 0.7;
      // camera, one cut per line
      const A = cam.position;
      if (t < 5) { const k = ease(t / 5.6); A.set(lerp(-4, 0, k), lerp(6, 8.5, k), lerp(-13, -3, k)); look.set(0, lerp(10.5, 12.6, k), 20); }
      else if (t < 11) { const k = ease(span(t, 5, 11)); A.set(lerp(7.5, 4.6, k), lerp(6.6, 4.6, k), lerp(-13, -10, k)); want.set(S[0] * 0.8, lerp(S[1], 1.9, span(t, 7, 8.2)), S[2] * 0.5); if (t < 5.06) look.set(1, 9, 6); look.lerp(want, Math.min(1, dt * 4)); }
      else if (t < 15) { const k = span(t, 11, 15); A.set(lerp(-1.5, 1, k), lerp(2.1, 2.6, k), lerp(-16.5, -14.6, k)); look.set(0, lerp(3.9, 2.6, ease(k)), 0); A.x += Math.exp(-(t - 11) * 4) * Math.sin(t * 60) * 0.25; }
      else if (t < 18.8) { const k = span(t, 15, 18.8), a = lerp(0.85, -0.35, ease(k)); A.set(Math.sin(a) * 11.5, lerp(1.1, 2.4, k), -5 - Math.cos(a) * 9.5); look.set(0, lerp(3.3, 1.6, ease(span(t, 16.6, 17.6))), -4.8); }
      else { const k = ease(span(t, 18.8, 22)); A.set(Math.sin(t * 0.3) * 0.3, lerp(2.6, 1.7, k), lerp(-17, -13.8, k)); look.set(0, lerp(2.1, 1.35, k), -6); }
      cam.lookAt(look); if (t >= END && !over) { over = true; box.classList.add('end'); $('story-go').focus({ preventScroll: true }); }
      r.render(scene, cam);
    }
    raf = requestAnimationFrame(frame);
  });
}
