// Start-up check in APK/phone mode: screenshots every half second of the first 8 s, plus any console errors.   node test/boot.mjs
import puppeteer from 'puppeteer-core';
const S = 'C:/Users/OWNER/AppData/Local/Temp/claude/s/195583048624/scratchpad/boot';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
const t0 = Date.now(); p.goto('http://localhost:8123/index.html?device=apk&touch=1', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 16; i++) { await new Promise(r => setTimeout(r, 500)); try { await p.screenshot({ path: `${S}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 60 }); } catch (e) { } }
// then tap Play and watch the match start
const info = await p.evaluate(() => ({ story: !document.getElementById('story')?.hidden, title: document.title }));
console.log(JSON.stringify(info), errs.slice(0, 8)); await b.close();
