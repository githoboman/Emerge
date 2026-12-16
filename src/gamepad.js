// Physical controller support via the Gamepad API: detection, odd layouts, in-game input, rumble.
// Menus are driven from padnav.js with the same normalised state.
import { navigate, resetNav } from './padnav.js';

const DEADZONE = 0.2;
const MOVE_THRESH = 0.35;
const LOOK_SPEED = 1100; // px-equivalent per second at full deflection (1.0 sens)

const prevBtns = [];
const padHeld = new Set();
let padMouseL = false;
let padMouseR = false;
let current = null;        // { id, name, kind } of the pad we are listening to
let nativeT = 0;
let seen = { hp: 100, kills: 0, shot: 0 };

// radial deadzone: small drift is ignored without making diagonals sticky
function stick(x = 0, y = 0) {
  const l = Math.hypot(x, y);
  if (!(l > DEADZONE)) return [0, 0];
  const k = Math.min(1, (l - DEADZONE) / (0.95 - DEADZONE)) / l;
  return [x * k, y * k];
}

export function describePad(id = '') {
  const s = id.toLowerCase();
  const kind = /054c|vendor: (0810|0079)|^0*(810|79)-|playstation|dualshock|dualsense|sony|ps[345]\b|wireless controller \(std|^wireless controller/.test(s) && !/xbox/.test(s) ? 'ps'
    : /057e|nintendo|joy-?con|switch|pro controller/.test(s) ? 'nintendo' : 'xbox';
  const clean = id.replace(/\((standard gamepad|std)?[^)]*\)/ig, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').replace(/\s+/g, ' ').trim();
  const name = /vendor: (0810|0079)|^0*(810|79)-/.test(s) ? 'USB gamepad' : /xbox|045e|xinput/.test(s) ? 'Xbox controller' : kind === 'ps' ? (/dualsense|0ce6/.test(s) ? 'DualSense controller' : 'PlayStation controller') : kind === 'nintendo' ? 'Nintendo controller' : (clean.slice(0, 32) || 'Controller');
  return { id, kind, name };
}

const FACE = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2'], nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR'] };
// what the HUD prints instead of keyboard keys while a pad is in use
export function padLabels(kind = 'xbox') {
  const f = FACE[kind] || FACE.xbox;
  return { jump: f[0], crouch: f[1], reload: f[2], primary: f[3], sidearm: f[3], knife: f[3], grenade: f[4], blink: f[5], aim: f[6], fire: f[7], quickknife: 'R3', use: 'D-PAD →', buy: 'D-PAD ←', map: 'D-PAD ↑', view: 'D-PAD ↓', scores: kind === 'ps' ? 'SHARE' : kind === 'nintendo' ? '−' : 'VIEW', left: 'L-STICK', right: 'L-STICK', forward: 'L-STICK', back: 'L-STICK', drop: f[3], help: 'START', back2: f[0] };
}

const val = (b) => (!b ? 0 : typeof b === 'number' ? b : Math.max(b.value || 0, b.pressed ? 1 : 0));
const trig = (a) => (a === undefined || a === 0 ? 0 : (a + 1) / 2);   // trigger axes rest at -1 (0 until first touched)

// Some cheap pads report a stick pushed into the corner until it is first moved, which would walk the player
// off on its own: an axis only counts once it has been seen near its middle.
const awake = new Map();
function rested(pad, i) {
  const a = (pad.axes || [])[i]; if (a === undefined) return 0;
  const k = pad.id + '|' + pad.index + '|' + i; if (Math.abs(a) < 0.6) awake.set(k, true);
  return awake.get(k) ? a : 0;
}
const from = (pad, vid) => new RegExp(`vendor: 0*${vid}|^0*${vid}-`, 'i').test(pad.id.trim());

// Everything below works on the W3C "standard" layout. Pads the browser could not map get translated here.
export function normalise(pad) {
  const B = (pad.buttons || []).map(val), A = pad.axes || [];
  if (pad.mapping === 'standard') return { axes: [...stick(rested(pad, 0), rested(pad, 1)), ...stick(rested(pad, 2), rested(pad, 3))], b: B };
  const b = new Array(17).fill(0);
  let rx = 2, ry = 3, map;
  if (/054c|playstation|dualshock|dualsense|wireless controller/i.test(pad.id) && !/xbox/i.test(pad.id)) {
    map = { 1: 0, 2: 1, 0: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11, 12: 16 };   // raw DualShock / DualSense order
    if (A.length >= 6) { ry = 5; b[6] = trig(A[3]); b[7] = trig(A[4]); }
  } else if (from(pad, '810')) {
    map = { 2: 0, 1: 1, 3: 2, 0: 3, 6: 4, 7: 5, 4: 6, 5: 7, 8: 8, 9: 9, 10: 10, 11: 11 };            // PS2-style "USB Gamepad" / "Twin USB": 1-4 run clockwise from the top
    rx = 5; ry = 2;
  } else if (from(pad, '79')) {
    map = { 2: 0, 1: 1, 3: 2, 0: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11 }; ry = 5;    // DragonRise "Generic USB Joystick"
  } else if (B.length <= 11 && A.length >= 6) {
    map = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 8, 7: 9, 8: 16, 9: 10, 10: 11 };                 // raw XInput: triggers are axes
    rx = 3; ry = 4; b[6] = trig(A[2]); b[7] = trig(A[5]);
  } else if (B.length >= 15 && A.length >= 6) {
    map = { 0: 0, 1: 1, 3: 2, 4: 3, 6: 4, 7: 5, 8: 6, 9: 7, 10: 8, 11: 9, 12: 16, 13: 10, 14: 11 };  // Android HID order
    b[7] = trig(A[4]); b[6] = trig(A[5]);
  } else if (A.length >= 10 && B.length >= 10) {
    map = { 1: 0, 2: 1, 0: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11 }; ry = 5;    // most other DirectInput pads (Logitech and friends)
  } else map = Object.fromEntries(B.map((_, i) => [i, i]));
  for (const i in map) b[map[i]] = Math.max(b[map[i]] || 0, B[i] || 0);
  // d-pad reported as an axis pair (6/7) or as one "hat" axis (9)
  if (A.length >= 10) { const h = A[9]; if (h >= -1.01 && h <= 1.01) { const i = Math.round((h + 1) * 3.5); if ([7, 0, 1].includes(i)) b[12] = 1; if ([1, 2, 3].includes(i)) b[15] = 1; if ([3, 4, 5].includes(i)) b[13] = 1; if ([5, 6, 7].includes(i)) b[14] = 1; } }
  else if (A.length >= 8) { if (A[7] < -0.5) b[12] = 1; if (A[7] > 0.5) b[13] = 1; if (A[6] < -0.5) b[14] = 1; if (A[6] > 0.5) b[15] = 1; }
  return { axes: [...stick(rested(pad, 0), rested(pad, 1)), ...stick(rested(pad, rx), rested(pad, ry))], b };
}

function pickPad() {
  let pads; try { pads = navigator.getGamepads && navigator.getGamepads(); } catch { return null; }
  if (!pads) return null;
  let best = null;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p || !p.connected || ((p.buttons || []).length < 4)) continue;      // headsets and wheels report as pads too
    // with several plugged in, follow the one that is being used
    const busy = p.buttons.some(b => val(b) > 0.5) ? 2 : 0, score = busy + (p.mapping === 'standard' ? 1 : 0) + (current && p.id === current.id && p.index === current.index ? 1.5 : 0);
    if (!best || score > best.score) best = { p, score };
  }
  return best && best.p;
}

function clearHeld(game) {
  if (game && game.input) {
    for (const k of padHeld) game.input.keys.delete(k);
    if (padMouseL) game.input.mouseL = false;
    if (padMouseR) game.input.mouseR = false;
  }
  padHeld.clear();
  padMouseL = false;
  padMouseR = false;
}

export const padInfo = () => current;
let active = false;
export const padActive = () => active;
function setActive(on, hooks) { if (active === on) return; active = on; document.body.classList.toggle('pad', on); if (!on) resetNav(); hooks.onActive(on, current); }

export function initGamepad(hooks) {
  // another input device takes over as soon as it is touched
  window.addEventListener('pointerdown', () => setActive(false, hooks), true);
  window.addEventListener('keydown', () => setActive(false, hooks), true);
  window.addEventListener('mousemove', (e) => { if (active && Math.hypot(e.movementX, e.movementY) > 6) setActive(false, hooks); });
}

function lost(game, hooks) {
  const was = current, used = active;
  current = null; clearHeld(game); prevBtns.length = 0;
  hooks.onConnect(null, was);
  setActive(false, hooks);
  if (game && !hooks.isTouchMode()) game.altInput = false;
  if (game && used && !hooks.isTouchMode() && !hooks.isPauseOpen() && !document.pointerLockElement) hooks.openPause();   // battery died: don't leave them standing there
}

function rumble(pad, ms, strong, weak) {
  try { const v = pad.vibrationActuator; if (v && v.playEffect) { const r = v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); if (r && r.catch) r.catch(() => { }); } } catch { }
}

export function pollGamepad(game, settings, dt, hooks) {
  const pad = pickPad();
  if (!pad) {
    if (current && !current.native) { lost(game, hooks); return; }
    // Browsers hide a controller until one of its buttons is pressed. The Android app can ask the system directly.
    if (window.EmergeNative && (nativeT -= dt) <= 0) {
      nativeT = 1.5; let n = ''; try { n = window.EmergeNative.gamepad() || ''; } catch { }
      if (n && !current) { current = { ...describePad(n), native: true }; hooks.onConnect(current); }
      else if (!n && current) lost(game, hooks);
    }
    return;
  }
  if (!current || current.native || current.id !== pad.id || current.index !== pad.index) {
    const fresh = !current || !current.native;
    current = { ...describePad(pad.id), index: pad.index };
    prevBtns.length = 0; hooks.onConnect(current, null, !fresh);
  }

  const { axes: [lx, ly, sx, sy], b: btns } = normalise(pad);
  const down = (i) => (btns[i] || 0) > 0.4;
  const edges = [];
  let any = false;
  for (let i = 0; i < Math.max(17, btns.length); i++) {
    const cur = down(i);
    edges[i] = cur && !prevBtns[i];
    prevBtns[i] = cur;
    if (cur) any = true;
  }
  const used = any || lx !== 0 || ly !== 0 || sx !== 0 || sy !== 0;
  if (used) setActive(true, hooks);
  hooks.onState(btns, [lx, ly, sx, sy]);

  // Menus: pause, the buy / loadout panel, and the lobby
  const pauseOpen = !!game && hooks.isPauseOpen();
  if (!game || pauseOpen || game.panelOpen) {
    if (game) { clearHeld(game); if (used) { game.input.lastInput = performance.now(); game.altInput = true; } }
    if (edges[9] && game) { if (pauseOpen) hooks.resume(); else game.setPanel(null); return; }
    if (active) navigate({ edges, down, lx, ly, sy, dt, game, pauseOpen, resume: hooks.resume });
    return;
  }

  if (used) {
    game.input.lastInput = performance.now();
    game.altInput = true;
  }

  // Start (9) opens pause while in-game
  if (edges[9]) {
    clearHeld(game);
    hooks.togglePause();
    return;
  }

  const inp = game.input;
  const keys = inp.keys;
  const pressed = inp.pressed;

  // Right stick look
  const padSens = settings.padSens ?? 1;
  if (sx !== 0 || sy !== 0) {
    inp.direct = true;
    inp.dx += sx * Math.abs(sx) * LOOK_SPEED * dt * padSens;
    inp.dy += sy * Math.abs(sy) * LOOK_SPEED * dt * padSens;
  }

  // Triggers: RT (7) = fire, LT (6) = ADS
  if (down(7)) {
    if (!padMouseL) inp.clickL = true;
    inp.direct = true;
    inp.mouseL = true;
    padMouseL = true;
  } else if (padMouseL) {
    inp.mouseL = false;
    padMouseL = false;
  }
  if (down(6)) {
    inp.mouseR = true;
    padMouseR = true;
  } else if (padMouseR) {
    inp.mouseR = false;
    padMouseR = false;
  }

  // Y (3): cycle weapon
  if (edges[3]) {
    inp.wheelDir = 1;
    pressed.add('wheel');
  }

  // Held + edge digital inputs (left stick + buttons)
  const want = new Set();
  if (ly < -MOVE_THRESH) want.add('KeyW');
  if (ly > MOVE_THRESH) want.add('KeyS');
  if (lx < -MOVE_THRESH) want.add('KeyA');
  if (lx > MOVE_THRESH) want.add('KeyD');

  const mapBtn = [
    [0, 'Space'],      // A: jump / double jump
    [1, 'ShiftLeft'],  // B: crouch / slide
    [2, 'KeyR'],       // X: reload
    [4, 'KeyG'],       // LB: grenade
    [5, 'KeyQ'],       // RB: blink
    [10, 'ShiftLeft'], // L3: crouch / slide
    [11, 'KeyV'],      // R3: quick knife
    [12, 'KeyM'],      // D-pad up: big map
    [14, 'KeyB'],      // D-pad left: loadout / buy menu
    [13, 'KeyT'],      // D-pad down: first / third person
    [15, 'KeyF'],      // D-pad right: use / zipline / plant / defuse
    [8, 'Tab'],        // View/Back: scoreboard
  ];

  for (const [idx, code] of mapBtn) {
    if (down(idx)) want.add(code);
    if (edges[idx]) pressed.add(code);
  }
  if (game.local.afk && edges[0]) pressed.add('Enter');

  for (const k of padHeld) {
    if (!want.has(k)) {
      padHeld.delete(k);
      keys.delete(k);
    }
  }
  for (const k of want) {
    if (!padHeld.has(k)) {
      padHeld.add(k);
      keys.add(k);
    }
  }

  // feel it: a tick per shot, a thump when hit, a buzz on a kill
  if (active) {
    const L = game.local;
    if (L.hp < seen.hp - 4) rumble(pad, 160, 0.7, 0.4);
    else if (L.kills > seen.kills) rumble(pad, 220, 0.3, 0.9);
    else if (L.lastShotT && L.lastShotT !== seen.shot) rumble(pad, 45, 0.18, 0.28);
    seen = { hp: L.hp, kills: L.kills, shot: L.lastShotT };
  }
}
