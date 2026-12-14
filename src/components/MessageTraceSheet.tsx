import React from 'react';
import { motion } from 'motion/react';
import { X, Clock, ShieldOff } from 'lucide-react';
import { ChatRoom, DecryptedMessage } from '../types/cipher';
import { useCipher } from '../context/CipherContext';
import { formatShortTime } from '../lib/media';
import { formatHandle, getEffectiveAvatarUrl } from '../lib/usernames';
import { Avatar } from './Avatar';
import { MessageStatusTicks } from './MessageStatusTicks';

interface MessageTraceSheetProps {
  message: DecryptedMessage;
  chat: ChatRoom;
  onClose: () => void;
}

// Message Trace (Seen / Delivery Details)
// Respects read receipts privacy setting: shows "—" for Seen if turned off, while still showing Delivered.
export const MessageTraceSheet: React.FC<MessageTraceSheetProps> = ({
  message,
  chat,
  onClose,
}) => {
  const {
    firebaseUser,
    usersMap,
    myPublicUser,
    myPrivateUser,
    acceptedContactIds,
    theme,
    themeJson,
  } = useCipher();
  const uid = firebaseUser?.uid || '';
  const myReceiptsEnabled = myPublicUser?.readReceiptsEnabled !== false;

  const otherParticipants = chat.participantIds.filter((id) => id !== uid);
  const deliveredMap = message.deliveredReceipts || {};
  const seenMap = message.seenReceipts || {};

  const sentTime = formatShortTime(message.createdAt) || 'Just now';

  // Build recipient trace entries
  const traceRows = otherParticipants.map((peerUid) => {
    const peer = usersMap[peerUid];
    const deliveredAt = deliveredMap[peerUid];
    const peerReceiptsEnabled = peer?.readReceiptsEnabled !== false;
    const canShowSeen = myReceiptsEnabled && peerReceiptsEnabled;
    const seenAt = canShowSeen ? seenMap[peerUid] : undefined;

    return {
      uid: peerUid,
      name: formatHandle(peer),
      photoURL: getEffectiveAvatarUrl(
        peer,
        uid,
        acceptedContactIds,
        myPrivateUser?.blockedUserIds
      ),
      deliveredText: deliveredAt ? formatShortTime(deliveredAt) : 'Pending',
      seenText: !canShowSeen
        ? '—'
        : seenAt
        ? formatShortTime(seenAt)
        : 'Not yet',
      hasSeen: Boolean(canShowSeen && seenAt),
      receiptsHidden: !canShowSeen,
    };
  });

  const isDirect = chat.type === 'direct';
  const directPeer = traceRows[0];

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
        className="cipher-glass-sheet cipher-glass-refraction relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[82dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-lg font-semibold">Message Trace</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Delivery & seen telemetry
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close Message Trace"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message Preview */}
        <div className="rounded-2xl p-3.5 mb-4 bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10">
          <p className="text-sm line-clamp-2">
            {message.vanishedForAll
              ? '✦ This message vanished'
              : message.decryptedText ||
                (message.kind === 'image'
                  ? 'Encrypted Photo'
                  : message.kind === 'voice'
                  ? 'Encrypted Voice Note'
                  : 'Encrypted Message')}
          </p>
        </div>

        {/* Summary Rows */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <Clock className="w-4 h-4 text-slate-400" />
              <span>Sent</span>
            </div>
            <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
              {sentTime}
            </span>
          </div>

          {isDirect && directPeer ? (
            <>
              <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10">
                <div className="flex items-center gap-2.5 text-sm font-medium">
                  <MessageStatusTicks
                    status={
                      directPeer.deliveredText === 'Pending'
                        ? 'sent'
                        : 'delivered'
                    }
                    tickStyle={themeJson.tick_style}
                    mode={theme}
                  />
                  <span>Delivered</span>
                </div>
                <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                  {directPeer.deliveredText === 'Pending'
                    ? 'Pending'
                    : `Delivered ${directPeer.deliveredText}`}
                </span>
              </div>

              <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10">
                <div className="flex items-center gap-2.5 text-sm font-medium">
                  {directPeer.receiptsHidden ? (
                    <ShieldOff className="w-4 h-4 text-slate-400" />
                  ) : (
                    <MessageStatusTicks
                      status={directPeer.hasSeen ? 'read' : 'delivered'}
                      tickStyle={themeJson.tick_style}
                      mode={theme}
                    />
                  )}
                  <span>Seen</span>
                </div>
                <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                  {directPeer.seenText === '—'
                    ? '—'
                    : directPeer.hasSeen
                    ? `Seen ${directPeer.seenText}`
                    : 'Not yet'}
                </span>
              </div>
            </>
          ) : (
            <div className="space-y-3 pt-1">
              {/* Group Delivered List */}
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 px-1">
                  Delivered ({traceRows.filter((r) => r.deliveredText !== 'Pending').length}/{traceRows.length})
                </p>
                <div className="space-y-1.5">
                  {traceRows.map((row) => (
                    <div
                      key={`del_${row.uid}`}
                      className="flex items-center justify-between px-3 py-2 rounded-2xl bg-black/5 dark:bg-white/5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={row.name} photoURL={row.photoURL} size="sm" />
                        <span className="text-sm truncate">{row.name}</span>
                      </div>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {row.deliveredText}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Group Seen List */}
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 px-1">
                  Seen
                </p>
                <div className="space-y-1.5">
                  {traceRows.map((row) => (
                    <div
                      key={`seen_${row.uid}`}
                      className="flex items-center justify-between px-3 py-2 rounded-2xl bg-black/5 dark:bg-white/5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={row.name} photoURL={row.photoURL} size="sm" />
                        <span className="text-sm truncate">{row.name}</span>
                      </div>
                      <span className="font-mono-tabular text-xs text-cyan-600 dark:text-cyan-300 shrink-0">
                        {row.seenText}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!myReceiptsEnabled && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1 pt-1">
              Read receipts are off in Settings, so Seen timestamps display as —.
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
