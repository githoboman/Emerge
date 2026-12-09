import puppeteer from 'puppeteer-core';

const b = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 720 });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });

await p.evaluateOnNewDocument(() => {
  window.__pad = {
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD)',
    index: 0,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    timestamp: performance.now(),
  };
  navigator.getGamepads = () => [window.__pad];
});

await p.goto('http://localhost:8123/index.html?test&nopreview', { waitUntil: 'load' });
await p.evaluate(() => window.__start('offline'));
await p.evaluate(() => { window.__hoptown.game.setBotCount(0); });

const waitSim = (sec) => p.evaluate(async (sec) => {
  const g = window.__hoptown.game;
  const t0 = g.time;
  while (g.time - t0 < sec) {
    await new Promise(r => setTimeout(r, 20));
  }
}, sec);

await waitSim(0.2);

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};

// 1. Left stick forward (axes[1] = -1) for ~1s
const p0 = await p.evaluate(() => [...window.__hoptown.game.local.ms.pos]);
await p.evaluate(() => { window.__pad.axes[1] = -1; window.__pad.timestamp = performance.now(); });
await waitSim(1.0);
await p.evaluate(() => { window.__pad.axes[1] = 0; window.__pad.timestamp = performance.now(); });
const p1 = await p.evaluate(() => [...window.__hoptown.game.local.ms.pos]);
const dist = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
check('left-stick-move', dist > 1, `moved ${dist.toFixed(2)}m`);

// 2. Right stick look (axes[2] = 1) for 0.5s
const y0 = await p.evaluate(() => window.__hoptown.game.view.yaw);
await p.evaluate(() => { window.__pad.axes[2] = 1; window.__pad.timestamp = performance.now(); });
await waitSim(0.5);
await p.evaluate(() => { window.__pad.axes[2] = 0; window.__pad.timestamp = performance.now(); });
const y1 = await p.evaluate(() => window.__hoptown.game.view.yaw);
const dyaw = Math.abs(y1 - y0);
check('right-stick-look', dyaw > 0.2, `yaw delta ${dyaw.toFixed(3)} rad`);

// 3. RT fire (buttons[7]) for ~0.4s (fires ~4 rounds without emptying mag & auto-reloading)
const a0 = await p.evaluate(() => {
  const L = window.__hoptown.game.local;
  return L.mag[L.weapon];
});
const a1 = await p.evaluate(async () => {
  const g = window.__hoptown.game, L = g.local;
  window.__pad.buttons[7] = { pressed: true, touched: true, value: 1 };
  window.__pad.timestamp = performance.now();
  const t0 = g.time;
  while (g.time - t0 < 0.45) await new Promise(r => setTimeout(r, 20));
  const mag = L.mag[L.weapon];
  window.__pad.buttons[7] = { pressed: false, touched: false, value: 0 };
  window.__pad.timestamp = performance.now();
  return mag;
});
check('rt-fire', a1 < a0, `ammo ${a0} -> ${a1}`);

// 4. Start button (buttons[9]) toggles pause
await p.evaluate(async () => {
  const g = window.__hoptown.game;
  window.__pad.buttons[9] = { pressed: true, touched: true, value: 1 };
  window.__pad.timestamp = performance.now();
  const t0 = performance.now();
  while (!g.paused && performance.now() - t0 < 1500) await new Promise(r => setTimeout(r, 25));
  window.__pad.buttons[9] = { pressed: false, touched: false, value: 0 };
  window.__pad.timestamp = performance.now();
});
const pauseState = await p.evaluate(() => ({
  display: getComputedStyle(document.getElementById('pause')).display,
  paused: window.__hoptown.game.paused,
}));
check('start-pause', pauseState.display === 'flex' && pauseState.paused === true, JSON.stringify(pauseState));

console.log('ERR', errs);
await b.close();
if (errs.length || results.some(r => !r.ok)) process.exit(1);
