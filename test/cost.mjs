// Draw calls, triangles and shadow-casters per map, on a given device profile.  node test/_cost.mjs apk|phone|desktop
import puppeteer from 'puppeteer-core';
const dev = process.argv[2] || 'apk';
const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: 'new', args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 800, height: 380 });
await p.goto(`http://localhost:8123/index.html?test&nopreview&device=${dev}`, { waitUntil: 'domcontentloaded' }); await new Promise(r => setTimeout(r, 1500));
for (const map of ['maple', 'garden', 'sunstone', 'sandpit']) {
  const r = await p.evaluate(async (map) => {
    document.querySelector(`#map-sel [data-map="${map}"]`).click(); document.getElementById('bots').value = 5; await window.__start('offline');
    const g = window.__emerge.game, w = (t) => new Promise(r => setTimeout(r, t));
    while (g.match.phase !== 'play') { g.match.t = Math.min(g.match.t, 0.2); await w(100); }
    await w(1500); const R = g.renderer, o = R.render.bind(R); let calls = 0, tris = 0, n = 0, t0 = 0, ms = 0;
    R.render = (s, c) => { R.info.autoReset = true; const a = performance.now(); o(s, c); ms += performance.now() - a; calls = Math.max(calls, R.info.render.calls); tris = Math.max(tris, R.info.render.triangles); n++; };
    await w(3000); R.render = o;
    let meshes = 0, casters = 0, inst = 0; g.scene.traverse(x => { if (x.isMesh && x.visible) { meshes++; if (x.castShadow) casters++; if (x.isInstancedMesh) inst += x.count; } });
    return { map, calls, ktris: Math.round(tris / 1000), meshes, casters, inst, cpuRenderMs: +(ms / n).toFixed(2), px: R.getPixelRatio() };
  }, map);
  console.log(JSON.stringify(r));
}
await b.close();
