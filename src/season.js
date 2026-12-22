// Seasonal looks. Christmas runs from 1 December to 6 January; ?xmas forces it on, ?xmas=0 off,
// and the player can turn it off in Settings (stored as emerge.xmas = false).
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
function stored() { try { return JSON.parse(localStorage.getItem('emerge.xmas') ?? 'null'); } catch { return null; } }
export function xmasDates(d = new Date()) { const m = d.getMonth(), day = d.getDate(); return m === 11 || (m === 0 && day <= 6); }
export const XMAS = q.has('xmas') ? q.get('xmas') !== '0' : xmasDates() && stored() !== false;
export function setXmas(on) { try { localStorage.setItem('emerge.xmas', JSON.stringify(!!on)); } catch { } }
// the Christmas shirt, once this player's address owns it on Gno.land (gnoui stores its number); ?shirt to try it on
export function myShirt() { try { return q.has('shirt') || +JSON.parse(localStorage.getItem('emerge.shirt') || '0') > 0 ? 'xmas' : null; } catch { return null; } }
