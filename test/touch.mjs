import puppeteer from 'puppeteer-core';

const b = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage();
await p.emulate({
  viewport: { width: 915, height: 412, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
});
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });

await p.goto('http://localhost:8123/index.html?test&nopreview&touch=1', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 300));
await p.screenshot({ path: 'test/shots/touch-menu.png' });

await p.evaluate(() => window.__start('offline'));
await p.evaluate(() => { window.__hoptown.game.setBotCount(0); });
await new Promise(r => setTimeout(r, 400));

const cdp = await p.createCDPSession();
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
  return ok;
};

let allOk = true;

// 1. Joystick drag on left 40% + multi-touch look drag on right side
const p0 = await p.evaluate(() => [...window.__hoptown.game.local.ms.pos]);
const y0 = await p.evaluate(() => window.__hoptown.game.view.yaw);

await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchStart',
  touchPoints: [{ x: 140, y: 260, id: 1 }],
});
await new Promise(r => setTimeout(r, 50));
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchMove',
  touchPoints: [{ x: 140, y: 185, id: 1 }],
});
// Add second touch on right side (outside buttons) for look
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchStart',
  touchPoints: [{ x: 140, y: 185, id: 1 }, { x: 460, y: 180, id: 2 }],
});
await new Promise(r => setTimeout(r, 40));
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchMove',
  touchPoints: [{ x: 140, y: 185, id: 1 }, { x: 560, y: 180, id: 2 }],
});
await new Promise(r => setTimeout(r, 800));
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchEnd',
  touchPoints: [],
});

const p1 = await p.evaluate(() => [...window.__hoptown.game.local.ms.pos]);
const y1 = await p.evaluate(() => window.__hoptown.game.view.yaw);
const dist = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
const dyaw = Math.abs(y1 - y0);
allOk &= check('touch-joystick-move', dist > 1, `moved ${dist.toFixed(2)}m`);
allOk &= check('touch-look-drag', dyaw > 0.1, `yaw delta ${dyaw.toFixed(3)} rad`);

// 2. Hold FIRE button and screenshot HUD while active
const fireBox = await p.evaluate(() => {
  const r = document.querySelector('[data-act="fire"]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
const a0 = await p.evaluate(() => {
  const L = window.__hoptown.game.local;
  return L.mag[L.weapon];
});
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchStart',
  touchPoints: [{ x: fireBox.x, y: fireBox.y, id: 3 }],
});
await new Promise(r => setTimeout(r, 500));
await p.screenshot({ path: 'test/shots/touch-hud.png' });
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchEnd',
  touchPoints: [],
});
const a1 = await p.evaluate(() => {
  const L = window.__hoptown.game.local;
  return L.mag[L.weapon];
});
allOk &= check('touch-fire', a1 < a0, `ammo ${a0} -> ${a1}`);

// 3. Tap PAUSE, verify shown, then tap RESUME
const pauseBox = await p.evaluate(() => {
  const r = document.querySelector('[data-act="pause"]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
await cdp.send('Input.dispatchTouchEvent', {
  type: 'touchStart',
  touchPoints: [{ x: pauseBox.x, y: pauseBox.y, id: 4 }],
});
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise(r => setTimeout(r, 200));
const pausedState = await p.evaluate(() => ({
  display: getComputedStyle(document.getElementById('pause')).display,
  paused: window.__hoptown.game.paused,
}));
allOk &= check('touch-pause', pausedState.display === 'flex' && pausedState.paused === true, JSON.stringify(pausedState));

await p.screenshot({ path: 'test/shots/touch-pause.png' });

await p.click('#resume');
await new Promise(r => setTimeout(r, 200));
const resumedState = await p.evaluate(() => ({
  display: getComputedStyle(document.getElementById('pause')).display,
  paused: window.__hoptown.game.paused,
}));
allOk &= check('touch-resume', resumedState.display === 'none' && resumedState.paused === false, JSON.stringify(resumedState));

console.log('ERR', errs);
await b.close();
if (errs.length || !allOk) process.exit(1);
