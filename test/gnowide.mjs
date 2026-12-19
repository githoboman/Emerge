// The Gno.land tab should use the whole width on phones (APK landscape and mobile web portrait).   node test/gnowide.mjs
import puppeteer from 'puppeteer-core';
const OUT = process.env.OUT || '.', sizes = [['apk-land', 915, 412, 'device=apk&touch=1'], ['web-port', 412, 915, 'touch=1'], ['web-land', 844, 390, 'touch=1']];
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--mute-audio'] });
let bad = 0;
for (const [n, w, h, q] of sizes) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.goto(`http://localhost:8123/index.html?test&nopreview&${q}`, { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 1500));
  await p.evaluate(() => document.querySelector('.tab[data-tab="gno"]').click()); await new Promise(r => setTimeout(r, 1200));
  const r = await p.evaluate(() => { const e = document.getElementById('tab-gno').getBoundingClientRect(); return { w: Math.round(e.width), vw: innerWidth, x: Math.round(e.left) }; });
  const share = r.w / r.vw; console.log(share > 0.9 ? 'ok  ' : 'FAIL', n, `${r.w}px of ${r.vw}px (${Math.round(share * 100)}%)`); if (share <= 0.9) bad++;
  await p.screenshot({ path: `${OUT}/gnowide-${n}.jpg`, type: 'jpeg', quality: 70 }); await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
