// Menu "GNO.LAND" tab: wallet connect, on-chain profile, leaderboard, trophies, wager rooms,
// and optional auto-submission of finished matches. Everything is optional: the game plays
// exactly the same (Solo vs Bots, Online P2P rooms) with no wallet connected.
import {
  GNOWEB_URL, TROPHY_SKINS, connectAdena, connectGuestWallet, disconnectWallet, autoReconnectWallet,
  getWalletState, onWalletChange, refreshWalletStatus, formatGnot, shortAddr,
  fetchLeaderboard, fetchWagerRooms, saveProfileOnChain, recordMatchOnChain,
  createWagerRoomOnChain, joinWagerRoomOnChain, reportWagerWinnerOnChain, cancelWagerRoomOnChain,
} from './gno.js';
import { COLORS } from './config.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('emerge.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('emerge.' + k, JSON.stringify(v)); } catch { } },
};

export function initGnoUi(hooks) {
  let pickColor = hooks.getColor();
  let lastLoaded = 0;

  const msg = (t, bad = false) => { const el = $('gno-msg'); el.textContent = t || ''; el.style.color = bad ? '#b3261e' : ''; };
  const busy = async (btn, fn) => {
    btn.disabled = true;
    try { return await fn(); }
    catch (e) { msg(String(e.message || e).slice(0, 240), true); }
    finally { btn.disabled = false; }
  };

  function unlockedColors(w) { return (w.profile && w.profile.skins) || []; }

  function paintSwatches() {
    const w = getWalletState();
    const owned = new Set(unlockedColors(w));
    const all = [...COLORS.map(c => ({ c, locked: false })), ...TROPHY_SKINS.map(s => ({ c: s.color, locked: !owned.has(s.color.toLowerCase()), name: s.skinName }))];
    $('gp-swatches').innerHTML = all.map(o => `<button type="button" class="sw${o.c.toLowerCase() === String(pickColor).toLowerCase() ? ' on' : ''}${o.locked ? ' locked' : ''}" data-c="${o.c}" style="background:${o.c}" title="${o.locked ? 'Locked: ' + esc(o.name) + ' (earn the trophy)' : esc(o.name || o.c)}"></button>`).join('');
    hooks.setExtraColors([...owned]);
  }

  function paintWallet() {
    const w = getWalletState();
    const p = w.profile;
    $('gw-status').innerHTML = w.connected
      ? `<b>${w.type === 'adena' ? 'ADENA' : 'GUEST'}</b> ${esc(shortAddr(w.address))} · ${esc(formatGnot(w.balanceUgnot))}` +
        (p && p.exists ? `<br>${p.verified ? '✓ ' : ''}${esc(p.callsign)} · ${esc(p.tier)} ${p.rating} ELO · ${p.wins}W/${p.matches}M · ${p.badges.length}/6 trophies` : '<br>No profile on-chain yet (save one below).')
      : 'Not connected. Playing still works with no wallet.';
    $('gw-adena').disabled = !w.hasAdena;
    $('gw-adena').title = w.hasAdena ? '' : 'Adena extension not detected (use Guest Wallet on mobile)';
    paintSwatches();
  }

  async function adoptProfile() {
    const p = getWalletState().profile;
    if (!p || !p.exists || !p.verified) return;
    $('gp-callsign').value = p.callsign;
    pickColor = p.color;
    $('gp-primary').value = p.primary;
    $('gp-secondary').value = p.secondary;
    hooks.applyProfile({ callsign: p.callsign, color: p.color, primary: p.primary, secondary: p.secondary });
    paintSwatches();
  }

  async function loadBoards(force = false) {
    if (!force && Date.now() - lastLoaded < 15000) return;
    lastLoaded = Date.now();
    $('lb-web').href = GNOWEB_URL;
    try {
      const [lb, wg] = await Promise.all([fetchLeaderboard(''), fetchWagerRooms('')]);
      $('lb-body').innerHTML = lb.length
        ? lb.slice(0, 10).map(r => `<div class="lb-row"><span>${r.rank}</span><i class="dot" style="background:${esc(r.color)}"></i><b>${r.verified ? '✓ ' : ''}${esc(r.callsign)}</b><em>${esc(r.tier)}</em><span>${r.rating}</span><span>${r.wins}W/${r.matches}</span></div>`).join('')
        : 'No matches recorded yet. Be the first!';
      const me = getWalletState().address;
      $('wg-body').innerHTML = wg.length
        ? wg.slice(0, 6).map(w => {
          const joined = w.participants.includes(me);
          const acts = w.status !== 'OPEN' ? '' : [
            !joined && w.participants.length < w.max_players ? `<button class="mini" data-wg="join" data-id="${w.id}" data-stake="${w.stake}">JOIN</button>` : '',
            joined && w.participants.length > 1 ? w.participants.filter(a => a !== me).map(a => `<button class="mini" data-wg="win" data-id="${w.id}" data-a="${a}">${esc(shortAddr(a))} WON</button>`).join('') + `<button class="mini" data-wg="win" data-id="${w.id}" data-a="${me}">I WON</button>` : '',
            joined ? `<button class="mini red" data-wg="cancel" data-id="${w.id}">CANCEL</button>` : '',
          ].join('');
          return `<div class="wg-row"><b>#${w.id} ${esc(w.room)}</b> ${esc(w.map)}·${esc(w.mode)} ${esc(formatGnot(w.stake))} · pot ${esc(formatGnot(w.pool))} · ${w.participants.length}/${w.max_players} · ${esc(w.status)}<div>${acts}</div></div>`;
        }).join('')
        : 'No wager rooms yet.';
    } catch (e) {
      $('lb-body').textContent = 'Realm not reachable yet (' + String(e.message || e).slice(0, 80) + ').';
      $('wg-body').textContent = '';
    }
    const p = getWalletState().profile;
    $('tr-body').innerHTML = TROPHY_SKINS.map(s => {
      const got = p && p.badges && p.badges.includes(s.key);
      return `<div class="tr-item${got ? ' got' : ''}"><i style="background:${s.color}"></i><div><b>${esc(s.name)}</b><small>${esc(s.desc)} → ${esc(s.skinName)}</small></div></div>`;
    }).join('');
  }

  // ---- wiring
  onWalletChange(() => { paintWallet(); });
  $('gw-guest').onclick = (e) => busy(e.currentTarget, async () => { msg('Creating guest wallet…'); await connectGuestWallet(); await adoptProfile(); msg('Guest wallet ready. Fund it from the faucet to submit transactions.'); loadBoards(true); });
  $('gw-adena').onclick = (e) => busy(e.currentTarget, async () => { await connectAdena(); await adoptProfile(); msg('Adena connected.'); loadBoards(true); });
  $('gw-off').onclick = () => { disconnectWallet(); msg('Disconnected.'); };
  $('gw-refresh').onclick = (e) => busy(e.currentTarget, async () => { await refreshWalletStatus(); await adoptProfile(); loadBoards(true); msg('Refreshed.'); });
  $('gw-copy').onclick = async () => {
    const a = getWalletState().address; if (!a) return msg('Connect a wallet first.', true);
    try { await navigator.clipboard.writeText(a); msg('Address copied. Paste it into the faucet.'); } catch { msg(a); }
  };
  $('gw-auto').checked = !!store.get('gnoAuto', false);
  $('gw-auto').onchange = () => store.set('gnoAuto', $('gw-auto').checked);
  $('gp-swatches').onclick = (e) => {
    const b = e.target.closest('.sw'); if (!b) return;
    if (b.classList.contains('locked')) return msg(b.title, true);
    pickColor = b.dataset.c; paintSwatches();
  };
  $('gp-save').onclick = (e) => busy(e.currentTarget, async () => {
    const callsign = $('gp-callsign').value.trim();
    msg('Saving profile on-chain…');
    await saveProfileOnChain({ callsign, color: pickColor, primary: $('gp-primary').value, secondary: $('gp-secondary').value });
    await refreshWalletStatus();
    await adoptProfile();
    msg('Profile saved on Gno.land ✓');
    loadBoards(true);
  });
  $('lb-reload').onclick = () => loadBoards(true);
  $('wg-create').onclick = (e) => busy(e.currentTarget, async () => {
    const sel = hooks.getSelection();
    const room = (sel.room || '').trim();
    if (!room) throw new Error('Type or create a ROOM CODE first (Online Room card).');
    msg('Creating wager room (escrowing stake)…');
    await createWagerRoomOnChain({ roomCode: room, map: sel.map, mode: sel.mode, maxPlayers: 2, stakeGnot: +$('wg-stake').value || 1 });
    msg('Wager room created ✓ share the room code'); loadBoards(true);
  });
  $('wg-body').onclick = (e) => {
    const b = e.target.closest('[data-wg]'); if (!b) return;
    busy(b, async () => {
      const id = +b.dataset.id;
      msg('Sending transaction…');
      if (b.dataset.wg === 'join') await joinWagerRoomOnChain({ wagerId: id, stakeUgnot: +b.dataset.stake });
      else if (b.dataset.wg === 'win') await reportWagerWinnerOnChain({ wagerId: id, winnerAddress: b.dataset.a });
      else await cancelWagerRoomOnChain({ wagerId: id });
      msg('Done ✓'); loadBoards(true);
    });
  };
  document.querySelector('.tab[data-tab="gno"]').addEventListener('click', () => { paintWallet(); loadBoards(false); });
  document.querySelectorAll('.gno-subtab').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.gno-subtab').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.gno-pane').forEach(x => x.classList.toggle('on', x.id === 'gsub-' + b.dataset.gsub));
  }));

  paintWallet();
  autoReconnectWallet().then(async () => { if (getWalletState().connected) { await adoptProfile(); } paintWallet(); }).catch(() => { });

  // ---- called by the game when a round/match ends
  return {
    async onMatchEnd(res, game) {
      const w = getWalletState();
      if (!w.connected || !store.get('gnoAuto', false)) return;
      const say = (t, c) => game && game.hud && game.hud.feedText(t, c);
      say('Submitting result to Gno.land…', '#ffd60a');
      try {
        await recordMatchOnChain(res);
        const p = getWalletState().profile;
        say(`Recorded on-chain ✓ ${p ? p.tier + ' ' + p.rating + ' ELO' : ''}`, '#2bd66a');
        await adoptProfile(); paintWallet();
      } catch (e) { say('On-chain submit failed: ' + String(e.message || e).slice(0, 70), '#ff6b6b'); }
    },
  };
}
