import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  MessageSquare,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import { MASTER_ADMIN_EMAIL, useCipher } from '../context/CipherContext';
import { formatHandle, getEffectiveAvatarUrl } from '../lib/usernames';
import { getCallTimestampMs, isMissedSignalForUser } from '../lib/presence';
import { CallSession, CallType, ChatRoom, PublicUser } from '../types/cipher';
import { Avatar } from './Avatar';
import { WaterDropSegmented } from './WaterDropSegmented';

interface SignalsTabProps {
  onOpenChat: (chatId: string) => void;
}

type SignalFilter = 'all' | 'missed' | 'incoming' | 'outgoing' | 'admin_directory';

export { getCallTimestampMs, isMissedSignalForUser };

export const SignalsTab: React.FC<SignalsTabProps> = ({ onOpenChat }) => {
  const {
    firebaseUser,
    isMasterAdmin,
    calls,
    usersMap,
    allUsers,
    acceptedContactIds,
    myPrivateUser,
    chats,
    startCall,
    startDirectChat,
  } = useCipher();

  const uid = firebaseUser?.uid || '';

  const [filter, setFilter] = useState<SignalFilter>('all');
  const [search, setSearch] = useState('');
  const [callingBusy, setCallingBusy] = useState(false);
  const [timedNotice, setTimedNotice] = useState('');

  const showNotice = (msg: string) => {
    setTimedNotice(msg);
    window.setTimeout(() => setTimedNotice(''), 3500);
  };

  // Sort calls strictly newest first using endedAtMs, startedAtMs, or Firestore createdAt
  const sortedCalls = useMemo(() => {
    return [...calls].sort(
      (a, b) => getCallTimestampMs(b) - getCallTimestampMs(a)
    );
  }, [calls]);

  const missedCount = useMemo(() => {
    return calls.filter((c) => isMissedSignalForUser(c, uid)).length;
  }, [calls, uid]);

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedCalls.filter((c) => {
      const isIncoming = c.callerId !== uid;
      const isOutgoing = c.callerId === uid;
      const isMissed = isMissedSignalForUser(c, uid);

      if (filter === 'missed' && !isMissed) return false;
      if (filter === 'incoming' && (!isIncoming || isMissed)) return false;
      if (filter === 'outgoing' && !isOutgoing) return false;

      if (q) {
        const chat = chats.find((ch) => ch.id === c.chatId);
        const peerUid =
          c.participantIds.find((id) => id !== uid) || c.callerId;
        const peer = usersMap[peerUid];
        const label = c.isGroup
          ? chat?.title || 'Encrypted Group'
          : formatHandle(peer) || c.callerName;
        if (!label.toLowerCase().includes(q)) return false;
      }

      return true;
    });
  }, [sortedCalls, filter, uid, search, usersMap, chats]);

  const filteredAdminUsers = useMemo(() => {
    if (!isMasterAdmin) return [];
    const q = search.trim().toLowerCase().replace(/^@/, '');
    const list = [...allUsers].sort((a, b) => {
      if (a.uid === uid) return -1;
      if (b.uid === uid) return 1;
      return (a.username || a.displayName || '').localeCompare(
        b.username || b.displayName || ''
      );
    });
    if (!q) return list;
    return list.filter(
      (u) =>
        (u.username || '').toLowerCase().includes(q) ||
        (u.usernameLower || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.about || '').toLowerCase().includes(q)
    );
  }, [isMasterAdmin, allUsers, search, uid]);

  const formatDuration = (sec?: number) => {
    if (!sec || sec <= 0) return '0s';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m === 0) return `${s}s`;
    return `${m}m ${s}s`;
  };

  const formatCallTimestamp = (ms: number) => {
    if (!ms || ms <= 0) return 'Time pending';
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) return 'Time pending';

    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const timeStr = date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (isToday) {
      return `Today · ${timeStr}`;
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    if (isYesterday) {
      return `Yesterday · ${timeStr}`;
    }

    return `${date.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
    })} · ${timeStr}`;
  };

  const buildDirectChatRoom = (
    chatId: string,
    peerUid: string
  ): ChatRoom => ({
    id: chatId,
    type: 'direct',
    title: '',
    avatarUrl: '',
    createdBy: uid,
    participantIds: [uid, peerUid].sort(),
    disappearingDurationSec: 0,
    loverMode: false,
    loverModeBy: '',
    loverModeMood: '',
    createdAt: null,
    updatedAt: null,
  });

  const handleCallFromSignal = async (
    callDoc: CallSession,
    callType: CallType
  ) => {
    if (!uid) return;
    setCallingBusy(true);
    try {
      let targetChat = chats.find((c) => c.id === callDoc.chatId);
      if (!targetChat && !callDoc.isGroup) {
        const peerUid =
          callDoc.participantIds.find((id) => id !== uid) || callDoc.callerId;
        targetChat = chats.find(
          (c) =>
            c.type === 'direct' &&
            c.participantIds.includes(peerUid) &&
            c.participantIds.includes(uid)
        );
        if (!targetChat) {
          const peer: PublicUser = usersMap[peerUid] || {
            uid: peerUid,
            displayName: callDoc.callerName,
            photoURL: callDoc.callerPhoto,
            readReceiptsEnabled: true,
          };
          try {
            const cid = await startDirectChat(peer);
            targetChat =
              chats.find((c) => c.id === cid) ||
              buildDirectChatRoom(cid, peerUid);
          } catch (err) {
            showNotice(
              err instanceof Error
                ? err.message
                : 'Accept a Request to Talk before messaging or calling.'
            );
            return;
          }
        }
      }

      if (!targetChat) {
        showNotice('Encrypted conversation is unavailable.');
        return;
      }

      const res = await startCall(targetChat, callType);
      if (!res.ok && res.reason) showNotice(res.reason);
    } finally {
      setCallingBusy(false);
    }
  };

  const handleCallDirectoryPerson = async (
    person: PublicUser,
    callType: CallType
  ) => {
    if (!uid) return;
    setCallingBusy(true);
    try {
      let targetChat = chats.find(
        (c) =>
          c.type === 'direct' &&
          c.participantIds.includes(person.uid) &&
          c.participantIds.includes(uid)
      );
      if (!targetChat) {
        const cid = await startDirectChat(person);
        targetChat =
          chats.find((c) => c.id === cid) ||
          buildDirectChatRoom(cid, person.uid);
      }
      const res = await startCall(targetChat, callType);
      if (!res.ok && res.reason) showNotice(res.reason);
    } finally {
      setCallingBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-slate-900 dark:text-slate-100">
      {/* Floating Cipher Glass Capsule Header */}
      <div className="px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-1 z-20 shrink-0">
        <header className="cipher-glass-bar cipher-glass-refraction rounded-[26px] px-4 py-2.5 border">
          <div className="flex items-center justify-between h-11">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/18 border border-emerald-400/35 flex items-center justify-center text-emerald-500 dark:text-emerald-300 shadow-inner">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight">
                  Signals
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {calls.length} logged
              </span>
            </div>
          </div>

          {/* Search Signals or Directory */}
          <div className="pt-1.5 pb-0.5 space-y-2">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none z-10" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  filter === 'admin_directory'
                    ? 'Search logged-in @usernames...'
                    : 'Search signals by @username or group...'
                }
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="w-full h-10 pl-10 pr-9 rounded-2xl cipher-glass-surface text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Tilted-Surface Water-Drop Filter Bar */}
            <WaterDropSegmented<SignalFilter>
              ariaLabel="Filter signals"
              layout="row"
              size="sm"
              value={filter}
              onChange={(id) => setFilter(id)}
              options={[
                { id: 'all', label: `All (${calls.length})` },
                {
                  id: 'missed',
                  label: missedCount > 0 ? `Missed (${missedCount})` : 'Missed',
                  tone: missedCount > 0 ? 'rose' : 'emerald',
                },
                { id: 'incoming', label: 'Incoming' },
                { id: 'outgoing', label: 'Outgoing' },
                ...(isMasterAdmin
                  ? [
                      {
                        id: 'admin_directory' as SignalFilter,
                        tone: 'cyan' as const,
                        label: (
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-300" />
                            <span>Master Directory ({allUsers.length})</span>
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </header>
      </div>

      {/* Main Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2 pb-[calc(env(safe-area-inset-bottom,0px)+100px)] lg:pb-6 space-y-2.5 max-w-3xl w-full mx-auto">
        {timedNotice && (
          <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-600 dark:text-emerald-300">
            {timedNotice}
          </div>
        )}

        {/* EXCLUSIVE MASTER USER REGISTRY FOR sssavikshan@gmail.com */}
        {isMasterAdmin && filter === 'admin_directory' ? (
          <div key="signals-admin-dir" className="cipher-panel-enter space-y-3 pt-1">
            <div className="rounded-[26px] p-4.5 cipher-glass-surface cipher-glass-refraction space-y-2 border border-cyan-400/30">
              <div className="flex items-center gap-2 text-cyan-500 dark:text-cyan-400">
                <ShieldCheck className="w-5 h-5" />
                <h2 className="font-display text-sm font-bold">
                  Owner Registry Access · Logged In Users ({allUsers.length})
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                As the designated owner (<strong>{MASTER_ADMIN_EMAIL}</strong>), only you can see all usernames registered and logged in to CipherChat. Other users cannot see anyone unless a request or exact @username search occurs.
              </p>
            </div>

            {filteredAdminUsers.length === 0 ? (
              <div className="rounded-3xl p-6 text-center cipher-glass-surface text-xs text-slate-500 dark:text-slate-400">
                No logged-in usernames match your filter.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredAdminUsers.map((person) => {
                  const isMe = person.uid === uid;
                  return (
                    <div
                      key={person.uid}
                      className="p-3.5 rounded-[22px] cipher-glass-surface border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={formatHandle(person)}
                          photoURL={person.photoURL}
                          size="md"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold truncate">
                              {formatHandle(person)}
                            </p>
                            {isMe && (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-500 dark:text-emerald-400 text-[10px] font-bold">
                                You (Owner)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {person.displayName || 'CipherChat Member'} · Read receipts:{' '}
                            {person.readReceiptsEnabled ? 'On' : 'Off'}
                          </p>
                          {person.keyFingerprint && (
                            <p className="text-[10px] font-mono-tabular text-slate-400 truncate flex items-center gap-1">
                              <KeyRound className="w-3 h-3 text-cyan-400 shrink-0" />
                              <span>FP: {person.keyFingerprint.slice(0, 20)}...</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {!isMe && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={callingBusy}
                            onClick={() => handleCallDirectoryPerson(person, 'voice')}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/35 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            title="Voice Call"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </button>
                          <button
                            type="button"
                            disabled={callingBusy}
                            onClick={() => handleCallDirectoryPerson(person, 'video')}
                            className="min-h-[36px] px-3 rounded-xl bg-cyan-500/18 hover:bg-cyan-500/28 border border-cyan-400/35 text-cyan-600 dark:text-cyan-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            title="Video Call"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>Video</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const cid = await startDirectChat(person);
                              onOpenChat(cid);
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Cipher</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : filteredCalls.length === 0 ? (
          <div className="mt-8 rounded-3xl p-8 text-center cipher-glass-surface space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-500">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <p className="font-display text-base font-bold">
                {search.trim()
                  ? 'No Matching Signals'
                  : filter === 'missed'
                  ? 'No Missed Signals'
                  : filter === 'incoming'
                  ? 'No Incoming Signals'
                  : filter === 'outgoing'
                  ? 'No Outgoing Signals'
                  : 'No Signals Recorded Yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                Incoming, outgoing, and missed end-to-end encrypted voice and video calls are logged here with exact timestamps and duration.
              </p>
            </div>
          </div>
        ) : (
          filteredCalls.map((c) => {
            const isCaller = c.callerId === uid;
            const chat = chats.find((ch) => ch.id === c.chatId);
            const peerUid =
              c.participantIds.find((id) => id !== uid) || c.callerId;
            const peer = usersMap[peerUid];
            const displayTitle = c.isGroup
              ? chat?.title || 'Encrypted Group'
              : formatHandle(peer) || c.callerName || 'Member';
            const peerPhoto = c.isGroup
              ? chat?.avatarUrl
              : getEffectiveAvatarUrl(
                  peer || {
                    uid: peerUid,
                    photoURL: c.callerPhoto,
                    dpPrivacy: 'everyone',
                  },
                  uid,
                  acceptedContactIds,
                  myPrivateUser?.blockedUserIds
                );

            const isMissed = isMissedSignalForUser(c, uid);
            const isDeclined = c.status === 'declined';
            const isUnansweredOutgoing =
              isCaller &&
              (c.status === 'missed' ||
                c.status === 'busy' ||
                (c.status === 'ringing' && Boolean(c.endedAtMs)));

            const callTimestampMs = getCallTimestampMs(c);
            const timeLabel = formatCallTimestamp(callTimestampMs);
            const durationLabel =
              c.status === 'active'
                ? 'In progress'
                : c.status === 'ringing' && !c.endedAtMs
                ? 'Ringing'
                : isMissed
                ? c.status === 'busy'
                  ? 'Busy (Missed)'
                  : 'Missed'
                : isDeclined
                ? 'Declined'
                : isUnansweredOutgoing
                ? 'No answer'
                : formatDuration(c.durationSec);

            return (
              <div
                key={c.id}
                className="cipher-scroll-row p-3.5 rounded-[22px] cipher-glass-surface flex items-center justify-between gap-3 hover:brightness-[1.03]"
              >
                {/* Left: Avatar + Direction Badge + Name + Time Details */}
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar
                      name={displayTitle}
                      photoURL={peerPhoto}
                      size="md"
                    />
                    <div
                      className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 ${
                        isMissed
                          ? 'bg-rose-500 text-white'
                          : isCaller
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-emerald-500 text-slate-950'
                      }`}
                      title={
                        isMissed
                          ? 'Missed Signal'
                          : isCaller
                          ? 'Outgoing Signal'
                          : 'Incoming Signal'
                      }
                    >
                      {isMissed ? (
                        <PhoneMissed className="w-2.5 h-2.5" />
                      ) : isCaller ? (
                        <PhoneOutgoing className="w-2.5 h-2.5" />
                      ) : (
                        <PhoneIncoming className="w-2.5 h-2.5" />
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isMissed ? 'text-rose-500 dark:text-rose-300' : ''
                        }`}
                      >
                        {displayTitle}
                      </p>
                      {c.isGroup && (
                        <span className="px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-[10px] font-medium text-slate-500 dark:text-slate-300">
                          Group ({c.participantIds.length})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        {c.callType === 'video' ? (
                          <Video className="w-3 h-3 text-cyan-500 dark:text-cyan-400" />
                        ) : (
                          <Phone className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                        )}
                        <span className="capitalize">{c.callType}</span>
                      </span>
                      <span>·</span>
                      <span
                        className={`font-mono-tabular font-medium ${
                          isMissed
                            ? 'text-rose-500 dark:text-rose-300'
                            : isDeclined
                            ? 'text-amber-500 dark:text-amber-300'
                            : ''
                        }`}
                      >
                        {durationLabel}
                      </span>
                      <span>·</span>
                      <span className="font-mono-tabular text-[11px] truncate">
                        {timeLabel}
                      </span>
                    </div>

                    {c.callProvider === 'secure_room' && (
                      <p className="text-[10px] text-cyan-500 dark:text-cyan-400 font-semibold flex items-center gap-1">
                        <Radio className="w-2.5 h-2.5" />
                        <span>Cloud Bridge Transmission</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Right Action: Quick Call-back (Voice / Video) & Open Cipher */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={callingBusy}
                    onClick={() => handleCallFromSignal(c, 'voice')}
                    className="cipher-press min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-600 dark:text-emerald-300 cursor-pointer"
                    title={`Voice Call ${displayTitle}`}
                    aria-label={`Voice Call ${displayTitle}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={callingBusy}
                    onClick={() => handleCallFromSignal(c, 'video')}
                    className="cipher-press min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-600 dark:text-cyan-300 cursor-pointer"
                    title={`Video Call ${displayTitle}`}
                    aria-label={`Video Call ${displayTitle}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>

                  {c.chatId && (
                    <button
                      type="button"
                      onClick={() => onOpenChat(c.chatId)}
                      className="cipher-press min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 cursor-pointer"
                      title={`Open cipher with ${displayTitle}`}
                      aria-label={`Open cipher with ${displayTitle}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
