// A small adaptive soundtrack, synthesised live: no audio files. Layers come in as a fight heats up.
import { audioOut } from './audio.js';

const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
// chord roots + scale tones per world; `swing` delays the off-beats
const SONGS = {
  day: { bpm: 112, swing: 0.16, chords: [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 55]], lead: [74, 78, 81, 78, 76, 74, 71, 69, 71, 74, 76, 78, 76, 73, 69, 73], wave: 'triangle' },
  night: { bpm: 96, swing: 0.08, chords: [[45, 48, 52, 55], [41, 45, 48, 52], [38, 41, 45, 48], [40, 44, 47, 50]], lead: [76, 72, 69, 72, 77, 76, 72, 69, 74, 72, 69, 65, 71, 68, 64, 68], wave: 'sine' },
};

export const music = {
  vol: 0.45, heat: 0, _t: 0,
  setVolume(v) { this.vol = v; if (this.bus) this.bus.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.1); },
  play(song) {
    const a = audioOut(); if (!a) return;
    this.song = SONGS[song] || SONGS.day;
    if (!this.bus) {
      this.ctx = a.ctx; this.noise = a.noiseBuf; this.bus = a.ctx.createGain(); this.bus.gain.value = this.vol * 0.5; this.bus.connect(a.master);
      this.filter = a.ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 1400; this.filter.connect(this.bus);
      const d = this.delay = a.ctx.createDelay(1), f = a.ctx.createGain(); d.delayTime.value = 0.33; f.gain.value = 0.3; d.connect(f); f.connect(d); d.connect(this.bus);
    }
    this.step = 0; this.next = a.ctx.currentTime + 0.1;
    clearInterval(this.timer); this.timer = setInterval(() => this._schedule(), 60);
  },
  stop() { clearInterval(this.timer); this.timer = 0; },
  // 0 = calm, 1 = all hell breaking loose
  setHeat(h) { this.heat += (h - this.heat) * 0.04; },
  _note(t, f, dur, g, type, dest) {
    const o = this.ctx.createOscillator(), e = this.ctx.createGain(); o.type = type; o.frequency.value = f;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(e); e.connect(dest || this.filter); o.start(t); o.stop(t + dur + 0.02); return e;
  },
  _hat(t, g, freq, dur) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), e = this.ctx.createGain(); s.buffer = this.noise; f.type = freq > 4000 ? 'highpass' : 'bandpass'; f.frequency.value = freq;
    e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(e); e.connect(this.bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  _kick(t, g) { const o = this.ctx.createOscillator(), e = this.ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(e); e.connect(this.bus); o.start(t); o.stop(t + 0.22); },
  _schedule() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;      // tab was asleep
    while (this.next < c.currentTime + 0.18) {
      const S = this.song, sp = 60 / S.bpm / 4, i = this.step % 16, bar = Math.floor(this.step / 16), ch = S.chords[bar % 4], h = this.heat, t = this.next + (i % 2 ? sp * S.swing : 0);
      this.filter.frequency.setTargetAtTime(900 + h * 3200, t, 0.3);
      if (i === 0) for (const n of ch) this._note(t, N(n + 12), sp * 15, 0.035, 'triangle');                              // pad
      if ([0, 6, 10].includes(i) || (h > 0.5 && i === 14)) this._note(t, N(ch[0] - 12 + (i === 10 ? 7 : 0)), sp * 2.6, 0.24, 'triangle');   // bass
      if ([2, 5, 8, 11, 14].includes(i)) { const e = this._note(t, N(ch[(i + bar) % 4] + 24), sp * 1.8, 0.05, S.wave); e.connect(this.delay); }     // pluck
      if (bar % 8 >= 4 && i % 4 === 0) { const e = this._note(t, N(S.lead[(bar % 4) * 4 + i / 4]), sp * 3.2, 0.06, S.wave); e.connect(this.delay); }   // melody every other phrase
      if (h > 0.22) { if (i % 8 === 0) this._kick(t, 0.4 + h * 0.2); if (i % 2 === 0) this._hat(t, 0.04 + h * 0.04, 7500, 0.05); }
      if (h > 0.5) { if (i % 8 === 4) this._hat(t, 0.2, 1900, 0.14); if (i % 4 === 2) this._kick(t, 0.28); if (i % 2) this._hat(t, 0.035, 9000, 0.03); }
      this.step++; this.next += sp;
    }
  },
};
