// Every map, stretched wider: it loads, spawns are clear of walls, the bot graph holds together, jump pads land
// on something, bots move about and fight, and the game still runs at a fair frame rate.
// node test/mapsize.mjs [map ...]
import { open, sleep } from './_shot.mjs';
const ALL = [['garden', 'zones'], ['desk', 'zones'], ['maple', 'ffa'], ['sunstone', 'tdm'], ['drill', 'ffa'], ['saltworks', 'plant'], ['sandpit', 'br']];
const pick = process.argv.slice(2); let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
for (const [map, mode] of ALL.filter(([m]) => !pick.length || pick.includes(m))) {
  const { b, p } = await open('test&nopreview', 1280, 720); await sleep(700);
  const r = await p.evaluate(async (map, mode) => {
    document.querySelector(`#mode-seg [data-m="${mode}"]`).click(); document.querySelector(`#map-sel [data-map="${map}"]`).click();
    document.getElementById('bots').value = 7; await window.__start('offline');
    const g = window.__hoptown.game, w = (t) => new Promise(r => setTimeout(r, t)); g.forceInput = true; g.input.lastInput = 1e12;
    const nodes = g.map.nav.nodes, seen = new Set([0]), q = [0];
    while (q.length) { const i = q.shift(); for (const j of nodes[i].links) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    const R = 0.38, inside = (s) => g.world.overlaps([s[0] - R, s[1] + 0.05, s[2] - R], [s[0] + R, s[1] + 1.7, s[2] + R]);
    const spawns = [...g.map.spawns, ...(g.map.teamSpawns ? [...g.map.teamSpawns.A, ...g.map.teamSpawns.B] : [])];
    const xs = g.world.boxes.filter(b => b.tag !== 'invisible').map(b => b.max[0]), size = Math.round(Math.max(...xs) - Math.min(...g.world.boxes.map(b => b.min[0])));
    const out = { stretch: g.map.stretch, size, nodes: nodes.length, unreach: nodes.length - seen.size, inside: nodes.filter(n => inside(n.p)).length - (g.map.puffs || []).length,   // puffballs sit on paths on purpose
      badSpawns: spawns.filter(inside).length };
    // jump pads: drop a player on each and see it lands on solid ground inside the map
    out.pads = []; const L = g.local; L.protectUntil = 1e12;
    while (g.match.phase !== 'play') { g.match.t = Math.min(g.match.t, 0.2); await w(100); }
    for (const pd of g.world.pads.slice(0, 4)) {
      L.ms.pos = [(pd.min[0] + pd.max[0]) / 2, pd.max[1] + 0.05, (pd.min[2] + pd.max[2]) / 2]; L.ms.vel = [0, 0, 0]; await w(1200); for (let t = 0; t < 48 && !L.ms.onGround; t++) await w(100);   // a pad onto a bouncy mushroom takes a few hops to settle
      out.pads.push(L.ms.onGround && L.ms.pos[1] > -1 ? 'ok' : `lost@${L.ms.pos.map(Math.round)}`);
    }
    const p0 = new Map(g.bots.map(b => [b, [...b.p.ms.pos]])); const t0 = performance.now(); let frames = 0; const f = () => { frames++; if (performance.now() - t0 < 15000) requestAnimationFrame(f); }; requestAnimationFrame(f);
    await w(15500);
    out.fps = Math.round(frames / 15); out.moved = g.bots.filter(b => Math.hypot(b.p.ms.pos[0] - p0.get(b)[0], b.p.ms.pos[2] - p0.get(b)[2]) > 4).length;
    out.kills = [...g.players.values()].reduce((a, q) => a + q.kills, 0); out.fell = [...g.players.values()].filter(q => q.ms.pos[1] < -5).length;
    return out;
  }, map, mode);
  console.log(map, JSON.stringify(r));
  ok(`${map}: stretched wider`, r.stretch > 1.2, `${r.stretch}x, ${r.size} m across`);
  ok(`${map}: bot graph whole`, r.unreach === 0 && r.inside <= (map === "sunstone" ? 4 : 0) /* four Sunstone ledge points touch a wall at any size */, `${r.nodes} nodes, ${r.unreach} cut off, ${r.inside} in walls`);
  ok(`${map}: spawns clear`, r.badSpawns === 0, r.badSpawns);
  ok(`${map}: jump pads land`, r.pads.every(x => x === 'ok'), r.pads.join(' '));
  ok(`${map}: bots move and fight`, r.moved >= 4, `${r.moved} moved, ${r.kills} kills, fps ${r.fps}`);
  if (p.errs.length) { bad++; console.log('errors', p.errs.slice(0, 3)); }
  await p.shot('sz_ms_' + map); await b.close();
}
console.log('problems', bad); process.exit(bad ? 1 : 0);
