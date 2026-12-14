// Client-Side Web Crypto Vault + Scrypt PIN KDF + Passphrase Backup + WebAuthn Helper (CipherChat)
// Never stores biometric templates; PINs & Sealed Chat IDs are strictly local-only via salted scrypt.

import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';

const DB_NAME = 'cipherchat_key_vault_v1';
const STORE_NAME = 'identity_keys';

export const VAULT_PIN_MIN_LENGTH = 6;
export const VAULT_PIN_MAX_LENGTH = 12;

export const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, dkLen: 32 } as const;

export interface LocalVaultConfig {
  pinHash?: string;
  pinSalt?: string;
  decoyPinHash?: string;
  decoyPinSalt?: string;
  sealedChatIds: string[];
  failedAttempts: number;
  lockedUntilMs: number;
  lockoutLevel: number;
  updatedAtMs: number;
}

export interface PassphraseKeyBackupBundle {
  version: 1;
  kdf: 'scrypt_16384_8_1';
  salt: string;
  wrappedKeyIv: string;
  wrappedPrivateKey: string;
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
  exportedAtMs: number;
}

function getLocalVaultStorageKey(uid: string): string {
  return `cipherchat_vault_local_v2:${uid}`;
}

export function validateVaultPin(pin: string): { ok: boolean; reason?: string } {
  if (!new RegExp(`^\\d{${VAULT_PIN_MIN_LENGTH},${VAULT_PIN_MAX_LENGTH}}$`).test(pin)) {
    return {
      ok: false,
      reason: `Enter a ${VAULT_PIN_MIN_LENGTH}–${VAULT_PIN_MAX_LENGTH} digit numeric PIN.`,
    };
  }
  return { ok: true };
}

export function computeLockoutDurationMs(failedAttempts: number): number {
  if (failedAttempts < 3) return 0;
  if (failedAttempts === 3) return 30 * 1000; // 30s
  if (failedAttempts === 4) return 120 * 1000; // 2m
  return 600 * 1000; // 10m
}

export function readLocalVaultConfig(uid: string): LocalVaultConfig {
  const empty: LocalVaultConfig = {
    sealedChatIds: [],
    failedAttempts: 0,
    lockedUntilMs: 0,
    lockoutLevel: 0,
    updatedAtMs: 0,
  };
  if (!uid || typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(getLocalVaultStorageKey(uid));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalVaultConfig>;
    return {
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : undefined,
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : undefined,
      decoyPinHash:
        typeof parsed.decoyPinHash === 'string' ? parsed.decoyPinHash : undefined,
      decoyPinSalt:
        typeof parsed.decoyPinSalt === 'string' ? parsed.decoyPinSalt : undefined,
      sealedChatIds: Array.isArray(parsed.sealedChatIds)
        ? parsed.sealedChatIds.filter((x): x is string => typeof x === 'string')
        : [],
      failedAttempts:
        typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
      lockedUntilMs:
        typeof parsed.lockedUntilMs === 'number' ? parsed.lockedUntilMs : 0,
      lockoutLevel:
        typeof parsed.lockoutLevel === 'number' ? parsed.lockoutLevel : 0,
      updatedAtMs:
        typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : 0,
    };
  } catch {
    return empty;
  }
}

export function writeLocalVaultConfig(
  uid: string,
  patch: Partial<LocalVaultConfig>
): LocalVaultConfig {
  const current = readLocalVaultConfig(uid);
  const next: LocalVaultConfig = {
    ...current,
    ...patch,
    sealedChatIds:
      patch.sealedChatIds !== undefined ? patch.sealedChatIds : current.sealedChatIds,
    updatedAtMs: Date.now(),
  };
  if (uid && typeof localStorage !== 'undefined') {
    localStorage.setItem(getLocalVaultStorageKey(uid), JSON.stringify(next));
  }
  return next;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getStoredKeys(
  uid: string
): Promise<{ uid: string; privateKey: CryptoKey; publicKeyJwk: JsonWebKey } | null> {
  if (typeof indexedDB === 'undefined') return null;
  const database = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(uid);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function putStoredKeys(record: {
  uid: string;
  privateKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
}): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const database = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function bufToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeJwkFingerprint(jwk: JsonWebKey): Promise<string> {
  const normalized = `${jwk.kty || ''}:${jwk.crv || ''}:${jwk.x || ''}:${jwk.y || ''}`;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(normalized)
  );
  return bytesToHex(new Uint8Array(digest));
}

export async function ensureIdentityKeyPair(uid: string): Promise<{
  privateKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
}> {
  const existing = await getStoredKeys(uid);
  if (existing?.privateKey && existing?.publicKeyJwk) {
    const fingerprint = await computeJwkFingerprint(existing.publicKeyJwk);
    return {
      privateKey: existing.privateKey,
      publicKeyJwk: existing.publicKeyJwk,
      fingerprint,
    };
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  await putStoredKeys({
    uid,
    privateKey: keyPair.privateKey,
    publicKeyJwk,
  });
  const fingerprint = await computeJwkFingerprint(publicKeyJwk);
  return {
    privateKey: keyPair.privateKey,
    publicKeyJwk,
    fingerprint,
  };
}

// Passphrase-Wrapped Identity Key Backup (scrypt + AES-256-GCM Key Wrap)
export async function exportPassphraseKeyBackup(
  uid: string,
  passphrase: string,
  overridePair?: { privateKey: CryptoKey; publicKeyJwk: JsonWebKey }
): Promise<PassphraseKeyBackupBundle> {
  if (passphrase.trim().length < 8) {
    throw new Error('Use a backup passphrase of at least 8 characters.');
  }
  const stored = overridePair || (await getStoredKeys(uid));
  if (!stored?.privateKey || !stored?.publicKeyJwk) {
    throw new Error('No local encryption identity key found to back up.');
  }
  if (!stored.privateKey.extractable) {
    throw new Error(
      'This browser holds a non-extractable private key. Reset keys or generate a new device key pair to create a wrapped backup.'
    );
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const derivedBytes = await scryptAsync(
    new TextEncoder().encode(`cipherchat_backup:${passphrase}`),
    saltBytes,
    SCRYPT_PARAMS
  );
  const wrapKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(derivedBytes),
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey']
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey(
    'pkcs8',
    stored.privateKey,
    wrapKey,
    { name: 'AES-GCM', iv }
  );
  const fingerprint = await computeJwkFingerprint(stored.publicKeyJwk);

  return {
    version: 1,
    kdf: 'scrypt_16384_8_1',
    salt: bufToBase64(saltBytes),
    wrappedKeyIv: bufToBase64(iv),
    wrappedPrivateKey: bufToBase64(wrapped),
    publicKeyJwk: stored.publicKeyJwk,
    fingerprint,
    exportedAtMs: Date.now(),
  };
}

export async function importPassphraseKeyBackup(
  uid: string,
  bundle: PassphraseKeyBackupBundle,
  passphrase: string
): Promise<{
  privateKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
}> {
  if (!bundle || bundle.version !== 1 || !bundle.salt || !bundle.wrappedPrivateKey) {
    throw new Error('Invalid key backup format.');
  }
  const saltBytes = new Uint8Array(base64ToBytes(bundle.salt));
  const derivedBytes = await scryptAsync(
    new TextEncoder().encode(`cipherchat_backup:${passphrase}`),
    saltBytes,
    SCRYPT_PARAMS
  );
  const unwrapKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(derivedBytes),
    { name: 'AES-GCM', length: 256 },
    false,
    ['unwrapKey']
  );

  let privateKey: CryptoKey;
  try {
    privateKey = await crypto.subtle.unwrapKey(
      'pkcs8',
      new Uint8Array(base64ToBytes(bundle.wrappedPrivateKey)),
      unwrapKey,
      {
        name: 'AES-GCM',
        iv: new Uint8Array(base64ToBytes(bundle.wrappedKeyIv)),
      },
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey', 'deriveBits']
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted key backup.');
  }

  const fingerprint = await computeJwkFingerprint(bundle.publicKeyJwk);
  if (bundle.fingerprint && fingerprint !== bundle.fingerprint) {
    throw new Error('Key backup integrity fingerprint mismatch.');
  }

  await putStoredKeys({
    uid,
    privateKey,
    publicKeyJwk: bundle.publicKeyJwk,
  });

  return {
    privateKey,
    publicKeyJwk: bundle.publicKeyJwk,
    fingerprint,
  };
}

export async function deriveDirectAesKey(
  myPrivateKey: CryptoKey,
  peerPublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const peerPub = await crypto.subtle.importKey(
    'jwk',
    peerPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    []
  );
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPub },
    myPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateGroupRoomAesKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function wrapGroupRoomKey(
  roomKey: CryptoKey,
  myPrivateKey: CryptoKey,
  memberPublicKeyJwk: JsonWebKey
): Promise<{ encryptedRoomKey: string; roomKeyIv: string }> {
  const wrappingKey = await deriveDirectAesKey(myPrivateKey, memberPublicKeyJwk);
  const rawRoomKey = await crypto.subtle.exportKey('raw', roomKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    rawRoomKey
  );
  return {
    encryptedRoomKey: bufToBase64(encrypted),
    roomKeyIv: bufToBase64(iv),
  };
}

export async function unwrapGroupRoomKey(
  encryptedRoomKey: string,
  roomKeyIv: string,
  myPrivateKey: CryptoKey,
  senderPublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const unwrappingKey = await deriveDirectAesKey(myPrivateKey, senderPublicKeyJwk);
  const iv = base64ToBytes(roomKeyIv);
  const cipherBytes = base64ToBytes(encryptedRoomKey);
  const rawKey = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    unwrappingKey,
    new Uint8Array(cipherBytes)
  );
  return crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function encryptPayload(
  aesKey: CryptoKey,
  plaintext: string
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );
  return {
    ciphertext: bufToBase64(encrypted),
    iv: bufToBase64(iv),
  };
}

export async function decryptPayload(
  aesKey: CryptoKey,
  ciphertext: string,
  iv: string
): Promise<string> {
  const ivBytes = base64ToBytes(iv);
  const cipherBytes = base64ToBytes(ciphertext);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(ivBytes) },
    aesKey,
    new Uint8Array(cipherBytes)
  );
  return new TextDecoder().decode(decrypted);
}

// Generates deterministic 60-digit Safety Number (12 groups of 5 digits)
export async function computeSafetyNumber(
  uidA: string,
  jwkA: JsonWebKey | undefined,
  uidB: string,
  jwkB: JsonWebKey | undefined
): Promise<string> {
  const pair = [
    { uid: uidA, key: `${jwkA?.x || ''}:${jwkA?.y || ''}` },
    { uid: uidB, key: `${jwkB?.x || ''}:${jwkB?.y || ''}` },
  ].sort((a, b) => a.uid.localeCompare(b.uid));

  const seed = `${pair[0].uid}|${pair[0].key}|${pair[1].uid}|${pair[1].key}`;
  const hash1 = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed))
  );
  const hash2 = new Uint8Array(
    await crypto.subtle.digest('SHA-256', hash1)
  );
  const combined = new Uint8Array(hash1.length + hash2.length);
  combined.set(hash1, 0);
  combined.set(hash2, hash1.length);

  let digits = '';
  for (let i = 0; i < 60; i++) {
    const val = (combined[i % combined.length] + i * 7) % 10;
    digits += String(val);
  }
  return digits.match(/.{1,5}/g)?.join(' ') || digits;
}

// Vault Lock PIN Hashing (Slow Salted scrypt KDF N=16384, r=8, p=1)
export function generatePinSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return bufToBase64(bytes);
}

export async function hashVaultPin(pin: string, salt: string): Promise<string> {
  const saltBytes = new TextEncoder().encode(`cipherchat_pin_scrypt_v1:${salt}`);
  const derived = await scryptAsync(
    new TextEncoder().encode(pin),
    saltBytes,
    SCRYPT_PARAMS
  );
  return `scrypt_v1:${bytesToHex(derived)}`;
}

export async function verifyVaultPin(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  if (expectedHash.startsWith('scrypt_v1:')) {
    const computed = await hashVaultPin(pin, salt);
    return constantTimeEqualStrings(computed, expectedHash);
  }
  // Legacy fallback only for in-session migration if needed
  const legacyDigest = bytesToHex(
    sha256(new TextEncoder().encode(`cipherchat_pin:${salt}:${pin}`))
  );
  return constantTimeEqualStrings(legacyDigest, expectedHash);
}

function bufToBase64Url(buffer: ArrayBuffer | Uint8Array): string {
  return bufToBase64(buffer)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function derToRawEcdsaSignature(der: Uint8Array): Uint8Array | null {
  try {
    if (der.length < 8 || der[0] !== 0x30) return null;
    let offset = 2;
    if ((der[1] & 0x80) !== 0) {
      offset = 2 + (der[1] & 0x7f);
    }
    if (der[offset] !== 0x02) return null;
    const rLen = der[offset + 1];
    const rStart = offset + 2;
    const rBytes = der.slice(rStart, rStart + rLen);
    offset = rStart + rLen;
    if (der[offset] !== 0x02) return null;
    const sLen = der[offset + 1];
    const sStart = offset + 2;
    const sBytes = der.slice(sStart, sStart + sLen);

    const toFixed32 = (bytes: Uint8Array): Uint8Array | null => {
      let trimmed = bytes;
      while (trimmed.length > 32 && trimmed[0] === 0x00) {
        trimmed = trimmed.slice(1);
      }
      if (trimmed.length > 32) return null;
      const out = new Uint8Array(32);
      out.set(trimmed, 32 - trimmed.length);
      return out;
    };

    const rFixed = toFixed32(rBytes);
    const sFixed = toFixed32(sBytes);
    if (!rFixed || !sFixed) return null;

    const raw = new Uint8Array(64);
    raw.set(rFixed, 0);
    raw.set(sFixed, 32);
    return raw;
  } catch {
    return null;
  }
}

export type BiometricMethodKind = 'fingerprint' | 'face';

export interface DeviceBiometricCapabilities {
  platformAvailable: boolean;
  fingerprintAvailable: boolean;
  faceAvailable: boolean;
  inIframe: boolean;
  iframeBlocked: boolean;
}

export function isEmbeddedCrossOriginFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getValidRpId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const host = window.location.hostname;
  if (!host || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return undefined;
  }
  return host;
}

function isPolicyFeatureDisallowed(feature: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const docAny = document as unknown as {
      permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
      featurePolicy?: { allowsFeature?: (f: string) => boolean };
    };
    if (docAny.permissionsPolicy?.allowsFeature) {
      return docAny.permissionsPolicy.allowsFeature(feature) === false;
    }
    if (docAny.featurePolicy?.allowsFeature) {
      return docAny.featurePolicy.allowsFeature(feature) === false;
    }
  } catch {
    // Ignore unsupported policy inspection APIs
  }
  return false;
}

function mapWebAuthnError(
  err: unknown,
  context: 'register' | 'verify',
  kind: BiometricMethodKind = 'fingerprint'
): { message: string; blockedByIframe?: boolean } {
  const label = kind === 'face' ? 'Face unlock' : 'Fingerprint';
  const sensorLabel = kind === 'face' ? 'face unlock sensor' : 'fingerprint sensor';
  const inIframe = isEmbeddedCrossOriginFrame();
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: string }).name || '');
    const msg = String((err as { message?: string }).message || '');
    if (name === 'NotAllowedError') {
      if (
        inIframe &&
        /feature|policy|permissions|origin|frame|not enabled|publickey-credentials/i.test(
          msg
        )
      ) {
        return {
          blockedByIframe: true,
          message: `Your device ${sensorLabel} is blocked inside this embedded preview frame. Open CipherChat in a standalone browser tab to use hardware biometrics.`,
        };
      }
      if (inIframe) {
        return {
          blockedByIframe: true,
          message:
            context === 'register'
              ? `${label} enrollment was cancelled or blocked by this embedded frame. Open in a standalone tab or confirm on your device sensor.`
              : `${label} verification did not match, timed out, or was blocked by this embedded frame.`,
        };
      }
      return {
        message:
          context === 'register'
            ? `${label} registration was cancelled or timed out on your device sensor.`
            : `${label} did not match or verification was cancelled.`,
      };
    }
    if (name === 'SecurityError') {
      return {
        blockedByIframe: inIframe,
        message:
          'Device biometric authentication requires a secure top-level HTTPS context.',
      };
    }
    if (name === 'NotSupportedError') {
      return {
        message: `No compatible hardware ${sensorLabel} authenticator is available in this browser.`,
      };
    }
    if (name === 'InvalidStateError') {
      return {
        message: `A hardware ${kind} credential for this account already exists on this device.`,
      };
    }
  }
  return {
    message:
      err instanceof Error && err.message
        ? err.message
        : context === 'register'
        ? `Could not enroll your device ${sensorLabel}.`
        : `Could not verify with your device ${sensorLabel}.`,
  };
}

// WebAuthn Platform Biometric (Real Hardware Fingerprint / Face Platform Authenticator)
export async function checkPlatformBiometricAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      !navigator.credentials
    ) {
      return false;
    }
    if (
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !==
      'function'
    ) {
      return false;
    }
    const result = await Promise.race<boolean>([
      PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2500)),
    ]);
    return Boolean(result);
  } catch {
    return false;
  }
}

export async function detectDeviceBiometricCapabilities(): Promise<DeviceBiometricCapabilities> {
  const inIframe = isEmbeddedCrossOriginFrame();
  const policyBlocked =
    inIframe &&
    (isPolicyFeatureDisallowed('publickey-credentials-create') ||
      isPolicyFeatureDisallowed('publickey-credentials-get'));
  const platformAvailable = await checkPlatformBiometricAvailable();
  if (!platformAvailable) {
    return {
      platformAvailable: false,
      fingerprintAvailable: false,
      faceAvailable: false,
      inIframe,
      iframeBlocked: inIframe || policyBlocked,
    };
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const maxTouch =
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  // Desktop Macs (non-touch) primarily expose Touch ID rather than Face ID
  const isDesktopMac =
    /Macintosh|Mac OS X/i.test(ua) &&
    !/iPhone|iPad|iPod/i.test(ua) &&
    maxTouch <= 1;
  return {
    platformAvailable: true,
    fingerprintAvailable: true,
    faceAvailable: !isDesktopMac,
    inIframe,
    iframeBlocked: policyBlocked,
  };
}

export async function registerBiometricCredential(
  uid: string,
  displayName: string,
  kind: BiometricMethodKind = 'fingerprint'
): Promise<{
  ok: boolean;
  credentialId?: string;
  publicKey?: string;
  reason?: string;
  blockedByIframe?: boolean;
}> {
  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    !navigator.credentials
  ) {
    return {
      ok: false,
      reason: 'WebAuthn hardware biometrics are not supported in this browser.',
    };
  }

  const inIframe = isEmbeddedCrossOriginFrame();
  if (inIframe && isPolicyFeatureDisallowed('publickey-credentials-create')) {
    return {
      ok: false,
      blockedByIframe: true,
      reason:
        kind === 'face'
          ? 'Face unlock sensor registration is blocked inside this embedded preview frame. Open CipherChat in a standalone browser tab to enroll.'
          : 'Fingerprint sensor registration is blocked inside this embedded preview frame. Open CipherChat in a standalone browser tab to enroll.',
    };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    // Unique per-enrollment handle <= 64 bytes so Fingerprint & Face credentials never overwrite each other
    const randBytes = crypto.getRandomValues(new Uint8Array(4));
    const randHex = Array.from(randBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const userHandleSeed = `${uid.slice(0, 26)}:${kind}:${randHex}`;
    const userIdBytes = new TextEncoder().encode(userHandleSeed);
    const labelSuffix = kind === 'face' ? 'Face Unlock' : 'Fingerprint';
    const rpId = getValidRpId();

    const publicKeyCredentialCreationOptions: PublicKeyCredentialCreationOptions =
      {
        challenge,
        rp: rpId
          ? { id: rpId, name: 'CipherChat Vault' }
          : { name: 'CipherChat Vault' },
        user: {
          id: userIdBytes,
          name: `${displayName || uid} (${labelSuffix})`,
          displayName: `${displayName || 'CipherChat Member'} (${labelSuffix})`,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        attestation: 'none',
        timeout: 60000,
      };

    const credential = (await navigator.credentials.create({
      publicKey: publicKeyCredentialCreationOptions,
    })) as PublicKeyCredential | null;

    if (!credential) {
      return {
        ok: false,
        reason: `No ${kind} credential was returned by the device sensor.`,
      };
    }

    let publicKeyB64: string | undefined;
    try {
      const attestation = credential.response as AuthenticatorAttestationResponse & {
        getPublicKey?: () => ArrayBuffer | null;
      };
      const spki = attestation.getPublicKey?.();
      if (spki) {
        publicKeyB64 = bufToBase64(spki);
      }
    } catch {
      // Optional SPKI extraction if browser restricts getPublicKey
    }

    return {
      ok: true,
      credentialId: bufToBase64(credential.rawId),
      publicKey: publicKeyB64,
    };
  } catch (err) {
    const hardwareAvailable = await checkPlatformBiometricAvailable();
    if (!hardwareAvailable) {
      return {
        ok: false,
        blockedByIframe: inIframe,
        reason: inIframe
          ? `No hardware ${
              kind === 'face' ? 'face unlock' : 'fingerprint'
            } sensor was accessible inside this embedded preview frame. Open CipherChat in a standalone browser tab on your device to use hardware biometrics.`
          : kind === 'face'
          ? 'No built-in hardware face unlock authenticator was detected on this device/browser.'
          : 'No built-in hardware fingerprint or biometric sensor was detected on this device/browser.',
      };
    }
    const mapped = mapWebAuthnError(err, 'register', kind);
    return {
      ok: false,
      reason: mapped.message,
      blockedByIframe: mapped.blockedByIframe,
    };
  }
}

export async function verifyWebAuthnAssertionData(params: {
  rawId: ArrayBuffer;
  expectedCredentialId: string;
  clientDataJSON: ArrayBuffer;
  expectedChallengeUrl: string;
  expectedOrigin: string;
  expectedHostname: string;
  authenticatorData: ArrayBuffer;
  signature: ArrayBuffer;
  publicKeySpkiB64?: string;
  kind?: BiometricMethodKind;
}): Promise<{ ok: boolean; reason?: string }> {
  const kind = params.kind || 'fingerprint';

  // 1. Confirm credential ID matches the enrolled biometric credential
  if (bufToBase64(params.rawId) !== params.expectedCredentialId) {
    return {
      ok: false,
      reason:
        kind === 'face'
          ? 'Returned biometric credential does not match the enrolled face unlock key.'
          : 'Returned biometric credential does not match the enrolled fingerprint.',
    };
  }

  const clientDataBytes = new Uint8Array(params.clientDataJSON);
  let clientData: { type?: string; challenge?: string; origin?: string };
  try {
    clientData = JSON.parse(new TextDecoder().decode(clientDataBytes));
  } catch {
    return {
      ok: false,
      reason: 'Malformed biometric client data payload.',
    };
  }

  // 2. Verify WebAuthn challenge & origin match this verification attempt
  if (
    clientData.type !== 'webauthn.get' ||
    clientData.challenge !== params.expectedChallengeUrl ||
    clientData.origin !== params.expectedOrigin
  ) {
    return {
      ok: false,
      reason: 'Biometric challenge verification failed.',
    };
  }

  // 3. Verify RP ID hash and hardware User Present (UP) + User Verified (UV) flags
  const authData = new Uint8Array(params.authenticatorData);
  if (authData.length < 37) {
    return {
      ok: false,
      reason: 'Malformed biometric authenticator response.',
    };
  }

  const expectedRpIdHash = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(params.expectedHostname)
    )
  );
  const actualRpIdHash = authData.slice(0, 32);
  const rpMatches = expectedRpIdHash.every((b, idx) => b === actualRpIdHash[idx]);
  if (!rpMatches) {
    return {
      ok: false,
      reason: 'Biometric RP domain mismatch.',
    };
  }

  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  if (!userPresent || !userVerified) {
    return {
      ok: false,
      reason:
        kind === 'face'
          ? 'Hardware sensor did not confirm face verification (UV flag unset).'
          : 'Hardware sensor did not confirm fingerprint verification (UV flag unset).',
    };
  }

  // 4. Cryptographically verify signature against stored SPKI public key if available
  if (params.publicKeySpkiB64) {
    const clientDataHash = new Uint8Array(
      await crypto.subtle.digest('SHA-256', clientDataBytes)
    );
    const signedData = new Uint8Array(authData.length + clientDataHash.length);
    signedData.set(authData, 0);
    signedData.set(clientDataHash, authData.length);

    const sigBytes = new Uint8Array(params.signature);
    const spkiBytes = new Uint8Array(base64ToBytes(params.publicKeySpkiB64));
    let sigVerified = false;

    try {
      const ecKey = await crypto.subtle.importKey(
        'spki',
        spkiBytes,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );
      const rawSig = derToRawEcdsaSignature(sigBytes) || sigBytes;
      sigVerified = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        ecKey,
        rawSig.buffer.slice(
          rawSig.byteOffset,
          rawSig.byteOffset + rawSig.byteLength
        ) as ArrayBuffer,
        signedData
      );
    } catch {
      try {
        const rsaKey = await crypto.subtle.importKey(
          'spki',
          spkiBytes,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify']
        );
        sigVerified = await crypto.subtle.verify(
          { name: 'RSASSA-PKCS1-v1_5' },
          rsaKey,
          sigBytes,
          signedData
        );
      } catch {
        sigVerified = false;
      }
    }

    if (!sigVerified) {
      return {
        ok: false,
        reason:
          kind === 'face'
            ? 'Device face unlock signature did not match the enrolled biometric key.'
            : 'Device fingerprint signature did not match the enrolled biometric key.',
      };
    }
  }

  return { ok: true };
}

export async function authenticateBiometricCredential(
  credentialId?: string,
  publicKeySpkiB64?: string,
  kind: BiometricMethodKind = 'fingerprint'
): Promise<{ ok: boolean; reason?: string; blockedByIframe?: boolean }> {
  if (!credentialId || credentialId.startsWith('device_touch_')) {
    return {
      ok: false,
      reason:
        kind === 'face'
          ? 'No real hardware face unlock is enrolled. Enable & confirm Face Unlock in Vault Lock.'
          : 'No real hardware fingerprint is enrolled. Enable & confirm your device fingerprint in Vault Lock.',
    };
  }

  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    !navigator.credentials
  ) {
    return {
      ok: false,
      reason: 'WebAuthn hardware biometrics are not supported in this browser.',
    };
  }

  const inIframe = isEmbeddedCrossOriginFrame();
  if (inIframe && isPolicyFeatureDisallowed('publickey-credentials-get')) {
    return {
      ok: false,
      blockedByIframe: true,
      reason:
        kind === 'face'
          ? 'Face verification is blocked inside this embedded preview frame. Open CipherChat in a standalone tab or unlock with your Vault PIN.'
          : 'Fingerprint verification is blocked inside this embedded preview frame. Open CipherChat in a standalone tab or unlock with your Vault PIN.',
    };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const expectedChallengeUrl = bufToBase64Url(challenge);
    const credentialBytes = new Uint8Array(base64ToBytes(credentialId));
    const rpId = getValidRpId();

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge,
        ...(rpId ? { rpId } : {}),
        allowCredentials: [
          {
            id: credentialBytes,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        ok: false,
        reason:
          kind === 'face'
            ? 'Device face verification did not return an assertion.'
            : 'Device fingerprint verification did not return an assertion.',
      };
    }

    const response = assertion.response as AuthenticatorAssertionResponse;
    return await verifyWebAuthnAssertionData({
      rawId: assertion.rawId,
      expectedCredentialId: credentialId,
      clientDataJSON: response.clientDataJSON,
      expectedChallengeUrl,
      expectedOrigin: window.location.origin,
      expectedHostname: rpId || window.location.hostname,
      authenticatorData: response.authenticatorData,
      signature: response.signature,
      publicKeySpkiB64,
      kind,
    });
  } catch (err) {
    const mapped = mapWebAuthnError(err, 'verify', kind);
    return {
      ok: false,
      reason: mapped.message,
      blockedByIframe: mapped.blockedByIframe,
    };
  }
}
