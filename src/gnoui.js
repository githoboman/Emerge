// Menu "GNO.LAND" hub: auto-ready Guest Wallet (zero extension needed on mobile APK),
// Adena support, on-chain callsign registry, filtered ELO leaderboards + recent match feed,
// GRC721 ($EMTROPHY) achievement skins, escrowed GNOT wager rooms, and queued/auto match sync.
import {
  GNOWEB_URL, TROPHY_SKINS, connectAdena, connectGuestWallet, disconnectWallet, autoReconnectWallet,
  getWalletState, getGuestMnemonic, onWalletChange, refreshWalletStatus, formatGnot, shortAddr,
  fetchOverview, fetchLeaderboard, fetchProfile, resolveCallsignOnChain,
  saveProfileOnChain, recordMatchOnChain,
  createWagerRoomOnChain, joinWagerRoomOnChain, reportWagerWinnerOnChain, cancelWagerRoomOnChain,
} from './gno.js';
import { COLORS } from './config.js';
import { CLASSIC_MAPS } from './maps/index.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('emerge.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('emerge.' + k, JSON.stringify(v)); } catch { } },
};

function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'EM';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

const CHAIN_OK = (map, mode) => CLASSIC_MAPS.includes(map) && ['ffa', 'tdm', 'ctf', 'plant'].includes(mode);

export function initGnoUi(hooks) {
  let pickColor = hooks.getColor();
  let lastLoaded = 0;
  let lastCatalog = null;

  const msg = (t, bad = false) => {
    const el = $('gno-msg');
    if (!el) return;
    el.textContent = t || '';
    el.style.color = bad ? '#b3261e' : '#1d4ed8';
  };
  const busy = async (btn, fn) => {
    if (btn) btn.disabled = true;
    try { return await fn(); }
    catch (e) { msg(String(e.message || e).slice(0, 240), true); }
    finally { if (btn) btn.disabled = false; }
  };

  function getQueue() { return store.get('pendingMatches', []); }
  function setQueue(q) { store.set('pendingMatches', q.slice(-10)); paintSyncBtn(); }
  function paintSyncBtn() {
    const btn = $('gw-sync');
    if (!btn) return;
    const q = getQueue();
    btn.hidden = q.length === 0;
    if (q.length) btn.textContent = `SYNC ${q.length} QUEUED MATCH${q.length > 1 ? 'ES' : ''} ON-CHAIN`;
  }

  function unlockedColors(w) { return (w.profile && w.profile.skins) || []; }

  function prefillDraftFromLocal() {
    const w = getWalletState();
    if (w.profile && w.profile.exists && w.profile.verified) return;
    if ($('gp-callsign') && !$('gp-callsign').value.trim() && hooks.getCallsign) {
      $('gp-callsign').value = hooks.getCallsign() || '';
    }
    if (hooks.getLoadout) {
      const lo = hooks.getLoadout();
      if ($('gp-primary') && lo.primary) $('gp-primary').value = lo.primary;
      if ($('gp-secondary') && lo.secondary) $('gp-secondary').value = lo.secondary;
    }
  }

  function paintSwatches() {
    const w = getWalletState();
    const owned = new Set(unlockedColors(w).map(c => c.toLowerCase()));
    const all = [
      ...COLORS.map(c => ({ c, locked: false })),
      ...TROPHY_SKINS.map(s => ({ c: s.color, locked: !owned.has(s.color.toLowerCase()), name: s.skinName })),
    ];
    $('gp-swatches').innerHTML = all.map(o => `<button type="button" class="sw${o.c.toLowerCase() === String(pickColor).toLowerCase() ? ' on' : ''}${o.locked ? ' locked' : ''}" data-c="${o.c}" style="background:${o.c}" title="${o.locked ? 'Locked: ' + esc(o.name) + ' (earn the trophy)' : esc(o.name || o.c)}"></button>`).join('');
    hooks.setExtraColors([...owned]);
  }

  function paintTrophies() {
    const p = getWalletState().profile;
    const mintMap = new Map((lastCatalog || []).map(c => [c.key, c.minted]));
    $('tr-body').innerHTML = TROPHY_SKINS.map(s => {
      const got = !!(p && p.badges && p.badges.includes(s.key));
      const minted = mintMap.has(s.key) ? `${mintMap.get(s.key)} minted` : 'GRC721';
      return `<div class="tr-item${got ? ' got' : ''}">
        <i style="background:${s.color}"></i>
        <div style="flex:1;min-width:0">
          <b>${esc(s.name)} ${got ? '✓' : ''}</b>
          <small>${esc(s.desc)} · <b>${esc(s.skinName)}</b> (${esc(minted)})</small>
        </div>
        ${got ? `<button type="button" class="mini" data-equip="${s.color}">EQUIP</button>` : ''}
      </div>`;
    }).join('');
  }

  function paintWallet() {
    const w = getWalletState();
    const p = w.profile;
    const verBadge = $('pilot-verified');
    if (verBadge) verBadge.hidden = !(p && p.exists && p.verified);

    $('gw-status').innerHTML = w.connected
      ? `<b>${w.type === 'adena' ? 'ADENA' : 'GUEST'}</b> ${esc(shortAddr(w.address))} · ${esc(formatGnot(w.balanceUgnot))}` +
        (p && p.exists
          ? `<br>${p.verified ? '✓ ' : ''}${esc(p.callsign)} · ${esc(p.tier)} ${p.rating} ELO · ${p.wins}W/${p.matches}M · ${p.badges.length}/6 trophies`
          : '<br>No profile on-chain yet (save one in PROFILE).')
      : 'Disconnected. Solo & Online play works with no wallet.';
    $('gw-adena').disabled = !w.hasAdena;
    $('gw-adena').title = w.hasAdena ? '' : 'Adena extension not detected (Guest Wallet is active automatically)';
    prefillDraftFromLocal();
    paintSwatches();
    paintTrophies();
    paintSyncBtn();
  }

  async function adoptProfile() {
    const p = getWalletState().profile;
    if (!p || !p.exists || !p.verified) { prefillDraftFromLocal(); return; }
    $('gp-callsign').value = p.callsign;
    pickColor = p.color;
    $('gp-primary').value = p.primary;
    $('gp-secondary').value = p.secondary;
    hooks.applyProfile({ callsign: p.callsign, color: p.color, primary: p.primary, secondary: p.secondary });
    paintSwatches();
  }

  async function loadBoards(force = false) {
    if (!force && Date.now() - lastLoaded < 12000) return;
    lastLoaded = Date.now();
    $('lb-web').href = GNOWEB_URL;
    const filter = $('lb-filter') ? $('lb-filter').value : '';
    try {
      const [ov, filteredLb] = await Promise.all([
        fetchOverview(''),
        filter ? fetchLeaderboard(filter) : Promise.resolve(null),
      ]);
      lastCatalog = ov.catalog || null;
      if ($('gno-overview')) {
        $('gno-overview').innerHTML = `<span><b>${ov.players}</b> PLAYERS</span><span><b>${ov.matches}</b> MATCHES</span><span><b>${ov.trophies}</b> TROPHIES MINTED</span><span><b>${esc(formatGnot(ov.wagered_ugnot))}</b> WAGERED</span>`;
      }
      const lb = filteredLb || ov.leaderboard || [];
      $('lb-body').innerHTML = lb.length
        ? lb.slice(0, 12).map(r => `<div class="lb-row"><span>#${r.rank}</span><i class="dot" style="background:${esc(r.color)}"></i><b>${r.verified ? '✓ ' : ''}${esc(r.callsign)}</b><em>${esc(r.tier)}</em><span>${r.rating}</span><span>${r.wins}W/${r.matches}M</span></div>`).join('')
        : 'No matches recorded on this board yet.';
      const rm = ov.recent_matches || [];
      if ($('lb-matches')) {
        $('lb-matches').innerHTML = rm.length
          ? rm.slice(0, 6).map(m => `<div class="lb-row"><span>#${m.id}</span><i class="dot" style="background:${m.won ? '#2563eb' : '#9ca3af'}"></i><b>${esc(m.callsign)}</b><em>${esc(m.map.toUpperCase())}·${esc(m.mode.toUpperCase())}</em><span>${m.kills}K/${m.deaths}D</span><span>${m.won ? 'WIN' : 'LOSS'} (${m.delta >= 0 ? '+' : ''}${m.delta})</span></div>`).join('')
          : 'No recent matches yet.';
      }
      const wg = ov.wagers || [];
      const me = getWalletState().address;
      $('wg-body').innerHTML = wg.length
        ? wg.slice(0, 8).map(w => {
          const joined = w.participants.includes(me);
          const playBtn = w.status === 'OPEN' ? `<button class="mini" data-wg="play" data-room="${esc(w.room)}" data-map="${esc(w.map)}" data-mode="${esc(w.mode)}">PLAY ROOM →</button>` : '';
          const acts = w.status !== 'OPEN' ? '' : [
            playBtn,
            !joined && w.participants.length < w.max_players ? `<button class="mini" data-wg="join" data-id="${w.id}" data-stake="${w.stake}" data-room="${esc(w.room)}">JOIN (${esc(formatGnot(w.stake))})</button>` : '',
            joined && w.participants.length > 1 ? w.participants.filter(a => a !== me).map(a => `<button class="mini" data-wg="win" data-id="${w.id}" data-a="${a}">${esc(shortAddr(a))} WON</button>`).join('') + `<button class="mini" data-wg="win" data-id="${w.id}" data-a="${me}">I WON</button>` : '',
            joined ? `<button class="mini red" data-wg="cancel" data-id="${w.id}">CANCEL / REFUND</button>` : '',
          ].join('');
          return `<div class="wg-row"><b>#${w.id} · ROOM ${esc(w.room)}</b> (${esc(w.map.toUpperCase())} · ${esc(w.mode.toUpperCase())}) · stake ${esc(formatGnot(w.stake))} · pot <b>${esc(formatGnot(w.pool))}</b> · ${w.participants.length}/${w.max_players} players · <b>${esc(w.status)}</b><div>${acts}</div></div>`;
        }).join('')
        : 'No wager rooms yet. Create one above!';
    } catch (e) {
      $('lb-body').textContent = 'Realm query error: ' + String(e.message || e).slice(0, 100);
    }
    paintTrophies();
  }

  // ---- wiring
  onWalletChange(() => { paintWallet(); });
  $('gw-guest').onclick = (e) => busy(e.currentTarget, async () => {
    msg('Activating Guest Wallet…');
    await connectGuestWallet();
    await adoptProfile();
    const bal = getWalletState().balanceUgnot;
    msg(bal > 0 ? `Guest Wallet ready (${formatGnot(bal)}).` : 'Guest Wallet ready! Copy address & fund via Faucet to write on-chain.');
    loadBoards(true);
  });
  $('gw-adena').onclick = (e) => busy(e.currentTarget, async () => { await connectAdena(); await adoptProfile(); msg('Adena connected ✓'); loadBoards(true); });
  $('gw-off').onclick = () => { disconnectWallet(); msg('Wallet disconnected (offline/P2P play still works).'); };
  $('gw-refresh').onclick = (e) => busy(e.currentTarget, async () => { await refreshWalletStatus(); await adoptProfile(); await loadBoards(true); msg('Synced live onyx-1 state ✓'); });
  $('gw-copy').onclick = async () => {
    const a = getWalletState().address; if (!a) return msg('Activate Guest Wallet or Adena first.', true);
    try { await navigator.clipboard.writeText(a); msg(`Copied ${a} — paste into faucet.gno.land (onyx-1).`); } catch { msg(a); }
  };

  if ($('gw-seed-btn')) {
    $('gw-seed-btn').onclick = () => { $('gw-seed-box').hidden = !$('gw-seed-box').hidden; };
    $('gw-seed-show').onclick = () => {
      const m = getGuestMnemonic();
      if (!m) return msg('No guest seed stored yet.', true);
      $('gw-seed-in').value = m;
      msg('Current 12-word guest seed shown below — keep it private.');
    };
    $('gw-seed-import').onclick = (e) => busy(e.currentTarget, async () => {
      const phrase = $('gw-seed-in').value.trim();
      if (phrase.split(/\s+/).length < 12) throw new Error('Enter a valid 12- or 24-word BIP-39 seed phrase.');
      await connectGuestWallet(phrase);
      await adoptProfile();
      $('gw-seed-in').value = '';
      $('gw-seed-box').hidden = true;
      msg('Wallet imported & connected ✓');
      loadBoards(true);
    });
  }

  // Default auto-submit to TRUE so mobile APK users don't have to hunt for a checkbox
  $('gw-auto').checked = !!store.get('gnoAuto', true);
  $('gw-auto').onchange = () => store.set('gnoAuto', $('gw-auto').checked);

  if ($('gw-sync')) {
    $('gw-sync').onclick = (e) => busy(e.currentTarget, async () => {
      const q = getQueue();
      if (!q.length) return;
      msg(`Submitting ${q.length} queued match(es) to Gno.land…`);
      const rest = [...q];
      while (rest.length) {
        await recordMatchOnChain(rest[0]);
        rest.shift();
        setQueue(rest);
      }
      await adoptProfile();
      await loadBoards(true);
      msg('All queued matches recorded on Gno.land ✓');
    });
  }

  $('gp-swatches').onclick = (e) => {
    const b = e.target.closest('.sw'); if (!b) return;
    if (b.classList.contains('locked')) return msg(b.title, true);
    pickColor = b.dataset.c; paintSwatches();
  };
  $('tr-body').onclick = (e) => {
    const b = e.target.closest('[data-equip]'); if (!b) return;
    pickColor = b.dataset.equip;
    hooks.applyProfile({
      callsign: (hooks.getCallsign && hooks.getCallsign()) || $('gp-callsign').value || 'Hopper',
      color: pickColor,
      primary: $('gp-primary').value,
      secondary: $('gp-secondary').value,
    });
    paintSwatches();
    msg('Trophy skin equipped ✓ (Save Profile to persist on-chain)');
  };

  $('gp-save').onclick = (e) => busy(e.currentTarget, async () => {
    const callsign = ($('gp-callsign').value || (hooks.getCallsign && hooks.getCallsign()) || '').trim();
    if (!callsign) throw new Error('Enter a 2–16 character callsign.');
    $('gp-callsign').value = callsign;
    msg('Broadcasting SetProfile transaction to onyx-1…');
    await saveProfileOnChain({ callsign, color: pickColor, primary: $('gp-primary').value, secondary: $('gp-secondary').value });
    await refreshWalletStatus();
    await adoptProfile();
    msg('Profile & callsign registered on Gno.land ✓');
    loadBoards(true);
  });

  if ($('gp-lookup-btn')) {
    $('gp-lookup-btn').onclick = (e) => busy(e.currentTarget, async () => {
      const q = $('gp-lookup-in').value.trim();
      if (!q) return;
      $('gp-lookup-out').textContent = 'Querying realm…';
      const addr = await resolveCallsignOnChain(q);
      if (!addr) { $('gp-lookup-out').textContent = `Callsign "${q}" is available (unclaimed)!`; return; }
      const prof = await fetchProfile(addr);
      $('gp-lookup-out').textContent = `${prof.callsign} → ${shortAddr(addr)} · ${prof.tier} ${prof.rating} ELO · ${prof.wins}W/${prof.matches}M · ${prof.badges.length} trophies`;
    });
  }

  $('lb-reload').onclick = () => loadBoards(true);
  if ($('lb-filter')) $('lb-filter').onchange = () => loadBoards(true);

  $('wg-create').onclick = (e) => busy(e.currentTarget, async () => {
    const sel = hooks.getSelection();
    if (!CHAIN_OK(sel.map, sel.mode)) { msg('Wagers run on the four classic maps in FFA, TDM, CTF or Plant. Pick one on the Play screen first.'); return; }
    let room = (($('wg-room') && $('wg-room').value) || sel.room || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    if (!room || room.length < 2) room = genRoomCode();
    if ($('wg-room')) $('wg-room').value = room;
    if (hooks.setRoom) hooks.setRoom(room);
    const maxPlayers = $('wg-max') ? (+$('wg-max').value || 2) : 2;
    const stakeGnot = +$('wg-stake').value || 1;
    msg(`Escrowing ${stakeGnot} GNOT for room ${room}…`);
    await createWagerRoomOnChain({ roomCode: room, map: sel.map, mode: sel.mode, maxPlayers, stakeGnot });
    msg(`Wager room ${room} live on-chain ✓ Click PLAY ROOM → below to enter!`);
    loadBoards(true);
  });

  $('wg-body').onclick = (e) => {
    const b = e.target.closest('[data-wg]'); if (!b) return;
    if (b.dataset.wg === 'play') {
      if (hooks.launchOnline) hooks.launchOnline(b.dataset.room, b.dataset.map, b.dataset.mode);
      return;
    }
    busy(b, async () => {
      const id = +b.dataset.id;
      msg('Broadcasting wager transaction to onyx-1…');
      if (b.dataset.wg === 'join') {
        await joinWagerRoomOnChain({ wagerId: id, stakeUgnot: +b.dataset.stake });
        if (b.dataset.room && hooks.setRoom) hooks.setRoom(b.dataset.room);
      } else if (b.dataset.wg === 'win') {
        await reportWagerWinnerOnChain({ wagerId: id, winnerAddress: b.dataset.a });
      } else {
        await cancelWagerRoomOnChain({ wagerId: id });
      }
      msg('Wager room updated on-chain ✓');
      loadBoards(true);
    });
  };

  document.querySelector('.tab[data-tab="gno"]').addEventListener('click', () => {
    prefillDraftFromLocal();
    if ($('wg-room') && !$('wg-room').value) {
      const cur = hooks.getSelection().room;
      if (cur) $('wg-room').value = cur;
    }
    paintWallet();
    loadBoards(false);
  });
  document.querySelectorAll('.gno-subtab').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.gno-subtab').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.gno-pane').forEach(x => x.classList.toggle('on', x.id === 'gsub-' + b.dataset.gsub));
  }));

  paintWallet();
  loadBoards(false);
  autoReconnectWallet().then(async () => {
    if (getWalletState().connected) await adoptProfile();
    paintWallet();
    loadBoards(true);
  }).catch(() => { });

  // ---- called by the game when a round/match ends
  return {
    async onMatchEnd(res, game) {
      if (!store.get('gnoAuto', true)) return;
      // the deployed contract only knows the classic maps and modes, and would reject anything else
      if (!CHAIN_OK(res.map, res.mode)) return;
      const say = (t, c) => game && game.hud && game.hud.feedText(t, c);
      let w = getWalletState();
      if (!w.connected) {
        try { w = await connectGuestWallet(); } catch { return; }
      }
      // If Guest Wallet is unfunded (< 2.6 GNOT), queue cleanly instead of throwing an error mid-game!
      if (w.type === 'guest' && w.balanceUgnot < 2_600_000) {
        const q = getQueue();
        q.push(res);
        setQueue(q);
        say('Match saved to GNO.LAND queue (fund Guest Wallet to sync on-chain)', '#2563eb');
        return;
      }
      say('Recording match on Gno.land (onyx-1)…', '#2563eb');
      try {
        await recordMatchOnChain(res);
        const p = getWalletState().profile;
        say(`Recorded on-chain ✓ ${p ? p.tier + ' ' + p.rating + ' ELO' : ''}`, '#16a34a');
        await adoptProfile();
        paintWallet();
        loadBoards(true);
      } catch (e) {
        const q = getQueue();
        q.push(res);
        setQueue(q);
        say('Queued match for retry: ' + String(e.message || e).slice(0, 60), '#d97706');
      }
    },
  };
}
