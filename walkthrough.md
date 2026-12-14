# Security Summary

CipherChat has been upgraded across its cryptography, privacy controls, moderation/SOS workflows, directory anti-scraping rules, and web application defense boundary:

- **Local-Only Salted `scrypt` Vault Lock & Empty Decoy**: Removed 4-digit PINs, SHA-256 PIN hashing, and Firestore `pinHash` / `sealedChatIds` / `decoyPinHash` fields. Vault Lock now requires `6–12` digits derived with salted `@noble/hashes/scrypt`, kept exclusively in device `localStorage` with escalating lockouts (`30s` / `2m` / `10m`), hidden access via long-pressing the `"Ciphers"` header or `@sealed` search, and a Decoy PIN that opens a clean empty Locked list.
- **Forward Secrecy (Cipher Ratchet) & Key Hygiene**: 1:1 chats now encrypt with per-message ephemeral P-256 ECDH + HKDF-SHA256 / HMAC-SHA256 chain keys (`ratchetVersion: 2`) in IndexedDB with skipped-key cache and automatic legacy AES fallback. Added 60-digit safety number change alerts, passphrase-wrapped PKCS#8 identity key backup (`scrypt` + `AES-256-GCM`), and group `roomKeyEpoch` rotation on member departure or removal.
- **Anti-Scraping Directory & Request Trust Controls**: Disabled `list` queries on `/users_public` and `/usernames` in `firestore.rules` (exact handle lookup rate-limited at 12/min on client). Enforced non-contact 1-message Talk Requests (with sender Trust Card metadata and 5 new recipients / 24h cap).
- **On-Device Media Safety & TTL Expiration**: Added **Veil Guard** on-device skin/exposure blur/block filtering, **Shield-on-Share** canvas re-encoding with binary EXIF/GPS/XMP byte verification (`inspectImageMetadataBytes`), and Firestore `Timestamp` `expiresAt` fields alongside client preview clearing.
- **One-Tap Cipher SOS & Privacy Boundaries**: Added one-tap block, thread freeze (`frozenBy`), encrypted evidence archival (`safety_reports`), and trusted-contact dispatch (`sos_alerts`). Added private per-contact aliases (`contactNicknames`), last-seen/online & read-receipt controls, honest content-encryption disclosures covering metadata and the web code-delivery boundary, and a strict `<meta http-equiv="Content-Security-Policy">` header.

## PoC Verification

- **Sandbox Cryptographic & Media Test Suite**: Executed verified automated assertions (`npx tsx`) covering:
  - 6–12 digit `scrypt` Vault PIN hashing, verification, and `30s`/`2m`/`10m` lockout escalation.
  - Empty Decoy list isolation (`DECOY_CHATS.length === 0`).
  - Cipher Ratchet ping-pong encryption, out-of-order skipped-key decryption, rejection of replayed consumed keys, and negative proof that compromised identity keys cannot decrypt ratcheted ciphertexts.
  - Passphrase-wrapped PKCS#8 backup export/import + wrong-passphrase rejection.
  - Binary JPEG `APP1`/`Exif`/`GPS` detection (`exifDetected: true`, `gpsDetected: true`) vs clean JFIF verification (`appMarkerCount: 0`, `clean: true`).
  - Veil Guard pixel exposure classifier distinguishing non-skin pixels (`flagged: false`) from high skin-chroma frames (`flagged: true`).
- **Firestore Rules & Static Analysis**: Validated `firestore.rules` via `npx eslint firestore.rules` and deployed via Firebase RPC; verified zero legacy `Zero-Knowledge`, `4-digit`, `dangerouslySetInnerHTML`, `innerHTML`, or `eval(` patterns; ran `tsc --noEmit` and `npm run build` cleanly.
