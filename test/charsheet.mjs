// Renders contact sheets of the whole cast (needs CHROME and OUT, no server).   node test/charsheet.mjs [faces|body|back|guns]
import * as esbuild from 'esbuild'; import puppeteer from 'puppeteer-core';
const r = await esbuild.build({ stdin: { contents: `export * as THREE from 'three'; export { Avatar } from './src/avatar.js'; export { CHAR_IDS } from './src/characters.js';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'K' });
const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: 'new', args: ['--no-sandbox', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] }), p = await b.newPage();
await p.setViewport({ width: 1900, height: 1000 }); p.on('console', m => console.log(m.text().slice(0, 1500))); p.on('pageerror', e => console.log('ERR', e.message, e.stack));
await p.setContent('<body style="margin:0"><canvas id=c></canvas>'); if (process.env.SHIRT) await p.evaluate((s) => { window.SHIRT = s; }, process.env.SHIRT); await p.addScriptTag({ content: r.outputFiles[0].text });
for (const mode of process.argv.slice(2).length ? process.argv.slice(2) : ['faces', 'body', 'back', 'guns']) {
  const info = await p.evaluate((mode) => {
    const { THREE: T, Avatar, CHAR_IDS } = K, W = 1900, H = 1000, rr = window.R || (window.R = new T.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }));
    rr.setSize(W, H); rr.outputColorSpace = T.SRGBColorSpace; rr.toneMapping = T.ACESFilmicToneMapping; rr.toneMappingExposure = 1.05; rr.setScissorTest(true);
    const guns = ['rifle', 'smg', 'shotgun', 'sniper', 'pistol', 'hcannon', 'knife', 'rifle', 'rifle', 'rifle'], out = [];
    CHAR_IDS.forEach((id, i) => {
      const t0 = performance.now(), s = new T.Scene(); s.background = new T.Color('#bcd8c8'); s.add(new T.HemisphereLight('#e4f4ff', '#a3ad6a', 1.5)); const l = new T.DirectionalLight('#ffeec2', 2.9); l.position.set(2, 4, -3); s.add(l);
      const a = new Avatar('#3ec1ff', '', mode === 'guns' ? 'cat' : id, false, window.SHIRT || null); a.tag.visible = false; a.setDetail(mode === 'far' ? 0 : 2); s.add(a.root); const st = { pos: [0, 0, 0], yaw: 0, pitch: 0, vel: [0, 0, 0], alive: true, weapon: mode === 'guns' ? guns[i] : 'rifle' };
      if (mode === 'guns' && i > 6) Object.assign(st, [{ vel: [0, 0, -7] }, { sliding: true }, { reload: true }][i - 7]);
      for (let k = 0; k < 40; k++) a.update(1 / 60, st);
      const cam = new T.PerspectiveCamera(mode === 'faces' ? 15 : 28, (W / 5) / (H / 2), 0.1, 50), y = mode === 'faces' ? 1.78 : 0.98, d = mode === 'faces' ? 3 : 4.4, an = mode === 'back' ? 2.7 : mode === 'guns' ? -1.0 : -0.45;
      cam.position.set(Math.sin(an) * d, y + 0.2, -Math.cos(an) * d); cam.lookAt(0, y, 0);
      const x = (i % 5) * W / 5, yy = i < 5 ? H / 2 : 0; rr.setViewport(x, yy, W / 5, H / 2); rr.setScissor(x, yy, W / 5, H / 2); rr.render(s, cam); let tri = 0; a.root.traverse(o => { if (o.isMesh && !o.userData.strands && o.visible && o.geometry.index) tri += o.geometry.index.count / 3; }); out.push(id + ':' + Math.round(performance.now() - t0) + 'ms/' + Math.round(tri));
    });
    return out.join(' ');
  }, mode);
  console.log(mode, info); await p.screenshot({ path: `${process.env.OUT}/sheet_${mode}.jpg`, type: 'jpeg', quality: 88 });
}
await b.close();
