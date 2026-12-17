// The gno.land page on phone screens: each sub-tab, how much it had to shrink, and whether anything spills.
// node test/gnophone.mjs   (pictures go to $OUT/sz_gno_<w>_<sub>.jpg)
import { open, sleep } from './_shot.mjs';
const sizes = [[780, 360], [915, 412], [640, 360]];
const { b, p } = await open('test&nopreview', 780, 360); let bad = 0;
for (const [w, h] of sizes) {
  await p.emulate({ viewport: { width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' });
  await p.evaluate(() => localStorage.setItem('emerge.story', '1')); await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1800);
  await p.evaluate(() => document.querySelector('.tab[data-tab="gno"]').click()); await sleep(400);
  for (const sub of ['wallet', 'profile', 'clans', 'board', 'trophies', 'wagers']) {
    await p.evaluate((s) => document.querySelector(`.gno-subtab[data-gsub="${s}"]`).click(), sub); await sleep(350);
    const r = await p.evaluate(() => {
      const t = document.getElementById('tab-gno'), z = +(t.style.zoom || 1), cs = getComputedStyle(t);
      const pane = t.querySelector('.gno-pane.on'), fs = pane ? parseFloat(getComputedStyle(pane.querySelector('button, input, .lbl') || pane).fontSize) * z : 0;
      return { zoom: +z.toFixed(2), font: +fs.toFixed(1), spill: t.scrollHeight > t.clientHeight + 2, docScroll: document.documentElement.scrollHeight > innerHeight + 2, ov: cs.overflowY };
    });
    const small = r.font < 10.5 || r.zoom < 0.8;
    if (small || r.spill || r.docScroll) bad++;
    console.log(small || r.spill || r.docScroll ? 'BAD ' : 'ok  ', w + 'x' + h, sub, JSON.stringify(r));
    await p.screenshot({ path: `${process.env.OUT}/sz_gno_${w}_${sub}.jpg`, type: 'jpeg', quality: 70 });
  }
}
console.log('problems', bad); await b.close(); process.exit(bad ? 1 : 0);
