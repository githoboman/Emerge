// Small node-style material generator in the spirit of Material Maker: build a tileable height field
// from noise, colour it through a gradient, and derive a matching normal map. Everything is generated
// at load, so the game still ships without a single image file.
import * as THREE from 'three';

const S = 256;
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;

// tileable value noise: px,py cells across the texture
function noise(u, v, px, py, s) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const a = hash(mod(xi, px), mod(yi, py), s), b = hash(mod(xi + 1, px), mod(yi, py), s), c = hash(mod(xi, px), mod(yi + 1, py), s), d = hash(mod(xi + 1, px), mod(yi + 1, py), s);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function fbm(u, v, px, py, oct, s) { let a = 0, k = 0.5, t = 0; for (let i = 0; i < oct; i++) { a += noise(u, v, px << i, py << i, s + i) * k; t += k; k *= 0.5; } return a / t; }
// tileable cells: [distance to nearest, distance to edge, cell id]
function cells(u, v, p, s) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = mod(xi + i, p), cy = mod(yi + j, p), px = xi + i + 0.15 + 0.7 * hash(cx, cy, s), py = yi + j + 0.15 + 0.7 * hash(cx, cy, s + 7), d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; id = hash(cx, cy, s + 13); } else if (d < d2) d2 = d;
  }
  return [d1, d2 - d1, id];
}
const c01 = (t) => Math.max(0, Math.min(1, t));
const step = (a, b, t) => sm(c01((t - a) / (b - a)));

function ramp(stops) {
  const cs = stops.map(([t, c]) => { const n = parseInt(c.slice(1), 16); return [t, n >> 16, (n >> 8) & 255, n & 255]; });
  return (t) => { t = c01(t); let i = 1; while (i < cs.length - 1 && cs[i][0] < t) i++; const a = cs[i - 1], b = cs[i], k = c01((t - a[0]) / (b[0] - a[0] || 1)); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; };
}

// f(u, v) -> [height, rampPosition]
const GRAPHS = {
  lawn: { bump: 2.2, g: ramp([[0, '#2c4a1c'], [0.35, '#4c7a2a'], [0.7, '#6d9d38'], [1, '#a3c25a']]), f: (u, v) => { const b = fbm(u, v, 48, 48, 2, 3), m = fbm(u, v, 4, 4, 3, 9); return [b, b * 0.6 + m * 0.5 - 0.05]; } },
  soil: { bump: 4, g: ramp([[0, '#2d1d12'], [0.5, '#5d4028'], [0.85, '#83603d'], [1, '#b08c62']]), f: (u, v) => { const [d, e, id] = cells(u, v, 14, 4), n = fbm(u, v, 6, 6, 4, 2); const h = step(0, 0.3, e) * (0.4 + id * 0.6) * 0.5 + n * 0.5; return [h, h]; } },
  bark: { bump: 3.2, g: ramp([[0, '#5a3d27'], [0.4, '#7d5835'], [0.75, '#9a7146'], [1, '#b98f60']]), f: (u, v) => { const w = fbm(u, v, 4, 4, 3, 5) * 0.12, r = Math.abs(noise(u + w, v, 16, 3, 8) - 0.5) * 2, n = fbm(u, v, 24, 6, 3, 11); const h = step(0.05, 0.6, r) * 0.7 + n * 0.3; return [h, h]; } },
  rings: { bump: 1.2, g: ramp([[0, '#8d5f34'], [0.5, '#c9985f'], [1, '#ecc892']]), f: (u, v) => { const n = fbm(u, v, 3, 3, 3, 5), s = 0.5 + 0.5 * Math.sin((v + n * 0.12) * 80); return [s * 0.4 + n * 0.3, s * 0.45 + n * 0.5]; } },
  plank: { bump: 2, g: ramp([[0, '#3e2a1b'], [0.35, '#80593a'], [0.7, '#a97b50'], [1, '#d0a678']]), f: (u, v) => { const p = Math.floor(u * 4), e = Math.abs(mod(u * 4, 1) - 0.5) * 2, w = fbm(u, v, 8, 2, 3, p + 3) * 0.2, g = noise(u + w, v, 40, 3, p + 20); const gap = 1 - step(0.93, 0.99, e); return [gap * (0.6 + g * 0.25), gap * (0.3 + g * 0.35 + hash(p, 1, 2) * 0.3)]; } },
  desk: { bump: 0.7, g: ramp([[0, '#3a1f12'], [0.4, '#6b3d22'], [0.75, '#93592f'], [1, '#bd8148']]), f: (u, v) => { const w = fbm(u, v, 2, 5, 4, 5) * 0.35, s = 0.5 + 0.5 * Math.sin((v + w) * 44), n = fbm(u, v, 4, 64, 2, 8); return [n * 0.5 + s * 0.1, s * 0.4 + n * 0.45 + 0.02]; } },
  clay: { bump: 1.6, g: ramp([[0, '#8c4527'], [0.5, '#bd6a40'], [1, '#dd9468']]), f: (u, v) => { const n = fbm(u, v, 8, 8, 4, 3), l = 0.5 + 0.5 * Math.sin(v * 75.4); return [n * 0.7 + l * 0.12, n * 0.85 + l * 0.08]; } },
  stone: { bump: 3, g: ramp([[0, '#5f625c'], [0.5, '#8f9288'], [1, '#c3c4b7']]), f: (u, v) => { const n = fbm(u, v, 5, 5, 5, 3), [d] = cells(u, v, 9, 3); return [n * 0.8 + d * 0.2, n]; } },
  card: { bump: 1.4, g: ramp([[0, '#a27a4c'], [0.5, '#c39b68'], [1, '#d9b684']]), f: (u, v) => { const l = 0.5 + 0.5 * Math.sin(u * 201), n = fbm(u, v, 8, 8, 4, 3); return [l * 0.4 + n * 0.4, n * 0.7 + l * 0.16 + 0.05]; } },
  felt: { bump: 2, g: ramp([[0, '#b9b9b9'], [0.5, '#dedede'], [1, '#ffffff']]), f: (u, v) => { const n = fbm(u, v, 40, 40, 3, 3); return [n, n]; } },
  paper: { bump: 0.8, g: ramp([[0, '#cfc3a8'], [0.5, '#e8dec6'], [1, '#f6efdd']]), f: (u, v) => { const l = 0.5 + 0.5 * Math.sin(v * 320), n = fbm(u, v, 10, 10, 3, 3); return [l * 0.5, 0.35 + l * 0.35 + n * 0.3]; } },
};

const cache = {};
export function genMaterial(name) {
  if (cache[name]) return cache[name];
  const G = GRAPHS[name], H = new Float32Array(S * S);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const c1 = mk(), x1 = c1.getContext('2d'), im = x1.createImageData(S, S), c2 = mk(), x2 = c2.getContext('2d'), nm = x2.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [h, t] = G.f(x / S, y / S), i = y * S + x, c = G.g(t); H[i] = h;
    im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = 255;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = (H[y * S + mod(x - 1, S)] - H[y * S + mod(x + 1, S)]) * G.bump, dy = (H[mod(y + 1, S) * S + x] - H[mod(y - 1, S) * S + x]) * G.bump, l = Math.hypot(dx, dy, 1);
    nm.data[i * 4] = (dx / l * 0.5 + 0.5) * 255; nm.data[i * 4 + 1] = (dy / l * 0.5 + 0.5) * 255; nm.data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; nm.data[i * 4 + 3] = 255;
  }
  x1.putImageData(im, 0, 0); x2.putImageData(nm, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return (cache[name] = { map: tex(c1, true), normalMap: tex(c2, false) });
}
