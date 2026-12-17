// Two clients on a toy-scale map: characters, zones, pickups, ziplines and exploding props must agree on both screens.
import { open, sleep } from './_shot.mjs';
const { b, p: A } = await open('test&nopreview&local=1'); const errs = A.errs;
const B = await b.newPage(); await B.setViewport({ width: 960, height: 540 }); B.on('pageerror', e => errs.push('B ' + e.message));
let fail = 0; const ok = (n, v, x = '') => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n, x); };
const G = (p, f, ...a) => p.evaluate(f, ...a);
const join = async (p, name, char) => { await G(p, (name, char) => { document.getElementById('name').value = name; document.getElementById('room').value = 'TOYS'; document.getElementById('bots').value = 2; document.querySelector(`[data-char="${char}"]`).click(); document.querySelector('#mode-seg [data-m="zones"]').click(); document.querySelector('#map-sel [data-map="garden"]').click(); return window.__start('online'); }, name, char); await G(p, () => { window.__hoptown.game.forceInput = true; }); };
await join(A, 'Alice', 'owl'); await sleep(3000);
await B.goto('http://localhost:8123/index.html?test&nopreview&local=1', { waitUntil: 'load' }); await join(B, 'Bob', 'frog'); await sleep(7000);
const both = async (f, ...a) => [await G(A, f, ...a), await G(B, f, ...a)], eq = (r) => JSON.stringify(r[0]) === JSON.stringify(r[1]);
let r = await both(() => [...window.__hoptown.game.players.values()].map(p => p.name + ':' + p.char + ':' + p.team).sort()); ok('same roster and characters', eq(r) && r[0].length === 4 && r[0].some(s => s.startsWith('Alice:owl')) && r[0].some(s => s.startsWith('Bob:frog')), JSON.stringify(r));
r = await both(() => [window.__hoptown.game.map.id || window.__hoptown.game.mapId, window.__hoptown.game.mode]); ok('same map and mode', eq(r), JSON.stringify(r));
const hostIsA = await G(A, () => window.__hoptown.game.isHost); ok('Alice hosts', hostIsA);
// Bob (a client) stands in a zone, the host must flip it and tell everyone
await G(A, () => { for (const b of window.__hoptown.game.bots) { b.think = () => {}; b.step = () => {}; b.update = () => {}; b.p.ms.pos = [70, 2.2, 0]; } });
await G(B, () => { const g = window.__hoptown.game, z = g.zones.zones[0]; g.local.ms.pos = [z.pos[0], z.pos[1] + 0.3, z.pos[2]]; g.local.ms.vel = [0, 0, 0]; }); await sleep(8000);
console.log(JSON.stringify(await both(() => { const g = window.__hoptown.game, b = [...g.players.values()].find(p => p.name === 'Bob'), z = g.zones.zones[0]; return { t: +g.time.toFixed(1), alive: b.alive, hp: b.hp, pos: g.posOf(b).map(v => +v.toFixed(1)), z: z.pos, r: z.r, p: z.p, A: z.A, B: z.B, bots: [...g.players.values()].filter(p => p.isBot).map(p => g.posOf(p).map(v => +v.toFixed(0))) }; })));
r = await both(() => window.__hoptown.game.zones.zones.map(z => z.id + z.owner)); const team = await G(B, () => window.__hoptown.game.local.team); ok('client captures a zone', eq(r) && r[0][0] === 'A' + team, JSON.stringify(r));
r = await both(() => window.__hoptown.game.teamScore); ok('scores flow', r[0][team] > 0 && Math.abs(r[0][team] - r[1][team]) <= 2, JSON.stringify(r));
const hp = await G(B, async () => { const g = window.__hoptown.game, it = g.inter.items.find(i => i.kind === 'nectar'); g.local.hp = 30; g.local.lastHurt = g.time; g.local.ms.pos = [it.pos[0], it.pos[1] + 0.1, it.pos[2]]; g.local.ms.vel = [0, 0, 0]; await new Promise(r => setTimeout(r, 1200)); return [it.i, g.local.hp]; });
r = await both((i) => window.__hoptown.game.inter.items[i].back > window.__hoptown.game.time, hp[0]); ok('client pickup granted and gone for both', hp[1] > 30 && r[0] && r[1], JSON.stringify([hp, r]));
const pf = await G(B, () => { const g = window.__hoptown.game, l = g.brk.list, i = l.findIndex(x => x.kind === 'puff'); g.brk.hit(l[i].boxes[0], 60, g.local.id); g.brkHit && 0; return i; }); await sleep(1200);
r = await both((i) => window.__hoptown.game.brk.list[i].state, pf); ok('puff state agrees', eq(r), JSON.stringify(r));
const z = await G(B, async () => { const g = window.__hoptown.game, q = g.inter.zips[0].a; g.local.ms.pos = [...q]; g.local.ms.vel = [0, 0, 0]; await new Promise(r => setTimeout(r, 300)); g.input.pressed.add('KeyF'); await new Promise(r => setTimeout(r, 700)); return !!g.local.zip; });
const seen = await G(A, () => { const g = window.__hoptown.game, b = [...g.players.values()].find(p => p.name === 'Bob'), s = b.snaps || b.buf || []; return [g.posOf(b).map(v => +v.toFixed(1)), g.inter.zips[0].a.map(v => +v.toFixed(1))]; }); ok('zipline ride visible to the other player', z && Math.hypot(seen[0][0] - seen[1][0], seen[0][2] - seen[1][2]) > 0.5, JSON.stringify([z, seen]));
// Bob takes a jetpack, flies, uses it up and takes another; Alice sees the pack and the flames each time
const fly = (n) => G(B, async (n) => { const g = window.__hoptown.game, L = g.local, it = g.inter.items.filter(i => i.kind === 'jet')[n], w = (t) => new Promise(r => setTimeout(r, t)); L.zip = null; L.hp = 100; L.ms.pos = [it.pos[0], it.pos[1] + 0.1, it.pos[2]]; L.ms.vel = [0, 0, 0]; for (let k = 0; k < 40 && !L.jet; k++) await w(100); const got = L.jet; g.forceInput = true; g.input.keys.add('Space'); await w(1200); return [got, L.ms.pos[1] - it.pos[1]]; }, n);
for (const n of [0, 1]) {
  const f = await fly(n), s = await G(A, () => { const g = window.__hoptown.game, b = [...g.players.values()].find(p => p.name === 'Bob'); return [b.rj, !!(b.avatar.pack && b.avatar.pack.visible)]; });
  await G(B, () => { const g = window.__hoptown.game; g.input.keys.delete('Space'); g.local.jet = 0.001; }); await sleep(900);
  const gone = await G(A, () => { const b = [...window.__hoptown.game.players.values()].find(p => p.name === 'Bob'); return [b.rj, !!(b.avatar.pack && b.avatar.pack.visible)]; });
  ok('jetpack ' + (n + 1) + ' flies and shows for the other player', f[0] > 3 && f[1] > 3 && s[0] === 2 && s[1] && gone[0] === 0 && !gone[1], JSON.stringify([f, s, gone]));
}
await A.close(); await sleep(6000);
r = await G(B, () => { const g = window.__hoptown.game; return [g.isHost, g.zones.zones.map(z => z.id + z.owner), g.teamScore]; }); ok('host migration keeps the match', r[0] && r[1][0] === 'A' + team && r[2][team] > 0, JSON.stringify(r));
ok('no errors', !errs.filter(e => !/404|ERR_/.test(e)).length, errs.slice(0, 5).join('\n')); await b.close(); console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
