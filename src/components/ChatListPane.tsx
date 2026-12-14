import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
  Lock,
  Plus,
  Heart,
  Users,
  MessageSquarePlus,
  Send,
  Check,
  X,
  Ban,
  Shield,
  Unlock,
  KeyRound,
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import { useCipher, useRegisterModal } from '../context/CipherContext';
import {
  VAULT_PIN_MAX_LENGTH,
  VAULT_PIN_MIN_LENGTH,
  decryptPayload,
} from '../lib/crypto';
import { formatShortTime } from '../lib/media';
import { resolveUserPulse } from '../lib/presence';
import {
  formatHandle,
  getEffectiveAvatarUrl,
  sanitizeUsernameInput,
} from '../lib/usernames';
import { DECOY_PREVIEWS, isDecoyChatId } from '../lib/decoy';
import { ChatFilter, ChatRoom, PublicUser } from '../types/cipher';
import { Avatar } from './Avatar';
import { LoverInviteCard } from './LoverModeUI';
import { MessageStatusTicks } from './MessageStatusTicks';
import { WaterDropSegmented } from './WaterDropSegmented';

interface ChatListPaneProps {
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
}

export const ChatListPane: React.FC<ChatListPaneProps> = ({
  activeChatId,
  onSelectChat,
}) => {
  const {
    firebaseUser,
    isMasterAdmin,
    isDecoyActive,
    myPublicUser,
    myPrivateUser,
    usersMap,
    allUsers,
    acceptedContactIds,
    chats,
    unreadChatIds,
    incomingRequests,
    outgoingRequests,
    blockRequestsIncoming,
    blockRequestsOutgoing,
    respondToBlockRequest,
    loverPairs,
    respondToLoverInvite,
    theme,
    themeJson,
    latestOutgoingStatusByChatId,
    hasVaultAuthConfigured,
    getChatAesKey,
    isChatSealed,
    isChatUnlockedInSession,
    openSealedChatUnlock,
    toggleSealChat,
    togglePinChat,
    toggleArchiveChat,
    setupVaultPin,
    toggleLoverMode,
    lockVaultNow,
    createGroupChat,
    sendTalkRequest,
    respondToTalkRequest,
    searchUsersByUsername,
    incomingSosAlerts,
    dismissSosAlert,
    lookupRateLimitedUntilMs,
    dailyTalkRequestsRemaining,
  } = useCipher();

  const uid = firebaseUser?.uid || '';
  const contactNicknames = myPrivateUser?.contactNicknames;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [sealedUnlockedView, setSealedUnlockedView] = useState(false);
  const [requestsSubTab, setRequestsSubTab] = useState<'talk' | 'blocked'>('talk');
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !inEditable)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        if (search) setSearch('');
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [search]);

  // Long-press context sheet for a chat row & discreet Ciphers header trigger for Sealed Vault
  const [contextChat, setContextChat] = useState<ChatRoom | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const headerHoldTimerRef = useRef<number | null>(null);

  // Quick 6-12 digit PIN prompt when sealing a chat before a Vault PIN exists
  const [pinSetupChatId, setPinSetupChatId] = useState<string | null>(null);
  const [quickPin, setQuickPin] = useState('');
  const [quickPinErr, setQuickPinErr] = useState('');

  // Compose / New Group / Request to Talk modal
  const [composeMode, setComposeMode] = useState<
    null | 'group' | 'request'
  >(null);
  const [composeSearch, setComposeSearch] = useState('');
  const [composeResults, setComposeResults] = useState<PublicUser[]>([]);
  const [composeSearching, setComposeSearching] = useState(false);
  const [composeError, setComposeError] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [pickedMemberProfiles, setPickedMemberProfiles] = useState<
    Record<string, PublicUser>
  >({});
  const [requestTarget, setRequestTarget] = useState<PublicUser | null>(null);
  const [requestNote, setRequestNote] = useState('');
  const [composeBusy, setComposeBusy] = useState(false);

  useRegisterModal(
    Boolean(contextChat) || Boolean(pinSetupChatId) || Boolean(composeMode)
  );

  // Manual @username search inside New Conversation modal (never leaks full directory)
  useEffect(() => {
    if (!composeMode) {
      setComposeSearch('');
      setComposeResults([]);
      setComposeSearching(false);
      return;
    }
    const clean = sanitizeUsernameInput(composeSearch);
    if (!clean) {
      setComposeResults([]);
      setComposeSearching(false);
      return;
    }
    let cancelled = false;
    setComposeSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchUsersByUsername(clean);
        if (!cancelled) setComposeResults(res);
      } finally {
        if (!cancelled) setComposeSearching(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [composeMode, composeSearch, searchUsersByUsername]);

  // Decrypt sidebar previews concurrently with local cipher cache for unsealed chats
  useEffect(() => {
    let cancelled = false;
    async function decodePreviews() {
      const entries = await Promise.all(
        chats.map(async (chat): Promise<[string, string] | null> => {
          if (isDecoyChatId(chat.id)) {
            return [chat.id, DECOY_PREVIEWS[chat.id] || 'Encrypted guest chat'];
          }
          if (isChatSealed(chat.id)) return null;
          if (chat.lastMessageVanished) {
            return [chat.id, '✦ This message vanished'];
          }
          if (!chat.lastMessagePreviewCipher || !chat.lastMessageIv) {
            return [chat.id, 'Encrypted thread ready'];
          }
          const cacheKey = `${chat.id}:${chat.lastMessagePreviewCipher.slice(0, 24)}:${chat.lastMessageIv}`;
          const cached = previewCacheRef.current.get(cacheKey);
          if (cached !== undefined) {
            return [chat.id, cached];
          }
          try {
            const key = await getChatAesKey(chat);
            if (!key) {
              return [chat.id, 'Encrypted message'];
            }
            const plain = await decryptPayload(
              key,
              chat.lastMessagePreviewCipher,
              chat.lastMessageIv
            );
            previewCacheRef.current.set(cacheKey, plain);
            return [chat.id, plain];
          } catch {
            return [chat.id, 'Encrypted message'];
          }
        })
      );

      if (!cancelled) {
        const next: Record<string, string> = {};
        for (const item of entries) {
          if (item) next[item[0]] = item[1];
        }
        setPreviews((prev) => {
          const prevKeys = Object.keys(prev);
          const nextKeys = Object.keys(next);
          if (prevKeys.length === nextKeys.length) {
            let identical = true;
            for (const k of nextKeys) {
              if (prev[k] !== next[k]) {
                identical = false;
                break;
              }
            }
            if (identical) return prev;
          }
          return next;
        });
      }
    }
    decodePreviews();
    return () => {
      cancelled = true;
    };
  }, [chats, getChatAesKey, isChatSealed]);

  const pendingIncoming = useMemo(
    () => incomingRequests.filter((r) => r.status === 'pending'),
    [incomingRequests]
  );

  const pendingOutgoing = useMemo(
    () => outgoingRequests.filter((r) => r.status === 'pending'),
    [outgoingRequests]
  );

  const unreadBlockedReqCount = useMemo(
    () => blockRequestsIncoming.filter((r) => r.status === 'pending').length,
    [blockRequestsIncoming]
  );

  const pendingLoverInvites = useMemo(
    () =>
      loverPairs.filter(
        (p) => p.status === 'pending' && p.initiator_id !== uid
      ),
    [loverPairs, uid]
  );

  const blockedSet = useMemo(
    () => new Set(myPrivateUser?.blockedUserIds || []),
    [myPrivateUser?.blockedUserIds]
  );

  const getChatMeta = (chat: ChatRoom) => {
    const sealed = isChatSealed(chat.id);
    if (sealed) {
      return {
        title: 'Sealed Chat',
        photo: undefined,
        preview: 'Protected with Vault Lock',
        sealed: true,
        peer: undefined as PublicUser | undefined,
      };
    }
    if (chat.type === 'group') {
      return {
        title: chat.title || 'Encrypted Group',
        photo: chat.avatarUrl,
        preview: previews[chat.id] || 'Encrypted group thread',
        sealed: false,
        peer: undefined as PublicUser | undefined,
      };
    }
    const peerUid = chat.participantIds.find((id) => id !== uid) || uid;
    const peer = usersMap[peerUid];
    return {
      title: formatHandle(peer, contactNicknames),
      photo: getEffectiveAvatarUrl(
        peer,
        uid,
        acceptedContactIds,
        myPrivateUser?.blockedUserIds
      ),
      preview: previews[chat.id] || 'Encrypted thread ready',
      sealed: false,
      peer,
    };
  };

  const chatMetaById = useMemo(() => {
    const map: Record<
      string,
      {
        title: string;
        photo?: string;
        preview: string;
        sealed: boolean;
        peer: PublicUser | undefined;
      }
    > = {};
    for (const chat of chats) {
      map[chat.id] = getChatMeta(chat);
    }
    return map;
  }, [
    chats,
    previews,
    isChatSealed,
    usersMap,
    uid,
    acceptedContactIds,
    myPrivateUser?.blockedUserIds,
    contactNicknames,
  ]);

  const pinnedIds = useMemo(
    () => new Set(myPrivateUser?.pinnedChatIds || []),
    [myPrivateUser?.pinnedChatIds]
  );
  const archivedIds = useMemo(
    () => new Set(myPrivateUser?.archivedChatIds || []),
    [myPrivateUser?.archivedChatIds]
  );

  // Discreet @sealed search trigger — never leaves a visible "Sealed" tab on screen
  useEffect(() => {
    if (search.trim().toLowerCase() === '@sealed') {
      setSearch('');
      setSealedUnlockedView(true);
      setFilter('sealed');
    }
  }, [search]);

  const filteredChats = useMemo(() => {
    if (filter === 'sealed' && isDecoyActive) {
      return [];
    }
    const trimmedSearch = search.trim().toLowerCase();
    const matches = chats.filter((chat) => {
      const sealed = isChatSealed(chat.id);
      const isArchived = archivedIds.has(chat.id);
      if (filter === 'sealed') {
        if (!sealed) return false;
      } else {
        // Hide sealed chats completely from standard tabs (All, Unread, Groups, Archived)
        if (sealed) return false;
      }
      if (filter === 'archived') {
        if (!isArchived) return false;
      } else if (filter !== 'sealed') {
        if (isArchived) return false;
      }
      if (filter === 'unread' && (!unreadChatIds.has(chat.id) || sealed))
        return false;
      if (filter === 'groups' && (chat.type !== 'group' || sealed)) return false;
      if (filter === 'requests') return false;

      if (trimmedSearch) {
        const meta = chatMetaById[chat.id] || getChatMeta(chat);
        if (
          !meta.title.toLowerCase().includes(trimmedSearch) &&
          !meta.preview.toLowerCase().includes(trimmedSearch)
        ) {
          return false;
        }
      }
      return true;
    });
    return [...matches].sort((a, b) => {
      const aPinned = pinnedIds.has(a.id) ? 1 : 0;
      const bPinned = pinnedIds.has(b.id) ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [
    chats,
    filter,
    search,
    chatMetaById,
    isChatSealed,
    isDecoyActive,
    unreadChatIds,
    archivedIds,
    pinnedIds,
  ]);

  const handleOpenChat = (chat: ChatRoom) => {
    if (isChatSealed(chat.id) && !isChatUnlockedInSession(chat.id)) {
      openSealedChatUnlock(chat.id);
      return;
    }
    onSelectChat(chat.id);
  };

  const handleSealAction = async (chatId: string) => {
    const currentlySealed = isChatSealed(chatId);
    if (!currentlySealed && !hasVaultAuthConfigured) {
      setContextChat(null);
      setQuickPin('');
      setQuickPinErr('');
      setPinSetupChatId(chatId);
      return;
    }
    await toggleSealChat(chatId);
    setContextChat(null);
  };

  const handleQuickPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !/^\d+$/.test(quickPin) ||
      quickPin.length < VAULT_PIN_MIN_LENGTH ||
      quickPin.length > VAULT_PIN_MAX_LENGTH
    ) {
      setQuickPinErr(
        `Enter ${VAULT_PIN_MIN_LENGTH}–${VAULT_PIN_MAX_LENGTH} numeric digits.`
      );
      return;
    }
    try {
      await setupVaultPin(quickPin);
      if (pinSetupChatId) {
        await toggleSealChat(pinSetupChatId);
      }
      setPinSetupChatId(null);
      setQuickPin('');
    } catch (err) {
      setQuickPinErr(
        err instanceof Error ? err.message : 'Unable to save Vault PIN.'
      );
    }
  };

  const handleRowPointerDown = (chat: ChatRoom) => {
    longPressTimerRef.current = window.setTimeout(() => {
      setContextChat(chat);
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // For regular users, only expose accepted contacts (for Groups) or admin directory (for Master Admin) when not searching
  const acceptedContactList = useMemo(() => {
    const list: PublicUser[] = [];
    acceptedContactIds.forEach((cid) => {
      if (cid !== uid && !blockedSet.has(cid)) {
        const u = usersMap[cid];
        if (u) list.push(u);
      }
    });
    return list.sort((a, b) =>
      (a.username || a.displayName || '').localeCompare(
        b.username || b.displayName || ''
      )
    );
  }, [acceptedContactIds, uid, blockedSet, usersMap]);

  const composeCandidates = useMemo(() => {
    const clean = sanitizeUsernameInput(composeSearch);
    if (clean) {
      return composeResults.filter(
        (u) => u.uid !== uid && !blockedSet.has(u.uid)
      );
    }
    if (isMasterAdmin) {
      return allUsers.filter((u) => u.uid !== uid && !blockedSet.has(u.uid));
    }
    if (composeMode === 'group') {
      return acceptedContactList;
    }
    return [];
  }, [
    composeSearch,
    composeResults,
    isMasterAdmin,
    allUsers,
    composeMode,
    acceptedContactList,
    uid,
    blockedSet,
  ]);

  const handleCreateGroup = async () => {
    if (selectedMembers.length === 0) return;
    setComposeBusy(true);
    try {
      const members = selectedMembers
        .map(
          (id) =>
            pickedMemberProfiles[id] ||
            usersMap[id] ||
            composeCandidates.find((u) => u.uid === id)
        )
        .filter((u): u is PublicUser => Boolean(u));
      const newChatId = await createGroupChat(
        groupTitle || 'Cipher Group',
        members
      );
      setComposeMode(null);
      setGroupTitle('');
      setSelectedMembers([]);
      setPickedMemberProfiles({});
      onSelectChat(newChatId);
    } finally {
      setComposeBusy(false);
    }
  };

  const handleSendRequest = async () => {
    if (!requestTarget) return;
    setComposeBusy(true);
    setComposeError('');
    try {
      await sendTalkRequest(requestTarget, requestNote);
      setRequestTarget(null);
      setRequestNote('');
      setComposeMode(null);
      setFilter('requests');
    } catch (err) {
      setComposeError(
        err instanceof Error
          ? err.message
          : 'Unable to send Request to Talk.'
      );
    } finally {
      setComposeBusy(false);
    }
  };

  const homeTheme = themeJson.home;
  const totalReqBadge = pendingIncoming.length + unreadBlockedReqCount;

  return (
    <div className="relative flex flex-col h-full bg-transparent border-r border-black/5 dark:border-white/10">
      {/* Cipher Glass Floating Header Capsule */}
      <div className="px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-1 z-20 shrink-0">
        <header
          style={{
            backgroundColor: homeTheme.header_color || undefined,
          }}
          className="cipher-glass-bar cipher-glass-refraction rounded-[26px] px-3.5 py-2.5 border"
        >
          <div className="flex items-center justify-between h-11">
            <div
              className="flex items-center gap-2.5 select-none cursor-pointer"
              onPointerDown={() => {
                headerHoldTimerRef.current = window.setTimeout(() => {
                  setSealedUnlockedView(true);
                  setFilter('sealed');
                }, 600);
              }}
              onPointerUp={() => {
                if (headerHoldTimerRef.current) {
                  clearTimeout(headerHoldTimerRef.current);
                  headerHoldTimerRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (headerHoldTimerRef.current) {
                  clearTimeout(headerHoldTimerRef.current);
                  headerHoldTimerRef.current = null;
                }
              }}
              title="Ciphers"
            >
              <h1 className="font-display text-xl font-bold tracking-tight">
                {filter === 'sealed' && sealedUnlockedView ? 'Sealed Vault' : 'Ciphers'}
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              {filter === 'sealed' && sealedUnlockedView && (
                <button
                  type="button"
                  onClick={() => {
                    setSealedUnlockedView(false);
                    setFilter('all');
                  }}
                  className="min-h-[34px] px-2.5 rounded-xl bg-black/8 dark:bg-white/10 text-[11px] font-semibold cursor-pointer"
                >
                  Exit Vault
                </button>
              )}
              {myPrivateUser?.appLockEnabled && (
                <button
                  type="button"
                  onClick={lockVaultNow}
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Lock Vault Now"
                  title="Lock Vault"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
              {!isDecoyActive && (
                <button
                  type="button"
                  onClick={() => {
                    setComposeError('');
                    setComposeMode('request');
                  }}
                  className="cipher-glass-surface cipher-glass-refraction cipher-press min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-300 cursor-pointer"
                  aria-label="Request to Talk"
                  title="Request to Talk"
                >
                  <Plus className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Search Input */}
          <div className="pt-1 pb-0.5">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none z-10" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search encrypted ciphers..."
                className="w-full h-10 pl-10 pr-9 rounded-2xl cipher-glass-surface text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer cipher-press"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Tilted-Surface Liquid Water-Drop Filter Tabs (Sealed Vault intentionally hidden unless unlocked) */}
            <WaterDropSegmented<ChatFilter>
              ariaLabel="Filter chats"
              layout="row"
              size="sm"
              className="mt-2.5"
              value={filter}
              onChange={(tabId) => {
                setSealedUnlockedView(false);
                setFilter(tabId);
                if (
                  tabId === 'requests' &&
                  unreadBlockedReqCount > 0 &&
                  pendingIncoming.length === 0
                ) {
                  setRequestsSubTab('blocked');
                }
              }}
              options={[
                { id: 'all', label: 'All' },
                {
                  id: 'unread',
                  label:
                    unreadChatIds.size > 0
                      ? `Unread (${unreadChatIds.size})`
                      : 'Unread',
                },
                { id: 'groups', label: 'Groups' },
                {
                  id: 'requests',
                  label:
                    totalReqBadge > 0
                      ? `Requests (${totalReqBadge})`
                      : 'Requests',
                },
                ...(archivedIds.size > 0
                  ? [
                      {
                        id: 'archived' as ChatFilter,
                        label: `Archived (${archivedIds.size})`,
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </header>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2 pb-[calc(env(safe-area-inset-bottom,0px)+100px)] lg:pb-6 space-y-2">
        {/* Urgent Cipher SOS Alerts from Contacts Who Listed You as Trusted Contact */}
        {!isDecoyActive &&
          incomingSosAlerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-3xl p-4 bg-rose-600/20 border border-rose-400/50 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-rose-400 uppercase tracking-wider">
                    Cipher SOS Emergency Alert
                  </p>
                  <p className="text-sm font-semibold mt-0.5">
                    {alert.fromHandle} triggered an emergency block &amp; freeze
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Involving {alert.offenderHandle} · Check in with your trusted contact safely.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissSosAlert(alert.id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}

        {/* Incoming Mutual Lover Mode Invites */}
        {filter !== 'requests' &&
          pendingLoverInvites.map((pair) => {
            const partnerUid =
              pair.user1_id === uid ? pair.user2_id : pair.user1_id;
            const partner = usersMap[partnerUid];
            const directChat = chats.find(
              (c) =>
                c.type === 'direct' &&
                c.participantIds.includes(partnerUid) &&
                c.participantIds.includes(uid)
            );
            return (
              <LoverInviteCard
                key={pair.id}
                pair={pair}
                currentUid={uid}
                peerHandle={formatHandle(partner)}
                onAccept={() =>
                  respondToLoverInvite(pair.id, directChat?.id || '', true)
                }
                onDecline={() =>
                  respondToLoverInvite(pair.id, directChat?.id || '', false)
                }
              />
            );
          })}

        {filter === 'requests' ? (
          <div key="filter-requests" className="cipher-panel-enter space-y-4 pt-1">
            {/* Sub-tabs: Talk Requests vs Blocked Requests */}
            <WaterDropSegmented<'talk' | 'blocked'>
              ariaLabel="Request category"
              layout="grid-2"
              size="sm"
              value={requestsSubTab}
              onChange={(sub) => setRequestsSubTab(sub)}
              options={[
                { id: 'talk', label: `Talk Requests (${pendingIncoming.length})`, tone: 'emerald' },
                {
                  id: 'blocked',
                  label: `Blocked Requests${unreadBlockedReqCount > 0 ? ` (${unreadBlockedReqCount})` : ''}`,
                  tone: 'amber',
                },
              ]}
            />

            {requestsSubTab === 'blocked' ? (
              <div key="subtab-blocked" className="cipher-panel-enter space-y-3">
                <div>
                  <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-2">
                    Quiet Second-Chance Inbox ({blockRequestsIncoming.length})
                  </h2>
                  {blockRequestsIncoming.length === 0 ? (
                    <div className="rounded-3xl p-6 text-center cipher-glass-surface">
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        No blocked contact request messages
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {blockRequestsIncoming.map((req) => {
                        const sender = usersMap[req.blocked_id];
                        const senderHandle =
                          formatHandle(sender) ||
                          (req.fromUsername ? `@${req.fromUsername}` : 'User');
                        return (
                          <div
                            key={req.id}
                            className="rounded-3xl p-4 cipher-glass-surface space-y-3 border border-amber-400/20"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                <Avatar
                                  name={senderHandle}
                                  photoURL={req.fromPhoto || sender?.photoURL}
                                  size="md"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold truncate">
                                    {senderHandle}
                                  </p>
                                  <p className="text-[11px] text-amber-400 font-semibold">
                                    Request {req.request_number}/5 · {req.status === 'pending' ? 'Unread' : req.status === 'read' ? 'Read & Kept Blocked' : 'Unblocked'}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <p className="text-xs text-slate-700 dark:text-slate-200 bg-black/5 dark:bg-white/6 rounded-2xl px-3.5 py-2.5 whitespace-pre-wrap">
                              {req.message}
                            </p>

                            {req.status !== 'unblocked' && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const cid = await respondToBlockRequest(
                                      req,
                                      'unblock_reply'
                                    );
                                    if (cid) {
                                      setFilter('all');
                                      onSelectChat(cid);
                                    }
                                  }}
                                  className="min-h-[38px] px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
                                >
                                  Unblock &amp; Reply
                                </button>
                                {req.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      respondToBlockRequest(req, 'read_keep')
                                    }
                                    className="min-h-[38px] px-2.5 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 text-xs font-medium cursor-pointer"
                                  >
                                    Read &amp; Keep Blocked
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    respondToBlockRequest(
                                      req,
                                      'block_requests_too'
                                    )
                                  }
                                  className="min-h-[38px] px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-xs font-semibold cursor-pointer"
                                >
                                  Block Requests Too
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {blockRequestsOutgoing.length > 0 && (
                  <div>
                    <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-2">
                      Your Sent Second-Chance Requests ({blockRequestsOutgoing.length})
                    </h2>
                    <div className="space-y-2">
                      {blockRequestsOutgoing.map((req) => (
                        <div
                          key={req.id}
                          className="rounded-2xl p-3 cipher-glass-surface text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              To {formatHandle(usersMap[req.blocker_id])} · Request {req.request_number}/5
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {req.message}
                            </p>
                          </div>
                          <span className="px-2 py-1 rounded-lg bg-white/10 text-[10px] font-semibold capitalize shrink-0">
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
            <>
            <div>
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-2">
                Incoming Requests to Talk ({pendingIncoming.length})
              </h2>
              {pendingIncoming.length === 0 ? (
                <div className="rounded-3xl p-6 text-center cipher-glass-surface">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No pending talk requests
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingIncoming.map((req) => {
                    const senderUser = usersMap[req.fromUid];
                    const sharedGroupsCount = chats.filter(
                      (c) =>
                        c.type === 'group' &&
                        c.participantIds.includes(req.fromUid)
                    ).length;
                    const accountDays = senderUser?.createdAtMs
                      ? Math.max(
                          0,
                          Math.floor(
                            (Date.now() - senderUser.createdAtMs) / 86400000
                          )
                        )
                      : null;
                    const senderHandle =
                      formatHandle(senderUser, contactNicknames) || req.fromName;

                    return (
                      <div
                        key={req.id}
                        className="rounded-3xl p-4 cipher-glass-surface space-y-3 border border-emerald-400/20"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              name={senderHandle}
                              photoURL={getEffectiveAvatarUrl(
                                senderUser || {
                                  uid: req.fromUid,
                                  photoURL: req.fromPhoto,
                                  dpPrivacy: 'everyone',
                                },
                                uid,
                                acceptedContactIds,
                                myPrivateUser?.blockedUserIds
                              )}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold truncate">
                                {senderHandle}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Stranger Request · 1 intro message limit until accepted
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Trust Card Signals */}
                        <div className="rounded-2xl p-3 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/8 grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-500 dark:text-slate-400">
                              Shared Groups:{' '}
                            </span>
                            <strong className="text-slate-800 dark:text-slate-200">
                              {sharedGroupsCount}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500 dark:text-slate-400">
                              Account Age:{' '}
                            </span>
                            <strong className="text-slate-800 dark:text-slate-200">
                              {accountDays !== null ? `${accountDays}d` : 'New'}
                            </strong>
                          </div>
                          <div className="col-span-2 truncate font-mono-tabular">
                            <span className="text-slate-500 dark:text-slate-400 font-sans">
                              Key ID:{' '}
                            </span>
                            {senderUser?.keyFingerprint
                              ? `${senderUser.keyFingerprint.slice(0, 18)}...`
                              : 'Pending key exchange'}
                          </div>
                          {senderUser?.loginLocation?.label && (
                            <div className="col-span-2 truncate">
                              <span className="text-slate-500 dark:text-slate-400">
                                Region:{' '}
                              </span>
                              <strong>{senderUser.loginLocation.label}</strong>
                            </div>
                          )}
                        </div>

                        {req.introNote && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 bg-black/5 dark:bg-white/5 rounded-xl px-3 py-2">
                            “{req.introNote}”
                          </p>
                        )}
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const cid = await respondToTalkRequest(
                                req,
                                'accepted'
                              );
                              if (cid) {
                                setFilter('all');
                                onSelectChat(cid);
                              }
                            }}
                            className="min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToTalkRequest(req, 'declined')}
                            className="min-h-[40px] rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToTalkRequest(req, 'blocked')}
                            className="min-h-[40px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 dark:text-rose-300 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Block
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {pendingOutgoing.length > 0 && (
              <div>
                <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-2">
                  Sent Requests ({pendingOutgoing.length})
                </h2>
                <div className="space-y-2">
                  {pendingOutgoing.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between rounded-2xl p-3.5 cipher-glass-surface"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={formatHandle(usersMap[req.toUid]) || req.toName}
                          photoURL={getEffectiveAvatarUrl(
                            usersMap[req.toUid] || {
                              uid: req.toUid,
                              photoURL: req.toPhoto,
                              dpPrivacy: 'everyone',
                            },
                            uid,
                            acceptedContactIds,
                            myPrivateUser?.blockedUserIds
                          )}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {formatHandle(usersMap[req.toUid]) || req.toName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Awaiting acceptance
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => respondToTalkRequest(req, 'declined')}
                        className="text-xs text-rose-400 hover:underline px-2 py-1 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            </>
            )}
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="mt-6 rounded-3xl p-6 text-center cipher-glass-surface">
            <MessageSquarePlus className="w-9 h-9 mx-auto text-emerald-500 mb-3 opacity-85" />
            <p className="font-display text-sm font-semibold">
              {filter === 'sealed'
                ? 'No Sealed Chats'
                : filter === 'archived'
                ? 'No Archived Chats'
                : filter === 'unread'
                ? 'All Caught Up'
                : 'No Conversations Yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              {filter === 'sealed'
                ? 'Long-press any chat and select "Seal This Chat" to hide it behind Vault Lock.'
                : filter === 'archived'
                ? 'Long-press any chat and select "Archive Chat" to tuck it away here.'
                : filter === 'unread'
                ? 'No unread encrypted messages right now.'
                : 'Start a direct thread, send a Request to Talk, or create an encrypted group.'}
            </p>
            {filter === 'all' && (
              <button
                type="button"
                onClick={() => setComposeMode('request')}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Send Request to Talk
              </button>
            )}
          </div>
        ) : (
          filteredChats.map((chat) => {
            const meta = chatMetaById[chat.id] || getChatMeta(chat);
            const peerPulse =
              !meta.sealed && meta.peer
                ? resolveUserPulse({
                    target: meta.peer,
                    myPublicUser,
                    viewerUid: uid,
                    acceptedContactIds,
                    blockedIds: myPrivateUser?.blockedUserIds,
                  })
                : null;
            const isSelected = activeChatId === chat.id;
            const isUnread = unreadChatIds.has(chat.id) && !meta.sealed;
            const isPinned = pinnedIds.has(chat.id);
            const timeLabel = formatShortTime(
              chat.lastMessageAt || chat.updatedAt
            );

            return (
              <div
                key={chat.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenChat(chat)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenChat(chat);
                  }
                }}
                onPointerDown={() => handleRowPointerDown(chat)}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelLongPress();
                  setContextChat(chat);
                }}
                className={`cipher-scroll-row group flex items-center gap-3 px-3.5 transition-transform duration-100 active:scale-[0.985] cursor-pointer select-none ${
                  homeTheme.list_style === 'compact'
                    ? 'py-2 rounded-2xl min-h-[54px]'
                    : homeTheme.list_style === 'cards'
                    ? 'py-3.5 rounded-3xl min-h-[74px] shadow-md'
                    : 'py-3 rounded-[22px] min-h-[68px]'
                } ${
                  isSelected
                    ? 'cipher-glass-lens'
                    : chat.loverMode && !meta.sealed
                    ? 'bg-rose-500/10 hover:bg-rose-500/16 border border-rose-400/25'
                    : 'cipher-glass-surface hover:brightness-105'
                }`}
              >
                {meta.sealed ? (
                  <div className="w-11 h-11 rounded-full bg-white/10 dark:bg-white/8 border border-white/20 flex items-center justify-center shrink-0 text-emerald-500">
                    <Lock className="w-5 h-5" />
                  </div>
                ) : homeTheme.dp_shape !== 'hide' ? (
                  <Avatar
                    name={meta.title}
                    photoURL={meta.photo}
                    size={homeTheme.list_style === 'compact' ? 'sm' : 'md'}
                    loverMode={chat.loverMode}
                    pulse={peerPulse?.status}
                    className={
                      homeTheme.dp_shape === 'square' ? '!rounded-2xl' : undefined
                    }
                  />
                ) : null}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-display text-sm truncate ${
                          isUnread ? 'font-bold' : 'font-semibold'
                        }`}
                      >
                        {meta.title}
                      </span>
                      {peerPulse?.status === 'live' && (
                        <span className="font-mono-tabular text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          · Live
                        </span>
                      )}
                      {chat.loverMode && !meta.sealed && (
                        <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isPinned && (
                        <Pin className="w-3 h-3 text-emerald-500 dark:text-emerald-400 shrink-0" />
                      )}
                      {homeTheme.show_time && (
                        <span className="font-mono-tabular text-[11px] text-slate-400">
                          {meta.sealed ? '' : timeLabel}
                        </span>
                      )}
                      {isUnread && (
                        <span
                          style={{
                            backgroundColor: homeTheme.unread_badge_color,
                          }}
                          className="w-2.5 h-2.5 rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.8),0_0_8px_rgba(16,185,129,0.45)]"
                        />
                      )}
                    </div>
                  </div>

                  {homeTheme.show_preview && (
                    <div
                      className={`text-xs mt-0.5 flex items-center gap-1.5 min-w-0 ${
                        meta.sealed
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : isUnread
                          ? 'text-slate-900 dark:text-slate-100 font-medium'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {!meta.sealed &&
                        chat.lastMessageSenderId === uid &&
                        !chat.lastMessageVanished && (
                          <MessageStatusTicks
                            status={
                              latestOutgoingStatusByChatId[chat.id] || 'sent'
                            }
                            tickStyle={themeJson.tick_style}
                            mode={theme}
                            compact
                          />
                        )}
                      <span className="truncate">{meta.preview}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Long-Press Chat Context Sheet (Level 2 Seal This Chat + Lover Mode) */}
      <AnimatePresence>
        {contextChat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setContextChat(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-3 sm:hidden" />
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1 mb-2">
                {isChatSealed(contextChat.id)
                  ? 'Sealed Chat Actions'
                  : getChatMeta(contextChat).title}
              </p>

              {!isDecoyActive && !isDecoyChatId(contextChat.id) && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await togglePinChat(contextChat.id);
                      setContextChat(null);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center gap-3 text-sm font-semibold cursor-pointer transition-colors"
                  >
                    {pinnedIds.has(contextChat.id) ? (
                      <>
                        <PinOff className="w-4 h-4 text-emerald-400" />
                        <span>Unpin Chat</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-4 h-4 text-emerald-400" />
                        <span>Pin Chat to Top</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await toggleArchiveChat(contextChat.id);
                      setContextChat(null);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center gap-3 text-sm font-semibold cursor-pointer transition-colors"
                  >
                    {archivedIds.has(contextChat.id) ? (
                      <>
                        <ArchiveRestore className="w-4 h-4 text-cyan-400" />
                        <span>Unarchive Chat</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-4 h-4 text-cyan-400" />
                        <span>Archive Chat</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSealAction(contextChat.id)}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center gap-3 text-sm font-semibold cursor-pointer transition-colors"
                  >
                    {isChatSealed(contextChat.id) ? (
                      <>
                        <Unlock className="w-4 h-4 text-emerald-400" />
                        <span>Unseal Chat</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-emerald-400" />
                        <span>Seal This Chat</span>
                      </>
                    )}
                  </button>

                  {contextChat.type === 'direct' && !isChatSealed(contextChat.id) && (
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleLoverMode(
                          contextChat.id,
                          !contextChat.loverMode
                        );
                        setContextChat(null);
                      }}
                      className="w-full min-h-[48px] px-4 rounded-2xl bg-rose-500/12 hover:bg-rose-500/20 flex items-center gap-3 text-sm font-semibold text-rose-500 dark:text-rose-300 cursor-pointer transition-colors"
                    >
                      <Heart className="w-4 h-4" />
                      <span>
                        {contextChat.loverMode
                          ? 'Disable Lover Mode'
                          : 'Enable Lover Mode'}
                      </span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => setContextChat(null)}
                className="w-full min-h-[44px] rounded-2xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
              >
                Cancel
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick PIN Setup Modal before Sealing First Chat */}
      <AnimatePresence>
        {pinSetupChatId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setPinSetupChatId(null)}
          >
            <motion.form
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onSubmit={handleQuickPinSubmit}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-emerald-400" />
                <h3 className="font-display text-base font-semibold">
                  Set Vault PIN (6–12 Digits)
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create a 6–12 digit local Vault PIN (salted scrypt) so you can unlock Sealed Chats without biometric hardware.
              </p>
              <input
                type="password"
                inputMode="numeric"
                maxLength={VAULT_PIN_MAX_LENGTH}
                value={quickPin}
                onChange={(e) => {
                  setQuickPin(
                    e.target.value.replace(/\D/g, '').slice(0, VAULT_PIN_MAX_LENGTH)
                  );
                  setQuickPinErr('');
                }}
                placeholder="6–12 digit PIN"
                autoFocus
                className="w-full h-11 px-4 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/15 font-mono-tabular text-center text-lg tracking-widest focus:outline-none"
              />
              {quickPinErr && (
                <p className="text-xs text-rose-400">{quickPinErr}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinSetupChatId(null)}
                  className="flex-1 min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-2xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Set PIN & Seal
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compose / New Chat / Request to Talk / Group Modal */}
      <AnimatePresence>
        {composeMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setComposeMode(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[85dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-3 sm:hidden" />

              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-lg font-semibold">
                  New Conversation
                </h3>
                <button
                  type="button"
                  onClick={() => setComposeMode(null)}
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <WaterDropSegmented<'request' | 'group'>
                ariaLabel="Conversation mode"
                layout="grid-2"
                size="sm"
                className="mb-4"
                value={composeMode || 'request'}
                onChange={(m) => {
                  setComposeMode(m);
                  setRequestTarget(null);
                }}
                options={[
                  { id: 'request', label: 'Request to Talk' },
                  { id: 'group', label: 'New Group' },
                ]}
              />

              {composeMode === 'group' && (
                <div className="mb-3">
                  <input
                    type="text"
                    value={groupTitle}
                    onChange={(e) => setGroupTitle(e.target.value)}
                    placeholder="Group title (e.g. Weekend Circle)"
                    className="w-full h-11 px-4 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              )}

              {!(composeMode === 'request' && requestTarget) && (
                <div className="mb-3 relative flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={composeSearch}
                    onChange={(e) => setComposeSearch(e.target.value)}
                    placeholder={
                      composeMode === 'request'
                        ? 'Search exact @username...'
                        : 'Search circles or @username...'
                    }
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full h-10 pl-10 pr-4 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              )}

              {composeMode === 'request' && requestTarget ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-black/5 dark:bg-white/6">
                    <Avatar
                      name={formatHandle(requestTarget, contactNicknames)}
                      photoURL={getEffectiveAvatarUrl(
                        requestTarget,
                        uid,
                        acceptedContactIds,
                        myPrivateUser?.blockedUserIds
                      )}
                      size="md"
                    />
                    <div>
                      <p className="text-sm font-semibold">
                        {formatHandle(requestTarget, contactNicknames)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        One-message limit until accepted · {dailyTalkRequestsRemaining}/5 new requests left today
                      </p>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={280}
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                    placeholder="Single intro message (you cannot send another until they accept)..."
                    className="w-full p-3.5 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  {composeError && (
                    <p className="text-xs text-rose-400 bg-rose-500/12 rounded-xl px-3 py-2">
                      {composeError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRequestTarget(null);
                        setComposeError('');
                      }}
                      className="flex-1 min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={composeBusy || dailyTalkRequestsRemaining <= 0}
                      onClick={handleSendRequest}
                      className="flex-1 min-h-[44px] rounded-2xl bg-emerald-500 disabled:opacity-45 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Request
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                  {lookupRateLimitedUntilMs &&
                    lookupRateLimitedUntilMs > Date.now() && (
                      <p className="text-xs text-amber-400 bg-amber-500/12 border border-amber-400/25 rounded-xl px-3 py-2">
                        Exact @username lookup rate-limited for ~
                        {Math.max(
                          1,
                          Math.ceil((lookupRateLimitedUntilMs - Date.now()) / 1000)
                        )}
                        s.
                      </p>
                    )}
                  {composeSearching ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Searching exact @username...
                    </div>
                  ) : composeCandidates.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                      <Shield className="w-7 h-7 mx-auto mb-1 opacity-60 text-emerald-400" />
                      {sanitizeUsernameInput(composeSearch) ? (
                        <p>
                          No matching member found for that exact @username.
                        </p>
                      ) : composeMode === 'request' ? (
                        <p>
                          Enter an exact <strong className="text-emerald-500">@username</strong> above to send a Request to Talk ({dailyTalkRequestsRemaining}/5 left today). Directory browsing is disabled.
                        </p>
                      ) : (
                        <p>
                          Add people in Circles first, or search an exact @username above to invite them into an encrypted group.
                        </p>
                      )}
                    </div>
                  ) : (
                    composeCandidates.map((person) => {
                      const isPicked = selectedMembers.includes(person.uid);
                      return (
                        <button
                          key={person.uid}
                          type="button"
                          onClick={() => {
                            if (composeMode === 'request') {
                              setRequestTarget(person);
                            } else {
                              setPickedMemberProfiles((prev) => ({
                                ...prev,
                                [person.uid]: person,
                              }));
                              setSelectedMembers((prev) =>
                                prev.includes(person.uid)
                                  ? prev.filter((id) => id !== person.uid)
                                  : [...prev, person.uid]
                              );
                            }
                          }}
                          className={`w-full flex items-center justify-between p-3 rounded-2xl transition-colors cursor-pointer text-left ${
                            isPicked
                              ? 'bg-emerald-500/18 border border-emerald-500/35'
                              : 'hover:bg-black/5 dark:hover:bg-white/8 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              name={formatHandle(person)}
                              photoURL={getEffectiveAvatarUrl(
                                person,
                                uid,
                                acceptedContactIds,
                                myPrivateUser?.blockedUserIds
                              )}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {formatHandle(person)}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {person.about || 'CipherChat Member'}
                              </p>
                            </div>
                          </div>
                          {composeMode === 'group' && (
                            <div
                              className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                                isPicked
                                  ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                  : 'border-slate-400/50'
                              }`}
                            >
                              {isPicked && <Check className="w-3 h-3" />}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {composeMode === 'group' && selectedMembers.length > 0 && (
                <button
                  type="button"
                  disabled={composeBusy}
                  onClick={handleCreateGroup}
                  className="cipher-water-btn cipher-press mt-3 w-full min-h-[46px] rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  Create Encrypted Group ({selectedMembers.length})
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
