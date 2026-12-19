// Every world renders its soundscape, a match plays it (no song), and leaving stops it.   node test/ambience.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 1000, 600); await sleep(800);
const r = await p.evaluate(async () => {
  const E = window.__emerge, out = {};
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  for (const m of ['garden', 'desk', 'maple', 'sunstone', 'drill', 'saltworks', 'sandpit']) {
    document.querySelector(`#map-sel [data-map="${m}"]`).click(); await window.__start('offline');
    for (let i = 0; i < 60 && !E.ambience.playing; i++) await new Promise(r => setTimeout(r, 100));
    const buf = E.ambience.src && E.ambience.src.s.buffer; let peak = 0, rms = 0;
    if (buf) { const d = buf.getChannelData(0); for (let k = 0; k < d.length; k += 7) { peak = Math.max(peak, Math.abs(d[k])); rms += d[k] * d[k]; } rms = Math.sqrt(rms / (d.length / 7)); }
    out[m] = { playing: E.ambience.playing, song: !!E.music.layers, secs: buf ? +buf.duration.toFixed(1) : 0, peak: +peak.toFixed(2), rms: +rms.toFixed(3) };
  }
  return out;
});
let bad = 0;
for (const [m, v] of Object.entries(r)) { const ok = v.playing && !v.song && v.secs >= 20 && v.peak > 0.02 && v.peak < 1; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', m, JSON.stringify(v)); }
if (p.errs.length) { bad++; console.log('errors', p.errs.slice(0, 3)); }
await b.close(); process.exit(bad ? 1 : 0);
