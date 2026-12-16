// Opens every screen at many sizes and reports anything cut off, hidden behind something else or scrolling sideways.   node test/sizes.mjs [names]
import { open, sleep } from './_shot.mjs';
const want = process.argv.slice(2), T = true;
const SIZES = [['phone568', 568, 320, T], ['phone667', 667, 375, T], ['phone740', 740, 360, T], ['phone844', 844, 390, T], ['phone932', 932, 430, T], ['tabletP', 768, 1024, T, T], ['tabletL', 1024, 768, T], ['ipadProL', 1366, 1024, T], ['small', 960, 600], ['laptop', 1280, 720], ['laptop2', 1366, 768], ['hd', 1920, 1080], ['ultra', 2560, 1080], ['qhd', 2560, 1440], ['window', 720, 900]];
const { b, p } = await open('test&nopreview', 1280, 720); let bad = 0;
const audit = (ids, inside) => p.evaluate((ids, inside) => {
  const W = innerWidth, H = innerHeight, vis = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const out = []; if (document.documentElement.scrollWidth > W + 1) out.push('page scrolls sideways by ' + (document.documentElement.scrollWidth - W));
  if (inside) { for (const e of document.querySelectorAll(inside)) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); let cl = null; for (let x = e.parentElement; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX + getComputedStyle(x).overflowY)) { cl = x; break; } const tabs = e.closest('.tab-bar'); if ((r.left < -1 || r.right > W + 1) && !tabs) out.push(`cut off: ${e.id || e.className || e.tagName} "${e.textContent.trim().slice(0, 18)}" ${Math.round(r.left)}..${Math.round(r.right)}/${W}`); if (e.matches('button') && e.scrollWidth > e.clientWidth + 2 && e.textContent.trim()) out.push(`text too wide: "${e.textContent.trim().slice(0, 22)}"`); if (!cl && getComputedStyle(document.documentElement).overflowY === 'hidden' && (r.bottom > H + 1 || r.top < -1)) out.push(`off screen: ${e.id || e.className}`); } }
  const bs = []; for (const q of ids || []) for (const e of document.querySelectorAll(q)) if (vis(e)) { const r = e.getBoundingClientRect(); bs.push([e.id || e.dataset.act || q, r]); if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`off screen: ${bs.at(-1)[0]} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i][1], c = bs[j][1], x = Math.min(a.right, c.right) - Math.max(a.left, c.left), y = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (x > 3 && y > 3) out.push(`overlap: ${bs[i][0]} + ${bs[j][0]} (${Math.round(x)}x${Math.round(y)})`); }
  return [...new Set(out)].slice(0, 14);
}, ids, inside);
for (const [name, w, h, touch, portrait] of SIZES) {
  if (want.length && !want.includes(name)) continue;
  await p.emulate({ viewport: { width: w, height: h, isMobile: !!touch, hasTouch: !!touch, deviceScaleFactor: 1, isLandscape: w > h }, userAgent: touch ? 'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36' : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36' });
  await p.goto('http://localhost:8123/index.html?test&nopreview', { waitUntil: 'domcontentloaded' }); await sleep(1300);
  const say = async (k, r) => { if (r.length) { bad += r.length; console.log(name, k, '\n   ' + r.join('\n   ')); } await p.shot(`sz_${name}_${k}`); };
  if (portrait) { await say('turn', []); continue; }
  for (const t of ['play', 'armory', 'gno', 'controls', 'settings']) { await p.evaluate((t) => document.querySelector(`.tab[data-tab="${t}"]`).click(), t); await sleep(250); await say(t, await audit(t === 'play' ? ['.hero-side', '.launch-dock', '.topbar'] : null, '#menu button, #menu input, #menu select, #menu label')); }
  await p.evaluate(async () => { document.querySelector('.tab[data-tab="play"]').click(); document.querySelector('#mode-seg [data-m="zones"]').click(); document.getElementById('bots').value = 5; await window.__start('offline'); window.__hoptown.game.forceInput = true; }); await sleep(2600);
  await say('hud', await audit(['#match', '#minimap', '#zonebar', '#vitals', '#abilities', '#weapon', '.t-topbar', '.t-btns [data-act]', '#crosshair']));
  await p.evaluate(() => window.__hoptown.game.setPanel('loadout')); await sleep(300); await say('loadout', await audit(null, '#panel button, #panel .card, #panel h3')); await p.evaluate(() => window.__hoptown.game.setPanel(null));
  await p.evaluate(() => { const x = document.getElementById('pause'); x.style.display = 'flex'; }); await sleep(300); await say('pause', await audit(null, '#pause button, #pause input, #pause label'));
}
console.log('problems', bad, p.errs.filter(e => !/favicon|Audio|Failed to load/.test(e)).slice(0, 3)); await b.close(); process.exit();
