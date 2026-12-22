// The Christmas look: menu, in-game HUD, phone.   node test/xmasui.mjs
import { open, sleep } from './_shot.mjs';
for (const [w, h, tag] of [[1280, 720, ''], [844, 390, '-phone']]) {
  const { b, p } = await open('test&xmas' + (tag ? '&device=phone' : ''), w, h);
  await sleep(2500); await p.shot('xmas-menu' + tag);
  await p.evaluate(async () => { document.getElementById('bots').value = 5; await window.__start('offline'); });
  await sleep(2500); await p.shot('xmas-game' + tag);
  console.log(tag || 'desktop', p.errs.length ? p.errs.join('\n') : 'no errors');
  await b.close();
}
