// Film strips of the body animation (needs CHROME and OUT, no server), plus how much planted feet slip.   node test/gait.mjs
import * as esbuild from 'esbuild'; import puppeteer from 'puppeteer-core';
const r = await esbuild.build({ stdin: { contents: `export * as THREE from 'three'; export { Avatar } from './src/avatar.js';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'K' });
const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: 'new', args: ['--no-sandbox', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] }), p = await b.newPage();
await p.setViewport({ width: 1600, height: 1290 }); p.on('pageerror', e => console.log('ERR', e.message, e.stack)); await p.setContent('<body style="margin:0"><canvas id=c></canvas>'); await p.addScriptTag({ content: r.outputFiles[0].text });
console.log(await p.evaluate(() => {
  const { THREE: T, Avatar } = K, W = 1600, H = 1290, R = new T.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }); R.setSize(W, H); R.toneMapping = T.ACESFilmicToneMapping; R.setScissorTest(true);
  const base = { pos: [0, 0, 0], yaw: 0, pitch: 0, vel: [0, 0, 0], alive: true, weapon: 'rifle' }, N = 8, out = [];
  const rows = [['run', { vel: [0, 0, -7.6] }, 1.45], ['run+aim', { vel: [0, 0, -7.6], aim: true, pitch: 0.2 }, 1.45], ['strafe', { vel: [7, 0, 0], aim: true }, 0.35], ['back', { vel: [0, 0, 6], aim: true }, 1.45], ['pistol run', { vel: [0, 0, -7.6], weapon: 'pistol' }, 0.5], ['turn', { turn: 1 }, 0.3]];
  rows.forEach(([name, o, an], j) => {
    const s = new T.Scene(); s.background = new T.Color('#cfe0d8'); s.add(new T.HemisphereLight('#eaf4ff', '#a3ad6a', 1.7)); const l = new T.DirectionalLight('#ffeec2', 2.6); l.position.set(3, 4, -2); s.add(l); const gr = new T.GridHelper(20, 40, '#889', '#aab'); s.add(gr);
    const a = new Avatar('#ff5a3c', '', 'frog'); a.tag.visible = false; s.add(a.root); const st = { ...base, ...o, pos: [0, 0, 0] }; let slip = 0, sn = 0; const last = [null, null], low = [1, 1];
    const step = (dt) => { for (const i of [0, 2]) st.pos[i] += st.vel[i] * dt; if (o.turn) st.yaw += dt * 1.6; a.update(dt, st); a.root.updateMatrixWorld(true);
      a.legs.forEach((g, i) => { const v = g.kn.localToWorld(new T.Vector3(0, -0.455, 0)); low[i] = Math.min(low[i], v.y); if (last[i] && v.y < 0.02 && last[i].y < 0.02) { slip += Math.hypot(v.x - last[i].x, v.z - last[i].z); sn += dt; } last[i] = v; }); };
    for (let i = 0; i < 120; i++) step(1 / 120);
    for (let n = 0; n < N; n++) { for (let i = 0; i < 6; i++) step(1 / 120); const c = new T.PerspectiveCamera(30, (W / N) / (H / 6), 0.1, 60); c.position.set(st.pos[0] + Math.sin(an) * 4.3, 1.4, st.pos[2] - Math.cos(an) * 4.3); c.lookAt(st.pos[0], 0.98, st.pos[2]); const x = n * W / N, y = (5 - j) * H / 6; R.setViewport(x, y, W / N, H / 6); R.setScissor(x, y, W / N, H / 6); R.render(s, c); }
    out.push(`${name}: planted feet drift ${(slip / Math.max(sn, 0.01)).toFixed(2)} m/s, lowest foot ${Math.min(...low).toFixed(3)}`);
  }); return out.join('\n');
}));
await p.screenshot({ path: process.env.OUT + '/gait.jpg', type: 'jpeg', quality: 85 }); await b.close();
