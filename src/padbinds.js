// Which controller button does what. Buttons use the W3C "standard" numbers; Start (9) always pauses.
export const PAD_ACTIONS = [
  ['fire', 'Fire'], ['aim', 'Aim / scope'], ['jump', 'Jump / fly'], ['crouch', 'Crouch / slide'], ['reload', 'Reload'], ['swap', 'Next weapon'],
  ['grenade', 'Frag grenade'], ['blink', 'Blink disc'], ['quickknife', 'Quick knife'], ['use', 'Use / zipline'], ['buy', 'Loadout / buy'],
  ['view', 'Change view'], ['map', 'Big map'], ['scores', 'Scoreboard'], ['drop', 'Drop the charge'], ['none', 'Nothing'],
];
export const PAD_CODE = { jump: 'Space', crouch: 'ShiftLeft', reload: 'KeyR', grenade: 'KeyG', blink: 'KeyQ', quickknife: 'KeyV', use: 'KeyF', buy: 'KeyB', view: 'KeyT', map: 'KeyM', scores: 'Tab', drop: 'KeyX' };
export const PAD_DEFAULT = { 0: 'jump', 1: 'crouch', 2: 'reload', 3: 'swap', 4: 'grenade', 5: 'blink', 6: 'aim', 7: 'fire', 8: 'scores', 10: 'crouch', 11: 'quickknife', 12: 'map', 13: 'view', 14: 'buy', 15: 'use' };
export const PAD_PRESETS = {
  standard: ['Standard', PAD_DEFAULT],
  bumper: ['Bumper jump', { ...PAD_DEFAULT, 0: 'blink', 4: 'jump', 5: 'grenade' }],
  lefty: ['Left-handed', { ...PAD_DEFAULT, 6: 'fire', 7: 'aim', 4: 'blink', 5: 'grenade' }],
};
const FACE = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'SHARE'], nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−'] };
export const padName = (kind, i) => (FACE[kind] || FACE.xbox)[i] || { 9: kind === 'nintendo' ? '+' : kind === 'ps' ? 'OPTIONS' : 'MENU', 10: 'L3', 11: 'R3', 12: 'D-PAD ↑', 13: 'D-PAD ↓', 14: 'D-PAD ←', 15: 'D-PAD →' }[i];
const IDS = new Set(PAD_ACTIONS.map(a => a[0]));
export function loadPad(saved) {
  const m = { ...PAD_DEFAULT };
  if (saved && typeof saved === 'object') for (const i in m) if (IDS.has(saved[i])) m[i] = saved[i];
  return m;
}
// what the HUD prints instead of keyboard keys while a pad is in use
export function padLabels(kind = 'xbox', map = PAD_DEFAULT) {
  const out = { left: 'L-STICK', right: 'L-STICK', forward: 'L-STICK', back: 'L-STICK', help: 'START', back2: padName(kind, 0) };
  for (const [id] of PAD_ACTIONS) { const i = Object.keys(map).find(b => map[b] === id); out[id] = i === undefined ? '—' : padName(kind, +i); }
  out.primary = out.sidearm = out.knife = out.swap; return out;
}
