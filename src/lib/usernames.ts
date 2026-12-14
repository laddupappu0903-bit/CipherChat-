import { PrivateUser, PublicUser } from '../types/cipher';

export const RESERVED_USERNAMES = new Set([
  'admin',
  'support',
  'cipherchat',
  'help',
  'official',
]);

export const USERNAME_REGEX = /^[a-z0-9_.]{3,20}$/;
export const USERNAME_CHANGE_COOLDOWN_DAYS = 30;
export const USERNAME_HOLD_DAYS = 7;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function sanitizeUsernameInput(raw: string): string {
  return raw
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 20);
}

export function validateUsernameFormat(raw: string): {
  ok: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = normalizeUsername(raw);
  if (normalized.length < 3 || normalized.length > 20) {
    return {
      ok: false,
      normalized,
      reason: 'Use 3–20 characters (a-z, 0-9, _ or .).',
    };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      ok: false,
      normalized,
      reason: 'Only lowercase letters, numbers, _ and . are allowed.',
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      ok: false,
      normalized,
      reason: 'This username is reserved.',
    };
  }
  return { ok: true, normalized };
}

export function buildUsernameSuggestions(raw: string): string[] {
  const clean = normalizeUsername(raw).replace(/[^a-z0-9_.]/g, '') || 'cipher';
  const suf1Base = clean.slice(0, 18);
  const suf07Base = clean.slice(0, 17);
  const theBase = clean.slice(0, 16);
  return [`${suf1Base}_1`, `${suf07Base}_07`, `the_${theBase}`];
}

export function getUsernameCooldownRemainingDays(
  usernameChangedAtMs?: number
): number {
  if (!usernameChangedAtMs) return 0;
  const cooldownMs = USERNAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const remaining = usernameChangedAtMs + cooldownMs - Date.now();
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / (24 * 60 * 60 * 1000));
}

export function getSavedContactAlias(
  uid?: string | null,
  nicknames?: Record<string, string> | null
): string {
  if (!uid || !nicknames) return '';
  return (nicknames[uid] || '').trim();
}

export function formatHandle(
  user?: Partial<PublicUser> | null,
  nicknames?: Record<string, string> | null
): string {
  if (!user) return '@cipher';
  const alias = getSavedContactAlias(user.uid, nicknames);
  if (alias) return alias;
  if (user.username) return `@${user.username}`;
  return user.displayName || 'Cipher Member';
}

export function formatRawHandle(user?: Partial<PublicUser> | null): string {
  if (!user) return '@cipher';
  if (user.username) return `@${user.username}`;
  return user.displayName || 'Cipher Member';
}

export function getEffectiveAvatarUrl(
  target: Partial<PublicUser> | null | undefined,
  viewerUid: string,
  acceptedContactIds: Set<string>,
  viewerBlockedIds?: string[],
  dpViewCount?: number
): string | undefined {
  if (!target?.photoURL) return undefined;
  if (target.uid === viewerUid) return target.photoURL;
  if (target.uid && viewerBlockedIds?.includes(target.uid)) return undefined;

  const privacy = target.dpPrivacy || 'everyone';
  if (privacy === 'nobody') return undefined;
  if (privacy === 'contacts') {
    if (!target.uid || !acceptedContactIds.has(target.uid)) {
      return undefined;
    }
  }
  if (target.oneTimeDpEnabled && (dpViewCount ?? 0) >= 3) {
    return target.backupPhotoUrl || undefined;
  }
  return target.photoURL;
}

export function isUserBlockedEitherWay(
  targetUid: string,
  myPrivateUser: PrivateUser | null
): boolean {
  return Boolean(myPrivateUser?.blockedUserIds?.includes(targetUid));
}
