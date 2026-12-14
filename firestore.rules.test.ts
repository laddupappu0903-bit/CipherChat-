// Security rules & client defense verification specification for CipherChat
export const ADVERSARIAL_SECURITY_CASES = [
  { name: 'Unauthenticated read of users_public', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket list scraping on users_public directory', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket list scraping on usernames lookup registry', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user read of users_private', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on users_public', expected: 'PERMISSION_DENIED' },
  { name: 'Sender spoofing on EncryptedMessage', expected: 'PERMISSION_DENIED' },
  { name: 'Non-participant reading chat messages', expected: 'PERMISSION_DENIED' },
  { name: 'Late Edit (> 5 mins)', expected: 'PERMISSION_DENIED' },
  { name: 'Late Vanish for All (> 24 hours)', expected: 'PERMISSION_DENIED' },
  { name: 'Editing someone else message', expected: 'PERMISSION_DENIED' },
  { name: 'Editing a vanished message', expected: 'PERMISSION_DENIED' },
  { name: 'Reading Moment when blocked', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized ID poisoning', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket list scraping on talk_requests', expected: 'PERMISSION_DENIED' },
  { name: 'Writing message into SOS-frozen thread', expected: 'PERMISSION_DENIED' },
  { name: 'Forged sender in sos_alerts or cross-user safety_reports read', expected: 'PERMISSION_DENIED' },
] as const;

// Backwards-compatible alias
export const DIRTY_DOZEN_CASES = ADVERSARIAL_SECURITY_CASES;
