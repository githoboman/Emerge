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
await p.evaluate(() => document.getElementById('gw-guest').click());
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
// live v2 daily bounty banner & clans tab
await p.waitForFunction(() => /Daily Bounty:/.test(document.getElementById('gno-bounty-banner')?.textContent || ''), { timeout: 15000 }).catch(() => { });
const bountyTxt = await p.evaluate(() => document.getElementById('gno-bounty-banner')?.textContent || '');
check('daily-bounty-banner', /Daily Bounty:/.test(bountyTxt) && /\+\d+\s*ELO|Done/.test(bountyTxt), bountyTxt.slice(0, 100));
await p.click('#gno-back'); await p.click('.gno-subtab[data-gsub="clans"]');
await new Promise(r => setTimeout(r, 400));
const clansTxt = await p.evaluate(() => document.getElementById('clans-body')?.textContent || '');
check('clans-board-loaded', /EMRG|Emerge Vanguard/.test(clansTxt), clansTxt.slice(0, 100));
// new map & mode filters exist in leaderboard
const hasNewFilters = await p.evaluate(() => {
  const opts = [...document.querySelectorAll('#lb-filter option')].map(o => o.value);
  return opts.includes('map:garden') && opts.includes('map:desk') && opts.includes('map:sandpit') && opts.includes('mode:zones') && opts.includes('mode:br');
});
check('new-maps-mode-filters', hasNewFilters, String(hasNewFilters));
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
