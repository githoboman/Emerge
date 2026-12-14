import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.setViewport({ width: 1366, height: 900 });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
let ok = true; const check = (n, c, d) => { if (!c) ok = false; console.log(`${c ? 'PASS' : 'FAIL'} ${n}: ${d}`); };
await p.goto('http://localhost:8123/index.html?test&nopreview', { waitUntil: 'load' });
await p.click('.tab[data-tab="gno"]');
await new Promise(r => setTimeout(r, 400));
const shown = await p.evaluate(() => getComputedStyle(document.getElementById('tab-gno')).display);
check('gno-tab-visible', shown !== 'none', shown);
check('locked-skins-painted', (await p.$$('#gp-swatches .sw.locked')).length === 6, 'six locked trophy skins before any profile');
await p.click('#gw-guest');
await p.waitForFunction(() => /GUEST\s+g1/.test(document.getElementById('gw-status').textContent), { timeout: 20000 }).catch(() => { });
const status = await p.evaluate(() => document.getElementById('gw-status').textContent);
check('guest-wallet-address', /GUEST\s+g1[a-z0-9]{6}…[a-z0-9]{4}/.test(status), status.slice(0, 80));
const mn = await p.evaluate(() => (localStorage.getItem('emerge.guestMnemonic') || '').split(' ').length);
check('guest-mnemonic-persisted', mn === 12, 'words=' + mn);
// locked skin cannot be picked
await p.click('.gno-subtab[data-gsub="profile"]');
await new Promise(r => setTimeout(r, 400));
await p.click('#gp-swatches .sw.locked');
const m = await p.evaluate(() => document.getElementById('gno-msg').textContent);
check('locked-skin-message', /Locked/i.test(m), m);
// game modes remain: solo vs bots still starts
await p.evaluate(() => window.__start('offline'));
await new Promise(r => setTimeout(r, 800));
const alive = await p.evaluate(() => { const g = window.__hoptown.game; return !!g && g.bots.length > 0; });
check('solo-bots-still-work', alive, 'bots present');
// match end hook fires with valid stats
const sent = await p.evaluate(() => new Promise(res => {
  const g = window.__hoptown.game; g.forceInput = true;
  g.onMatchEnd = (r) => res(r);
  g.local.kills = 7; g.local.deaths = 3; g.local.best = 9; g.local.score = 800;
  g.match.winner = g.local.id; g.match.phase = 'end'; g._onPhase('end');
  setTimeout(() => res(null), 2000);
}));
check('match-end-payload', sent && sent.kills === 7 && sent.bestStreak === 7 && sent.won === true && sent.mode && sent.map, JSON.stringify(sent));
console.log('ERR', errs);
await b.close();
process.exit(ok && !errs.length ? 0 : 1);
