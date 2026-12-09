// Physical controller support via the standard Gamepad API.

const DEADZONE = 0.25;
const MOVE_THRESH = 0.35;
const LOOK_SPEED = 1100; // px-equivalent per second at full deflection (1.0 sens)

const prevBtns = [];
const padHeld = new Set();
let padMouseL = false;
let padMouseR = false;
let lastPadActive = false;

function dz(v, d = DEADZONE) {
  const a = Math.abs(v);
  if (a <= d) return 0;
  return Math.sign(v) * Math.min(1, (a - d) / (1 - d));
}

function pickPad() {
  if (!navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  if (!pads) return null;
  let fallback = null;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p || !p.connected) continue;
    if (p.mapping === 'standard') return p;
    if (!fallback) fallback = p;
  }
  return fallback;
}

function btnDown(pad, i) {
  const b = pad.buttons && pad.buttons[i];
  return !!(b && (b.pressed || b.value > 0.5));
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

export function initGamepad(hooks) {
  window.addEventListener('gamepadconnected', () => {
    const g = hooks.getGame();
    if (g && g.hud) g.hud.feedText('Controller connected', '#ffd60a');
  });
  window.addEventListener('gamepaddisconnected', () => {
    const g = hooks.getGame();
    clearHeld(g);
    prevBtns.length = 0;
    lastPadActive = false;
    if (g && !hooks.isTouchMode()) g.altInput = false;
  });
}

export function pollGamepad(game, settings, dt, hooks) {
  const pad = pickPad();
  if (!pad) {
    if (lastPadActive) {
      clearHeld(game);
      prevBtns.length = 0;
      lastPadActive = false;
      if (game && !hooks.isTouchMode()) game.altInput = false;
    }
    return;
  }

  const btns = pad.buttons || [];
  const edges = [];
  let anyBtn = false;
  for (let i = 0; i < btns.length; i++) {
    const cur = btnDown(pad, i);
    const prev = !!prevBtns[i];
    edges[i] = cur && !prev;
    prevBtns[i] = cur;
    if (cur) anyBtn = true;
  }

  const lx = dz(pad.axes?.[0] || 0);
  const ly = dz(pad.axes?.[1] || 0);
  const sx = dz(pad.axes?.[2] || 0);
  const sy = dz(pad.axes?.[3] || 0);
  const active = anyBtn || lx !== 0 || ly !== 0 || sx !== 0 || sy !== 0;

  // Menu mode when no game is running
  if (!game) {
    const menuEl = document.getElementById('menu');
    if (menuEl && menuEl.style.display !== 'none' && (edges[9] || edges[0])) {
      document.getElementById('play-bots')?.click();
    }
    return;
  }

  if (active) {
    game.input.lastInput = performance.now();
    game.altInput = true;
    lastPadActive = true;
  }

  const pauseOpen = hooks.isPauseOpen();
  if (pauseOpen) {
    clearHeld(game);
    if (edges[9] || edges[1]) {
      hooks.resume();
    }
    return;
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
    inp.dx += sx * Math.abs(sx) * LOOK_SPEED * dt * padSens;
    inp.dy += sy * Math.abs(sy) * LOOK_SPEED * dt * padSens;
  }

  // Triggers: RT (7) = fire, LT (6) = ADS
  const rt = !!(btns[7] && (btns[7].value > 0.5 || btns[7].pressed));
  if (rt) {
    if (!padMouseL) inp.clickL = true;
    inp.mouseL = true;
    padMouseL = true;
  } else if (padMouseL) {
    inp.mouseL = false;
    padMouseL = false;
  }

  const lt = !!(btns[6] && (btns[6].value > 0.5 || btns[6].pressed));
  if (lt) {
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
    [12, 'Digit1'],    // D-pad up: primary
    [14, 'Digit2'],    // D-pad left: sidearm
    [13, 'Digit3'],    // D-pad down: knife
    [15, 'KeyF'],      // D-pad right: use / plant / defuse
    [8, 'Tab'],        // View/Back: scoreboard
  ];

  for (const [idx, code] of mapBtn) {
    if (btnDown(pad, idx)) want.add(code);
    if (edges[idx]) pressed.add(code);
  }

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
}
