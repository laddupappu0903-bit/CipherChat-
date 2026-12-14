import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ShieldCheck,
  Clock,
  Lock,
  Unlock,
  Heart,
  Ban,
  Users,
  CheckCircle2,
  KeyRound,
  Palette,
  Bell,
  Volume2,
  Sparkles,
  ShieldAlert,
  UserMinus,
  LogOut,
  Edit3,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computeSafetyNumber,
  VAULT_PIN_MAX_LENGTH,
  VAULT_PIN_MIN_LENGTH,
} from '../lib/crypto';
import { resolveUserPulse } from '../lib/presence';
import { isDecoyChatId } from '../lib/decoy';
import { formatHandle, getEffectiveAvatarUrl } from '../lib/usernames';
import {
  NOTIFICATION_SOUND_OPTIONS,
  playNotificationSound,
} from '../lib/sound';
import {
  LOVER_THIRTY_DAYS_MS,
  useCipher,
} from '../context/CipherContext';
import {
  BubblePhysicsType,
  ChatRoom,
  NotificationMode,
  NotificationPopupStyle,
  NotificationSoundId,
} from '../types/cipher';
import { Avatar } from './Avatar';
import { WaterDropSegmented } from './WaterDropSegmented';
import { FullscreenDpModal } from './FullscreenDpModal';
import { MySpaceStudio } from './MySpaceStudio';
import { LoverInviteCard, LoverSafetyBanner } from './LoverModeUI';

interface ChatInfoSheetProps {
  chat: ChatRoom;
  onClose: () => void;
}

const DISAPPEARING_OPTIONS: { label: string; sec: 0 | 86400 | 604800 | 7776000 }[] = [
  { label: 'Off', sec: 0 },
  { label: '24 Hours', sec: 86400 },
  { label: '7 Days', sec: 604800 },
  { label: '90 Days', sec: 7776000 },
];

const LOVER_MOODS = ['Devoted', 'Missing You', 'Date Night', 'Soft Orbit'];

export const ChatInfoSheet: React.FC<ChatInfoSheetProps> = ({
  chat,
  onClose,
}) => {
  const {
    firebaseUser,
    myPublicUser,
    usersMap,
    acceptedContactIds,
    myPublicKeyJwk,
    myPrivateUser,
    hasVaultAuthConfigured,
    setupVaultPin,
    isChatSealed,
    toggleSealChat,
    toggleLoverMode,
    getLoverPairWith,
    sendLoverModeInvite,
    respondToLoverInvite,
    turnOffLoverMode,
    confirmLoverPairActive,
    getActiveBlockWith,
    getChatNotificationConfig,
    updateChatNotification,
    toggleCloseCircle,
    blockUser,
    unblockUser,
    markSafetyNumberVerified,
    isPeerKeyChanged,
    acceptPeerKeyChange,
    triggerCipherSos,
    renameSavedContact,
    leaveGroupChat,
    removeGroupMember,
    isDecoyActive,
    updateBubblePhysics,
  } = useCipher();

  const uid = firebaseUser?.uid || '';
  const isDecoyThread = isDecoyActive || isDecoyChatId(chat.id);
  const peerUid =
    chat.type === 'direct'
      ? chat.participantIds.find((p) => p !== uid) || uid
      : '';
  const peer = peerUid ? usersMap[peerUid] : undefined;
  const contactNicknames = myPrivateUser?.contactNicknames;
  const isGroupAdmin =
    chat.type === 'group' && chat.createdBy === uid;

  const [safetyNumber, setSafetyNumber] = useState<string>('');
  const [savingTimer, setSavingTimer] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [showThemeStudio, setShowThemeStudio] = useState(false);
  const [showDpModal, setShowDpModal] = useState(false);
  const [aliasDraft, setAliasDraft] = useState(
    (peerUid && contactNicknames?.[peerUid]) || ''
  );
  const [aliasSaved, setAliasSaved] = useState(false);
  const [sosBusy, setSosBusy] = useState(false);
  const [sosNotice, setSosNotice] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);

  const sealed = isChatSealed(chat.id);
  const activeBlocks = peerUid
    ? getActiveBlockWith(peerUid)
    : { blockedByMe: null, blockedByPeer: null };
  const isBlocked = peerUid
    ? Boolean(
        myPrivateUser?.blockedUserIds?.includes(peerUid) ||
          activeBlocks.blockedByMe
      )
    : false;
  const loverPair = peerUid ? getLoverPairWith(peerUid) : null;
  const chatNotif = getChatNotificationConfig(chat.id);
  const isInCloseCircle = peerUid
    ? Boolean(myPrivateUser?.closeCircleIds?.includes(peerUid))
    : false;
  const keyChanged = peerUid ? isPeerKeyChanged(peerUid) : false;
  const isVerified =
    peerUid &&
    !keyChanged &&
    peer?.keyFingerprint &&
    myPrivateUser?.verifiedSafetyNumbers?.[peerUid] === peer.keyFingerprint;

  useEffect(() => {
    if (chat.type === 'direct' && myPublicKeyJwk && peer?.publicKeyJwk) {
      computeSafetyNumber(uid, myPublicKeyJwk, peer.uid, peer.publicKeyJwk).then(
        setSafetyNumber
      );
    }
  }, [chat.type, uid, myPublicKeyJwk, peer]);

  const handleTimerChange = async (sec: 0 | 86400 | 604800 | 7776000) => {
    setSavingTimer(true);
    try {
      await updateDoc(doc(db, 'chats', chat.id), {
        disappearingDurationSec: sec,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${chat.id}`);
    } finally {
      setSavingTimer(false);
    }
  };

  const handleSealClick = async () => {
    if (!sealed && !hasVaultAuthConfigured) {
      setPinDraft('');
      setPinError('');
      setShowPinSetup(true);
      return;
    }
    await toggleSealChat(chat.id);
  };

  const handleSavePinAndSeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !/^\d+$/.test(pinDraft) ||
      pinDraft.length < VAULT_PIN_MIN_LENGTH ||
      pinDraft.length > VAULT_PIN_MAX_LENGTH
    ) {
      setPinError(
        `Enter a ${VAULT_PIN_MIN_LENGTH}–${VAULT_PIN_MAX_LENGTH} digit PIN.`
      );
      return;
    }
    setSavingPin(true);
    setPinError('');
    try {
      await setupVaultPin(pinDraft);
      await toggleSealChat(chat.id);
      setShowPinSetup(false);
      setPinDraft('');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to save PIN');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.85 }}
        className="cipher-glass-sheet cipher-glass-refraction relative w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[88dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-lg font-semibold">
            {chat.type === 'group' ? 'Group Vault Info' : 'Encrypted Thread Info'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Close Thread Info"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Identity Summary */}
        {(() => {
          const peerPulse =
            chat.type === 'direct' && peer
              ? resolveUserPulse({
                  target: peer,
                  myPublicUser,
                  viewerUid: uid,
                  acceptedContactIds,
                  blockedIds: myPrivateUser?.blockedUserIds,
                })
              : null;
          return (
            <div className="flex flex-col items-center text-center py-3 mb-5 border-b border-slate-200/70 dark:border-white/10">
              {chat.type === 'direct' && peer && !isDecoyThread ? (
                <button
                  type="button"
                  onClick={() => setShowDpModal(true)}
                  className="rounded-full cursor-pointer transition-transform active:scale-95"
                  aria-label="View profile photo fullscreen"
                >
                  <Avatar
                    name={formatHandle(peer, contactNicknames)}
                    photoURL={getEffectiveAvatarUrl(
                      peer,
                      uid,
                      acceptedContactIds,
                      myPrivateUser?.blockedUserIds
                    )}
                    size="xl"
                    loverMode={chat.loverMode}
                    pulse={peerPulse?.status}
                  />
                </button>
              ) : (
                <Avatar
                  name={
                    chat.type === 'group'
                      ? chat.title || 'Group'
                      : formatHandle(peer, contactNicknames)
                  }
                  photoURL={
                    chat.type === 'group'
                      ? chat.avatarUrl
                      : getEffectiveAvatarUrl(
                          peer,
                          uid,
                          acceptedContactIds,
                          myPrivateUser?.blockedUserIds
                        )
                  }
                  size="xl"
                  loverMode={chat.loverMode}
                  pulse={peerPulse?.status}
                />
              )}
              <h4 className="mt-3 font-display text-xl font-bold">
                {chat.type === 'group'
                  ? chat.title || 'Encrypted Group'
                  : formatHandle(peer, contactNicknames)}
              </h4>
              {peerPulse && (
                <p
                  className={`font-mono-tabular text-xs mt-0.5 ${
                    peerPulse.status === 'live'
                      ? 'text-emerald-500 dark:text-emerald-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {peerPulse.label}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {chat.type === 'group'
                  ? `${chat.participantIds.length} members · Epoch #${chat.roomKeyEpoch || 1} Room Key`
                  : peer?.about || 'Protected by CipherChat'}
              </p>
            </div>
          );
        })()}

        <div className="space-y-4">
          {/* Vault Lock Level 2: Seal This Chat */}
          {!isDecoyThread && (
            <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    {sealed ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Seal This Chat</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Hide preview behind biometric or Vault PIN
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSealClick}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    sealed
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-200 dark:bg-white/12 text-slate-800 dark:text-white'
                  }`}
                >
                  {sealed ? 'Sealed' : 'Seal Chat'}
                </button>
              </div>

              <AnimatePresence>
                {showPinSetup && !sealed && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSavePinAndSeal}
                    className="overflow-hidden pt-2 border-t border-black/8 dark:border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Create a 6–12 digit Vault PIN to seal this chat</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={VAULT_PIN_MAX_LENGTH}
                        value={pinDraft}
                        onChange={(e) => {
                          setPinDraft(
                            e.target.value
                              .replace(/\D/g, '')
                              .slice(0, VAULT_PIN_MAX_LENGTH)
                          );
                          setPinError('');
                        }}
                        placeholder="6–12 digit PIN"
                        className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-white/75 dark:bg-black/30 border border-black/10 dark:border-white/15 font-mono-tabular tracking-[0.2em] text-sm outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingPin || pinDraft.length < VAULT_PIN_MIN_LENGTH}
                        className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {savingPin ? 'Saving...' : 'Save & Seal'}
                      </button>
                    </div>
                    {pinError && <p className="text-xs text-rose-400">{pinError}</p>}
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Per-Person Alias / Private Handle */}
          {chat.type === 'direct' && peerUid && peerUid !== uid && !isDecoyThread && (
            <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-2.5">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold">Per-Person Handle (Private Alias)</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Visible only to you—overrides public @username across chats
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={aliasDraft}
                  onChange={(e) => {
                    setAliasDraft(e.target.value);
                    setAliasSaved(false);
                  }}
                  placeholder={peer?.username ? `@${peer.username}` : 'Private alias...'}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/70 dark:bg-black/30 border border-black/10 dark:border-white/15 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await renameSavedContact(peerUid, aliasDraft);
                    setAliasSaved(true);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  {aliasSaved ? 'Saved' : 'Save'}
                </button>
              </div>
            </div>
          )}

          {/* Independent Per-Chat My Space Theme */}
          <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/18 text-indigo-400 flex items-center justify-center shrink-0">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">Chat Theme</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your private wallpaper, bubble &amp; header look for this chat
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowThemeStudio(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-500 dark:text-indigo-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Customize
            </button>
          </div>

          {/* Per-Chat Bubble Physics Override */}
          <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <p className="text-sm font-semibold">Bubble Physics</p>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                {myPrivateUser?.chatBubblePhysics?.[chat.id]
                  ? myPrivateUser.chatBubblePhysics[chat.id]
                  : 'Inherit Global'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextMap = { ...(myPrivateUser?.chatBubblePhysics || {}) };
                  delete nextMap[chat.id];
                  updateBubblePhysics({ chatBubblePhysics: nextMap });
                }}
                className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  myPrivateUser?.chatBubblePhysics?.[chat.id] === undefined
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/60 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15'
                }`}
              >
                Inherit
              </button>
              {(['off', 'bounce', 'wobble', 'float', 'shake', 'pop'] as BubblePhysicsType[]).map(
                (phys) => {
                  const active = myPrivateUser?.chatBubblePhysics?.[chat.id] === phys;
                  return (
                    <button
                      key={phys}
                      type="button"
                      onClick={() => {
                        const nextMap = {
                          ...(myPrivateUser?.chatBubblePhysics || {}),
                          [chat.id]: phys,
                        };
                        updateBubblePhysics({ chatBubblePhysics: nextMap });
                      }}
                      className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white/60 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15'
                      }`}
                    >
                      {phys}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Mutual Lover Mode (1:1 Chats) */}
          {chat.type === 'direct' && peerUid && !isDecoyThread && (
            <div className="rounded-2xl p-4 bg-rose-500/8 border border-rose-400/25 space-y-3">
              {loverPair?.status === 'pending' ? (
                <LoverInviteCard
                  pair={loverPair}
                  currentUid={uid}
                  peerHandle={formatHandle(peer)}
                  onAccept={() =>
                    respondToLoverInvite(loverPair.id, chat.id, true)
                  }
                  onDecline={() =>
                    respondToLoverInvite(loverPair.id, chat.id, false)
                  }
                />
              ) : loverPair?.status === 'active' ? (
                <>
                  <LoverSafetyBanner
                    pair={loverPair}
                    needsMonthlyConfirm={
                      Date.now() - loverPair.last_confirmed_at_ms >
                      LOVER_THIRTY_DAYS_MS
                    }
                    onConfirm={() => confirmLoverPairActive(loverPair.id)}
                    onTurnOff={() => turnOffLoverMode(loverPair.id, chat.id)}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                        <Heart className="w-5 h-5 fill-rose-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">
                          Mutual Lover Mode
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          15-min calming sanctuary · Turn off anytime
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => turnOffLoverMode(loverPair.id, chat.id)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Turn Off
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {LOVER_MOODS.map((mood) => (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => toggleLoverMode(chat.id, true, mood)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          chat.loverModeMood === mood
                            ? 'bg-rose-500 text-white'
                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-200 hover:bg-rose-500/20'
                        }`}
                      >
                        {mood}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                      <Heart className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">Lover Mode</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Both must accept · 15-min gentle unblock cooldown
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      sendLoverModeInvite(peerUid, chat.id, 'Devoted')
                    }
                    className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#FF6B9D] to-[#FFA07A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Invite
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Per-Chat Notification Settings */}
          <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-sky-400" />
                <p className="text-sm font-semibold">Chat Notifications</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateChatNotification(chat.id, {
                    ...chatNotif,
                    vibrate: !chatNotif.vibrate,
                  })
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  chatNotif.vibrate
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-black/10 dark:bg-white/10 text-slate-400'
                }`}
              >
                Vibrate {chatNotif.vibrate ? 'On' : 'Off'}
              </button>
            </div>

            <WaterDropSegmented<NotificationMode>
              ariaLabel="Chat notification mode"
              layout="grid-3"
              size="sm"
              value={chatNotif.mode}
              onChange={(modeId) =>
                updateChatNotification(chat.id, {
                  ...chatNotif,
                  mode: modeId,
                })
              }
              options={[
                { id: 'all', label: 'All' },
                { id: 'mentions', label: '@Mentions' },
                { id: 'mute', label: 'Mute', tone: 'amber' },
              ]}
            />

            <div className="flex flex-wrap gap-1.5">
              {NOTIFICATION_SOUND_OPTIONS.map((snd) => (
                <button
                  key={snd.id}
                  type="button"
                  onClick={() => {
                    playNotificationSound(snd.id as NotificationSoundId);
                    updateChatNotification(chat.id, {
                      ...chatNotif,
                      sound: snd.id as NotificationSoundId,
                    });
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                    chatNotif.sound === snd.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-white/60 dark:bg-white/10'
                  }`}
                >
                  <Volume2 className="w-3 h-3" />
                  {snd.label}
                </button>
              ))}
            </div>

            <WaterDropSegmented<NotificationPopupStyle>
              ariaLabel="Notification popup style"
              layout="grid-3"
              size="xs"
              value={chatNotif.popupStyle}
              onChange={(style) =>
                updateChatNotification(chat.id, {
                  ...chatNotif,
                  popupStyle: style,
                })
              }
              options={[
                { id: 'banner', label: 'Banner' },
                { id: 'minimal', label: 'Minimal' },
                { id: 'silent', label: 'Silent' },
              ]}
            />
          </div>

          {/* Disappearing Messages */}
          <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-3">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              <p className="text-sm font-semibold">Disappearing Messages</p>
            </div>
            <WaterDropSegmented<0 | 86400 | 604800 | 7776000>
              ariaLabel="Disappearing messages timer"
              layout="grid-4"
              size="sm"
              tone="cyan"
              value={chat.disappearingDurationSec}
              onChange={(sec) => handleTimerChange(sec)}
              options={DISAPPEARING_OPTIONS.map((opt) => ({
                id: opt.sec,
                label: opt.label,
                disabled: savingTimer,
              }))}
            />
          </div>

          {/* 60-Digit Safety Number + Peer Key Change Alert */}
          {chat.type === 'direct' && safetyNumber && (
            <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <p className="text-sm font-semibold">60-Digit Safety Number</p>
                </div>
                {keyChanged ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Key Changed
                  </span>
                ) : isVerified ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified
                  </span>
                ) : null}
              </div>
              {keyChanged && (
                <div className="rounded-xl p-3 bg-amber-500/15 border border-amber-400/35 text-xs text-amber-700 dark:text-amber-200 space-y-2">
                  <p>
                    {formatHandle(peer, contactNicknames)}&apos;s identity key changed (e.g. reinstalled or restored a key backup). Compare the 60 digits below before trusting.
                  </p>
                  <button
                    type="button"
                    onClick={() => acceptPeerKeyChange(peerUid)}
                    className="min-h-[36px] px-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    Accept Updated Safety Number
                  </button>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-black/5 dark:bg-black/30 font-mono-tabular text-xs text-center tracking-wider">
                {safetyNumber.split(' ').map((block, i) => (
                  <span key={i}>{block}</span>
                ))}
              </div>
              {!isVerified && peer?.keyFingerprint && (
                <button
                  type="button"
                  onClick={() =>
                    markSafetyNumberVerified(peer.uid, peer.keyFingerprint!)
                  }
                  className="w-full min-h-[42px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-600 dark:text-emerald-300 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Mark Safety Number Verified
                </button>
              )}
            </div>
          )}

          {/* Group Participants + Member Removal & Group Key Rotation */}
          {chat.type === 'group' && (
            <div className="rounded-2xl p-4 bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400" />
                  <p className="text-sm font-semibold">
                    Participants ({chat.participantIds.length})
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular text-emerald-400">
                  Key Epoch #{chat.roomKeyEpoch || 1}
                </span>
              </div>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {chat.participantIds.map((pid) => {
                  const u = usersMap[pid];
                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={formatHandle(u, contactNicknames)}
                          photoURL={getEffectiveAvatarUrl(
                            u,
                            uid,
                            acceptedContactIds,
                            myPrivateUser?.blockedUserIds
                          )}
                          size="sm"
                        />
                        <span className="text-sm truncate">
                          {formatHandle(u, contactNicknames)}
                          {pid === uid ? ' (You)' : ''}
                        </span>
                      </div>
                      {isGroupAdmin && pid !== uid && !isDecoyThread && (
                        <button
                          type="button"
                          disabled={groupBusy}
                          onClick={async () => {
                            setGroupBusy(true);
                            try {
                              await removeGroupMember(chat.id, pid);
                            } finally {
                              setGroupBusy(false);
                            }
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <UserMinus className="w-3 h-3" />
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {!isDecoyThread && (
                <button
                  type="button"
                  disabled={groupBusy}
                  onClick={async () => {
                    setGroupBusy(true);
                    try {
                      await leaveGroupChat(chat.id);
                      onClose();
                    } finally {
                      setGroupBusy(false);
                    }
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Leave Group &amp; Rotate Room Key
                </button>
              )}
            </div>
          )}

          {/* Close Circle, One-Tap Cipher SOS & Block Actions (1:1) */}
          {chat.type === 'direct' && peerUid && peerUid !== uid && !isDecoyThread && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => toggleCloseCircle(peerUid)}
                  className={`min-h-[44px] rounded-2xl text-xs font-semibold border transition-colors cursor-pointer ${
                    isInCloseCircle
                      ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-600 dark:text-cyan-300'
                      : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10'
                  }`}
                >
                  {isInCloseCircle ? 'In Close Circle' : 'Add to Close Circle'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isBlocked ? unblockUser(peerUid) : blockUser(peerUid, false)
                  }
                  className="min-h-[44px] rounded-2xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-500 dark:text-rose-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  {isBlocked ? 'Unblock User' : 'Block User'}
                </button>
              </div>
              {(!isBlocked || activeBlocks.blockedByMe?.allow_requests !== false) && (
                <button
                  type="button"
                  onClick={() => blockUser(peerUid, true)}
                  className="w-full min-h-[40px] rounded-2xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/20 text-rose-400 cursor-pointer"
                >
                  Block Requests Too (Full Block)
                </button>
              )}
              {!chat.frozenBy && (
                <button
                  type="button"
                  disabled={sosBusy}
                  onClick={async () => {
                    setSosBusy(true);
                    try {
                      const res = await triggerCipherSos({
                        chat,
                        offenderUid: peerUid,
                        reason: 'Triggered from Chat Info',
                      });
                      setSosNotice(
                        res.sosSent
                          ? 'Cipher SOS triggered: contact blocked, chat frozen, encrypted evidence saved, and Trusted Contact alerted.'
                          : 'Cipher SOS triggered: contact blocked, chat frozen, and encrypted evidence saved.'
                      );
                    } finally {
                      setSosBusy(false);
                    }
                  }}
                  className="w-full min-h-[44px] rounded-2xl text-xs font-bold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white flex items-center justify-center gap-2 cursor-pointer shadow"
                >
                  <ShieldAlert className="w-4 h-4" />
                  {sosBusy
                    ? 'Activating Cipher SOS...'
                    : 'Cipher SOS · Block, Freeze & Alert'}
                </button>
              )}
              {sosNotice && (
                <p className="text-xs text-rose-400 bg-rose-500/12 border border-rose-400/25 rounded-xl px-3 py-2">
                  {sosNotice}
                </p>
              )}
            </div>
          )}
        </div>
      </motion.div>

      {showThemeStudio && (
        <MySpaceStudio
          targetChat={chat}
          onClose={() => setShowThemeStudio(false)}
          onPreviewInChatDone={() => onClose()}
        />
      )}

      <FullscreenDpModal
        open={showDpModal}
        user={peer || null}
        onClose={() => setShowDpModal(false)}
      />
    </motion.div>
  );
};
