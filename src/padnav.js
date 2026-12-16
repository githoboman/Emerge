// Drives the DOM menus with a controller: the d-pad or left stick moves a highlight to the nearest control,
// A presses it, B goes back, the bumpers switch tabs and left / right nudge sliders.
const $ = (id) => document.getElementById(id);
const SEL = 'button:not([disabled]), input, select, a[href], .gp-item:not(.gp-off)';
let cur = null, held = '', repeat = 0, rootWas = null;

const shown = (e) => { if (!e || !e.isConnected || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; };
export function resetNav() { if (cur) cur.classList.remove('padfocus'); cur = null; held = ''; }
function focus(e) {
  if (cur) cur.classList.remove('padfocus');
  cur = e; if (!e) return;
  e.classList.add('padfocus');
  e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function rootFor(game, pauseOpen) {
  const st = $('story'); if (!game && st && !st.hidden) return st;
  const pk = $('picker'); if (!game && pk && !pk.hidden) return pk;
  const base = pauseOpen ? $('pause') : game ? $('panel') : $('menu');
  const pop = base && [...base.querySelectorAll('.gpop')].find(p => !p.hidden && shown(p));
  return pop || base;
}
const firstOf = (root) => ['.modecard.on', '#resume', '.play-pane.on .go', '.gp-item.gp-on', '.gp-item', '.lo-tile.on', 'button:not(.tab)', 'input'].map(s => [...root.querySelectorAll(s)].find(shown)).find(Boolean);

function move(root, dir) {
  const list = [...root.querySelectorAll(SEL)].filter(e => e !== cur && shown(e));
  const a = cur.getBoundingClientRect(), dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  let best = null, bd = Infinity;
  for (const e of list) {
    const r = e.getBoundingClientRect();
    // distance between the facing edges, plus how far out of line the two boxes are
    const gap = dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : (dy > 0 ? r.top - a.bottom : a.top - r.bottom);
    if (gap < -Math.min(dx ? r.width : r.height, dx ? a.width : a.height) * 0.5) continue;
    const off = dx ? Math.max(0, Math.max(a.top, r.top) - Math.min(a.bottom, r.bottom)) : Math.max(0, Math.max(a.left, r.left) - Math.min(a.right, r.right));
    const mid = dx ? Math.abs(r.top + r.height / 2 - a.top - a.height / 2) : Math.abs(r.left + r.width / 2 - a.left - a.width / 2);
    const d = Math.max(0, gap) + off * 3 + mid * 0.15;
    if (d < bd) { bd = d; best = e; }
  }
  if (best) focus(best);
}
function nudge(e, d) {
  if (e.tagName === 'SELECT') { e.selectedIndex = (e.selectedIndex + d + e.options.length) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
  const step = Math.max(+e.step || 1, (e.max - e.min) / 20);
  e.value = Math.max(+e.min, Math.min(+e.max, +e.value + d * step));
  e.dispatchEvent(new Event('input', { bubbles: true }));
}
function back(root, game, pauseOpen, resume) {
  if (root.id === 'story') { $('story-skip').click(); return; }
  if (root.id === 'picker') { $('picker-x').click(); return; }
  if (root.classList.contains('gpop')) { const x = root.querySelector('[data-close]'); if (x) x.click(); return; }
  if (pauseOpen) { resume(); return; }
  if (game) { game.setPanel(null); return; }
  const play = document.querySelector('.tab[data-tab="play"]'); if (play && !play.classList.contains('on')) play.click();
}

export function navigate({ edges, down, lx, ly, sy, dt, game, pauseOpen, resume }) {
  const root = rootFor(game, pauseOpen); if (!root) return;
  if (root !== rootWas || !shown(cur) || !root.contains(cur)) {
    // the panel re-renders itself: keep the highlight on the same item
    const i = cur && cur.dataset && cur.dataset.i, same = root === rootWas && i !== undefined && root.querySelector(`.gp-item[data-i="${i}"]`);
    rootWas = root; focus(same || firstOf(root));
  } else if (!cur.classList.contains('padfocus')) cur.classList.add('padfocus');
  if (!cur) return;
  if (edges[1]) { back(root, game, pauseOpen, resume); return; }
  if ((edges[4] || edges[5]) && !game && root.id === 'menu') {
    const tabs = [...document.querySelectorAll('.tab')].filter(shown), i = tabs.findIndex(t => t.classList.contains('on'));
    tabs[(i + (edges[5] ? 1 : tabs.length - 1)) % tabs.length].click(); focus(firstOf(document.querySelector('.tab-body.on') || root)); return;
  }
  if (edges[9] && !game && root.id === 'menu') { const go = [...document.querySelectorAll('.play-pane.on .go')].find(shown); if (go) { go.click(); return; } }
  if (edges[0]) {
    if (cur.tagName === 'SELECT') nudge(cur, 1);
    else if (cur.matches('input:not([type=range]):not([type=checkbox])')) { if (document.activeElement === cur) cur.blur(); else cur.focus(); }
    else if (cur.type !== 'range') cur.click();
    return;
  }
  if (Math.abs(sy) > 0.3) { let s = cur.parentElement; while (s && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; if (s) s.scrollTop += sy * 900 * dt; }
  const dir = down(12) || ly < -0.55 ? 'up' : down(13) || ly > 0.55 ? 'down' : down(14) || lx < -0.55 ? 'left' : down(15) || lx > 0.55 ? 'right' : '';
  repeat -= dt;
  if (!dir) { held = ''; return; }
  if (dir === held && repeat > 0) return;
  repeat = dir === held ? 0.11 : 0.36; held = dir;
  if ((cur.type === 'range' || cur.tagName === 'SELECT') && (dir === 'left' || dir === 'right')) nudge(cur, dir === 'left' ? -1 : 1);
  else move(root, dir);
}
