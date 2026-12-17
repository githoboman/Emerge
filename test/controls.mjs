// Controls: gamepad buttons can be remapped (and are remembered), touch buttons can be moved and sized.   node test/controls.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 844, 390); let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
await p.evaluateOnNewDocument(() => { window.__pad = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; navigator.getGamepads = () => [window.__pad]; window.__btn = (i, v) => { window.__pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 }; window.__pad.timestamp++; }; });
await p.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1500);
// ---- gamepad page
await p.evaluate(() => { document.querySelector('.tab[data-tab="controls"]').click(); document.querySelector('#ctl-seg [data-c="pad"]').click(); window.__btn(3, true); }); await sleep(300);
ok('pressed button lights up', await p.evaluate(() => document.querySelector('.pb[data-b="3"]').classList.contains('lit') && document.querySelectorAll('.pb.lit').length === 1));
await p.evaluate(() => window.__btn(3, false)); await sleep(100);
const set = (i, v) => p.evaluate((i, v) => { const s = document.querySelector(`#ctl-pad select[data-b="${i}"]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, i, v);
await set(7, 'none'); ok('warns when nothing fires', /No button for fire/.test(await p.evaluate(() => document.getElementById('pad-hint').textContent)));
await set(7, 'jump'); await set(0, 'fire'); await set(4, 'quickknife');
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1500);
ok('remembered after a reload', await p.evaluate(() => document.querySelector('#ctl-pad select[data-b="0"]').value === 'fire' && document.querySelector('#ctl-pad select[data-b="7"]').value === 'jump'));
await p.evaluate(async () => { document.getElementById('bots').value = 0; await window.__start('offline'); window.__hoptown.game.forceInput = true; }); await sleep(4200);
const r = await p.evaluate(async () => {
  const g = window.__hoptown.game, L = g.local, w = (t) => new Promise(r => setTimeout(r, t)), out = {};
  const mag = () => JSON.stringify(L.ammo || L.mag || L.weapons || {}); const a0 = mag(); window.__btn(0, true); await w(350); out.mouse = g.input.mouseL; out.vy0 = L.ms.vel[1]; window.__btn(0, false); await w(150); out.fired = mag() !== a0; out.released = !g.input.mouseL;
  const y = L.ms.pos[1]; window.__btn(7, true); let top = 0; for (let i = 0; i < 12; i++) { await w(30); top = Math.max(top, L.ms.pos[1] - y); } window.__btn(7, false); out.jump = top; out.label = document.querySelector('#touch [data-act="jump"]').textContent; return out;
});
ok('A now fires, not jumps', r.mouse && r.released && r.vy0 < 1, JSON.stringify(r)); ok('RT now jumps', r.jump > 0.5);
// ---- swapped sticks
const st = await p.evaluate(async () => { const g = window.__hoptown.game, w = (t) => new Promise(r => setTimeout(r, t)); g.settings.padSwap = true; window.__pad.axes = [0, 0, 0, -1]; window.__pad.timestamp++; await w(200); const fwd = !!(g.input.padStick && g.input.padStick[1] < -0.5); window.__pad.axes = [0, 0, 0, 0]; g.settings.padSwap = false; await w(100); return fwd; }); ok('sticks can be swapped', st);
// ---- touch editor, opened from the pause menu
await p.evaluate(() => { window.__hoptown.game.settings.touch = 'on'; document.getElementById('pause-touch').click(); }); await sleep(300);
const box = (a) => p.evaluate((a) => { const r = document.querySelector(`#touch [data-act="${a}"]`).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }, a);
const cdp = await p.createCDPSession(), t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const drag = async (x, y, X, Y) => { await t('touchStart', [[x, y]]); for (let i = 1; i <= 6; i++) { await t('touchMove', [[x + (X - x) * i / 6, y + (Y - y) * i / 6]]); await sleep(20); } await t('touchEnd', []); await sleep(80); };
const f0 = await box('fire'); await drag(f0[0] + f0[2] / 2, f0[1] + f0[3] / 2, f0[0] + f0[2] / 2 - 120, f0[1] + f0[3] / 2 - 90); const f1 = await box('fire');
ok('drag moves a button', Math.abs(f1[0] - f0[0] + 120) < 4 && Math.abs(f1[1] - f0[1] + 90) < 4, JSON.stringify([f0, f1]));
await drag(f1[0] + 20, f1[1] + 20, 4000, 4000); const f2 = await box('fire'); ok('never leaves the screen', f2[0] + f2[2] <= 844 && f2[1] + f2[3] <= 390, JSON.stringify(f2));
await drag(f2[0] + 20, f2[1] + 20, f2[0] - 100, f2[1] - 70); await p.evaluate(() => { const s = document.getElementById('te-one'); s.value = 1.5; s.oninput({ target: s }); }); const f3 = await box('fire'); ok('slider sizes it', Math.abs(f3[2] / f0[2] - 1.5) < 0.06, JSON.stringify(f3));
const cx = f3[0] + f3[2] / 2, cy = f3[1] + f3[3] / 2; await t('touchStart', [[cx - 30, cy]]); await t('touchStart', [[cx - 30, cy], [cx + 30, cy]]); await t('touchMove', [[cx - 20, cy], [cx + 20, cy]]); await t('touchEnd', []); await sleep(100); const f4 = await box('fire'); ok('pinch sizes it', f4[2] < f3[2] * 0.85, JSON.stringify(f4));
await p.shot('sz_ctl1'); await p.evaluate(() => document.getElementById('te-done').click());
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1500); await p.evaluate(() => document.getElementById('te-open').click()); await sleep(300); const f5 = await box('fire');
ok('layout is remembered', f5.every((v, i) => Math.abs(v - f4[i]) < 4), JSON.stringify(f5)); await p.evaluate(() => { document.getElementById('te-reset').click(); document.getElementById('te-done').click(); });
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(bad ? 1 : 0);
