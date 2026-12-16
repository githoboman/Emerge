// Menu pages never scroll. Long lists (leaderboards, clans, wagers) turn pages instead, and a page that is still
// too tall for a very small screen is scaled down to fit.
const LISTS = ['lb-body', 'lb-matches', 'clans-body', 'wg-body', 'tr-body'];
const bars = new Map();

function page(el) {
  let bar = bars.get(el);
  if (!bar) {
    bar = document.createElement('div'); bar.className = 'pager'; bar.hidden = true;
    bar.innerHTML = '<button type="button" aria-label="Previous page">‹</button><span></span><button type="button" aria-label="Next page">›</button>';
    el.after(bar); bars.set(el, bar); bar.at = 0;
    const [a, b] = bar.querySelectorAll('button');
    a.onclick = () => { bar.at--; page(el); }; b.onclick = () => { bar.at++; page(el); };
  }
  const kids = [...el.children].filter(k => !k.hidden); for (const k of kids) k.classList.remove('off-page');
  if (!el.offsetParent) return;
  bar.hidden = true;
  if (el.scrollHeight <= el.clientHeight + 2 || kids.length < 2) { bar.at = 0; return; }
  bar.hidden = false;
  // fill pages with as many whole rows as fit
  const H = el.clientHeight, pages = [[]], top = (k) => k.offsetTop;
  let start = top(kids[0]);
  for (const k of kids) { if (pages.at(-1).length && top(k) + k.offsetHeight - start > H + 1) { pages.push([]); start = top(k); } pages.at(-1).push(k); }
  bar.at = Math.max(0, Math.min(pages.length - 1, bar.at));
  for (const k of kids) k.classList.toggle('off-page', !pages[bar.at].includes(k));
  const [a, b] = bar.querySelectorAll('button'); a.disabled = bar.at === 0; b.disabled = bar.at === pages.length - 1;
  bar.querySelector('span').textContent = `${bar.at + 1} of ${pages.length}`;
}

// scale an element so its content fits the room it has; the room itself stays the same size on screen
function shrink(el, room) {
  const s = el.style;
  if (!room) { s.zoom = s.maxHeight = s.width = s.maxWidth = ''; return; }
  const avail = Math.min(room.height, document.documentElement.clientHeight - Math.max(0, room.top) - 8);
  const fits = () => el.scrollHeight <= el.clientHeight + 1; if (fits() && room.height <= avail + 1) return;
  const at = (z) => { s.zoom = z; s.boxSizing = 'border-box'; s.maxHeight = avail / z + 'px'; s.width = s.maxWidth = room.width / z + 'px'; return fits(); };
  let hi = parseFloat(getComputedStyle(el).zoom) || 1, lo = 0.45;      // the largest scale that fits
  for (let i = 0; i < 7; i++) { const z = (lo + hi) / 2; if (at(z)) lo = z; else hi = z; }
  at(lo);
}

export function fitPages() {
  const body = document.querySelector('.tab-body.on'); if (!body || !body.offsetParent) return;
  shrink(body, null);
  for (const id of LISTS) { const el = document.getElementById(id); if (el) page(el); }
  shrink(body, body.getBoundingClientRect());
}
// the pause menu follows the same rule
const pause = document.getElementById('pause'), card = pause && pause.querySelector('.pause-card');
function fitPause() {
  if (!card || !card.offsetParent && !card.getClientRects().length) return;
  shrink(card, null); shrink(card, card.getBoundingClientRect());
}
let t = 0;
const run = () => { fitPages(); fitPause(); mo.takeRecords(); };
const soon = () => { clearTimeout(t); t = setTimeout(run, 60); };
window.addEventListener('resize', soon);
// the lists fill in later, and the Gno.land panes switch by class
const mo = new MutationObserver(soon);
const gno = document.getElementById('tab-gno'); if (gno) { gno.addEventListener('click', soon); mo.observe(gno, { childList: true, subtree: true }); }
if (pause) { mo.observe(pause, { attributes: true, attributeFilter: ['style'] }); mo.observe(card, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); }
if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
