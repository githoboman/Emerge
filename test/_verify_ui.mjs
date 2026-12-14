import puppeteer from 'puppeteer-core';

const ART = 'C:/Users/OWNER/.gemini/antigravity/brain/afa06b13-c1e4-420f-87a2-088737297cbc';
const b = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage();
await p.setViewport({ width: 1366, height: 820 });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));

let ok = true;
const check = (n, c, d) => { if (!c) ok = false; console.log(`${c ? 'PASS' : 'FAIL'} ${n}: ${d}`); };

// Load WITH live 3D arena preview!
await p.goto('http://127.0.0.1:8123/index.html?test', { waitUntil: 'load', timeout: 60000 });
await new Promise(r => setTimeout(r, 1200));
await p.screenshot({ path: `${ART}/ui-play.png` });

// Test Play sub-modes (ONLINE and MAP & MODE)
await p.click('.play-sub[data-psub="online"]');
check('play-sub-online', (await p.evaluate(() => getComputedStyle(document.getElementById('psub-online')).display)) === 'flex', 'flex');
await p.click('[data-goto-arena]');
check('play-sub-arena', (await p.evaluate(() => getComputedStyle(document.getElementById('psub-arena')).display)) === 'flex', 'flex');
await new Promise(r => setTimeout(r, 200));
await p.screenshot({ path: `${ART}/ui-play-arena.png` });

// Test ARMORY
await p.click('#lo-btn');
await new Promise(r => setTimeout(r, 200));
check('armory-tab-opens', (await p.evaluate(() => getComputedStyle(document.getElementById('tab-armory')).display)) === 'block', 'block');
await p.screenshot({ path: `${ART}/ui-armory.png` });

// Test GNO.LAND 5 sub-tabs
await p.click('.tab[data-tab="gno"]');
await new Promise(r => setTimeout(r, 250));
await p.screenshot({ path: `${ART}/ui-gno-wallet.png` });
await p.click('.gno-subtab[data-gsub="profile"]');
await new Promise(r => setTimeout(r, 200));
check('gno-subtab-profile', (await p.evaluate(() => getComputedStyle(document.getElementById('gsub-profile')).display)) === 'block', 'block');
await p.screenshot({ path: `${ART}/ui-gno-profile.png` });

for (const sub of ['board', 'trophies', 'wagers']) {
  await p.click(`.gno-subtab[data-gsub="${sub}"]`);
  const d = await p.evaluate((id) => getComputedStyle(document.getElementById('gsub-' + id)).display, sub);
  check(`gno-subtab-${sub}`, d === 'block', d);
}

console.log('ERR', errs);
await b.close();
process.exit(ok && !errs.length ? 0 : 1);
