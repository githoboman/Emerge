// The menu stage: your character standing in the selected world, seen up close.
import { myShirt } from './season.js';
import * as THREE from 'three';
import { World } from './physics.js';
import { buildMap } from './maps/index.js';
import { Avatar } from './avatar.js';
import { CHAR_IDS } from './characters.js';
import { setReflections } from './surface.js';

// where the character stands on each map and which way they face (yaw); the camera looks back at them
const STAGE = {
  garden: { pos: [-20, 0, 5], yaw: 1.9 }, desk: { pos: [-14, 0, 12], yaw: 2.6 },
  maple: { pos: [0, 0, 0], yaw: 2.5 }, sunstone: { pos: [0, 0, 0], yaw: 2.5 }, drill: { pos: [0, 0, 0], yaw: 2.5 }, saltworks: { pos: [0, 0, 0], yaw: 2.5 },
};
const IDLE = { vel: [0, 0, 0], crouched: false, airborne: false, sliding: false, alive: true, weapon: 'rifle', pitch: 0 };

export class MenuPreview {
  constructor(canvas) {
    this.canvas = canvas; this.running = false; this.mapId = 'garden';
    this.char = 'hopbot'; this.color = '#3ec1ff'; this.mouse = [0, 0];
    window.addEventListener('pointermove', (e) => { this.mouse = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; });
  }

  start() {
    if (this.running) return;
    this.running = true;
    if (this.used) { const c = this.canvas.cloneNode(false); this.canvas.replaceWith(c); this.canvas = c; }
    this.used = true;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'low-power' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = this.scene = new THREE.Scene(), world = new World();
    const map = this.map = buildMap(this.mapId, world, scene, { nav: false, lite: true }), e = map.env;
    scene.background = new THREE.Color(e.mid); setReflections(e.mid, e.hemiGround);
    scene.fog = new THREE.Fog(e.fog, e.fogNear || 45, e.fogFar || 150);
    scene.add(new THREE.HemisphereLight(e.hemiSky, e.hemiGround, (e.hemiI || 1.25) * 1.1));
    const S = this._stand(world, STAGE[this.mapId] || STAGE.garden, map), at = this.at = S.pos;
    const sun = new THREE.DirectionalLight(e.sun, e.sunI); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    sun.position.set(at[0] + 28, at[1] + 44, at[2] + 22); sun.target.position.set(...at); scene.add(sun, sun.target);
    // soft fill so the face is never in full shade
    const fill = new THREE.PointLight('#fff1dc', 14, 9, 1.6); fill.position.set(at[0] - Math.sin(S.yaw) * 2.6, at[1] + 2.5, at[2] - Math.cos(S.yaw) * 2.6); scene.add(fill);
    this.yaw = S.yaw; this.hop = 0; this._hero();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 480);
    this.t = 0; this.last = performance.now(); this.cam = [0, 0];
    this._resize(); this._onResize = () => this._resize(); window.addEventListener('resize', this._onResize);
    const loop = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt; this._resize();
      for (const i of [0, 1]) this.cam[i] += (this.mouse[i] - this.cam[i]) * Math.min(1, dt * 3);
      const a = this.yaw + Math.sin(this.t * 0.22) * 0.1 + this.cam[0] * 0.22, d = this.dist, cam = this.camera;
      cam.position.set(at[0] - Math.sin(a) * d, at[1] + 1.15 - this.cam[1] * 0.25, at[2] - Math.cos(a) * d);
      cam.lookAt(at[0], at[1] + 1.02, at[2]);
      this.hop = Math.max(0, this.hop - dt * 1.9); const h = Math.sin((1 - this.hop) * Math.PI) * (this.hop > 0 ? 0.4 : 0);
      this.hero.update(dt, { ...IDLE, pos: [at[0], at[1] + h, at[2]], yaw: this.yaw + this.cam[0] * 0.3 + (this.hop > 0 ? this.hop * this.hop * 6.283 : 0), pitch: -this.cam[1] * 0.25, airborne: h > 0.05, wave: this.hop <= 0 && this.waveT > 0 ? (this.waveT = Math.max(0, this.waveT - dt)) : 0 });
      if (map.tick) map.tick(this.t);
      r.render(scene, cam);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ground height under the stage spot (falls back to a spawn if something is in the way)
  _stand(world, S, map) {
    const ok = (p) => !world.overlaps([p[0] - 0.5, p[1] + 0.1, p[2] - 0.5], [p[0] + 0.5, p[1] + 2, p[2] + 0.5]);
    // the camera sits in front of the character and needs a clear view, with the map's middle behind them if possible
    const view = (p, yaw) => [-0.3, 0, 0.3].every(d => { const a = yaw + d, c = [p[0] - Math.sin(a) * 5.6, p[1] + 1.2, p[2] - Math.cos(a) * 5.6]; return world.lineOfSight([p[0], p[1] + 1.2, p[2]], c) && world.lineOfSight([p[0], p[1] + 0.5, p[2]], [c[0], p[1] + 0.6, c[2]]); });
    for (const p of [S.pos, ...map.spawns]) { if (!ok(p)) continue; const y0 = p === S.pos ? S.yaw : Math.atan2(-p[0], -p[2]) + Math.PI; for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) if (view(p, y0 + d)) return { pos: p, yaw: y0 + d }; }
    return S;
  }
  _hero() {
    if (this.hero) this.hero.dispose(this.scene);
    this.hero = new Avatar(this.color, 'You', this.char, false, myShirt()); this.hero.tag.visible = false; this.hero.root.traverse(o => { if (o.isMesh && !o.userData.strands) o.castShadow = true; }); this.hero.setDetail(2);
    this.scene.add(this.hero.root); this.waveT = 2.6;
  }
  setHero(char, color) { const ch = char !== this.char; this.char = char; this.color = color; if (this.running) { this._hero(); if (ch) this.hop = 1; } }

  // one small picture per character, for the picker and the HUD
  // (drawn a couple per frame, so the menu never stalls); each(id, url) hears about every one
  static async portraits(color, each, go, size = 128) {
    await new Promise(q => setTimeout(q, 350)); if (!go()) return;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(size, size); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16.5, 1, 0.1, 20), out = {};
    s.add(new THREE.HemisphereLight('#ffffff', '#b9a48c', 2.2)); const l = new THREE.DirectionalLight('#fff4e0', 2.6); l.position.set(-1.5, 3, -3); s.add(l);
    cam.position.set(-0.95, 1.95, -2.9); cam.lookAt(0, 1.83, 0);
    for (const id of CHAR_IDS) {
      await new Promise(q => setTimeout(q, 30)); if (!go()) break; const a = new Avatar(color, '', id, true); a.tag.visible = false; a.setDetail(2); a.update(1, { ...IDLE, pos: [0, 0, 0], yaw: 0, weapon: 'none' }); a.gunPivot.visible = false; a.arms.forEach(x => { x.sh.visible = false; }); s.add(a.root);
      r.render(s, cam); each(id, out[id] = r.domElement.toDataURL('image/png')); a.dispose(s);
    }
    r.dispose(); r.forceContextLoss?.(); return out;
  }

  _resize() {
    const w = this.canvas.clientWidth | 0, h = this.canvas.clientHeight | 0;
    if (!w || !h || (this._w === w && this._h === h)) return;
    this._w = w; this._h = h; this.renderer.setSize(w, h, false);
    this.dist = w / h < 1 ? 7.4 : 5.3; this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  setMap(id) { if (id === this.mapId && this.running) return; this.mapId = id; if (this.running) { this.stop(); this.start(); } }
  stop() {
    if (!this.running) return;
    this.running = false; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this._onResize);
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); });
    this.hero = null; this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.renderer = null; this.scene = null; this._w = this._h = 0;
  }
}
