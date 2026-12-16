// Opening story: plays, can be skipped, hands over to the menu, shown once.   node test/story.mjs [w h]
import { open, sleep } from './_shot.mjs';
const [w, h] = [+process.argv[2] || 1280, +process.argv[3] || 720], { b, p } = await open('test&story', w, h); let bad = 0, n = 0;
const ok = (s, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', s, x); }, T = () => p.evaluate(() => +document.getElementById('story').dataset.t || 0), from = Date.now();
for (const at of [2, 4, 6.2, 9.5, 11.6, 13.6, 16.5, 18.2, 22.6]) { while (await T() < at && Date.now() - from < 70000) await sleep(40); await p.shot('sz_st' + n++); }
console.log('played', await T(), 's in', (Date.now() - from) / 1000, 's');
ok('ends on the title', await p.evaluate(() => document.getElementById('story').classList.contains('end')));
await p.evaluate(() => document.getElementById('story-go').click()); await sleep(1500);
ok('hands over to the menu', await p.evaluate(() => document.getElementById('story').hidden && document.getElementById('preview').clientWidth > 0));
await p.evaluate(() => { document.querySelector('.tab[data-tab="settings"]').click(); document.getElementById('story-again').click(); }); await sleep(1200); ok('replays from Settings', await p.evaluate(() => !document.getElementById('story').hidden));
await p.keyboard.press('Escape'); await sleep(900); ok('Esc skips', await p.evaluate(() => document.getElementById('story').hidden));
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 4)); await b.close(); process.exit(bad ? 1 : 0);
