// Cipher Ratchet: Ephemeral ECDH P-256 + HKDF-SHA256 / HMAC-SHA256 Double Ratchet
// Provides forward secrecy per 1:1 message so compromising long-term identity keys cannot decrypt past traffic.

import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { base64ToBytes, bufToBase64 } from './crypto';

export interface RatchetHeader {
  dhPub: JsonWebKey;
  targetDhPub: JsonWebKey;
  pn: number;
  n: number;
}

interface StoredSelfEphemeral {
  keyId: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  rootKeyB64: string;
}

export interface RatchetSessionState {
  sessionKey: string;
  chatId: string;
  peerIdentityPubJwk: JsonWebKey;
  initialRootKeyB64: string;
  activeRootKeyB64: string;
  sendChainKeyB64: string | null;
  sendDhPubJwk: JsonWebKey | null;
  sendDhTargetPubJwk: JsonWebKey | null;
  recvChainKeyB64: string | null;
  recvPeerDhPubJwk: JsonWebKey | null;
  ns: number;
  nr: number;
  pn: number;
  selfEphemerals: StoredSelfEphemeral[];
  skippedKeys: Record<string, string>;
  decryptedCache: Record<string, string>;
  updatedAtMs: number;
}

const RATCHET_DB_NAME = 'cipherchat_ratchet_v1';
const RATCHET_STORE_NAME = 'ratchet_sessions';
const MAX_SKIPPED_KEYS = 80;
const MAX_EPHEMERALS = 4;
const MAX_LOCAL_CACHE = 250;

// In-memory fallback for non-DOM / Node sandbox verification tests
const memorySessionStore = new Map<string, RatchetSessionState>();

function jwkId(jwk: JsonWebKey | null | undefined): string {
  if (!jwk) return '';
  return `${jwk.x || ''}:${jwk.y || ''}`;
}

function kdfRootKey(
  rootKey: Uint8Array,
  dhOut: Uint8Array
): { nextRootKey: Uint8Array; chainKey: Uint8Array } {
  const derived = hkdf(
    sha256,
    dhOut,
    rootKey,
    new TextEncoder().encode('CipherChat_Ratchet_RK_v2'),
    64
  );
  return {
    nextRootKey: derived.slice(0, 32),
    chainKey: derived.slice(32, 64),
  };
}

function kdfChainKey(chainKey: Uint8Array): {
  nextChainKey: Uint8Array;
  messageKey: Uint8Array;
} {
  const messageKey = hmac(sha256, chainKey, new Uint8Array([0x01]));
  const nextChainKey = hmac(sha256, chainKey, new Uint8Array([0x02]));
  return { nextChainKey, messageKey };
}

async function computeEcdhBits(
  privateKey: CryptoKey,
  peerPublicJwk: JsonWebKey
): Promise<Uint8Array> {
  const peerPub = await crypto.subtle.importKey(
    'jwk',
    peerPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    []
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPub },
    privateKey,
    256
  );
  return new Uint8Array(bits);
}

async function generateEphemeralP256(): Promise<{
  publicKeyJwk: JsonWebKey;
  privateKey: CryptoKey;
  privateKeyJwk: JsonWebKey;
}> {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const [publicKeyJwk, privateKeyJwk] = await Promise.all([
    crypto.subtle.exportKey('jwk', pair.publicKey),
    crypto.subtle.exportKey('jwk', pair.privateKey),
  ]);
  return {
    publicKeyJwk,
    privateKey: pair.privateKey,
    privateKeyJwk,
  };
}

function openRatchetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(RATCHET_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(RATCHET_STORE_NAME)) {
        db.createObjectStore(RATCHET_STORE_NAME, { keyPath: 'sessionKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadRatchetSession(
  sessionKey: string
): Promise<RatchetSessionState | null> {
  if (typeof indexedDB === 'undefined') {
    const found = memorySessionStore.get(sessionKey);
    return found ? (JSON.parse(JSON.stringify(found)) as RatchetSessionState) : null;
  }
  const db = await openRatchetDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RATCHET_STORE_NAME, 'readonly');
    const req = tx.objectStore(RATCHET_STORE_NAME).get(sessionKey);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRatchetSession(
  state: RatchetSessionState
): Promise<void> {
  state.updatedAtMs = Date.now();
  // Cap skipped keys & local cache size
  const skippedEntries = Object.entries(state.skippedKeys);
  if (skippedEntries.length > MAX_SKIPPED_KEYS) {
    state.skippedKeys = Object.fromEntries(
      skippedEntries.slice(skippedEntries.length - MAX_SKIPPED_KEYS)
    );
  }
  const cacheEntries = Object.entries(state.decryptedCache);
  if (cacheEntries.length > MAX_LOCAL_CACHE) {
    state.decryptedCache = Object.fromEntries(
      cacheEntries.slice(cacheEntries.length - MAX_LOCAL_CACHE)
    );
  }
  if (typeof indexedDB === 'undefined') {
    memorySessionStore.set(
      state.sessionKey,
      JSON.parse(JSON.stringify(state)) as RatchetSessionState
    );
    return;
  }
  const db = await openRatchetDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RATCHET_STORE_NAME, 'readwrite');
    const req = tx.objectStore(RATCHET_STORE_NAME).put(state);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearRatchetStoreForTests(): Promise<void> {
  memorySessionStore.clear();
}

export async function getOrInitRatchetSession(params: {
  uid: string;
  chatId: string;
  myIdentityPrivateKey: CryptoKey;
  peerIdentityPubJwk: JsonWebKey;
}): Promise<RatchetSessionState> {
  const sessionKey = `${params.uid}:${params.chatId}`;
  const existing = await loadRatchetSession(sessionKey);
  if (
    existing &&
    jwkId(existing.peerIdentityPubJwk) === jwkId(params.peerIdentityPubJwk)
  ) {
    return existing;
  }

  const sharedBits = await computeEcdhBits(
    params.myIdentityPrivateKey,
    params.peerIdentityPubJwk
  );
  const initialRootKey = hkdf(
    sha256,
    sharedBits,
    new TextEncoder().encode('CipherChat_Ratchet_Init_Salt_v2'),
    new TextEncoder().encode(`chat:${params.chatId}`),
    32
  );
  const initialRootKeyB64 = bufToBase64(initialRootKey);

  const state: RatchetSessionState = {
    sessionKey,
    chatId: params.chatId,
    peerIdentityPubJwk: params.peerIdentityPubJwk,
    initialRootKeyB64,
    activeRootKeyB64: initialRootKeyB64,
    sendChainKeyB64: null,
    sendDhPubJwk: null,
    sendDhTargetPubJwk: null,
    recvChainKeyB64: null,
    recvPeerDhPubJwk: null,
    ns: 0,
    nr: 0,
    pn: 0,
    selfEphemerals: [],
    skippedKeys: {},
    decryptedCache: {},
    updatedAtMs: Date.now(),
  };

  await saveRatchetSession(state);
  return state;
}

async function encryptWithMessageKey(
  messageKey: Uint8Array,
  plaintext: string
): Promise<{ ciphertext: string; iv: string }> {
  const aesKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(messageKey),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    new TextEncoder().encode(plaintext)
  );
  return {
    ciphertext: bufToBase64(encrypted),
    iv: bufToBase64(iv),
  };
}

async function decryptWithMessageKey(
  messageKey: Uint8Array,
  ciphertext: string,
  iv: string
): Promise<string> {
  const aesKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(messageKey),
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(base64ToBytes(iv)) },
    aesKey,
    new Uint8Array(base64ToBytes(ciphertext))
  );
  return new TextDecoder().decode(decrypted);
}

export async function encryptRatchetMessage(params: {
  uid: string;
  chatId: string;
  myIdentityPrivateKey: CryptoKey;
  peerIdentityPubJwk: JsonWebKey;
  plaintext: string;
}): Promise<{
  ciphertext: string;
  iv: string;
  ratchetHeader: RatchetHeader;
  ratchetVersion: 2;
}> {
  const state = await getOrInitRatchetSession(params);

  // Need a new DH ratchet step if no active send chain yet
  if (!state.sendChainKeyB64 || !state.sendDhPubJwk || !state.sendDhTargetPubJwk) {
    const eph = await generateEphemeralP256();
    const targetDhPub = state.recvPeerDhPubJwk || params.peerIdentityPubJwk;
    const baseRootKey = base64ToBytes(state.activeRootKeyB64);
    const dhOut = await computeEcdhBits(eph.privateKey, targetDhPub);
    const { nextRootKey, chainKey } = kdfRootKey(baseRootKey, dhOut);

    state.pn = state.ns;
    state.ns = 0;
    state.activeRootKeyB64 = bufToBase64(nextRootKey);
    state.sendChainKeyB64 = bufToBase64(chainKey);
    state.sendDhPubJwk = eph.publicKeyJwk;
    state.sendDhTargetPubJwk = targetDhPub;

    state.selfEphemerals.push({
      keyId: jwkId(eph.publicKeyJwk),
      publicKeyJwk: eph.publicKeyJwk,
      privateKeyJwk: eph.privateKeyJwk,
      rootKeyB64: bufToBase64(nextRootKey),
    });
    if (state.selfEphemerals.length > MAX_EPHEMERALS) {
      state.selfEphemerals = state.selfEphemerals.slice(
        state.selfEphemerals.length - MAX_EPHEMERALS
      );
    }
  }

  const sendCk = base64ToBytes(state.sendChainKeyB64);
  const { nextChainKey, messageKey } = kdfChainKey(sendCk);

  const msgNum = state.ns;
  state.sendChainKeyB64 = bufToBase64(nextChainKey);
  state.ns += 1;

  const { ciphertext, iv } = await encryptWithMessageKey(
    messageKey,
    params.plaintext
  );
  // Cache on sender's local device Vault DB for own UI reloads without breaking wire/server forward secrecy
  state.decryptedCache[`${ciphertext.slice(0, 28)}:${iv}`] = params.plaintext;

  const ratchetHeader: RatchetHeader = {
    dhPub: state.sendDhPubJwk,
    targetDhPub: state.sendDhTargetPubJwk,
    pn: state.pn,
    n: msgNum,
  };

  await saveRatchetSession(state);

  return {
    ciphertext,
    iv,
    ratchetHeader,
    ratchetVersion: 2,
  };
}

export async function decryptRatchetMessage(params: {
  uid: string;
  chatId: string;
  myIdentityPrivateKey: CryptoKey;
  myIdentityPublicJwk: JsonWebKey;
  peerIdentityPubJwk: JsonWebKey;
  ciphertext: string;
  iv: string;
  ratchetHeader: RatchetHeader;
  skipLocalCache?: boolean;
}): Promise<string> {
  const state = await getOrInitRatchetSession({
    uid: params.uid,
    chatId: params.chatId,
    myIdentityPrivateKey: params.myIdentityPrivateKey,
    peerIdentityPubJwk: params.peerIdentityPubJwk,
  });

  const cacheKey = `${params.ciphertext.slice(0, 28)}:${params.iv}`;
  if (!params.skipLocalCache && state.decryptedCache[cacheKey] !== undefined) {
    return state.decryptedCache[cacheKey];
  }

  const header = params.ratchetHeader;
  const senderDhId = jwkId(header.dhPub);
  if (state.selfEphemerals.some((e) => e.keyId === senderDhId)) {
    throw new Error('Encrypted on this account; local plaintext cache unavailable.');
  }
  const skippedId = `${senderDhId}:${header.n}`;

  // 1. Check out-of-order skipped keys
  if (state.skippedKeys[skippedId]) {
    const mk = base64ToBytes(state.skippedKeys[skippedId]);
    delete state.skippedKeys[skippedId];
    const plaintext = await decryptWithMessageKey(
      mk,
      params.ciphertext,
      params.iv
    );
    state.decryptedCache[cacheKey] = plaintext;
    await saveRatchetSession(state);
    return plaintext;
  }

  // 2. If peer's ephemeral DH key changed (or first receive), advance DH ratchet!
  if (jwkId(state.recvPeerDhPubJwk) !== senderDhId) {
    // Save any skipped keys from the previous receive chain
    if (state.recvChainKeyB64 && state.recvPeerDhPubJwk) {
      let ck = base64ToBytes(state.recvChainKeyB64);
      const prevId = jwkId(state.recvPeerDhPubJwk);
      let idx = state.nr;
      while (idx < header.pn && idx - state.nr < MAX_SKIPPED_KEYS) {
        const step = kdfChainKey(ck);
        state.skippedKeys[`${prevId}:${idx}`] = bufToBase64(step.messageKey);
        ck = step.nextChainKey;
        idx += 1;
      }
    }

    // Locate matching private key & root key for header.targetDhPub
    const targetId = jwkId(header.targetDhPub);
    let dhPrivKey: CryptoKey | null = null;
    let baseRootB64 = state.initialRootKeyB64;

    if (targetId === jwkId(params.myIdentityPublicJwk)) {
      dhPrivKey = params.myIdentityPrivateKey;
      baseRootB64 = state.initialRootKeyB64;
    } else {
      const matchedIdx = state.selfEphemerals.findIndex(
        (e) => e.keyId === targetId
      );
      if (matchedIdx !== -1) {
        const matched = state.selfEphemerals[matchedIdx];
        dhPrivKey = await crypto.subtle.importKey(
          'jwk',
          matched.privateKeyJwk,
          { name: 'ECDH', namedCurve: 'P-256' },
          true,
          ['deriveBits']
        );
        baseRootB64 = matched.rootKeyB64;
        // Drop older consumed ephemerals so future compromise cannot re-derive past turns
        state.selfEphemerals = state.selfEphemerals.slice(matchedIdx);
      }
    }

    if (!dhPrivKey) {
      throw new Error('Ratchet ephemeral key unavailable for this epoch.');
    }

    const dhOut = await computeEcdhBits(dhPrivKey, header.dhPub);
    const { nextRootKey, chainKey } = kdfRootKey(
      base64ToBytes(baseRootB64),
      dhOut
    );

    state.activeRootKeyB64 = bufToBase64(nextRootKey);
    state.recvChainKeyB64 = bufToBase64(chainKey);
    state.recvPeerDhPubJwk = header.dhPub;
    state.nr = 0;
    // Trigger a fresh DH step on our next outgoing reply!
    state.sendChainKeyB64 = null;
  }

  if (!state.recvChainKeyB64) {
    throw new Error('Ratchet receive chain unavailable.');
  }

  let recvCk = base64ToBytes(state.recvChainKeyB64);
  if (header.n < state.nr) {
    throw new Error('Stale ratchet message key already consumed and destroyed.');
  }
  if (header.n - state.nr > MAX_SKIPPED_KEYS) {
    throw new Error('Too many skipped ratchet messages.');
  }

  // Advance chain key up to header.n, storing intermediate skipped message keys
  while (state.nr < header.n) {
    const step = kdfChainKey(recvCk);
    state.skippedKeys[`${senderDhId}:${state.nr}`] = bufToBase64(step.messageKey);
    recvCk = step.nextChainKey;
    state.nr += 1;
  }

  const { nextChainKey, messageKey } = kdfChainKey(recvCk);
  state.recvChainKeyB64 = bufToBase64(nextChainKey);
  state.nr += 1;

  const plaintext = await decryptWithMessageKey(
    messageKey,
    params.ciphertext,
    params.iv
  );
  state.decryptedCache[cacheKey] = plaintext;
  await saveRatchetSession(state);
  return plaintext;
}
