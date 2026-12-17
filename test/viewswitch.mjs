// The view switch glides (no cut), holding the view button swaps shoulders, and thumbsticks are analog.
// node test/viewswitch.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 960, 540); await sleep(800); let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
await p.evaluate(async () => { localStorage.setItem('emerge.view', '"fp"'); document.getElementById('bots').value = 0; await window.__start('offline'); window.__hoptown.game.forceInput = true; });
await sleep(3500);
const r = await p.evaluate(async () => {
  const g = window.__hoptown.game, L = g.local, w = (t) => new Promise(r => setTimeout(r, t)), out = {};
  while (g.match.phase !== 'play' && g.match.phase !== 'warmup') await w(50);
  L.protectUntil = 1e12; g.input.lastInput = 1e12;
  const off = () => { const e = g.eyeOf(L), c = g.camera.position; return +Math.hypot(c.x - e[0], c.y - e[1], c.z - e[2]).toFixed(2); };
  const side = () => { const e = g.eyeOf(L), c = g.camera.position, y = g.view.yaw; return +((c.x - e[0]) * Math.cos(y) - (c.z - e[2]) * Math.sin(y)).toFixed(2); };
  out.bodyReady = !!L.avatar;
  const tap = async () => { g.input.pressed.add('KeyT'); await w(50); };
  // glide out
  await tap(); const trail = []; for (let i = 0; i < 12; i++) { trail.push(off()); await w(40); } out.out = trail; out.tp = g.settings.view;
  await w(300); out.far = off(); out.side = side();
  // hold to swap shoulder
  g.input.pressed.add('KeyT'); g.input.keys.add('KeyT'); await w(600); g.input.keys.delete('KeyT'); await w(500);
  out.side2 = side(); out.stillTp = g.settings.view;
  // glide back in
  await tap(); const back = []; for (let i = 0; i < 12; i++) { back.push(off()); await w(40); } out.back = back; out.fp = g.settings.view;
  // analog stick: diagonal goes diagonal, light push walks
  const home = [...L.ms.pos], yaw = g.view.yaw;
  const run = async (v) => {
    L.ms.pos = [...home]; L.ms.vel = [0, 0, 0]; g.view.yaw = yaw; g.input.touchStick = v; await w(450);
    const s = L.ms.vel, f = -(s[0] * Math.sin(yaw) + s[2] * Math.cos(yaw)), r = s[0] * Math.cos(yaw) - s[2] * Math.sin(yaw);
    g.input.touchStick = null; await w(250); return [f, r];
  };
  const d = await run([0.7, -0.7]); out.diag = [+d[0].toFixed(2), +d[1].toFixed(2)];
  const full = await run([0, -1]), lite = await run([0, -0.3]); out.full = +Math.hypot(...full).toFixed(2); out.lite = +Math.hypot(...lite).toFixed(2);
  return out;
});
console.log(JSON.stringify(r));
ok('body is built before the first switch', r.bodyReady);
const mid = r.out.filter(x => x > 0.3 && x < 2.4).length;
ok('third person glides out (several in-between frames)', r.tp === 'tp' && mid >= 3 && r.far > 1.2, r.out.join(' '));
ok('holding the view button swaps shoulders', r.stillTp === 'tp' && Math.sign(r.side) !== Math.sign(r.side2) && Math.abs(r.side2) > 0.3, `${r.side} → ${r.side2}`);
ok('first person glides back in', r.fp === 'fp' && r.back.filter(x => x > 0.3 && x < 2.4).length >= 2 && r.back.at(-1) < 0.1, r.back.join(' '));
ok('diagonal stick moves diagonally (forward and right equally)', Math.abs(r.diag[0] - r.diag[1]) < 1 && r.diag[0] > 3, r.diag.join(','));
ok('light push walks, full push runs', r.lite < r.full * 0.85 && r.lite > r.full * 0.5, `${r.lite} / ${r.full}`);
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(bad ? 1 : 0);
