// The online list, one-tap matches, invites and privacy, with several players.
//   node test/online.mjs          tabs talking inside one browser
//   node test/online.mjs real     separate browsers over the real public brokers
import puppeteer from 'puppeteer-core';
const OUT = process.env.OUT || '.', real = process.argv[2] === 'real', sleep = (t) => new Promise(r => setTimeout(r, t));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
const tag = Math.random().toString(36).slice(2, 5), errs = [];
async function player(name, w = real ? 480 : 1100, h = real ? 300 : 640, q = '') {
  // light graphics and small windows: three matches on one PC's graphics chip freeze each other for longer than a join takes
  const ctx = real ? await b.createBrowserContext() : b.defaultBrowserContext();
  const p = await ctx.newPage(); await p.setViewport({ width: w, height: h });
  p.on('pageerror', e => errs.push(name + ': ' + e.message));
  await p.evaluateOnNewDocument(() => Object.defineProperty(document, 'hidden', { get: () => false }));   // every tab counts as looked at
  await p.goto(`http://localhost:8123/index.html?test&nopreview&nopics&device=phone&${real ? 'lobby' : 'local=1'}${q}`, { waitUntil: 'load' });
  await p.evaluate((n) => { localStorage.setItem('emerge.showOnline', '1'); const e = document.getElementById('name'); e.value = n; document.querySelector('.play-sub[data-psub="find"]').click(); window.__emerge.lobby.beat(); }, name);
  p.me = name; return p;
}
const until = async (p, fn, arg, ms = real ? 30000 : 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return ((Date.now() - t0) / 1000).toFixed(1) + 's'; await sleep(150); } return ''; };
const sees = (p, n) => until(p, (n) => [...document.querySelectorAll('.on-row b')].some(x => x.textContent === n), n);
const people = (p, k) => until(p, (k) => { const g = window.__emerge.game; return g && [...g.players.values()].filter(x => !x.isBot).length === k; }, k);
const press = (p, name) => p.evaluate((n) => { const r = [...document.querySelectorAll('.on-row')].find(x => x.querySelector('b').textContent === n), q = r && r.querySelector('button'); if (q) q.click(); return q && q.textContent; }, name);
const room = (p) => p.evaluate(() => window.__emerge.game && window.__emerge.game.roomCode);
const leave = (p) => p.evaluate(() => document.getElementById('quit').click());
const N = (s) => s + tag;

const A = await player(N('Ann')), B = await player(N('Bob'));
let t = await sees(A, B.me); ok('players see each other', t && await sees(B, A.me), t);
await A.screenshot({ path: `${OUT}/on-list.jpg`, type: 'jpeg', quality: 80 });

// both tap Find a match at the same moment: one opens it, the other lands in it
await Promise.all([A, B].map(p => p.evaluate(() => document.getElementById('play-find').click())));
t = await people(A, 2); ok('two searching at once meet', t && await people(B, 2) && await room(A) === await room(B), `${t} room ${await room(A)} / ${await room(B)}`);
ok('someone is host of one match', await A.evaluate(() => window.__emerge.game.hostId) === await B.evaluate(() => window.__emerge.game.hostId));

// a third player searching later joins them
const C = await player(N('Cat')); await until(C, () => window.__emerge.lobby.rooms().length > 0);
await C.evaluate(() => document.getElementById('play-find').click());
t = await people(C, 3); ok('a late player joins the running match', t && await room(C) === await room(A), t);
await C.screenshot({ path: `${OUT}/on-game.jpg`, type: 'jpeg', quality: 80 });
for (const p of [A, B, C]) await leave(p);
ok('the match is off the list once empty', await until(A, (n) => !window.__emerge.lobby.players().some(p => p.room && p.name.endsWith(n)), tag, 40000));

// an invite reaches someone playing with bots; Y joins
await B.evaluate(() => window.__start('offline')); await until(A, (n) => window.__emerge.lobby.players().some(p => p.name === n && p.state === 'bots'), B.me);
ok('row offers Invite', await until(A, (n) => { const r = [...document.querySelectorAll('.on-row')].find(x => x.querySelector('b').textContent === n); return r && r.querySelector('button')?.textContent === 'Invite'; }, B.me));
await press(A, B.me);
ok('invite shows in the match', await until(B, () => !document.getElementById('invite').hidden), await B.evaluate(() => document.getElementById('invite').innerText.replace(/\n/g, ' | ')));
await B.screenshot({ path: `${OUT}/on-invite.jpg`, type: 'jpeg', quality: 80 });
await B.bringToFront(); await B.keyboard.press('y');
ok('Y joins the inviter', await people(B, 2) && await room(A) === await room(B));
for (const p of [A, B]) await leave(p);

// 1 v 1: two real people, no bots, scores from zero, and nobody else gets in
const pick = (p, k) => p.evaluate((k) => document.querySelector(`#vs-row [data-k="${k}"]`).click(), k), find = (p) => p.evaluate(() => document.getElementById('play-find').click());
const info = (p) => p.evaluate(() => { const g = window.__emerge.game; return g && { people: g.humans(), bots: [...g.players.values()].filter(x => x.isBot).length, mode: g.mode, limit: g.match.killLimit, phase: g.match.phase, kills: g.local.kills, room: g.roomCode }; });
for (const p of [A, B, C]) await pick(p, 'duel');
await find(A); await until(A, () => window.__emerge.game); await sleep(real ? 4000 : 1200);
let i1 = await info(A); ok('alone in a 1 v 1: one practice bot', i1.people === 1 && i1.bots === 1, JSON.stringify(i1));
await A.evaluate(() => { window.__emerge.game.local.kills = 7; }); await sleep(1500);
await until(B, () => window.__emerge.lobby.rooms().length > 0); await find(B);
const alone = (p) => until(p, () => { const g = window.__emerge.game; return g && g.humans() === 2 && g.players.size === 2; });
ok('opponent found, bot gone for both', await alone(A) && await alone(B)); i1 = await info(A); const i2 = await info(B);
ok('scores start from zero, first to 10', i1.kills === 0 && i1.mode === 'ffa' && i1.limit === 10 && i2.limit === 10 && i1.room === i2.room, JSON.stringify([i1, i2]));
await until(C, () => window.__emerge.lobby.players().some(p => p.count === 2 && p.cap === 2)); await find(C); t = await until(C, () => window.__emerge.game && window.__emerge.game.roomCode, null, 70000);
ok('a third searcher opens another match', t && await room(C) && await room(C) !== i1.room, `${t} ${await room(C)} ${await C.evaluate(() => document.getElementById('status').textContent + ' / ' + document.getElementById('play-find').textContent)}`); await leave(C);
await C.evaluate((r) => { document.getElementById('room').value = r; window.__start('online'); }, i1.room);
ok('someone walking into a full match is sent back', await until(C, () => !window.__emerge.game && /filled up/.test(document.getElementById('status').textContent)) && (await info(A)).people === 2, await C.evaluate(() => document.getElementById('status').textContent));
await leave(A); ok('opponent leaves: practice bot is back', await until(B, () => { const g = window.__emerge.game; return g && g.humans() === 1 && g.players.size === 2; }, null, 40000)); await leave(B);

// real players only, then a searcher with bots allowed still finds it; invites can be switched off
await pick(A, 'real'); await pick(B, 'mixed'); await find(A); await until(B, () => window.__emerge.lobby.rooms().some(r => r.real)); await find(B);
ok('people-only match has no bots', await alone(A) && await alone(B)); for (const p of [A, B]) await leave(p);
await B.evaluate(() => { document.getElementById('on-inv').click(); window.__start('offline'); }); await until(A, (n) => window.__emerge.lobby.players().some(p => p.name === n && p.state === 'bots'), B.me);
await press(A, B.me); await sleep(real ? 6000 : 2500); ok('no invite card when invites are off', await B.evaluate(() => document.getElementById('invite').hidden)); for (const p of [A, B]) await leave(p);

// a private room never gives its code away, and cannot be joined from the list
await A.evaluate(() => { document.getElementById('room').value = 'SECRET1'; document.getElementById('room-public').checked = false; window.__start('online'); });
ok('private match shown without a code', await until(B, (n) => { const p = window.__emerge.lobby.players().find(x => x.name === n); return p && p.state === 'room' && p.room === ''; }, A.me));
ok('private match has no button', await until(B, (n) => { const r = [...document.querySelectorAll('.on-row')].find(x => x.querySelector('b').textContent === n); return r && !r.querySelector('button'); }, A.me));
await leave(A);

// hidden players
await C.evaluate(() => document.getElementById('on-show').click());
ok('hiding removes you from the list', await until(B, (n) => !window.__emerge.lobby.players().some(p => p.name === n), C.me));

if (!real) {   // hostile messages: markup, junk and floods do nothing
  await C.evaluate(() => { const ch = new BroadcastChannel('emerge-lobby'); for (const m of ['{', 'null', '[]', '{"t":"on"}', JSON.stringify({ t: 'on', f: 'evil', q: 1, n: '<img src=x onerror=window.pwn=1>', c: 'red;background:url(x)', s: 'zz', r: '"><b>', k: 1e9 })]) ch.postMessage(m); for (let i = 0; i < 2000; i++) ch.postMessage(JSON.stringify({ t: 'on', f: 'z' + i, q: 1, n: 'Z' + i })); });
  await sleep(1500);
  const r = await B.evaluate(() => ({ pwn: !!window.pwn, n: window.__emerge.lobby.players().length, html: document.querySelectorAll('#on-list img').length, rows: document.querySelectorAll('.on-row').length }));
  ok('junk from strangers is harmless', !r.pwn && !r.html && r.n <= 300 && r.rows <= 60, JSON.stringify(r));
  await B.evaluate(() => { const e = document.getElementById('on-search'); e.value = 'z19'; e.dispatchEvent(new Event('input')); });
  ok('search narrows the list', await B.evaluate(() => [...document.querySelectorAll('.on-row b')].every(x => /z19/i.test(x.textContent)) && document.querySelectorAll('.on-row').length > 0));
}
ok('no page errors', !errs.length, errs.slice(0, 3).join(' / '));
console.log('problems', bad); await b.close(); process.exit(bad ? 1 : 0);
