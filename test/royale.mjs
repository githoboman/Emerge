// Battle Royale on The Sandpit: pistol start, crates give guns, the storm closes and hurts, one life, last one standing.
// node test/royale.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 1280, 720); await sleep(900); let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
await p.evaluate(async () => {
  document.querySelector('#mode-seg [data-m="br"]').click(); document.querySelector('#map-sel [data-map="sandpit"]').click();
  document.getElementById('bots').value = 5; await window.__start('offline'); window.__hoptown.game.forceInput = true;
});
await sleep(1500);
const r = await p.evaluate(async () => {
  const g = window.__hoptown.game, L = g.local, w = (t) => new Promise(r => setTimeout(r, t)), out = {};
  out.map = g.mapId; out.mode = g.mode; out.royale = !!g.royale;
  g.input.lastInput = 1e12;
  while (g.match.phase !== 'play') { g.match.t = Math.min(g.match.t, 0.2); await w(100); }
  await w(400);
  out.alive = [...g.players.values()].filter(q => q.alive).length;
  out.start = g.ownedWeapons(L).join(',');
  out.hud = !document.getElementById('storm').hidden && document.getElementById('storm').textContent;
  out.crates = g.inter.items.filter(it => it.kind === 'crate' && g.inter.ready(it)).length;
  // walk onto a crate
  for (const b of g.bots) { b.think = () => {}; b.step = () => {}; }
  const it = g.inter.items.find(x => x.kind === 'crate' && g.inter.ready(x)); L.protectUntil = 1e12;
  L.ms.pos = [it.pos[0], it.pos[1] + 0.05, it.pos[2]]; L.ms.vel = [0, 0, 0]; await w(600);
  out.gun = L.brGun; out.after = g.ownedWeapons(L).join(','); out.holding = L.weapon;
  // jump the clock: the circle has shrunk, and someone standing outside it gets hurt
  const s0 = g.royale.state.r; g.match.t = g.match.roundTime - 200; await w(300); out.r = [Math.round(s0), Math.round(g.royale.state.r)];
  const v = g.bots[0].p, s = g.royale.state; v.ms.pos = [s.c[0] + s.r + 6 > 58 ? s.c[0] - s.r - 4 : s.c[0] + s.r + 4, 0.2, s.c[1]]; v.protectUntil = 0;
  const hp0 = v.hp; await w(1500); out.stormHurt = [hp0, v.hp];
  out.tint = document.getElementById('storm-tint').classList.contains('on');
  // one life: kill a bot and it stays down
  const k = g.bots[1].p; g.kill(k, L.id, 'pistol', false); await w(4500); out.stayedDown = !k.alive && k.respawnAt === Infinity;
  // everybody else goes: the round ends with the local player as the winner
  for (const b of g.bots) if (b.p.alive) g.kill(b.p, L.id, 'pistol', false);
  await w(800); out.phase = g.match.phase; out.winner = g.match.winner === L.id;
  out.mm = g.minimap._markers().filter(m => m.kind === 'storm').length;
  return out;
});
console.log(JSON.stringify(r));
ok('battle royale on the sandpit', r.map === 'sandpit' && r.mode === 'br' && r.royale);
ok('everyone dropped in alive', r.alive === 6, r.alive);
ok('pistol only at the start', r.start === 'pistol,knife', r.start);
ok('storm line on the HUD', !!r.hud, r.hud);
ok('crates are out', r.crates >= 20, r.crates);
ok('a crate hands over a gun', !!r.gun && r.after.startsWith(r.gun) && r.holding === r.gun, `${r.gun} · ${r.after} · holding ${r.holding}`);
ok('the circle shrinks', r.r[1] < r.r[0], r.r.join(' → '));
ok('the storm hurts outside', r.stormHurt[1] < r.stormHurt[0], r.stormHurt.join(' → '));
ok('one life: the dead stay down', r.stayedDown);
ok('last one standing wins', r.phase === 'end' && r.winner);
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 5)); await b.close(); process.exit(bad ? 1 : 0);
