// Lets phone players size and move every on-screen button. Offsets are kept as a share of the screen, so a layout
// made on one phone still makes sense on another.
const $ = (id) => document.getElementById(id);
const NAMES = { pause: 'Pause', scores: 'Scores', map: 'Map', buy: 'Buy', view: 'View', use: 'Use', blink: 'Blink', nade: 'Nade', swap: 'Swap', aim: 'Aim', reload: 'Reload', crouch: 'Slide', fire: 'Fire', jump: 'Jump' };
const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

export function createTouchLayout({ store, onClose }) {
  const root = $('touch'), btns = [...root.querySelectorAll('[data-act]')], groups = [root.querySelector('.t-btns'), root.querySelector('.t-topbar')];
  const raw = store.get('touchLay', null) || {}, lay = { all: num(raw.all, 0.7, 1.4, 1), joy: num(raw.joy, 0.7, 1.6, 1), alpha: num(raw.alpha, 0.3, 1, 1), b: {} };
  for (const k in NAMES) { const r = raw.b && raw.b[k]; if (r) lay.b[k] = { x: num(r.x, -1, 1, 0), y: num(r.y, -1, 1, 0), s: num(r.s, 0.6, 2, 1) }; }
  const save = () => store.set('touchLay', lay);
  const zoomOf = (el) => parseFloat((el.closest('.t-btns') ? groups[0] : groups[1]).style.zoom) || 1;

  function place(el) {
    const L = lay.b[el.dataset.act], z = zoomOf(el); el.style.scale = L && L.s !== 1 ? L.s : ''; el.style.translate = '';
    if (!L) return;
    const W = innerWidth, H = innerHeight, x = L.x * W, y = L.y * H;
    el.style.translate = `${x / z}px ${y / z}px`;
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const dx = Math.max(4 - r.left, Math.min(0, W - 4 - r.right)), dy = Math.max(4 - r.top, Math.min(0, H - 4 - r.bottom));   // never off the screen
    if (dx || dy) el.style.translate = `${(x + dx) / z}px ${(y + dy) / z}px`;
  }
  function apply() {
    groups[0].style.zoom = lay.all; groups[1].style.zoom = Math.min(1.15, lay.all); root.style.setProperty('--t-alpha', lay.alpha); root.style.setProperty('--joy', lay.joy);
    for (const el of btns) place(el);
  }
  window.addEventListener('resize', () => setTimeout(apply, 60));

  // ---------------------------------------------------------------- editor
  const ed = $('touch-editor'), ptr = new Map(); let open = false, sel = null, joyT = 0, pinch = null;
  const get = (el) => lay.b[el.dataset.act] || (lay.b[el.dataset.act] = { x: 0, y: 0, s: 1 });
  function paint() {
    btns.forEach(b => b.classList.toggle('te-sel', b === sel));
    $('te-name').textContent = sel ? NAMES[sel.dataset.act] : 'Tap a button'; $('te-one').disabled = !sel; $('te-one').value = sel ? (lay.b[sel.dataset.act] || { s: 1 }).s : 1;
    $('te-all').value = lay.all; $('te-joy').value = lay.joy; $('te-alpha').value = lay.alpha;
  }
  const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  root.addEventListener('pointerdown', (e) => {
    if (!open) return; e.preventDefault(); e.stopPropagation();
    ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2 && sel) { pinch = { d: spread(), s: get(sel).s }; return; }
    sel = e.target.closest('[data-act]'); paint();
  }, true);
  window.addEventListener('pointermove', (e) => {
    const was = open && ptr.get(e.pointerId); if (!was || !sel) return; const L = get(sel);
    ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptr.size > 1) { L.s = num(pinch.s * spread() / pinch.d, 0.6, 2, 1); place(sel); paint(); return; }
    const r = sel.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    L.x += Math.max(4 - r.left, Math.min(W - 4 - r.right, e.clientX - was[0])) / W; L.y += Math.max(4 - r.top, Math.min(H - 4 - r.bottom, e.clientY - was[1])) / H; place(sel);
  });
  const up = (e) => { if (!ptr.delete(e.pointerId)) return; if (ptr.size < 2) pinch = null; if (!ptr.size) save(); };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  $('te-one').oninput = (e) => { if (sel) { get(sel).s = +e.target.value; place(sel); save(); } };
  $('te-all').oninput = (e) => { lay.all = +e.target.value; apply(); save(); };
  $('te-alpha').oninput = (e) => { lay.alpha = +e.target.value; apply(); save(); };
  $('te-joy').oninput = (e) => {
    lay.joy = +e.target.value; apply(); save();
    const j = $('t-joy'); j.style.left = innerWidth * 0.5 + 'px'; j.style.top = innerHeight * 0.64 + 'px'; j.classList.add('on'); clearTimeout(joyT); joyT = setTimeout(() => j.classList.remove('on'), 1400);
  };
  // the card itself can be pulled out of the way by its title
  const card = ed.querySelector('.te-card'), head = ed.querySelector('.te-top'); let grab = null;
  head.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const r = card.getBoundingClientRect(); grab = [e.clientX - r.left, e.clientY - r.top]; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', (e) => {
    if (!grab) return; const r = card.getBoundingClientRect();
    card.style.transform = 'none'; card.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX - grab[0])) + 'px'; card.style.top = Math.max(4, Math.min(innerHeight - r.height - 4, e.clientY - grab[1])) + 'px';
  });
  for (const t of ['pointerup', 'pointercancel']) head.addEventListener(t, () => { grab = null; });
  $('te-reset').onclick = () => { lay.all = lay.joy = lay.alpha = 1; lay.b = {}; sel = null; apply(); save(); paint(); };
  $('te-done').onclick = () => show(false);
  function show(on) {
    open = on; ed.hidden = !on; document.body.classList.toggle('touchedit', on); ptr.clear(); pinch = null; sel = null; paint(); apply();
    if (!on) { $('t-joy').classList.remove('on'); save(); if (onClose) onClose(); }
  }
  apply();
  return { apply, open: () => show(true), get isOpen() { return open; }, joy: () => lay.joy, layout: lay };
}
