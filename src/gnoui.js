// Menu "Gno.land" hub: auto-ready Guest Wallet (zero extension needed on mobile APK),
// Adena support, on-chain callsign registry, [TAG] Clans + Clan Leaderboard,
// Deterministic Daily Arena Bounties, filtered ELO leaderboards (all 6 maps & 5 modes),
// GRC721 ($EMTROPHY) achievement skins, escrowed GNOT wager rooms, and auto match sync.
import {
  TROPHY_SKINS, getActiveNetwork, switchNetwork, probeMainnetLive,
  connectAdena, connectGuestWallet, disconnectWallet, autoReconnectWallet,
  getWalletState, getGuestMnemonic, onWalletChange, refreshWalletStatus, formatGnot, shortAddr,
  fetchOverview, fetchLeaderboard, fetchProfile, resolveCallsignOnChain,
  saveProfileOnChain, createClanOnChain, joinClanOnChain, leaveClanOnChain,
  recordMatchOnChain, createWagerRoomOnChain, joinWagerRoomOnChain,
  reportWagerWinnerOnChain, cancelWagerRoomOnChain,
} from './gno.js';
import { COLORS, ONCHAIN_GUN } from './config.js';
import { MAP_LIST } from './maps/index.js';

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

// the maps and modes the deployed realm accepts (newer ones are played but not recorded until it is updated)
// Set to true once the updated realm (gno/p/emerge_elo + gno/r/emerge, which accept the Sandpit and Battle
// Royale) is deployed. Until then those matches are played but not sent, so the old realm never rejects them.
export const REALM_HAS_ROYALE = true;
const VALID_MAPS = ['garden', 'desk', 'maple', 'sunstone', 'drill', 'saltworks', ...(REALM_HAS_ROYALE ? ['sandpit'] : [])];
const VALID_MODES = ['zones', 'ffa', 'tdm', 'ctf', 'plant', ...(REALM_HAS_ROYALE ? ['br'] : [])];
const CHAIN_OK = (map, mode) => VALID_MAPS.includes(map) && VALID_MODES.includes(mode);

export function initGnoUi(hooks) {
  let pickColor = hooks.getColor();
  let lastLoaded = 0;
  let lastCatalog = null;
  let lastDailyBounty = null;

  const msg = (t, bad = false) => {
    const el = $('gno-msg');
    if (!el) return;
    el.textContent = t || '';
    el.style.color = bad ? '#c22943' : '#23824a';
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
    if (q.length) btn.textContent = `Sync ${q.length} queued match${q.length > 1 ? 'es' : ''} on-chain`;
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
      if ($('gp-primary') && lo.primary) $('gp-primary').value = ONCHAIN_GUN[lo.primary] || lo.primary;
      if ($('gp-secondary') && lo.secondary) $('gp-secondary').value = ONCHAIN_GUN[lo.secondary] || lo.secondary;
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
        ${got ? `<button type="button" class="mini" data-equip="${s.color}">Equip</button>` : ''}
      </div>`;
    }).join('');
  }

  function paintBounty() {
    const banner = $('gno-bounty-banner');
    if (!banner) return;
    const p = getWalletState().profile;
    const b = (p && p.daily_bounty) || lastDailyBounty;
    if (!b) return;
    const done = !!b.completed;
    banner.classList.toggle('done', done);
    banner.innerHTML = `<div><b>Daily Bounty: ${esc(b.title)}</b> <span>(${esc(b.desc)})</span></div>
      <span class="bounty-pill">${done ? `Done ✓ · Streak ${b.streak || 1}d` : `+${b.bonus_elo} ELO · Active`}</span>`;
  }

  function paintWallet() {
    const w = getWalletState();
    const p = w.profile;
    const net = getActiveNetwork();
    if ($('gno-net') && $('gno-net').value !== net.chainId) $('gno-net').value = net.chainId;
    if ($('gw-faucet')) $('gw-faucet').hidden = !net.faucetUrl;
    if ($('lb-web')) $('lb-web').href = net.gnowebUrl;
    const verBadge = $('pilot-verified');
    if (verBadge) verBadge.hidden = !(p && p.exists && p.verified);

    const clanTag = p && p.clan ? `[${esc(p.clan)}] ` : '';
    $('gw-status').innerHTML = w.connected
      ? `<b>${w.type === 'adena' ? 'ADENA' : 'GUEST'}</b> ${esc(shortAddr(w.address))} · ${esc(formatGnot(w.balanceUgnot))}` +
        (p && p.exists
          ? `<br>${p.verified ? '✓ ' : ''}${clanTag}${esc(p.callsign)} · ${esc(p.tier)} ${p.rating} ELO · ${p.wins}W/${p.matches}M · ${p.badges.length}/6 trophies`
          : '<br>No profile on-chain yet (save one in Profile).')
      : 'Disconnected. Solo & Online play works with no wallet.';
    if ($('gc-status')) {
      $('gc-status').innerHTML = p && p.clan
        ? `Active squad: <b>[${esc(p.clan)}]</b> · Bounty streak: <b>${p.bounty_streak || 0}d</b> (${p.bounties_done || 0} completed)`
        : 'Not in a clan yet. Create or join a 2–5 letter squad tag below!';
    }
    $('gw-adena').disabled = !w.hasAdena;
    $('gw-adena').title = w.hasAdena ? '' : 'Adena extension not detected (Guest Wallet is active automatically)';
    prefillDraftFromLocal();
    paintSwatches();
    paintTrophies();
    paintBounty();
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
    paintBounty();
  }

  async function loadBoards(force = false) {
    if (!force && Date.now() - lastLoaded < 12000) return;
    lastLoaded = Date.now();
    const net = getActiveNetwork();
    $('lb-web').href = net.gnowebUrl;
    const filter = $('lb-filter') ? $('lb-filter').value : '';
    try {
      const [ov, filteredLb] = await Promise.all([
        fetchOverview(''),
        filter ? fetchLeaderboard(filter) : Promise.resolve(null),
      ]);
      lastCatalog = ov.catalog || null;
      lastDailyBounty = ov.daily_bounty || lastDailyBounty;
      paintBounty();

      if ($('gno-overview')) {
        $('gno-overview').innerHTML = `<span><b>${esc(net.chainId)}</b></span><span><b>${ov.players}</b> Players</span><span><b>${ov.clans_count ?? 0}</b> Clans</span><span><b>${ov.matches}</b> Matches</span><span><b>${ov.trophies}</b> Trophies</span><span><b>${esc(formatGnot(ov.wagered_ugnot))}</b> Wagered</span>`;
      }

      if ($('clans-body')) {
        const clans = ov.clans || [];
        const myClan = getWalletState().profile?.clan || '';
        $('clans-body').innerHTML = clans.length
          ? clans.map(c => `<div class="lb-row">
              <span>#${c.rank}</span>
              <i class="dot" style="background:${myClan === c.tag ? '#23824a' : '#ffc629'}"></i>
              <b><span class="clan-tag">[${esc(c.tag)}]</span> ${esc(c.name)}</b>
              <em>${c.members} mbr${c.members > 1 ? 's' : ''}</em>
              <span>${c.total_elo} ELO</span>
              ${myClan === c.tag ? '<span>Joined ✓</span>' : `<button type="button" class="mini" data-join-clan="${esc(c.tag)}">Join</button>`}
            </div>`).join('')
          : 'No clans registered yet. Create the first [TAG] above!';
      }

      const lb = filteredLb || ov.leaderboard || [];
      $('lb-body').innerHTML = lb.length
        ? lb.slice(0, 12).map(r => `<div class="lb-row"><span>#${r.rank}</span><i class="dot" style="background:${esc(r.color)}"></i><b>${r.clan ? `<span class="clan-tag">[${esc(r.clan)}]</span>` : ''}${r.verified ? '✓ ' : ''}${esc(r.callsign)}</b><em>${esc(r.tier)}</em><span>${r.rating}</span><span>${r.wins}W/${r.matches}M</span></div>`).join('')
        : 'No matches recorded on this board yet.';
      const rm = ov.recent_matches || [];
      if ($('lb-matches')) {
        $('lb-matches').innerHTML = rm.length
          ? rm.slice(0, 6).map(m => `<div class="lb-row"><span>#${m.id}</span><i class="dot" style="background:${m.won ? '#23824a' : '#9ca3af'}"></i><b>${esc(m.callsign)}</b><em>${esc(m.map.toUpperCase())}·${esc(m.mode.toUpperCase())}</em><span>${m.kills}K/${m.deaths}D</span><span>${m.won ? 'WIN' : 'LOSS'} (${m.delta >= 0 ? '+' : ''}${m.delta})</span></div>`).join('')
          : 'No recent matches yet.';
      }
      const wg = ov.wagers || [];
      const me = getWalletState().address;
      $('wg-body').innerHTML = wg.length
        ? wg.slice(0, 8).map(w => {
          const joined = w.participants.includes(me);
          const playBtn = w.status === 'OPEN' ? `<button class="mini" data-wg="play" data-room="${esc(w.room)}" data-map="${esc(w.map)}" data-mode="${esc(w.mode)}">Play room →</button>` : '';
          const acts = w.status !== 'OPEN' ? '' : [
            playBtn,
            !joined && w.participants.length < w.max_players ? `<button class="mini" data-wg="join" data-id="${w.id}" data-stake="${w.stake}" data-room="${esc(w.room)}">Join (${esc(formatGnot(w.stake))})</button>` : '',
            joined && w.participants.length > 1 ? w.participants.filter(a => a !== me).map(a => `<button class="mini" data-wg="win" data-id="${w.id}" data-a="${a}">${esc(shortAddr(a))} won</button>`).join('') + `<button class="mini" data-wg="win" data-id="${w.id}" data-a="${me}">I won</button>` : '',
            joined ? `<button class="mini red" data-wg="cancel" data-id="${w.id}">Cancel / refund</button>` : '',
          ].join('');
          return `<div class="wg-row"><b>#${w.id} · Room ${esc(w.room)}</b> (${esc(w.map.toUpperCase())} · ${esc(w.mode.toUpperCase())}) · stake ${esc(formatGnot(w.stake))} · pot <b>${esc(formatGnot(w.pool))}</b> · ${w.participants.length}/${w.max_players} players · <b>${esc(w.status)}</b><div>${acts}</div></div>`;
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
  $('gw-refresh').onclick = (e) => busy(e.currentTarget, async () => { await refreshWalletStatus(); await adoptProfile(); await loadBoards(true); msg(`Synced live ${getActiveNetwork().chainId} state ✓`); });
  $('gw-copy').onclick = async () => {
    const a = getWalletState().address; if (!a) return msg('Activate Guest Wallet or Adena first.', true);
    const net = getActiveNetwork();
    try { await navigator.clipboard.writeText(a); msg(`Copied ${a} (${net.chainId}).`); } catch { msg(a); }
  };
  if ($('gno-net')) {
    $('gno-net').onchange = (e) => busy(e.currentTarget, async () => {
      const key = e.target.value;
      store.set('gnoNetwork', key);
      await switchNetwork(key);
      await adoptProfile();
      await loadBoards(true);
      msg(`Switched to ${getActiveNetwork().label} ✓`);
    });
  }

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
    msg(`Broadcasting SetProfile transaction to ${getActiveNetwork().chainId}…`);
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
      const clanStr = prof.clan ? `[${prof.clan}] ` : '';
      $('gp-lookup-out').textContent = `${clanStr}${prof.callsign} → ${shortAddr(addr)} · ${prof.tier} ${prof.rating} ELO · ${prof.wins}W/${prof.matches}M · ${prof.badges.length} trophies`;
    });
  }

  // ---- Clan wiring
  if ($('gc-create')) {
    $('gc-create').onclick = (e) => busy(e.currentTarget, async () => {
      const tag = ($('gc-tag').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const name = ($('gc-name').value || '').trim();
      if (tag.length < 2 || tag.length > 5) throw new Error('Clan tag must be 2–5 letters or digits.');
      if (name.length < 2 || name.length > 24) throw new Error('Clan name must be 2–24 characters.');
      $('gc-tag').value = tag;
      msg(`Registering clan [${tag}] on-chain…`);
      await createClanOnChain({ tag, name });
      msg(`Clan [${tag}] created ✓`);
      loadBoards(true);
    });
  }
  if ($('gc-join')) {
    $('gc-join').onclick = (e) => busy(e.currentTarget, async () => {
      const tag = ($('gc-join-tag').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (tag.length < 2) throw new Error('Enter a 2–5 character clan tag to join.');
      msg(`Joining clan [${tag}]…`);
      await joinClanOnChain(tag);
      msg(`Joined clan [${tag}] ✓`);
      loadBoards(true);
    });
  }
  if ($('gc-leave')) {
    $('gc-leave').onclick = (e) => busy(e.currentTarget, async () => {
      msg('Leaving current clan…');
      await leaveClanOnChain();
      msg('Left clan ✓');
      loadBoards(true);
    });
  }
  if ($('clans-body')) {
    $('clans-body').onclick = (e) => {
      const b = e.target.closest('[data-join-clan]'); if (!b) return;
      const tag = b.dataset.joinClan;
      busy(b, async () => {
        msg(`Joining clan [${tag}]…`);
        await joinClanOnChain(tag);
        msg(`Joined clan [${tag}] ✓`);
        loadBoards(true);
      });
    };
  }

  $('lb-reload').onclick = () => loadBoards(true);
  if ($('lb-filter')) $('lb-filter').onchange = () => loadBoards(true);

  $('wg-create').onclick = (e) => busy(e.currentTarget, async () => {
    const sel = hooks.getSelection();
    if (!CHAIN_OK(sel.map, sel.mode)) { msg('Pick a valid Arena & Mode on the Play screen first.', true); return; }
    let room = (($('wg-room') && $('wg-room').value) || sel.room || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    if (!room || room.length < 2) room = genRoomCode();
    if ($('wg-room')) $('wg-room').value = room;
    if (hooks.setRoom) hooks.setRoom(room);
    const maxPlayers = $('wg-max') ? (+$('wg-max').value || 2) : 2;
    const stakeGnot = +$('wg-stake').value || 1;
    msg(`Escrowing ${stakeGnot} GNOT for room ${room}…`);
    await createWagerRoomOnChain({ roomCode: room, map: sel.map, mode: sel.mode, maxPlayers, stakeGnot });
    msg(`Wager room ${room} live on-chain ✓ Click Play room → below to enter!`);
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
      msg(`Broadcasting wager transaction to ${getActiveNetwork().chainId}…`);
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
  (async () => {
    const savedNet = store.get('gnoNetwork', 'auto');
    if (savedNet === 'gnoland-1') {
      await switchNetwork('gnoland-1').catch(() => { });
    } else if (savedNet === 'auto') {
      const live = await probeMainnetLive();
      if (live) await switchNetwork('gnoland-1').catch(() => { });
    }
    await autoReconnectWallet();
    if (getWalletState().connected) await adoptProfile();
    paintWallet();
    loadBoards(true);
  })().catch(() => { });

  // ---- called by the game when a round/match ends
  return {
    async onMatchEnd(res, game) {
      if (!store.get('gnoAuto', true)) return;
      if (!CHAIN_OK(res.map, res.mode)) return;
      const say = (t, c) => game && game.hud && game.hud.feedText(t, c);
      let w = getWalletState();
      if (!w.connected) {
        try { w = await connectGuestWallet(); } catch { return; }
      }
      const net = getActiveNetwork();
      const minNeeded = (net.gasFeeUgnot || 200_000) + 1_600_000;
      if (w.type === 'guest' && w.balanceUgnot < minNeeded) {
        const q = getQueue();
        q.push(res);
        setQueue(q);
        say('Match saved to Gno.land queue (fund Guest Wallet to sync on-chain)', '#2a6fdb');
        return;
      }
      say(`Recording match on Gno.land (${net.chainId})…`, '#2a6fdb');
      try {
        const out = await recordMatchOnChain(res);
        let bountyMsg = '';
        try {
          // rawReturn holds GnoVM string response if returned; refreshWalletStatus already updated profile
          if (out && out.rawReturn && out.rawReturn.includes('"bounty_completed":true')) {
            bountyMsg = ' · Daily Bounty ✓';
          }
        } catch { }
        const p = getWalletState().profile;
        say(`Recorded on-chain ✓ ${p ? p.tier + ' ' + p.rating + ' ELO' : ''}${bountyMsg}`, '#23824a');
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
