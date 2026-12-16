// The gamepad page: every button on the controller with a menu of what it does, lit up live as you press.
import { PAD_ACTIONS, PAD_DEFAULT, PAD_PRESETS, padName, loadPad } from './padbinds.js';
const $ = (id) => document.getElementById(id);
const LEFT = [6, 4, 10, 12, 14, 15, 13, 8], RIGHT = [7, 5, 3, 2, 1, 0, 11, 9];

const PAD = `<svg viewBox="0 0 260 176" aria-hidden="true"><g stroke="#18261f" stroke-width="4" stroke-linejoin="round">
  <path data-b="6" d="M48 30q2-22 22-22h18v22z"/><path data-b="7" d="M212 30q-2-22-22-22h-18v22z"/><rect data-b="4" x="42" y="32" width="52" height="13" rx="6"/><rect data-b="5" x="166" y="32" width="52" height="13" rx="6"/>
  <path class="shell" d="M62 46h136c28 0 38 24 46 66 8 40-2 56-20 56-20 0-28-34-46-34H82c-18 0-26 34-46 34-18 0-28-16-20-56 8-42 18-66 46-66z"/>
  <circle class="well" cx="70" cy="82" r="20"/><circle data-b="10" cx="70" cy="82" r="13"/><circle class="well" cx="160" cy="114" r="20"/><circle data-b="11" cx="160" cy="114" r="13"/>
  <path data-b="12" d="M92 98h14v13H92z"/><path data-b="13" d="M92 121h14v13H92z"/><path data-b="14" d="M79 109h13v14H79z"/><path data-b="15" d="M106 109h13v14h-13z"/>
  <circle data-b="3" cx="194" cy="64" r="9"/><circle data-b="2" cx="176" cy="82" r="9"/><circle data-b="1" cx="212" cy="82" r="9"/><circle data-b="0" cx="194" cy="100" r="9"/>
  <rect data-b="8" x="108" y="70" width="15" height="9" rx="4"/><rect data-b="9" x="137" y="70" width="15" height="9" rx="4"/></g></svg>`;

export function createPadPage({ settings, store, changed }) {
  const page = $('ctl-pad'); let kind = 'xbox', found = null;
  settings.padMap = loadPad(store.get('padMap', null)); settings.padSwap = !!store.get('padSwap', false);
  const same = (m) => Object.keys(PAD_DEFAULT).every(i => settings.padMap[i] === m[i]);
  const missing = () => ['fire', 'aim', 'jump'].filter(a => !Object.values(settings.padMap).includes(a));
  const hint = (text) => { const m = missing(); return m.length ? `<b>No button for ${m.join(' or ')}.</b>` : text; };
  const row = (i) => i === 9 ? `<div class="pb" data-b="9"><kbd>${padName(kind, 9)}</kbd><span class="fixed">Pause, always</span></div>`
    : `<label class="pb" data-b="${i}"><kbd>${padName(kind, i)}</kbd><select data-b="${i}" aria-label="${padName(kind, i)}">${PAD_ACTIONS.map(([id, n]) => `<option value="${id}"${settings.padMap[i] === id ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  function paint() {
    page.innerHTML = `<div class="pb-col">${LEFT.map(row).join('')}</div><div class="pb-mid"><b>${found || 'No gamepad found yet'}</b>${PAD}
      <div class="seg">${Object.entries(PAD_PRESETS).map(([k, [n]]) => `<button type="button" data-p="${k}">${n}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="pad-swap"${settings.padSwap ? ' checked' : ''}><span>Swap the two sticks</span></label>
      <p class="hint" id="pad-hint">${hint(found ? 'Press a button to see it light up.' : 'Plug one in or pair it, then press any button.')}</p></div><div class="pb-col">${RIGHT.map(row).join('')}</div>`;
    presets();
  }
  const presets = () => page.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', same(PAD_PRESETS[b.dataset.p][1])));
  // after a change the page is updated in place, so the menu or button in use keeps its focus
  function saved() {
    store.set('padMap', settings.padMap); store.set('padSwap', settings.padSwap); changed(); presets();
    page.querySelectorAll('select').forEach(s => { s.value = settings.padMap[s.dataset.b]; }); $('pad-swap').checked = settings.padSwap;
    $('pad-hint').innerHTML = hint('Saved.');
  }
  page.addEventListener('change', (e) => {
    if (e.target.id === 'pad-swap') settings.padSwap = e.target.checked; else if (e.target.tagName === 'SELECT') settings.padMap[e.target.dataset.b] = e.target.value; else return;
    saved();
  });
  page.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { settings.padMap = { ...PAD_PRESETS[b.dataset.p][1] }; saved(); } });
  paint();
  return {
    reset() { settings.padMap = { ...PAD_DEFAULT }; settings.padSwap = false; saved(); },
    pad(p) { const k = p ? p.kind : 'xbox', n = p ? p.name.replace(/[<>&"]/g, '') : null; if (k === kind && n === found) return; kind = k; found = n; paint(); },
    live(b) { if (!page.offsetParent) return; page.querySelectorAll('svg [data-b], .pb').forEach(el => el.classList.toggle('lit', (b[el.dataset.b] || 0) > 0.4)); },
  };
}
