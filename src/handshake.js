// Handshake: several people sign one short statement; a Gno.land realm keeps it as proof that they agreed.
// The same text rules live in gno/r/handshake/handshake.gno. No game code in here, so any web app can copy this file.
import { ed25519 } from '@noble/curves/ed25519.js';
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';

const utf8ToBytes = (s) => new TextEncoder().encode(s);
const DOMAIN = 'handshake/v1';
const isHex = (s, bytes) => typeof s === 'string' && s.length === bytes * 2 && /^[0-9a-f]+$/.test(s);
export const isKey = (s) => isHex(s, 32);

// a signing key made on this device: { secret, key }, both hex
export function newKey(secret = '') {
  const sk = isHex(secret, 32) ? hexToBytes(secret) : ed25519.utils.randomSecretKey();
  return { secret: bytesToHex(sk), key: bytesToHex(ed25519.getPublicKey(sk)) };
}
export const joinKeys = (keys) => [...keys].sort().join(',');
// the realm takes printable ASCII without backticks
export const plain = (s, max = 280) => String(s ?? '').normalize('NFKD').replace(/[^ -~]|`/g, '').trim().slice(0, max);
export const message = ({ app, topic, seq, body, keys }) => [DOMAIN, app, topic, seq, body, keys].join('\n');
export const sign = (statement, secret) => bytesToHex(ed25519.sign(utf8ToBytes(message(statement)), hexToBytes(secret)));
export const linkSignature = (address, secret) => bytesToHex(ed25519.sign(utf8ToBytes(`${DOMAIN} link\n${address}`), hexToBytes(secret)));
export function check(statement, key, sig) {
  if (!isKey(key) || !isHex(sig, 64)) return false;
  try { return ed25519.verify(hexToBytes(sig), utf8ToBytes(message(statement)), hexToBytes(key)); } catch { return false; }
}
// arguments for the realm's Seal, from { key: signature }
export const sealArgs = (s, sigs) => [s.app, s.topic, String(s.seq), s.body, s.keys, s.keys.split(',').map(k => sigs[k]).join(',')];
// the record's id on the realm: one per app, topic and set of keys
export const recordId = ({ app, topic, keys }) => bytesToHex(sha256(utf8ToBytes([DOMAIN, app, topic, keys].join('\n'))).slice(0, 16));
