// Drawn icons for the on-screen buttons: each button shows its own little picture, with a short word under it
// (the big FIRE and HOP buttons are picture only). Everything is stroked in the button's text colour.
const S = (d, extra = '') => `<svg class="t-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
export const TOUCH_ICONS = {
  // a seed bursting open: the shot
  fire: [S('<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.6 2.6M16.1 16.1l2.6 2.6M18.7 5.3l-2.6 2.6M7.9 16.1l-2.6 2.6"/>'), ''],
  // a spring uncoiling upwards
  jump: [S('<path d="M7 20h10M8 17l8-2.4M8 14.4l8-2.4M8 11.8l8-2.4"/><path d="M12 8V2.8M9 5.6l3-2.8 3 2.8"/>'), 'HOP'],
  // a shoe skidding with speed lines
  crouch: [S('<path d="M4 15.5h9.5c2.2 0 3.6-1.1 4.4-2.8l.6-1.2 2 1v4.8H4z"/><path d="M2 11h5M3.5 7.5h4"/>'), 'SKID'],
  // a lens with a close-up mark
  aim: [S('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4"/>'), 'FOCUS'],
  // a magazine sliding back in
  reload: [S('<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19.5 3.5v4.2h-4.2"/><rect x="10" y="9.5" width="4" height="6" rx="1"/>'), 'REFILL'],
  // an open hand
  use: [S('<path d="M8 12.5V6.2a1.4 1.4 0 0 1 2.8 0V11M10.8 10.6V4.8a1.4 1.4 0 0 1 2.8 0v5.8M13.6 10.6V5.8a1.4 1.4 0 0 1 2.8 0v6.2M16.4 10.5V8.3a1.4 1.4 0 0 1 2.8 0v5.4c0 4.1-2.8 7-6.6 7-2.7 0-4.2-1.2-5.6-3.4L5 14a1.5 1.5 0 0 1 2.5-1.6L8 13"/>'), 'GRAB'],
  // a disc with a dotted path: the blink throw
  blink: [S('<ellipse cx="17" cy="7" rx="4" ry="2.2"/><path d="M3 20c2-1 3-3.2 5-5.4M9.6 12.8c1.3-1.4 2.7-2.8 4.4-3.8" stroke-dasharray="1.6 3"/>'), 'WARP'],
  // a round charge with a fuse
  nade: [S('<circle cx="11" cy="14" r="6.5"/><path d="M14.5 8.5l2-2.3M16.5 6.2c1 .1 2 .7 2.4 1.6M18.6 3.2l.6 1.6M21 5l-1.6.6"/>'), 'TOSS'],
  // two arrows round each other
  swap: [S('<path d="M4 8h13l-3.2-3.2M20 16H7l3.2 3.2"/>'), 'SWAP'],
  pause: [S('<path d="M8.5 5v14M15.5 5v14"/>'), ''],
  scores: [S('<path d="M7 4h10v4.5a5 5 0 0 1-10 0z"/><path d="M7 6H4.2c0 3 1.4 4.6 3.4 4.9M17 6h2.8c0 3-1.4 4.6-3.4 4.9M12 13.5V17M8.5 20.5h7l-1-3.5h-5z"/>'), ''],
  map: [S('<path d="M3.5 6.5l5.5-2.5 6 2.5 5.5-2.5v13.5l-5.5 2.5-6-2.5-5.5 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>'), ''],
  buy: [S('<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>'), ''],
  view: [S('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.6 2.7-5.5 5.5-5.5s4.9 1.9 5.5 5.5"/><path d="M16.5 6.5a5.5 5.5 0 0 1 0 7.5M19 4.2a8.8 8.8 0 0 1 0 12"/>'), ''],
};
const TITLE = { fire: 'Fire', jump: 'Jump', crouch: 'Slide', aim: 'Aim', reload: 'Reload', use: 'Use / grab', blink: 'Blink', nade: 'Grenade', swap: 'Switch weapon', pause: 'Pause', scores: 'Scores', map: 'Map', buy: 'Loadout / buy', view: 'First / third person' };
export function dressTouchButtons(root) {
  for (const b of root.querySelectorAll('[data-act]')) {
    const ic = TOUCH_ICONS[b.dataset.act]; if (!ic) continue;
    b.innerHTML = ic[0] + (ic[1] ? `<span class="t-lbl">${ic[1]}</span>` : '');
    b.setAttribute('aria-label', TITLE[b.dataset.act]); b.title = TITLE[b.dataset.act]; b.classList.add('t-has-ico');
  }
}
