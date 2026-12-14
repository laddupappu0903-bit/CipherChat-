import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Droplets,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Forward,
  Ghost,
  Heart,
  Hourglass,
  Image as ImageIcon,
  Info,
  Lock,
  Mic,
  MoreHorizontal,
  MoreVertical,
  Pause,
  Phone,
  Pin,
  Play,
  Radio,
  Reply,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLOCK_REQUEST_COOLDOWN_MS,
  LOVER_THIRTY_DAYS_MS,
  useCipher,
  useRegisterModal,
} from '../context/CipherContext';
import { decryptPayload, encryptPayload } from '../lib/crypto';
import {
  blobToDataUrl,
  formatShortTime,
  shieldImageBeforeShare,
  toEpochMs,
} from '../lib/media';
import {
  analyzeImageSafetyOnDevice,
  VeilGuardResult,
} from '../lib/safetyMedia';
import { formatHandle, getEffectiveAvatarUrl } from '../lib/usernames';
import {
  mergeChatTheme,
  resolveBubbleRadius,
  resolveWallpaperCss,
} from '../lib/theme';
import { getOutgoingMessageStatus } from '../lib/ticks';
import { resolveUserPulse } from '../lib/presence';
import {
  DECOY_MESSAGES,
  isDecoyChatId,
} from '../lib/decoy';
import {
  BubblePhysicsType,
  ChatRoom,
  DecryptedMessage,
  DecryptedPayload,
  EncryptedMessageDoc,
  GhostMode,
  PublicUser,
} from '../types/cipher';
import { Avatar } from './Avatar';
import { DewdropRevealCard } from './DewdropRevealCard';
import { FullscreenDpModal } from './FullscreenDpModal';
import { HandwritingText } from './HandwritingFontStudio';
import { MessageStatusTicks } from './MessageStatusTicks';
import { WaterDropSegmented } from './WaterDropSegmented';

const MessageTraceSheet = lazy(() =>
  import('./MessageTraceSheet').then((m) => ({
    default: m.MessageTraceSheet,
  }))
);
const ChatInfoSheet = lazy(() =>
  import('./ChatInfoSheet').then((m) => ({
    default: m.ChatInfoSheet,
  }))
);
import {
  LoverBlockedScreen,
  LoverInviteCard,
  LoverSafetyBanner,
  TakeABreathOverlay,
  formatMmSs,
} from './LoverModeUI';

interface ChatThreadPaneProps {
  chat: ChatRoom;
  onBackMobile: () => void;
}

const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏'];
const FIVE_MIN_MS = 5 * 60 * 1000;
const TWENTY_FOUR_H_MS = 24 * 60 * 60 * 1000;

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'Unlocking...';
  const totalSec = Math.ceil(msRemaining / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

const LiveCountdownText: React.FC<{
  targetMs: number;
  mode?: 'countdown' | 'mmss' | 'hhmm';
  prefix?: string;
}> = React.memo(({ targetMs, mode = 'countdown', prefix = '' }) => {
  const [remMs, setRemMs] = useState(() => Math.max(0, targetMs - Date.now()));

  useEffect(() => {
    setRemMs(Math.max(0, targetMs - Date.now()));
    const intervalMs = mode === 'hhmm' ? 15000 : 1000;
    const id = window.setInterval(() => {
      setRemMs(Math.max(0, targetMs - Date.now()));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [targetMs, mode]);

  if (mode === 'mmss') {
    return (
      <>
        {prefix}
        {formatMmSs(remMs)}
      </>
    );
  }
  if (mode === 'hhmm') {
    const h = Math.floor(remMs / 3600000);
    const m = Math.floor((remMs % 3600000) / 60000);
    return (
      <>
        {prefix}
        {`${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`}
      </>
    );
  }
  return (
    <>
      {prefix}
      {formatCountdown(remMs)}
    </>
  );
});

export const ChatThreadPane: React.FC<ChatThreadPaneProps> = ({
  chat,
  onBackMobile,
}) => {
  const {
    firebaseUser,
    myPublicUser,
    myPrivateUser,
    usersMap,
    upsertKnownUser,
    chats,
    acceptedContactIds,
    getChatAesKey,
    isChatSealed,
    markChatRead,
    theme,
    themeJson,
    chatThemes,
    setActiveThemeChatId,
    setChatLatestOutgoingStatus,
    getActiveBlockWith,
    sendBlockRequestMessage,
    getLoverPairWith,
    respondToLoverInvite,
    turnOffLoverMode,
    confirmLoverPairActive,
    saveLoverPrivateNote,
    startCall,
    cleanupExpiredGhostMessages,
    reportAndDeleteGhostMessage,
    toggleStarMessage,
    togglePinMessageInChat,
    forwardMessageToChat,
    isDecoyActive,
    veilGuardMode,
    encryptDirectRatchet,
    decryptDirectRatchet,
    isPeerKeyChanged,
    acceptPeerKeyChange,
    triggerCipherSos,
    clearExpiredLastPreview,
  } = useCipher();

  const uid = firebaseUser?.uid || '';
  const isDecoyThread = isDecoyActive || isDecoyChatId(chat.id);
  const [rawMessages, setRawMessages] = useState<EncryptedMessageDoc[]>([]);
  const [decryptedMessages, setDecryptedMessages] = useState<
    DecryptedMessage[]
  >([]);
  const [aesKey, setAesKey] = useState<CryptoKey | null>(null);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<DecryptedMessage | null>(null);
  const [actionNotice, setActionNotice] = useState('');
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');

  // Composer Special Modes: Time-Locked Capsule, One-Time Peek, Whisper Mask, Ghost Message
  const [capsuleDelayMs, setCapsuleDelayMs] = useState<number>(0);
  const [showCapsulePicker, setShowCapsulePicker] = useState(false);
  const [peekOnceMode, setPeekOnceMode] = useState(false);
  const [whisperMaskMode, setWhisperMaskMode] = useState(false);

  // Ghost Message State (1:1 non-Lover, non-MomentReply chats)
  const [ghostMode, setGhostMode] = useState<GhostMode | null>(null);
  const [ghostReplyTimeout, setGhostReplyTimeout] = useState<
    3600000 | 10800000 | 43200000
  >(10800000);
  const [showSendModeMenu, setShowSendModeMenu] = useState(false);
  const [revealedGhostIds, setRevealedGhostIds] = useState<Set<string>>(
    new Set()
  );
  const [reportTargetMsg, setReportTargetMsg] =
    useState<DecryptedMessage | null>(null);
  const [reportReason, setReportReason] = useState('');
  const sendLongPressTimerRef = useRef<number | null>(null);
  const lastScreenshotAlertRef = useRef<number>(0);

  // Second-Chance Request & Lover Mode Cooling State
  const [blockReqDraft, setBlockReqDraft] = useState('');
  const [sendingBlockReq, setSendingBlockReq] = useState(false);
  const [showBreathOverlay, setShowBreathOverlay] = useState(false);

  // Privacy Veil (manual header toggle + optional auto-blur on window unfocus + Dewdrop Peek)
  const [manualVeil, setManualVeil] = useState(false);
  const [veilDewdropMode, setVeilDewdropMode] = useState(false);
  const [windowBlurred, setWindowBlurred] = useState(false);
  const veilActive =
    manualVeil || (Boolean(myPrivateUser?.privacyVeilEnabled) && windowBlurred);

  // Revealed whispers, Veil Guard on-device inspection & SOS state
  const [revealedWhispers, setRevealedWhispers] = useState<Set<string>>(
    new Set()
  );
  const [veilResults, setVeilResults] = useState<Record<string, VeilGuardResult>>({});
  const [revealedVeilIds, setRevealedVeilIds] = useState<Set<string>>(new Set());
  const [sosBusy, setSosBusy] = useState(false);
  const veilScannedRef = useRef<Set<string>>(new Set());
  const clearedPreviewRef = useRef<string>('');
  const [peekingMsgId, setPeekingMsgId] = useState<string | null>(null);
  const peekBurnTimerRef = useRef<number | null>(null);

  // Live 1s clock tick when any timer (capsule, ghost, cooldown, block request) is active
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Inline Edit (5-min rule)
  const [editingMsg, setEditingMsg] = useState<DecryptedMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Context Menu, Vanish Choice Sheet, Trace Sheet, Info Sheet, Lightbox
  const [menuMessage, setMenuMessage] = useState<DecryptedMessage | null>(null);
  const [vanishTarget, setVanishTarget] = useState<DecryptedMessage | null>(
    null
  );
  const [traceTarget, setTraceTarget] = useState<DecryptedMessage | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showDpModal, setShowDpModal] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [specialsMenuOpen, setSpecialsMenuOpen] = useState(false);
  const specialsMenuRef = useRef<HTMLDivElement>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    setMoreMenuOpen(false);
    setSpecialsMenuOpen(false);
    setVeilDewdropMode(false);
  }, [chat.id]);

  useEffect(() => {
    if (!moreMenuOpen && !specialsMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        moreMenuOpen &&
        moreMenuRef.current &&
        !moreMenuRef.current.contains(target)
      ) {
        setMoreMenuOpen(false);
      }
      if (
        specialsMenuOpen &&
        specialsMenuRef.current &&
        !specialsMenuRef.current.contains(target)
      ) {
        setSpecialsMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setSpecialsMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen, specialsMenuOpen]);

  // Voice Note Recording & Playback
  const [recording, setRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);

  // Forward to Chat modal state
  const [forwardTargetMsg, setForwardTargetMsg] =
    useState<DecryptedMessage | null>(null);
  const [forwardQuery, setForwardQuery] = useState('');
  const [forwardBusyId, setForwardBusyId] = useState<string | null>(null);

  useRegisterModal(
    Boolean(
      showSendModeMenu ||
        showBreathOverlay ||
        menuMessage ||
        vanishTarget ||
        traceTarget ||
        showInfo ||
        lightboxUrl ||
        forwardTargetMsg
    )
  );
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Zero-rerender Swipe-to-Reply & Scroll-to-Bottom refs
  const longPressTimerRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ id: string; x: number; y: number } | null>(
    null
  );
  const swipeLockedIdRef = useRef<string | null>(null);
  const swipeOffsetRef = useRef<Record<string, number>>({});
  const swipeThresholdHitRef = useRef<Set<string>>(new Set());
  const swipeRowElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const swipeBadgeElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const starredIdSet = useMemo(
    () =>
      new Set(
        (myPrivateUser?.starredMessages || [])
          .filter((s) => s.chatId === chat.id)
          .map((s) => s.messageId)
      ),
    [myPrivateUser?.starredMessages, chat.id]
  );

  const applySwipeDom = useCallback((msgId: string, dx: number) => {
    const rowEl = swipeRowElsRef.current[msgId];
    const badgeEl = swipeBadgeElsRef.current[msgId];
    if (rowEl) {
      if (dx !== 0) {
        rowEl.style.transition = 'none';
        rowEl.style.transform = `translate3d(${dx}px, 0, 0)`;
      } else {
        rowEl.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
        rowEl.style.transform = 'translate3d(0, 0, 0)';
      }
    }
    if (badgeEl) {
      const abs = Math.abs(dx);
      if (abs > 10) {
        badgeEl.style.opacity = String(Math.min(1, abs / 44));
        badgeEl.style.left = dx > 0 ? '6px' : '';
        badgeEl.style.right = dx < 0 ? '6px' : '';
        badgeEl.style.transform =
          abs >= 44
            ? 'translateY(-50%) scale(1.12)'
            : 'translateY(-50%) scale(0.92)';
        badgeEl.style.backgroundColor =
          abs >= 44 ? 'rgb(16 185 129)' : 'rgba(16, 185, 129, 0.22)';
        badgeEl.style.color = abs >= 44 ? 'rgb(2 6 23)' : 'rgb(52 211 153)';
      } else {
        badgeEl.style.opacity = '0';
      }
    }
  }, []);

  const jumpToMessage = useCallback((msgId: string) => {
    const el = document.querySelector(
      `[data-cipher-msg-id="${msgId}"]`
    ) as HTMLElement | null;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('cipher-msg-highlight');
    void el.offsetWidth;
    el.classList.add('cipher-msg-highlight');
    window.setTimeout(() => el.classList.remove('cipher-msg-highlight'), 1400);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const decryptedCacheRef = useRef<Map<string, DecryptedPayload>>(new Map());

  const triggerReplyToMessage = useCallback((msg: DecryptedMessage) => {
    setReplyTo(msg);
    window.setTimeout(() => {
      composerInputRef.current?.focus();
    }, 40);
  }, []);

  const peerUid =
    chat.type === 'direct'
      ? chat.participantIds.find((p) => p !== uid) || uid
      : '';
  const peer = peerUid ? usersMap[peerUid] : undefined;

  const { blockedByMe, blockedByPeer } = peerUid
    ? getActiveBlockWith(peerUid)
    : { blockedByMe: null, blockedByPeer: null };
  const isBlocked = peerUid
    ? Boolean(myPrivateUser?.blockedUserIds?.includes(peerUid) || blockedByMe)
    : false;
  const isAnyBlock = Boolean(isBlocked || blockedByPeer);
  const contactNicknames = myPrivateUser?.contactNicknames;
  const peerKeyChanged = Boolean(peerUid && isPeerKeyChanged(peerUid));
  const isChatFrozen = Boolean(chat.frozenBy);
  const loverPair = peerUid ? getLoverPairWith(peerUid) : null;
  const activeCoolingBlock =
    (blockedByMe?.is_lover_cooldown ? blockedByMe : null) ||
    (blockedByPeer?.is_lover_cooldown ? blockedByPeer : null);
  const needsMonthlyConfirm = Boolean(
    loverPair &&
      loverPair.status === 'active' &&
      Date.now() - loverPair.last_confirmed_at_ms > LOVER_THIRTY_DAYS_MS
  );
  const canUseGhost =
    chat.type === 'direct' &&
    !chat.loverMode &&
    !replyTo?.momentReplyContext &&
    !isAnyBlock &&
    !isChatFrozen;

  const mergedChatTheme = useMemo(
    () => mergeChatTheme(themeJson.chat, chatThemes[chat.id]),
    [themeJson.chat, chatThemes, chat.id]
  );
  const swipeToReplyEnabled = mergedChatTheme.swipe_to_reply !== false;

  const chatTitle =
    chat.type === 'group'
      ? chat.title || 'Encrypted Group'
      : formatHandle(peer, contactNicknames);
  const chatAvatarUrl =
    chat.type === 'group'
      ? chat.avatarUrl
      : getEffectiveAvatarUrl(
          peer,
          uid,
          acceptedContactIds,
          myPrivateUser?.blockedUserIds
        );

  // Sync active theme chat ID & clean expired Ghost Messages on open
  useEffect(() => {
    setActiveThemeChatId(chat.id);
    if (isDecoyThread) {
      return () => {
        setActiveThemeChatId(null);
      };
    }
    cleanupExpiredGhostMessages(chat.id);
    const id = window.setInterval(() => {
      cleanupExpiredGhostMessages(chat.id);
    }, 30000);
    return () => {
      clearInterval(id);
      setActiveThemeChatId(null);
    };
  }, [chat.id, isDecoyThread, setActiveThemeChatId, cleanupExpiredGhostMessages]);

  // Live single-doc listener for peer's Pulse status while in a direct chat
  useEffect(() => {
    if (isDecoyThread || chat.type !== 'direct' || !peerUid || peerUid === uid) return;
    const unsub = onSnapshot(
      doc(db, 'users_public', peerUid),
      (snap) => {
        if (snap.exists()) {
          upsertKnownUser({
            ...(snap.data() as Omit<PublicUser, 'uid'>),
            uid: snap.id,
          });
        }
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.GET,
          `users_public/${peerUid}`
        )
    );
    return unsub;
  }, [isDecoyThread, chat.type, peerUid, uid, upsertKnownUser]);

  // Reset Ghost state when ineligible (Lover mode or Moment reply)
  useEffect(() => {
    if (!canUseGhost && ghostMode) {
      setGhostMode(null);
    }
  }, [canUseGhost, ghostMode]);

  // Auto-Privacy Veil when window loses focus
  useEffect(() => {
    const onBlur = () => setWindowBlurred(true);
    const onFocus = () => setWindowBlurred(false);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Cleanup active mic recording / audio playback on chat switch or unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      activeStreamRef.current?.getTracks().forEach((t) => t.stop());
      activeStreamRef.current = null;
      audioElRef.current?.pause();
      setRecording(false);
      setPlayingAudioId(null);
      if (peekBurnTimerRef.current) {
        clearTimeout(peekBurnTimerRef.current);
      }
    };
  }, [chat.id]);

  // Mark chat read when opened or new messages arrive
  useEffect(() => {
    markChatRead(chat.id);
  }, [chat.id, rawMessages.length, markChatRead]);

  // Resolve chat AES key
  useEffect(() => {
    if (isDecoyThread) {
      setAesKey(null);
      return;
    }
    let active = true;
    decryptedCacheRef.current.clear();
    getChatAesKey(chat).then((k) => {
      if (active) setAesKey(k);
    });
    return () => {
      active = false;
    };
  }, [chat.id, isDecoyThread, getChatAesKey]);

  // Subscribe to messages subcollection (or serve local Decoy messages)
  useEffect(() => {
    if (isDecoyThread) {
      const sample = (DECOY_MESSAGES[chat.id] || []).map((m) => ({
        ...m,
        senderId: m.senderId === 'decoy_guest' ? uid : m.senderId,
      }));
      setRawMessages(sample);
      return;
    }
    const q = query(
      collection(db, 'chats', chat.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        const docs: EncryptedMessageDoc[] = [];
        snap.forEach((d) =>
          docs.push({
            ...(d.data() as Omit<EncryptedMessageDoc, 'id'>),
            id: d.id,
            isPendingWrite: d.metadata.hasPendingWrites,
          })
        );
        setRawMessages(docs);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `chats/${chat.id}/messages`
        )
    );
    return unsub;
  }, [chat.id, isDecoyThread, uid]);

  // Schedule a single targeted wake-up when the earliest Time-Locked Capsule or cooldown expires (zero 1s global re-renders)
  const nextExpiryBoundaryMs = useMemo(() => {
    let minBoundary = Infinity;
    for (const m of rawMessages) {
      if (m.unlockAtMs && m.unlockAtMs > nowMs && !m.vanishedForAll) {
        minBoundary = Math.min(minBoundary, m.unlockAtMs);
      }
      if (m.is_ghost && m.ghost_expires_at && m.ghost_expires_at > nowMs) {
        minBoundary = Math.min(minBoundary, m.ghost_expires_at);
      }
    }
    if (
      activeCoolingBlock?.auto_unblock_at_ms &&
      activeCoolingBlock.auto_unblock_at_ms > nowMs
    ) {
      minBoundary = Math.min(minBoundary, activeCoolingBlock.auto_unblock_at_ms);
    }
    if (
      blockedByPeer?.last_request_at_ms &&
      blockedByPeer.last_request_at_ms + BLOCK_REQUEST_COOLDOWN_MS > nowMs
    ) {
      minBoundary = Math.min(
        minBoundary,
        blockedByPeer.last_request_at_ms + BLOCK_REQUEST_COOLDOWN_MS
      );
    }
    return Number.isFinite(minBoundary) ? minBoundary : null;
  }, [rawMessages, nowMs, activeCoolingBlock, blockedByPeer]);

  useEffect(() => {
    if (!nextExpiryBoundaryMs) return;
    const delay = Math.min(
      Math.max(150, nextExpiryBoundaryMs - Date.now() + 80),
      2147483647
    );
    const id = window.setTimeout(() => setNowMs(Date.now()), delay);
    return () => clearTimeout(id);
  }, [nextExpiryBoundaryMs]);

  useEffect(() => {
    if (chat.type !== 'direct' || !peerUid || peerUid === uid) {
      return;
    }
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, [chat.type, peerUid, uid]);

  const peerPulse = useMemo(() => {
    if (chat.type !== 'direct' || !peerUid || peerUid === uid) return null;
    return resolveUserPulse({
      target: peer,
      myPublicUser,
      viewerUid: uid,
      acceptedContactIds,
      blockedIds: myPrivateUser?.blockedUserIds,
      nowMs,
    });
  }, [
    chat.type,
    peerUid,
    uid,
    peer,
    myPublicUser,
    acceptedContactIds,
    myPrivateUser?.blockedUserIds,
    nowMs,
  ]);

  // Burn any revealed 'once_seen' Ghost Messages when navigating away or closing
  const rawMessagesRef = useRef<EncryptedMessageDoc[]>([]);
  rawMessagesRef.current = rawMessages;
  const revealedGhostIdsRef = useRef<Set<string>>(new Set());
  revealedGhostIdsRef.current = revealedGhostIds;

  useEffect(() => {
    return () => {
      for (const gid of revealedGhostIdsRef.current) {
        const msg = rawMessagesRef.current.find((m) => m.id === gid);
        if (
          msg &&
          msg.is_ghost &&
          msg.ghost_mode === 'once_seen' &&
          msg.senderId !== uid
        ) {
          deleteDoc(doc(db, 'chats', chat.id, 'messages', msg.id)).catch(
            () => {}
          );
        }
      }
    };
  }, [chat.id, uid]);

  // Screenshot Detection when a Ghost Message is open/revealed
  useEffect(() => {
    if (revealedGhostIds.size === 0 || !aesKey || !uid) return;
    const notifyScreenshot = async () => {
      const now = Date.now();
      if (now - lastScreenshotAlertRef.current < 10000) return;
      lastScreenshotAlertRef.current = now;
      try {
        const noticeText = `⚠ Screenshot detected by ${formatHandle(
          myPublicUser
        )} on a Ghost Message`;
        const enc = await encryptPayload(aesKey, noticeText);
        await addDoc(collection(db, 'chats', chat.id, 'messages'), {
          senderId: uid,
          kind: 'system',
          ciphertext: enc.ciphertext,
          iv: enc.iv,
          vanishedForAll: false,
          vanishedFor: [],
          deliveredBy: [uid],
          readBy: [uid],
          reactions: {},
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === 'PrintScreen' ||
        ((e.metaKey || e.ctrlKey) &&
          e.shiftKey &&
          ['3', '4', '5', 's', 'S'].includes(e.key))
      ) {
        notifyScreenshot();
      }
    };
    window.addEventListener('keyup', onKeyUp);
    return () => window.removeEventListener('keyup', onKeyUp);
  }, [revealedGhostIds.size, aesKey, uid, chat.id, myPublicUser]);

  // Record Delivered & Seen Trace receipts automatically (respecting readReceiptsEnabled)
  useEffect(() => {
    if (isDecoyThread || !uid || rawMessages.length === 0) return;
    const receiptsEnabled = myPublicUser?.readReceiptsEnabled !== false;
    const now = Date.now();
    const batch = writeBatch(db);
    let dirty = 0;

    for (const msg of rawMessages) {
      if (msg.senderId === uid) continue;
      const deliveredMap = msg.deliveredReceipts || {};
      const seenMap = msg.seenReceipts || {};
      const needsDelivered = !deliveredMap[uid];
      const needsSeen = receiptsEnabled && !seenMap[uid];

      if (needsDelivered || needsSeen) {
        const patch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (needsDelivered) {
          patch.deliveredBy = Array.from(
            new Set([...(msg.deliveredBy || []), uid])
          );
          patch.deliveredReceipts = { ...deliveredMap, [uid]: now };
        }
        if (needsSeen) {
          patch.readBy = Array.from(new Set([...(msg.readBy || []), uid]));
          patch.seenReceipts = { ...seenMap, [uid]: now };
        }
        batch.update(doc(db, 'chats', chat.id, 'messages', msg.id), patch);
        dirty++;
      }
    }

    if (dirty > 0) {
      batch.commit().catch((err) => {
        console.warn('Receipt sync error:', err);
      });
    }
  }, [isDecoyThread, rawMessages, uid, chat.id, myPublicUser?.readReceiptsEnabled]);

  // Decrypt incoming messages concurrently & filter expired disappearing messages
  useEffect(() => {
    if (isDecoyThread) {
      const decoyList = (DECOY_MESSAGES[chat.id] || []).map((m) => ({
        ...m,
        senderId: m.senderId === 'decoy_guest' ? uid : m.senderId,
      }));
      setDecryptedMessages(decoyList);
      return;
    }
    let cancelled = false;
    async function decryptAll() {
      const now = Date.now();
      const latestRaw = rawMessages[rawMessages.length - 1];
      if (latestRaw) {
        const latestTtlMs = latestRaw.expiresAt ? toEpochMs(latestRaw.expiresAt) : 0;
        const latestExpired =
          Boolean(latestRaw.expiresAtMs && latestRaw.expiresAtMs <= now) ||
          Boolean(latestTtlMs && latestTtlMs <= now) ||
          Boolean(
            latestRaw.is_ghost &&
              latestRaw.ghost_expires_at &&
              latestRaw.ghost_expires_at <= now
          );
        if (
          latestExpired &&
          chat.lastMessagePreviewCipher &&
          clearedPreviewRef.current !== `${chat.id}:${latestRaw.id}`
        ) {
          clearedPreviewRef.current = `${chat.id}:${latestRaw.id}`;
          clearExpiredLastPreview(chat.id).catch(() => {});
        }
      }

      const settled = await Promise.all(
        rawMessages.map(async (msg): Promise<DecryptedMessage | null> => {
          const ttlMs = msg.expiresAt ? toEpochMs(msg.expiresAt) : 0;
          if (
            (msg.expiresAtMs && msg.expiresAtMs <= now) ||
            (ttlMs && ttlMs <= now)
          ) {
            return null;
          }
          if (msg.is_ghost && msg.ghost_expires_at && msg.ghost_expires_at <= now) {
            return null;
          }
          if (msg.vanishedForAll) {
            return { ...msg, decryptedText: '✦ This message vanished' };
          }
          if (msg.vanishedFor?.includes(uid)) {
            return { ...msg, decryptedText: 'This message was removed' };
          }
          if (!msg.ciphertext) {
            return { ...msg, decryptedText: 'Decrypting...' };
          }
          if (chat.type === 'group' && !aesKey) {
            return { ...msg, decryptedText: 'Decrypting...' };
          }
          if (chat.type === 'direct' && !msg.ratchetHeader && !aesKey) {
            return { ...msg, decryptedText: 'Decrypting...' };
          }

          const cacheKey = `${msg.id}:${msg.ciphertext.slice(0, 24)}:${msg.iv}:${msg.ratchetVersion || 1}`;
          const cached = decryptedCacheRef.current.get(cacheKey);
          if (cached) {
            return {
              ...msg,
              decryptedText: cached.text,
              decryptedMediaUrl: cached.mediaDataUrl,
              decryptedWaveform: cached.waveform,
            };
          }

          try {
            const jsonOrPlain =
              chat.type === 'direct'
                ? await decryptDirectRatchet(chat, msg)
                : await decryptPayload(aesKey!, msg.ciphertext, msg.iv);
            let payload: DecryptedPayload;
            if (msg.kind === 'image' || msg.kind === 'voice') {
              payload = JSON.parse(jsonOrPlain) as DecryptedPayload;
            } else {
              payload = { text: jsonOrPlain };
            }
            decryptedCacheRef.current.set(cacheKey, payload);
            return {
              ...msg,
              decryptedText: payload.text,
              decryptedMediaUrl: payload.mediaDataUrl,
              decryptedWaveform: payload.waveform,
            };
          } catch {
            return {
              ...msg,
              decryptionFailed: true,
              decryptedText: 'Unable to decrypt with current key',
            };
          }
        })
      );

      if (!cancelled) {
        const cleanList = settled.filter(
          (item): item is DecryptedMessage => item !== null
        );
        setDecryptedMessages(cleanList);

        // On-device Veil Guard inspection for incoming decrypted images
        if (veilGuardMode !== 'off') {
          for (const item of cleanList) {
            if (
              item.kind === 'image' &&
              item.senderId !== uid &&
              item.decryptedMediaUrl &&
              !veilScannedRef.current.has(item.id)
            ) {
              veilScannedRef.current.add(item.id);
              analyzeImageSafetyOnDevice(item.decryptedMediaUrl).then((res) => {
                if (!cancelled && res.flagged) {
                  setVeilResults((prev) => ({ ...prev, [item.id]: res }));
                }
              });
            }
          }
        }
      }
    }

    decryptAll();
    return () => {
      cancelled = true;
    };
  }, [
    isDecoyThread,
    chat,
    rawMessages,
    aesKey,
    uid,
    veilGuardMode,
    decryptDirectRatchet,
    clearExpiredLastPreview,
  ]);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [decryptedMessages.length]);

  const showTimedNotice = (text: string) => {
    setActionNotice(text);
    window.setTimeout(() => setActionNotice(''), 3500);
  };

  const sendEncryptedMessage = useCallback(
    async (
      kind: 'text' | 'image' | 'voice',
      payloadObj: DecryptedPayload,
      previewLabel: string,
      durationMs?: number
    ) => {
      if (isDecoyThread) {
        showTimedNotice('Locked list is empty and read-only.');
        return;
      }
      if (!uid || !aesKey || isAnyBlock || isChatFrozen) return;
      setSending(true);
      try {
        const rawString =
          kind === 'text'
            ? payloadObj.text || ''
            : JSON.stringify(payloadObj);

        const enc =
          chat.type === 'direct'
            ? await encryptDirectRatchet(chat, rawString)
            : {
                ...(await encryptPayload(aesKey, rawString)),
                ratchetVersion: 1 as const,
                ratchetHeader: undefined,
              };

        const activeGhost = canUseGhost ? ghostMode : null;
        const isCapsule = !activeGhost && capsuleDelayMs > 0;
        const effectivePreview = activeGhost
          ? 'Ghost Message'
          : peekOnceMode
          ? '🔥 Peek-Once Secret'
          : isCapsule
          ? '⏳ Time-Locked Capsule'
          : whisperMaskMode
          ? '✦ Whisper Message'
          : previewLabel;
        const previewEnc = await encryptPayload(aesKey, effectivePreview);

        const expiresAtMs =
          !activeGhost && chat.disappearingDurationSec > 0
            ? Date.now() + chat.disappearingDurationSec * 1000
            : undefined;
        const unlockAtMs = isCapsule ? Date.now() + capsuleDelayMs : undefined;

        const messageDoc: Record<string, unknown> = {
          senderId: uid,
          kind,
          ciphertext: enc.ciphertext,
          iv: enc.iv,
          ratchetVersion: enc.ratchetVersion,
          vanishedForAll: false,
          vanishedFor: [],
          deliveredBy: [uid],
          deliveredReceipts: { [uid]: Date.now() },
          readBy: [uid],
          seenReceipts: { [uid]: Date.now() },
          reactions: {},
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (enc.ratchetHeader) messageDoc.ratchetHeader = enc.ratchetHeader;
        if (chat.type === 'group') {
          messageDoc.roomKeyEpoch = chat.roomKeyEpoch || 1;
        }
        if (replyTo?.id) messageDoc.replyToId = replyTo.id;
        if (durationMs !== undefined) messageDoc.durationMs = durationMs;
        if (expiresAtMs !== undefined) {
          messageDoc.expiresAtMs = expiresAtMs;
          messageDoc.expiresAt = Timestamp.fromMillis(expiresAtMs);
        }
        if (unlockAtMs !== undefined) messageDoc.unlockAtMs = unlockAtMs;
        if (peekOnceMode && !activeGhost) messageDoc.peekOnce = true;
        if (whisperMaskMode && !activeGhost) messageDoc.whisperMask = true;

        if (activeGhost) {
          messageDoc.is_ghost = true;
          messageDoc.ghost_mode = activeGhost;
          if (activeGhost === 'once_seen') {
            messageDoc.ghost_expires_at = Date.now() + TWENTY_FOUR_H_MS;
          } else if (activeGhost === 'unseen_3h') {
            messageDoc.ghost_expires_at = Date.now() + 3 * 60 * 60 * 1000;
          } else {
            messageDoc.ghost_expires_at = Date.now() + ghostReplyTimeout;
            messageDoc.ghost_reply_timeout = ghostReplyTimeout;
          }
          messageDoc.expiresAt = Timestamp.fromMillis(
            messageDoc.ghost_expires_at as number
          );
        }

        await addDoc(
          collection(db, 'chats', chat.id, 'messages'),
          messageDoc
        );

        await updateDoc(doc(db, 'chats', chat.id), {
          lastMessagePreviewCipher: previewEnc.ciphertext,
          lastMessageIv: previewEnc.iv,
          lastMessageSenderId: uid,
          lastMessageVanished: false,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // If peer sent any 'no_reply' Ghost Message and I just replied before timer -> convert to permanent!
        if (peerUid) {
          const now = Date.now();
          for (const incoming of rawMessagesRef.current) {
            if (
              incoming.senderId === peerUid &&
              incoming.is_ghost &&
              incoming.ghost_mode === 'no_reply' &&
              (!incoming.ghost_expires_at || incoming.ghost_expires_at > now)
            ) {
              updateDoc(doc(db, 'chats', chat.id, 'messages', incoming.id), {
                is_ghost: false,
                ghost_mode: deleteField(),
                ghost_expires_at: deleteField(),
                ghost_reply_timeout: deleteField(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        }

        setReplyTo(null);
        setCapsuleDelayMs(0);
        setPeekOnceMode(false);
        setWhisperMaskMode(false);
        setGhostMode(null);
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `chats/${chat.id}/messages`
        );
      } finally {
        setSending(false);
      }
    },
    [
      isDecoyThread,
      uid,
      aesKey,
      isAnyBlock,
      isChatFrozen,
      canUseGhost,
      ghostMode,
      ghostReplyTimeout,
      peerUid,
      chat,
      replyTo,
      capsuleDelayMs,
      peekOnceMode,
      whisperMaskMode,
      encryptDirectRatchet,
    ]
  );

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    await sendEncryptedMessage('text', { text }, text.slice(0, 120));
  };

  const handleRevealGhost = async (msg: DecryptedMessage) => {
    setRevealedGhostIds((prev) => new Set(prev).add(msg.id));
    if (msg.senderId === uid || msg.ghost_revealed_at) return;
    try {
      const patch: Record<string, unknown> = {
        ghost_revealed_at: Date.now(),
        updatedAt: serverTimestamp(),
      };
      if (msg.ghost_mode === 'unseen_3h') {
        patch.ghost_mode = 'once_seen';
      }
      await updateDoc(doc(db, 'chats', chat.id, 'messages', msg.id), patch);
    } catch {
      // ignore if already vanished
    }
  };

  const handleBurnGhostNow = async (msg: DecryptedMessage) => {
    setRevealedGhostIds((prev) => {
      const next = new Set(prev);
      next.delete(msg.id);
      return next;
    });
    try {
      await deleteDoc(doc(db, 'chats', chat.id, 'messages', msg.id));
    } catch {
      // ignore
    }
  };

  const handleSendBlockSecondChance = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = blockReqDraft.trim();
    if (!trimmed || !peerUid || sendingBlockReq) return;
    setSendingBlockReq(true);
    try {
      await sendBlockRequestMessage(peerUid, trimmed);
      setBlockReqDraft('');
      showTimedNotice('Request sent quietly to Requests > Blocked Requests.');
    } catch (err) {
      showTimedNotice(
        err instanceof Error ? err.message : 'Unable to send request.'
      );
    } finally {
      setSendingBlockReq(false);
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { dataUrl, beforeReport } = await shieldImageBeforeShare(file);
      showTimedNotice(
        beforeReport.appMarkerCount > 0
          ? `Shield-on-Share stripped ${beforeReport.strippedMarkers.join(', ')} metadata · 0 EXIF/GPS bytes`
          : 'Shield-on-Share verified · 0 EXIF/GPS bytes'
      );
      await sendEncryptedMessage(
        'image',
        { mediaDataUrl: dataUrl, text: '' },
        'Encrypted Photo'
      );
    } catch (err) {
      showTimedNotice(
        err instanceof Error ? err.message : 'Unable to shield and send image.'
      );
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      const startedAt = Date.now();
      setRecordMs(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        activeStreamRef.current = null;
        const duration = Math.min(45000, Date.now() - startedAt);
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size > 0 && blob.size < 450 * 1024) {
          const mediaDataUrl = await blobToDataUrl(blob);
          const waveform = Array.from({ length: 18 }, () =>
            Math.round(25 + Math.random() * 70)
          );
          await sendEncryptedMessage(
            'voice',
            { mediaDataUrl, waveform },
            'Voice Note',
            duration
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        setRecordMs(elapsed);
        if (elapsed >= 45000) {
          recorder.stop();
          setRecording(false);
          if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        }
      }, 200);
    } catch {
      showTimedNotice('Microphone permission unavailable.');
    }
  };

  const toggleAudioPlay = (msg: DecryptedMessage) => {
    if (!msg.decryptedMediaUrl) return;
    if (playingAudioId === msg.id) {
      audioElRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    const audio = new Audio(msg.decryptedMediaUrl);
    audioElRef.current = audio;
    audio.onended = () => setPlayingAudioId(null);
    audio.play().catch(() => setPlayingAudioId(null));
    setPlayingAudioId(msg.id);
  };

  // Burn Peek-Once message after recipient finishes peeking
  const burnPeekOnceMessage = useCallback(
    async (msg: DecryptedMessage) => {
      if (msg.senderId === uid || msg.vanishedForAll) return;
      try {
        await updateDoc(doc(db, 'chats', chat.id, 'messages', msg.id), {
          ciphertext: '',
          iv: '',
          vanishedForAll: true,
          vanishedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Peek burn failed:', err);
      }
    },
    [chat.id, uid]
  );

  const startPeekHold = (msg: DecryptedMessage) => {
    if (msg.senderId === uid || msg.vanishedForAll) return;
    setPeekingMsgId(msg.id);
    if (peekBurnTimerRef.current) clearTimeout(peekBurnTimerRef.current);
    // Max 8-second peek before auto-burn
    peekBurnTimerRef.current = window.setTimeout(() => {
      setPeekingMsgId(null);
      burnPeekOnceMessage(msg);
    }, 8000);
  };

  const endPeekHold = (msg: DecryptedMessage) => {
    if (peekingMsgId !== msg.id) return;
    setPeekingMsgId(null);
    if (peekBurnTimerRef.current) {
      clearTimeout(peekBurnTimerRef.current);
      peekBurnTimerRef.current = null;
    }
    burnPeekOnceMessage(msg);
  };

  // 5-Minute Edit Eligibility Helper (disabled on Ghost Messages)
  const canEditMessage = (msg: DecryptedMessage): boolean => {
    if (isDecoyThread) return false;
    if (msg.senderId !== uid) return false;
    if (msg.kind !== 'text') return false;
    if (msg.vanishedForAll || msg.vanishedFor?.includes(uid)) return false;
    if (msg.peekOnce || msg.is_ghost) return false;
    const createdMs = toEpochMs(msg.createdAt);
    if (!createdMs) return true;
    return Date.now() - createdMs < FIVE_MIN_MS;
  };

  // 24-Hour Vanish-for-All Eligibility Helper
  const canVanishForAll = (msg: DecryptedMessage): boolean => {
    if (isDecoyThread) return false;
    if (msg.senderId !== uid) return false;
    if (msg.vanishedForAll) return false;
    const createdMs = toEpochMs(msg.createdAt);
    if (!createdMs) return true;
    return Date.now() - createdMs < TWENTY_FOUR_H_MS;
  };

  const handleStartEdit = (msg: DecryptedMessage) => {
    setMenuMessage(null);
    if (isDecoyThread) {
      showTimedNotice('Guest workspace is read-only.');
      return;
    }
    setEditingMsg(msg);
    setEditText(msg.decryptedText || '');
  };

  const handleSaveEdit = async () => {
    if (isDecoyThread || !editingMsg || !aesKey) return;
    const trimmed = editText.trim();
    if (!trimmed) return;

    const createdMs = toEpochMs(editingMsg.createdAt);
    if (createdMs && Date.now() - createdMs >= FIVE_MIN_MS) {
      setEditingMsg(null);
      showTimedNotice('5-minute edit window has expired.');
      return;
    }

    setSavingEdit(true);
    try {
      const { ciphertext, iv } = await encryptPayload(aesKey, trimmed);
      await updateDoc(doc(db, 'chats', chat.id, 'messages', editingMsg.id), {
        originalCiphertext:
          editingMsg.originalCiphertext || editingMsg.ciphertext,
        originalIv: editingMsg.originalIv || editingMsg.iv,
        ciphertext,
        iv,
        editedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const latest = decryptedMessages[decryptedMessages.length - 1];
      if (latest?.id === editingMsg.id) {
        const previewEnc = await encryptPayload(aesKey, trimmed.slice(0, 120));
        await updateDoc(doc(db, 'chats', chat.id), {
          lastMessagePreviewCipher: previewEnc.ciphertext,
          lastMessageIv: previewEnc.iv,
          updatedAt: serverTimestamp(),
        });
      }

      setEditingMsg(null);
      setEditText('');
    } catch {
      setEditingMsg(null);
      showTimedNotice('5-minute edit window expired on server.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleVanishForMe = async (msg: DecryptedMessage) => {
    setVanishTarget(null);
    setMenuMessage(null);
    if (isDecoyThread) {
      showTimedNotice('Guest workspace is read-only.');
      return;
    }
    try {
      const nextList = Array.from(new Set([...(msg.vanishedFor || []), uid]));
      await updateDoc(doc(db, 'chats', chat.id, 'messages', msg.id), {
        vanishedFor: nextList,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `chats/${chat.id}/messages/${msg.id}`
      );
    }
  };

  const handleVanishForAll = async (msg: DecryptedMessage) => {
    setVanishTarget(null);
    setMenuMessage(null);
    if (isDecoyThread) {
      showTimedNotice('Guest workspace is read-only.');
      return;
    }
    try {
      await updateDoc(doc(db, 'chats', chat.id, 'messages', msg.id), {
        ciphertext: '',
        iv: '',
        vanishedForAll: true,
        vanishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const latest = decryptedMessages[decryptedMessages.length - 1];
      if (latest?.id === msg.id) {
        await updateDoc(doc(db, 'chats', chat.id), {
          lastMessageVanished: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      showTimedNotice('24-hour Vanish for All window has expired.');
    }
  };

  const handleReaction = async (msg: DecryptedMessage, emoji: string) => {
    setMenuMessage(null);
    if (isDecoyThread) {
      showTimedNotice('Guest workspace is read-only.');
      return;
    }
    if (msg.vanishedForAll) return;
    const current = { ...(msg.reactions || {}) };
    if (current[uid] === emoji) {
      delete current[uid];
    } else {
      current[uid] = emoji;
    }
    try {
      await updateDoc(doc(db, 'chats', chat.id, 'messages', msg.id), {
        reactions: current,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `chats/${chat.id}/messages/${msg.id}`
      );
    }
  };

  const msgMapById = useMemo(() => {
    const m: Record<string, DecryptedMessage> = {};
    for (const msg of decryptedMessages) m[msg.id] = msg;
    return m;
  }, [decryptedMessages]);

  const receiptsEnabled = useMemo(
    () =>
      myPublicUser?.readReceiptsEnabled !== false &&
      (chat.type === 'group' || peer?.readReceiptsEnabled !== false),
    [myPublicUser?.readReceiptsEnabled, chat.type, peer?.readReceiptsEnabled]
  );

  const getMessageTickStatus = useCallback(
    (msg: EncryptedMessageDoc | DecryptedMessage) => {
      const seenCount = Object.keys(msg.seenReceipts || {}).filter(
        (id) => id !== uid
      ).length;
      const deliveredCount = Object.keys(msg.deliveredReceipts || {}).filter(
        (id) => id !== uid
      ).length;
      return getOutgoingMessageStatus({
        isPendingWrite: msg.isPendingWrite,
        createdAt: msg.createdAt,
        deliveredCount,
        seenCount,
        receiptsEnabled,
      });
    },
    [uid, receiptsEnabled]
  );

  // Sync latest outgoing message status to CipherContext for ChatListPane previews
  useEffect(() => {
    for (let i = rawMessages.length - 1; i >= 0; i--) {
      const m = rawMessages[i];
      if (
        m.senderId === uid &&
        !m.vanishedForAll &&
        !m.vanishedFor?.includes(uid)
      ) {
        setChatLatestOutgoingStatus(chat.id, getMessageTickStatus(m));
        break;
      }
    }
  }, [rawMessages, uid, chat.id, getMessageTickStatus, setChatLatestOutgoingStatus]);

  const threadSearchResults = useMemo(() => {
    const q = threadSearchQuery.trim().toLowerCase();
    if (!threadSearchOpen || !q) return [];
    return decryptedMessages
      .filter(
        (m) =>
          !m.vanishedForAll &&
          !m.vanishedFor?.includes(uid) &&
          m.kind !== 'system' &&
          (m.decryptedText || '').toLowerCase().includes(q)
      )
      .slice(-20)
      .reverse();
  }, [threadSearchOpen, threadSearchQuery, decryptedMessages, uid]);

  const sendEncryptedMessageRef = useRef(sendEncryptedMessage);
  sendEncryptedMessageRef.current = sendEncryptedMessage;

  const handleSaveEditRef = useRef(handleSaveEdit);
  handleSaveEditRef.current = handleSaveEdit;

  const toggleAudioPlayRef = useRef(toggleAudioPlay);
  toggleAudioPlayRef.current = toggleAudioPlay;

  const activeEditingMsgId = editingMsg?.id || null;
  const activeEditingText = editingMsg ? editText : '';

  const renderedMessageNodes = useMemo(() => {
    return decryptedMessages.map((msg) => {
      if (msg.kind === 'system') {
        const isAutoUnblockNotice = msg.decryptedText?.includes(
          'Lover Mode auto-unblocked you'
        );
        return (
          <div
            key={msg.id}
            className="flex flex-col items-center gap-2 my-2"
          >
            <div className="px-4 py-2 rounded-2xl cipher-glass-surface text-[11px] font-medium text-center max-w-sm">
              {msg.decryptedText}
            </div>
            {isAutoUnblockNotice && !isAnyBlock && (
              <div className="flex items-center gap-2">
                {['Sorry', 'Can we talk?'].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() =>
                      sendEncryptedMessageRef.current(
                        'text',
                        { text: quick },
                        quick
                      )
                    }
                    className="px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    {quick}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      }

      if (msg.kind === 'call') {
        return (
          <div key={msg.id} className="flex justify-center my-1.5">
            <div className="px-4 py-2 rounded-2xl cipher-glass-surface text-xs flex items-center gap-2 border border-white/15">
              {msg.callMeta?.callType === 'video' ? (
                <Video className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="font-medium">{msg.decryptedText}</span>
              <span className="text-[10px] opacity-60 font-mono-tabular">
                {formatShortTime(msg.createdAt)}
              </span>
            </div>
          </div>
        );
      }

      const isMine = msg.senderId === uid;
      const sender = usersMap[msg.senderId];
      const isVanishedForAll = msg.vanishedForAll;
      const isVanishedForMe = Boolean(msg.vanishedFor?.includes(uid));
      const isVanished = isVanishedForAll || isVanishedForMe;
      const isEditing = activeEditingMsgId === msg.id;
      const quoted = msg.replyToId ? msgMapById[msg.replyToId] : undefined;
      const reactionList = Object.values(msg.reactions || {});
      const isStarred = starredIdSet.has(msg.id);

      const isTimeLocked = Boolean(
        msg.unlockAtMs && msg.unlockAtMs > nowMs && !isVanished
      );
      const hasDewdropVeil =
        (Boolean(msg.whisperMask) || veilDewdropMode) &&
        !isVanished &&
        !isTimeLocked;
      const isWhisperPinnedOpen = revealedWhispers.has(msg.id);
      const isWhisperHidden = hasDewdropVeil && !isWhisperPinnedOpen;
      const isPeekLocked =
        Boolean(msg.peekOnce) &&
        !isMine &&
        !isVanished &&
        peekingMsgId !== msg.id;

      const outgoingStatus = isMine ? getMessageTickStatus(msg) : undefined;

      const perChatPhysics = myPrivateUser?.chatBubblePhysics?.[chat.id];
      const effectivePhysics: BubblePhysicsType =
        perChatPhysics !== undefined
          ? perChatPhysics
          : myPrivateUser?.bubblePhysics &&
            myPrivateUser.bubblePhysics !== 'off'
          ? myPrivateUser.bubblePhysics
          : chat.loverMode
          ? 'float'
          : 'off';

      const physicsClass =
        isVanished || isTimeLocked
          ? ''
          : (msg.decryptedText || '').includes('!!') &&
            effectivePhysics === 'shake'
          ? 'bubble-physics-shake'
          : effectivePhysics === 'bounce' && isMine
          ? 'bubble-physics-bounce'
          : effectivePhysics === 'wobble' && !isMine
          ? 'bubble-physics-wobble'
          : effectivePhysics === 'float'
          ? 'bubble-physics-float'
          : effectivePhysics === 'pop'
          ? 'bubble-physics-pop'
          : '';

      return (
        <div
          key={msg.id}
          data-cipher-msg-id={msg.id}
          className={`cipher-scroll-row relative group flex flex-col ${
            isMine ? 'items-end' : 'items-start'
          }`}
        >
          {/* Bidirectional Swipe-to-Reply indicator (direct DOM GPU updates, zero React rerender) */}
          <div
            ref={(el) => {
              swipeBadgeElsRef.current[msg.id] = el;
            }}
            style={{ opacity: 0 }}
            className="absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center pointer-events-none transition-transform duration-100"
          >
            <Reply className="w-4 h-4" />
          </div>

          <div
            ref={(el) => {
              swipeRowElsRef.current[msg.id] = el;
            }}
            style={{
              touchAction: swipeToReplyEnabled ? 'pan-y' : undefined,
            }}
            onPointerDown={(e) => {
              if (e.button > 0) return;
              const targetEl = e.target as HTMLElement | null;
              if (
                targetEl?.closest(
                  'button, a, input, audio, video, [data-dewdrop-interactive]'
                )
              ) {
                return;
              }
              swipeStartRef.current = {
                id: msg.id,
                x: e.clientX,
                y: e.clientY,
              };
              swipeLockedIdRef.current = null;
              swipeThresholdHitRef.current.delete(msg.id);
              longPressTimerRef.current = window.setTimeout(() => {
                setMenuMessage(msg);
              }, 450);
            }}
            onPointerMove={(e) => {
              if (
                !swipeStartRef.current ||
                swipeStartRef.current.id !== msg.id
              ) {
                return;
              }
              const dx = e.clientX - swipeStartRef.current.x;
              const dy = Math.abs(e.clientY - swipeStartRef.current.y);
              if (Math.abs(dx) > 6 || dy > 6) {
                if (longPressTimerRef.current) {
                  clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }
              if (
                !swipeToReplyEnabled ||
                isVanished ||
                isEditing ||
                msg.is_ghost
              ) {
                return;
              }
              if (swipeLockedIdRef.current !== msg.id) {
                if (dy > 14 && dy >= Math.abs(dx)) {
                  swipeStartRef.current = null;
                  swipeOffsetRef.current[msg.id] = 0;
                  applySwipeDom(msg.id, 0);
                  return;
                }
                if (Math.abs(dx) > 10 && Math.abs(dx) > dy * 1.1) {
                  swipeLockedIdRef.current = msg.id;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore if not supported
                  }
                } else {
                  return;
                }
              }
              const clamped = Math.max(-72, Math.min(72, dx));
              swipeOffsetRef.current[msg.id] = clamped;
              if (
                Math.abs(clamped) >= 44 &&
                !swipeThresholdHitRef.current.has(msg.id)
              ) {
                swipeThresholdHitRef.current.add(msg.id);
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                  navigator.vibrate(10);
                }
              }
              applySwipeDom(msg.id, clamped);
            }}
            onPointerUp={(e) => {
              if (longPressTimerRef.current) {
                clearTimeout(longPressTimerRef.current);
                longPressTimerRef.current = null;
              }
              if (swipeLockedIdRef.current === msg.id) {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }
              if (
                swipeStartRef.current &&
                swipeStartRef.current.id === msg.id
              ) {
                const dx = swipeOffsetRef.current[msg.id] || 0;
                if (
                  swipeToReplyEnabled &&
                  Math.abs(dx) >= 44 &&
                  !isVanished &&
                  !isEditing &&
                  !msg.is_ghost
                ) {
                  triggerReplyToMessage(msg);
                }
                swipeOffsetRef.current[msg.id] = 0;
                swipeLockedIdRef.current = null;
                applySwipeDom(msg.id, 0);
                swipeStartRef.current = null;
              }
            }}
            onPointerCancel={() => {
              if (longPressTimerRef.current) {
                clearTimeout(longPressTimerRef.current);
                longPressTimerRef.current = null;
              }
              swipeOffsetRef.current[msg.id] = 0;
              swipeLockedIdRef.current = null;
              applySwipeDom(msg.id, 0);
              swipeStartRef.current = null;
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (longPressTimerRef.current) {
                clearTimeout(longPressTimerRef.current);
              }
              setMenuMessage(msg);
            }}
            className="flex items-end gap-1.5 max-w-[85%] sm:max-w-[70%]"
          >
            {!isMine && (
              <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 transition-opacity order-2">
                {!isVanished && !msg.is_ghost && (
                  <button
                    type="button"
                    onClick={() => triggerReplyToMessage(msg)}
                    className="min-h-[30px] min-w-[30px] rounded-full flex items-center justify-center text-slate-400 hover:text-emerald-400 hover:bg-white/10 cursor-pointer"
                    aria-label="Reply to message"
                    title="Reply (or swipe message)"
                  >
                    <Reply className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMenuMessage(msg)}
                  className="min-h-[30px] min-w-[30px] rounded-full flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/10 cursor-pointer"
                  aria-label="Message options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            )}

            {isMine && (
              <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 transition-opacity">
                {!isVanished && !msg.is_ghost && (
                  <button
                    type="button"
                    onClick={() => triggerReplyToMessage(msg)}
                    className="min-h-[30px] min-w-[30px] rounded-full flex items-center justify-center text-slate-400 hover:text-emerald-400 hover:bg-white/10 cursor-pointer"
                    aria-label="Reply to message"
                    title="Reply (or swipe message)"
                  >
                    <Reply className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMenuMessage(msg)}
                  className="min-h-[30px] min-w-[30px] rounded-full flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/10 cursor-pointer"
                  aria-label="Message options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            )}

            <div
              style={{
                borderRadius: resolveBubbleRadius(
                  mergedChatTheme.bubble_shape
                ),
                ...(mergedChatTheme.bubble_shape === 'tail' && isMine
                  ? { borderBottomRightRadius: '6px' }
                  : mergedChatTheme.bubble_shape === 'tail' && !isMine
                  ? { borderBottomLeftRadius: '6px' }
                  : undefined),
                ...(isVanished || isTimeLocked || msg.is_ghost
                  ? undefined
                  : isMine && !chat.loverMode
                  ? {
                      backgroundColor: mergedChatTheme.my_bubble_color,
                      color: mergedChatTheme.my_bubble_text,
                      opacity: mergedChatTheme.bubble_opacity,
                    }
                  : !isMine
                  ? {
                      backgroundColor: mergedChatTheme.other_bubble_color,
                      color: mergedChatTheme.other_bubble_text,
                      opacity: mergedChatTheme.bubble_opacity,
                    }
                  : undefined),
              }}
              className={`relative px-3.5 py-2.5 ${physicsClass} ${
                msg.is_ghost ? 'select-none' : 'select-text'
              } ${
                isVanished
                  ? 'cipher-glass-surface text-slate-500 dark:text-slate-400 italic'
                  : msg.is_ghost
                  ? 'border-2 border-dashed border-cyan-400/70 bg-cyan-950/75 text-cyan-50 shadow-[0_0_20px_rgba(34,211,238,0.18)]'
                  : isTimeLocked
                  ? 'cipher-glass-card cipher-glass-refraction text-slate-100'
                  : isMine
                  ? chat.loverMode
                    ? 'bg-gradient-to-br from-rose-500/90 to-rose-700/92 text-white border border-rose-300/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.42)]'
                    : 'cipher-glass-bubble-mine'
                  : 'cipher-glass-bubble-peer'
              }`}
            >
              {mergedChatTheme.show_dp_in_chat && !isMine && !isVanished && (
                <div className="flex items-center gap-1.5 mb-1">
                  <Avatar
                    name={formatHandle(sender, contactNicknames)}
                    photoURL={getEffectiveAvatarUrl(
                      sender,
                      uid,
                      acceptedContactIds,
                      myPrivateUser?.blockedUserIds
                    )}
                    size="sm"
                  />
                  <p className="text-[11px] font-semibold text-emerald-400">
                    {formatHandle(sender, contactNicknames)}
                  </p>
                </div>
              )}

              {msg.momentReplyContext && !isVanished && (
                <div className="mb-2 rounded-xl px-2.5 py-1.5 bg-black/10 dark:bg-black/25 text-xs">
                  <p className="font-semibold text-[11px] opacity-80">
                    Replied to {msg.momentReplyContext.momentAuthorName}&apos;s Moment
                  </p>
                  <p className="truncate opacity-75">
                    {msg.momentReplyContext.momentPreviewText}
                  </p>
                </div>
              )}

              {quoted && !isVanished && (
                <div className="mb-2 rounded-xl px-2.5 py-1.5 bg-black/8 dark:bg-black/25 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[11px] opacity-80">
                      {quoted.senderId === uid
                        ? 'You'
                        : formatHandle(usersMap[quoted.senderId], contactNicknames)}
                    </p>
                    {quoted.senderId === uid && !quoted.vanishedForAll && (
                      <MessageStatusTicks
                        status={getMessageTickStatus(quoted)}
                        tickStyle={themeJson.tick_style}
                        mode={theme}
                        compact
                      />
                    )}
                  </div>
                  <p className="truncate opacity-75">
                    {quoted.vanishedForAll
                      ? '✦ This message vanished'
                      : quoted.decryptedText || 'Attachment'}
                  </p>
                </div>
              )}

              {/* Body States: Editing / Vanished / Time-Locked Capsule / Peek-Once / Whisper / Normal */}
              {isEditing ? (
                <div className="space-y-2 min-w-[210px]">
                  <input
                    type="text"
                    value={activeEditingText}
                    onChange={(e) => setEditText(e.target.value)}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveEditRef.current();
                      if (e.key === 'Escape') setEditingMsg(null);
                    }}
                    className="w-full px-3 py-1.5 rounded-xl bg-black/15 dark:bg-black/35 border border-white/25 text-sm focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMsg(null)}
                      className="px-2.5 py-1 rounded-lg text-xs opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleSaveEditRef.current()}
                      className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      {savingEdit ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              ) : isVanishedForAll ? (
                <p className="text-[13px] tracking-wide">
                  ✦ This message vanished
                </p>
              ) : isVanishedForMe ? (
                <p className="text-[13px]">This message was removed</p>
              ) : msg.is_ghost ? (
                <div className="space-y-2 min-w-[205px]">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-cyan-300">
                    <span className="flex items-center gap-1">
                      <Ghost className="w-3.5 h-3.5" />
                      Ghost Message ·{' '}
                      {msg.ghost_mode === 'once_seen'
                        ? 'Once Seen'
                        : msg.ghost_mode === 'unseen_3h'
                        ? '3h Unseen'
                        : 'If No Reply'}
                    </span>
                    {msg.ghost_expires_at && (
                      <span className="font-mono-tabular opacity-85">
                        <LiveCountdownText targetMs={msg.ghost_expires_at} />
                      </span>
                    )}
                  </div>

                  {!isMine && !revealedGhostIds.has(msg.id) ? (
                    <button
                      type="button"
                      onClick={() => handleRevealGhost(msg)}
                      className="w-full py-2.5 px-3 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 text-center cursor-pointer"
                    >
                      <p className="text-xs font-semibold blur-[3px] select-none">
                        Hidden encrypted ghost message preview
                      </p>
                      <p className="text-[11px] font-semibold text-cyan-200 mt-1">
                        Tap to reveal Ghost Message
                      </p>
                    </button>
                  ) : (
                    <div className="space-y-2">
                      {msg.kind === 'image' && msg.decryptedMediaUrl && (
                        veilGuardMode !== 'off' &&
                        !isMine &&
                        veilResults[msg.id]?.flagged &&
                        !revealedVeilIds.has(msg.id) ? (
                          <div className="relative rounded-xl overflow-hidden border border-amber-400/35 bg-slate-950/90 p-3 text-center space-y-2">
                            <p className="text-[11px] font-semibold text-amber-300">
                              Veil Guard {veilGuardMode === 'block' ? 'Blocked' : 'Blurred'} Sensitive Media
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedVeilIds((prev) => new Set(prev).add(msg.id))
                              }
                              className="min-h-[44px] px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-200 cursor-pointer"
                            >
                              Tap to Reveal
                            </button>
                          </div>
                        ) : (
                          <img
                            src={msg.decryptedMediaUrl}
                            alt="Ghost media"
                            loading="lazy"
                            decoding="async"
                            className="rounded-xl max-h-56 w-auto object-cover pointer-events-none"
                          />
                        )
                      )}
                      {msg.decryptedText && (
                        <p className="text-[15px] leading-[1.45] whitespace-pre-wrap break-words select-none">
                          {msg.decryptedText}
                        </p>
                      )}
                      {!isMine && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-cyan-300/20">
                          {msg.ghost_mode === 'once_seen' && (
                            <button
                              type="button"
                              onClick={() => handleBurnGhostNow(msg)}
                              className="px-2.5 py-1 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 text-[10px] font-semibold text-cyan-100 cursor-pointer"
                            >
                              Burn &amp; Close
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setReportTargetMsg(msg);
                              setReportReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-[10px] font-semibold text-rose-200 flex items-center gap-1 cursor-pointer ml-auto"
                          >
                            <Flag className="w-3 h-3" />
                            Report
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : isTimeLocked ? (
                <div className="flex items-center gap-3 py-1 min-w-[190px]">
                  <div className="w-9 h-9 rounded-xl bg-cyan-400/20 text-cyan-300 flex items-center justify-center shrink-0">
                    <Hourglass className="w-4 h-4 cipher-droplet-breathe" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold">
                      Time-Locked Capsule
                    </p>
                    <p className="font-mono-tabular text-[11px] text-cyan-300">
                      <LiveCountdownText
                        targetMs={msg.unlockAtMs!}
                        prefix="Unlocks in "
                      />
                    </p>
                  </div>
                </div>
              ) : msg.peekOnce && !isMine ? (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    startPeekHold(msg);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    endPeekHold(msg);
                  }}
                  onPointerLeave={() => endPeekHold(msg)}
                  onPointerCancel={() => endPeekHold(msg)}
                  className="cursor-pointer select-none"
                >
                  {isPeekLocked ? (
                    <div className="flex items-center gap-2.5 py-1.5 px-2 rounded-xl bg-amber-500/15 border border-amber-400/30">
                      <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold">
                          Hold to Peek Once
                        </p>
                        <p className="text-[10px] opacity-75">
                          Burns automatically on release
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold text-amber-400 flex items-center gap-1">
                        <Flame className="w-3 h-3" />
                        Peeking — Release to burn
                      </p>
                      {msg.kind === 'image' && msg.decryptedMediaUrl && (
                        veilGuardMode !== 'off' &&
                        !isMine &&
                        veilResults[msg.id]?.flagged &&
                        !revealedVeilIds.has(msg.id) ? (
                          <div className="relative rounded-xl overflow-hidden border border-amber-400/35 bg-slate-950/90 p-3 text-center space-y-2">
                            <p className="text-[11px] font-semibold text-amber-300">
                              Veil Guard {veilGuardMode === 'block' ? 'Blocked' : 'Blurred'} Sensitive Media
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedVeilIds((prev) => new Set(prev).add(msg.id))
                              }
                              className="min-h-[44px] px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-200 cursor-pointer"
                            >
                              Tap to Reveal
                            </button>
                          </div>
                        ) : (
                          <img
                            src={msg.decryptedMediaUrl}
                            alt="Peek attachment"
                            loading="lazy"
                            decoding="async"
                            className="rounded-xl max-h-56 w-auto object-cover"
                          />
                        )
                      )}
                      {msg.decryptedText && (
                        <p className="text-[15px] leading-[1.45]">
                          {msg.decryptedText}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {msg.peekOnce && isMine && (
                    <p className="text-[10px] font-semibold text-amber-400 flex items-center gap-1 mb-1">
                      <Flame className="w-3 h-3" />
                      Peek-Once Sent
                    </p>
                  )}

                  {(() => {
                    const bubbleInner = (
                      <>
                        {msg.kind === 'image' && msg.decryptedMediaUrl && (
                          veilGuardMode !== 'off' &&
                          !isMine &&
                          veilResults[msg.id]?.flagged &&
                          !revealedVeilIds.has(msg.id) ? (
                            <div className="relative rounded-xl overflow-hidden mb-1.5 border border-amber-400/35 bg-slate-950/90">
                              {veilGuardMode === 'blur' && (
                                <img
                                  src={msg.decryptedMediaUrl}
                                  alt="Blurred by Veil Guard"
                                  loading="lazy"
                                  decoding="async"
                                  className="max-h-64 w-auto object-cover blur-2xl scale-105 opacity-45 pointer-events-none select-none"
                                />
                              )}
                              <div
                                className={`${
                                  veilGuardMode === 'blur'
                                    ? 'absolute inset-0 bg-slate-950/60'
                                    : 'min-h-[160px] min-w-[220px] bg-slate-950/95'
                                } flex flex-col items-center justify-center gap-2 p-4 text-center`}
                              >
                                <ShieldAlert className="w-5 h-5 text-amber-400" />
                                <p className="text-xs font-semibold text-amber-200">
                                  {veilGuardMode === 'block'
                                    ? 'Veil Guard Blocked Image'
                                    : 'Veil Guard: Sensitive Media Blurred'}
                                </p>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRevealedVeilIds((prev) =>
                                      new Set(prev).add(msg.id)
                                    );
                                  }}
                                  className="min-h-[44px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-[11px] font-semibold text-amber-100 cursor-pointer"
                                >
                                  Reveal Anyway
                                </button>
                              </div>
                            </div>
                          ) : (
                            <img
                              src={msg.decryptedMediaUrl}
                              alt="Encrypted attachment"
                              loading="lazy"
                              decoding="async"
                              onClick={() =>
                                !isWhisperHidden &&
                                setLightboxUrl(msg.decryptedMediaUrl!)
                              }
                              className="rounded-xl max-h-64 w-auto object-cover mb-1.5 cursor-pointer"
                            />
                          )
                        )}

                        {msg.kind === 'voice' && (
                          <div className="flex items-center gap-2.5 py-1 min-w-[180px]">
                            <button
                              type="button"
                              onClick={() => toggleAudioPlayRef.current(msg)}
                              className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-500 dark:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
                              aria-label="Play voice note"
                            >
                              {playingAudioId === msg.id ? (
                                <Pause className="w-4 h-4" />
                              ) : (
                                <Play className="w-4 h-4 ml-0.5" />
                              )}
                            </button>
                            <div className="flex items-center gap-0.5 h-6 flex-1">
                              {(
                                msg.decryptedWaveform || [
                                  35, 60, 45, 80, 50, 70, 40, 65, 55, 45,
                                ]
                              ).map((amp, idx) => (
                                <span
                                  key={idx}
                                  style={{ height: `${Math.max(20, amp)}%` }}
                                  className="w-1 rounded-full bg-current opacity-65"
                                />
                              ))}
                            </div>
                            <span className="font-mono-tabular text-[11px] opacity-75">
                              {Math.max(
                                1,
                                Math.round((msg.durationMs || 1000) / 1000)
                              )}
                              s
                            </span>
                          </div>
                        )}

                        {msg.decryptedText && (
                          <p className="text-[15px] leading-[1.45] whitespace-pre-wrap break-words">
                            {isMine &&
                            myPrivateUser?.useHandwritingForMyMessages ? (
                              <HandwritingText
                                text={msg.decryptedText}
                                userFonts={myPrivateUser.userFonts}
                              />
                            ) : (
                              msg.decryptedText
                            )}
                          </p>
                        )}
                      </>
                    );

                    return hasDewdropVeil ? (
                      <DewdropRevealCard
                        revealed={isWhisperPinnedOpen}
                        hintLabel={
                          veilDewdropMode && !msg.whisperMask
                            ? 'Glide droplet to peek'
                            : 'Glide droplet to peek whisper'
                        }
                        onTogglePinned={() =>
                          setRevealedWhispers((prev) => {
                            const next = new Set(prev);
                            if (next.has(msg.id)) next.delete(msg.id);
                            else next.add(msg.id);
                            return next;
                          })
                        }
                      >
                        {bubbleInner}
                      </DewdropRevealCard>
                    ) : (
                      bubbleInner
                    );
                  })()}
                </>
              )}

              {/* Timestamp, Starred badge, Edited label & Delivery ticks */}
              <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] opacity-80 font-mono-tabular">
                {isStarred && !isVanished && (
                  <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                )}
                {Boolean(msg.editedAt) && !isVanished && (
                  <span>
                    Edited • {formatShortTime(msg.editedAt)}
                  </span>
                )}
                {mergedChatTheme.show_time && (
                  <span>{formatShortTime(msg.createdAt) || 'Now'}</span>
                )}
                {isMine && !isVanished && outgoingStatus && (
                  <MessageStatusTicks
                    status={outgoingStatus}
                    tickStyle={themeJson.tick_style}
                    mode={theme}
                  />
                )}
              </div>

              {reactionList.length > 0 && !isVanished && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {Array.from(new Set(reactionList)).map((emoji) => (
                    <span
                      key={emoji}
                      className="text-xs px-1.5 py-0.5 rounded-full bg-black/10 dark:bg-white/15"
                    >
                      {emoji}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    });
  }, [
    decryptedMessages,
    uid,
    isAnyBlock,
    usersMap,
    activeEditingMsgId,
    activeEditingText,
    savingEdit,
    msgMapById,
    starredIdSet,
    nowMs,
    revealedWhispers,
    peekingMsgId,
    getMessageTickStatus,
    myPrivateUser?.chatBubblePhysics,
    myPrivateUser?.bubblePhysics,
    myPrivateUser?.blockedUserIds,
    myPrivateUser?.useHandwritingForMyMessages,
    myPrivateUser?.userFonts,
    chat.id,
    chat.loverMode,
    swipeToReplyEnabled,
    applySwipeDom,
    triggerReplyToMessage,
    mergedChatTheme,
    acceptedContactIds,
    themeJson.tick_style,
    theme,
    revealedGhostIds,
    playingAudioId,
    veilDewdropMode,
    revealedVeilIds,
    veilResults,
    veilGuardMode,
  ]);

  const threadBgCss = chat.loverMode
    ? undefined
    : resolveWallpaperCss(
        mergedChatTheme.wallpaper_type,
        mergedChatTheme.wallpaper_value
      );

  return (
    <div
      style={
        threadBgCss
          ? { background: threadBgCss, color: themeJson.text_color }
          : undefined
      }
      className={`relative flex flex-col h-full overflow-hidden ${
        chat.loverMode
          ? 'bg-gradient-to-b from-[#1F0B16] via-[#130914] to-[#0A0810] text-slate-100'
          : 'bg-transparent text-slate-900 dark:text-slate-100'
      }`}
    >
      {/* Optional Looping Video Wallpaper */}
      {!chat.loverMode &&
        mergedChatTheme.wallpaper_type === 'video' &&
        mergedChatTheme.wallpaper_value && (
          <video
            src={mergedChatTheme.wallpaper_value}
            autoPlay
            loop
            muted
            playsInline
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}

      {/* Subtle Ambient Background Texture */}
      {chat.loverMode ? (
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(circle at 20% 15%, rgba(244, 63, 94, 0.22), transparent 50%), radial-gradient(circle at 80% 75%, rgba(251, 146, 60, 0.16), transparent 55%)',
          }}
        />
      ) : null}

      {/* Floating Cipher Glass Chat Header Capsule */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 px-3 sm:px-5 pt-[calc(env(safe-area-inset-top,0px)+10px)]">
        <header
          className={`pointer-events-auto flex items-center justify-between gap-2 px-3 sm:px-4 py-2 rounded-[26px] ${
            mergedChatTheme.header_style === 'solid'
              ? 'bg-slate-900/95 border border-white/15 shadow-xl'
              : mergedChatTheme.header_style === 'transparent'
              ? 'bg-transparent border border-transparent'
              : 'cipher-glass-bar cipher-glass-refraction border'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Back to Chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

          {chat.type === 'direct' && peer && !isDecoyThread ? (
            <button
              type="button"
              onClick={() => setShowDpModal(true)}
              className="rounded-full cursor-pointer shrink-0 transition-transform active:scale-95"
              aria-label="View profile photo fullscreen"
            >
              <Avatar
                name={chatTitle}
                photoURL={chatAvatarUrl}
                size="md"
                loverMode={chat.loverMode}
                pulse={peerPulse?.status}
              />
            </button>
          ) : (
            <Avatar
              name={chatTitle}
              photoURL={chatAvatarUrl}
              size="md"
              loverMode={chat.loverMode}
              pulse={peerPulse?.status}
            />
          )}

          <div
            className="min-w-0 cursor-pointer"
            onClick={() => setShowInfo(true)}
          >
            <div className="flex items-center gap-1.5">
              <h2 className="font-display text-sm sm:text-base font-semibold truncate">
                {chatTitle}
              </h2>
              {isChatSealed(chat.id) && (
                <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              {chat.loverMode && (
                <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {peerPulse?.status === 'live' && !activeCoolingBlock?.auto_unblock_at_ms ? (
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0" />
              ) : (
                <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
              )}
              <span
                className={`truncate ${
                  peerPulse?.status === 'live' && !activeCoolingBlock?.auto_unblock_at_ms
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : ''
                }`}
              >
                {activeCoolingBlock?.auto_unblock_at_ms ? (
                  <LiveCountdownText
                    targetMs={activeCoolingBlock.auto_unblock_at_ms}
                    mode="mmss"
                    prefix="Lover Mode: Auto-unblock in "
                  />
                ) : peerPulse
                  ? `${peerPulse.label}${
                      chat.loverMode
                        ? ` · ${chat.loverModeMood || 'Devoted'}`
                        : chat.disappearingDurationSec > 0
                        ? ` · ${chat.disappearingDurationSec / 86400}d`
                        : ''
                    }`
                  : chat.loverMode
                  ? `Lover Mode · ${chat.loverModeMood || 'Devoted'}`
                  : chat.disappearingDurationSec > 0
                  ? `Disappearing · ${chat.disappearingDurationSec / 86400}d`
                  : 'End-to-end encrypted'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={isChatFrozen}
            onClick={async () => {
              const res = await startCall(chat, 'voice');
              if (!res.ok && res.reason) showTimedNotice(res.reason);
            }}
            className="min-h-[40px] min-w-[36px] sm:min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Start Voice Call"
            title="Voice Call"
          >
            <Phone className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={isChatFrozen}
            onClick={async () => {
              const res = await startCall(chat, 'video');
              if (!res.ok && res.reason) showTimedNotice(res.reason);
            }}
            className="min-h-[40px] min-w-[36px] sm:min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Start Video Call"
            title="Video Call"
          >
            <Video className="w-4 h-4" />
          </button>

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              className={`relative min-h-[40px] min-w-[36px] sm:min-w-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                moreMenuOpen || manualVeil || threadSearchOpen
                  ? 'bg-emerald-500/18 text-emerald-500 dark:text-emerald-300'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label="More chat options"
              aria-expanded={moreMenuOpen}
              title="More options"
            >
              <MoreVertical className="w-4 h-4" />
              {(manualVeil || threadSearchOpen) && (
                <span
                  className={`absolute top-2 right-2 w-1.5 h-1.5 rounded-full ${
                    manualVeil ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
              )}
            </button>

            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute right-0 top-[calc(100%+10px)] w-56 rounded-2xl cipher-glass-sheet cipher-glass-refraction border border-black/10 dark:border-white/15 p-1.5 shadow-2xl z-30 space-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setThreadSearchOpen((v) => !v);
                      setThreadSearchQuery('');
                      setMoreMenuOpen(false);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Search className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                      <span>Search Messages</span>
                    </span>
                    {threadSearchOpen && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-500 dark:text-emerald-300 text-[10px]">
                        Open
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setManualVeil((v) => !v);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      {manualVeil ? (
                        <EyeOff className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Eye className="w-4 h-4 text-amber-400" />
                      )}
                      <span>Privacy Veil</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                        manualVeil
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-black/5 dark:bg-white/10 text-slate-400'
                      }`}
                    >
                      {manualVeil ? 'On' : 'Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setShowInfo(true);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Info className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
                      <span>Chat Info &amp; Safety</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isChatFrozen}
                    onClick={async () => {
                      setMoreMenuOpen(false);
                      const res = await startCall(chat, 'video', 'secure_room');
                      if (!res.ok && res.reason) showTimedNotice(res.reason);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Radio className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
                      <span>Cloud Bridge Call</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-500 dark:text-cyan-300 text-[10px]">
                      Firewall Bypass
                    </span>
                  </button>

                  {chat.type === 'direct' &&
                    peerUid &&
                    peerUid !== uid &&
                    !isDecoyThread &&
                    !isChatFrozen && (
                      <button
                        type="button"
                        disabled={sosBusy}
                        onClick={async () => {
                          setMoreMenuOpen(false);
                          setSosBusy(true);
                          try {
                            const res = await triggerCipherSos({
                              chat,
                              offenderUid: peerUid,
                              reason: 'One-tap Cipher SOS from thread menu',
                              recentMessages: decryptedMessages,
                            });
                            showTimedNotice(
                              res.sosSent
                                ? 'Cipher SOS active: blocked, chat frozen, trusted contact alerted.'
                                : 'Cipher SOS active: blocked, chat frozen, evidence preserved.'
                            );
                          } catch {
                            showTimedNotice('Unable to trigger Cipher SOS.');
                          } finally {
                            setSosBusy(false);
                          }
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold text-rose-500 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          <ShieldAlert className="w-4 h-4 text-rose-400" />
                          <span>{sosBusy ? 'Triggering SOS...' : 'One-Tap Cipher SOS'}</span>
                        </span>
                        <span className="text-[10px] opacity-80">Block+Freeze</span>
                      </button>
                    )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        </header>

        {/* In-Thread Encrypted Message Search Bar + Results */}
        {threadSearchOpen && (
          <div className="pointer-events-auto mt-2 cipher-glass-sheet cipher-glass-refraction rounded-2xl p-2.5 space-y-2 border border-white/15">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-400 ml-1 shrink-0" />
              <input
                type="text"
                value={threadSearchQuery}
                onChange={(e) => setThreadSearchQuery(e.target.value)}
                autoFocus
                placeholder="Search decrypted messages in this chat..."
                className="flex-1 bg-transparent text-xs focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setThreadSearchOpen(false);
                  setThreadSearchQuery('');
                }}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close message search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {threadSearchQuery.trim() && (
              <div className="max-h-44 overflow-y-auto space-y-1 divide-y divide-black/5 dark:divide-white/8">
                {threadSearchResults.length === 0 ? (
                  <p className="text-[11px] text-slate-400 px-2 py-1.5">
                    No matching messages found.
                  </p>
                ) : (
                  threadSearchResults.map((res) => {
                    const isOutgoingMatch = res.senderId === uid;
                    return (
                      <button
                        key={`sr_${res.id}`}
                        type="button"
                        onClick={() => {
                          setThreadSearchOpen(false);
                          const el = document.querySelector(
                            `[data-cipher-msg-id="${res.id}"]`
                          );
                          el?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                          });
                        }}
                        className="w-full px-2 py-1.5 text-left hover:bg-black/5 dark:hover:bg-white/8 rounded-xl flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-semibold text-emerald-500">
                            {isOutgoingMatch
                              ? 'You'
                              : formatHandle(usersMap[res.senderId], contactNicknames)}
                          </p>
                          <p className="text-xs truncate">
                            {res.decryptedText}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-mono-tabular opacity-65">
                            {formatShortTime(res.createdAt)}
                          </span>
                          {isOutgoingMatch && (
                            <MessageStatusTicks
                              status={getMessageTickStatus(res)}
                              tickStyle={themeJson.tick_style}
                              mode={theme}
                              compact
                            />
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
        {/* Pinned Message Banner inside Chat */}
        {chat.pinnedMessageId && chat.pinnedMessagePreview && !threadSearchOpen && (
          <div className="pointer-events-auto mt-2 cipher-glass-bar cipher-glass-refraction rounded-2xl px-3 py-2 border flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => jumpToMessage(chat.pinnedMessageId!)}
              className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 dark:text-emerald-400">
                  Pinned Message
                </p>
                <p className="text-xs truncate opacity-90">
                  {chat.pinnedMessagePreview}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => togglePinMessageInChat(chat.id)}
              className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Unpin message"
              title="Unpin"
            >
              <X className="w-3.5 h-3.5 opacity-70" />
            </button>
          </div>
        )}

        {/* Key Change Warning Banner */}
        {peerKeyChanged && peerUid && !threadSearchOpen && (
          <div className="pointer-events-auto mt-2 rounded-2xl px-3.5 py-2.5 bg-amber-500/15 border border-amber-400/35 backdrop-blur-md flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="text-xs text-amber-200 leading-snug">
                Safety number changed for this contact. Verify before sharing secrets.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await acceptPeerKeyChange(peerUid);
                showTimedNotice('Updated 60-digit safety key trusted.');
              }}
              className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer shrink-0"
            >
              Trust New Key
            </button>
          </div>
        )}

        {/* Frozen SOS Thread Banner */}
        {isChatFrozen && !threadSearchOpen && (
          <div className="pointer-events-auto mt-2 rounded-2xl px-3.5 py-2.5 bg-rose-500/15 border border-rose-400/35 backdrop-blur-md flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <p className="text-xs text-rose-200 leading-snug">
              Chat frozen by Cipher SOS. Encrypted evidence snapshot preserved; messaging disabled.
            </p>
          </div>
        )}
      </div>

      {/* Notice Toast */}
      <AnimatePresence>
        {actionNotice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-20 inset-x-0 z-30 flex justify-center px-4 pointer-events-none"
          >
            <div className="cipher-glass-sheet px-4 py-2 rounded-2xl text-xs font-semibold text-amber-400">
              {actionNotice}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages Feed (Glides behind floating header & composer capsules) */}
      <div
        ref={messagesScrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom =
            el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollDown(distFromBottom > 240);
        }}
        className={`relative z-10 flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 ${
          chat.pinnedMessageId && !threadSearchOpen
            ? 'pt-[calc(env(safe-area-inset-top,0px)+132px)]'
            : 'pt-[calc(env(safe-area-inset-top,0px)+84px)]'
        } pb-[calc(env(safe-area-inset-bottom,0px)+120px)] space-y-2.5 transition-[filter] duration-150 ${
          veilActive && !veilDewdropMode
            ? 'blur-lg select-none pointer-events-none'
            : ''
        }`}
      >
        {/* Mutual Lover Mode Invites & Safety Confirmations */}
        {chat.type === 'direct' && loverPair?.status === 'pending' && (
          <div className="mb-3">
            <LoverInviteCard
              pair={loverPair}
              currentUid={uid}
              peerHandle={chatTitle}
              onAccept={() =>
                respondToLoverInvite(loverPair.id, chat.id, true)
              }
              onDecline={() =>
                respondToLoverInvite(loverPair.id, chat.id, false)
              }
            />
          </div>
        )}

        {chat.type === 'direct' &&
          loverPair?.status === 'active' &&
          (loverPair.paused_needs_confirm || needsMonthlyConfirm) && (
            <div className="mb-3">
              <LoverSafetyBanner
                pair={loverPair}
                needsMonthlyConfirm={needsMonthlyConfirm}
                onConfirm={() => confirmLoverPairActive(loverPair.id)}
                onTurnOff={() => turnOffLoverMode(loverPair.id, chat.id)}
              />
            </div>
          )}

        {decryptedMessages.length === 0 ? (
          <div className="max-w-xs mx-auto mt-10 rounded-3xl p-5 text-center cipher-glass-card text-slate-700 dark:text-slate-200">
            <Lock className="w-6 h-6 mx-auto mb-2 text-emerald-400" />
            <p className="text-xs font-medium">
              Messages in this thread are encrypted with device-bound keys.
            </p>
          </div>
        ) : (
          renderedMessageNodes
        )}
        <div ref={bottomAnchorRef} />
      </div>

      {/* Floating Dewdrop Peek Status Pill */}
      {veilDewdropMode && (
        <div className="pointer-events-none absolute top-[calc(env(safe-area-inset-top,0px)+84px)] inset-x-0 z-25 flex justify-center px-4">
          <div className="pointer-events-auto cipher-glass-dock cipher-glass-refraction rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs font-semibold shadow-lg">
            <Droplets className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-300 shrink-0" />
            <span>Dewdrop Peek Active</span>
            <button
              type="button"
              onClick={() => {
                setVeilDewdropMode(false);
                setRevealedWhispers(new Set());
                setManualVeil(true);
              }}
              className="px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer"
            >
              Lock Veil
            </button>
          </div>
        </div>
      )}

      {/* Privacy Veil Overlay Pill when blurred */}
      {veilActive && !veilDewdropMode && (
        <div className="absolute inset-0 z-15 flex items-center justify-center pointer-events-none">
          <div className="cipher-glass-sheet cipher-glass-refraction px-5 py-4 rounded-3xl text-center pointer-events-auto space-y-2.5 max-w-xs">
            <EyeOff className="w-6 h-6 mx-auto text-amber-400" />
            <p className="text-xs font-semibold">Privacy Veil Active</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setVeilDewdropMode(true)}
                className="cipher-glass-surface cipher-glass-refraction cipher-press min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 text-cyan-600 dark:text-cyan-300 cursor-pointer"
              >
                <Droplets className="w-3.5 h-3.5" />
                Dewdrop Peek
              </button>
              {manualVeil && (
                <button
                  type="button"
                  onClick={() => {
                    setManualVeil(false);
                    setVeilDewdropMode(false);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Reveal All
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Scroll-to-Bottom Quick Jump Pill */}
      {showScrollDown && (
        <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+88px)] right-4 sm:right-6 z-20">
          <button
            type="button"
            onClick={() =>
              bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
            }
            className="pointer-events-auto w-10 h-10 rounded-full cipher-glass-dock cipher-glass-refraction flex items-center justify-center text-emerald-500 dark:text-emerald-300 shadow-lg cursor-pointer transition-transform active:scale-90"
            aria-label="Jump to latest messages"
            title="Scroll to bottom"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Floating Cipher Glass Composer Capsule */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 px-3 sm:px-5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)]">
        {activeCoolingBlock && activeCoolingBlock.auto_unblock_at_ms && activeCoolingBlock.auto_unblock_at_ms > nowMs ? (
          <div className="pointer-events-auto max-w-md mx-auto">
            <LoverBlockedScreen
              autoUnblockAtMs={activeCoolingBlock.auto_unblock_at_ms}
              blockedByMe={Boolean(blockedByMe?.is_lover_cooldown)}
              peerHandle={chatTitle}
              onOpenTakeABreath={() => setShowBreathOverlay(true)}
              onTurnOffLoverMode={() =>
                loverPair && turnOffLoverMode(loverPair.id, chat.id)
              }
            />
          </div>
        ) : (
        <footer className="pointer-events-auto cipher-glass-dock cipher-glass-refraction rounded-[28px] px-3 sm:px-4 py-2 relative">
        {replyTo && (
          <div className="mb-2 flex items-center justify-between px-3.5 py-2 rounded-2xl bg-black/5 dark:bg-white/8 text-xs">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="font-semibold text-emerald-500">
                  Replying to{' '}
                  {replyTo.senderId === uid
                    ? 'yourself'
                    : usersMap[replyTo.senderId]?.displayName || 'Member'}
                </p>
                {replyTo.senderId === uid && !replyTo.vanishedForAll && (
                  <MessageStatusTicks
                    status={getMessageTickStatus(replyTo)}
                    tickStyle={themeJson.tick_style}
                    mode={theme}
                    compact
                  />
                )}
              </div>
              <p className="truncate opacity-75">
                {replyTo.decryptedText || 'Attachment'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Ghost Message Configuration Bar */}
        {canUseGhost && ghostMode && (
          <div className="mb-2 p-2.5 rounded-2xl bg-cyan-500/12 border border-dashed border-cyan-400/50 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                <Ghost className="w-4 h-4" />
                Ghost Message Mode
              </span>
              <button
                type="button"
                onClick={() => setGhostMode(null)}
                className="text-[11px] text-cyan-200 hover:underline cursor-pointer"
              >
                Switch to Normal
              </button>
            </div>
            <WaterDropSegmented<GhostMode>
              ariaLabel="Ghost message mode"
              layout="grid-3"
              size="xs"
              tone="cyan"
              variant="cyan"
              value={ghostMode}
              onChange={(modeId) => setGhostMode(modeId)}
              options={[
                { id: 'once_seen', label: 'Once Seen' },
                { id: 'unseen_3h', label: '3h Unseen' },
                { id: 'no_reply', label: 'If No Reply' },
              ]}
            />
            {ghostMode === 'no_reply' && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-cyan-200/80 shrink-0">Reply window:</span>
                <WaterDropSegmented<3600000 | 10800000 | 43200000>
                  ariaLabel="Ghost reply window"
                  layout="grid-3"
                  size="xs"
                  tone="cyan"
                  variant="cyan"
                  className="flex-1"
                  value={ghostReplyTimeout}
                  onChange={(ms) => setGhostReplyTimeout(ms)}
                  options={[
                    { id: 3600000, label: '1h' },
                    { id: 10800000, label: '3h' },
                    { id: 43200000, label: '12h' },
                  ]}
                />
              </div>
            )}
          </div>
        )}

        {/* Active Special Composer Mode Indicators */}
        {(capsuleDelayMs > 0 || peekOnceMode || whisperMaskMode) && !ghostMode && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            {capsuleDelayMs > 0 && (
              <button
                type="button"
                onClick={() => setCapsuleDelayMs(0)}
                className="px-2.5 py-1 rounded-xl bg-cyan-500/20 text-cyan-400 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Hourglass className="w-3 h-3" />
                Capsule: {formatCountdown(capsuleDelayMs)} ×
              </button>
            )}
            {peekOnceMode && (
              <button
                type="button"
                onClick={() => setPeekOnceMode(false)}
                className="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-400 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Flame className="w-3 h-3" />
                Peek-Once Burn ×
              </button>
            )}
            {whisperMaskMode && (
              <button
                type="button"
                onClick={() => setWhisperMaskMode(false)}
                className="px-2.5 py-1 rounded-xl bg-violet-500/20 text-violet-300 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Whisper Mask ×
              </button>
            )}
          </div>
        )}

        {/* Time-Locked Capsule Delay Picker */}
        <AnimatePresence>
          {showCapsulePicker && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="mb-2 p-2.5 rounded-2xl bg-black/5 dark:bg-white/8 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            >
              <span className="text-[11px] font-semibold text-cyan-400 px-1 shrink-0">
                Unlock in:
              </span>
              {[
                { label: 'Off', ms: 0 },
                { label: '1 min', ms: 60 * 1000 },
                { label: '15 min', ms: 15 * 60 * 1000 },
                { label: '1 hour', ms: 60 * 60 * 1000 },
                { label: '6 hours', ms: 6 * 60 * 60 * 1000 },
              ].map((opt) => (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => {
                    setCapsuleDelayMs(opt.ms);
                    setShowCapsulePicker(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    capsuleDelayMs === opt.ms
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-black/10 dark:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Send Long-Press Mode Selector Popup ([Normal] [Ghost Message]) */}
        <AnimatePresence>
          {showSendModeMenu && canUseGhost && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              className="absolute bottom-16 right-3 z-30 cipher-glass-sheet rounded-2xl p-2 flex items-center gap-2 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => {
                  setGhostMode(null);
                  setShowSendModeMenu(false);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  !ghostMode
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10'
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => {
                  setGhostMode('once_seen');
                  setShowSendModeMenu(false);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  ghostMode
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-cyan-500/20 text-cyan-200'
                }`}
              >
                <Ghost className="w-3.5 h-3.5" />
                Ghost Message
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {blockedByPeer ? (
          <div className="py-2 space-y-2">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-semibold text-amber-400">
                You&apos;re blocked. You can send up to 5 Request Messages.
              </span>
              <span className="font-mono-tabular text-[11px] opacity-80">
                {blockedByPeer.request_count || 0}/5 used
              </span>
            </div>

            {!blockedByPeer.allow_requests ? (
              <p className="text-xs text-rose-400 text-center py-1">
                Requests are blocked for this contact.
              </p>
            ) : (blockedByPeer.request_count || 0) >= 5 ? (
              <p className="text-xs text-rose-400 text-center py-1">
                No more requests. Wait for unblock.
              </p>
            ) : blockedByPeer.last_request_at_ms &&
              blockedByPeer.last_request_at_ms + BLOCK_REQUEST_COOLDOWN_MS >
                nowMs ? (
              <p className="text-xs text-amber-300 text-center py-1 font-mono-tabular">
                <LiveCountdownText
                  targetMs={
                    blockedByPeer.last_request_at_ms + BLOCK_REQUEST_COOLDOWN_MS
                  }
                  mode="hhmm"
                  prefix="Next request in "
                />
              </p>
            ) : (
              <form
                onSubmit={handleSendBlockSecondChance}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={320}
                  value={blockReqDraft}
                  onChange={(e) => setBlockReqDraft(e.target.value)}
                  placeholder={`Send Request ${(blockedByPeer.request_count || 0) + 1}/5...`}
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/10 border border-amber-400/30 text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!blockReqDraft.trim() || sendingBlockReq}
                  className="min-h-[44px] px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                >
                  {sendingBlockReq ? 'Sending...' : 'Send Request'}
                </button>
              </form>
            )}
          </div>
        ) : isChatFrozen ? (
          <div className="text-center py-2.5 px-3 rounded-2xl bg-rose-500/10 border border-rose-400/25 text-xs text-rose-300 font-medium">
            This thread is frozen under Cipher SOS. Evidence preserved; new messages locked.
          </div>
        ) : isBlocked ? (
          <div className="text-center py-2 text-xs text-rose-400">
            You blocked this contact. Unblock in Chat Info to resume messaging.
          </div>
        ) : (
          <form onSubmit={handleSendText} className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImagePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] min-w-[38px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Send encrypted photo"
              title="Gallery"
            >
              <ImageIcon className="w-5 h-5" />
            </button>

            <div ref={specialsMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setSpecialsMenuOpen((v) => !v)}
                className={`relative min-h-[42px] min-w-[38px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  specialsMenuOpen ||
                  ghostMode ||
                  peekOnceMode ||
                  capsuleDelayMs > 0 ||
                  whisperMaskMode ||
                  showCapsulePicker
                    ? 'bg-emerald-500/18 text-emerald-500 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
                aria-label="Special message options"
                aria-expanded={specialsMenuOpen}
                title="Specials"
              >
                <Sparkles className="w-4 h-4" />
                {(ghostMode ||
                  peekOnceMode ||
                  capsuleDelayMs > 0 ||
                  whisperMaskMode) && (
                  <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>

              <AnimatePresence>
                {specialsMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-0 bottom-[calc(100%+10px)] w-60 rounded-2xl cipher-glass-sheet cipher-glass-refraction border border-black/10 dark:border-white/15 p-1.5 shadow-2xl z-30 space-y-0.5"
                  >
                    <p className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Specials
                    </p>

                    {canUseGhost && (
                      <button
                        type="button"
                        onClick={() => {
                          setGhostMode((g) => (g ? null : 'once_seen'));
                          setSpecialsMenuOpen(false);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          <Ghost className="w-4 h-4 text-cyan-400" />
                          <span>Ghost Message</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                            ghostMode
                              ? 'bg-cyan-500/20 text-cyan-400'
                              : 'bg-black/5 dark:bg-white/10 text-slate-400'
                          }`}
                        >
                          {ghostMode ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setPeekOnceMode((v) => !v);
                        setSpecialsMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Flame className="w-4 h-4 text-amber-400" />
                        <span>Peek-Once Burn</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                          peekOnceMode
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-black/5 dark:bg-white/10 text-slate-400'
                        }`}
                      >
                        {peekOnceMode ? 'On' : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowCapsulePicker((v) => !v);
                        setSpecialsMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Hourglass className="w-4 h-4 text-cyan-400" />
                        <span>Time-Locked Capsule</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                          capsuleDelayMs > 0
                            ? 'bg-cyan-500/20 text-cyan-400'
                            : 'bg-black/5 dark:bg-white/10 text-slate-400'
                        }`}
                      >
                        {capsuleDelayMs > 0
                          ? formatCountdown(capsuleDelayMs)
                          : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setWhisperMaskMode((v) => !v);
                        setSpecialsMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Sparkles className="w-4 h-4 text-violet-400" />
                        <span>Whisper Mask</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                          whisperMaskMode
                            ? 'bg-violet-500/20 text-violet-300'
                            : 'bg-black/5 dark:bg-white/10 text-slate-400'
                        }`}
                      >
                        {whisperMaskMode ? 'On' : 'Off'}
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {recording ? (
              <div className="flex-1 h-11 px-4 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-between text-xs text-rose-400 font-medium">
                <span>Recording voice note...</span>
                <span className="font-mono-tabular">
                  {Math.floor(recordMs / 1000)}s / 45s
                </span>
              </div>
            ) : (
              <input
                ref={composerInputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  ghostMode ? 'Send a Ghost Message...' : 'Encrypted message...'
                }
                className="flex-1 min-w-0 h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/10 border border-black/5 dark:border-white/12 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            )}

            {draft.trim() ? (
              <motion.button
                type="submit"
                whileTap={{ scale: 0.92 }}
                disabled={sending}
                onPointerDown={() => {
                  if (!canUseGhost) return;
                  sendLongPressTimerRef.current = window.setTimeout(() => {
                    setShowSendModeMenu(true);
                  }, 420);
                }}
                onPointerUp={() => {
                  if (sendLongPressTimerRef.current) {
                    clearTimeout(sendLongPressTimerRef.current);
                    sendLongPressTimerRef.current = null;
                  }
                }}
                onPointerLeave={() => {
                  if (sendLongPressTimerRef.current) {
                    clearTimeout(sendLongPressTimerRef.current);
                    sendLongPressTimerRef.current = null;
                  }
                }}
                onContextMenu={(e) => {
                  if (canUseGhost) {
                    e.preventDefault();
                    setShowSendModeMenu(true);
                  }
                }}
                className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
                  ghostMode
                    ? 'bg-[radial-gradient(5px_2.5px_at_24%_20%,rgba(255,255,255,0.98)_0%,transparent_100%),linear-gradient(164deg,#67e8f9_0%,#22d3ee_55%,#0891b2_100%)] border border-cyan-100/85 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.85),inset_0_-1px_0_rgba(8,51,68,0.28),0_6px_16px_-3px_rgba(6,182,212,0.45)] hover:brightness-105 text-slate-950'
                    : 'cipher-water-btn text-slate-950'
                }`}
                aria-label="Send message (hold for Ghost Message)"
              >
                {ghostMode ? (
                  <Ghost className="w-4 h-4" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </motion.button>
            ) : (
              <button
                type="button"
                onClick={toggleVoiceRecording}
                className={`cipher-press min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  recording
                    ? 'bg-rose-500 text-white animate-pulse shadow-[0_0_14px_rgba(244,63,94,0.6)]'
                    : 'cipher-glass-surface cipher-glass-refraction text-slate-700 dark:text-slate-200 hover:brightness-105'
                }`}
                aria-label={recording ? 'Stop voice recording' : 'Record voice note'}
              >
                {recording ? (
                  <Square className="w-4 h-4 fill-current" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            )}
          </form>
        )}
        </footer>
        )}
      </div>

      {/* Long-Press Message Action Menu (Cipher Glass): [Edit] [Trace] [Vanish] */}
      <AnimatePresence>
        {menuMessage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setMenuMessage(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-2 sm:hidden" />

              {!menuMessage.vanishedForAll &&
                !menuMessage.vanishedFor?.includes(uid) && (
                  <div className="flex items-center justify-between px-2 py-2 rounded-2xl bg-black/5 dark:bg-white/8">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleReaction(menuMessage, emoji)}
                        className="min-h-[40px] min-w-[40px] rounded-xl text-xl hover:scale-125 transition-transform cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

              <div className="grid grid-cols-3 gap-2">
                {canEditMessage(menuMessage) && (
                  <button
                    type="button"
                    onClick={() => handleStartEdit(menuMessage)}
                    className="min-h-[48px] rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex flex-col items-center justify-center gap-1 text-xs font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 text-emerald-400" />
                    Edit
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const target = menuMessage;
                    setMenuMessage(null);
                    setTraceTarget(target);
                  }}
                  className="min-h-[48px] rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex flex-col items-center justify-center gap-1 text-xs font-semibold cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-cyan-400" />
                  Trace
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = menuMessage;
                    setMenuMessage(null);
                    setVanishTarget(target);
                  }}
                  className="min-h-[48px] rounded-2xl bg-rose-500/12 hover:bg-rose-500/20 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-rose-500 dark:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Vanish
                </button>
              </div>

              {!menuMessage.vanishedForAll &&
                !menuMessage.vanishedFor?.includes(uid) &&
                !menuMessage.is_ghost && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = menuMessage;
                        setMenuMessage(null);
                        triggerReplyToMessage(target);
                      }}
                      className="min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
                    >
                      <Reply className="w-4 h-4" />
                      Reply
                    </button>
                    {menuMessage.decryptedText && !menuMessage.peekOnce && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            menuMessage.decryptedText || ''
                          );
                          setMenuMessage(null);
                        }}
                        className="min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                        Copy
                      </button>
                    )}

                    {!menuMessage.peekOnce && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const snippet =
                              menuMessage.decryptedText ||
                              (menuMessage.kind === 'image'
                                ? '📷 Encrypted Photo'
                                : menuMessage.kind === 'voice'
                                ? '🎤 Voice Note'
                                : 'Encrypted Message');
                            const target = menuMessage;
                            setMenuMessage(null);
                            await toggleStarMessage(
                              chat.id,
                              target.id,
                              snippet.slice(0, 120)
                            );
                          }}
                          className="min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              starredIdSet.has(menuMessage.id)
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-amber-400'
                            }`}
                          />
                          {starredIdSet.has(menuMessage.id) ? 'Unstar' : 'Star'}
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            const target = menuMessage;
                            const isPinned =
                              chat.pinnedMessageId === target.id;
                            const preview =
                              target.decryptedText ||
                              (target.kind === 'image'
                                ? '📷 Encrypted Photo'
                                : target.kind === 'voice'
                                ? '🎤 Voice Note'
                                : 'Pinned message');
                            setMenuMessage(null);
                            await togglePinMessageInChat(
                              chat.id,
                              isPinned ? undefined : target.id,
                              isPinned ? undefined : preview.slice(0, 140)
                            );
                          }}
                          className="min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
                        >
                          <Pin className="w-4 h-4 text-emerald-400" />
                          {chat.pinnedMessageId === menuMessage.id
                            ? 'Unpin'
                            : 'Pin'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const target = menuMessage;
                            setMenuMessage(null);
                            setForwardQuery('');
                            setForwardTargetMsg(target);
                          }}
                          className="col-span-2 min-h-[44px] rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/25 text-emerald-500 dark:text-emerald-300 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
                        >
                          <Forward className="w-4 h-4" />
                          Forward to Chat
                        </button>
                      </>
                    )}
                  </div>
                )}

              <button
                type="button"
                onClick={() => setMenuMessage(null)}
                className="w-full min-h-[42px] rounded-2xl text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Vanish Submenu */}
      <AnimatePresence>
        {vanishTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setVanishTarget(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-2 sm:hidden" />
              <h3 className="font-display text-base font-semibold">
                Vanish Message
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vanished messages cannot be recovered.
              </p>

              {canVanishForAll(vanishTarget) && (
                <button
                  type="button"
                  onClick={() => handleVanishForAll(vanishTarget)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-semibold flex items-center justify-between cursor-pointer"
                >
                  <span>Vanish for All</span>
                  <Clock className="w-4 h-4 opacity-80" />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleVanishForMe(vanishTarget)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-sm font-semibold flex items-center justify-between cursor-pointer"
              >
                <span>Vanish for Me</span>
                <Trash2 className="w-4 h-4 text-rose-400" />
              </button>

              <button
                type="button"
                onClick={() => setVanishTarget(null)}
                className="w-full min-h-[42px] rounded-2xl text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {traceTarget && (
        <Suspense fallback={null}>
          <MessageTraceSheet
            message={traceTarget}
            chat={chat}
            onClose={() => setTraceTarget(null)}
          />
        </Suspense>
      )}

      {showInfo && (
        <Suspense fallback={null}>
          <ChatInfoSheet chat={chat} onClose={() => setShowInfo(false)} />
        </Suspense>
      )}

      {/* Take a Breath Full-Screen Overlay */}
      <AnimatePresence>
        {showBreathOverlay && activeCoolingBlock?.auto_unblock_at_ms && (
          <TakeABreathOverlay
            peerHandle={chatTitle}
            autoUnblockAtMs={activeCoolingBlock.auto_unblock_at_ms}
            existingNotes={myPrivateUser?.loverPrivateNotes?.[peerUid] || []}
            onSavePrivateNote={(note) => saveLoverPrivateNote(peerUid, note)}
            onClose={() => setShowBreathOverlay(false)}
          />
        )}
      </AnimatePresence>

      {/* Ghost Message Report Modal (Saves Encrypted Snapshot for 24h & Deletes Message) */}
      <AnimatePresence>
        {reportTargetMsg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            onClick={() => setReportTargetMsg(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet w-full max-w-sm rounded-3xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-rose-400">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="font-display text-base font-bold">
                  Report Ghost Message
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Creates a 24-hour encrypted report snapshot and immediately burns the Ghost Message from chat.
              </p>
              <textarea
                rows={3}
                maxLength={240}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason for reporting..."
                className="w-full p-3 rounded-2xl bg-black/25 border border-white/15 text-xs focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setReportTargetMsg(null)}
                  className="flex-1 min-h-[42px] rounded-xl bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const target = reportTargetMsg;
                    setReportTargetMsg(null);
                    await reportAndDeleteGhostMessage(
                      chat.id,
                      target,
                      reportReason || 'Abusive Ghost Message'
                    );
                    showTimedNotice('Encrypted report saved for 24h & message removed.');
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Report &amp; Burn
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Forward to Chat Modal */}
      <AnimatePresence>
        {forwardTargetMsg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setForwardTargetMsg(null)}
          >
            <motion.div
              initial={{ y: 28, opacity: 0, scale: 0.97 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 28, opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[80dvh] flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Forward className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display text-base font-semibold">
                    Forward Message
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setForwardTargetMsg(null)}
                  className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <input
                type="text"
                value={forwardQuery}
                onChange={(e) => setForwardQuery(e.target.value)}
                placeholder="Search chat to forward..."
                className="w-full h-10 px-3.5 rounded-2xl bg-black/5 dark:bg-white/10 border border-black/5 dark:border-white/12 text-xs focus:outline-none"
              />

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {chats
                  .filter((c) => c.id !== chat.id && !isChatSealed(c.id))
                  .filter((c) => {
                    if (!forwardQuery.trim()) return true;
                    const pUid =
                      c.type === 'direct'
                        ? c.participantIds.find((p) => p !== uid) || uid
                        : '';
                    const label =
                      c.type === 'group'
                        ? c.title || 'Encrypted Group'
                        : formatHandle(usersMap[pUid], contactNicknames);
                    return label
                      .toLowerCase()
                      .includes(forwardQuery.toLowerCase());
                  })
                  .map((c) => {
                    const pUid =
                      c.type === 'direct'
                        ? c.participantIds.find((p) => p !== uid) || uid
                        : '';
                    const peerUser = pUid ? usersMap[pUid] : undefined;
                    const title =
                      c.type === 'group'
                        ? c.title || 'Encrypted Group'
                        : formatHandle(peerUser, contactNicknames);
                    const photo =
                      c.type === 'group'
                        ? c.avatarUrl
                        : getEffectiveAvatarUrl(
                            peerUser,
                            uid,
                            acceptedContactIds,
                            myPrivateUser?.blockedUserIds
                          );
                    const busy = forwardBusyId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={Boolean(forwardBusyId)}
                        onClick={async () => {
                          setForwardBusyId(c.id);
                          try {
                            await forwardMessageToChat(c.id, forwardTargetMsg);
                            setForwardTargetMsg(null);
                            showTimedNotice(`Forwarded to ${title}`);
                          } catch {
                            showTimedNotice('Unable to forward to this chat.');
                          } finally {
                            setForwardBusyId(null);
                          }
                        }}
                        className="w-full p-2.5 rounded-2xl bg-black/5 dark:bg-white/6 hover:bg-emerald-500/15 flex items-center justify-between gap-3 cursor-pointer text-left transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={title} photoURL={photo} size="sm" />
                          <span className="text-sm font-medium truncate">
                            {title}
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500 text-slate-950 text-[11px] font-semibold flex items-center gap-1 shrink-0">
                          <Check className="w-3 h-3" />
                          {busy ? 'Sending...' : 'Send'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lightboxUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute top-6 right-6 min-h-[44px] min-w-[44px] rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close Lightbox"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.img
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.94 }}
              src={lightboxUrl}
              alt="Full encrypted view"
              className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>
      <FullscreenDpModal
        open={showDpModal}
        user={peer || null}
        onClose={() => setShowDpModal(false)}
      />
    </div>
  );
};
