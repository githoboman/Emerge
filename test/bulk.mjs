// Characters side by side, their shot boxes, and Maple Court's ground doors walked through.   node test/bulk.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 1280, 720); await sleep(1000); let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
const r = await p.evaluate(async () => {
  document.querySelector('#map-sel [data-map="maple"]').click(); document.getElementById('bots').value = 9; await window.__start('offline');
  const g = window.__hoptown.game, w = (t) => new Promise(r => setTimeout(r, t)); g.forceInput = true; g.input.lastInput = 1e12; g.local.protectUntil = 1e12;
  while (g.match.phase !== 'play') { g.match.t = Math.min(g.match.t, 0.2); await w(60); }
  // ground doors of one house and garage (map numbers before the stretch), both sides by symmetry
  const S = g.map.stretch, out = {}, R = 0.38;
  const doors = { front: [0, -11.15, 'z'], back: [3.5, -19.85, 'z'], side: [-5.85, -14.9, 'x'], divider: [2, -15.4, 'x'], garageBack: [-13.5, -19.85, 'z'], garageSide: [-10.15, -15.9, 'x'] };
  for (const [n, [x, z, ax]] of Object.entries(doors)) for (const s of [1, -1]) {
    let block = null;
    for (let d = -2; d <= 2.01; d += 0.1) { const q = [(x * S + (ax === 'x' ? d : 0)) * s, 0.2, (z * S + (ax === 'z' ? d : 0)) * s]; if (g.world.overlaps([q[0] - R, q[1], q[2] - R], [q[0] + R, q[1] + 1.8, q[2] + R])) block = +d.toFixed(1); }
    out[n + (s > 0 ? 'A' : 'B')] = block;
  }
  const hb = g.hitboxes(g.bots[0].p); return { out, width: +(hb.body[1][0] - hb.body[0][0]).toFixed(2), height: +(hb.head[1][1] - hb.body[0][1]).toFixed(2) };
});
for (const [n, v] of Object.entries(r.out)) ok('door ' + n, v === null, v === null ? '' : `blocked ${v} m from it`);
ok('broader target', r.width > 1.03, `${r.width} m wide, ${r.height} m tall`);
// a line-up in the street, seen from the front and three quarters
await p.evaluate(() => { const g = window.__hoptown.game; document.getElementById('help').style.display = 'none'; g.bots.forEach((x, i) => { x.think = () => { }; x.update = () => { }; const o = x.p; o.ms.pos = [-34, 0.1, -5.6 + i * 1.4]; o.prevPos = [...o.ms.pos]; o.ms.vel = [0, 0, 0]; o.yaw = -Math.PI / 2 + (i % 3 - 1) * 0.6; o.pitch = 0; }); const L = g.local; L.ms.pos = [-28.5, 0.1, 0]; L.prevPos = [...L.ms.pos]; g.view.yaw = Math.PI / 2; g.view.pitch = -0.05; L.hp = 1e6; document.getElementById('hud').style.opacity = 0.15; });
await sleep(1500); await p.shot('bulk'); ok('no errors', !p.errs.filter(e => !/favicon|Failed to load/.test(e)).length, p.errs.slice(0, 2).join());
await b.close(); process.exit(bad ? 1 : 0);
