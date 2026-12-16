// The four newer guns do what their cards say: lightning jumps, the rail goes through a line, all of them hurt and reload.   node test/newguns.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 960, 540); await sleep(800); let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
await p.evaluate(async () => { document.getElementById('bots').value = 3; await window.__start('offline'); window.__hoptown.game.forceInput = true; }); await sleep(4500);
const r = await p.evaluate(async () => {
  const g = window.__hoptown.game, L = g.local, B = g.bots.slice(0, 3); for (const x of g.bots) { x.think = () => {}; x.step = () => {}; }
  const w = (t) => new Promise(r => setTimeout(r, t)), out = {};
  const set = (pos) => { pos.forEach((q, i) => { const P = B[i].p; P.ms.pos = [...q]; P.ms.vel = [0, 0, 0]; P.hp = 100; P.alive = true; P.protectUntil = 0; }); L.ms.pos = [20, 0.15, -5.5]; L.ms.vel = [0, 0, 0]; L.hp = 100; };
  const fire = (id) => { const e = g.eyeOf(L), t = B[0].p.ms.pos, dx = t[0] - e[0], dy = t[1] + 0.9 - e[1], dz = t[2] - e[2]; L.mag[id] = 5; L.nextShot = 0; g.fire(L, Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)), 0, null); return B.map(x => Math.round(x.p.hp)); };
  for (const id of ['volt', 'lmg', 'rail', 'firefly']) {
    g.setLoadout(L, id === 'firefly' ? { primary: 'rifle', secondary: id } : { primary: id, secondary: 'pistol' }); g.input.pressed.add(id === 'firefly' ? 'Digit2' : 'Digit1'); await w(900); out[id + 'W'] = L.weapon;
    set([[10, 0.15, -5.5], [6, 0.15, -5.5], [-14, 0.15, -5.5]]); await w(60); out[id] = fire(id); await w(60);
  }
  return out;
});
console.log(JSON.stringify(r));
for (const id of ['volt', 'lmg', 'rail', 'firefly']) ok(id + ' equips and hurts', r[id + 'W'] === id && r[id][0] < 100);
ok('volt jumps to the near second enemy only', r.volt[1] < 100 && r.volt[1] > r.volt[0] && r.volt[2] === 100); ok('rail goes through the line', r.rail[1] < 100 && r.rail[2] < 100); ok('lmg and firefly stop at the first', r.lmg[1] === 100 && r.firefly[1] === 100);
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(bad ? 1 : 0);
