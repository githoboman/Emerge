// Gno Mobile & WebView Signer — Zero-Node-Polyfill TM2 /vm.m_call Client
//
// Standalone, browser- and Capacitor WebView-native Gno.land client built for mobile
// APKs, React Native / Capacitor WebViews, and HTML5/WebGL games where desktop browser
// extensions like Adena are unavailable.
//
// Dependencies: `@cosmjs/crypto`, `@cosmjs/amino`, and standard Web APIs (`fetch`,
// `TextEncoder`, `atob`/`btoa`, optional `localStorage` + `window.adena`).
// Zero Node core polyfills (`crypto`, `buffer`, `stream`, etc.) required.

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

export const DEFAULT_HD_PATH = stringToPath("m/44'/118'/0'/0/0");

export function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function base64ToUtf8(b64) {
  if (!b64) return '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// ------------------------------------------------------------------ BIP-39 & Secp256k1 Derivation

export function generateMnemonic() {
  return Bip39.encode(Random.getBytes(16)).toString();
}

export async function deriveGnoKeys(mnemonicStr, prefix = 'g', hdPath = DEFAULT_HD_PATH) {
  const clean = String(mnemonicStr || '').trim().replace(/\s+/g, ' ');
  const mnemonic = new EnglishMnemonic(clean);
  const seed = await Bip39.mnemonicToSeed(mnemonic);
  const { privkey } = Slip10.derivePath(Slip10Curve.Secp256k1, seed, hdPath);
  const { pubkey } = await Secp256k1.makeKeypair(privkey);
  const compressed = Secp256k1.compressPubkey(pubkey);
  const address = pubkeyToAddress(encodeSecp256k1Pubkey(compressed), prefix);
  return { mnemonic: clean, privKey: privkey, pubKey: compressed, address };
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

// vm.m_call protobuf wire fields: caller=1, send=2, max_deposit=3, pkg_path=4, func=5, repeated args=6
export function encodeMsgCallProto({ caller, send, maxDeposit, pkgPath, func, args }) {
  const parts = [
    pbString(1, caller),
    pbString(2, send),
    pbString(3, maxDeposit),
    pbString(4, pkgPath),
    pbString(5, func),
  ];
  for (const a of args || []) {
    // Empty string args inside repeated string must still emit field tag + 0 length byte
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
  return new TextEncoder().encode(JSON.stringify(sortObjectKeys(doc)));
}

export function buildSignedTxBytes({ msg, gasWanted, gasFeeAmount, pubKey, signature }) {
  const msgAny = pbAny('/vm.m_call', encodeMsgCallProto(msg));
  const feeBytes = concatBytes(
    pbSint64(1, gasWanted),
    pbString(2, `${gasFeeAmount}ugnot`),
  );
  const pubKeyAny = pbAny('/tm.PubKeySecp256k1', pbBytes(1, pubKey));
  const sigBytes = concatBytes(
    pbBytes(1, pubKeyAny),
    pbBytes(2, signature),
  );
  return concatBytes(
    pbBytes(1, msgAny),
    pbBytes(2, feeBytes),
    pbBytes(3, sigBytes),
  );
}

// ------------------------------------------------------------------ Reusable Mobile/WebView Client Factory

/**
 * Create a lightweight Gno.land realm client with automatic RPC failover,
 * vm/qeval helpers, Adena wallet bridging, and persistent BIP-39 guest signing.
 */
export function createGnoMobileClient({
  appName = 'GnoApp',
  chainId = 'onyx-1',
  realmPath,
  rpcEndpoints = ['https://gno.rpc.testnet.cumulo.me', 'https://rpc.onyx.testnets.gno.land'],
  storagePrefix = 'gno.mobile',
  defaultGasWanted = 20_000_000,
  defaultGasFeeUgnot = 1_000_000,
  defaultMaxDepositUgnot = 5_000_000,
  minStorageReserveUgnot = 1_600_000,
} = {}) {
  const MNEMONIC_KEY = `${storagePrefix}.guestMnemonic`;
  const WALLET_TYPE_KEY = `${storagePrefix}.walletType`;

  let currentChainId = chainId;
  let currentRealmPath = realmPath;
  let currentRpcs = [...rpcEndpoints];
  let currentGasFeeUgnot = defaultGasFeeUgnot;
  let activeRpcIdx = 0;

  const state = {
    connected: false,
    type: null, // 'adena' | 'guest'
    address: '',
    balanceUgnot: 0,
    privKey: null,
    pubKey: null,
  };

  function lsGet(k) { try { return typeof localStorage !== 'undefined' ? (localStorage.getItem(k) || '') : ''; } catch { return ''; } }
  function lsSet(k, v) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, v); } catch { } }

  function setNetwork({ chainId: nextChainId, realmPath: nextRealmPath, rpcEndpoints: nextRpcs, gasFeeUgnot: nextGasFee }) {
    if (nextChainId) currentChainId = nextChainId;
    if (nextRealmPath) currentRealmPath = nextRealmPath;
    if (typeof nextGasFee === 'number' && nextGasFee > 0) currentGasFeeUgnot = nextGasFee;
    if (Array.isArray(nextRpcs) && nextRpcs.length) {
      currentRpcs = [...nextRpcs];
      activeRpcIdx = 0;
    }
  }

  function getNetwork() {
    return { chainId: currentChainId, realmPath: currentRealmPath, rpcEndpoints: [...currentRpcs] };
  }

  async function rpcPost(method, params, timeoutMs = 18000) {
    let lastErr = null;
    for (let attempt = 0; attempt < currentRpcs.length; attempt++) {
      const idx = (activeRpcIdx + attempt) % currentRpcs.length;
      const url = currentRpcs[idx];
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

  async function abciQuery(path, dataStr = '') {
    const data = bytesToBase64(new TextEncoder().encode(dataStr));
    const res = await rpcPost('abci_query', { path, data });
    const base = res?.response?.ResponseBase || res?.response || {};
    if (base.Error) {
      const msg = typeof base.Error === 'string' ? base.Error : JSON.stringify(base.Error);
      throw new Error(msg);
    }
    return base64ToUtf8(base.Data || '');
  }

  // Evaluates a read-only Gno expression via vm/qeval (tm2 expects `<pkg_path>.<expr>`).
  async function qevalString(expr, targetRealm = currentRealmPath) {
    const raw = await abciQuery('vm/qeval', `${targetRealm}.${expr}`);
    const trimmed = raw.trim();
    const start = trimmed.indexOf('"');
    const end = trimmed.lastIndexOf('" string)');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    return trimmed;
  }

  async function fetchAccountInfo(address) {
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

  function getGuestMnemonic() {
    return lsGet(MNEMONIC_KEY);
  }

  async function connectGuestWallet(customMnemonic = '') {
    let mnem = String(customMnemonic || '').trim();
    if (!mnem) mnem = getGuestMnemonic();
    if (!mnem) mnem = generateMnemonic();
    const keys = await deriveGnoKeys(mnem);
    lsSet(MNEMONIC_KEY, keys.mnemonic);
    lsSet(WALLET_TYPE_KEY, 'guest');
    state.connected = true;
    state.type = 'guest';
    state.address = keys.address;
    state.privKey = keys.privKey;
    state.pubKey = keys.pubKey;
    return { ...state };
  }

  async function connectAdena() {
    if (typeof window === 'undefined' || !window.adena) {
      throw new Error('Adena extension not detected. Use Guest Wallet on mobile/APK or install Adena.');
    }
    const est = await window.adena.AddEstablish(appName);
    if (est && est.code && est.code !== 0 && est.type !== 'ALREADY_CONNECTED') {
      throw new Error(est.message || 'Adena connection declined');
    }
    try { await window.adena.SwitchNetwork(currentChainId); } catch { }
    const acct = await window.adena.GetAccount();
    const addr = acct?.data?.address;
    if (!addr) throw new Error(acct?.message || 'Could not read Adena account address');
    lsSet(WALLET_TYPE_KEY, 'adena');
    state.connected = true;
    state.type = 'adena';
    state.address = addr;
    state.privKey = null;
    state.pubKey = null;
    const coinsStr = String(acct?.data?.coins || '');
    const m = coinsStr.match(/(\d+)ugnot/);
    if (m) state.balanceUgnot = Number(m[1]);
    return { ...state };
  }

  function disconnectWallet() {
    lsSet(WALLET_TYPE_KEY, 'off');
    state.connected = false;
    state.type = null;
    state.address = '';
    state.balanceUgnot = 0;
    state.privKey = null;
    state.pubKey = null;
  }

  function getSavedWalletType() {
    return lsGet(WALLET_TYPE_KEY);
  }

  async function callRealm(func, args = [], sendUgnot = 0, gasWanted = defaultGasWanted, pkgPath = currentRealmPath) {
    if (!state.connected || !state.address) {
      await connectGuestWallet();
    }
    const strArgs = args.map(a => String(a));
    const sendAmt = sendUgnot > 0 ? Math.round(sendUgnot) : 0;
    const sendStr = sendAmt > 0 ? `${sendAmt}ugnot` : '';
    const gasFeeAmount = currentGasFeeUgnot;

    if (state.type === 'adena') {
      if (typeof window === 'undefined' || !window.adena) throw new Error('Adena extension unavailable');
      const resp = await window.adena.DoContract({
        messages: [
          {
            type: '/vm.m_call',
            value: {
              caller: state.address,
              send: sendStr,
              max_deposit: `${defaultMaxDepositUgnot}ugnot`,
              pkg_path: pkgPath,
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
      return { hash: resp?.data?.hash || '', data: resp?.data || null };
    }

    const acct = await fetchAccountInfo(state.address);
    const minNeeded = gasFeeAmount + sendAmt + minStorageReserveUgnot;
    if (acct.balanceUgnot < minNeeded) {
      const needGnot = (minNeeded / 1_000_000).toFixed(2);
      const balGnot = (acct.balanceUgnot / 1_000_000).toFixed(2);
      throw new Error(
        `Wallet needs ~${needGnot} GNOT for gas + Gno storage deposit (balance: ${balGnot} GNOT). Copy your g1 address to fund it.`
      );
    }
    const maxDepositAmt = Math.min(defaultMaxDepositUgnot, acct.balanceUgnot - gasFeeAmount - sendAmt);
    const maxDepositStr = maxDepositAmt > 0 ? `${maxDepositAmt}ugnot` : '';

    const msg = {
      caller: state.address,
      send: sendStr,
      maxDeposit: maxDepositStr,
      pkgPath,
      func,
      args: strArgs,
    };

    const signBytes = buildSignPayloadBytes({
      chainId: currentChainId,
      accountNumber: acct.accountNumber,
      sequence: acct.sequence,
      gasWanted,
      gasFeeAmount,
      msg,
    });

    const digest = sha256(signBytes);
    const extSig = await Secp256k1.createSignature(digest, state.privKey);
    const compactSig = extSig.toFixedLength().slice(0, 64);

    const txBytes = buildSignedTxBytes({
      msg,
      gasWanted,
      gasFeeAmount,
      pubKey: state.pubKey,
      signature: compactSig,
    });

    const res = await rpcPost('broadcast_tx_commit', { tx: bytesToBase64(txBytes) }, 30000);
    const checkErr = res?.check_tx?.ResponseBase?.Error;
    if (checkErr) throw new Error(`CheckTx error: ${JSON.stringify(checkErr)}`);
    const deliverErr = res?.deliver_tx?.ResponseBase?.Error;
    if (deliverErr) throw new Error(`DeliverTx error: ${JSON.stringify(deliverErr)}`);

    const retB64 = res?.deliver_tx?.ResponseBase?.Data;
    const rawReturn = retB64 ? base64ToUtf8(retB64) : '';
    return { hash: res?.hash || '', rawReturn };
  }

  return {
    state,
    setNetwork,
    getNetwork,
    rpcPost,
    abciQuery,
    qevalString,
    fetchAccountInfo,
    getGuestMnemonic,
    connectGuestWallet,
    connectAdena,
    disconnectWallet,
    getSavedWalletType,
    callRealm,
  };
}
