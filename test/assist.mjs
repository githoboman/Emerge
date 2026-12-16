// Aim assist: helps thumbs, never a mouse, never through walls.   node test/assist.mjs
import { open, sleep } from './_shot.mjs'; const { b, p } = await open('test&nopreview', 640, 360); await sleep(1500);
const r = await p.evaluate(async () => {
  document.querySelector('#mode-seg [data-m="tdm"]').click(); document.querySelector('#map-sel [data-map="desk"]').click(); document.getElementById('bots').value = 1; await window.__start('offline');
  const g = window.__hoptown.game, L = g.local; g.forceInput = true; g.render = () => { }; const step = g.update.bind(g); g.update = () => { }; while (g.match.phase !== 'play') step(1 / 60);
  const B = g.bots[0]; B.think = B.update = B.step = () => { }; const o = B.p; o.team = L.team === 'A' ? 'B' : 'A';
  const nodes = g.map.nav.nodes.map(n => n.p), see = (a, c) => g.world.lineOfSight([a[0], a[1] + 1.62, a[2]], [c[0], c[1] + 1.15, c[2]]), far = (a, c) => Math.hypot(a[0] - c[0], a[2] - c[2]);
  const find = (clear) => { for (let i = 0; i < 20000; i++) { const a = nodes[Math.random() * nodes.length | 0], c = nodes[Math.random() * nodes.length | 0], d = far(a, c); if (d > 9 && d < 14 && Math.abs(a[1] - c[1]) < 0.3 && see(a, c) === clear) return [a, c]; } };
  const run = (clear, direct, assist, off) => {
    const [a, c] = find(clear); g.settings.assist = assist; L.alive = o.alive = true; L.hp = o.hp = 100; const set = () => { for (const [q, w] of [[L, a], [o, c]]) { q.ms.pos = [...w]; q.prevPos = [...w]; q.ms.vel = [0, 0, 0]; } }; set(); for (let i = 0; i < 4; i++) { step(1 / 60); set(); }
    const want = Math.atan2(-(c[0] - a[0]), -(c[2] - a[2])); g.view.yaw = want + off; g.view.pitch = Math.atan2(1.15 - 1.62, far(a, c)); g.view.recoil = g.view.recoilYaw = 0; g.input.direct = direct; g.input.mouseR = true; const y0 = g.view.yaw;
    for (let i = 0; i < 40; i++) { g.input.lastInput = performance.now(); step(1 / 60); set(); o.alive = true; } g.input.mouseR = false; return +Math.abs(g.view.yaw - y0).toFixed(4);
  };
  return { touchNearEnemy: run(true, true, true, 0.05), mouse: run(true, false, true, 0.05), switchedOff: run(true, true, false, 0.05), behindWall: run(false, true, true, 0.05), lookingAway: run(true, true, true, 0.6) };
});
const good = r.touchNearEnemy > 0.01 && r.touchNearEnemy <= 0.055 && !r.mouse && !r.switchedOff && !r.behindWall && !r.lookingAway; console.log(good ? 'PASS' : 'FAIL', 'view turned by (rad)', JSON.stringify(r), p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 3)); await b.close(); process.exit(good ? 0 : 1);
