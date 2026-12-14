import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { useCipher, useRegisterModal } from '../context/CipherContext';
import { formatRawHandle, getEffectiveAvatarUrl } from '../lib/usernames';
import { PublicUser } from '../types/cipher';
import { CIPHER_PRESET_AVATARS, PresetAvatarArtwork } from './Avatar';
import { Portal } from './Portal';

interface FullscreenDpModalProps {
  user: Partial<PublicUser> | null;
  open: boolean;
  onClose: () => void;
}

export const FullscreenDpModal: React.FC<FullscreenDpModalProps> = ({
  user,
  open,
  onClose,
}) => {
  useRegisterModal(open);

  const {
    firebaseUser,
    acceptedContactIds,
    myPrivateUser,
    peerDpViewCounts,
    recordDpView,
  } = useCipher();

  const [effectiveViewCount, setEffectiveViewCount] = useState<number>(0);
  const recordedOpenKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !user?.uid) {
      recordedOpenKeyRef.current = null;
      return;
    }

    const myUid = firebaseUser?.uid || '';
    const openKey = `${user.uid}_${open}`;
    if (recordedOpenKeyRef.current === openKey) return;
    recordedOpenKeyRef.current = openKey;

    if (user.uid === myUid) {
      setEffectiveViewCount(0);
      return;
    }

    const initialCount = peerDpViewCounts[user.uid] || 0;
    setEffectiveViewCount(initialCount);

    if (user.oneTimeDpEnabled) {
      recordDpView(user.uid)
        .then((res) => {
          // Only switch to backup on this open if the peer had ALREADY completed 3 prior opens
          const priorCount = Math.max(0, res.count - 1);
          setEffectiveViewCount(priorCount);
        })
        .catch(() => {
          // Retain cached local view count quietly
        });
    }
  }, [
    open,
    user?.uid,
    user?.oneTimeDpEnabled,
    firebaseUser?.uid,
    peerDpViewCounts,
    recordDpView,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const myUid = firebaseUser?.uid || '';
  const resolvedUrl = user
    ? getEffectiveAvatarUrl(
        user,
        myUid,
        acceptedContactIds,
        myPrivateUser?.blockedUserIds,
        effectiveViewCount
      )
    : undefined;

  const preset = resolvedUrl?.startsWith('preset:')
    ? CIPHER_PRESET_AVATARS.find((p) => p.value === resolvedUrl)
    : undefined;

  const handleLabel = formatRawHandle(user);
  const cleanInitials = handleLabel
    .replace(/^@+/, '')
    .split(/[\s._]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <Portal>
      <AnimatePresence>
        {open && user && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xl p-5"
            role="dialog"
            aria-modal="true"
            aria-label={`${handleLabel} profile photo`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-sm rounded-[32px] border border-white/20 bg-white/10 backdrop-blur-2xl p-5 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="font-display text-sm font-semibold truncate">
                  {handleLabel}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close photo viewer"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="aspect-square w-full rounded-[26px] overflow-hidden border border-white/20 bg-slate-900/70 flex items-center justify-center">
                {preset ? (
                  <PresetAvatarArtwork
                    preset={preset}
                    className="w-full h-full"
                  />
                ) : resolvedUrl ? (
                  <img
                    src={resolvedUrl}
                    alt={handleLabel}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-black text-white/75">
                    <span className="font-display text-5xl font-bold tracking-tight">
                      {cleanInitials || 'C'}
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};
