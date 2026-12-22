// Gno.land wallet, query, and transaction client for Emerge.
// Built on top of `./gno-mobile-signer.js` — zero Node polyfills, auto-ready Guest Wallet
// on Android APK / mobile / desktop browsers, plus Adena browser extension support.

import {
  createGnoMobileClient,
  buildSignPayloadBytes,
  buildSignedTxBytes,
  encodeMsgCallProto,
} from './gno-mobile-signer.js';
import { ONCHAIN_GUN } from './config.js';

export { createGnoMobileClient, buildSignPayloadBytes, buildSignedTxBytes, encodeMsgCallProto };

export const DEPLOYER_ADDR = 'g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs';

export const NETWORKS = {
  'onyx-1': {
    chainId: 'onyx-1',
    label: 'Onyx Testnet (v3)',
    eloPkgPath: `gno.land/p/${DEPLOYER_ADDR}/v3/emerge_elo`,
    realmPath: `gno.land/r/${DEPLOYER_ADDR}/v3/emerge`,
    handshakePath: `gno.land/r/${DEPLOYER_ADDR}/v3/handshake`,
    xmasPath: `gno.land/r/${DEPLOYER_ADDR}/v3/emerge_xmas`,
    gnowebUrl: `https://onyx.testnets.gno.land/r/${DEPLOYER_ADDR}/v3/emerge`,
    faucetUrl: 'https://faucet.gno.land',
    gasFeeUgnot: 1_000_000,
    rpcEndpoints: [
      'https://rpc.onyx.testnets.gno.land',
      'https://gno.rpc.testnet.cumulo.me',
    ],
  },
  'gnoland-1': {
    chainId: 'gnoland-1',
    label: 'Gno.land Mainnet',
    eloPkgPath: `gno.land/p/${DEPLOYER_ADDR}/emerge_elo`,
    realmPath: `gno.land/r/${DEPLOYER_ADDR}/emerge`,
    handshakePath: `gno.land/r/${DEPLOYER_ADDR}/handshake`,
    xmasPath: `gno.land/r/${DEPLOYER_ADDR}/emerge_xmas`,
    gnowebUrl: `https://gno.land/r/${DEPLOYER_ADDR}/emerge`,
    faucetUrl: '',
    gasFeeUgnot: 200_000,
    rpcEndpoints: [
      'https://rpc.gno.land',
    ],
  },
};

export const CHAIN_ID = NETWORKS['onyx-1'].chainId;
export const ELO_PKG_PATH = NETWORKS['onyx-1'].eloPkgPath;
export const REALM_PATH = NETWORKS['onyx-1'].realmPath;
export const GNOWEB_URL = NETWORKS['onyx-1'].gnowebUrl;
export const FAUCET_URL = NETWORKS['onyx-1'].faucetUrl;
export const RPC_ENDPOINTS = NETWORKS['onyx-1'].rpcEndpoints;

// 6 unlockable GRC721 achievement badges & exclusive weapon/avatar skin colours.
export const TROPHY_SKINS = [
  { key: 'first_blood', name: 'First Blood', desc: '1+ kill in a recorded match', skinName: 'Neon Crimson', color: '#ff1e56' },
  { key: 'rampage', name: 'Rampage', desc: '5+ kill streak without dying', skinName: 'Solar Gold', color: '#ffb703' },
  { key: 'victor', name: 'Arena Victor', desc: 'Win a match in any arena', skinName: 'Emerald Pulse', color: '#00f59b' },
  { key: 'sharpshooter', name: 'Sharpshooter', desc: '15+ kills in a match or 50 career kills', skinName: 'Cyber Violet', color: '#9d4edd' },
  { key: 'tactician', name: 'Arena Tactician', desc: 'Win a Takeover, Plant & Defuse, or CTF match', skinName: 'Plasma Cyan', color: '#00bbf9' },
  { key: 'veteran', name: 'Tavern Veteran', desc: '5+ recorded matches or 1100+ ELO', skinName: 'Obsidian Chrome', color: '#f8f9fa' },
];

const client = createGnoMobileClient({
  appName: 'Emerge',
  chainId: CHAIN_ID,
  realmPath: REALM_PATH,
  rpcEndpoints: RPC_ENDPOINTS,
  storagePrefix: 'emerge',
});

let activeNetworkKey = 'onyx-1';
let profileState = null;

const listeners = new Set();
export function onWalletChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  for (const fn of listeners) {
    try { fn(getWalletState()); } catch { }
  }
}

export function getActiveNetwork() {
  return NETWORKS[activeNetworkKey] || NETWORKS['onyx-1'];
}

export async function switchNetwork(networkKey) {
  const net = NETWORKS[networkKey];
  if (!net) throw new Error(`Unknown network: ${networkKey}`);
  activeNetworkKey = networkKey;
  client.setNetwork({
    chainId: net.chainId,
    realmPath: net.realmPath,
    rpcEndpoints: net.rpcEndpoints,
    gasFeeUgnot: net.gasFeeUgnot,
  });
  profileState = null;
  notify();
  if (client.state.connected) {
    await refreshWalletStatus();
  }
  return getActiveNetwork();
}

export function getWalletState() {
  return {
    connected: client.state.connected,
    type: client.state.type,
    address: client.state.address,
    balanceUgnot: client.state.balanceUgnot,
    profile: profileState,
    network: getActiveNetwork(),
    hasAdena: typeof window !== 'undefined' && !!window.adena,
  };
}

export function formatGnot(ugnot) {
  const n = Number(ugnot || 0) / 1_000_000;
  return n >= 10 ? n.toFixed(1) + ' GNOT' : n.toFixed(2) + ' GNOT';
}

export function shortAddr(addr) {
  if (!addr || addr.length < 14) return addr || '';
  return addr.slice(0, 8) + '…' + addr.slice(-4);
}

export async function abciQuery(path, dataStr = '') {
  return await client.abciQuery(path, dataStr);
}

export async function qevalString(expr) {
  return await client.qevalString(expr);
}

function quoteGnoArg(s) {
  return JSON.stringify(String(s ?? ''));
}

export async function fetchAccountInfo(address) {
  return await client.fetchAccountInfo(address);
}

export function getGuestMnemonic() {
  return client.getGuestMnemonic();
}

export async function connectGuestWallet(customMnemonic = '') {
  await client.connectGuestWallet(customMnemonic);
  notify();
  await refreshWalletStatus();
  return getWalletState();
}

export async function connectAdena() {
  await client.connectAdena();
  notify();
  await refreshWalletStatus();
  return getWalletState();
}

export function disconnectWallet() {
  client.disconnectWallet();
  profileState = null;
  notify();
}

export async function autoReconnectWallet() {
  const saved = client.getSavedWalletType();
  if (saved === 'off') return null;
  if (saved === 'adena' && typeof window !== 'undefined' && window.adena) {
    try { return await connectAdena(); } catch { }
  }
  // Auto-provision or restore Guest Wallet silently so mobile APK & web users never have to click Connect Wallet
  try { return await connectGuestWallet(); } catch { }
  return null;
}

export async function refreshWalletStatus() {
  if (!client.state.connected || !client.state.address) return getWalletState();
  const [acctRes, profRes] = await Promise.allSettled([
    fetchAccountInfo(client.state.address),
    fetchProfile(client.state.address),
  ]);
  if (acctRes.status === 'fulfilled') {
    client.state.balanceUgnot = acctRes.value.balanceUgnot;
  }
  if (profRes.status === 'fulfilled') {
    profileState = profRes.value;
  }
  notify();
  return getWalletState();
}

export async function callRealm(func, args = [], sendUgnot = 0, gasWanted = 20_000_000, pkgPath = undefined) {
  const res = await client.callRealm(func, args, sendUgnot, gasWanted, pkgPath);
  await refreshWalletStatus();
  return res;
}

// ---- Handshake: proof that both players agreed on a result (gno/r/handshake)
const gnoweb = (net, path) => net.gnowebUrl.replace(/\/r\/.*$/, '') + path.replace(/^gno\.land/, '');
export const handshakeUrl = (id = '') => { const n = getActiveNetwork(); return gnoweb(n, n.handshakePath) + (id ? ':' + id : ''); };
const handshakeQuery = (expr) => client.qevalString(expr, getActiveNetwork().handshakePath);
// null when the realm is not on this network (yet)
export async function fetchHandshakes(app, limit = 20) {
  try { return JSON.parse(await handshakeQuery(`ListJSON(${quoteGnoArg(app)}, ${limit | 0})`) || 'null'); } catch { return null; }
}
export async function fetchHandshake(id) {
  return JSON.parse(await handshakeQuery(`GetJSON(${quoteGnoArg(id)})`) || 'null');
}
export async function sealHandshake(args) {
  return await callRealm('Seal', args, 0, 20_000_000, getActiveNetwork().handshakePath);
}

// ---- Christmas shirt 2026 (gno/r/xmas): null when the realm is not on this network
export async function fetchShirt(addr) {
  try { return JSON.parse(await client.qevalString(`StatusJSON(${quoteGnoArg(addr)})`, getActiveNetwork().xmasPath)); } catch { return null; }
}
export const shirtCheckIn = () => callRealm('CheckIn', [], 0, 10_000_000, getActiveNetwork().xmasPath);
export const shirtClaim = () => callRealm('Claim', [], 0, 10_000_000, getActiveNetwork().xmasPath);
export const shirtUrl = () => { const n = getActiveNetwork(); return n.gnowebUrl.replace(/\/r\/.*$/, '') + n.xmasPath.replace(/^gno\.land/, ''); };

export async function probeMainnetLive() {
  const net = NETWORKS['gnoland-1'];
  try {
    const raw = `${net.realmPath}.ClanCount()`;
    const b64 = btoa(raw);
    const res = await fetch(net.rpcEndpoints[0], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path: 'vm/qeval', data: b64 } }),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return false;
    const json = await res.json();
    const base = json?.result?.response?.ResponseBase || json?.result?.response || {};
    return !base.Error && !!base.Data;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ High-Level Emerge Realm Read/Write API

export async function fetchOverview(filter = '') {
  const s = await qevalString(`GetOverviewJSON(${quoteGnoArg(filter)})`);
  return JSON.parse(s);
}

export async function fetchProfile(address) {
  const s = await qevalString(`GetProfileJSON(${quoteGnoArg(address)})`);
  return JSON.parse(s);
}

export async function fetchLeaderboard(filter = '') {
  const s = await qevalString(`GetLeaderboardJSON(${quoteGnoArg(filter)})`);
  return JSON.parse(s);
}

export async function fetchClans() {
  const s = await qevalString('GetClansJSON()');
  return JSON.parse(s);
}

export async function fetchDailyBounty(address = '') {
  const s = await qevalString(`GetDailyBountyJSON(${quoteGnoArg(address)})`);
  return JSON.parse(s);
}

export async function fetchWagerRooms(roomCode = '') {
  const s = await qevalString(`GetWagerRoomsJSON(${quoteGnoArg(roomCode)})`);
  return JSON.parse(s);
}

export async function resolveCallsignOnChain(callsign) {
  return await qevalString(`ResolveCallsign(${quoteGnoArg(callsign)})`);
}

export async function saveProfileOnChain({ callsign, color, primary, secondary }) {
  return await callRealm('SetProfile', [callsign, color, ONCHAIN_GUN[primary] || primary, ONCHAIN_GUN[secondary] || secondary]);
}

export async function createClanOnChain({ tag, name }) {
  return await callRealm('CreateClan', [tag, name]);
}

export async function joinClanOnChain(tag) {
  return await callRealm('JoinClan', [tag]);
}

export async function leaveClanOnChain() {
  return await callRealm('LeaveClan', []);
}

export async function recordMatchOnChain({ map, mode, kills, deaths, bestStreak, score, won, roomCode = '' }) {
  return await callRealm('RecordMatch', [
    map,
    mode,
    String(Math.max(0, Math.round(kills))),
    String(Math.max(0, Math.round(deaths))),
    String(Math.max(0, Math.round(bestStreak))),
    String(Math.max(0, Math.round(score))),
    won ? 'true' : 'false',
    roomCode || '',
  ]);
}

export async function createWagerRoomOnChain({ roomCode, map, mode, maxPlayers = 2, stakeGnot = 1 }) {
  const stakeUgnot = Math.round(Number(stakeGnot) * 1_000_000);
  return await callRealm('CreateWagerRoom', [roomCode, map, mode, String(maxPlayers)], stakeUgnot);
}

export async function joinWagerRoomOnChain({ wagerId, stakeUgnot }) {
  return await callRealm('JoinWagerRoom', [String(wagerId)], stakeUgnot);
}

export async function reportWagerWinnerOnChain({ wagerId, winnerAddress }) {
  return await callRealm('ReportWagerWinner', [String(wagerId), winnerAddress]);
}

export async function cancelWagerRoomOnChain({ wagerId }) {
  return await callRealm('CancelWagerRoom', [String(wagerId)]);
}
