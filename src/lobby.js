// Who is online right now. Every open game says "I'm here" on one shared channel every few seconds, so the menu can
// list real players, join their public match, invite them into one, or find a match with one tap (no room code).
// There is no server: the channel lives on the same public MQTT brokers the online rooms fall back to.
// Only a callsign, a colour and what you are doing are sent. The code of a private room is never sent.
// Everything that arrives comes from strangers, so every field is cleaned in `clean` before anything else sees it.
import { RELAY_BROKERS } from './net.js';

const TOPIC = 'emerge/v2/lobby', BEAT = 6000, GONE = 20000, MAX_SEEN = 300;
export const PUBLIC_MAX = 8;                       // people in one public match (every player links to every other)
const rid = () => Math.random().toString(36).slice(2, 10);
const code = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const word = (v) => String(v || '').replace(/[^a-z0-9]/gi, '').slice(0, 12);
const text = (v) => String(v || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 16);
const cap = (v) => Math.max(2, Math.min(PUBLIC_MAX, (v | 0) || PUBLIC_MAX));          // people one match takes
const STATES = ['menu', 'find', 'bots', 'room'];

function clean(m) {
  return {
    id: word2(m.f), name: text(m.n) || 'Player', color: /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#ffc629',
    state: STATES.includes(m.s) ? m.s : 'menu', room: code(m.r), map: word(m.m), mode: word(m.o),
    count: Math.max(1, Math.min(16, m.k | 0)), host: !!m.h, cap: cap(m.x), real: !!m.b, want: word(m.w), only: word(m.g),
  };
}
const word2 = (v) => String(v || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);

// one tab talking to another in the same browser (?local=1, used by the tests)
function localWire(onMsg, onUp) {
  const ch = new BroadcastChannel('emerge-lobby'); ch.onmessage = (e) => onMsg(e.data); setTimeout(onUp, 0);
  return { send: (s) => ch.postMessage(s), up: () => true, stop: () => ch.close() };
}
function brokerWire(urls, onMsg, onUp) {
  const list = []; let dead = false;
  import('mqtt').then(({ default: mqtt }) => {
    if (dead) return;
    for (const url of urls) {
      let c; try { c = mqtt.connect(url, { clean: true, connectTimeout: 8000, reconnectPeriod: 8000, keepalive: 30, queueQoSZero: false, clientId: 'el' + rid() + rid() }); } catch { continue; }
      const b = { c, up: false }; list.push(b);
      c.on('connect', () => c.subscribe(TOPIC, { qos: 0 }, (err) => { if (!err) { b.up = true; onUp(); } }));
      c.on('close', () => { b.up = false; }); c.on('error', () => { });
      c.on('message', (t, buf) => { if (t === TOPIC && buf.length < 600) onMsg(new TextDecoder().decode(buf)); });
    }
  }).catch(e => console.warn('[lobby] unavailable', e));
  return { send: (s) => { for (const b of list) if (b.up) { try { b.c.publish(TOPIC, s, { qos: 0 }); } catch { } } }, up: () => list.some(b => b.up), stop: () => { dead = true; for (const b of list) { try { b.c.end(true); } catch { } } } };
}

// me() -> { name, color, state, room, map, mode, count, host, hidden }: what to tell the others, asked at every beat
export function createLobby({ me, onChange = () => { }, onInvite = () => { }, onDecline = () => { }, local = false, relays = RELAY_BROKERS }) {
  const id = 'E' + rid() + rid(), seen = new Map(); let wire = null, seq = Date.now(), timer = 0, lastBeat = 0, since = 0, answer = 0, shown = false;
  const muted = new Map();                         // who may not invite me again yet
  const put = (o) => { if (wire) wire.send(JSON.stringify({ ...o, f: id, q: ++seq })); };
  function beat() {
    const s = me(); lastBeat = Date.now();
    if (s.hidden) { if (shown) put({ t: 'bye' }); shown = false; return; }
    shown = true;
    put({ t: 'on', n: s.name, c: s.color, s: s.state, r: s.room || undefined, m: s.map, o: s.mode, k: s.count, h: s.host ? 1 : undefined, x: s.room ? s.cap : undefined, b: s.room && s.real ? 1 : undefined, w: s.want || undefined, g: s.only || undefined });
  }
  function onMsg(raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const from = m && typeof m === 'object' && word2(m.f); if (!from || from === id) return;
    if (m.t === 'hi') { if (!answer) answer = setTimeout(() => { answer = 0; beat(); }, 100 + Math.random() * 700); return; }   // someone new asked who is here
    if (m.t === 'bye') { if (seen.delete(from)) onChange(); return; }
    if (m.t === 'on') {
      const old = seen.get(from); if (old && m.q <= old.q) return;       // the same message arrives once per broker
      if (!old && seen.size >= MAX_SEEN) return;
      const p = clean(m); p.q = +m.q || 0; p.at = Date.now(); p.first = old ? old.first : p.at; seen.set(from, p); onChange(); return;
    }
    if (m.to !== id) return;
    const p = seen.get(from); if (!p) return;                            // only from someone who is on the list
    if (m.t === 'inv' && code(m.r)) {
      if ((muted.get(from) || 0) > Date.now()) return; muted.set(from, Date.now() + 30000);
      onInvite({ from, name: p.name, color: p.color, room: code(m.r), map: word(m.m), mode: word(m.o), cap: cap(m.x), real: !!m.b });
    } else if (m.t === 'no') onDecline(p);
  }
  function tick() {
    const t = Date.now(); let gone = false;
    for (const [k, p] of seen) if (t - p.at > GONE) { seen.delete(k); gone = true; }
    if (gone) onChange();
    if (t - lastBeat >= BEAT) beat();
  }
  const api = {
    id,
    start() {
      if (wire) return; const up = () => { since = since || Date.now(); put({ t: 'hi' }); beat(); onChange(); };
      wire = local ? localWire(onMsg, up) : brokerWire(relays, onMsg, up); timer = setInterval(tick, 1000);
    },
    stop() { if (!wire) return; put({ t: 'bye' }); clearInterval(timer); const w = wire; wire = null; since = 0; seen.clear(); setTimeout(() => w.stop(), 150); onChange(); },
    get connected() { return !!wire && wire.up(); },
    beat, bye() { put({ t: 'bye' }); lastBeat = Date.now(); },
    // people first in a match you can join, then those waiting in the menu, then those busy
    players() {
      const rank = (p) => p.room ? 0 : p.state === 'find' ? 1 : p.state === 'menu' ? 2 : p.state === 'bots' ? 3 : 4;
      return [...seen.values()].sort((a, b) => rank(a) - rank(b) || a.first - b.first);
    },
    // public matches with space, fullest first (then by code, so everyone searching picks the same one)
    rooms() {
      const by = new Map();
      for (const p of seen.values()) { if (p.state !== 'room' || !p.room) continue; const r = by.get(p.room); if (!r || (p.host && !r.host)) by.set(p.room, p); }
      return [...by.values()].filter(r => r.count < r.cap).sort((a, b) => b.count - a.count || (a.room < b.room ? -1 : 1));
    },
    invite(to, m) { put({ t: 'inv', to, r: m.room, m: m.map, o: m.mode, x: m.cap, b: m.real ? 1 : undefined }); },
    decline(to) { muted.set(to, Date.now() + 180000); put({ t: 'no', to }); },
    // One tap: the best public match, or null when this player should open one for the others to join.
    // kind: 'duel' (one opponent), 'real' (no bots) or 'mixed'; only: a mode to stick to, or ''.
    async find(cancelled = () => false, { kind = 'mixed', only = '' } = {}) {
      const fits = (r) => (r.cap === 2) === (kind === 'duel') && (kind !== 'real' || r.real) && (kind === 'duel' || !only || r.mode === only);
      const open = () => api.rooms().filter(fits);
      const rival = (p) => p.state === 'find' && p.id < id && p.want === kind && (kind === 'duel' || !only || !p.only || p.only === only);
      const wait = (ms) => new Promise(r => setTimeout(r, ms)), t0 = Date.now();
      while (!api.connected && Date.now() - t0 < 9000 && !cancelled()) await wait(150);
      if (!api.connected) return null;
      beat(); put({ t: 'hi' });
      for (const end = Math.max(Date.now() + 1400, since + 2200); Date.now() < end && !cancelled();) { if (open().length) break; await wait(150); }
      if (cancelled()) return null;
      if (open().length) return open()[0];
      // several people searching at once: the lowest id opens the match and the rest wait for it
      if ([...seen.values()].some(rival)) {
        for (const end = Date.now() + 9000; Date.now() < end && !cancelled();) { if (open().length) return open()[0]; await wait(200); }
      }
      return null;
    },
  };
  return api;
}
