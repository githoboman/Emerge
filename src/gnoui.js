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
  fetchHandshakes, fetchHandshake, sealHandshake, handshakeUrl,
  fetchShirt, shirtCheckIn, shirtClaim, shirtUrl,
} from './gno.js';
import { sealArgs, recordId } from './handshake.js';
import { COLORS, ONCHAIN_GUN } from './config.js';
import { MODES } from './modes.js';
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

  // ---- pages: a home page with one card per thing you can do, and each card opens its own page
  const PAGES = {
    home: ['Gno.land', 'Play first. Save your name, rank and trophies here whenever you like.'],
    profile: ['Profile', 'Save your callsign and nobody else can take it.'],
    board: ['Ranks', 'Every saved match moves your rating up or down.'],
    clans: ['Clans', 'Wear one tag and add your ratings together.'],
    trophies: ['Trophies', 'Earn one in a match and its colour is yours to wear.'],
    wagers: ['Wagers', 'Everyone puts in the same GNOT. The winner takes the pot.'],
    wallet: ['Wallet', 'It holds your GNOT and pays the small fee each time you save.'],
  };
  function go(id, inner) {
    document.querySelectorAll('.gno-pane').forEach(x => x.classList.toggle('on', x.id === 'gsub-' + id));
    $('gno-title').textContent = PAGES[id][0]; $('gno-about').textContent = PAGES[id][1]; $('gno-back').hidden = id === 'home';
    msg(''); $('gw-seed-in').value = '';                  // never leave the backup words on screen
    const pane = $('gsub-' + id), first = pane.querySelector('.gseg button'); if (first) inside(pane, inner || first.dataset.gin);
    if (id === 'wagers') { const c = hooks.getSelection(), m = MAP_LIST.find(x => x.id === c.map); $('wg-where').textContent = `You play ${MODES[c.mode].name} on ${m ? m.name : c.map}. Change it on the Play screen.`; }
  }
  function inside(pane, key) {
    pane.querySelectorAll('.gseg button').forEach(b => { b.classList.toggle('on', b.dataset.gin === key); b.setAttribute('aria-pressed', String(b.dataset.gin === key)); });
    pane.querySelectorAll('.gin').forEach(x => x.classList.toggle('on', x.dataset.gin === key));
  }
  // the one thing worth doing next, so nobody has to work out the order
  let next = null, ready = false;                          // ready: the saved wallet has been looked up
  function paintHome() {
    const w = getWalletState(), p = w.profile, mine = !!(p && p.exists && p.verified), net = getActiveNetwork(), q = getQueue().length;
    const poor = w.balanceUgnot < (net.gasFeeUgnot || 200_000) + 1_600_000;
    $('gh-dot').style.background = mine ? p.color : hooks.getColor();
    $('gh-name').textContent = mine ? (p.clan ? `[${p.clan}] ` : '') + p.callsign : (hooks.getCallsign() || 'Player');
    let line, label;
    if (!ready) { $('gh-line').textContent = 'Checking your account…'; $('gh-next').hidden = true; return; }
    if (!w.connected) { line = 'Your matches are not being saved.'; label = 'Turn on saving'; next = () => $('gw-guest').click(); }
    else if (!mine) {
      line = poor ? 'Add a little GNOT to your wallet, then claim this name.' : 'This name is not saved yet.';
      label = poor ? 'Add GNOT' : 'Claim your name'; next = () => go(poor ? 'wallet' : 'profile');
    } else {
      line = `${p.tier} · rating ${p.rating} · ${p.wins} win${p.wins === 1 ? '' : 's'} in ${p.matches} match${p.matches === 1 ? '' : 'es'}`;
      if (q && poor) { line += ` · ${q} waiting to be saved`; label = 'Add GNOT'; next = () => go('wallet'); }
      else if (q) { label = `Save ${q} match${q === 1 ? '' : 'es'}`; next = () => $('gw-sync').click(); }
      else { label = 'See ranks'; next = () => go('board'); }
    }
    $('gh-line').textContent = line; $('gh-next').textContent = label; $('gh-next').hidden = false;
    $('gh-profile').textContent = mine ? 'Name saved ✓' : 'Own your name and colour';
    $('gh-clans').textContent = p && p.clan ? `You are in ${p.clan}` : 'Team up under one tag';
    $('gh-trophies').textContent = p && p.badges && p.badges.length ? `${p.badges.length} of ${TROPHY_SKINS.length} earned` : 'Win new colours';
    $('gh-wallet').textContent = w.connected ? formatGnot(w.balanceUgnot) : 'Not connected';
  }

  // ---- 1 v 1 results both players signed (Handshake). Kept here until sealed on Gno.land.
  const getProofs = () => store.get('proofs', []);
  function keepProof(p) {
    const id = recordId(p.s);
    const list = getProofs().filter(x => x.id !== id || x.s.seq > p.s.seq);
    if (list.some(x => x.id === id)) return null;
    const item = { id, s: p.s, sigs: p.sigs, sealed: false, at: Date.now() };
    list.unshift(item); store.set('proofs', list.slice(0, 12)); return item;
  }
  function markSealed(id) { store.set('proofs', getProofs().map(x => x.id === id ? { ...x, sealed: true } : x)); }
  // true when sealed now or already; false when it has to wait (no realm here, no GNOT)
  async function sealProof(item, say = () => { }) {
    let onChain;
    try { onChain = await fetchHandshake(item.id); } catch { return false; } // realm not on this network yet
    if (onChain && onChain.seq >= item.s.seq) { markSealed(item.id); return true; }
    let w = getWalletState();
    if (!w.connected) { try { w = await connectGuestWallet(); } catch { return false; } }
    if (w.type === 'guest' && w.balanceUgnot < (getActiveNetwork().gasFeeUgnot || 200_000) + 1_600_000) return false;
    try {
      await sealHandshake(sealArgs(item.s, item.sigs));
      markSealed(item.id); say('Result sealed on Gno.land ✓ Both players signed it', '#23824a');
      return true;
    } catch { return false; }
  }
  async function paintProofs() {
    const box = $('hs-list'); if (!box) return;
    const mine = getProofs(), chain = await fetchHandshakes('emerge', 8);
    const row = (body, tag, link) => `<div class="lb-row hs-row"><b>${esc(body.replace(/ \| (final|live)$/, ''))}</b><span>${tag}</span>${link}</div>`;
    const waiting = mine.filter(x => !x.sealed).map(x => row(x.s.body, x.s.body.endsWith('live') ? 'Signed by both · left early' : 'Signed by both',
      chain ? `<button type="button" class="mini" data-seal="${esc(x.id)}">Seal</button>` : ''));
    const done = (chain || []).map(r => row(r.body, '✓ Verified', `<a class="mini" target="_blank" rel="noopener" href="${esc(handshakeUrl(r.id))}">Proof ↗</a>`));
    box.innerHTML = waiting.concat(done).join('') || 'Play a 1 v 1 online. Both players sign the score, so nobody can fake it.';
    if ($('hs-web')) { $('hs-web').hidden = !chain; $('hs-web').href = handshakeUrl(); }
  }
  if ($('hs-list')) $('hs-list').onclick = (e) => {
    const b = e.target.closest('[data-seal]'); if (!b) return;
    const item = getProofs().find(x => x.id === b.dataset.seal); if (!item) return;
    busy(b, async () => { const ok = await sealProof(item); msg(ok ? 'Result sealed ✓' : 'Could not seal yet. It needs a little GNOT for gas', !ok); paintProofs(); });
  };

  // ---- Christmas shirt: check in after your first saved match of the event, claim after 3 more
  let shirt = null;
  async function paintShirt() {
    const box = $('gh-shirt'), w = getWalletState(); if (!box) return;
    shirt = w.address ? await fetchShirt(w.address) : null;
    box.hidden = !shirt || (!shirt.open && !shirt.number);
    if (!shirt) return;
    if (shirt.number) store.set('shirt', shirt.number);
    const left = Math.max(0, shirt.need - shirt.played), go = $('gh-shirt-go');
    $('gh-shirt-line').textContent = shirt.number ? `You own shirt #${shirt.number} of ${shirt.total}. You wear it in every match.`
      : !shirt.checked_in ? 'Save a match to check in, then play 3 more. Ends 6 January.'
      : left ? `${left} more match${left > 1 ? 'es' : ''} to go. ${shirt.total} shirts made so far.` : 'Ready to claim!';
    go.hidden = !!shirt.number || !shirt.open || (shirt.checked_in && left > 0);
    go.textContent = shirt.checked_in ? 'Claim' : 'Check in';
  }
  if ($('gh-shirt-go')) $('gh-shirt-go').onclick = (e) => busy(e.currentTarget, async () => {
    try {
      if (!shirt.checked_in) { await shirtCheckIn(); msg('Checked in ✓ Play 3 matches and come back'); }
      else { await shirtClaim(); msg('The Christmas shirt is yours ✓ It shows in your next match'); }
    } catch (err) { msg(String(err.message || err).includes('GNOT') ? 'It needs a little GNOT for gas' : 'Could not do that yet', true); }
    paintShirt();
  });
  async function shirtAfterMatch() {
    try { await paintShirt(); if (shirt && shirt.open && !shirt.checked_in && !shirt.number) { await shirtCheckIn(); await paintShirt(); } } catch { }
  }

  function getQueue() { return store.get('pendingMatches', []); }
  function setQueue(q) { store.set('pendingMatches', q.slice(-10)); paintSyncBtn(); }
  function paintSyncBtn() {
    const btn = $('gw-sync');
    if (!btn) return;
    const q = getQueue();
    btn.hidden = q.length === 0;
    if (q.length) btn.textContent = `Save ${q.length} waiting match${q.length > 1 ? 'es' : ''}`;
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
    banner.innerHTML = `<div><b>Daily Bounty: ${esc(b.title)}</b> <span>${esc(b.desc)}</span></div>
      <span class="bounty-pill">${done ? `Done ✓ · ${b.streak || 1} day streak` : `+${b.bonus_elo} ELO`}</span>`;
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
          : '<br>No profile saved yet.')
      : 'Not connected. You can still play everything.';
    if ($('gc-status')) {
      $('gc-status').innerHTML = p && p.clan
        ? `You are in <b>[${esc(p.clan)}]</b>`
        : 'You are not in a clan.';
      $('gc-leave').hidden = !(p && p.clan);
    }
    $('gw-adena').disabled = !w.hasAdena;
    $('gw-adena').title = w.hasAdena ? '' : 'Adena extension not detected (Guest Wallet is active automatically)';
    prefillDraftFromLocal();
    paintSwatches();
    paintTrophies();
    paintBounty();
    paintSyncBtn();
    paintHome();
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
    paintProofs().catch(() => { }); paintShirt().catch(() => { });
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
        $('gno-overview').innerHTML = `<span>${net.faucetUrl ? 'Testnet' : 'Live on mainnet'}</span><span><b>${ov.players}</b> ${ov.players === 1 ? 'player' : 'players'}</span><span><b>${ov.clans_count ?? 0}</b> ${ov.clans_count === 1 ? 'clan' : 'clans'}</span><span><b>${ov.matches}</b> ${ov.matches === 1 ? 'match' : 'matches'}</span><span><b>${ov.trophies}</b> ${ov.trophies === 1 ? 'trophy' : 'trophies'}</span><span><b>${esc(formatGnot(ov.wagered_ugnot))}</b> wagered</span>`;
      }

      if ($('clans-body')) {
        const clans = ov.clans || [];
        const myClan = getWalletState().profile?.clan || '';
        $('clans-body').innerHTML = clans.length
          ? clans.map(c => `<div class="lb-row">
              <span>#${c.rank}</span>
              <i class="dot" style="background:${myClan === c.tag ? '#23824a' : '#ffc629'}"></i>
              <b><span class="clan-tag">[${esc(c.tag)}]</span> ${esc(c.name)}</b>
              <em>${c.members} member${c.members > 1 ? 's' : ''}</em>
              <span>${c.total_elo} ELO</span>
              ${myClan === c.tag ? '<span>Joined ✓</span>' : `<button type="button" class="mini" data-join-clan="${esc(c.tag)}">Join</button>`}
            </div>`).join('')
          : 'No clans yet. Start the first one.';
      }

      const lb = filteredLb || ov.leaderboard || [];
      $('lb-body').innerHTML = lb.length
        ? lb.slice(0, 12).map(r => `<div class="lb-row"><span>#${r.rank}</span><i class="dot" style="background:${esc(r.color)}"></i><b>${r.clan ? `<span class="clan-tag">[${esc(r.clan)}]</span>` : ''}${r.verified ? '✓ ' : ''}${esc(r.callsign)}</b><em>${esc(r.tier)}</em><span>${r.rating}</span><span>${r.wins}W/${r.matches}M</span></div>`).join('')
        : 'No saved matches here yet.';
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
        : 'No open rooms. Start one and share its code.';
    } catch (e) {
      console.warn('gno boards', e); $('lb-body').textContent = 'Could not reach Gno.land. Check your connection, then tap Reload.';
    }
    paintTrophies();
  }

  // ---- wiring
  onWalletChange(() => { paintWallet(); });
  $('gw-guest').onclick = (e) => busy(e.currentTarget, async () => {
    msg('Opening your wallet…');
    await connectGuestWallet();
    await adoptProfile();
    const bal = getWalletState().balanceUgnot;
    msg(bal > 0 ? `Wallet ready (${formatGnot(bal)}).` : 'Wallet ready. Send a little GNOT to its address to start saving.');
    loadBoards(true);
  });
  $('gw-adena').onclick = (e) => busy(e.currentTarget, async () => { await connectAdena(); await adoptProfile(); msg('Adena connected ✓'); loadBoards(true); });
  $('gw-off').onclick = () => { disconnectWallet(); msg('Wallet disconnected. You can still play everything.'); };
  $('gw-refresh').onclick = (e) => busy(e.currentTarget, async () => { await refreshWalletStatus(); await adoptProfile(); await loadBoards(true); msg('Up to date ✓'); });
  $('gw-copy').onclick = async () => {
    const a = getWalletState().address; if (!a) return msg('Connect a wallet first, under Network.', true);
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

  {
    $('gw-seed-show').onclick = () => {
      const m = getGuestMnemonic();
      if (!m) return msg('This wallet has no words stored here.', true);
      $('gw-seed-in').value = m;
      msg('Your words are in the box. Keep them private.');
    };
    $('gw-seed-import').onclick = (e) => busy(e.currentTarget, async () => {
      const phrase = $('gw-seed-in').value.trim();
      if (phrase.split(/\s+/).length < 12) throw new Error('Enter all 12 or 24 words.');
      await connectGuestWallet(phrase);
      await adoptProfile();
      $('gw-seed-in').value = '';
      msg('Wallet restored ✓');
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
      msg(`Saving ${q.length} match${q.length > 1 ? 'es' : ''}…`);
      const rest = [...q];
      while (rest.length) {
        await recordMatchOnChain(rest[0]);
        rest.shift();
        setQueue(rest);
      }
      await adoptProfile();
      await loadBoards(true);
      msg('All matches saved ✓');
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
    msg('Colour on ✓ Save your profile to keep it.');
  };

  $('gp-save').onclick = (e) => busy(e.currentTarget, async () => {
    const callsign = ($('gp-callsign').value || (hooks.getCallsign && hooks.getCallsign()) || '').trim();
    if (!callsign) throw new Error('Enter a 2–16 character callsign.');
    $('gp-callsign').value = callsign;
    msg('Saving your profile…');
    await saveProfileOnChain({ callsign, color: pickColor, primary: $('gp-primary').value, secondary: $('gp-secondary').value });
    await refreshWalletStatus();
    await adoptProfile();
    msg('Profile saved ✓');
    loadBoards(true);
  });

  if ($('gp-lookup-btn')) {
    $('gp-lookup-btn').onclick = (e) => busy(e.currentTarget, async () => {
      const q = $('gp-lookup-in').value.trim();
      if (!q) return;
      $('gp-lookup-out').textContent = 'Looking…';
      const addr = await resolveCallsignOnChain(q);
      if (!addr) { $('gp-lookup-out').textContent = `“${q}” is free. You can claim it.`; return; }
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
      msg(`Starting clan [${tag}]…`);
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
    if (!confirm(`Put ${stakeGnot} GNOT from your wallet into room ${room}?`)) return;
    msg(`Opening room ${room}…`);
    await createWagerRoomOnChain({ roomCode: room, map: sel.map, mode: sel.mode, maxPlayers, stakeGnot });
    msg(`Room ${room} is open ✓ Share the code, then tap Play room.`);
    loadBoards(true);
  });

  $('wg-body').onclick = (e) => {
    const b = e.target.closest('[data-wg]'); if (!b) return;
    if (b.dataset.wg === 'play') {
      if (hooks.launchOnline) hooks.launchOnline(b.dataset.room, b.dataset.map, b.dataset.mode);
      return;
    }
    if (b.dataset.wg === 'join' && !confirm(`Put ${formatGnot(+b.dataset.stake)} from your wallet into room ${b.dataset.room}?`)) return;
    busy(b, async () => {
      const id = +b.dataset.id;
      msg('Sending…');
      if (b.dataset.wg === 'join') {
        await joinWagerRoomOnChain({ wagerId: id, stakeUgnot: +b.dataset.stake });
        if (b.dataset.room && hooks.setRoom) hooks.setRoom(b.dataset.room);
      } else if (b.dataset.wg === 'win') {
        await reportWagerWinnerOnChain({ wagerId: id, winnerAddress: b.dataset.a });
      } else {
        await cancelWagerRoomOnChain({ wagerId: id });
      }
      msg('Done ✓');
      loadBoards(true);
    });
  };

  document.querySelector('.tab[data-tab="gno"]').addEventListener('click', () => {
    prefillDraftFromLocal();
    if ($('wg-room') && !$('wg-room').value) {
      const cur = hooks.getSelection().room;
      if (cur) $('wg-room').value = cur;
    }
    go('home');
    paintWallet();
    loadBoards(false);
  });
  document.querySelectorAll('.gno-subtab').forEach(b => b.addEventListener('click', () => go(b.dataset.gsub)));
  document.querySelectorAll('.gseg').forEach(g => g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { $('gw-seed-in').value = ''; inside(g.closest('.gno-pane'), b.dataset.gin); } }));
  $('gno-back').onclick = () => go('home');
  $('gh-next').onclick = () => { if (next) next(); };
  go('home');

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
    await autoReconnectWallet(); ready = true;
    if (getWalletState().connected) await adoptProfile();
    paintWallet();
    loadBoards(true);
  })().catch(() => { }).finally(() => { ready = true; paintHome(); });

  // ---- called by the game when a round/match ends
  return {
    // both players signed a 1 v 1 result: the winner seals it, the other player only if the winner did not
    async onProof(proof, game) {
      const item = keepProof(proof); if (!item) return;
      const say = (t, c) => game && game.hud && game.hud.feedText(t, c);
      say('Both players signed this result ✓', '#2a6fdb');
      paintProofs();
      if (!store.get('gnoAuto', true)) return;
      if (!proof.iWon) await new Promise(r => setTimeout(r, 25000));
      await sealProof(item, say);
      paintProofs();
    },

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
        say('Match kept for later. Add GNOT to your wallet to save it to your rank', '#2a6fdb');
        return;
      }
      say('Saving your match to Gno.land…', '#2a6fdb');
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
        say(`Match saved ✓ ${p ? p.tier + ' ' + p.rating + ' ELO' : ''}${bountyMsg}`, '#23824a');
        await adoptProfile();
        paintWallet();
        loadBoards(true);
        shirtAfterMatch();
      } catch (e) {
        const q = getQueue();
        q.push(res);
        setQueue(q);
        say('Could not save this match yet. It is kept to try again', '#d97706');
      }
    },
  };
}
