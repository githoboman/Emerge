// Headroom: every spot a player can walk under must clear the (bigger) drawn character.   node test/headroom.mjs [map ...]
import { open, sleep } from './_shot.mjs';
const MAPS = process.argv.slice(2).length ? process.argv.slice(2) : ['garden', 'desk', 'maple', 'sunstone', 'saltworks', 'drill', 'sandpit'];
let bad = 0;
for (const m of MAPS) {
  const { b, p } = await open('test&nopreview', 800, 450); await sleep(1200);
  const r = await p.evaluate(async (m) => {
    document.querySelector(`#map-sel [data-map="${m}"]`).click(); document.getElementById('bots').value = 0; await window.__start('offline');
    const g = window.__hoptown.game, W = g.world, need = 2.34 + 0.25, out = { low: 0, fixed: g.map.headroom || 0, samples: [] };
    for (const B of W.boxes) {
      if (B.tag === 'invisible' || B.min[1] < 1.4 || B.min[1] > 2.75) continue;
      const pts = [[(B.min[0] + B.max[0]) / 2, (B.min[2] + B.max[2]) / 2]];
      let gap = 9; for (const [x, z] of pts) { const h = W.raycast(x, B.min[1] - 0.02, z, 0, -1, 0, 4); gap = Math.min(gap, h ? h.t + 0.02 : 9); }
      if (gap >= 1.75 && gap < need) { out.low++; if (out.samples.length < 6) out.samples.push({ y: +B.min[1].toFixed(2), top: +B.max[1].toFixed(2), gap: +gap.toFixed(2), w: +(B.max[0] - B.min[0]).toFixed(1), d: +(B.max[2] - B.min[2]).toFixed(1), mat: B.mat }); }
    }
    return out;
  }, m);
  console.log(r.low ? 'LOW ' : 'ok  ', m, 'low spots', r.low, 'raised', r.fixed, JSON.stringify(r.samples)); if (r.low) bad++;
  await b.close();
}
process.exit(bad ? 1 : 0);
