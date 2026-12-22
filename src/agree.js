// Both players sign the score of a 1 v 1 as it happens, so the result can be sealed on Gno.land with Handshake.
// The host proposes each score; the other player signs only if it matches their own scoreboard.
// Nobody needs GNOT to sign. If a player quits early, the other keeps the last score both signed.
import { isKey, newKey, joinKeys, plain, sign, check } from './handshake.js';

export const APP = 'emerge';
const FINAL = 1000; // seq for the final score: above any kill count, so it replaces every live score

function myKey() {
  let k = null;
  try { k = JSON.parse(localStorage.getItem('hsKey') || 'null'); } catch { }
  if (!k || !isKey(k.key)) { k = newKey(); try { localStorage.setItem('hsKey', JSON.stringify(k)); } catch { } }
  return newKey(k.secret);
}

export class Agree {
  constructor(game) {
    this.game = game;
    const k = myKey();
    this.key = k.key; this.secret = k.secret;
    this.topic = ''; this.round = -1;
    this.sent = null; this.sentAt = 0; // host: the statement waiting for the other signature
    this.pending = null;               // guest: the host's latest statement, until our scoreboard agrees
    this.best = null;                  // the newest statement both signed: { s, sigs }
    this.done = '';                    // topic already handed over as final
    this.onProof = null;
  }

  // exactly two people, no bots, free for all, and both have a key
  rival() {
    const g = this.game;
    if (!g.net || g.mode !== 'ffa' || g.teams) return null;
    let other = null, n = 0;
    for (const p of g.players.values()) {
      if (p.isBot) return null;
      n++;
      if (p !== g.local) other = p;
    }
    return n === 2 && other && isKey(other.hk) && other.hk !== this.key ? other : null;
  }

  // the score as this device sees it, in a fixed order so both sides write the same text
  statement(topic, final) {
    const g = this.game, o = this.rival();
    if (!o) return null;
    const me = { key: this.key, name: g.local.name, kills: g.local.kills | 0 };
    const them = { key: o.hk, name: o.name, kills: o.kills | 0 };
    const [a, b] = me.key < them.key ? [me, them] : [them, me];
    const name = (p, i) => plain(p.name, 16) || `Player ${i}`;
    const total = a.kills + b.kills;
    return {
      app: APP, topic,
      seq: final ? FINAL + total : total,
      body: `${name(a, 1)} ${a.kills} - ${b.kills} ${name(b, 2)} | 1v1 | ${plain(g.mapId, 20)} | ${final ? 'final' : 'live'}`,
      keys: joinKeys([a.key, b.key]),
    };
  }

  keep(s, sigs) {
    if (this.best && this.best.s.topic === s.topic && this.best.s.seq >= s.seq) return;
    this.best = { s, sigs };
    if (s.seq >= FINAL) this.hand(s.topic);
  }

  hand(topic) {
    if (!this.best || this.done === topic || this.best.s.topic !== topic) return;
    this.done = topic;
    if (this.onProof) this.onProof({ ...this.best, iWon: this.iWon() });
  }

  iWon() {
    const g = this.game, o = this.rival();
    if (!o) return true; // the other player left
    return (g.local.kills | 0) > (o.kills | 0) || ((g.local.kills | 0) === (o.kills | 0) && this.key < o.hk);
  }

  tick() {
    const g = this.game, o = this.rival();
    if (!o) return;
    const m = g.match, t = g.time;
    if (g.isHost) {
      if (m.phase === 'warmup') return;
      if (m.round !== this.round || !this.topic) {
        this.round = m.round;
        this.topic = `${plain(g.roomCode || 'room', 20)}-${Math.random().toString(36).slice(2, 8)}`;
        this.sent = null;
      }
      const s = this.statement(this.topic, m.phase === 'end');
      if (!s || (s.seq === 0)) return;
      const same = this.sent && this.sent.seq === s.seq && this.sent.body === s.body;
      if (same && t - this.sentAt < 2) return;
      if (this.best && this.best.s.topic === s.topic && this.best.s.seq >= s.seq) return; // already both signed
      if (!same) this.sent = s;
      this.sentAt = t;
      g.net.send('hs', { t: s.topic, q: s.seq, b: s.body, g: sign(s, this.secret) }, o.id);
      return;
    }
    const p = this.pending;
    if (!p) return;
    const s = this.statement(p.t, p.q >= FINAL);
    if (!s || s.seq !== p.q || s.body !== p.b) return; // our scoreboard has not caught up, or does not agree
    if (!check(s, g.players.get(g.hostId)?.hk, p.g)) { this.pending = null; return; }
    this.pending = null;
    const mine = sign(s, this.secret);
    g.net.send('hs', { t: s.topic, q: s.seq, g: mine }, g.hostId);
    this.keep(s, { [this.key]: mine, [g.players.get(g.hostId).hk]: p.g });
  }

  onMsg(d, from) {
    const g = this.game, o = this.rival();
    if (!o || o.id !== from || !d || typeof d.t !== 'string' || !Number.isInteger(d.q)) return;
    if (!g.isHost) {
      if (from === g.hostId && typeof d.b === 'string') this.pending = d;
      return;
    }
    const s = this.sent;
    if (!s || s.topic !== d.t || s.seq !== d.q || !check(s, o.hk, d.g)) return;
    this.keep(s, { [this.key]: sign(s, this.secret), [o.hk]: d.g });
  }

  // the other player left: keep the last score both signed
  left() { if (this.best) this.hand(this.best.s.topic); }
}
