import * as THREE from 'three';
import { Game } from './game.js';
import { initAudio, setVolume, sfx } from './audio.js';
import { LocalNet, RtcNet } from './net.js';
import { COLORS, WEAPONS, GUNS, PRIMARIES, SECONDARIES, DEFAULT_LOADOUT, PUBLIC_URL } from './config.js';
import { ICONS } from './hud.js';
import { ACTIONS, RISKY, loadBinds, buildMap, keyName } from './keybinds.js';
import { setPanelKey } from './panels.js';
import { DIFFICULTIES } from './bots.js';
import { MenuPreview } from './preview.js';
import { MAP_LIST, PLANT_MAPS, ZONE_MAPS, CLASSIC_MAPS, ROYALE_MAPS } from './maps/index.js';
import { CHARACTERS, CHAR_IDS, charOf } from './characters.js';
import { music } from './music.js';
import { ambience } from './ambience.js';
import { createLobby, PUBLIC_MAX } from './lobby.js';
import { MODES, MODE_LIST, RULE_OPTIONS, defaultRules, resolveRules, fmtTime, fmtLimit, timeOptions } from './modes.js';
import { stepMovement, makeMoveState, emptyInput } from './movement.js';
import { initGamepad, pollGamepad, padInfo, padActive, padLabels } from './gamepad.js';
import { createTouchController } from './touch.js';
import { createTouchLayout } from './touchedit.js';
import { createPadPage } from './padui.js';
import { gunPictures } from './viewmodel.js';
import { initGnoUi } from './gnoui.js';
import { MAP_ART, MODE_ART, MODE_TAG } from './matchart.js';
import { fitPages } from './fit.js';
import { playStory } from './story.js';
import { GRASS } from './organics.js';
import { DEVICE } from './device.js';
import { xmasUi } from './xmas.js';
import { myShirt } from './season.js';
const isNativeApp = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('emerge.' + k) ?? localStorage.getItem('hoptown.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('emerge.' + k, JSON.stringify(v)); } catch { } },
};

const params = new URLSearchParams(location.search);
const savedQuality = store.get('quality', null);
const settings = {
  sens: store.get('sens', 1), padSens: store.get('padSens', 1), touchSens: store.get('touchSens', 1),
  fov: store.get('fov', 80), volume: store.get('volume', 0.6), music: store.get('music', 0.45),
  quality: savedQuality ?? 'medium', invert: store.get('invert', false), assist: store.get('assist', true), showFps: store.get('showFps', false),
  touch: store.get('touch', 'auto'), view: store.get('view', 'fp') === 'tp' ? 'tp' : 'fp',
};

let game = null;
let touchMode = false;
let resScale = 1, slow = 0, fast = 0, noShadow = false;   // phones only: drop shadows, then resolution (never under 1x), when the GPU can't keep up
const coarseMq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
// A phone or tablet, whatever its browser claims: some report a fine pointer, and iPads say they are Macs.
function isHandheld() {
  if (params.get('touch') === '1' || (coarseMq && coarseMq.matches)) return true;
  if (!(navigator.maxTouchPoints > 0)) return false;
  const ua = navigator.userAgent || '';
  return !!(navigator.userAgentData && navigator.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
function computeTouchMode() {
  return params.get('touch') === '1' || settings.touch === 'on' || (settings.touch === 'auto' && isHandheld());
}
function updateTouchMode() {
  const was = touchMode; touchMode = computeTouchMode();
  DEVICE.kind = /^(apk|phone|desktop)$/.test(params.get('device')) ? params.get('device') : isNativeApp() ? 'apk' : touchMode ? 'phone' : 'desktop';   // which graphics weight this device gets
  GRASS.lite = DEVICE.p.grass === 'lite';   // maps built from now on use the light grass
  if (was !== touchMode && typeof applyQuality === 'function' && renderer) applyQuality();   // phones get their own resolution cap
  document.body.classList.toggle('touch', touchMode);
  if (game && touchMode) game.altInput = true;
  if (game) applyKeyLabels();
}
if (coarseMq && coarseMq.addEventListener) coarseMq.addEventListener('change', updateTouchMode);

const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('test') });
function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  const q = settings.quality;
  // phone screens are dense: past ~1.5x the extra pixels cost a lot of battery and frames for little you can see
  const P = DEVICE.p, small = DEVICE.kind !== 'desktop';
  // never under one rendered pixel per screen pixel (CSS px): below that everything goes soft
  renderer.setPixelRatio(Math.max(Math.min(dpr, 1), Math.min(dpr, P.cap[q] || P.cap.medium) * (small ? resScale : 1)));
  const shadows = !!P.shadow[q] && !(small && noShadow);
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = q === 'high' && P.softShadow ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (game) {
    game.sun.castShadow = shadows;
    const sm = P.shadow[q] || 512;
    if (game.sun.shadow.mapSize.x !== sm) { game.sun.shadow.mapSize.set(sm, sm); if (game.sun.shadow.map) { game.sun.shadow.map.dispose(); game.sun.shadow.map = null; } }
    // materials rebuild only when lighting really changed: a resolution step must not recompile every shader
    const key = q + shadows + DEVICE.kind; if (game._qKey !== undefined && game._qKey !== key) game.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); });
    game._qKey = key;
    game.onResize();
  }
}
applyQuality();
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

let last = performance.now();
updateTouchMode();
window.__emerge = window.__hoptown = { get game() { return game; }, get lobby() { return lobby; }, music, ambience };

// ---------------------------------------------------------------- menu
function randName() { return ['Hopper', 'Strafe', 'Glide', 'Swift', 'Flick', 'Dash', 'Zip', 'Vault'][Math.floor(Math.random() * 8)] + Math.floor(Math.random() * 90 + 10); }
$('name').value = store.get('name', randName());
let color = store.get('color', COLORS[1]);
let hero = charOf(store.get('char', 'fox'));
const preview = new MenuPreview($('preview'));
const sw = $('swatches');
let extraColors = [];
function paintMenuSwatches() {
  sw.innerHTML = '';
  [...COLORS, ...extraColors].forEach(c => {
    const b = document.createElement('button');
    b.className = 'sw' + (c.toLowerCase() === String(color).toLowerCase() ? ' on' : ''); b.style.background = c; b.type = 'button';
    b.title = 'Suit colour'; b.setAttribute('aria-label', 'Suit colour ' + c);
    b.onclick = () => { color = c; store.set('color', c); paintMenuSwatches(); paintHero(true); };
    sw.appendChild(b);
  });
}
paintMenuSwatches();
// ---- character picker
let faces = null, faceJob = 0, storyOn = false;
// portraits arrive one by one once the menu is up; a new colour or a match starting cancels the rest
function drawFaces() {
  const job = ++faceJob; faces = {};
  $('char-grid').innerHTML = CHAR_IDS.map(id => `<button type="button" class="face" role="radio" data-char="${id}" title="${CHARACTERS[id].name}" aria-label="${CHARACTERS[id].name}"><img alt="" hidden></button>`).join('');
  MenuPreview.portraits(color, (id, url) => { if (job !== faceJob) return; faces[id] = url; const im = document.querySelector(`.face[data-char="${id}"] img`); if (im) { im.src = url; im.hidden = false; } if (id === hero) $('hp-face').src = url; }, () => !storyOn && job === faceJob).catch(e => console.warn('portraits', e));
}
function paintHero(recolour = false) {
  const C = CHARACTERS[hero];
  $('hero-kind').textContent = C.kind; $('hero-name').textContent = C.name; $('hero-line').textContent = C.line;
  if (!faces || recolour) {
    drawFaces();
  }
  document.querySelectorAll('.face').forEach(b => { const on = b.dataset.char === hero; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  $('hp-face').src = faces[hero] || '';
  preview.setHero(hero, color);
}
$('char-grid').addEventListener('click', (e) => { const b = e.target.closest('.face'); if (!b) return; hero = b.dataset.char; store.set('char', hero); sfx.ui(); paintHero(); });

// first launch of the toy-scale worlds: start on them once, then remember whatever the player picks
const FRESH = params.has('test') ? { map: 'maple', mode: 'ffa', bots: 5 } : { map: 'garden', mode: 'zones', bots: 11 };
if (!params.has('test') && !store.get('worlds3', false)) { store.set('worlds3', true); for (const k of ['map', 'mode', 'bots']) store.set(k, FRESH[k]); }
$('bots').value = store.get('bots', FRESH.bots); $('bots-val').textContent = $('bots').value;
$('bots').oninput = () => { $('bots-val').textContent = $('bots').value; };
let diffIdx = DIFFICULTIES.indexOf(store.get('difficulty', 'medium'));
if (diffIdx < 0) diffIdx = 1;
function paintSeg() {
  for (const seg of [$('diff-seg'), $('pause-seg')]) seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.d === diffIdx));
}
for (const seg of [$('diff-seg'), $('pause-seg')]) seg.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  diffIdx = +b.dataset.d; store.set('difficulty', DIFFICULTIES[diffIdx]); paintSeg();
  if (game && game.isHost) game.setDifficulty(DIFFICULTIES[diffIdx]);
});
paintSeg();
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === t));
  document.querySelectorAll('.tab-body').forEach(x => x.classList.toggle('on', x.id === 'tab-' + t.dataset.tab));
  if (t.dataset.tab === 'armory') drawGuns();
  document.body.classList.toggle('gno-open', t.dataset.tab === 'gno');
  fitPages(); checkTurn();
}));
// ---- map + mode selection
let selMap = store.get('map', FRESH.map); if (!MAP_LIST.find(m => m.id === selMap)) selMap = FRESH.map;
let selMode = store.get('mode', FRESH.mode); if (!MODES[selMode]) selMode = 'ffa';
const mapsFor = (mode) => MODES[mode].plant ? PLANT_MAPS : MODES[mode].zones ? ZONE_MAPS : MODES[mode].royale ? ROYALE_MAPS : MAP_LIST.map(m => m.id);
const mapOk = (map, mode) => mapsFor(mode).includes(map);
const whyNot = (mode) => `${MODES[mode].name} needs ${mapsFor(mode).map(id => MAP_LIST.find(m => m.id === id).name).join(' or ')}`;
if (!mapOk(selMap, selMode)) selMap = mapsFor(selMode)[0];
$('pause-mode-seg').innerHTML = MODE_LIST.map(m => `<button type="button" data-m="${m}" title="${MODES[m].name}">${MODES[m].short}</button>`).join('');
$('mode-seg').innerHTML = MODE_LIST.map(m => `<button type="button" role="radio" class="modecard" data-m="${m}">${MODE_ART[m]}<b><span class="mc-full">${MODES[m].name}</span><span class="mc-short">${MODES[m].name.length > 12 ? MODES[m].short : MODES[m].name}</span></b><small>${MODE_TAG[m]}</small></button>`).join('');
$('map-sel').innerHTML = MAP_LIST.map((m) => `<button type="button" role="radio" class="mapbtn" data-map="${m.id}">${MAP_ART[m.id] || ''}<b>${m.name}</b></button>`).join('');
$('pause-map-seg').classList.add('seg2');
$('pause-map-seg').innerHTML = MAP_LIST.map(m => `<button type="button" data-map="${m.id}">${m.name}</button>`).join('');
let pMap = selMap, pMode = selMode;
// ---- match rules (time / score / respawn), remembered per mode
const savedRules = store.get('rules', {});
const rulesFor = (mode) => resolveRules(mode, savedRules[mode]);
let pRules = rulesFor(selMode);
const RULE_ROWS = [
  { k: 'time', label: (m) => m === 'plant' ? 'ROUND TIME' : 'TIME LIMIT', list: (mode) => timeOptions(mode), fmt: (v) => fmtTime(v) },
  { k: 'limit', label: (m) => m === 'plant' ? 'ROUNDS TO WIN' : 'SCORE LIMIT', list: (mode) => RULE_OPTIONS.limit[mode], fmt: (v, mode) => fmtLimit(mode, v) },
  { k: 'respawn', label: () => 'RESPAWN', list: () => RULE_OPTIONS.respawn, fmt: (v) => `${v} SEC`, skip: (m) => m === 'plant' },
];
function paintRules(el, mode, rules) {
  const def = defaultRules(mode);
  el.style.gridTemplateColumns = mode === 'plant' ? 'repeat(2, 1fr)' : '';
  el.innerHTML = RULE_ROWS.filter(r => !(r.skip && r.skip(mode))).map(r => {
    const list = r.list(mode), i = list.indexOf(rules[r.k]);
    return `<div class="step${rules[r.k] !== def[r.k] ? ' custom' : ''}"><small>${r.label(mode)}</small><button type="button" data-k="${r.k}" data-d="-1"${i <= 0 ? ' disabled' : ''}>−</button><b>${r.fmt(rules[r.k], mode)}</b><button type="button" data-k="${r.k}" data-d="1"${i >= list.length - 1 ? ' disabled' : ''}>+</button></div>`;
  }).join('');
}
function stepRule(rules, mode, k, d) {
  const list = RULE_ROWS.find(r => r.k === k).list(mode);
  const i = Math.max(0, Math.min(list.length - 1, list.indexOf(rules[k]) + d));
  rules[k] = list[i];
}
$('rules').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const r = rulesFor(selMode); stepRule(r, selMode, b.dataset.k, +b.dataset.d);
  savedRules[selMode] = r; store.set('rules', savedRules); paintSel();
});
$('pause-rules').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  stepRule(pRules, pMode, b.dataset.k, +b.dataset.d); paintSel();
});
function paintSel() {
  document.querySelectorAll('#map-sel .mapbtn').forEach(b => { b.classList.toggle('on', b.dataset.map === selMap); b.classList.toggle('na', !mapOk(b.dataset.map, selMode)); b.title = mapOk(b.dataset.map, selMode) ? '' : whyNot(selMode); });
  document.querySelectorAll('#pause-map-seg button').forEach(b => { b.classList.toggle('na', !mapOk(b.dataset.map, pMode)); });
  document.querySelectorAll('#mode-seg button').forEach(b => { b.classList.toggle('on', b.dataset.m === selMode); b.setAttribute('aria-checked', String(b.dataset.m === selMode)); });
  document.querySelectorAll('#map-sel .mapbtn').forEach(b => b.setAttribute('aria-checked', String(b.dataset.map === selMap)));
  const mi = MAP_LIST.findIndex(m => m.id === selMap);
  $('mode-blurb').textContent = MODES[selMode].blurb;
  $('mc-mode').textContent = MODES[selMode].name; $('mc-map').textContent = MAP_LIST[mi].name; $('mc-art').innerHTML = MAP_ART[selMap] || '';
  { const r = rulesFor(selMode); $('mc-rules').textContent = `${fmtTime(r.time)} · ${fmtLimit(selMode, r.limit)}`.toLowerCase(); }
  document.querySelectorAll('#pause-map-seg button').forEach(b => b.classList.toggle('on', b.dataset.map === pMap));
  document.querySelectorAll('#pause-mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.m === pMode));
  paintRules($('rules'), selMode, rulesFor(selMode));
  paintRules($('pause-rules'), pMode, pRules);
  $('pause-rules-sum').textContent = rulesSummary(pMode, pRules);
}
function rulesSummary(mode, r) {
  return mode === 'plant'
    ? `FIRST TO ${r.limit} ROUNDS · ${fmtTime(r.time)} A ROUND`
    : `${fmtTime(r.time)} · ${fmtLimit(mode, r.limit)} · RESPAWN ${r.respawn}s`;
}
// small gear buttons open the rules popovers
function wirePop(btnId, popId) {
  const btn = $(btnId), pop = $(popId);
  const set = (open) => { pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(pop.hidden); });
  pop.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('[data-close]')) set(false); });
  document.addEventListener('click', () => set(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) set(false); });
}
// the match picker: modes, worlds and rules on one screen
const openPicker = (open) => { $('picker').hidden = !open; $('match-card').setAttribute('aria-expanded', String(open)); if (open && !padActive()) document.querySelector('#mode-seg .on').focus({ preventScroll: true }); else if (!open && !padActive()) $('match-card').focus({ preventScroll: true }); };
$('match-card').addEventListener('click', () => openPicker(true));
for (const id of ['picker-x', 'picker-done']) $(id).addEventListener('click', () => openPicker(false));
$('picker').addEventListener('click', (e) => { if (e.target === $('picker')) openPicker(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('picker').hidden) openPicker(false); });
$('lo-btn').addEventListener('click', () => {
  const t = document.querySelector('.tab[data-tab="armory"]');
  if (t) t.click();
});
function setPlaySub(id) {
  document.querySelectorAll('.play-sub').forEach(x => x.classList.toggle('on', x.dataset.psub === id));
  document.querySelectorAll('.play-pane').forEach(x => x.classList.toggle('on', x.id === 'psub-' + id));
}
document.querySelectorAll('.play-sub').forEach(b => b.addEventListener('click', () => setPlaySub(b.dataset.psub)));
wirePop('pause-rules-btn', 'pause-rules-pop');
$('map-sel').addEventListener('click', (e) => { const b = e.target.closest('.mapbtn'); if (!b) return; if (!mapOk(b.dataset.map, selMode)) { selMode = CLASSIC_MAPS.includes(b.dataset.map) ? 'ffa' : 'zones'; store.set('mode', selMode); } selMap = b.dataset.map; store.set('map', selMap); paintSel(); preview.setMap(selMap); });
$('mode-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; selMode = b.dataset.m; store.set('mode', selMode); if (!mapOk(selMap, selMode)) { selMap = mapsFor(selMode)[0]; store.set('map', selMap); preview.setMap(selMap); } paintSel(); });
$('pause-map-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; pMap = b.dataset.map; if (!mapOk(pMap, pMode)) { pMode = 'ffa'; pRules = rulesFor(pMode); } paintSel(); });
$('pause-mode-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (pMode !== b.dataset.m) { pMode = b.dataset.m; pRules = rulesFor(pMode); } if (!mapOk(pMap, pMode)) pMap = mapsFor(pMode)[0]; paintSel(); });
$('apply-match').onclick = () => {
  if (!game || !game.isHost) return;
  game.applyMatchSettings(pMap, pMode, true, { ...pRules });
  selMap = pMap; selMode = pMode; store.set('map', selMap); store.set('mode', selMode);
  savedRules[pMode] = { ...pRules }; store.set('rules', savedRules); paintSel();
  $('pause').style.display = 'none'; resumeGame(true);
};

preview.mapId = selMap;
paintSel(); paintHero();
// the opening story: once for a new player (never over an invite link), and again from Settings whenever they like
function story() {
  if (storyOn || game) return; storyOn = true; store.set('story', 1); preview.stop();
  playStory({ hero, color, settings }).catch(() => { $('story').hidden = true; }).then(() => { storyOn = false; drawFaces(); if (!game && !params.has('nopreview')) preview.start(); });
}
$('story-again').onclick = story;
if (params.has('story') || (!params.has('test') && !params.get('room') && !store.get('story', 0) && !matchMedia('(prefers-reduced-motion: reduce)').matches)) story();
else if (!params.has('nopreview')) preview.start();
// room codes are case-insensitive: everything is upper-cased and stripped to A–Z / 0–9
const normRoom = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
$('room').value = normRoom(params.get('room'));
$('room').addEventListener('input', () => { const el = $('room'), at = el.selectionStart, v = normRoom(el.value); if (v !== el.value) { el.value = v; try { el.setSelectionRange(at, at); } catch { } } });

function bindRange(id, key, fmt = (v) => v) {
  const el = $(id), out = $(id + '-val');
  el.value = settings[key]; out.textContent = fmt(settings[key]);
  el.oninput = () => { settings[key] = parseFloat(el.value); out.textContent = fmt(settings[key]); store.set(key, settings[key]); if (key === 'volume') setVolume(settings.volume); if (key === 'music') { music.setVolume(settings.music); ambience.setVolume(settings.music); } };
}
bindRange('sens', 'sens', v => (+v).toFixed(2));
bindRange('padSens', 'padSens', v => (+v).toFixed(2));
bindRange('touchSens', 'touchSens', v => (+v).toFixed(2));
bindRange('fov', 'fov', v => Math.round(v));
bindRange('volume', 'volume', v => Math.round(v * 100) + '%');
bindRange('music', 'music', v => Math.round(v * 100) + '%');
const qSeg = $('quality-seg');
const paintQ = () => qSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.q === settings.quality));
qSeg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.quality = b.dataset.q; store.set('quality', settings.quality); paintQ(); applyQuality(); });
paintQ();
const tSeg = $('touch-seg');
const paintT = () => tSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === settings.touch));
tSeg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.touch = b.dataset.t; store.set('touch', settings.touch); paintT(); updateTouchMode(); });
paintT();
$('kblock').checked = !!store.get('kblock', false); $('kblock').onchange = () => store.set('kblock', $('kblock').checked);
async function enterLockedFullscreen() {
  if (!$('kblock').checked) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock();
  } catch { }
}
$('showfps').checked = settings.showFps; $('showfps').onchange = () => { settings.showFps = $('showfps').checked; store.set('showFps', settings.showFps); $('fps').style.display = settings.showFps ? '' : 'none'; };
$('fps').style.display = settings.showFps ? '' : 'none';
$('assist').checked = settings.assist; $('assist').onchange = () => { settings.assist = $('assist').checked; store.set('assist', settings.assist); };
$('invert').checked = settings.invert; $('invert').onchange = () => { settings.invert = $('invert').checked; store.set('invert', settings.invert); };

// ---- loadout (non-economy modes)
let loadout = { ...DEFAULT_LOADOUT, ...store.get('loadout', {}) };
if (!PRIMARIES.includes(loadout.primary)) loadout.primary = DEFAULT_LOADOUT.primary;
if (!SECONDARIES.includes(loadout.secondary)) loadout.secondary = DEFAULT_LOADOUT.secondary;
const WTAG = { rifle: 'All-round', smg: 'Fast, up close', shotgun: 'One pump, up close', sniper: 'Long range, scoped', volt: 'Lightning jumps to a second enemy', lmg: '60 rounds, slow feet', rail: 'Two hits, goes through a line', pistol: 'Sidearm, quick', hcannon: 'Sidearm, hits hard', firefly: 'Sidearm, full auto' };
function weaponStats(id) {
  const w = WEAPONS[id];
  const dmg = Math.min(100, Math.round(((w.damage * (w.pellets || 1)) / 120) * 100));
  const rpm = Math.min(100, Math.round(((1 / w.interval) / 16) * 100));
  const mag = Math.min(100, Math.round((w.mag / 32) * 100));
  return `<div class="w-stats">
    <div class="w-stat"><span>DMG</span><i><b style="width:${dmg}%"></b></i></div>
    <div class="w-stat"><span>RATE</span><i><b style="width:${rpm}%"></b></i></div>
    <div class="w-stat"><span>MAG</span><i><b style="width:${mag}%"></b></i></div>
  </div>`;
}
let gunPics = {}, gunJob = 0, gunCol = '';
function drawGuns() {   // the first time the Armory opens, and again after a colour change
  if (gunCol === color || params.has('nopics')) return; gunCol = color; const job = ++gunJob;
  gunPictures(color, GUNS, (id, url) => { gunPics[id] = url; const el = document.querySelector(`#tab-armory [data-w="${id}"]`); if (el) { const old = el.querySelector('svg, img'), im = new Image(); im.alt = ''; im.src = url; old.replaceWith(im); } }, () => job === gunJob && !game);
}
function paintLoadout() {
  const tile = (w, slot) => `<button type="button" class="lo-tile${loadout[slot] === w ? ' on' : ''}" data-w="${w}" data-slot="${slot}">${gunPics[w] ? `<img alt="" src="${gunPics[w]}">` : ICONS[w]}<span>${WEAPONS[w].name}</span><small>${WTAG[w]}</small>${weaponStats(w)}</button>`;
  $('lo-primary').innerHTML = PRIMARIES.map(w => tile(w, 'primary')).join('');
  $('lo-secondary').innerHTML = SECONDARIES.map(w => tile(w, 'secondary')).join('');
  const sum = `${WEAPONS[loadout.primary].name} + ${WEAPONS[loadout.secondary].name}`;
  $('lo-sum').textContent = sum;
  if ($('armory-sum')) $('armory-sum').textContent = sum;
}
function setMenuLoadout(lo) { loadout = { ...loadout, ...lo }; store.set('loadout', loadout); paintLoadout(); }
$('tab-armory').addEventListener('click', (e) => { const b = e.target.closest('.lo-tile'); if (!b) return; setMenuLoadout({ [b.dataset.slot]: b.dataset.w }); });
paintLoadout();

// ---- optional Gno.land integration (wallet, on-chain profile, leaderboard, trophies, wagers)
xmasUi();
const gnoUi = initGnoUi({
  getColor: () => color,
  getCallsign: () => $('name').value,
  getLoadout: () => ({ ...loadout }),
  getSelection: () => ({ map: selMap, mode: selMode, room: $('room').value }),
  setRoom: (code) => { $('room').value = normRoom(code); },
  launchOnline: (code, mapId, modeId) => {
    if (mapId && MAP_LIST.some(m => m.id === mapId)) { selMap = mapId; store.set('map', selMap); preview.setMap(selMap); }
    if (modeId && MODES[modeId]) { selMode = modeId; store.set('mode', selMode); }
    $('room').value = normRoom(code);
    paintSel();
    start('online');                       // a wager room is never listed for strangers
  },
  setExtraColors: (list) => { const k = list.join(); if (k !== extraColors.join()) { extraColors = list; paintMenuSwatches(); } },
  applyProfile: (p) => {
    $('name').value = p.callsign; store.set('name', p.callsign);
    color = p.color; store.set('color', color); paintMenuSwatches(); paintHero(true);
    setMenuLoadout({ primary: p.primary, secondary: p.secondary });
  },
});

function commonOpts() {
  const name = ($('name').value || 'Player').trim().slice(0, 16) || 'Player';
  store.set('name', name);
  store.set('bots', +$('bots').value);
  store.set('difficulty', DIFFICULTIES[diffIdx]);
  return { name, color, char: hero, settings, bots: +$('bots').value, difficulty: DIFFICULTIES[diffIdx], map: selMap, mode: selMode, rules: rulesFor(selMode), loadout: { ...loadout }, onLoadout: (lo) => setMenuLoadout(lo),
    panelCursor: (open) => { if (!game || game.forceInput) return; game.cursorFree = open; if (open) { if (document.pointerLockElement) document.exitPointerLock(); } else if (!touchMode && !padActive()) lock(); },
    onView: (v) => setView(v) };
}

function randRoom() { return Math.random().toString(36).slice(2, 7).toUpperCase(); }

async function enterTouchLandscape() {
  if (!touchMode && !isHandheld()) return;
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { }
  try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch { }
}

// pub: the match is listed for everyone online. room / map / mode: go straight to this match instead of the menu's pick
async function start(mode, { pub = false, room: toRoom = '', map = '', mode: toMode = '', fresh = false, cap = 0, real = false, duel = false } = {}) {
  enterLockedFullscreen();
  enterTouchLandscape();
  initAudio(); setVolume(settings.volume); ambience.warm(selMap);
  const opts = commonOpts();
  if (mode === 'online') {
    let room = normRoom(toRoom || $('room').value);
    if (!room) room = randRoom();
    if (!toRoom) $('room').value = room;
    if (MODES[toMode] && mapOk(map, toMode)) { opts.map = map; opts.mode = toMode; opts.rules = rulesFor(toMode); }
    if (duel) { opts.mode = 'ffa'; opts.map = mapOk(opts.map, 'ffa') ? opts.map : 'maple'; opts.rules = { ...rulesFor('ffa'), limit: 10, time: 300 }; }
    opts.cap = pub ? cap || PUBLIC_MAX : 0; opts.realOnly = !!real;
    if (real) opts.bots = duel ? 1 : 3;                // practice partners, gone once somebody real is here
    else if (pub) opts.bots = Math.max(5, opts.bots);  // never an empty world while the first players arrive
    say(fresh ? 'Opening a match…' : toRoom ? 'Joining the match…' : 'Connecting to room ' + room + '…');
    const net = (params.has('local') ? new LocalNet() : new RtcNet());
    const testNet = params.has('test') ? { relays: params.get('relay') ? [params.get('relay')] : undefined, noP2P: params.has('nop2p') } : {};
    try { await net.connect(room, { deafMs: +(params.get('deaf') || 0), idPrefix: params.get('idp') || undefined, ...testNet }); }
    catch (e) { console.error(e); say('Could not connect: ' + (e.message || e)); return false; }
    opts.net = net; opts.roomCode = room;
    const url = new URL(location.href); url.searchParams.set('room', room);
    history.replaceState(null, '', url);
    say('');
  }
  publicRoom = mode === 'online' && pub;
  if (game) game.dispose();
  preview.stop();
  opts.shirt = myShirt();
  game = new Game(renderer, opts);
  game.onMatchEnd = (res) => gnoUi.onMatchEnd(res, game);
  game.onProof = (proof) => gnoUi.onProof(proof, game);
  if (touchMode) game.altInput = true;
  document.body.classList.add('ingame');
  $('menu').style.display = 'none';
  game.hud.show(true);
  if (publicRoom) game.hud.feedText(toRoom && !fresh ? 'Joining the match…' : 'Match open. Anyone online can join while you play', '#ffd60a');
  else if (opts.roomCode) game.hud.feedText(`Online room ${opts.roomCode}. Press Esc to copy the invite link`, '#ffd60a');
  lobby.beat();
  // no song in a match: the world's own sounds instead (wind, birds, the street, the sea...)
  music.stop(); ambience.setVolume(settings.music); ambience.play(game.mapId || selMap);
  applyKeyLabels();
  game.onKicked = (why) => { leaveToMenu(why || 'You were removed from the room by the host.'); };
  game.input.lastInput = performance.now();
  if (padActive()) game.altInput = true; else lock();
  resScale = 1; slow = 0; fast = 0; noShadow = false; applyQuality(); checkTurn();
  return true;
}

function leaveToMenu(msg = '') {
  publicRoom = false;
  touchCtrl.reset(true); music.stop(); ambience.stop();
  document.body.classList.remove('ingame');
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch { }
  if (game) { game.dispose(); game = null; }
  try { if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } catch { }
  clearInterval(pauseTimer);
  if (document.pointerLockElement) document.exitPointerLock();
  $('pause').style.display = 'none'; $('hud').style.display = 'none'; $('menu').style.display = 'block';
  preview.start();
  const url = new URL(location.href); url.searchParams.delete('room'); history.replaceState(null, '', url);
  say(msg); lobby.beat(); paintOnline();
}

// ---------------------------------------------------------------- who is online, one-tap matches and invites
function say(t) { $('status').textContent = t; }
// what the Online settings say, and what each kind of match means
const online = { kind: 'mixed', size: 8, only: false, invites: true, ...store.get('online', {}) };
const setOnline = (o) => { Object.assign(online, o); store.set('online', online); paintKinds(); lobby.beat(); };
const KINDS = { duel: () => ({ duel: true, real: true, cap: 2 }), real: () => ({ real: true, cap: online.size }), mixed: () => ({ cap: online.size }) };
let publicRoom = false, finding = 0, joining = false, showMe = !!store.get('showOnline', true);
const humans = () => game ? [...game.players.values()].filter(p => !p.isBot).length : 1;
const lobby = createLobby({
  local: params.has('local'), relays: params.get('relay') ? [params.get('relay')] : undefined,
  onChange: () => paintOnline(), onInvite: (v) => showInvite(v),
  onDecline: (p) => { if (game) game.hud.feedText(`${p.name} can’t play right now`, '#aaa'); },
  me: () => {
    const on = !!(game && game.net), open = on && publicRoom;
    return { name: ($('name').value || 'Player').trim(), color, state: finding ? 'find' : on ? 'room' : game ? 'bots' : 'menu', room: open ? game.roomCode : '', map: game ? game.mapId : selMap, mode: game ? game.mode : selMode,
      count: humans(), host: on && game.isHost, cap: open ? game.opts.cap : 0, real: open && game.opts.realOnly, want: finding ? online.kind : '', only: finding && online.only ? selMode : '', hidden: !open && !finding && (!showMe || document.hidden) };
  },
});
const mapName = (id) => (MAP_LIST.find(m => m.id === id) || { name: '' }).name, modeName = (id) => MODES[id] ? MODES[id].name : '';
const where = (p) => [p.cap === 2 && p.real ? '1 V 1' : modeName(p.mode), mapName(p.map)].filter(Boolean).join(' · ');
let onSig = '';
function paintOnline() {
  if (game) return;
  const all = lobby.players(), n = all.length, q = $('on-search').value.trim().toLowerCase();
  $('on-badge').hidden = !n; $('on-badge').textContent = n;
  const open = lobby.rooms().length;
  $('on-count').textContent = !lobby.connected ? 'Connecting…' : n ? `${n} player${n > 1 ? 's' : ''} online · ${open || 'no'} open match${open === 1 ? '' : 'es'}` : 'Nobody else online yet';
  $('on-dot').className = lobby.connected ? n ? 'on-yes' : 'on-wait' : '';
  $('on-search').hidden = n < 6 && !q;
  const rows = all.filter(p => !q || p.name.toLowerCase().includes(q)).slice(0, 60), full = (p) => p.count >= p.cap;
  const sig = JSON.stringify([lobby.connected, q, rows.map(p => [p.id, p.name, p.color, p.state, p.room, p.map, p.mode, p.count, p.cap, p.real])]);
  if (sig === onSig) return; onSig = sig;           // a tap must not land on a row that was just rebuilt
  $('on-list').replaceChildren(...rows.map(p => {
    const row = document.createElement('div'), dot = document.createElement('i'), t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small');
    row.className = 'on-row'; dot.style.background = p.color; b.textContent = p.name;
    s.textContent = p.room ? `${p.count}/${p.cap} · ${where(p)}` : p.state === 'room' ? 'In a private match' : p.state === 'find' ? 'Looking for a match' : p.state === 'bots' ? 'Playing with bots' : 'In the menu';
    t.append(b, s); row.append(dot, t);
    if (p.room || p.state !== 'room') {
      const act = document.createElement('button'); act.type = 'button'; act.className = 'mini'; act.dataset.id = p.id;
      act.textContent = p.room ? full(p) ? 'Full' : 'Join' : 'Invite'; act.disabled = !!p.room && full(p); act.setAttribute('aria-label', `${act.textContent} ${p.name}`); row.append(act);
    }
    return row;
  }));
  if (!rows.length) { const e = document.createElement('p'); e.className = 'hint'; e.textContent = q ? 'No one online has that name.' : lobby.connected ? 'Nobody else is online yet. Open a match and they can join you while you play.' : 'Connecting…'; $('on-list').append(e); }
}
async function enter(opts) {
  if (joining) return false; joining = true;
  try { return await start('online', { pub: true, ...opts }); } finally { joining = false; }
}
const joinPublic = (p) => enter({ room: p.room, map: p.map, mode: p.mode, cap: p.cap, real: p.real, duel: p.cap === 2 && p.real });
const openMatch = (kind = online.kind) => enter({ room: randRoom(), map: selMap, mode: selMode, fresh: true, ...KINDS[kind]() });
function stopFinding() { finding = 0; $('play-find').textContent = 'Find a match'; }
$('play-find').onclick = async () => {
  if (joining) return;
  if (finding) { stopFinding(); say(''); lobby.beat(); return; }
  const job = finding = Date.now(); $('play-find').textContent = 'Cancel'; say('Looking for a match…');
  enterTouchLandscape();
  const r = await lobby.find(() => finding !== job, { kind: online.kind, only: online.only ? selMode : '' });
  if (finding !== job) return;
  if (r) await joinPublic(r);
  else if (lobby.connected) await openMatch();
  else say('Can’t reach the player list. Check your connection, or use a room code.');
  stopFinding(); lobby.beat();
};
$('on-list').addEventListener('click', async (e) => {
  const b = e.target.closest('button'), p = b && lobby.players().find(x => x.id === b.dataset.id); if (!p) return;
  stopFinding();
  if (p.room) { joinPublic(p); return; }
  if (!await openMatch()) return;
  lobby.invite(p.id, { room: game.roomCode, map: game.mapId, mode: game.mode, cap: game.opts.cap, real: game.opts.realOnly });
  game.hud.feedText(`Invite sent to ${p.name}`, '#ffd60a');
});
$('on-search').addEventListener('input', paintOnline);
$('on-show').checked = showMe;
$('on-show').onchange = () => { showMe = $('on-show').checked; store.set('showOnline', showMe); if (showMe) lobby.beat(); else lobby.bye(); };
function paintKinds() {
  for (const b of document.querySelectorAll('#vs-row button')) { const on = b.dataset.k === online.kind; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
  for (const b of document.querySelectorAll('#size-seg button')) b.classList.toggle('on', +b.dataset.n === online.size);
  for (const b of document.querySelectorAll('#want-seg button')) b.classList.toggle('on', (b.dataset.w === 'mine') === online.only);
  $('vs-note').textContent = online.kind === 'duel' ? 'A practice bot plays until your rival arrives.' : online.kind === 'real' ? 'Practice bots leave once someone joins.' : 'Starts right away. People join as you play.';
}
const setOnlineTab = (id) => { for (const x of document.querySelectorAll('#psub-find [data-oin]')) x.classList.toggle('on', x.dataset.oin === id); };
$('online-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setOnlineTab(b.dataset.oin); if (!finding) say(''); } });
$('vs-row').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (finding) { stopFinding(); say(''); } setOnline({ kind: b.dataset.k }); });
$('size-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setOnline({ size: +b.dataset.n }); });
$('want-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setOnline({ only: b.dataset.w === 'mine' }); });
$('on-inv').checked = online.invites; $('on-inv').onchange = () => setOnline({ invites: $('on-inv').checked });
$('room-real').checked = !!store.get('roomReal', false); $('room-real').onchange = () => store.set('roomReal', $('room-real').checked);
if (!KINDS[online.kind]) online.kind = 'mixed';
paintKinds(); if (params.get('room')) { setPlaySub('find'); setOnlineTab('room'); }
$('room-public').checked = !!store.get('roomPublic', false); $('room-public').onchange = () => store.set('roomPublic', $('room-public').checked);

// someone asks you to play: works in the menu and in the middle of a match with bots
let invite = null, inviteT = 0;
function showInvite(v) {
  if (invite || joining || storyOn || (game && game.net)) return;
  if (!online.invites) { lobby.decline(v.from); return; }
  invite = v; $('inv-title').textContent = `${v.name} wants to play`; $('inv-text').textContent = where(v); $('invite').querySelector('i').style.background = v.color;
  $('invite').hidden = false; clearTimeout(inviteT); inviteT = setTimeout(() => answerInvite(false, true), 25000);
}
function answerInvite(yes, silent) {
  const v = invite; if (!v) return; invite = null; clearTimeout(inviteT); $('invite').hidden = true;
  if (yes) { stopFinding(); joinPublic(v); } else if (!silent) lobby.decline(v.from);
}
$('inv-yes').onclick = () => answerInvite(true); $('inv-no').onclick = () => answerInvite(false);
document.addEventListener('keydown', (e) => {
  if (!invite || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.code === 'KeyY' || e.code === 'KeyN') { e.preventDefault(); e.stopPropagation(); answerInvite(e.code === 'KeyY'); }
}, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!(game && game.net) && !finding) lobby.bye(); } else lobby.beat(); });
window.addEventListener('pagehide', () => lobby.bye());
window.addEventListener('pageshow', (e) => { if (e.persisted) lobby.beat(); });
// after the menu is up, so it never slows the start; the automatic tests stay off the real list
if (!params.has('test') || params.has('local') || params.has('lobby')) setTimeout(() => lobby.start(), params.has('test') ? 0 : 1200);
paintOnline();

$('play-bots').onclick = () => start('offline');
$('play-online').onclick = () => start('online', { pub: $('room-public').checked, real: $('room-real').checked, cap: online.size });
$('resume').onclick = () => resumeGame(true);
$('copy-code').onclick = async () => {
  const code = game && game.roomCode; if (!code) return;
  const b = $('copy-code'); try { await navigator.clipboard.writeText(code); b.innerHTML = 'COPIED ✓'; } catch { b.innerHTML = `ROOM CODE · <b>${code}</b>`; }
  setTimeout(() => { b.innerHTML = `COPY ROOM CODE · <b id="code-val">${code}</b>`; }, 1500);
};
$('copy-link').onclick = async () => {
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const code = game && game.roomCode;
  const link = isNative && code ? (PUBLIC_URL ? `${PUBLIC_URL}?room=${code}` : `Join my Emerge room. Code: ${code}`) : location.href;
  try { await navigator.clipboard.writeText(link); $('copy-link').textContent = 'COPIED ✓'; } catch { $('copy-link').textContent = link; }
  setTimeout(() => $('copy-link').textContent = 'COPY INVITE LINK', 1500);
};
$('quit').onclick = () => leaveToMenu();
$('pause-bots').oninput = () => { $('pause-bots-val').textContent = $('pause-bots').value; if (game && game.isHost) game.setBotCount(+$('pause-bots').value); store.set('bots', +$('pause-bots').value); $('bots').value = $('pause-bots').value; $('bots-val').textContent = $('bots').value; renderPause(); };
if (params.get('room')) $('room-hint').textContent = 'You were invited to room ' + normRoom(params.get('room')) + '. Hit JOIN.';

// ---------------------------------------------------------------- input
const canvas = $('game');
function lock() {
  if (touchMode) return;
  const fallback = () => { try { const r2 = canvas.requestPointerLock(); if (r2 && r2.catch) r2.catch(() => { }); } catch { } };
  try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(fallback); } catch { fallback(); }
}
function openPause() {
  if (!game) return;
  touchCtrl.reset(false);
  game.input.keys.clear(); game.input.mouseL = false; game.input.mouseR = false;
  game.paused = true;
  $('pause').style.display = 'flex';
  $('pause-bots').value = game.botCount; $('pause-bots-val').textContent = game.botCount;
  diffIdx = Math.max(0, DIFFICULTIES.indexOf(game.difficulty)); paintSeg();
  $('pause')._painted = false;
  renderPause();
  clearInterval(pauseTimer); pauseTimer = setInterval(renderPause, 1000);
}
function resumeGame(useLock = true) {
  if (!game) return;
  $('pause').style.display = 'none';
  game.paused = false;
  clearInterval(pauseTimer);
  if (useLock && !touchMode && !padActive()) lock();
}
const padHooks = {
  getGame: () => game,
  isTouchMode: () => touchMode,
  isPauseOpen: () => $('pause').style.display === 'flex',
  openPause,
  resume: () => resumeGame(false),
  togglePause: () => {
    if ($('pause').style.display === 'flex') resumeGame(false);
    else if (document.pointerLockElement === canvas) document.exitPointerLock();
    else openPause();
  },
  onConnect(pad, was, quiet) {
    paintPad(pad);
    if (pad && !quiet) toast(`${pad.name} connected`, true); else if (!pad && was) toast(`${was.name} disconnected`, false);
  },
  onActive() { applyKeyLabels(); },
  onState(b) {   // live button test in Settings and on the Gamepad page
    padPage.live(b);
    const el = document.getElementById('pad-live'); if (!el || !el.offsetParent) return;
    const names = padLabels((padInfo() || {}).kind), order = ['jump', 'crouch', 'reload', 'primary', 'grenade', 'blink', 'aim', 'fire'];
    const on = order.filter((_, i) => b[i] > 0.4).map(k => names[k]).concat([['SELECT', 8], ['START', 9], ['L3', 10], ['R3', 11], ['↑', 12], ['↓', 13], ['←', 14], ['→', 15]].filter(([, i]) => b[i] > 0.4).map(x => x[0]));
    const t = on.length ? on.join(' + ') : 'press a button to test it'; if (el.textContent !== t) el.textContent = t;
  },
};
let toastT = 0;
function toast(text, good) { const el = $('pad-toast'); el.textContent = text; el.className = good ? 'on good' : 'on'; clearTimeout(toastT); toastT = setTimeout(() => { el.className = ''; }, 3200); }
function paintPad(pad) {
  padPage.pad(pad);
  $('pad-chip').hidden = !pad; $('pad-chip').textContent = pad ? pad.name : '';
  $('pad-status').innerHTML = pad ? `<b class="ok">${escHtml(pad.name)}</b><span id="pad-live">press a button to test it</span>` : '<b>None found</b><span>Connect one by USB or Bluetooth, then press any button on it.</span>';
}
const padPage = createPadPage({ settings, store, changed: () => applyKeyLabels() });
initGamepad(padHooks);
paintPad(null);

// ---- first / third person
function setView(v) {
  settings.view = v; store.set('view', v);
  document.querySelectorAll('.view-seg button').forEach(b => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', String(b.dataset.v === v)); });
}
document.querySelectorAll('.view-seg').forEach(s => s.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); }));
setView(settings.view);

// ---- phones held upright: ask for landscape, and hold a solo match until they turn
let turned = false;
const standalone = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// small phones: lay everything out as if the screen were 780 wide and let the browser scale it to fit
function fitPhone() {
  const small = isHandheld() && Math.max(screen.width, screen.height) < 780 && window.innerWidth > window.innerHeight;
  const m = document.querySelector('meta[name="viewport"]'), want = (small ? 'width=780' : 'width=device-width, initial-scale=1, maximum-scale=1') + ', user-scalable=no, viewport-fit=cover';
  if (m && m.content !== want) m.content = want;
}
function checkTurn() {
  fitPhone();
  // the game is played sideways, but the Gno.land page (wallet, profile, boards) also works upright
  const t = isHandheld() && window.innerHeight > window.innerWidth && !(!game && document.body.classList.contains('gno-open'));
  if (t === turned) return;
  turned = t; document.body.classList.toggle('turn', t);
  if (t) { touchCtrl.reset(true); if (game) { game.input.keys.clear(); game.input.mouseL = false; } }
  else last = performance.now();
}
{
  const canLock = !standalone && !!(document.documentElement.requestFullscreen && screen.orientation && screen.orientation.lock);
  $('rot-go').hidden = !canLock;
  $('rot-hint').textContent = canLock ? 'Emerge is played in landscape. Tap below, or turn on auto-rotate and tilt the phone.' : 'Emerge is played in landscape. If the screen stays upright, switch off the rotation lock in your phone’s quick settings.';
  $('rot-go').onclick = async () => {
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); }
    catch { $('rot-go').hidden = true; $('rot-hint').textContent = 'This browser can’t turn the screen for you. Turn on auto-rotate, then tilt the phone sideways.'; }
  };
  for (const ev of ['resize', 'orientationchange']) window.addEventListener(ev, () => { checkTurn(); setTimeout(checkTurn, 250); });
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', checkTurn);
}
const touchLay = createTouchLayout({ store, onClose: () => { if (game) touchCtrl.reset(true); } });
for (const id of ['te-open', 'go-touch', 'pause-touch']) $(id).addEventListener('click', () => touchLay.open());
const touchCtrl = createTouchController({
  joySize: () => touchLay.joy(),
  getGame: () => game,
  getSettings: () => settings,
  isTouchMode: () => touchMode,
  isPauseOpen: () => $('pause').style.display === 'flex',
  openPause,
});
checkTurn();
canvas.addEventListener('click', () => {
  if (touchMode || !game || document.pointerLockElement === canvas || $('pause').style.display === 'flex') return;
  if (game.panelOpen) { game.setPanel(null); return; }   // click outside the buy/loadout panel closes it
  lock();
});
// mouse-driven buy / loadout panel
$('panel').addEventListener('click', (e) => {
  if (!game) return;
  if (e.target.closest('.gp-close')) { game.setPanel(null); return; }
  const it = e.target.closest('.gp-item[data-i]');
  if (it && !it.classList.contains('gp-off')) game._panelPick(+it.dataset.i);
});
document.addEventListener('pointerlockchange', () => {
  if (!game) return;
  if (document.pointerLockElement === canvas) { $('pause').style.display = 'none'; game.paused = false; clearInterval(pauseTimer); }
  else if (!game.forceInput && !game.cursorFree && !touchMode) {
    openPause();
  }
});

// ---------------------------------------------------------------- pause menu (mode-aware)
let pauseTimer = 0;
const DIFF_NAMES = ['EASY', 'MEDIUM', 'HARD', 'LEGENDARY'];
const escHtml = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function renderPause() {
  if (!game || $('pause').style.display !== 'flex') return;
  const online = !!game.net, host = game.isHost;
  $('pause-mode').textContent = online ? `ONLINE ROOM · ${game.roomCode}` : 'OFFLINE';
  $('pause-mode').classList.toggle('on', online);
  $('pause-room').textContent = online
    ? (host ? 'You are the host. You manage bots and players.' : 'The host manages bots and players.')
    : `Solo ${MODES[game.mode].name.toLowerCase()} on ${game.map.info.name} vs ${game.botCount} bot${game.botCount === 1 ? '' : 's'}. The match keeps running while paused.`;
  $('pause-online').style.display = online ? '' : 'none';
  $('pause-bots-row').style.display = host ? '' : 'none';
  $('pause-match').style.display = host ? '' : 'none';
  $('pause-host-col').style.display = host ? '' : 'none';
  document.querySelector('.pause-card').classList.toggle('single', !host);
  if (online) {
    if ($('code-val')) $('code-val').textContent = game.roomCode;
    const ns = game.netStatus();
    const sig = Object.entries(ns.sig || {}).map(([k, v]) => `${k} ${v}`).join(' · ');
    $('net-status').textContent = ns.peers
      ? `● Connected · ${ns.peers + 1} players · host: ${ns.hostName}${ns.relayed ? ` · ${ns.relayed} via relay (your network blocks direct links)` : ''}`
      : `● Searching for other players… Friends join with the same code. Networks: ${sig || '…'} · relay ${ns.brokers}${ns.error ? ' · ' + String(ns.error).slice(0, 80) : ''}`;
  }
  if (!$('pause')._painted) { pMap = game.mapId; pMode = game.mode; pRules = { ...game.rules }; paintSel(); $('pause')._painted = true; }
  $('bots-readonly').style.display = host ? 'none' : '';
  $('bots-readonly').textContent = host ? '' : `${game.map.info.name} · ${MODES[game.mode].short} · BOTS ${game.botCount} · ${DIFF_NAMES[Math.max(0, DIFFICULTIES.indexOf(game.difficulty))]} · ${fmtTime(game.rules.time)} · ${fmtLimit(game.mode, game.rules.limit)} · RESPAWN ${game.rules.respawn}s (set by host)`;
  $('quit').textContent = online ? 'LEAVE ROOM' : 'QUIT TO MENU';
  if (online) {
    const rows = game.playerList();
    $('plist').innerHTML = rows.map(r => `<div class="prow">
      <span class="dot" style="background:${r.color}"></span><b>${escHtml(r.name)}</b>
      ${r.me ? '<i class="tag">YOU</i>' : ''}${r.host ? '<i class="tag host">HOST</i>' : ''}${r.afk ? '<i class="tag afk">AFK</i>' : ''}
      <span class="ping">${r.me ? '' : (r.ping ? r.ping + 'ms' : '…')}${r.relay ? ' · relay' : ''}</span>
      ${host && !r.me ? `<button class="mini" data-act="${r.afk ? 'return' : 'afk'}" data-id="${r.id}">${r.afk ? 'RETURN' : 'AFK BOX'}</button><button class="mini red" data-act="kick" data-id="${r.id}">KICK</button>` : ''}
    </div>`).join('');
    $('plist-hint').textContent = host
      ? 'AFK BOX moves a player to a sealed glass room above the map. They can press ENTER to come back.'
      : (rows.length < 2 ? 'Nobody else here yet. Copy the invite link above.' : '');
  }
}
$('plist').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !game || !game.isHost) return;
  const id = b.dataset.id;
  if (b.dataset.act === 'kick') game.kickPlayer(id);
  else game.requestAfk(id, b.dataset.act === 'afk');
  renderPause();
});
let mouseAvg = 0;
document.addEventListener('mousemove', (e) => {
  if (!game || document.pointerLockElement !== canvas) return;
  game.input.lastInput = performance.now();
  // some browsers now and then report one giant jump: drop it only when it is far out of line with the last
  // few moves, so a fast flick (a quick 360) is never thrown away
  const m = Math.max(Math.abs(e.movementX), Math.abs(e.movementY));
  if (m > 300 && m > 7 * mouseAvg + 60) return;
  mouseAvg = mouseAvg * 0.7 + m * 0.3;
  game.input.direct = false; game.input.dx += e.movementX; game.input.dy += e.movementY;
});
document.addEventListener('mousedown', (e) => {
  if (!game || document.pointerLockElement !== canvas) return;
  game.input.lastInput = performance.now();
  if (e.button === 0) { game.input.mouseL = true; game.input.clickL = true; }
  if (e.button === 2) game.input.mouseR = true;
});
document.addEventListener('mouseup', (e) => {
  if (!game) return;
  if (e.button === 0) game.input.mouseL = false;
  if (e.button === 2) game.input.mouseR = false;
});
document.addEventListener('contextmenu', (e) => { if (game) e.preventDefault(); });
document.addEventListener('wheel', (e) => { if (game && document.pointerLockElement === canvas) { game.input.wheelDir = Math.sign(e.deltaY); game.input.pressed.add('wheel'); } }, { passive: true });
// ---- rebindable keys: physical key -> the logical code the game reads
let binds = loadBinds(store.get('binds', null));
let keyMap = buildMap(binds);
let rebinding = null;   // { id, slot } while waiting for a key
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];
function paintBinds() {
  $('binds').innerHTML = ACTIONS.map(a => `<div class="bind"><span>${a.label}</span>${[0, 1].map(i => {
    const c = binds[a.id][i], wait = rebinding && rebinding.id === a.id && rebinding.slot === i;
    return `<button type="button" class="kb${wait ? ' wait' : ''}${c && RISKY.has(c) ? ' risky' : ''}${c ? '' : ' empty'}" data-id="${a.id}" data-slot="${i}">${wait ? 'PRESS A KEY…' : c ? keyName(c) : '+'}</button>`;
  }).join('')}</div>`).join('') + '<div class="bind fixed"><span>Fire · aim / scope</span><button type="button" class="kb" disabled>LMB</button><button type="button" class="kb" disabled>RMB</button></div>';
  const risky = ACTIONS.some(a => binds[a.id].some(c => RISKY.has(c)));
  $('binds-warn').textContent = risky ? 'Ctrl / Alt / Meta keys clash with browser shortcuts (Ctrl+W closes the tab). Turn on FULLSCREEN · LOCK BROWSER SHORTCUTS in Settings to use them safely.' : '';
}
function setBind(id, slot, code) {
  if (code) for (const a of ACTIONS) binds[a.id] = binds[a.id].map(c => (c === code ? null : c));   // a key does one thing
  const cur = [...binds[id]]; cur[slot] = code; binds[id] = cur;
  for (const a of ACTIONS) { binds[a.id] = binds[a.id].filter(Boolean); }
  store.set('binds', binds); keyMap = buildMap(binds); paintBinds(); applyKeyLabels();
}
$('binds').addEventListener('click', (e) => {
  const b = e.target.closest('.kb'); if (!b || b.disabled) return;
  rebinding = { id: b.dataset.id, slot: Math.min(+b.dataset.slot, binds[b.dataset.id].length) }; paintBinds();
});
$('binds-reset').onclick = () => { binds = loadBinds(null); store.set('binds', binds); keyMap = buildMap(binds); rebinding = null; paintBinds(); applyKeyLabels(); };
document.addEventListener('keydown', (e) => {
  if (!rebinding) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') { rebinding = null; paintBinds(); return; }
  if (e.code === 'Backspace' || e.code === 'Delete') { const r = rebinding; rebinding = null; setBind(r.id, r.slot, null); return; }
  const r = rebinding; rebinding = null; setBind(r.id, r.slot, e.code);
}, true);
paintBinds();
// Controls has three pages: keyboard, gamepad, touch
let ctl = isHandheld() ? 'touch' : 'keys';
function setCtl(c) {
  ctl = c; document.querySelectorAll('#ctl-seg button').forEach(b => { b.classList.toggle('on', b.dataset.c === c); b.setAttribute('aria-selected', String(b.dataset.c === c)); });
  document.querySelectorAll('.ctl-pane').forEach(x => x.classList.toggle('on', x.id === 'ctl-' + c)); fitPages();
}
$('ctl-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setCtl(b.dataset.c); });
$('ctl-reset').onclick = () => { if (ctl === 'keys') $('binds-reset').click(); else if (ctl === 'pad') padPage.reset(); else $('te-reset').click(); };
$('go-pad').onclick = () => { document.querySelector('.tab[data-tab="controls"]').click(); setCtl('pad'); };
setCtl(ctl);
function applyKeyLabels() {
  const labels = {};
  for (const a of ACTIONS) labels[a.id] = binds[a.id] && binds[a.id][0] ? keyName(binds[a.id][0]) : '—';
  const pad = padActive() && padInfo();
  Object.assign(labels, { aim: 'RMB', fire: 'LMB' }, pad ? padLabels(pad.kind, settings.padMap) : touchMode ? { jump: 'HOP', crouch: 'SKID', reload: 'REFILL', grenade: 'TOSS', blink: 'WARP', use: 'GRAB', buy: 'BUY', map: 'MAP', scores: 'SCORES', view: 'VIEW', aim: 'FOCUS', fire: 'FIRE', primary: 'SWAP', sidearm: 'SWAP', knife: 'SWAP' } : {});
  setPanelKey(labels.buy);
  if (game) game.hud.setKeys(labels);
}

const gameKeys = new Set(['Space', 'Tab', ...DIGITS, 'Enter']);
document.addEventListener('keydown', (e) => {
  if (!game || rebinding) return;
  if (e.code === 'Escape' && game.panelOpen) { e.preventDefault(); game.setPanel(null); return; }
  if (e.code === 'Escape' && document.pointerLockElement) document.exitPointerLock();
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  const code = keyMap.get(e.code) || (game.panelOpen && DIGITS.includes(e.code) ? e.code : null);
  if (code || gameKeys.has(e.code) || e.ctrlKey || e.metaKey) e.preventDefault();
  if (!code) return;
  game.input.lastInput = performance.now();
  if (!e.repeat) game.input.pressed.add(code);
  game.input.keys.add(code);
  if (code === 'KbFire') { if (!e.repeat) game.input.clickL = true; game.input.mouseL = true; }
  if (code === 'KbAim') game.input.mouseR = true;
});
document.addEventListener('keyup', (e) => {
  if (!game) return; const code = keyMap.get(e.code); if (!code) return; game.input.keys.delete(code);
  if (code === 'KbFire') game.input.mouseL = false;
  if (code === 'KbAim') game.input.mouseR = false;
});
// safety net: Ctrl+W etc. during a match asks before leaving
window.addEventListener('beforeunload', (e) => { if (game && !game.forceInput) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('blur', () => { if (game) { touchCtrl.reset(true); game.input.keys.clear(); game.input.mouseL = false; } });
window.addEventListener('resize', () => { if (game) game.onResize(); });

// ---------------------------------------------------------------- loop
let lastRaf = performance.now();
let fpsFrames = 0, fpsT = performance.now(), worst = 0;
const isPhoneRun = () => !!game && touchMode && !turned && !params.has('test');
function frame(t) {
  requestAnimationFrame(frame);
  lastRaf = performance.now();
  fpsFrames++; worst = Math.max(worst, t - last);
  if (t - fpsT > 500 && isPhoneRun() && game.match.phase === 'play') {
    // every half second: under 45 fps three times running drops the resolution a step (and at the bottom, the
    // shadows); five steady seconds at full speed earns a step back
    const fps = fpsFrames * 1000 / (t - fpsT);
    slow = fps < 45 ? slow + 1 : 0; fast = fps > 56 ? fast + 1 : 0;
    if (slow >= 3) {
      slow = 0;
      // shadows go first (they cost the most and are missed least), then resolution, down to the 1x floor
      if (!noShadow && renderer.shadowMap.enabled) { noShadow = true; applyQuality(); }
      else if (resScale > 0.6) { resScale = Math.max(0.6, resScale - 0.15); applyQuality(); }
    } else if (fast >= 10) {
      fast = 0;
      if (resScale < 1) { resScale = Math.min(1, resScale + 0.1); applyQuality(); }
      else if (noShadow) { noShadow = false; applyQuality(); }
    }
  }
  if (t - fpsT > 500) { if (settings.showFps && game) $('fps').textContent = `${Math.round(fpsFrames * 1000 / (t - fpsT))} FPS · ${worst.toFixed(0)}ms`; fpsFrames = 0; fpsT = t; worst = 0; }
  // rAF timestamps can trail performance.now() used by the fallback timer, so clamp at 0
  const now = performance.now();
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
  pollGamepad(game, settings, dt, padHooks);
  if (!game || (turned && !game.net)) return;
  const reps = window.__speed || 1;   // tests only: run the sim faster than it renders
  for (let i = 0; i < reps; i++) game.update(dt);
  game.render();
}
requestAnimationFrame(frame);
// Browsers pause requestAnimationFrame in background tabs. Keep the simulation and
// networking alive (important when the host alt-tabs) with a slower timer loop.
setInterval(() => {
  const n = performance.now();
  if (!game || n - lastRaf < 150 || (turned && !game.net)) return;
  const dt = Math.max(0, Math.min(0.1, (n - last) / 1000)); last = n;
  pollGamepad(game, settings, dt, padHooks);
  game.update(dt);
}, 50);

// Android hardware/gesture back button (Capacitor native runtime)
if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
  import('@capacitor/app').then(({ App }) => {
    App.addListener('backButton', () => {
      if (game) {
        if (game.panelOpen) game.setPanel(null);
        else if ($('pause').style.display === 'flex') resumeGame(false);
        else openPause();
      } else {
        App.minimizeApp();
      }
    });
  }).catch(() => { });
}

// the game is ready: fade the boot screen out (two frames, so the menu or story has drawn underneath first)
requestAnimationFrame(() => requestAnimationFrame(() => { const b = document.getElementById('boot'); if (!b) return; b.classList.add('out'); setTimeout(() => b.remove(), 600); }));

// auto-start hooks for automated testing
if (params.has('test')) {
  window.__start = (mode) => start(mode);
  window.__mods = { stepMovement, makeMoveState, emptyInput };
}
