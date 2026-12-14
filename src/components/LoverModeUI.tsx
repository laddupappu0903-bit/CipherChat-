import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Heart,
  Music,
  NotebookPen,
  Pause,
  ShieldAlert,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import { startCalmSongLoop } from '../lib/sound';
import { LoverPair } from '../types/cipher';

export function formatMmSs(msRemaining: number): string {
  const clamped = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface LoverInviteCardProps {
  pair: LoverPair;
  currentUid: string;
  peerHandle: string;
  onAccept: () => void;
  onDecline: () => void;
}

export const LoverInviteCard: React.FC<LoverInviteCardProps> = ({
  pair,
  currentUid,
  peerHandle,
  onAccept,
  onDecline,
}) => {
  const isInitiator = pair.initiator_id === currentUid;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      style={{
        background: 'linear-gradient(135deg, #FF6B9D 0%, #FFA07A 100%)',
      }}
      className="rounded-3xl p-4 text-white shadow-xl border border-white/30"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ scale: [1, 1.18, 1] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
            className="w-11 h-11 rounded-2xl bg-white/25 backdrop-blur-md flex items-center justify-center shrink-0"
          >
            <Heart className="w-6 h-6 fill-white text-white" />
          </motion.div>
          <div>
            <h4 className="font-display text-base font-bold leading-tight">
              Lover Mode?
            </h4>
            <p className="text-xs text-white/90 mt-0.5">
              {isInitiator
                ? `Waiting for ${peerHandle} to accept mutual Lover Mode.`
                : `${peerHandle} invited you to mutual Lover Mode (15-min cooling sanctuary).`}
            </p>
          </div>
        </div>
      </div>

      {!isInitiator ? (
        <div className="grid grid-cols-2 gap-2.5 mt-3.5">
          <button
            type="button"
            onClick={onDecline}
            className="min-h-[40px] rounded-2xl bg-black/20 hover:bg-black/30 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            Decline
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="min-h-[40px] rounded-2xl bg-white text-[#D6336C] hover:bg-white/95 text-xs font-bold flex items-center justify-center gap-1.5 shadow cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Accept
          </button>
        </div>
      ) : (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onDecline}
            className="px-3.5 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 text-xs font-semibold cursor-pointer"
          >
            Cancel Invite
          </button>
        </div>
      )}
    </motion.div>
  );
};

interface LoverSafetyBannerProps {
  pair: LoverPair;
  needsMonthlyConfirm: boolean;
  onConfirm: () => void;
  onTurnOff: () => void;
}

export const LoverSafetyBanner: React.FC<LoverSafetyBannerProps> = ({
  pair,
  needsMonthlyConfirm,
  onConfirm,
  onTurnOff,
}) => {
  if (!pair.paused_needs_confirm && !needsMonthlyConfirm) return null;

  return (
    <div className="rounded-2xl p-3.5 bg-[#26121C] border border-rose-400/35 text-rose-100 space-y-2.5 shadow-lg">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <p className="font-semibold text-white">
            {pair.paused_needs_confirm
              ? 'Lover Mode paused after 3 auto-unblocks in 24h'
              : '30-Day Mutual Lover Mode Check-In'}
          </p>
          <p className="text-rose-200/80 mt-0.5">
            {pair.paused_needs_confirm
              ? 'Keep Lover Mode active or turn it off for standard privacy controls?'
              : 'Please re-confirm that both of you still want Lover Mode enabled.'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 justify-end">
        <button
          type="button"
          onClick={onTurnOff}
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
        >
          Turn Off
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
        >
          Keep Lover Mode ON
        </button>
      </div>
    </div>
  );
};

interface LoverBlockedScreenProps {
  autoUnblockAtMs: number;
  blockedByMe: boolean;
  peerHandle: string;
  onOpenTakeABreath: () => void;
  onTurnOffLoverMode: () => void;
}

export const LoverBlockedScreen: React.FC<LoverBlockedScreenProps> = ({
  autoUnblockAtMs,
  blockedByMe,
  peerHandle,
  onOpenTakeABreath,
  onTurnOffLoverMode,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const totalMs = 15 * 60 * 1000;
  const remainingMs = Math.max(0, autoUnblockAtMs - nowMs);
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / totalMs));
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      style={{ backgroundColor: '#1A0F14' }}
      className="rounded-3xl p-6 text-white border border-rose-400/25 shadow-2xl flex flex-col items-center text-center space-y-4"
    >
      <div className="relative w-36 h-36 flex items-center justify-center">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132">
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="rgba(255, 107, 157, 0.16)"
            strokeWidth="7"
          />
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="url(#loverRingGrad)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
          <defs>
            <linearGradient id="loverRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF6B9D" />
              <stop offset="100%" stopColor="#FFA07A" />
            </linearGradient>
          </defs>
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.div
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <Heart className="w-6 h-6 text-[#FF6B9D] fill-[#FF6B9D]" />
          </motion.div>
          <span className="font-mono-tabular text-lg font-bold mt-1">
            {formatMmSs(remainingMs)}
          </span>
        </div>
      </div>

      <div className="space-y-1">
        <h3 className="font-display text-xl font-bold text-white">
          Take a breath.
        </h3>
        <p className="text-xs text-rose-200/80 max-w-xs">
          {blockedByMe
            ? `You paused this chat with ${peerHandle}. Lover Mode will auto-unblock in ${formatMmSs(
                remainingMs
              )}.`
            : `Chat will open again in 15 mins (${formatMmSs(remainingMs)} remaining).`}
        </p>
      </div>

      <div className="w-full flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenTakeABreath}
          style={{
            background: 'linear-gradient(135deg, #FF6B9D 0%, #FFA07A 100%)',
          }}
          className="w-full min-h-[44px] rounded-2xl text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          Take a Breath
        </button>

        <button
          type="button"
          onClick={onTurnOffLoverMode}
          className="w-full min-h-[40px] rounded-2xl bg-white/8 hover:bg-white/14 text-rose-200/85 text-xs font-semibold cursor-pointer"
        >
          Turn Off Lover Mode
        </button>
      </div>
    </div>
  );
};

interface TakeABreathOverlayProps {
  peerHandle: string;
  autoUnblockAtMs: number;
  existingNotes: string[];
  onSavePrivateNote: (note: string) => Promise<void>;
  onClose: () => void;
}

export const TakeABreathOverlay: React.FC<TakeABreathOverlayProps> = ({
  peerHandle,
  autoUnblockAtMs,
  existingNotes,
  onSavePrivateNote,
  onClose,
}) => {
  const [songPlaying, setSongPlaying] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!songPlaying) return;
    const stop = startCalmSongLoop();
    return () => stop();
  }, [songPlaying]);

  const handleSave = async () => {
    const trimmed = noteDraft.trim();
    if (!trimmed || savingNote) return;
    setSavingNote(true);
    try {
      await onSavePrivateNote(trimmed);
      setNoteDraft('');
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 2500);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{ backgroundColor: '#1A0F14' }}
      className="fixed inset-0 z-50 flex flex-col justify-between p-5 text-white overflow-y-auto pt-safe pb-safe"
    >
      <div className="max-w-md w-full mx-auto space-y-5 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-rose-300">
            <Heart className="w-5 h-5 fill-[#FF6B9D] text-[#FF6B9D]" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Cooling Sanctuary · {formatMmSs(autoUnblockAtMs - nowMs)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
            aria-label="Close Take a Breath"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-center space-y-2 py-3">
          <motion.div
            animate={{ scale: [1, 1.18, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            className="w-20 h-20 mx-auto rounded-full bg-[#FF6B9D]/20 border border-[#FF6B9D]/45 flex items-center justify-center"
          >
            <Heart className="w-8 h-8 text-[#FF6B9D] fill-[#FF6B9D]" />
          </motion.div>
          <h2 className="font-display text-2xl font-bold">Take a breath.</h2>
          <p className="text-xs text-rose-200/80">
            Pause with {peerHandle}. Chat opens gently in{' '}
            {formatMmSs(autoUnblockAtMs - nowMs)}.
          </p>
        </div>

        {/* Play Calm Song */}
        <button
          type="button"
          onClick={() => setSongPlaying((s) => !s)}
          className={`w-full min-h-[48px] px-4 rounded-2xl border flex items-center justify-between text-xs font-semibold cursor-pointer transition-colors ${
            songPlaying
              ? 'bg-[#FF6B9D]/25 border-[#FF6B9D]/55 text-white'
              : 'bg-white/6 border-white/15 text-rose-100'
          }`}
        >
          <span className="flex items-center gap-2.5">
            {songPlaying ? (
              <Pause className="w-4 h-4 text-[#FFA07A]" />
            ) : (
              <Music className="w-4 h-4 text-[#FF6B9D]" />
            )}
            Play calm song
          </span>
          <span className="text-[11px] opacity-80 flex items-center gap-1">
            {songPlaying ? (
              <>Playing Ambient Chords</>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" /> Tap to play
              </>
            )}
          </span>
        </button>

        {/* Reflection Prompt + Private Note */}
        <div className="rounded-3xl p-4 bg-white/6 border border-white/12 space-y-3">
          <div className="flex items-center gap-2 text-rose-200">
            <NotebookPen className="w-4 h-4 text-[#FFA07A]" />
            <p className="text-xs font-semibold">Why are we fighting?</p>
          </div>
          <textarea
            rows={4}
            maxLength={500}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Write a private note to clear your mind (only you can read this)..."
            className="w-full p-3 rounded-2xl bg-black/35 border border-white/12 text-xs text-white placeholder:text-rose-200/45 focus:outline-none focus:border-[#FF6B9D]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-300">
              {savedFlag ? 'Saved privately to your vault' : 'Private only to you'}
            </span>
            <button
              type="button"
              disabled={!noteDraft.trim() || savingNote}
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-xs font-semibold cursor-pointer"
            >
              {savingNote ? 'Saving...' : 'Write private note'}
            </button>
          </div>

          {existingNotes.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5 max-h-28 overflow-y-auto">
              {existingNotes.slice(-3).map((n, idx) => (
                <p
                  key={idx}
                  className="text-[11px] text-rose-100/80 bg-black/25 rounded-xl px-3 py-1.5"
                >
                  {n}
                </p>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          style={{
            background: 'linear-gradient(135deg, #FF6B9D 0%, #FFA07A 100%)',
          }}
          className="w-full min-h-[48px] rounded-2xl text-white text-sm font-bold shadow-xl cursor-pointer"
        >
          I&apos;ll wait
        </button>
      </div>
    </motion.div>
  );
};
