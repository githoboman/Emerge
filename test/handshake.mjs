// Two people in a 1 v 1: both sign every score, the other side refuses a score it did not see,
// the final result is kept for sealing, and a player who quits still leaves a signed score.
//   node test/handshake.mjs
import puppeteer from 'puppeteer-core';
import { check, recordId, sealArgs } from '../src/handshake.js';
const OUT = process.env.OUT || '.', sleep = (t) => new Promise(r => setTimeout(r, t));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 240000, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
const tag = Math.random().toString(36).slice(2, 5), errs = [];
async function player(name) {
  const p = await b.newPage(); await p.setViewport({ width: 900, height: 560 });
  p.on('pageerror', e => errs.push(name + ': ' + e.message));
  await p.evaluateOnNewDocument(() => {
    Object.defineProperty(document, 'hidden', { get: () => false });
    // tabs share localStorage; each player needs their own key and their own saved results
    const own = (k) => k === 'hsKey' || k === 'emerge.proofs', get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (k) { return this === localStorage && own(k) ? get.call(sessionStorage, k) : get.call(this, k); };
    Storage.prototype.setItem = function (k, v) { return this === localStorage && own(k) ? set.call(sessionStorage, k, v) : set.call(this, k, v); };
  });
  await p.goto('http://localhost:8123/index.html?test&nopreview&nopics&device=phone&local=1', { waitUntil: 'load' });
  await p.evaluate((n) => { localStorage.setItem('emerge.showOnline', '1'); localStorage.setItem('emerge.gnoAuto', 'false'); document.getElementById('name').value = n; document.querySelector('.play-sub[data-psub="find"]').click(); document.querySelector('#vs-row [data-k="duel"]').click(); }, name);
  p.me = name; return p;
}
const until = async (p, fn, arg, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return ((Date.now() - t0) / 1000).toFixed(1) + 's'; await sleep(150); } return null; };
const best = (p) => p.evaluate(() => { const a = window.__emerge.game.agree; return a.best && { s: a.best.s, sigs: a.best.sigs }; });
const kills = (p, mine, theirs) => p.evaluate((m, t) => { const g = window.__emerge.game; g.local.kills = m; for (const q of g.players.values()) if (q !== g.local) q.kills = t; }, mine, theirs);
const proofs = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('emerge.proofs') || '[]'));

const A = await player('Ann' + tag), B = await player('Bob' + tag);
await A.evaluate(() => document.getElementById('play-find').click()); await sleep(1500);
await B.evaluate(() => document.getElementById('play-find').click());
const two = (p) => until(p, () => { const g = window.__emerge.game; return !!(g && g.agree && g.agree.rival()); });
let t = await until(A, () => { const g = window.__emerge.game; return !!(g && g.agree && g.agree.rival()); }, null, 40000); ok('two people, no bots: each knows the other\'s key', t && await two(B), t);
const [H, G] = (await A.evaluate(() => window.__emerge.game.isHost)) ? [A, B] : [B, A];
await until(H, () => window.__emerge.game.match.phase === 'play', null, 20000);

// a kill: both scoreboards show it, both sign it
await kills(H, 1, 0); await kills(G, 0, 1);
t = await until(G, () => window.__emerge.game.agree.best?.s.seq === 1);
let bh = await best(H), bg = await best(G);
ok('both sign the first kill', t && bh?.s.seq === 1 && bg?.s.body === bh.s.body, `${t} "${bg?.s.body}"`);
ok('two good signatures', bg && Object.keys(bg.sigs).length === 2 && Object.entries(bg.sigs).every(([k, s]) => check(bg.s, k, s)));

// a score the other player never saw (here, forged into their inbox): no signature
await G.evaluate(() => { const g = window.__emerge.game, a = g.agree; a.onMsg({ t: a.best.s.topic, q: 9, b: a.best.s.body.replace(/\d+ - \d+/, '9 - 0'), g: '00'.repeat(64) }, g.hostId); });
await sleep(1500);
ok('a score one side did not see is not signed', (await best(G)).s.seq === 1 && (await best(H)).s.seq === 1);
await kills(H, 5, 0); await kills(G, 0, 5);
ok('signed once both scoreboards agree', await until(H, () => window.__emerge.game.agree.best?.s.seq === 5));

// the match ends: the final result is signed and kept for sealing on both sides
await kills(H, 7, 3); await kills(G, 3, 7); await sleep(300); await H.evaluate(() => window.__emerge.game._endRound());
t = await until(G, () => window.__emerge.game.agree.best?.s.seq >= 1000, null, 20000);
bg = await best(G);
ok('final result signed by both', t && / \| final$/.test(bg.s.body), `${t} "${bg?.s.body}"`);
const pa = await proofs(H), pb = await proofs(G);
ok('both keep it to seal', pa[0]?.id === pb[0]?.id && pa[0].id === recordId(bg.s) && !pa[0].sealed, pa[0]?.id);
const args = sealArgs(bg.s, bg.sigs);
ok('seal arguments are complete', args.length === 6 && args[5].split(',').length === 2 && !args[5].includes('undefined'), args.slice(0, 5).join(' | '));
await G.evaluate(() => { document.getElementById('quit').click(); }); await sleep(800);
await G.evaluate(() => { document.querySelector('[data-tab="gno"]')?.click(); });
await G.screenshot({ path: `${OUT}/hs-end.jpg`, type: 'jpeg', quality: 80 });

// a new 1 v 1; one player quits while behind: the other keeps the last score both signed
await H.evaluate(() => document.getElementById('quit').click()); await sleep(1200);
await H.evaluate(() => document.getElementById('play-find').click()); await sleep(1500);
await G.evaluate(() => document.getElementById('play-find').click());
t = await until(H, () => !!window.__emerge.game?.agree?.rival(), null, 40000); await two(G);
const [H2, G2] = (await H.evaluate(() => window.__emerge.game.isHost)) ? [H, G] : [G, H];
await until(H2, () => window.__emerge.game.match.phase === 'play', null, 20000);
await kills(H2, 2, 0); await kills(G2, 0, 2);
await until(G2, () => window.__emerge.game.agree.best?.s.seq === 2);
const before = (await proofs(H2)).length;
await G2.evaluate(() => document.getElementById('quit').click());
t = await until(H2, (n) => JSON.parse(sessionStorage.getItem('emerge.proofs') || '[]').length > n, before, 15000);
const left = (await proofs(H2))[0];
ok('a player who quits leaves a signed score', t && left.s.seq === 2 && / \| live$/.test(left.s.body), `${t} "${left?.s.body}"`);

console.log(errs.length ? 'page errors:\n' + errs.join('\n') : 'no page errors');
await b.close(); process.exit(bad || errs.length ? 1 : 0);
