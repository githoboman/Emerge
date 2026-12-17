// Phone-like run: small touch screen, CPU slowed 4x, 15 bots fighting. Prints frame times, the cost of the
// first draw of each gun, and the music scheduler's gaps.   node test/mobileperf.mjs [quality] [cpuRate]
import { open, sleep } from './_shot.mjs';
const Q = process.argv[2] || 'auto', RATE = +(process.argv[3] || 4);
const { b, p } = await open('test&nopreview' + (process.env.NOWARM ? '&nowarm' : ''), 800, 380);
const cdp = await p.target().createCDPSession();
await p.emulate({ viewport: { width: 800, height: 380, isMobile: true, hasTouch: true, deviceScaleFactor: 2.5 }, userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' });
await p.evaluate((q) => { if (q !== 'auto') localStorage.setItem('emerge.quality', JSON.stringify(q)); else localStorage.removeItem('emerge.quality'); localStorage.setItem('emerge.story', '1'); }, Q);
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
await p.evaluate(async () => { document.getElementById('bots').value = 15; await window.__start('offline'); window.__hoptown.game.forceInput = true; });
if (process.env.PROF) setTimeout(async () => { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); setTimeout(async () => { const { profile } = await cdp.send('Profiler.stop'); const self = new Map(), dt = profile.timeDeltas, ids = profile.samples, byId = new Map(profile.nodes.map(n => [n.id, n])); ids.forEach((id, i) => { const n = byId.get(id), f = n.callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`; self.set(k, (self.get(k) || 0) + (dt[i] || 0)); }); const tot = [...self.values()].reduce((a, b) => a + b, 0); console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => (100 * v / tot).toFixed(1) + '%  ' + k).join('\n')); }, 6000); }, 9000);
const r = await p.evaluate(async () => {
  const g = window.__hoptown.game, w = (t) => new Promise(r => setTimeout(r, t));
  while (g.match.phase !== 'play') await w(50);
  const gl = g.renderer.getContext(), upd = [], rnd = [], gaps = [], fr = [];
  const ou = g.update.bind(g), or = g.render.bind(g);
  g.update = (dt) => { const t = performance.now(); ou(dt); upd.push(performance.now() - t); };
  g.render = () => { const t = performance.now(); or(); gl.finish(); rnd.push(performance.now() - t); };
  let lt = performance.now(), on = true; const raf = (t) => { fr.push(t - lt); lt = t; if (on) requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  // music: how far ahead is it booked each time we look (negative = silence)
  const { music } = window.__hoptown; const probe = setInterval(() => { if (music && music.ctx) gaps.push(music.ahead ? music.ahead() : music.next - music.ctx.currentTime); }, 25);
  const L = g.local; L.protectUntil = 1e12;
  // first draw of each gun
  const first = {};
  for (const id of ['volt', 'lmg', 'rail', 'firefly', 'shotgun', 'sniper', 'smg']) {
    const n = rnd.length; L.weapon = id; await w(400); first[id] = Math.round(Math.max(...rnd.slice(n)));
  }
  L.weapon = 'volt'; upd.length = rnd.length = fr.length = gaps.length = 0;
  g.input.mouseL = true; const t0 = performance.now();
  while (performance.now() - t0 < 9000) { g.input.lastInput = performance.now(); L.protectUntil = 1e12; L.hp = 100; for (const k in L.mag) L.mag[k] = 30; await w(30); }
  g.input.mouseL = false; on = false; clearInterval(probe);
  const st = a => { const s = [...a].sort((x, y) => x - y); return { avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p50: +s[s.length >> 1].toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), max: +s[s.length - 1].toFixed(1) }; };
  return { q: g.settings.quality, pr: +g.renderer.getPixelRatio().toFixed(2), aa: gl.getContextAttributes().antialias, shadows: g.renderer.shadowMap.enabled, frames: fr.length, fps: +(1000 / st(fr).avg).toFixed(1), frame: st(fr), update: st(upd), render: st(rnd), calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, firstDraw: first, musicSilentPct: gaps.length ? +(100 * gaps.filter(x => x < 0).length / gaps.length).toFixed(1) : null, musicMinAhead: gaps.length ? +Math.min(...gaps).toFixed(2) : null };
});
console.log(JSON.stringify(r));
console.log('errors', p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(0);
