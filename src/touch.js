// On-screen multi-touch controls for mobile / tablet play.
import { dressTouchButtons } from './touchicons.js';

const JOY_SIZE = 60;
const JOY_THRESH = 0.3;
const LOOK_SCALE = 1.6;

const BTN_KEYS = {
  jump: 'Space',
  crouch: 'ShiftLeft',
  reload: 'KeyR',
  nade: 'KeyG',
  blink: 'KeyQ',
  use: 'KeyF',
  scores: 'Tab',
  map: 'KeyM',
  buy: 'KeyB',
  view: 'KeyT',
};

export function createTouchController(hooks) {
  const overlay = document.getElementById('touch');
  const joyEl = document.getElementById('t-joy');
  const knobEl = document.getElementById('t-knob');
  dressTouchButtons(overlay);
  const aimBtn = overlay.querySelector('[data-act="aim"]');

  const pointers = new Map(); // pointerId -> state
  const joyHeld = new Set();
  const keyHeld = new Set();
  let joyId = null;
  let joyX = 0;
  let joyY = 0;
  let fireCount = 0;
  let aimOn = false;

  // The stick is analog: any direction, and a light push walks. (It used to press W/A/S/D, which only
  // allowed eight directions and felt stiff.)
  function updateJoyKeys(nx, ny) {
    const g = hooks.getGame();
    if (!g) return;
    g.input.touchStick = Math.hypot(nx, ny) > 0.12 ? [nx, ny] : null;
  }

  function reset(clearAim = true) {
    const g = hooks.getGame();
    for (const st of pointers.values()) {
      if (st.el) st.el.classList.remove('on-press');
    }
    pointers.clear();
    if (g && g.input) {
      g.input.touchStick = null;
      for (const k of joyHeld) g.input.keys.delete(k);
      for (const k of keyHeld) g.input.keys.delete(k);
      g.input.mouseL = false;
      if (clearAim) g.input.mouseR = false;
    }
    joyHeld.clear();
    keyHeld.clear();
    joyId = null;
    fireCount = 0;
    if (clearAim) {
      aimOn = false;
      if (aimBtn) aimBtn.classList.remove('on');
    }
    if (joyEl) joyEl.classList.remove('on');
    if (knobEl) knobEl.style.transform = 'translate(0px, 0px)';
  }

  overlay.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || document.body.classList.contains('touchedit')) return;
    const g = hooks.getGame();
    if (!g || !hooks.isTouchMode() || hooks.isPauseOpen()) return;
    g.input.direct = true;
    e.preventDefault();
    g.input.lastInput = performance.now();

    const btn = e.target.closest('[data-act]');
    if (btn) {
      const act = btn.dataset.act;
      if (act === 'pause') {
        reset(true);
        hooks.openPause();
        return;
      }
      if (act === 'aim') {
        aimOn = !aimOn;
        g.input.mouseR = aimOn;
        btn.classList.toggle('on', aimOn);
        return;
      }
      if (act === 'swap') {
        g.input.wheelDir = 1;
        g.input.pressed.add('wheel');
        btn.classList.add('on-press');
        pointers.set(e.pointerId, { kind: 'tap', el: btn });
        return;
      }
      if (act === 'fire') {
        fireCount++;
        g.input.mouseL = true;
        g.input.clickL = true;
        btn.classList.add('on-press');
        pointers.set(e.pointerId, { kind: 'fire', lastX: e.clientX, lastY: e.clientY, el: btn });
        return;
      }
      const code = BTN_KEYS[act];
      if (code) {
        g.input.pressed.add(code);
        g.input.keys.add(code);
        keyHeld.add(code);
        btn.classList.add('on-press');
        pointers.set(e.pointerId, { kind: 'key', code, el: btn });
        return;
      }
      return;
    }

    if (e.clientX <= window.innerWidth * 0.4 && joyId === null) {
      joyId = e.pointerId;
      joyX = e.clientX;
      joyY = e.clientY;
      if (joyEl) {
        joyEl.style.left = joyX + 'px';
        joyEl.style.top = joyY + 'px';
        joyEl.classList.add('on');
      }
      if (knobEl) knobEl.style.transform = 'translate(0px, 0px)';
      pointers.set(e.pointerId, { kind: 'joy' });
    } else {
      pointers.set(e.pointerId, { kind: 'look', lastX: e.clientX, lastY: e.clientY });
    }
  }, { passive: false });

  window.addEventListener('pointermove', (e) => {
    const st = pointers.get(e.pointerId);
    if (!st) return;
    const g = hooks.getGame();
    if (!g || hooks.isPauseOpen()) return;
    e.preventDefault();
    g.input.lastInput = performance.now();

    if (st.kind === 'joy') {
      let dx = e.clientX - joyX;
      let dy = e.clientY - joyY;
      const dist = Math.hypot(dx, dy), JOY_RADIUS = JOY_SIZE * hooks.joySize();
      if (dist > JOY_RADIUS) {
        // the base follows a thumb that slides past the ring, so you never lose the stick mid-fight
        const over = dist - JOY_RADIUS; joyX += dx / dist * over; joyY += dy / dist * over;
        if (joyEl) { joyEl.style.left = joyX + 'px'; joyEl.style.top = joyY + 'px'; }
        dx = dx / dist * JOY_RADIUS;
        dy = dy / dist * JOY_RADIUS;
      }
      if (knobEl) knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      updateJoyKeys(dx / JOY_RADIUS, dy / JOY_RADIUS);
    } else if (st.kind === 'look' || st.kind === 'fire') {
      const mx = e.clientX - st.lastX;
      const my = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      const sens = LOOK_SCALE * (hooks.getSettings().touchSens ?? 1);
      g.input.direct = true; g.input.dx += mx * sens;
      g.input.dy += my * sens;
    }
  }, { passive: false });

  function onEnd(e) {
    const st = pointers.get(e.pointerId);
    if (!st) return;
    pointers.delete(e.pointerId);
    if (st.el) st.el.classList.remove('on-press');
    const g = hooks.getGame();

    if (st.kind === 'joy') {
      joyId = null;
      if (joyEl) joyEl.classList.remove('on');
      if (knobEl) knobEl.style.transform = 'translate(0px, 0px)';
      if (g) {
        g.input.touchStick = null;
        for (const k of joyHeld) g.input.keys.delete(k);
      }
      joyHeld.clear();
    } else if (st.kind === 'fire') {
      fireCount = Math.max(0, fireCount - 1);
      if (fireCount === 0 && g) g.input.mouseL = false;
    } else if (st.kind === 'key') {
      let stillHeld = false;
      for (const other of pointers.values()) {
        if (other.kind === 'key' && other.code === st.code) {
          stillHeld = true;
          break;
        }
      }
      if (!stillHeld) {
        keyHeld.delete(st.code);
        if (g) g.input.keys.delete(st.code);
      }
    }
  }

  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);

  return { reset };
}
