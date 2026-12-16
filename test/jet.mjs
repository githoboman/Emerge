// Jetpack: pickup spots are reachable, it lifts, has a ceiling, runs out, shows on others, and does nothing without the pack.   node test/jet.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 960, 540); await sleep(900); let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
for (const map of ['maple', 'sunstone', 'desk', 'garden']) {
  await p.evaluate(async (map) => { if (window.__hoptown.game) document.getElementById('quit').click(); document.querySelector('#mode-seg [data-m="ffa"]').click(); document.querySelector(`#map-sel [data-map="${map}"]`).click(); document.getElementById('bots').value = 0; await window.__start('offline'); window.__hoptown.game.forceInput = true; }, map); await sleep(4200);
  const r = await p.evaluate(() => { const g = window.__hoptown.game; return g.inter.items.filter(i => i.kind === 'jet').map(i => { const q = i.pos; return { q: q.map(v => +v.toFixed(1)), blocked: !!g.world.overlaps([q[0] - 0.4, q[1] + 0.1, q[2] - 0.4], [q[0] + 0.4, q[1] + 1.8, q[2] + 0.4]), near: Math.min(99, ...g.inter.items.filter(o => o !== i).map(o => Math.hypot(o.pos[0] - q[0], o.pos[2] - q[2]))) }; }); });
  ok(map + ' packs', r.length >= 2 && r.every(x => !x.blocked && x.near > 1.5), JSON.stringify(r));
}
const fly = (jet) => p.evaluate(async (jet) => {
  const g = window.__hoptown.game, L = g.local, it = g.inter.items.find(i => i.kind === 'jet'); L.hp = 100; L.jet = 0;
  if (jet) { L.ms.pos = [...it.pos]; L.ms.pos[1] += 0.05; L.prevPos = [...L.ms.pos]; it.back = 0; } else { L.ms.pos = [it.pos[0] + 3, it.pos[1] + 0.05, it.pos[2]]; }
  L.ms.vel = [0, 0, 0]; await new Promise(r => setTimeout(r, 350)); const y0 = L.ms.pos[1], fuel = L.jet; let top = 0, t = performance.now(), burn = 0, empty = 0;
  g.input.keys.add('Space'); while (performance.now() - t < 6500) { await new Promise(r => setTimeout(r, 40)); g.input.lastInput = performance.now(); top = Math.max(top, L.ms.pos[1] - y0); if (L.jetOn) burn += 0.04; if (jet && !L.jet && !empty) empty = (performance.now() - t) / 1000; }
  g.input.keys.delete('Space'); return { fuel, top: +top.toFixed(2), burn: +burn.toFixed(1), empty: +empty.toFixed(1) };
}, jet);
const a = await fly(false), j = await fly(true); ok('without a pack: normal jump only', a.fuel === 0 && a.top < 3 && !a.burn, JSON.stringify(a)); ok('with a pack: up, capped, runs out', j.fuel > 4 && j.top > 7 && j.top < 13 && j.empty > 4 && j.empty < 6.4, JSON.stringify(j));
await p.evaluate(() => { const g = window.__hoptown.game, L = g.local; g.settings.view = 'tp'; L.jet = 4.5; L.jetLeft = 20; L.ms.pos = [-30, 0.1, 5]; L.ms.vel = [0, 0, 0]; g.view.yaw = 0.6; g.input.keys.add('Space'); g.input.keys.add('KeyW'); }); await sleep(900); await p.shot('sz_jet1'); await sleep(700); await p.shot('sz_jet2');
await p.evaluate(() => { const g = window.__hoptown.game, L = g.local, it = g.inter.items.find(i => i.kind === 'jet'); g.settings.view = 'fp'; L.jet = 0; g.input.keys.clear(); it.back = 0; L.ms.vel = [0, 0, 0]; L.ms.pos = [it.pos[0], it.pos[1] + 0.05, it.pos[2] + 3.4]; g.view.yaw = 0; g.view.pitch = -0.15; }); await sleep(700); await p.shot('sz_jet3');
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit();
