// Runs bots fast-forward without drawing and reports how they behave.   node test/botfight.mjs [seconds] [rows, e.g. 1,2]
import { open, sleep } from './_shot.mjs'; const S = +process.argv[2] || 60;
const { b, p } = await open('test&nopreview', 640, 360); await sleep(2500);
const only = process.argv[3]?.split(',').map(Number);
for (const [map, mode, diff] of [['garden', 'zones', 1], ['desk', 'tdm', 0], ['desk', 'tdm', 1], ['desk', 'tdm', 3], ['maple', 'ffa', 1]].filter((_, i) => !only || only.includes(i))) console.log(map, mode, ['easy', 'medium', 'hard', 'legendary'][diff], JSON.stringify(await p.evaluate(async (map, mode, diff, S) => {
  if (window.__hoptown.game) document.getElementById('quit').click(); document.querySelector(`#mode-seg [data-m="${mode}"]`).click(); document.querySelector(`#map-sel [data-map="${map}"]`).click(); document.querySelector(`#diff-seg [data-d="${diff}"]`).click(); document.getElementById('bots').value = 9; await window.__start('offline');
  const g = window.__hoptown.game, L = g.local; g.forceInput = true; g.render = () => { }; const real = g.update.bind(g); g.update = () => { }; const st = new Map(g.bots.map(b => [b, { still: 0, n: 0, rev: 0, jumps: 0, hunt: 0, far: 0, p: [...b.p.ms.pos], v: null, gr: true }])); let shots = 0, hurt = 0, hp = 100, maxS = 0; const t0 = g.time;
  for (let i = 0; g.time - t0 < S && g.match.phase !== 'end'; i++) {
    if (L.alive) {      // the player walks at the nearest enemy without shooting
      let n = null, nd = 1e9; for (const b of g.bots) if (b.p.alive && g.isEnemy(L, b.p)) { const d = Math.hypot(b.p.ms.pos[0] - L.ms.pos[0], b.p.ms.pos[2] - L.ms.pos[2]); if (d < nd) { nd = d; n = b.p.ms.pos; } }
      if (n) g.view.yaw = Math.atan2(-(n[0] - L.ms.pos[0]), -(n[2] - L.ms.pos[2])); g.input.keys[nd > 8 ? 'add' : 'delete']('KeyW'); g.input.lastInput = performance.now(); L.protectUntil = 0;
    }
    real(1 / 60); if (L.hp < hp) hurt += hp - L.hp; hp = L.hp; if (g.match.phase !== 'play') continue; maxS = Math.max(maxS, g.bots.filter(b => b.target === L && g.time - (b.shotT ?? -9) < 0.7).length);
    for (const b of g.bots) { const s = st.get(b), m = b.p.ms; if (!b.p.alive) { s.v = null; continue; } s.n++; const sp = Math.hypot(m.vel[0], m.vel[2]); if (sp < 0.6) s.still++; s.far += sp / 60; if (i % 6 === 0) { if (s.v && sp > 2 && Math.hypot(...s.v) > 2 && (s.v[0] * m.vel[0] + s.v[1] * m.vel[2]) < 0) s.rev++; s.v = [m.vel[0], m.vel[2]]; } if (s.gr && !m.onGround && m.vel[1] > 4) s.jumps++; s.gr = m.onGround; }
    if (i % 120 === 0) await new Promise(r => setTimeout(r, 0));
  }
  const a = [...st.values()], sum = (k) => a.reduce((x, s) => x + s[k], 0), mins = sum('n') / 3600; return { heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), textures: g.renderer.info.memory.textures, geometries: g.renderer.info.memory.geometries, simulated: +(g.time - t0).toFixed(0), killsPerMin: +(g.bots.reduce((x, b) => x + b.p.kills, 0) / ((g.time - t0) / 60)).toFixed(1), standingStill: Math.round(sum('still') / sum('n') * 100) + '%', avgSpeed: +(sum('far') / (sum('n') / 60)).toFixed(1), reversalsPerMin: +(sum('rev') / mins).toFixed(1), jumpsPerMin: +(sum('jumps') / mins).toFixed(1), maxShootingAtYou: maxS, yourDeaths: L.deaths, damageToYou: Math.round(hurt) };
}, map, mode, diff, S)));
console.log('errors', p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit();
