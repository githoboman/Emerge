// Tiny synthesized sound kit (WebAudio) — no audio files needed.
let ctx = null, master = null, noiseBuf = null;
let volume = 0.6;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    // the Android app gets a slightly bigger audio buffer so a busy frame can't starve the speaker
    const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const AC = window.AudioContext || window.webkitAudioContext;
    try { ctx = new AC(native ? { latencyHint: 'balanced' } : undefined); } catch { ctx = new AC(); }
    master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
}
// the music engine plays through the same output
export function audioOut() { return ctx ? { ctx, master, noiseBuf } : null; }
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }

let listener = { x: 0, y: 0, z: 0, yaw: 0 };
export function setListener(x, y, z, yaw) { listener.x = x; listener.y = y; listener.z = z; listener.yaw = yaw; }

// A rough count of sounds started lately. In a big fight, far-off sounds are dropped instead of
// piling up dozens of voices for the phone's audio thread to mix (which is what makes it crackle and cut out).
let busy = 0, busyT = 0;
function spatial(pos, maxDist = 60) {
  if (!ctx) return null;
  const now = ctx.currentTime; busy = Math.max(0, busy - (now - busyT) * 40); busyT = now;
  let vol = 1, dx = 0, dy = 0, dz = 0, d = 0;
  if (pos) {
    dx = pos[0] - listener.x; dz = pos[2] - listener.z; dy = pos[1] - listener.y; d = Math.hypot(dx, dy, dz);
    vol = Math.max(0, 1 - d / maxDist) ** 1.6;
    if (vol < 0.02 || (busy > 12 && vol < 0.3) || (busy > 24 && vol < 0.6)) return null;
  }
  if (busy > 36) return null;
  busy++;
  const g = ctx.createGain();
  let out = g;
  if (pos) {
    g.gain.value = vol;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      // right vector of listener
      const rx = Math.cos(listener.yaw), rz = -Math.sin(listener.yaw);
      p.pan.value = d > 0.1 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) * 0.8 : 0;
      g.connect(p); p.connect(master);
    } else g.connect(master);
  } else g.connect(master);
  return out;
}

function noiseBurst(dest, t, dur, freq, q, gain, type = 'bandpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}
function tone(dest, t, dur, f0, f1, gain, type = 'sine') {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}

// the parts every real gunshot has: a sharp crack, a low body you feel, and the echo rolling off the world
function report(d, t, crack, body, tail, k = 1) {
  noiseBurst(d, t, 0.025, crack, 0.7, 0.9 * k, 'highpass');
  tone(d, t, 0.09, body, body * 0.35, 0.8 * k, 'sine');
  noiseBurst(d, t + 0.015, tail, 380, 0.6, 0.45 * k, 'lowpass');
  noiseBurst(d, t + 0.09, tail * 1.4, 260, 0.5, 0.16 * k, 'lowpass');
}
export const sfx = {
  shot(weapon, pos) {
    const d = spatial(pos, 90); if (!d) return; const t = ctx.currentTime;
    const R = { sniper: [3800, 150, 0.9, 1.25], shotgun: [2600, 110, 0.7, 1.2], hcannon: [3200, 135, 0.6, 1.1], lmg: [3400, 125, 0.4, 0.95], rifle: [4200, 140, 0.38, 0.9], smg: [5000, 170, 0.26, 0.7], pistol: [4600, 180, 0.3, 0.75] }[weapon];
    if (R) { report(d, t, R[0], R[1], R[2], R[3]); return; }          // the energy guns below keep their own sci-fi sound
    if (weapon === 'sniper') {
      noiseBurst(d, t, 0.45, 900, 0.6, 1.2);
      noiseBurst(d, t, 0.12, 3800, 0.9, 0.5);
      tone(d, t, 0.35, 120, 30, 0.9, 'triangle');
      return;
    }
    if (weapon === 'shotgun') {
      noiseBurst(d, t, 0.38, 700, 0.5, 1.3);
      noiseBurst(d, t, 0.14, 2600, 0.7, 0.6);
      tone(d, t, 0.3, 95, 28, 1.0, 'triangle');
      return;
    }
    if (weapon === 'hcannon') {
      noiseBurst(d, t, 0.3, 1000, 0.6, 1.15);
      noiseBurst(d, t, 0.08, 3600, 1.0, 0.45);
      tone(d, t, 0.22, 140, 35, 0.95, 'triangle');
      return;
    }
    if (weapon === 'volt') { noiseBurst(d, t, 0.13, 5200, 1.4, 0.5, 'highpass'); tone(d, t, 0.13, 1900, 240, 0.34, 'sawtooth'); tone(d, t + 0.02, 0.09, 3100, 900, 0.14, 'square'); return; }
    if (weapon === 'rail') { noiseBurst(d, t, 0.4, 1300, 0.6, 0.9); tone(d, t, 0.5, 1500, 60, 0.55, 'sawtooth'); tone(d, t, 0.6, 90, 30, 0.9, 'sine'); tone(d, t + 0.05, 0.5, 2600, 500, 0.12, 'sine'); return; }
    if (weapon === 'lmg') { noiseBurst(d, t, 0.18, 1050, 0.7, 0.95); noiseBurst(d, t, 0.06, 3400, 1, 0.35); tone(d, t, 0.14, 130, 38, 0.85, 'triangle'); return; }
    if (weapon === 'firefly') { noiseBurst(d, t, 0.07, 3200, 0.9, 0.5); tone(d, t, 0.07, 620, 150, 0.35, 'triangle'); return; }
    if (weapon === 'smg') {
      noiseBurst(d, t, 0.1, 1900, 0.8, 0.7);
      noiseBurst(d, t, 0.06, 5000, 1.0, 0.3);
      tone(d, t, 0.08, 220, 70, 0.5, 'triangle');
    } else if (weapon === 'rifle') {
      noiseBurst(d, t, 0.16, 1400, 0.7, 0.9);
      noiseBurst(d, t, 0.09, 4200, 1.0, 0.35);
      tone(d, t, 0.12, 160, 45, 0.7, 'triangle');
    } else {
      noiseBurst(d, t, 0.12, 2200, 0.8, 0.75);
      tone(d, t, 0.09, 260, 70, 0.5, 'triangle');
    }
  },
  dry() { const d = spatial(null); if (!d) return; tone(d, ctx.currentTime, 0.04, 1800, 1200, 0.2, 'square'); },
  reload(pos, weapon = 'rifle') {
    const d = spatial(pos, 20); if (!d) return; const t = ctx.currentTime;
    if (weapon === 'shotgun') { noiseBurst(d, t, 0.05, 2200, 3, 0.3); return; }
    const dur = { rifle: 1.85, smg: 1.6, sniper: 2.2, pistol: 1.15, hcannon: 1.55, volt: 1.75, lmg: 3.4, rail: 2.3, firefly: 1.25 }[weapon] || 1.5;
    noiseBurst(d, t + dur * 0.18, 0.05, 3000, 3, 0.4);            // mag out
    noiseBurst(d, t + dur * 0.62, 0.06, 2500, 3, 0.5);            // mag in
    tone(d, t + dur * 0.64, 0.03, 700, 500, 0.12, 'square');
    if (weapon !== 'sniper') noiseBurst(d, t + dur * 0.78, 0.05, 3400, 3, 0.4);   // charge / slide
  },
  pump() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t + 0.06, 0.07, 1800, 2.5, 0.45); noiseBurst(d, t + 0.3, 0.07, 2300, 2.5, 0.5); tone(d, t + 0.32, 0.04, 600, 420, 0.12, 'square'); },
  shell() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.04, 2800, 4, 0.35); tone(d, t, 0.03, 900, 700, 0.08, 'square'); },
  inspect() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t + 0.1, 0.12, 1200, 1, 0.12); noiseBurst(d, t + 1.4, 0.05, 3000, 3, 0.2); },
  hit(head) {
    const d = spatial(null); if (!d) return; const t = ctx.currentTime;
    if (head) { [2310, 3460, 5120].forEach((f, i) => tone(d, t, 0.22 - i * 0.05, f, f * 0.995, 0.16 / (i + 1), 'sine')); noiseBurst(d, t, 0.03, 4200, 2, 0.25, 'highpass'); }
    else { noiseBurst(d, t, 0.07, 320, 1.2, 0.55, 'lowpass'); tone(d, t, 0.06, 140, 70, 0.4, 'sine'); noiseBurst(d, t, 0.02, 2400, 2, 0.12); }
  },
  kill() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.18, 240, 0.9, 0.7, 'lowpass'); tone(d, t, 0.2, 95, 45, 0.6, 'sine'); [1900, 2850].forEach((f, i) => tone(d, t + 0.05, 0.3, f, f, 0.07 / (i + 1), 'sine')); },
  hurt() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.12, 260, 1, 0.6, 'lowpass'); tone(d, t, 0.14, 110, 55, 0.45, 'sine'); },
  jump(pos) { const d = spatial(pos, 25); if (!d) return; noiseBurst(d, ctx.currentTime, 0.08, 600, 1, 0.25); },
  djump(pos) { const d = spatial(pos, 30); if (!d) return; const t = ctx.currentTime; tone(d, t, 0.18, 300, 900, 0.18, 'sine'); noiseBurst(d, t, 0.12, 1500, 1, 0.2); },
  land(pos, k = 1) { const d = spatial(pos, 25); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.14, 260, 1, 0.42 * k, 'lowpass'); tone(d, t, 0.08, 90, 50, 0.25 * k, 'sine'); noiseBurst(d, t + 0.02, 0.08, 1800, 1, 0.06 * k); },
  step(pos) { const d = spatial(pos, 20); if (!d) return; const t = ctx.currentTime, f = 380 + Math.random() * 260; noiseBurst(d, t, 0.05, f, 1.2, 0.14, 'lowpass'); noiseBurst(d, t + 0.05, 0.04, f * 2.6, 1.5, 0.05); },
  slide(pos) { const d = spatial(pos, 25); if (!d) return; noiseBurst(d, ctx.currentTime, 0.45, 900, 0.6, 0.25); },
  pad(pos) { const d = spatial(pos, 40); if (!d) return; const t = ctx.currentTime; tone(d, t, 0.35, 200, 1200, 0.3, 'sine'); },
  throw(pos) { const d = spatial(pos, 20); if (!d) return; noiseBurst(d, ctx.currentTime, 0.15, 1200, 0.8, 0.2); },
  bounce(pos) { const d = spatial(pos, 25); if (!d) return; tone(d, ctx.currentTime, 0.05, 900, 600, 0.15, 'square'); },
  boom(pos) {
    const d = spatial(pos, 120); if (!d) return; const t = ctx.currentTime;
    noiseBurst(d, t, 0.9, 300, 0.5, 1.2, 'lowpass'); tone(d, t, 0.7, 90, 25, 1.0, 'sine'); noiseBurst(d, t, 0.3, 2500, 0.5, 0.4);
  },
  door(pos, closing) {   // heavy hydraulic door: hiss + rumble + clunk
    const d = spatial(pos, 45); if (!d) return; const t = ctx.currentTime;
    noiseBurst(d, t, 0.35, 1800, 0.8, 0.25, 'highpass'); tone(d, t + 0.05, 0.6, closing ? 70 : 90, closing ? 55 : 120, 0.35, 'sawtooth');
    if (closing) { noiseBurst(d, t + 0.6, 0.12, 400, 1, 0.6, 'lowpass'); tone(d, t + 0.6, 0.1, 120, 60, 0.4, 'square'); }
  },
  shatter(pos) { const d = spatial(pos, 50); if (!d) return; const t = ctx.currentTime; for (let i = 0; i < 6; i++) noiseBurst(d, t + i * 0.035, 0.12, 4500 + i * 600, 4, 0.35 - i * 0.04, 'highpass'); },
  crumble(pos) { const d = spatial(pos, 70); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.6, 500, 0.7, 0.9, 'lowpass'); noiseBurst(d, t + 0.1, 0.4, 1600, 1, 0.35); tone(d, t, 0.25, 140, 50, 0.5, 'square'); },
  blink(pos) { const d = spatial(pos, 40); if (!d) return; const t = ctx.currentTime; tone(d, t, 0.25, 1600, 200, 0.25, 'sine'); tone(d, t, 0.2, 400, 2400, 0.15, 'triangle'); },
  streak() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.08, 2600, 0.8, 0.18, 'highpass'); tone(d, t + 0.08, 0.09, 1250, 1250, 0.1, 'sine'); tone(d, t + 0.2, 0.12, 1660, 1660, 0.1, 'sine'); noiseBurst(d, t + 0.34, 0.06, 2600, 0.8, 0.14, 'highpass'); },
  swing(pos) { const d = spatial(pos, 20); if (!d) return; noiseBurst(d, ctx.currentTime, 0.16, 2600, 0.7, 0.35, 'highpass'); },
  stab(pos) { const d = spatial(pos, 25); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.12, 700, 1.2, 0.6, 'lowpass'); tone(d, t, 0.1, 180, 70, 0.4, 'triangle'); },
  bolt() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t + 0.08, 0.05, 2600, 3, 0.35); noiseBurst(d, t + 0.25, 0.06, 2000, 3, 0.4); tone(d, t + 0.3, 0.04, 900, 700, 0.12, 'square'); },
  beep(pos, k = 1) { const d = spatial(pos, 45); if (!d) return; tone(d, ctx.currentTime, 0.07, 1900 + (1 - k) * 600, 1900 + (1 - k) * 600, 0.28, 'square'); },
  planted() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; [880, 660, 990].forEach((f, i) => tone(d, t + i * 0.12, 0.14, f, f, 0.22, 'square')); },
  defused() { const d = spatial(null); if (!d) return; const t = ctx.currentTime; [660, 880, 1320].forEach((f, i) => tone(d, t + i * 0.1, 0.16, f, f, 0.22, 'triangle')); },
  plantStart(pos) { const d = spatial(pos || null, 30); if (!d) return; noiseBurst(d, ctx.currentTime, 0.12, 2400, 2, 0.25); },
  plantTick() { const d = spatial(null); if (!d) return; tone(d, ctx.currentTime, 0.04, 1500, 1500, 0.12, 'square'); },
  bigBoom(pos) {
    const d = spatial(pos, 160); if (!d) return; const t = ctx.currentTime;
    noiseBurst(d, t, 1.6, 300, 0.5, 1.6, 'lowpass'); noiseBurst(d, t, 0.5, 1200, 0.6, 0.8); tone(d, t, 1.2, 70, 20, 1.2, 'triangle');
  },
  zip(pos) { const d = spatial(pos, 35); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.9, 2600, 2.5, 0.3); tone(d, t, 0.8, 260, 720, 0.14, 'sawtooth'); },
  jet(pos) { const d = spatial(pos, 45); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.2, 420 + Math.random() * 120, 0.7, 0.34, 'lowpass'); noiseBurst(d, t, 0.16, 1900, 0.8, 0.1); },
  pickup(pos, big) { const d = spatial(pos, 30); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.14, 1400, 0.8, 0.22); noiseBurst(d, t + 0.12, 0.04, 3200, 3, 0.4); tone(d, t + 0.13, 0.03, 900, 650, 0.12, 'square'); if (big) { noiseBurst(d, t + 0.24, 0.05, 2600, 3, 0.4); tone(d, t + 0.25, 0.04, 760, 560, 0.12, 'square'); } },
  zone(good) { const d = spatial(null); if (!d) return; const t = ctx.currentTime; noiseBurst(d, t, 0.07, 2400, 0.8, 0.16, 'highpass'); (good ? [988, 1318] : [1318, 880]).forEach((f, i) => tone(d, t + 0.08 + i * 0.16, 0.13, f, f, 0.1, 'sine')); noiseBurst(d, t + 0.42, 0.05, 2400, 0.8, 0.12, 'highpass'); },
  ui() { const d = spatial(null); if (!d) return; tone(d, ctx.currentTime, 0.05, 620, 880, 0.08, 'triangle'); },
  tick() { const d = spatial(null); if (!d) return; tone(d, ctx.currentTime, 0.06, 880, 880, 0.2, 'sine'); },
  go() { const d = spatial(null); if (!d) return; tone(d, ctx.currentTime, 0.3, 1320, 1320, 0.25, 'sine'); },
};
