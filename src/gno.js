// Gno.land (onyx-1) wallet, query, and transaction client for Emerge.
// Supports both Adena browser extension and a persistent in-game BIP-39 Guest Wallet
// (works natively in desktop browsers, mobile browsers, and the Capacitor Android APK).

import {
  Bip39,
  EnglishMnemonic,
  Random,
  Secp256k1,
  Slip10,
  Slip10Curve,
  sha256,
  stringToPath,
} from '@cosmjs/crypto';
import { encodeSecp256k1Pubkey, pubkeyToAddress } from '@cosmjs/amino';

export const CHAIN_ID = 'onyx-1';
export const DEPLOYER_ADDR = 'g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs';
export const ELO_PKG_PATH = `gno.land/p/${DEPLOYER_ADDR}/emerge_elo`;
export const REALM_PATH = `gno.land/r/${DEPLOYER_ADDR}/emerge`;
export const GNOWEB_URL = `https://onyx.gno.land/r/${DEPLOYER_ADDR}/emerge`;
export const FAUCET_URL = 'https://faucet.gno.land';

export const RPC_ENDPOINTS = [
  'https://gno.rpc.testnet.cumulo.me',
  'https://rpc.onyx.testnets.gno.land',
];

// 6 unlockable GRC721 achievement badges & exclusive weapon/avatar skin colours.
export const TROPHY_SKINS = [
  { key: 'first_blood', name: 'First Blood', desc: '1+ kill in a recorded match', skinName: 'Neon Crimson', color: '#ff1e56' },
  { key: 'rampage', name: 'Rampage', desc: '5+ kill streak without dying', skinName: 'Solar Gold', color: '#ffb703' },
  { key: 'victor', name: 'Arena Victor', desc: 'Win a match in any arena', skinName: 'Emerald Pulse', color: '#00f59b' },
  { key: 'sharpshooter', name: 'Sharpshooter', desc: '15+ kills in a match or 50 career kills', skinName: 'Cyber Violet', color: '#9d4edd' },
  { key: 'tactician', name: 'Demolition Tactician', desc: 'Win a Plant & Defuse or CTF match', skinName: 'Plasma Cyan', color: '#00bbf9' },
  { key: 'veteran', name: 'Tavern Veteran', desc: '5+ recorded matches or 1100+ ELO', skinName: 'Obsidian Chrome', color: '#f8f9fa' },
];

const MNEMONIC_KEY = 'emerge.guestMnemonic';
const WALLET_TYPE_KEY = 'emerge.walletType';
const HD_PATH = stringToPath("m/44'/118'/0'/0/0");

let activeRpcIdx = 0;

const walletState = {
  connected: false,
  type: null, // 'adena' | 'guest'
  address: '',
  balanceUgnot: 0,
  privKey: null,
  pubKey: null,
  profile: null,
};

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

export function getWalletState() {
  return {
    connected: walletState.connected,
    type: walletState.type,
    address: walletState.address,
    balanceUgnot: walletState.balanceUgnot,
    profile: walletState.profile,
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

// ------------------------------------------------------------------ JSON-RPC with automatic failover
async function rpcPost(method, params, timeoutMs = 18000) {
  let lastErr = null;
  for (let attempt = 0; attempt < RPC_ENDPOINTS.length; attempt++) {
    const idx = (activeRpcIdx + attempt) % RPC_ENDPOINTS.length;
    const url = RPC_ENDPOINTS[idx];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error.data || json.error.message || 'RPC error');
      activeRpcIdx = idx;
      return json.result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('All Gno RPC endpoints unreachable');
}

function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  if (!b64) return '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export async function abciQuery(path, dataStr = '') {
  const data = bytesToBase64(new TextEncoder().encode(dataStr));
  const res = await rpcPost('abci_query', { path, data });
  const base = res?.response?.ResponseBase || res?.response || {};
  if (base.Error) {
    const msg = typeof base.Error === 'string' ? base.Error : JSON.stringify(base.Error);
    throw new Error(msg);
  }
  return base64ToUtf8(base.Data || '');
}

// Evaluates a read-only Gno expression via vm/qeval and extracts the Go string literal.
export async function qevalString(expr) {
  const raw = await abciQuery('vm/qeval', `${REALM_PATH}.${expr}`);
  // Output format: ("<escaped string>" string)
  const trimmed = raw.trim();
  const start = trimmed.indexOf('"');
  const end = trimmed.lastIndexOf('" string)');
  if (start >= 0 && end > start) {
    return JSON.parse(trimmed.slice(start, end + 1));
  }
  return trimmed;
}

function quoteGnoArg(s) {
  return JSON.stringify(String(s ?? ''));
}

// ------------------------------------------------------------------ Account & Balance Queries
export async function fetchAccountInfo(address) {
  let accountNumber = 0;
  let sequence = 0;
  let balanceUgnot = 0;
  try {
    const raw = await abciQuery(`auth/accounts/${address}`, '');
    if (raw) {
      const parsed = JSON.parse(raw);
      const acct = parsed?.BaseAccount || parsed?.value?.BaseAccount || parsed?.value || parsed;
      accountNumber = Number(acct?.account_number || 0);
      sequence = Number(acct?.sequence || 0);
      const coinsStr = String(acct?.coins || '');
      const m = coinsStr.match(/(\d+)ugnot/);
      if (m) balanceUgnot = Number(m[1]);
    }
  } catch { }
  if (!balanceUgnot) {
    try {
      const balRaw = await abciQuery(`bank/balances/${address}`, '');
      const m = String(balRaw).match(/(\d+)ugnot/);
      if (m) balanceUgnot = Number(m[1]);
    } catch { }
  }
  return { accountNumber, sequence, balanceUgnot };
}

// ------------------------------------------------------------------ BIP-39 Guest Wallet & Adena Connect
async function deriveGuestKeys(mnemonicStr) {
  const clean = mnemonicStr.trim().replace(/\s+/g, ' ');
  const mnemonic = new EnglishMnemonic(clean);
  const seed = await Bip39.mnemonicToSeed(mnemonic);
  const { privkey } = Slip10.derivePath(Slip10Curve.Secp256k1, seed, HD_PATH);
  const { pubkey } = await Secp256k1.makeKeypair(privkey);
  const compressed = Secp256k1.compressPubkey(pubkey);
  const address = pubkeyToAddress(encodeSecp256k1Pubkey(compressed), 'g');
  return { mnemonic: clean, privKey: privkey, pubKey: compressed, address };
}

export function getGuestMnemonic() {
  try { return localStorage.getItem(MNEMONIC_KEY) || ''; } catch { return ''; }
}

export async function connectGuestWallet(customMnemonic = '') {
  let mnem = customMnemonic.trim();
  if (!mnem) mnem = getGuestMnemonic();
  if (!mnem) {
    mnem = Bip39.encode(Random.getBytes(16)).toString();
  }
  const keys = await deriveGuestKeys(mnem);
  try {
    localStorage.setItem(MNEMONIC_KEY, keys.mnemonic);
    localStorage.setItem(WALLET_TYPE_KEY, 'guest');
  } catch { }

  walletState.connected = true;
  walletState.type = 'guest';
  walletState.address = keys.address;
  walletState.privKey = keys.privKey;
  walletState.pubKey = keys.pubKey;
  notify();
  await refreshWalletStatus();
  return getWalletState();
}

export async function connectAdena() {
  if (!window.adena) throw new Error('Adena extension not detected. Use Guest Wallet on mobile/APK or install Adena.');
  const est = await window.adena.AddEstablish('Emerge');
  if (est && est.code && est.code !== 0 && est.type !== 'ALREADY_CONNECTED') {
    throw new Error(est.message || 'Adena connection declined');
  }
  try { await window.adena.SwitchNetwork(CHAIN_ID); } catch { }
  const acct = await window.adena.GetAccount();
  const addr = acct?.data?.address;
  if (!addr) throw new Error(acct?.message || 'Could not read Adena account address');

  try { localStorage.setItem(WALLET_TYPE_KEY, 'adena'); } catch { }
  walletState.connected = true;
  walletState.type = 'adena';
  walletState.address = addr;
  walletState.privKey = null;
  walletState.pubKey = null;
  const coinsStr = String(acct?.data?.coins || '');
  const m = coinsStr.match(/(\d+)ugnot/);
  if (m) walletState.balanceUgnot = Number(m[1]);
  notify();
  await refreshWalletStatus();
  return getWalletState();
}

export function disconnectWallet() {
  try { localStorage.setItem(WALLET_TYPE_KEY, 'off'); } catch { }
  walletState.connected = false;
  walletState.type = null;
  walletState.address = '';
  walletState.balanceUgnot = 0;
  walletState.privKey = null;
  walletState.pubKey = null;
  walletState.profile = null;
  notify();
}

export async function autoReconnectWallet() {
  let saved = '';
  try { saved = localStorage.getItem(WALLET_TYPE_KEY) || ''; } catch { }
  if (saved === 'off') return null;
  if (saved === 'adena' && typeof window !== 'undefined' && window.adena) {
    try { return await connectAdena(); } catch { }
  }
  // Auto-provision or restore Guest Wallet silently so mobile APK & web users never have to click Connect Wallet
  try { return await connectGuestWallet(); } catch { }
  return null;
}

export async function refreshWalletStatus() {
  if (!walletState.connected || !walletState.address) return getWalletState();
  const [acctRes, profRes] = await Promise.allSettled([
    fetchAccountInfo(walletState.address),
    fetchProfile(walletState.address),
  ]);
  if (acctRes.status === 'fulfilled') {
    walletState.balanceUgnot = acctRes.value.balanceUgnot;
  }
  if (profRes.status === 'fulfilled') {
    walletState.profile = profRes.value;
  }
  notify();
  return getWalletState();
}

// ------------------------------------------------------------------ Minimal Protobuf3 + TM2 SignDoc Encoder
function encodeVarint(num) {
  let n = BigInt(num);
  const out = [];
  while (n >= 0x80n) {
    out.push(Number((n & 0x7fn) | 0x80n));
    n >>= 7n;
  }
  out.push(Number(n));
  return new Uint8Array(out);
}

// Protobuf sint64 uses ZigZag encoding: (n << 1) ^ (n >> 63)
function encodeSint64(num) {
  const n = BigInt(num);
  const zz = (n << 1n) ^ (n >> 63n);
  return encodeVarint(zz);
}

function concatBytes(...chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function pbBytes(fieldNo, bytes) {
  if (!bytes || bytes.length === 0) return new Uint8Array(0);
  const tag = encodeVarint((fieldNo << 3) | 2);
  const len = encodeVarint(bytes.length);
  return concatBytes(tag, len, bytes);
}

function pbString(fieldNo, str) {
  if (!str) return new Uint8Array(0);
  return pbBytes(fieldNo, new TextEncoder().encode(str));
}

function pbSint64(fieldNo, val) {
  if (!val) return new Uint8Array(0);
  return concatBytes(encodeVarint((fieldNo << 3) | 0), encodeSint64(val));
}

function pbAny(typeUrl, valueBytes) {
  return concatBytes(pbString(1, typeUrl), pbBytes(2, valueBytes));
}

// vm.m_call: caller=1, send=2, max_deposit=3, pkg_path=4, func=5, repeated args=6
function encodeMsgCallProto({ caller, send, maxDeposit, pkgPath, func, args }) {
  const parts = [
    pbString(1, caller),
    pbString(2, send),
    pbString(3, maxDeposit),
    pbString(4, pkgPath),
    pbString(5, func),
  ];
  for (const a of args || []) {
    // Note: even empty string elements in repeated string must be emitted with tag + len 0
    const bytes = new TextEncoder().encode(String(a));
    parts.push(concatBytes(encodeVarint((6 << 3) | 2), encodeVarint(bytes.length), bytes));
  }
  return concatBytes(...parts);
}

function sortObjectKeys(val) {
  if (Array.isArray(val)) return val.map(sortObjectKeys);
  if (val && typeof val === 'object') {
    const sorted = {};
    for (const k of Object.keys(val).sort()) {
      sorted[k] = sortObjectKeys(val[k]);
    }
    return sorted;
  }
  return val;
}

// Matches tm2/pkg/std/doc.go GetSignaturePayload byte-for-byte
export function buildSignPayloadBytes({ chainId, accountNumber, sequence, gasWanted, gasFeeAmount, msg }) {
  const msgJson = {
    '@type': '/vm.m_call',
    caller: msg.caller,
    func: msg.func,
    max_deposit: msg.maxDeposit || '',
    pkg_path: msg.pkgPath,
    send: msg.send || '',
  };
  if (msg.args && msg.args.length > 0) {
    msgJson.args = msg.args.map(String);
  }
  const doc = {
    account_number: String(accountNumber),
    chain_id: chainId,
    fee: {
      amount: gasFeeAmount > 0 ? [{ amount: String(gasFeeAmount), denom: 'ugnot' }] : [],
      gas: String(gasWanted),
    },
    memo: '',
    msgs: [msgJson],
    sequence: String(sequence),
  };
  const jsonStr = JSON.stringify(sortObjectKeys(doc));
  return new TextEncoder().encode(jsonStr);
}

export function buildSignedTxBytes({ msg, gasWanted, gasFeeAmount, pubKey, signature }) {
  const msgAny = pbAny('/vm.m_call', encodeMsgCallProto(msg));
  const feeBytes = concatBytes(
    pbSint64(1, gasWanted),
    pbString(2, `${gasFeeAmount}ugnot`)
  );
  const pubKeyAny = pbAny('/tm.PubKeySecp256k1', pbBytes(1, pubKey));
  const sigBytes = concatBytes(
    pbBytes(1, pubKeyAny),
    pbBytes(2, signature)
  );
  return concatBytes(
    pbBytes(1, msgAny),
    pbBytes(2, feeBytes),
    pbBytes(3, sigBytes)
  );
}

// ------------------------------------------------------------------ Unified Realm Call (Adena or Guest Wallet)
export async function callRealm(func, args = [], sendUgnot = 0, gasWanted = 16_000_000) {
  if (!walletState.connected || !walletState.address) {
    await connectGuestWallet();
  }
  const strArgs = args.map(a => String(a));
  const sendAmt = sendUgnot > 0 ? Math.round(sendUgnot) : 0;
  const sendStr = sendAmt > 0 ? `${sendAmt}ugnot` : '';
  const gasFeeAmount = 1_000_000; // 1 GNOT fee covers up to 16M gas on onyx-1
  const defaultMaxDeposit = '5000000ugnot';

  if (walletState.type === 'adena') {
    if (!window.adena) throw new Error('Adena extension unavailable');
    const resp = await window.adena.DoContract({
      messages: [
        {
          type: '/vm.m_call',
          value: {
            caller: walletState.address,
            send: sendStr,
            max_deposit: defaultMaxDeposit,
            pkg_path: REALM_PATH,
            func,
            args: strArgs,
          },
        },
      ],
      gasFee: gasFeeAmount,
      gasWanted,
    });
    if (resp && resp.status === 'failure') {
      throw new Error(resp.message || 'Adena transaction failed');
    }
    await refreshWalletStatus();
    return { hash: resp?.data?.hash || '', data: resp?.data || null };
  }

  // Guest Wallet direct signing & broadcast_tx_commit
  const acct = await fetchAccountInfo(walletState.address);
  const minStorageReserve = 1_600_000; // ~1.6 GNOT covers RecordMatch (~1.46 GNOT) or SetProfile (~0.58 GNOT)
  const minNeeded = gasFeeAmount + sendAmt + minStorageReserve;
  if (acct.balanceUgnot < minNeeded) {
    throw new Error(
      `Wallet needs ~${formatGnot(minNeeded)} for gas + Gno storage deposit (balance: ${formatGnot(acct.balanceUgnot)}). Copy your g1 address and request free GNOT from the Testnet Faucet.`
    );
  }
  const maxDepositAmt = Math.min(5_000_000, acct.balanceUgnot - gasFeeAmount - sendAmt);
  const maxDepositStr = maxDepositAmt > 0 ? `${maxDepositAmt}ugnot` : '';

  const msg = {
    caller: walletState.address,
    send: sendStr,
    maxDeposit: maxDepositStr,
    pkgPath: REALM_PATH,
    func,
    args: strArgs,
  };

  const signBytes = buildSignPayloadBytes({
    chainId: CHAIN_ID,
    accountNumber: acct.accountNumber,
    sequence: acct.sequence,
    gasWanted,
    gasFeeAmount,
    msg,
  });

  const digest = sha256(signBytes);
  const extSig = await Secp256k1.createSignature(digest, walletState.privKey);
  const compactSig = extSig.toFixedLength().slice(0, 64);

  const txBytes = buildSignedTxBytes({
    msg,
    gasWanted,
    gasFeeAmount,
    pubKey: walletState.pubKey,
    signature: compactSig,
  });

  const res = await rpcPost('broadcast_tx_commit', { tx: bytesToBase64(txBytes) }, 30000);
  const checkErr = res?.check_tx?.ResponseBase?.Error;
  if (checkErr) throw new Error(`CheckTx error: ${JSON.stringify(checkErr)}`);
  const deliverErr = res?.deliver_tx?.ResponseBase?.Error;
  if (deliverErr) throw new Error(`DeliverTx error: ${JSON.stringify(deliverErr)}`);

  const retB64 = res?.deliver_tx?.ResponseBase?.Data;
  const retText = retB64 ? base64ToUtf8(retB64) : '';
  await refreshWalletStatus();
  return { hash: res?.hash || '', rawReturn: retText };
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

export async function fetchWagerRooms(roomCode = '') {
  const s = await qevalString(`GetWagerRoomsJSON(${quoteGnoArg(roomCode)})`);
  return JSON.parse(s);
}

export async function resolveCallsignOnChain(callsign) {
  return await qevalString(`ResolveCallsign(${quoteGnoArg(callsign)})`);
}

export async function saveProfileOnChain({ callsign, color, primary, secondary }) {
  return await callRealm('SetProfile', [callsign, color, primary, secondary]);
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
