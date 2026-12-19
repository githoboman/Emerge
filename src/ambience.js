// Real-world background sound for each world instead of a song: wind through grass, birds, crickets, a
// fridge hum at night, a street, a desert market, the sea at the salt works, a warehouse's air handling.
// Each soundscape is rendered once, off the main thread, into a 24-second stereo loop. Playing it costs
// nothing per frame, so it never stutters on a phone. Plays through the MUSIC slider (now "Ambience").
import { audioOut } from './audio.js';

const RATE = 22050, LEN = 24, TAIL = 3;
const rnd = (a, b) => a + Math.random() * (b - a);

// ingredients ------------------------------------------------------------------------------------------
// a bed of filtered noise whose level breathes slowly (wind, surf, room tone, traffic)
function bed(c, out, nb, { type = 'lowpass', f = 500, q = 0.7, g = 0.2, swell = 0.5, period = 7, pan = 0 }) {
  const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rnd(0.85, 1.1);
  const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const e = c.createGain(); e.gain.value = g;
  // breathing: a slow sine on the gain, and a little on the filter so gusts get brighter
  const lfo = c.createOscillator(); lfo.frequency.value = 1 / period; const lg = c.createGain(); lg.gain.value = g * swell; lfo.connect(lg); lg.connect(e.gain);
  const lf = c.createGain(); lf.gain.value = f * 0.35 * swell; lfo.connect(lf); lf.connect(fl.frequency);
  const p = c.createStereoPanner(); p.pan.value = pan;
  s.connect(fl); fl.connect(e); e.connect(p); p.connect(out); s.start(0); lfo.start(0, rnd(0, period));
}
// a steady low hum (fridge, fluorescent lights, machinery)
function hum(c, out, f, g, harm = [1, 0.5, 0.25]) {
  harm.forEach((k, i) => { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = f * (i + 1); e.gain.value = g * k; o.connect(e); e.connect(out); o.start(0); });
}
// one bird call: a few quick sweeping whistles, panned somewhere in the trees
function bird(c, out, t, kind, pan, g) {
  const p = c.createStereoPanner(); p.pan.value = pan; p.connect(out);
  const base = kind === 0 ? rnd(2600, 3400) : kind === 1 ? rnd(3400, 4400) : rnd(1700, 2300);
  const n = kind === 0 ? 3 + (Math.random() * 3 | 0) : kind === 1 ? 6 + (Math.random() * 5 | 0) : 2;
  for (let i = 0; i < n; i++) {
    const s = t + i * (kind === 1 ? 0.07 : rnd(0.13, 0.2)), d = kind === 1 ? 0.05 : rnd(0.08, 0.16);
    const o = c.createOscillator(), e = c.createGain(); o.type = 'sine';
    const f0 = base * rnd(0.92, 1.08), up = kind === 2 ? 0.8 : rnd(1.15, 1.5);
    o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * up, s + d * 0.6); o.frequency.exponentialRampToValueAtTime(f0 * 0.9, s + d);
    // a little vibrato makes it sound alive rather than electronic
    const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = rnd(28, 45); vg.gain.value = f0 * 0.03; v.connect(vg); vg.connect(o.frequency);
    e.gain.setValueAtTime(0.0001, s); e.gain.exponentialRampToValueAtTime(g, s + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, s + d);
    o.connect(e); e.connect(p); o.start(s); v.start(s); o.stop(s + d + 0.02); v.stop(s + d + 0.02);
  }
}
// a cricket: fast chirps of a high tone
function cricket(c, out, t0, dur, pan, g) {
  const p = c.createStereoPanner(); p.pan.value = pan; p.connect(out);
  const f = rnd(4200, 5200), o = c.createOscillator(), e = c.createGain(); o.frequency.value = f; e.gain.value = 0;
  o.connect(e); e.connect(p); o.start(t0); o.stop(t0 + dur);
  const rate = rnd(2.2, 3.2);
  for (let t = t0; t < t0 + dur; t += 1 / rate) for (let k = 0; k < 3; k++) { const s = t + k * 0.022; e.gain.setValueAtTime(g, s); e.gain.setValueAtTime(0, s + 0.012); }
}
// a short filtered noise hit (a distant clank, a car door, a footstep in a hall), with a little echo
function knock(c, out, t, f, g, dur = 0.12, pan = 0, nb) {
  const s = c.createBufferSource(); s.buffer = nb; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 3;
  const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = c.createStereoPanner(); p.pan.value = pan;
  s.connect(fl); fl.connect(e); e.connect(p); p.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
// a passing car or a plane: noise that swells, gets brighter, and pans across
function pass(c, out, t, dur, f, g, nb) {
  const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 0.8;
  fl.frequency.setValueAtTime(f * 0.5, t); fl.frequency.linearRampToValueAtTime(f, t + dur / 2); fl.frequency.linearRampToValueAtTime(f * 0.5, t + dur);
  const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + dur / 2); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = c.createStereoPanner(); const dir = Math.random() < 0.5 ? -1 : 1; p.pan.setValueAtTime(-0.8 * dir, t); p.pan.linearRampToValueAtTime(0.8 * dir, t + dur);
  s.connect(fl); fl.connect(e); e.connect(p); p.connect(out); s.start(t); s.stop(t + dur + 0.05);
}
// a gull's cry: a falling, slightly rough "kee-ow"
function gull(c, out, t, pan, g) {
  const p = c.createStereoPanner(); p.pan.value = pan; p.connect(out);
  const n = 1 + (Math.random() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const s = t + i * rnd(0.32, 0.45), o = c.createOscillator(), e = c.createGain(), f = rnd(1150, 1500); o.type = 'sawtooth';
    const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 1800; lp.Q.value = 1.2;
    o.frequency.setValueAtTime(f * 0.85, s); o.frequency.linearRampToValueAtTime(f * 1.15, s + 0.08); o.frequency.exponentialRampToValueAtTime(f * 0.6, s + 0.32);
    e.gain.setValueAtTime(0.0001, s); e.gain.exponentialRampToValueAtTime(g, s + 0.04); e.gain.exponentialRampToValueAtTime(0.0001, s + 0.33);
    o.connect(lp); lp.connect(e); e.connect(p); o.start(s); o.stop(s + 0.36);
  }
}
// far-off people talking: bands of noise shaped like syllables
function murmur(c, out, g, nb) {
  for (let v = 0; v < 4; v++) {
    const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = rnd(450, 900); fl.Q.value = 2.5;
    const e = c.createGain(); e.gain.value = 0; const p = c.createStereoPanner(); p.pan.value = rnd(-0.7, 0.7);
    s.connect(fl); fl.connect(e); e.connect(p); p.connect(out); s.start(0);
    for (let t = rnd(0, 2); t < LEN; t += rnd(0.12, 0.3)) { if (Math.random() < 0.2) { t += rnd(0.6, 2); continue; } e.gain.setTargetAtTime(g * rnd(0.4, 1), t, 0.03); e.gain.setTargetAtTime(0, t + rnd(0.08, 0.2), 0.04); fl.frequency.setTargetAtTime(rnd(450, 1000), t, 0.05); }
  }
}
const every = (gap, fn) => { for (let t = rnd(0.3, gap); t < LEN - 1; t += gap * rnd(0.6, 1.5)) fn(t); };

// the worlds ---------------------------------------------------------------------------------------------
const SCAPES = {
  // a back garden on a summer afternoon
  garden: (c, o, nb) => { bed(c, o, nb, { f: 420, g: 0.16, swell: 0.6, period: 9 }); bed(c, o, nb, { type: 'bandpass', f: 2600, q: 0.6, g: 0.025, swell: 0.8, period: 6, pan: 0.4 });
    every(2.2, t => bird(c, o, t, Math.random() * 3 | 0, rnd(-0.8, 0.8), rnd(0.025, 0.05))); cricket(c, o, 0, LEN, -0.5, 0.006); },
  // a desk in a dark bedroom: fridge/PC hum, a clock, crickets outside the window
  desk: (c, o, nb) => { hum(c, o, 50, 0.018, [1, 0.6, 0.3, 0.15]); bed(c, o, nb, { f: 900, q: 0.5, g: 0.05, swell: 0.1, period: 11 });
    cricket(c, o, 0, LEN, 0.7, 0.012); cricket(c, o, 3, LEN - 3, -0.6, 0.008); for (let t = 0.5; t < LEN; t += 1) knock(c, o, t, 3200, 0.025, 0.03, 0.2, nb); every(9, t => pass(c, o, t, 5, 500, 0.05, nb)); },
  // a quiet suburban street: breeze, birds, a car now and then, a dog far off
  maple: (c, o, nb) => { bed(c, o, nb, { f: 380, g: 0.13, swell: 0.5, period: 10 }); every(3, t => bird(c, o, t, Math.random() * 2 | 0, rnd(-0.8, 0.8), rnd(0.02, 0.04)));
    every(8, t => pass(c, o, t, 4.5, 900, 0.12, nb)); every(10, t => { for (let k = 0; k < 2; k++) knock(c, o, t + k * 0.28, 600, 0.06, 0.12, rnd(-0.8, 0.8), nb); }); },
  // a desert market: hot dry wind, sand hiss, people talking far away
  sunstone: (c, o, nb) => { bed(c, o, nb, { f: 300, g: 0.2, swell: 0.7, period: 8 }); bed(c, o, nb, { type: 'highpass', f: 5000, q: 0.5, g: 0.02, swell: 0.9, period: 8, pan: -0.3 });
    murmur(c, o, 0.045, nb); every(4, t => knock(c, o, t, rnd(1500, 2600), 0.03, 0.25, rnd(-0.7, 0.7), nb)); },
  // a warehouse: air handling, fluorescent buzz, distant metal clanks
  drill: (c, o, nb) => { hum(c, o, 60, 0.014, [1, 0.4, 0.5, 0.2]); bed(c, o, nb, { f: 700, q: 0.4, g: 0.09, swell: 0.12, period: 13 });
    every(3.5, t => { knock(c, o, t, rnd(700, 1400), 0.09, 0.5, rnd(-0.8, 0.8), nb); knock(c, o, t + 0.21, rnd(900, 1600), 0.04, 0.6, rnd(-0.8, 0.8), nb); }); },
  // salt works by the sea: surf, wind, gulls
  saltworks: (c, o, nb) => { bed(c, o, nb, { f: 600, q: 0.5, g: 0.22, swell: 0.85, period: 6.5, pan: -0.3 }); bed(c, o, nb, { f: 350, g: 0.12, swell: 0.6, period: 11, pan: 0.4 });
    every(4.5, t => gull(c, o, t, rnd(-0.8, 0.8), rnd(0.02, 0.04))); },
  // a big playground sandpit: breeze, birds, a plane high overhead
  sandpit: (c, o, nb) => { bed(c, o, nb, { f: 450, g: 0.16, swell: 0.6, period: 9 }); every(2.6, t => bird(c, o, t, Math.random() * 3 | 0, rnd(-0.8, 0.8), rnd(0.02, 0.04)));
    pass(c, o, rnd(3, 8), 14, 380, 0.07, nb); },
};

async function render(id, noise) {
  const c = new OfflineAudioContext(2, (LEN + TAIL) * RATE, RATE);
  const out = c.createGain(); out.connect(c.destination);
  const nb = c.createBuffer(1, noise.length, noise.sampleRate); nb.copyToChannel(noise.getChannelData(0), 0);
  (SCAPES[id] || SCAPES.garden)(c, out, nb);
  const r = await c.startRendering(), L = LEN * RATE, loop = new AudioBuffer({ length: L, numberOfChannels: 2, sampleRate: RATE });
  for (let ch = 0; ch < 2; ch++) {
    const d = r.getChannelData(ch);
    // the last few seconds crossfade into the start (equal power, since it is mostly noise), so the loop has no seam
    const T = d.length - L;
    for (let k = 0; k < T; k++) { const a = k / T; d[k] = d[k] * Math.sqrt(a) + d[L + k] * Math.sqrt(1 - a); }
    loop.copyToChannel(d.subarray(0, L), ch);
  }
  return loop;
}
const cache = {};
const scape = (id, noise) => cache[id] || (cache[id] = render(id, noise).catch(e => { delete cache[id]; throw e; }));

export const ambience = {
  vol: 0.45, _id: 0, src: null,
  setVolume(v) { this.vol = v; if (this.bus) this.bus.gain.setTargetAtTime(v * 2.2, this.ctx.currentTime, 0.1); },
  async play(map) {
    const a = audioOut(); if (!a) return; const id = ++this._id;
    if (!this.bus) { this.ctx = a.ctx; this.bus = a.ctx.createGain(); this.bus.gain.value = this.vol * 2.2; this.bus.connect(a.master); }
    this._kill();
    let buf; try { buf = await scape(map, a.noiseBuf); } catch (e) { console.warn('ambience', e); return; }
    if (id !== this._id) return;
    const c = this.ctx, t = c.currentTime + 0.05, s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf; s.loop = true; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 2.5);
    s.connect(g); g.connect(this.bus); s.start(t); this.src = { s, g };
  },
  stop() { ++this._id; this._kill(); },
  warm(map) { const a = audioOut(); if (a && map) scape(map, a.noiseBuf).catch(() => { }); },
  get playing() { return !!this.src; },
  _kill() { if (!this.src) return; const t = this.ctx.currentTime, { s, g } = this.src; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.3); try { s.stop(t + 1.5); } catch { } this.src = null; },
};
