// Keyboard look: arrows turn (and speed up when held), Z swings 180°, / fires, . aims.   node test/keylook.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 1280, 720); await sleep(1500); let bad = 0;
const ok = (s, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', s, x); };
await p.evaluate(async () => { document.getElementById('bots').value = 0; await window.__start('offline'); const g = window.__hoptown.game; g.forceInput = true; g.input.lastInput = 1e12; });
await sleep(2500);
const yaw = () => p.evaluate(() => window.__hoptown.game.view.yaw);
let y0 = await yaw(); await p.keyboard.down('ArrowLeft'); await sleep(700); await p.keyboard.up('ArrowLeft'); let y1 = await yaw();
ok('left arrow turns left', y1 - y0 > 0.8, (y1 - y0).toFixed(2));
y0 = await yaw(); await p.keyboard.press('KeyZ'); await sleep(600); y1 = await yaw();
ok('Z turns around', Math.abs(y1 - y0 - Math.PI) < 0.05, (y1 - y0).toFixed(3));
const pi0 = await p.evaluate(() => window.__hoptown.game.view.pitch); await p.keyboard.down('ArrowUp'); await sleep(300); await p.keyboard.up('ArrowUp');
ok('up arrow looks up', await p.evaluate(() => window.__hoptown.game.view.pitch) > pi0 + 0.2);
const a0 = await p.evaluate(() => window.__hoptown.game.local.ammo ?? JSON.stringify(window.__hoptown.game.local.mag));
await p.keyboard.down('Slash'); await sleep(500); await p.keyboard.up('Slash');
const a1 = await p.evaluate(() => window.__hoptown.game.local.ammo ?? JSON.stringify(window.__hoptown.game.local.mag));
ok('/ fires', a0 !== a1, a0 + ' -> ' + a1);
await p.keyboard.down('Period'); await sleep(500); ok('. aims', await p.evaluate(() => window.__hoptown.game.view.ads) > 0.5); await p.keyboard.up('Period');
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(bad ? 1 : 0);
