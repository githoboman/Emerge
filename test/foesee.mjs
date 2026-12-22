// How easy are opponents to see? Three bots stand still at 8, 18 and 32 m in front of the player, on a few maps.
//   node test/foesee.mjs [w h]     screenshots: foesee-<map>.jpg
import { open, sleep } from './_shot.mjs';
const [W, H] = [+process.argv[2] || 1280, +process.argv[3] || 720];
const { b, p } = await open('test&nopreview', W, H);
await sleep(1500);
for (const map of ['maple', 'garden', 'sunstone', 'sandpit']) {
  await p.evaluate(async (map) => {
    document.querySelector('#mode-seg [data-m="ffa"]').click(); document.querySelector(`#map-sel [data-map="${map}"]`).click();
    document.getElementById('bots').value = 3; await window.__start('offline');
    const g = window.__emerge.game, w = (t) => new Promise(r => setTimeout(r, t));
    while (g.match.phase !== 'play') { g.match.t = Math.min(g.match.t, 0.2); await w(100); }
    g.local.protectUntil = 1e12;
  }, map);
  await sleep(800);
  await p.evaluate(() => {
    const g = window.__emerge.game, L = g.local, S = g.map.stretch || 1;
    // the longest clear line from the player's spot: try a few yaws, keep the one whose 32 m point is open ground
    const free = (x, z) => !g.world.boxes.some(q => q.tag !== 'invisible' && x > q.min[0] - 0.5 && x < q.max[0] + 0.5 && z > q.min[2] - 0.5 && z < q.max[2] + 0.5 && q.max[1] > 0.3 && q.min[1] < 2);
    let best = null;
    for (const sp of (g.map.spawns || []).slice(0, 16)) for (let a = 0; a < 6.28; a += 0.4) {
      const pts = [[8, 1.5], [18, -3], [32, 4]].map(([d, o]) => [sp[0] - Math.sin(a) * d + Math.cos(a) * o, sp[2] - Math.cos(a) * d - Math.sin(a) * o]);
      let ok = 0; for (let d = 2; d <= 34; d += 1.5) if (free(sp[0] - Math.sin(a) * d, sp[2] - Math.cos(a) * d)) ok++;
      if (!best || ok > best.ok) best = { ok, sp, a, pts };
    }
    L.ms.pos = [best.sp[0], best.sp[1], best.sp[2]]; L.yaw = best.a; L.pitch = -0.02;
    const hold = () => { g.bots.forEach((bt, i) => { bt.think = () => { }; const [x, z] = best.pts[i]; bt.p.ms.pos = [x, best.sp[1], z]; bt.p.ms.vel = [0, 0, 0]; bt.p.yaw = best.a + Math.PI; }); L.ms.pos = [best.sp[0], best.sp[1], best.sp[2]]; L.ms.vel = [0, 0, 0]; L.yaw = g.view.yaw = best.a; g.view.pitch = -0.02; if (g.foeHold === best) requestAnimationFrame(hold); }; g.foeHold = best; hold();
  });
  await sleep(1200);
  console.log(map, await p.evaluate(() => { const g = window.__emerge.game; const c = g.camera; const d = new c.position.constructor(); c.getWorldDirection(d); return JSON.stringify({ me: g.local.ms.pos.map(v => +v.toFixed(1)), yaw: +g.local.yaw.toFixed(2), cam: [d.x, d.z].map(v => +v.toFixed(2)), bots: g.bots.map(b => [...b.p.ms.pos.map(v => +v.toFixed(1)), b.p.alive, b.p.avatar.root.visible]) }); }));
  await p.shot(`foesee-${map}${W < 1000 ? '-phone' : ''}`);
}
console.log(p.errs.length ? p.errs.join('\n') : 'no errors');
await b.close();
