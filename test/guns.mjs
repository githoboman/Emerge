// Contact sheet of every gun (hip, aim, firing) and numbers for the special ones.   node test/guns.mjs
import { open, sleep } from './_shot.mjs';
const { b, p } = await open('test&nopreview', 640, 360); await sleep(900);
await p.setViewport({ width: 1280, height: 720 }); await p.evaluate(() => document.querySelector('.tab[data-tab="armory"]').click()); await sleep(2500); await p.shot('sz_armory');
if (process.argv[2] === 'menu') { await p.setViewport({ width: 780, height: 360 }); await sleep(400); await p.shot('sz_armoryP'); console.log(p.errs.slice(0, 4)); await b.close(); process.exit(); }
await p.setViewport({ width: 640, height: 360 });
await p.evaluate(async () => { document.querySelector('#mode-seg [data-m="ffa"]').click(); document.querySelector('#map-sel [data-map="garden"]').click(); document.getElementById('bots').value = 0; await window.__start('offline'); window.__hoptown.game.forceInput = true; });
await sleep(4500);
const ids = ['rifle', 'smg', 'shotgun', 'sniper', 'volt', 'lmg', 'rail', 'pistol', 'hcannon', 'firefly'];
for (const id of ids) {
  await p.evaluate((id) => { const g = window.__hoptown.game, L = g.local; const pr = g.constructor; L.loadout = { primary: id, secondary: id }; L.weapon = id; g.vm.setWeapon(id, true); g.input.mouseR = false; g.hud.setSlots(g.ownedWeapons(L)); }, id);
  await sleep(350); await p.shot('sz_gun_' + id);
  await p.evaluate(() => { const g = window.__hoptown.game; g.input.mouseR = true; }); await sleep(500); await p.shot('sz_ads_' + id);
  await p.evaluate(() => { const g = window.__hoptown.game; g.input.mouseR = false; }); await sleep(250); await p.evaluate(() => { const g = window.__hoptown.game; g.input.mouseL = true; g.input.clickL = true; }); await sleep(90); await p.shot('sz_fire_' + id); await p.evaluate(() => { window.__hoptown.game.input.mouseL = false; });
}
console.log(p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit();
