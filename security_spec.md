# CipherChat Security Specification & Payload-First TDD

## 1. Security Architecture & Data Invariants
1. **PII Isolation & Anti-Scraping Directory**:
   - Email addresses, WebAuthn credential handles, sealed chat IDs, close circles, block lists, private per-contact aliases (`contactNicknames`), trusted SOS contacts (`trustedContactUid`), known safety key fingerprints (`knownKeyFingerprints`), and outreach rate timestamps live exclusively in `users_private/{uid}` (`uid == request.auth.uid`).
   - Vault Lock (`6–12` digit PIN salted with `@noble/hashes/scrypt`) and Decoy PIN are stored **strictly local to the device (`localStorage`)** with escalating lockouts (`30s`, `2m`, `10m`) — never synced to `users_private` so Firestore cannot enumerate sealed chat IDs or audit/crack PIN hashes.
   - `users_public` enforces **owner read OR single-document `get` (`allow list: if false`)** except master admin, blocking bulk scraping while supporting exact `@username` handle resolution via `usernames/{usernameLower}` (also `list: if false`).
2. **Encryption Scope & Forward Secrecy (Cipher Ratchet)**:
   - Message content, media attachments, and voice notes are **end-to-end encrypted**. 1:1 chats use **Cipher Ratchet** (per-message ephemeral P-256 ECDH + HKDF-SHA256 / HMAC-SHA256 chain keys stored locally in IndexedDB) so compromising a long-term key does not expose past ratcheted messages.
   - Metadata outside content encryption — sender/recipient IDs, timestamps, group names, reactions, reply references, presence/last-seen pulses (when enabled), and read receipts — is explicitly disclosed to users, along with the web browser code-delivery trust boundary.
   - Passphrase-wrapped PKCS#8 backups (`AES-GCM` via salted `scrypt` key derivation) allow exporting non-extractable identity keys safely.
   - Group chats enforce **epoch-based room key rotation (`roomKeyEpoch`)** whenever a member leaves or is removed.
3. **Disappearing Messages (Server + Client TTL)**:
   - Timed messages and Ghost Messages attach a Firestore `Timestamp` field (`expiresAt`) alongside `expiresAtMs` / `ghost_expires_at` so Google Cloud Firestore TTL deletes expired documents server-side, while clients continue filtering expired docs before the ~24h TTL sweep and clear stale chat last-message previews.
4. **Safety, Trust & Media Hygiene**:
   - **Stranger 1-Message Limit & Outreach Cap**: Non-contacts are capped at 1 `introNote` (<= 280 chars) inside `talk_requests` until accepted, with a 5 new-people-per-24-hour outreach cap.
   - **One-Tap Cipher SOS**: Blocks the offender, freezes the chat (`frozenBy`), preserves an encrypted evidence snapshot in `safety_reports`, and notifies the user's `trustedContactUid` in `sos_alerts`.
   - **Veil Guard**: Classifies decrypted images strictly on-device (`off` / `blur` / `block`) without sending unencrypted pixels off-device.
   - **Shield-on-Share**: Re-encodes outbound photos on `<canvas>` and binary-inspects output (`inspectImageMetadataDataUrl`) to verify `0` EXIF/GPS/XMP markers remain.
5. **Chat Membership, Timestamps, Edit & Vanish Invariants**:
   - `chats/{chatId}` & `messages` require `request.auth.uid in chats/{chatId}.participantIds`.
   - 5-minute sender edit window & 24-hour vanish window enforced in Firestore Rules via `request.time`.
   - Strict CSP `<meta http-equiv="Content-Security-Policy">` restricts scripts to `'self'`, disables inline script execution, sets `object-src 'none'`, and locks `base-uri 'self'`.

## 2. Adversarial Security Test Cases (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `users_public`**: Unauthenticated client reads `users_public/userA`.
2. **Scraping `users_public` directory**: Signed-in non-admin lists `/users_public`.
3. **Scraping `usernames` registry**: Signed-in non-admin lists `/usernames`.
4. **Cross-user read of `users_private`**: `userB` attempts `get` on `users_private/userA`.
5. **Shadow field injection on `users_public`**: `userA` writes `isAdmin: true`.
6. **Sender spoofing on `EncryptedMessage`**: `userB` writes message with `senderId: 'userA'`.
7. **Non-participant reading chat messages**: `userC` reads `chats/c1/messages/m1`.
8. **Late Edit (> 5 mins)**: `userA` updates `ciphertext` after 5 minutes.
9. **Late Vanish for All (> 24 hours)**: `userA` sets `vanishedForAll: true` after 24 hours.
10. **Editing someone else's message**: `userB` updates `userA`'s message.
11. **Editing a vanished message**: `userA` updates a `vanishedForAll == true` message.
12. **Reading Moment when blocked**: `blockedUser` reads `moments/mom1`.
13. **Oversized ID poisoning**: `userA` creates `chats/${'a'.repeat(200)}`.
14. **Blanket list scraping on `talk_requests`**: `userC` lists unscoped `talk_requests`.
15. **Writing a message to a Cipher SOS frozen chat**: Participant attempts message create when `chats/{chatId}.frozenBy != null`.
16. **Cross-user read/forged write on `safety_reports` / `sos_alerts`**: Non-owner reads someone else's report or forges `fromUid != request.auth.uid`.
