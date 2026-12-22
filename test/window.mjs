// Run at a window and jump: you land inside.
//   node test/window.mjs
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
// [map, start, run direction, jump once past this distance, inside when past this distance]
const cases = [
  ['maple ground window', 'maple', [-4, 0, -7.6], [0, 0, -1], 2.3, 4.6],
  ['garden seed crate window (was 1.2 m tall)', 'garden', [-40.7, 0, 13.6], [0, 0, 1], 1.9, 4.4],
  ['sunstone window (was 1.2 m tall)', 'sunstone', [-19.6, 0, 8.7], [-1, 0, 0], 1.9, 4.4],
];
let bad = 0;
for (const [name, map, start, dir, jumpAt, inside] of cases) {
  if (!start) continue;
  const p = await b.newPage(); await p.setViewport({ width: 800, height: 450 });
  await p.goto('http://localhost:8123/index.html?test&nopreview', { waitUntil: 'load' });
  const r = await p.evaluate(async (map, start, dir, jumpAt, inside) => {
    document.getElementById('bots').value = 0;
    document.querySelector('#mode-seg [data-m="ffa"]').click();
    document.querySelector(`#map-sel [data-map="${map}"]`).click();
    await window.__start('offline');
    const g = window.__hoptown.game; g.forceInput = true;
    await new Promise(r => setTimeout(r, 800));
    const L = g.local, S = g.map.stretch || 1, at = [start[0] * S, start[1], start[2] * S];
    L.ms.pos = [...at]; L.ms.vel = [0, 0, 0];
    let best = 0, by = 0; for (let k = 0; k < 128; k++) { const y = k / 128 * Math.PI * 2, f = g.forward(y, 0), d = f[0] * dir[0] + f[2] * dir[2]; if (d > best) { best = d; by = y; } }
    g.view.yaw = by; g.view.pitch = 0;
    g.input.keys.add('KeyW');
    const gone = () => (L.ms.pos[0] - at[0]) * dir[0] + (L.ms.pos[2] - at[2]) * dir[2];
    let jumped = false, far = 0;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 50));
      if (!jumped && gone() > jumpAt * S) { jumped = true; g.input.keys.add('Space'); setTimeout(() => g.input.keys.delete('Space'), 120); }
      far = Math.max(far, gone());
    }
    g.input.keys.clear();
    return { far: +(far / S).toFixed(2), end: L.ms.pos.map(v => +v.toFixed(1)), ok: far > inside * S };
  }, map, start, dir, jumpAt, inside);
  console.log(r.ok ? 'ok  ' : 'FAIL', name, JSON.stringify(r)); if (!r.ok) bad++;
  await p.close({ runBeforeUnload: false });
}
await b.close(); process.exit(bad ? 1 : 0);
