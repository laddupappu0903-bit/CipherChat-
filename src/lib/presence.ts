import { toEpochMs } from './media';
import { CallSession, DpPrivacy, PublicUser } from '../types/cipher';

export type PulseStatus = 'live' | 'away' | 'cloaked';

export interface ResolvedPulse {
  status: PulseStatus;
  label: string;
  shortLabel: string;
}

export const PULSE_LIVE_WINDOW_MS = 90_000;

export function formatRelativePulseTime(
  lastSeenMs: number,
  nowMs = Date.now()
): string {
  const diff = Math.max(0, nowMs - lastSeenMs);
  const mins = Math.floor(diff / 60_000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(lastSeenMs).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

export function resolveUserPulse(opts: {
  target?: PublicUser | null;
  myPublicUser?: PublicUser | null;
  viewerUid: string;
  acceptedContactIds: Set<string>;
  blockedIds?: string[];
  nowMs?: number;
}): ResolvedPulse {
  const {
    target,
    myPublicUser,
    viewerUid,
    acceptedContactIds,
    blockedIds,
    nowMs = Date.now(),
  } = opts;

  if (!target) {
    return { status: 'cloaked', label: 'Pulse Cloaked', shortLabel: 'Cloaked' };
  }

  if (target.uid !== viewerUid && blockedIds?.includes(target.uid)) {
    return { status: 'cloaked', label: 'Pulse Cloaked', shortLabel: 'Cloaked' };
  }

  const myPrivacy: DpPrivacy = myPublicUser?.pulsePrivacy || 'everyone';
  if (target.uid !== viewerUid && myPrivacy === 'nobody') {
    return { status: 'cloaked', label: 'Pulse Cloaked', shortLabel: 'Cloaked' };
  }

  const targetPrivacy: DpPrivacy = target.pulsePrivacy || 'everyone';
  if (targetPrivacy === 'nobody') {
    return { status: 'cloaked', label: 'Pulse Cloaked', shortLabel: 'Cloaked' };
  }
  if (
    targetPrivacy === 'contacts' &&
    target.uid !== viewerUid &&
    !acceptedContactIds.has(target.uid)
  ) {
    return { status: 'cloaked', label: 'Pulse Cloaked', shortLabel: 'Cloaked' };
  }

  const lastSeenMs = toEpochMs(target.lastSeen);
  if (!lastSeenMs) {
    return { status: 'away', label: 'Last Pulse · Quiet', shortLabel: 'Quiet' };
  }

  if (nowMs - lastSeenMs <= PULSE_LIVE_WINDOW_MS) {
    return { status: 'live', label: 'Pulse Live', shortLabel: 'Live' };
  }

  const rel = formatRelativePulseTime(lastSeenMs, nowMs);
  return {
    status: 'away',
    label: `Last Pulse · ${rel}`,
    shortLabel: rel,
  };
}

export function getCallTimestampMs(c: CallSession): number {
  if (typeof c.endedAtMs === 'number' && c.endedAtMs > 0) return c.endedAtMs;
  if (typeof c.startedAtMs === 'number' && c.startedAtMs > 0) return c.startedAtMs;
  const created = c.createdAt as
    | { toMillis?: () => number; seconds?: number }
    | number
    | undefined;
  if (typeof created === 'number' && created > 0) return created;
  if (created && typeof created === 'object') {
    if (typeof created.toMillis === 'function') return created.toMillis();
    if (typeof created.seconds === 'number') return created.seconds * 1000;
  }
  const updated = c.updatedAt as
    | { toMillis?: () => number; seconds?: number }
    | number
    | undefined;
  if (typeof updated === 'number' && updated > 0) return updated;
  if (updated && typeof updated === 'object') {
    if (typeof updated.toMillis === 'function') return updated.toMillis();
    if (typeof updated.seconds === 'number') return updated.seconds * 1000;
  }
  return 0;
}

export function isMissedSignalForUser(c: CallSession, uid: string): boolean {
  if (!uid || c.callerId === uid) return false;
  return (
    c.status === 'missed' ||
    c.status === 'busy' ||
    (c.status === 'ringing' && Boolean(c.endedAtMs))
  );
}
