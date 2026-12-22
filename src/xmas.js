// The Christmas look: snow over the menu, a string of lights, snow-capped panels, an event ribbon,
// and light snowfall in the world. Only while XMAS is on (see season.js); nothing here changes play.
import * as THREE from 'three';
import { XMAS, xmasDates, setXmas } from './season.js';

export function xmasUi() {
  const on = XMAS, chk = document.getElementById('xmas-on');
  if (chk) { chk.closest('label').hidden = !on && !xmasDates(); chk.checked = on; chk.onchange = () => { setXmas(chk.checked); location.reload(); }; }
  if (!on) return;
  document.body.classList.add('xmas');
  // lights along the top of the screen
  const lights = document.createElement('div'); lights.className = 'xm-lights'; lights.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 40; i++) { const b = document.createElement('i'); b.style.setProperty('--d', `${(i * 0.37) % 2.2}s`); lights.appendChild(b); }
  document.body.appendChild(lights);
  // event ribbon under the logo
  const bar = document.querySelector('#menu .topbar');
  if (bar) { const r = document.createElement('div'); r.className = 'xm-ribbon'; r.innerHTML = '<b>Christmas event</b><span>Play by 6 Jan · claim the limited shirt on Gno.land</span>'; bar.appendChild(r); }
  menuSnow();
}

// a canvas of snow over the menu; stops drawing while a match is on
function menuSnow() {
  const c = document.createElement('canvas'); c.className = 'xm-snow'; c.setAttribute('aria-hidden', 'true');
  document.getElementById('menu')?.appendChild(c);
  const g = c.getContext('2d'), flakes = [];
  let w = 0, h = 0;
  const size = () => { const r = Math.min(2, devicePixelRatio || 1); w = c.width = innerWidth * r; h = c.height = innerHeight * r; };
  size(); addEventListener('resize', size);
  for (let i = 0; i < 110; i++) flakes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, v: 0.02 + Math.random() * 0.05, s: Math.random() * 6 });
  let last = performance.now();
  const step = (t) => {
    requestAnimationFrame(step);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (c.offsetParent === null) return;                 // menu hidden: in a match
    g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.9)';
    const k = w / innerWidth;
    for (const f of flakes) {
      f.y += f.v * dt * (0.6 + f.r * 0.25); f.s += dt;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      const x = (f.x + Math.sin(f.s) * 0.006) * w, y = f.y * h;
      g.beginPath(); g.arc(x, y, f.r * k, 0, 6.283); g.fill();
    }
  };
  requestAnimationFrame(step);
}

// light snowfall round the camera in a match: one draw call, drifting down, wrapping in a box that follows you
export class Snow {
  constructor(scene, n = 900) {
    this.box = 24; const p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = (Math.random() - 0.5) * this.box;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const g = dot.getContext('2d');
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.2, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, opacity: 0.85 }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts); this.t = 0;
  }
  update(dt, cam) {
    this.t += dt; const a = this.pts.geometry.attributes.position, B = this.box, H = B / 2;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i) + Math.sin(this.t * 0.7 + i) * dt * 0.25, y = a.getY(i) - dt * (0.9 + (i % 5) * 0.12), z = a.getZ(i);
      // keep each flake inside the box round the camera
      x = ((x - cam.x + H) % B + B) % B - H + cam.x; y = ((y - cam.y + H) % B + B) % B - H + cam.y; z = ((z - cam.z + H) % B + B) % B - H + cam.z;
      a.setXYZ(i, x, y, z);
    }
    a.needsUpdate = true;
  }
}
