// A small adaptive soundtrack, synthesised: no audio files. Each song is rendered once, off the main
// thread, into three looping layers (tune, light drums, heavy drums) that fade in as a fight heats up.
// Playing a loop costs nothing per frame, so the music keeps going even when the game stutters.
import { audioOut } from './audio.js';

const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
// chord roots + scale tones per world; `swing` delays the off-beats
const SONGS = {
  day: { bpm: 112, swing: 0.16, chords: [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 55]], lead: [74, 78, 81, 78, 76, 74, 71, 69, 71, 74, 76, 78, 76, 73, 69, 73], wave: 'triangle' },
  night: { bpm: 96, swing: 0.08, chords: [[45, 48, 52, 55], [41, 45, 48, 52], [38, 41, 45, 48], [40, 44, 47, 50]], lead: [76, 72, 69, 72, 77, 76, 72, 69, 74, 72, 69, 65, 71, 68, 64, 68], wave: 'sine' },
};
const BARS = 8, LAYERS = 3, RATE = 22050;   // the whole song is 8 bars; a low rate is plenty for these soft synths

// Render one layer of a song into a buffer that loops cleanly (echo tails wrap round to the start).
async function renderLayer(S, layer, noise) {
  const sp = 60 / S.bpm / 4, len = BARS * 16 * sp, tail = 2.5;
  const c = new OfflineAudioContext(1, Math.ceil((len + tail) * RATE), RATE);
  const bus = c.createGain(); bus.connect(c.destination);
  const nb = c.createBuffer(1, noise.length, noise.sampleRate); nb.copyToChannel(noise.getChannelData(0), 0);
  let delay = null;
  if (layer === 0) { delay = c.createDelay(1); const f = c.createGain(); delay.delayTime.value = 0.33; f.gain.value = 0.3; delay.connect(f); f.connect(delay); delay.connect(bus); }
  const note = (t, f, dur, g, type, echo) => {
    const o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.value = f;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(e); e.connect(bus); if (echo) e.connect(delay); o.start(t); o.stop(t + dur + 0.02);
  };
  const hat = (t, g, freq, dur) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = nb; f.type = freq > 4000 ? 'highpass' : 'bandpass'; f.frequency.value = Math.min(freq, RATE / 2 - 100);
    e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(e); e.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  };
  const kick = (t, g) => { const o = c.createOscillator(), e = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(e); e.connect(bus); o.start(t); o.stop(t + 0.22); };
  for (let step = 0; step < BARS * 16; step++) {
    const i = step % 16, bar = Math.floor(step / 16), ch = S.chords[bar % 4], t = step * sp + (i % 2 ? sp * S.swing : 0);
    if (layer === 0) {
      if (i === 0) for (const n of ch) note(t, N(n + 12), sp * 15, 0.035, 'triangle');                                           // pad
      if ([0, 6, 10].includes(i)) note(t, N(ch[0] - 12 + (i === 10 ? 7 : 0)), sp * 2.6, 0.24, 'triangle');                       // bass
      if ([2, 5, 8, 11, 14].includes(i)) note(t, N(ch[(i + bar) % 4] + 24), sp * 1.8, 0.05, S.wave, true);                       // pluck
      if (bar % 8 >= 4 && i % 4 === 0) note(t, N(S.lead[(bar % 4) * 4 + i / 4]), sp * 3.2, 0.06, S.wave, true);                  // melody every other phrase
    } else if (layer === 1) {
      if (i % 8 === 0) kick(t, 0.5); if (i % 2 === 0) hat(t, 0.06, 7500, 0.05);
    } else {
      if (i === 14) note(t, N(ch[0] - 12), sp * 2.6, 0.24, 'triangle');
      if (i % 8 === 4) hat(t, 0.2, 1900, 0.14); if (i % 4 === 2) kick(t, 0.28); if (i % 2) hat(t, 0.035, 9000, 0.03);
    }
  }
  const out = await c.startRendering(), d = out.getChannelData(0), L = Math.round(len * RATE);
  for (let k = L; k < d.length; k++) d[k - L] += d[k];          // fold the echo tail into the loop start
  const loop = new AudioBuffer({ length: L, numberOfChannels: 1, sampleRate: RATE }); loop.copyToChannel(d.subarray(0, L), 0);
  return loop;
}

const cache = {};
function songBuffers(name, noise) { return cache[name] || (cache[name] = Promise.all([0, 1, 2].map(l => renderLayer(SONGS[name], l, noise))).catch(e => { delete cache[name]; throw e; })); }

export const music = {
  vol: 0.45, heat: 0, _id: 0,
  setVolume(v) { this.vol = v; if (this.bus) this.bus.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.1); },
  async play(song) {
    const a = audioOut(); if (!a) return;
    const name = SONGS[song] ? song : 'day', id = ++this._id;
    if (!this.bus) {
      this.ctx = a.ctx; this.bus = a.ctx.createGain(); this.bus.gain.value = this.vol * 0.5; this.bus.connect(a.master);
      this.filter = a.ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 1400; this.filter.connect(this.bus);
    }
    this._kill();
    let bufs; try { bufs = await songBuffers(name, a.noiseBuf); } catch (e) { console.warn('music', e); return; }
    if (id !== this._id) return;                                   // stopped or switched while it was rendering
    const c = this.ctx, t = c.currentTime + 0.05;
    this.layers = bufs.map((buf, i) => {
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true;
      g.gain.value = i ? 0 : 0.0001; g.gain.setTargetAtTime(i ? 0 : 1, t, 0.4);
      s.connect(g); g.connect(i ? this.bus : this.filter); s.start(t); return { s, g };
    });
    this._lvl = [1, 0, 0];
  },
  get playing() { return !!this.layers || this._id > this._stopped; },
  _stopped: 0,
  stop() { this._stopped = ++this._id; this._kill(); },
  // render both songs ahead of time so a match starts with music straight away
  warm() { const a = audioOut(); if (a) for (const n in SONGS) songBuffers(n, a.noiseBuf).catch(() => { }); },
  _kill() {
    if (!this.layers) return; const t = this.ctx.currentTime;
    for (const { s, g } of this.layers) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.08); try { s.stop(t + 0.5); } catch { } }
    this.layers = null;
  },
  // 0 = calm, 1 = all hell breaking loose. Called every frame; only touches the audio graph when a level really moves.
  setHeat(h) {
    this.heat += (h - this.heat) * 0.04;
    if (!this.layers) return;
    const H = this.heat, want = [1, H > 0.22 ? Math.min(1, (H - 0.22) * 6) * (0.8 + H * 0.4) : 0, H > 0.5 ? Math.min(1, (H - 0.5) * 6) : 0], t = this.ctx.currentTime;
    for (let i = 1; i < LAYERS; i++) if (Math.abs(want[i] - this._lvl[i]) > 0.05) { this._lvl[i] = want[i]; this.layers[i].g.gain.setTargetAtTime(want[i], t, 0.5); }
    const f = 900 + H * 3200; if (Math.abs(f - (this._f || 0)) > 60) { this._f = f; this.filter.frequency.setTargetAtTime(f, t, 0.3); }
  },
  // seconds of music already queued (tests): a loop never runs dry
  ahead() { return this.layers ? 99 : -1; },
};
