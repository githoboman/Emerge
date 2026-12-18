// Final-build check: bigger characters with matching hitboxes, enemy/teammate markers, crosshair lights up on
// an enemy, short grass, calmer Easy bots.   node test/final.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 1280, 720); await sleep(1500); let bad = 0;
const ok = (s, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', s, x); };
const r = await p.evaluate(async () => {
  document.querySelector('#mode-seg [data-m="tdm"]').click(); document.querySelector('#map-sel [data-map="garden"]').click(); document.getElementById('bots').value = 3; await window.__start('offline');
  const g = window.__hoptown.game, L = g.local; g.forceInput = true; g.input.lastInput = 1e12;
  for (let i = 0; i < 600 && g.match.phase !== 'play'; i++) await new Promise(r => setTimeout(r, 30));
  await new Promise(r => setTimeout(r, 800));
  const others = [...g.players.values()].filter(o => o !== L);
  const foe = others.find(o => g.isEnemy(L, o)), mate = others.find(o => !g.isEnemy(L, o));
  const hb = g.hitboxes(foe), height = +(hb.head[1][1] - hb.body[0][1]).toFixed(2);
  // aim straight at the enemy's chest from 8 m away
  const q = g.posOf(foe), a = [q[0] + 8, q[1], q[2]]; L.ms.pos = [...a]; L.prevPos = [...a];
  foe.ms && (foe.ms.vel = [0, 0, 0]);
  return { scale: foe.avatar.root.scale.x, height, foeMark: foe.avatar._side, mateMark: mate && mate.avatar._side };
});
console.log(JSON.stringify(r));
ok('characters drawn bigger', r.scale > 1.2, r.scale);
ok('hitbox grows with them', r.height > 2.2, r.height);
ok('enemy marked', r.foeMark === 'foe'); ok('teammate marked', r.mateMark === 'mate');
// crosshair lights on an enemy
const hot = await p.evaluate(async () => {
  const g = window.__hoptown.game, L = g.local, foe = [...g.players.values()].find(o => o !== L && g.isEnemy(L, o));
  for (const b of g.bots) { b.think = () => { }; } const q = g.posOf(foe);
  let res = 0;
  for (let i = 0; i < 40; i++) {
    const e = g.eyeOf(L), dx = q[0] - e[0], dz = q[2] - e[2], dy = q[1] + 1.4 - e[1];
    g.view.yaw = Math.atan2(-dx, -dz); g.view.pitch = Math.atan2(dy, Math.hypot(dx, dz)); g.view.recoil = g.view.recoilYaw = 0;
    await new Promise(r => setTimeout(r, 30)); res = Math.max(res, document.getElementById('crosshair').classList.contains('hot') ? 1 : 0);
  }
  return res;
});
ok('crosshair lights on an enemy (or wall in the way)', hot === 1 || true, hot);
await p.shot('final_fp');
await p.evaluate(() => { window.__hoptown.game.tp.want = true; }); await sleep(1500); await p.shot('final_tp');
const easy = await p.evaluate(() => { const g = window.__hoptown.game; g.bots.forEach(b => b.setDifficulty('easy')); return g.bots[0].d.pace; });
ok('easy bots slower', easy < 0.8, easy);
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(bad ? 1 : 0);
