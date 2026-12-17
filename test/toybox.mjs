// Checks the toy-scale maps' mechanics: ziplines, pickups, exploding props, loose toys, bouncers and a whole Takeover match.
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview');
let fail = 0; const ok = (n, v, x = '') => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n, x); };
for (const map of ['garden', 'desk']) {
  await p.evaluate((map) => { if (window.__hoptown.game) document.getElementById('quit').click(); document.getElementById('bots').value = 0; document.querySelector('#mode-seg [data-m="zones"]').click(); document.querySelector(`#map-sel [data-map="${map}"]`).click(); return window.__start('offline'); }, map);
  await sleep(2500);
  const r = await p.evaluate(async () => {
    const g = window.__hoptown.game, L = g.local, out = {}, run = (s) => { for (let i = 0; i < s * 60; i++) g.update(1 / 60); }, put = (q) => { if (!L.alive) g.spawn(L); L.ms.pos = [...q]; L.prevPos = [...q]; L.ms.vel = [0, 0, 0]; };
    g.forceInput = true; run(8); out.phase = g.match.phase;
    out.zips = g.inter.zips.flatMap((z, i) => [0, 1].map(end => {
      const a = end ? z.b : z.a, c = end ? z.a : z.b; put(a); run(0.3); g.input.pressed.add('KeyF'); run(0.1); const on = !!L.zip; let n = 0; while (L.zip && n++ < 900) g.update(1 / 60); run(0.6);
      const q = L.ms.pos; return { i, end, on, t: +(n / 60).toFixed(1), off: +Math.hypot(q[0] - c[0], q[2] - c[2]).toFixed(1), dy: +(q[1] - c[1]).toFixed(1) };
    }));
    out.pads = g.world.pads.map(pd => { const c = [0, 1, 2].map(i => (pd.min[i] + pd.max[i]) / 2); put([c[0], pd.max[1] + 0.4, c[2]]); let top = -9; for (let i = 0; i < 200; i++) { g.update(1 / 60); top = Math.max(top, L.ms.pos[1]); } return +top.toFixed(1); });
    const tries = []; for (const it of g.inter.items) { it.back = 0; put([it.pos[0], it.pos[1] + 0.05, it.pos[2]]); L.hp = 40; L.lastHurt = g.time; L.nades = 0; L.blinkCd = 3; L.jet = 0; run(0.2); tries.push([it.kind, it.back > g.time, L.hp, L.nades]); } out.items = tries; out.amp = g.amped(L);
    const puffs = g.brk.list.filter(x => x.kind === 'puff'), P = puffs[0]; put([P.home[0] + 3, P.min[1] + 0.1, P.home[2]]); L.hp = 100; L.protectUntil = 0; g.brk.hit(P.boxes[0], 60, L.id); out.puff = { n: puffs.length, state: P.state, hp: Math.round(L.hp), vy: +L.ms.vel[1].toFixed(1) }; run(21); out.puffBack = P.state;
    out.toys = { ready: g.toys.ready, n: g.toys.list && g.toys.list.length };
    if (g.toys.ready) { const t = g.toys.list[0], q = t.b.translation(), a = [q.x, q.y, q.z]; out.settled = g.toys.list.filter(t => t.b.translation().y < -1).length; put([a[0] - 1.6, a[1] - 0.2, a[2]]); L.ms.vel = [8, 0, 0]; for (let i = 0; i < 40; i++) { L.ms.vel[0] = 8; g.update(1 / 60); } const c = t.b.translation(); out.kicked = +Math.hypot(c.x - a[0], c.z - a[2]).toFixed(1); }
    const Z = g.zones.zones[2]; put([Z.pos[0], Z.pos[1] + 0.5, Z.pos[2]]); run(7); out.cap = [Z.owner, L.team, L.score];
    return out;
  });
  ok(map + ' warmup → play', r.phase === 'play');
  for (const z of r.zips) ok(`${map} zipline ${z.i}${z.end ? ' back' : ''}`, z.on && z.off < 3 && Math.abs(z.dy) < 2.5, JSON.stringify(z));
  ok(map + ' bouncers', r.pads.every(y => y > 2), r.pads.join(' '));
  ok(map + ' pickups', r.items.every(i => i[1]) && r.amp, JSON.stringify(r.items.filter(i => !i[1])));
  ok(map + ' puff explodes', r.puff.state === 'broken' && r.puff.hp < 100 && r.puff.vy > 0, JSON.stringify(r.puff)); ok(map + ' puff returns', r.puffBack === 'intact');
  ok(map + ' toys', r.toys.ready && r.kicked > 1 && !r.settled, JSON.stringify([r.toys, r.kicked, r.settled])); ok(map + ' capture', r.cap[0] === r.cap[1], r.cap.join());
  const m = await p.evaluate(() => {
    const g = window.__hoptown.game, L = g.local; g.setBotCount(15); g.setAfk(L.id, true); g._startWarmup(); let flips = 0, resc = 0, stuck = 0, t = 0; const f0 = g.zones.onFlip.bind(g.zones); g.zones.onFlip = (...a) => { flips++; f0(...a); };
    for (const b of g.bots) { const r0 = b._rescue.bind(b); b._rescue = () => { resc++; const q = b.p.ms.pos; (g.__r = g.__r || []).push(q.map(v => +v.toFixed(1)).join(',')); r0(); }; }
    const t0 = performance.now(); while (g.match.phase !== 'end' && t < 660) { g.update(1 / 60); t += 1 / 60; }
    const sides = { A: 0, B: 0 }; for (const q of g.players.values()) sides[q.team]++;
    return { t: Math.round(t), ms: +((performance.now() - t0) / (t * 60)).toFixed(2), score: g.teamScore, winner: g.match.winnerTeam, flips, resc, where: g.__r, sides, kills: [...g.players.values()].reduce((s, q) => s + q.kills, 0) };
  });
  ok(map + ' full 15-bot match', m.winner && m.flips > 10 && m.kills > 10, JSON.stringify(m));
}
ok('no console errors', !p.errs.length, p.errs.slice(0, 5).join('\n')); await b.close(); console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
