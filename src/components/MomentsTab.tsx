import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  Camera,
  Image as ImageIcon,
  Type,
  Plus,
  X,
  Eye,
  VolumeX,
  Volume2,
  Send,
  Sparkles,
  Users,
  Trash2,
  ChevronDown,
  ChevronUp,
  Check,
  ListFilter,
  UserMinus,
  Pencil,
  Heart,
} from 'lucide-react';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useCipher, useRegisterModal } from '../context/CipherContext';
import { encryptPayload } from '../lib/crypto';
import {
  compressImageFile,
  formatShortTime,
  readBoundedVideoFile,
} from '../lib/media';
import { formatHandle, getEffectiveAvatarUrl } from '../lib/usernames';
import {
  MomentAudienceList,
  MomentAudienceMode,
  MomentItem,
  MomentSticker,
  PublicUser,
} from '../types/cipher';
import { Avatar } from './Avatar';
import { Portal } from './Portal';
import { WaterDropSegmented } from './WaterDropSegmented';
import {
  CenterHeartBurstItem,
  MomentCenterHeartBurst,
  MomentLikeButton,
} from './MomentLikeButton';

const MOMENT_GRADIENTS = [
  { id: 'obsidian', css: 'linear-gradient(135deg, #091826 0%, #0D3B36 55%, #121826 100%)', label: 'Obsidian' },
  { id: 'aurora', css: 'linear-gradient(135deg, #064E3B 0%, #0E7490 50%, #312E81 100%)', label: 'Aurora' },
  { id: 'rose', css: 'linear-gradient(135deg, #4C0519 0%, #9F1239 50%, #7C2D12 100%)', label: 'Velvet' },
  { id: 'indigo', css: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 55%, #0F172A 100%)', label: 'Indigo' },
];

const CIPHER_STICKERS: { id: string; label: string; glyph: string }[] = [
  { id: 'mood', label: 'Pure Mood', glyph: '✦' },
  { id: 'locked', label: 'Locked In', glyph: '◈' },
  { id: 'late', label: 'After Hours', glyph: '☾' },
  { id: 'orbit', label: 'Soft Orbit', glyph: '◎' },
  { id: 'spark', label: 'Cipher Glass', glyph: '❖' },
];

export const MomentsTab: React.FC<{
  onOpenChatFromReply: (chatId: string) => void;
}> = ({ onOpenChatFromReply }) => {
  const {
    firebaseUser,
    myPublicUser,
    myPrivateUser,
    usersMap,
    acceptedContactIds,
    moments,
    chats,
    getChatAesKey,
    startDirectChat,
    muteMomentUser,
    unmuteMomentUser,
    saveMomentList,
    deleteMomentList,
    isDecoyActive,
  } = useCipher();

  const [decoyNotice, setDecoyNotice] = useState('');
  const notifyDecoyReadOnly = () => {
    setDecoyNotice('Guest workspace is read-only.');
    window.setTimeout(() => setDecoyNotice(''), 2800);
  };

  const uid = firebaseUser?.uid || '';
  const blockedIds = useMemo(
    () => myPrivateUser?.blockedUserIds || [],
    [myPrivateUser?.blockedUserIds]
  );
  const mutedIds = useMemo(
    () => myPrivateUser?.mutedMomentUserIds || [],
    [myPrivateUser?.mutedMomentUserIds]
  );
  const closeCircleIds = useMemo(
    () => myPrivateUser?.closeCircleIds || [],
    [myPrivateUser?.closeCircleIds]
  );
  const momentLists = useMemo(
    () => myPrivateUser?.momentLists || [],
    [myPrivateUser?.momentLists]
  );

  // Composer State
  const [showCreator, setShowCreator] = useState(false);
  const [creatorMode, setCreatorMode] = useState<'camera' | 'gallery' | 'text'>(
    'text'
  );
  const [mediaDataUrl, setMediaDataUrl] = useState('');
  const [mediaKind, setMediaKind] = useState<'photo' | 'video'>('photo');
  const [textContent, setTextContent] = useState('');
  const [bgGradient, setBgGradient] = useState(MOMENT_GRADIENTS[0].css);
  const [caption, setCaption] = useState('');
  const [selectedSticker, setSelectedSticker] =
    useState<MomentSticker | null>(null);
  const [audience, setAudience] = useState<MomentAudienceMode>('all');
  const [selectedListIds, setSelectedListIds] = useState<string[]>([]);
  const [excludedUids, setExcludedUids] = useState<string[]>([]);
  const [onlySelectedUids, setOnlySelectedUids] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [creatorError, setCreatorError] = useState('');

  // Custom List Manager Modal (Friends, Family, Work, etc.)
  const [showListManager, setShowListManager] = useState(false);
  const [editingList, setEditingList] = useState<MomentAudienceList | null>(
    null
  );
  const [listNameDraft, setListNameDraft] = useState('');
  const [listMembersDraft, setListMembersDraft] = useState<string[]>([]);

  // Camera capture ref
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Viewer & Long-press Sheets
  const [activeAuthorUid, setActiveAuthorUid] = useState<string | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const [viewerPaused, setViewerPaused] = useState(false);
  const [viewerDragging, setViewerDragging] = useState(false);
  const activeProgressBarRef = useRef<HTMLDivElement | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [contextAuthorUid, setContextAuthorUid] = useState<string | null>(null);
  const [viewersMoment, setViewersMoment] = useState<MomentItem | null>(null);
  const [showMutedList, setShowMutedList] = useState(false);

  // Moment Like & Crystal Burst Animation state
  const [optimisticLikes, setOptimisticLikes] = useState<Record<string, boolean>>({});
  const [heartBursts, setHeartBursts] = useState<CenterHeartBurstItem[]>([]);
  const [likeBurstTick, setLikeBurstTick] = useState(0);
  const lastSlideTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const slideElapsedMsRef = useRef(0);
  const viewerDragY = useMotionValue(0);
  const viewerDragScale = useTransform(viewerDragY, [0, 260], [1, 0.88]);
  const viewerDragRadius = useTransform(viewerDragY, [0, 140], [0, 32]);
  const viewerBackdropOpacity = useTransform(viewerDragY, [0, 260], [1, 0.4]);

  useRegisterModal(
    showCreator ||
      showListManager ||
      Boolean(viewersMoment) ||
      Boolean(activeAuthorUid) ||
      Boolean(contextAuthorUid)
  );

  const longPressTimerRef = useRef<number | null>(null);

  const momentsByAuthor = useMemo(() => {
    const map: Record<string, MomentItem[]> = {};
    for (const m of moments) {
      if (!map[m.authorId]) map[m.authorId] = [];
      map[m.authorId].push(m);
    }
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => a.expiresAtMs - b.expiresAtMs)
    );
    return map;
  }, [moments]);

  const myMoments = momentsByAuthor[uid] || [];

  const otherAuthorEntries = useMemo(() => {
    const entries = Object.entries(momentsByAuthor)
      .filter(([authorId]) => authorId !== uid)
      .map(([authorId, list]) => {
        const hasUnread = list.some((m) => !m.viewerIds?.includes(uid));
        const authorUser = usersMap[authorId];
        return {
          authorId,
          authorName: formatHandle(authorUser) || list[0]?.authorName || 'Member',
          authorPhoto: getEffectiveAvatarUrl(
            authorUser || {
              uid: authorId,
              photoURL: list[0]?.authorPhoto,
              dpPrivacy: 'everyone',
            },
            uid,
            acceptedContactIds,
            blockedIds
          ),
          list,
          hasUnread,
          isMuted: mutedIds.includes(authorId),
        };
      });

    return {
      active: entries.filter((e) => !e.isMuted),
      muted: entries.filter((e) => e.isMuted),
    };
  }, [momentsByAuthor, uid, usersMap, mutedIds]);

  const activeAuthorMoments = activeAuthorUid
    ? momentsByAuthor[activeAuthorUid] || []
    : [];
  const currentMoment = activeAuthorMoments[activeSlideIdx] || null;

  // Record view when viewing someone else's Moment
  useEffect(() => {
    if (!currentMoment || !uid || currentMoment.authorId === uid) return;
    if (currentMoment.viewerIds?.includes(uid)) return;

    const nextViewedBy = {
      ...(currentMoment.viewedBy || {}),
      [uid]: Date.now(),
    };
    const nextViewerIds = Array.from(
      new Set([...(currentMoment.viewerIds || []), uid])
    ).slice(0, 100);
    updateDoc(doc(db, 'moments', currentMoment.id), {
      viewedBy: nextViewedBy,
      viewerIds: nextViewerIds,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.warn('Moment view sync error:', err));
  }, [currentMoment, uid]);

  const spawnCenterBurst = (x?: number, y?: number) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setHeartBursts((prev) => [...prev.slice(-4), { id, x, y }]);
    window.setTimeout(() => {
      setHeartBursts((prev) => prev.filter((item) => item.id !== id));
    }, 920);
  };

  const getMomentLikeState = (m: MomentItem) => {
    const serverLiked = Boolean(uid && m.likeIds?.includes(uid));
    const liked =
      optimisticLikes[m.id] !== undefined ? optimisticLikes[m.id] : serverLiked;
    const baseCount = (m.likeIds || []).length;
    const delta =
      liked === serverLiked ? 0 : liked && !serverLiked ? 1 : -1;
    return {
      liked,
      count: Math.max(0, baseCount + delta),
    };
  };

  const handleToggleMomentLike = async (
    target: MomentItem,
    options?: { forceLikeOnly?: boolean; x?: number; y?: number }
  ) => {
    if (!uid || isDecoyActive) return;
    const { liked } = getMomentLikeState(target);
    const nextLiked = options?.forceLikeOnly ? true : !liked;

    if (nextLiked && !(target.likeIds || []).includes(uid) && (target.likeIds || []).length >= 100) {
      return;
    }

    if (nextLiked || options?.forceLikeOnly) {
      spawnCenterBurst(options?.x, options?.y);
      setLikeBurstTick((t) => t + 1);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(12);
      }
    }

    if (nextLiked === liked) return;

    setOptimisticLikes((prev) => ({ ...prev, [target.id]: nextLiked }));
    try {
      await updateDoc(doc(db, 'moments', target.id), {
        [`likedBy.${uid}`]: nextLiked ? Date.now() : deleteField(),
        likeIds: nextLiked ? arrayUnion(uid) : arrayRemove(uid),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Moment like sync error:', err);
    } finally {
      setOptimisticLikes((prev) => {
        const copy = { ...prev };
        delete copy[target.id];
        return copy;
      });
    }
  };

  // Reset elapsed progress when switching Moment slide
  useEffect(() => {
    slideElapsedMsRef.current = 0;
    if (activeProgressBarRef.current) {
      activeProgressBarRef.current.style.transform = 'scaleX(0)';
    }
    viewerDragY.set(0);
  }, [currentMoment?.id, viewerDragY]);

  // Smooth pause-preserving auto-advance progress for photo/text Moments (zero React re-renders)
  const isViewerAutoAdvancePaused =
    viewerPaused ||
    viewerDragging ||
    replyText.trim().length > 0 ||
    Boolean(viewersMoment) ||
    Boolean(contextAuthorUid);

  useEffect(() => {
    if (!currentMoment || currentMoment.kind === 'video' || isViewerAutoAdvancePaused) {
      return;
    }

    const SLIDE_DURATION_MS = 5500;
    let frameId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const dt = Math.min(100, now - lastTick);
      lastTick = now;
      slideElapsedMsRef.current += dt;
      const ratio = Math.min(1, slideElapsedMsRef.current / SLIDE_DURATION_MS);
      if (activeProgressBarRef.current) {
        activeProgressBarRef.current.style.transform = `scaleX(${ratio})`;
      }

      if (ratio >= 1) {
        if (activeSlideIdx < activeAuthorMoments.length - 1) {
          setActiveSlideIdx((i) => i + 1);
        } else {
          setActiveAuthorUid(null);
        }
        return;
      }
      frameId = window.requestAnimationFrame(step);
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [
    currentMoment,
    activeSlideIdx,
    activeAuthorMoments.length,
    isViewerAutoAdvancePaused,
  ]);

  // Camera stream lifecycle when creatorMode === 'camera'
  const stopCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
  };

  useEffect(() => {
    if (!showCreator || creatorMode !== 'camera' || mediaDataUrl) {
      stopCamera();
      return;
    }
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          videoPreviewRef.current.play().catch(() => {});
        }
      })
      .catch(() => {
        setCreatorError(
          'Camera unavailable in this frame. Switch to Gallery or Text.'
        );
      });
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [showCreator, creatorMode, mediaDataUrl]);

  const handleCapturePhoto = () => {
    const video = videoPreviewRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCreatorError('Camera preview is still loading. Try again in a moment.');
      return;
    }
    const canvas = document.createElement('canvas');
    const w = Math.min(960, video.videoWidth);
    const h = Math.round((w * video.videoHeight) / video.videoWidth);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    if (dataUrl.length > 820000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    }
    setCreatorError('');
    setMediaKind('photo');
    setMediaDataUrl(dataUrl);
    stopCamera();
  };

  const handleGalleryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCreatorError('');
    try {
      if (file.type.startsWith('video/')) {
        const url = await readBoundedVideoFile(file);
        if (url.length > 840000) {
          throw new Error('Video exceeds the 840 KB encoded Moment limit. Try a shorter clip.');
        }
        setMediaKind('video');
        setMediaDataUrl(url);
      } else {
        let url = await compressImageFile(file, 1080, 0.78);
        if (url.length > 820000) {
          url = await compressImageFile(file, 800, 0.62);
        }
        if (url.length > 820000) {
          url = await compressImageFile(file, 640, 0.52);
        }
        if (url.length > 840000) {
          throw new Error('Image is still too large for a Moment. Try another photo.');
        }
        setMediaKind('photo');
        setMediaDataUrl(url);
      }
    } catch (err) {
      setCreatorError(
        err instanceof Error ? err.message : 'Unable to load media.'
      );
    }
  };

  const handlePublishMoment = async () => {
    if (isDecoyActive) {
      setCreatorError('Guest workspace is read-only.');
      return;
    }
    if (!uid || !myPublicUser) {
      setCreatorError('Your profile is still syncing. Please try again in a second.');
      return;
    }
    setCreatorError('');
    const kind =
      creatorMode === 'text'
        ? 'text'
        : mediaKind === 'video'
        ? 'video'
        : 'photo';

    if (kind === 'text' && !textContent.trim()) {
      setCreatorError('Write something for your text Moment.');
      return;
    }
    if (kind !== 'text' && !mediaDataUrl) {
      setCreatorError('Capture or choose a photo/video first.');
      return;
    }
    if (kind !== 'text' && mediaDataUrl.length > 845000) {
      setCreatorError('Media size is too large. Choose a smaller photo or clip.');
      return;
    }
    if (audience === 'lists' && selectedListIds.length === 0) {
      setCreatorError('Select at least one custom list, or pick another audience.');
      return;
    }

    // Build visibleToIds respecting Audience (Circles / Circles Except / Lists / Close Circle / Only Select) & Block list
    let audienceUids: string[] = [];
    if (audience === 'all') {
      audienceUids = Array.from(acceptedContactIds);
    } else if (audience === 'except') {
      audienceUids = Array.from(acceptedContactIds).filter(
        (id) => !excludedUids.includes(id)
      );
    } else if (audience === 'lists') {
      const chosenLists = momentLists.filter((l) =>
        selectedListIds.includes(l.id)
      );
      audienceUids = chosenLists.flatMap((l) => l.memberIds);
    } else if (audience === 'close_circle') {
      audienceUids = closeCircleIds;
    } else {
      audienceUids = onlySelectedUids;
    }

    const visibleToIds = Array.from(
      new Set([
        uid,
        ...audienceUids.filter((id) => id && id !== uid && !blockedIds.includes(id)),
      ])
    ).slice(0, 100);

    const safeAuthorName = (
      myPublicUser.displayName?.trim() ||
      myPublicUser.username ||
      'Member'
    ).slice(0, 80);
    const safeAuthorPhoto =
      myPublicUser.photoURL && myPublicUser.photoURL.length <= 120000
        ? myPublicUser.photoURL
        : '';

    setPublishing(true);
    try {
      const payload: Record<string, unknown> = {
        authorId: uid,
        authorName: safeAuthorName,
        authorPhoto: safeAuthorPhoto,
        kind,
        caption: caption.trim().slice(0, 280),
        audience,
        visibleToIds,
        blockedViewerIds: blockedIds.slice(0, 100),
        viewedBy: {},
        viewerIds: [],
        likedBy: {},
        likeIds: [],
        expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (kind === 'text') {
        payload.textContent = textContent.trim().slice(0, 500);
        payload.bgGradient = bgGradient.slice(0, 120);
      } else {
        payload.mediaDataUrl = mediaDataUrl;
      }
      if (selectedSticker) {
        payload.sticker = selectedSticker;
      }

      await addDoc(collection(db, 'moments'), payload);
      setShowCreator(false);
      setMediaDataUrl('');
      setTextContent('');
      setCaption('');
      setSelectedSticker(null);
      setOnlySelectedUids([]);
      setExcludedUids([]);
      setSelectedListIds([]);
    } catch (err) {
      console.error('Publish Moment failed:', err);
      setCreatorError(
        err instanceof Error && err.message.includes('permission')
          ? 'Unable to share Moment right now. Verify your account email and try again.'
          : err instanceof Error
          ? err.message
          : 'Unable to publish Moment right now. Try again.'
      );
    } finally {
      setPublishing(false);
    }
  };

  // Reply to Moment -> sends normal encrypted chat message into 1:1 chat (NOT in Moments)
  const handleSendMomentReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMoment || !replyText.trim() || replySending) return;
    const targetAuthor = usersMap[currentMoment.authorId] || {
      uid: currentMoment.authorId,
      displayName: currentMoment.authorName,
      photoURL: currentMoment.authorPhoto,
      readReceiptsEnabled: true,
    };

    setReplySending(true);
    try {
      let chatId: string;
      try {
        chatId = await startDirectChat(targetAuthor);
      } catch (err) {
        setDecoyNotice(
          err instanceof Error
            ? err.message
            : 'Send a Request to Talk before messaging.'
        );
        window.setTimeout(() => setDecoyNotice(''), 3500);
        return;
      }
      const existingChat = chats.find((c) => c.id === chatId) || {
        id: chatId,
        type: 'direct' as const,
        createdBy: uid,
        participantIds: [uid, targetAuthor.uid].sort(),
        disappearingDurationSec: 0 as const,
        loverMode: false,
        createdAt: null,
        updatedAt: null,
      };
      const aesKey = await getChatAesKey(existingChat);
      if (aesKey) {
        const text = replyText.trim();
        const { ciphertext, iv } = await encryptPayload(aesKey, text);
        const previewEnc = await encryptPayload(aesKey, text.slice(0, 120));
        await addDoc(collection(db, 'chats', chatId, 'messages'), {
          senderId: uid,
          kind: 'moment_reply',
          ciphertext,
          iv,
          vanishedForAll: false,
          vanishedFor: [],
          deliveredBy: [uid],
          deliveredReceipts: { [uid]: Date.now() },
          readBy: [uid],
          seenReceipts: { [uid]: Date.now() },
          momentReplyContext: {
            momentId: currentMoment.id,
            momentAuthorName: currentMoment.authorName,
            momentPreviewText:
              currentMoment.caption ||
              currentMoment.textContent ||
              `${currentMoment.kind} moment`,
          },
          reactions: {},
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'chats', chatId), {
          lastMessagePreviewCipher: previewEnc.ciphertext,
          lastMessageIv: previewEnc.iv,
          lastMessageSenderId: uid,
          lastMessageVanished: false,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setReplyText('');
      setActiveAuthorUid(null);
      onOpenChatFromReply(chatId);
    } finally {
      setReplySending(false);
    }
  };

  const handleDeleteMoment = async (momentId: string) => {
    try {
      await deleteDoc(doc(db, 'moments', momentId));
      setActiveAuthorUid(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `moments/${momentId}`);
    }
  };

  const startLongPress = (authorId: string) => {
    longPressTimerRef.current = window.setTimeout(() => {
      setContextAuthorUid(authorId);
    }, 450);
  };
  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const nonBlockedContacts = useMemo(() => {
    const list: PublicUser[] = [];
    acceptedContactIds.forEach((cid) => {
      if (cid !== uid && !blockedIds.includes(cid)) {
        const u = usersMap[cid];
        if (u) list.push(u);
      }
    });
    return list.sort((a, b) =>
      (a.username || a.displayName || '').localeCompare(
        b.username || b.displayName || ''
      )
    );
  }, [acceptedContactIds, usersMap, uid, blockedIds]);

  const openListEditor = (list?: MomentAudienceList) => {
    if (list) {
      setEditingList(list);
      setListNameDraft(list.name);
      setListMembersDraft(list.memberIds);
    } else {
      setEditingList({
        id: `list_${Date.now()}`,
        name: '',
        memberIds: [],
      });
      setListNameDraft('');
      setListMembersDraft([]);
    }
  };

  const handleSaveListEditor = async () => {
    if (!editingList || !listNameDraft.trim()) return;
    await saveMomentList({
      id: editingList.id,
      name: listNameDraft.trim().slice(0, 32),
      memberIds: listMembersDraft,
    });
    if (!selectedListIds.includes(editingList.id)) {
      setSelectedListIds((prev) => [...prev, editingList.id]);
    }
    setEditingList(null);
  };

  const formatAudienceLabel = (m: MomentItem) => {
    switch (m.audience) {
      case 'all':
        return 'Everyone';
      case 'except':
        return 'Everyone Except...';
      case 'lists':
        return 'Custom Lists';
      case 'close_circle':
        return 'Close Circle';
      default:
        return 'Selected Contacts';
    }
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-slate-900 dark:text-slate-100">
      {/* Floating Cipher Glass Header Capsule */}
      <div className="px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-1 z-20 shrink-0">
        <header className="cipher-glass-bar cipher-glass-refraction rounded-[26px] px-4 py-2 border">
          <div className="flex items-center justify-between h-12">
            <h1 className="font-display text-xl font-bold tracking-tight">
              Echoes
            </h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isDecoyActive) {
                    notifyDecoyReadOnly();
                    return;
                  }
                  setShowListManager(true);
                }}
                className="cipher-press min-h-[40px] px-3 rounded-2xl cipher-glass-surface text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ListFilter className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400" />
                Lists
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isDecoyActive) {
                    notifyDecoyReadOnly();
                    return;
                  }
                  setCreatorError('');
                  setShowCreator(true);
                }}
                className="cipher-water-btn cipher-press min-h-[40px] px-3.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Echo
              </button>
            </div>
          </div>

          {/* Top Row Circles with Cipher Glass Rings */}
          <div className="flex items-center gap-4 py-2.5 overflow-x-auto no-scrollbar">
            {/* My Moment Circle */}
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (myMoments.length > 0) {
                      setActiveAuthorUid(uid);
                      setActiveSlideIdx(0);
                    } else if (isDecoyActive) {
                      notifyDecoyReadOnly();
                    } else {
                      setShowCreator(true);
                    }
                  }}
                  onPointerDown={() => myMoments.length > 0 && startLongPress(uid)}
                  onPointerUp={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onContextMenu={(e) => {
                    if (myMoments.length > 0) {
                      e.preventDefault();
                      setContextAuthorUid(uid);
                    }
                  }}
                  className={`w-16 h-16 rounded-full p-[3px] cursor-pointer transition-transform active:scale-95 ${
                    myMoments.length > 0
                      ? 'cipher-glass-ring-unread'
                      : 'bg-slate-300/60 dark:bg-white/15'
                  }`}
                  aria-label="My Moments"
                >
                  <div className="w-full h-full rounded-full p-0.5 bg-white/80 dark:bg-[#09111C] flex items-center justify-center overflow-hidden">
                    <Avatar
                      name={myPublicUser?.displayName || 'You'}
                      photoURL={myPublicUser?.photoURL}
                      size="lg"
                    />
                  </div>
                </button>
              <button
                type="button"
                onClick={() => {
                  if (isDecoyActive) {
                    notifyDecoyReadOnly();
                    return;
                  }
                  setShowCreator(true);
                }}
                className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-emerald-500 text-slate-950 border-2 border-[#F2F2F7] dark:border-[#070B12] flex items-center justify-center cursor-pointer"
                aria-label="Create new Moment"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="text-[11px] font-medium max-w-[68px] truncate">
              My Moment
            </span>
          </div>

          {/* Contacts' Moment Circles */}
          {otherAuthorEntries.active.map((entry) => (
            <div
              key={entry.authorId}
              className="flex flex-col items-center gap-1.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveAuthorUid(entry.authorId);
                  setActiveSlideIdx(0);
                }}
                onPointerDown={() => startLongPress(entry.authorId)}
                onPointerUp={clearLongPress}
                onPointerLeave={clearLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextAuthorUid(entry.authorId);
                }}
                className={`w-16 h-16 rounded-full p-[3px] cursor-pointer transition-transform active:scale-95 ${
                  entry.hasUnread
                    ? 'cipher-glass-ring-unread'
                    : 'cipher-glass-ring-seen'
                }`}
              >
                <div className="w-full h-full rounded-full p-0.5 bg-[#F2F2F7] dark:bg-[#070B12] flex items-center justify-center overflow-hidden">
                  <Avatar
                    name={entry.authorName}
                    photoURL={entry.authorPhoto}
                    size="lg"
                  />
                </div>
              </button>
              <span className="text-[11px] font-medium max-w-[68px] truncate">
                {entry.authorName.split(' ')[0]}
              </span>
              </div>
            ))}
          </div>
        </header>
      </div>

      {/* Moments List Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(env(safe-area-inset-bottom,0px)+100px)] lg:pb-6 space-y-5 max-w-3xl w-full mx-auto">
        {decoyNotice && (
          <div className="px-4 py-2.5 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-700 dark:text-amber-300">
            {decoyNotice}
          </div>
        )}
        {myMoments.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
              Your 24h Echoes ({myMoments.length})
            </h2>
            <div className="space-y-2">
              {myMoments.map((m, idx) => (
                <div
                  key={m.id}
                  onClick={() => {
                    setActiveAuthorUid(uid);
                    setActiveSlideIdx(idx);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setViewersMoment(m);
                  }}
                  className="cipher-scroll-row cipher-press flex items-center justify-between p-3.5 rounded-[22px] cipher-glass-surface cursor-pointer hover:brightness-105"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-12 h-12 rounded-xl overflow-hidden shrink-0 flex items-center justify-center text-white text-xs font-medium"
                      style={{
                        background:
                          m.bgGradient ||
                          'linear-gradient(135deg, #064E3B, #0E7490)',
                      }}
                    >
                      {m.kind === 'photo' && m.mediaDataUrl ? (
                        <img
                          src={m.mediaDataUrl}
                          alt="Moment preview"
                          className="w-full h-full object-cover"
                        />
                      ) : m.kind === 'video' ? (
                        'Video'
                      ) : (
                        'Aa'
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {m.caption || m.textContent || 'Media Moment'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatShortTime(m.createdAt) || 'Just now'} ·{' '}
                        {formatAudienceLabel(m)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(m.likeIds || []).length > 0 && (
                      <span className="min-h-[40px] px-3 rounded-full bg-[#FF2D55]/14 border border-[#FF375F]/25 text-[#FF2D55] dark:text-[#FF6482] font-mono-tabular text-xs font-semibold flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 fill-current" />
                        {(m.likeIds || []).length}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewersMoment(m);
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                      {(m.viewerIds || []).length}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
            Recent Echoes
          </h2>
          {otherAuthorEntries.active.length === 0 ? (
            <div className="rounded-3xl p-8 text-center cipher-glass-surface">
              <Sparkles className="w-8 h-8 mx-auto text-emerald-400 mb-3" />
              <p className="font-display text-sm font-semibold">
                Echoes Disappear in 24 Hours
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                Share with your Circles, Circles Except..., or custom lists like Friends, Family, or Work.
              </p>
              {!isDecoyActive && (
                <button
                  type="button"
                  onClick={() => setShowCreator(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Create First Echo
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {otherAuthorEntries.active.map((entry) => (
                <div
                  key={entry.authorId}
                  onClick={() => {
                    setActiveAuthorUid(entry.authorId);
                    setActiveSlideIdx(0);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextAuthorUid(entry.authorId);
                  }}
                  className="cipher-scroll-row cipher-press flex items-center justify-between p-3.5 rounded-[22px] cipher-glass-surface cursor-pointer hover:brightness-105"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-full p-[2.5px] shrink-0 ${
                        entry.hasUnread
                          ? 'cipher-glass-ring-unread'
                          : 'cipher-glass-ring-seen'
                      }`}
                    >
                      <div className="w-full h-full rounded-full p-0.5 bg-white/80 dark:bg-[#09111C] flex items-center justify-center overflow-hidden">
                        <Avatar
                          name={entry.authorName}
                          photoURL={entry.authorPhoto}
                          size="md"
                        />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {entry.authorName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {entry.list.length} Moment
                        {entry.list.length > 1 ? 's' : ''} ·{' '}
                        {formatShortTime(
                          entry.list[entry.list.length - 1]?.createdAt
                        ) || 'Today'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setContextAuthorUid(entry.authorId);
                    }}
                    className="min-h-[40px] px-3 rounded-xl text-xs text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Mute
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {otherAuthorEntries.muted.length > 0 && (
          <section className="space-y-2">
            <button
              type="button"
              onClick={() => setShowMutedList((v) => !v)}
              className="flex items-center justify-between w-full px-1 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              <span>Muted Moments ({otherAuthorEntries.muted.length})</span>
              {showMutedList ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showMutedList && (
              <div className="space-y-2 opacity-80">
                {otherAuthorEntries.muted.map((entry) => (
                  <div
                    key={entry.authorId}
                    onClick={() => {
                      setActiveAuthorUid(entry.authorId);
                      setActiveSlideIdx(0);
                    }}
                    className="flex items-center justify-between p-3 rounded-2xl bg-black/5 dark:bg-white/5 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={entry.authorName}
                        photoURL={entry.authorPhoto}
                        size="sm"
                      />
                      <span className="text-sm truncate">
                        {entry.authorName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        unmuteMomentUser(entry.authorId);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-white/10 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Unmute
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Create Moment Cipher Glass Modal */}
      <Portal>
        <AnimatePresence>
          {showCreator && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setShowCreator(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 40, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[92dvh] overflow-y-auto space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold">
                  Create 24h Moment
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreator(false)}
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Source Mode Tabs */}
              <WaterDropSegmented<'camera' | 'gallery' | 'text'>
                ariaLabel="Moment source mode"
                layout="grid-3"
                size="sm"
                value={creatorMode}
                onChange={(mode) => {
                  setCreatorMode(mode);
                  setCreatorError('');
                  if (mode === 'camera') {
                    setMediaDataUrl('');
                  } else if (mode === 'gallery') {
                    galleryInputRef.current?.click();
                  }
                }}
                options={[
                  {
                    id: 'camera',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Camera</span>
                      </span>
                    ),
                  },
                  {
                    id: 'gallery',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Gallery</span>
                      </span>
                    ),
                  },
                  {
                    id: 'text',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <Type className="w-3.5 h-3.5" />
                        <span>Text</span>
                      </span>
                    ),
                  },
                ]}
              />

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleGalleryFile}
                className="hidden"
              />

              {/* Preview Canvas */}
              <div className="relative rounded-3xl overflow-hidden min-h-[200px] flex items-center justify-center border border-white/15 bg-black/40">
                {creatorMode === 'text' ? (
                  <div
                    className="w-full min-h-[200px] p-6 flex items-center justify-center"
                    style={{ background: bgGradient }}
                  >
                    <textarea
                      rows={4}
                      maxLength={500}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Share a 24-hour thought..."
                      className="w-full bg-transparent text-center text-white text-lg font-display font-semibold placeholder:text-white/60 focus:outline-none resize-none"
                    />
                  </div>
                ) : creatorMode === 'camera' && !mediaDataUrl ? (
                  <div className="relative w-full h-[230px] bg-black flex items-center justify-center">
                    <video
                      ref={videoPreviewRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="absolute bottom-3 w-14 h-14 rounded-full bg-white/90 border-4 border-emerald-400 shadow-lg cursor-pointer"
                      aria-label="Capture photo"
                    />
                  </div>
                ) : mediaDataUrl ? (
                  <div className="relative w-full max-h-[240px] flex items-center justify-center bg-black">
                    {mediaKind === 'video' ? (
                      <video
                        src={mediaDataUrl}
                        controls
                        className="max-h-[240px] w-full object-contain"
                      />
                    ) : (
                      <img
                        src={mediaDataUrl}
                        alt="Moment draft"
                        className="max-h-[240px] w-full object-contain"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setMediaDataUrl('')}
                      className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-xl bg-black/60 text-white text-xs cursor-pointer"
                    >
                      Retake
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="px-4 py-3 rounded-2xl bg-white/10 text-white text-xs font-medium cursor-pointer"
                  >
                    Choose Photo or Short Video
                  </button>
                )}

                {selectedSticker && (
                  <div className="absolute top-4 left-4 cipher-glass-card cipher-glass-refraction px-3.5 py-1.5 rounded-2xl text-white text-xs font-semibold flex items-center gap-1.5 pointer-events-none">
                    <span>{selectedSticker.glyph}</span>
                    <span>{selectedSticker.label}</span>
                  </div>
                )}
              </div>

              {creatorMode === 'text' && (
                <div className="flex items-center gap-2">
                  {MOMENT_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setBgGradient(g.css)}
                      style={{ background: g.css }}
                      className={`h-8 flex-1 rounded-xl border-2 cursor-pointer ${
                        bgGradient === g.css
                          ? 'border-emerald-400'
                          : 'border-transparent'
                      }`}
                      aria-label={g.label}
                    />
                  ))}
                </div>
              )}

              {/* Cipher Glass Sticker Picker */}
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Cipher Glass Sticker
                </p>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedSticker(null)}
                    className={`px-3 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                      !selectedSticker
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-black/5 dark:bg-white/8'
                    }`}
                  >
                    None
                  </button>
                  {CIPHER_STICKERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setSelectedSticker({ ...st, x: 16, y: 16 })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedSticker?.id === st.id
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'bg-black/5 dark:bg-white/8'
                      }`}
                    >
                      {st.glyph} {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                maxLength={280}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption..."
                className="w-full h-11 px-4 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />

              {/* Enhanced Audience Selector: Everyone, Everyone Except..., Custom Lists (Friends/Family/Work), Close Circle, Only Select */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Who Can See This Moment
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowListManager(true)}
                    className="text-xs font-semibold text-emerald-500 hover:underline cursor-pointer"
                  >
                    Manage Lists
                  </button>
                </div>

                <WaterDropSegmented<MomentAudienceMode>
                  ariaLabel="Moment audience"
                  layout="row"
                  size="sm"
                  value={audience}
                  onChange={(optId) => setAudience(optId)}
                  options={[
                    { id: 'all', label: 'Everyone' },
                    { id: 'except', label: 'Except...' },
                    { id: 'lists', label: 'Custom Lists' },
                    { id: 'close_circle', label: 'Close Circle' },
                    { id: 'only', label: 'Only Select' },
                  ]}
                />

                {/* Everyone Except... Contact Picker */}
                {audience === 'except' && (
                  <div className="max-h-36 overflow-y-auto space-y-1 p-2 rounded-2xl bg-black/5 dark:bg-white/5">
                    <p className="text-[11px] text-slate-400 px-2 pb-1">
                      Select contacts to hide this Moment from:
                    </p>
                    {nonBlockedContacts.length === 0 ? (
                      <p className="text-xs text-slate-400 p-2">
                        No other contacts available.
                      </p>
                    ) : (
                      nonBlockedContacts.map((person) => {
                        const excluded = excludedUids.includes(person.uid);
                        return (
                          <button
                            key={person.uid}
                            type="button"
                            onClick={() =>
                              setExcludedUids((prev) =>
                                excluded
                                  ? prev.filter((id) => id !== person.uid)
                                  : [...prev, person.uid]
                              )
                            }
                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/8 text-xs cursor-pointer"
                          >
                            <span>{formatHandle(person)}</span>
                            {excluded && (
                              <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                                <UserMinus className="w-3.5 h-3.5" />
                                Excluded
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Custom Lists Picker (Friends, Family, Work, etc.) */}
                {audience === 'lists' && (
                  <div className="space-y-2 p-2.5 rounded-2xl bg-black/5 dark:bg-white/5">
                    <div className="flex flex-wrap gap-1.5">
                      {momentLists.map((list) => {
                        const active = selectedListIds.includes(list.id);
                        return (
                          <button
                            key={list.id}
                            type="button"
                            onClick={() =>
                              setSelectedListIds((prev) =>
                                active
                                  ? prev.filter((id) => id !== list.id)
                                  : [...prev, list.id]
                              )
                            }
                            className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                              active
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-white/60 dark:bg-white/10'
                            }`}
                          >
                            <span>{list.name}</span>
                            <span className="opacity-75">
                              ({list.memberIds.length})
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setShowListManager(true);
                          openListEditor();
                        }}
                        className="min-h-[36px] px-3 rounded-xl bg-emerald-500/18 text-emerald-500 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New List
                      </button>
                    </div>
                  </div>
                )}

                {/* Only Selected Contact Picker */}
                {audience === 'only' && (
                  <div className="max-h-36 overflow-y-auto space-y-1 p-2 rounded-2xl bg-black/5 dark:bg-white/5">
                    {nonBlockedContacts.length === 0 ? (
                      <p className="text-xs text-slate-400 p-2">
                        No other contacts available.
                      </p>
                    ) : (
                      nonBlockedContacts.map((person) => {
                        const picked = onlySelectedUids.includes(person.uid);
                        return (
                          <button
                            key={person.uid}
                            type="button"
                            onClick={() =>
                              setOnlySelectedUids((prev) =>
                                picked
                                  ? prev.filter((id) => id !== person.uid)
                                  : [...prev, person.uid]
                              )
                            }
                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/8 text-xs cursor-pointer"
                          >
                            <span>{formatHandle(person)}</span>
                            {picked && (
                              <Check className="w-4 h-4 text-emerald-400" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {creatorError && (
                <p className="text-xs text-rose-400">{creatorError}</p>
              )}

              <button
                type="button"
                disabled={publishing}
                onClick={handlePublishMoment}
                className="cipher-water-btn cipher-press w-full min-h-[48px] rounded-2xl text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {publishing ? 'Publishing...' : 'Share Moment (24h)'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Moment Audience Lists Manager (Friends, Family, Work, Custom) */}
      <AnimatePresence>
        {showListManager && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => {
              setEditingList(null);
              setShowListManager(false);
            }}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[84dvh] overflow-y-auto space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-semibold">
                    {editingList ? 'Edit Audience List' : 'Moment Audience Lists'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Organize contacts into Friends, Family, Work, or custom circles
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingList(null);
                    setShowListManager(false);
                  }}
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {editingList ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    maxLength={32}
                    value={listNameDraft}
                    onChange={(e) => setListNameDraft(e.target.value)}
                    placeholder="List name (e.g. Friends, Family, Work)"
                    className="w-full h-11 px-4 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/15 text-sm focus:outline-none"
                  />
                  <div className="max-h-52 overflow-y-auto space-y-1.5">
                    {nonBlockedContacts.length === 0 ? (
                      <p className="text-xs text-slate-400 p-2">
                        No contacts available to add yet.
                      </p>
                    ) : (
                      nonBlockedContacts.map((person) => {
                        const inList = listMembersDraft.includes(person.uid);
                        return (
                          <button
                            key={person.uid}
                            type="button"
                            onClick={() =>
                              setListMembersDraft((prev) =>
                                inList
                                  ? prev.filter((id) => id !== person.uid)
                                  : [...prev, person.uid]
                              )
                            }
                            className={`w-full flex items-center justify-between p-2.5 rounded-2xl text-xs cursor-pointer ${
                              inList
                                ? 'bg-emerald-500/18 border border-emerald-500/35'
                                : 'bg-black/5 dark:bg-white/5 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                name={formatHandle(person)}
                                photoURL={getEffectiveAvatarUrl(
                                  person,
                                  uid,
                                  acceptedContactIds,
                                  blockedIds
                                )}
                                size="sm"
                              />
                              <span className="font-medium">
                                {formatHandle(person)}
                              </span>
                            </div>
                            {inList && (
                              <Check className="w-4 h-4 text-emerald-400" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingList(null)}
                      className="flex-1 min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveListEditor}
                      className="flex-1 min-h-[44px] rounded-2xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      Save List
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {momentLists.map((list) => (
                    <div
                      key={list.id}
                      className="flex items-center justify-between p-3.5 rounded-2xl bg-black/5 dark:bg-white/6"
                    >
                      <div>
                        <p className="text-sm font-semibold">{list.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {list.memberIds.length} member
                          {list.memberIds.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openListEditor(list)}
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center cursor-pointer"
                          aria-label={`Edit ${list.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMomentList(list.id)}
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-500/12 text-rose-400 flex items-center justify-center cursor-pointer"
                          aria-label={`Delete ${list.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => openListEditor()}
                    className="w-full min-h-[46px] rounded-2xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create Custom List
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Moment Viewer (iOS Swipe-Down-to-Dismiss + Liquid Glass) */}
      <AnimatePresence>
        {currentMoment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ opacity: viewerBackdropOpacity }}
            className="fixed inset-0 z-50 bg-black flex flex-col"
          >
            <motion.div
              drag="y"
              dragDirectionLock
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.48 }}
              style={{
                y: viewerDragY,
                scale: viewerDragScale,
                borderRadius: viewerDragRadius,
              }}
              onDragStart={() => {
                setViewerDragging(true);
                setViewerPaused(true);
                clearLongPress();
              }}
              onDragEnd={(_, info) => {
                setViewerDragging(false);
                setViewerPaused(false);
                if (info.offset.y > 110 || info.velocity.y > 420) {
                  setActiveAuthorUid(null);
                }
              }}
              initial={{ opacity: 0, scale: 0.96, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 40 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="flex-1 bg-black flex flex-col pt-safe pb-safe overflow-hidden"
            >
              {/* Subtle iOS Grabber Indicator */}
              <div className="w-9 h-1 rounded-full bg-white/30 mx-auto mt-1.5 sm:hidden" />

              {/* Pause-Preserving iOS Top Progress Bars */}
              <div className="flex items-center gap-1.5 px-4 pt-2.5 pb-2 z-20">
                {activeAuthorMoments.map((m, idx) => (
                  <div
                    key={m.id}
                    className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden"
                  >
                    {idx < activeSlideIdx ? (
                      <div className="h-full w-full bg-white rounded-full" />
                    ) : idx === activeSlideIdx && m.kind !== 'video' ? (
                      <div
                        ref={activeProgressBarRef}
                        style={{
                          transform: 'scaleX(0)',
                          transformOrigin: 'left',
                        }}
                        className="h-full w-full bg-white rounded-full will-change-transform"
                      />
                    ) : idx === activeSlideIdx ? (
                      <div className="h-full w-full bg-white rounded-full" />
                    ) : null}
                  </div>
                ))}
              </div>

              {/* Author Header */}
              <div className="flex items-center justify-between px-4 py-2 z-20 text-white">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={
                      formatHandle(usersMap[currentMoment.authorId]) ||
                      currentMoment.authorName
                    }
                    photoURL={getEffectiveAvatarUrl(
                      usersMap[currentMoment.authorId] || {
                        uid: currentMoment.authorId,
                        photoURL: currentMoment.authorPhoto,
                        dpPrivacy: 'everyone',
                      },
                      uid,
                      acceptedContactIds,
                      blockedIds
                    )}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-semibold">
                      {currentMoment.authorId === uid
                        ? 'My Moment'
                        : formatHandle(usersMap[currentMoment.authorId]) ||
                          currentMoment.authorName}
                    </p>
                    <p className="text-[11px] text-white/70">
                      {formatShortTime(currentMoment.createdAt) || 'Just now'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {currentMoment.authorId === uid ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setViewersMoment(currentMoment)}
                        className="min-h-[40px] px-3.5 rounded-full bg-white/14 hover:bg-white/22 border border-white/25 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Eye className="w-4 h-4 text-emerald-300" />
                        {(currentMoment.viewerIds || []).length}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMoment(currentMoment.id)}
                        className="min-h-[40px] min-w-[40px] rounded-full bg-white/14 hover:bg-white/22 border border-white/25 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center text-rose-300 cursor-pointer transition-colors"
                        aria-label="Delete Moment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        muteMomentUser(currentMoment.authorId);
                        setActiveAuthorUid(null);
                      }}
                      className="min-h-[40px] px-3.5 rounded-full bg-white/14 hover:bg-white/22 border border-white/25 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <VolumeX className="w-4 h-4" />
                      Mute
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveAuthorUid(null)}
                    className="min-h-[40px] min-w-[40px] rounded-full bg-white/14 hover:bg-white/22 border border-white/25 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center cursor-pointer transition-colors"
                    aria-label="Close Moment"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Slide Canvas with Hold-to-Pause + Double-Tap Like + Long-Press */}
              <div
                className="relative flex-1 flex items-center justify-center overflow-hidden px-4"
                onDoubleClick={(e) => {
                  if (viewerDragging) return;
                  handleToggleMomentLike(currentMoment, {
                    forceLikeOnly: true,
                    x: e.clientX,
                    y: e.clientY,
                  });
                }}
                onPointerDown={() => {
                  setViewerPaused(true);
                  longPressTimerRef.current = window.setTimeout(() => {
                    if (currentMoment.authorId === uid) {
                      setViewersMoment(currentMoment);
                    } else {
                      setContextAuthorUid(currentMoment.authorId);
                    }
                  }, 500);
                }}
                onPointerUp={(e) => {
                  setViewerPaused(false);
                  clearLongPress();
                  if (viewerDragging) return;
                  const now = Date.now();
                  const prev = lastSlideTapRef.current;
                  const width = window.innerWidth || 360;
                  const inCenterZone = e.clientX > width * 0.25 && e.clientX < width * 0.75;
                  if (
                    inCenterZone &&
                    prev &&
                    now - prev.time < 280 &&
                    Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 48
                  ) {
                    lastSlideTapRef.current = null;
                    handleToggleMomentLike(currentMoment, {
                      forceLikeOnly: true,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  } else {
                    lastSlideTapRef.current = {
                      time: now,
                      x: e.clientX,
                      y: e.clientY,
                    };
                  }
                }}
                onPointerLeave={() => {
                  setViewerPaused(false);
                  clearLongPress();
                }}
              onContextMenu={(e) => {
                e.preventDefault();
                clearLongPress();
                if (currentMoment.authorId === uid) {
                  setViewersMoment(currentMoment);
                } else {
                  setContextAuthorUid(currentMoment.authorId);
                }
              }}
            >
              <button
                type="button"
                onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                className="absolute inset-y-0 left-0 w-1/4 z-10 cursor-pointer"
                aria-label="Previous Moment"
              />
              <button
                type="button"
                onClick={() => {
                  if (activeSlideIdx < activeAuthorMoments.length - 1) {
                    setActiveSlideIdx((i) => i + 1);
                  } else {
                    setActiveAuthorUid(null);
                  }
                }}
                className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-pointer"
                aria-label="Next Moment"
              />

              {currentMoment.kind === 'text' ? (
                <motion.div
                  key={currentMoment.id}
                  initial={{ opacity: 0.5, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="w-full max-w-md h-[65dvh] rounded-3xl p-8 flex items-center justify-center text-center text-white font-display text-2xl font-bold shadow-2xl"
                  style={{
                    background:
                      currentMoment.bgGradient || MOMENT_GRADIENTS[0].css,
                  }}
                >
                  {currentMoment.textContent}
                </motion.div>
              ) : currentMoment.kind === 'video' &&
                currentMoment.mediaDataUrl ? (
                <video
                  key={currentMoment.id}
                  src={currentMoment.mediaDataUrl}
                  autoPlay
                  playsInline
                  controls
                  className="max-h-[72dvh] max-w-full rounded-3xl z-20"
                />
              ) : currentMoment.mediaDataUrl ? (
                <motion.img
                  key={currentMoment.id}
                  initial={{ opacity: 0.6 }}
                  animate={{ opacity: 1 }}
                  src={currentMoment.mediaDataUrl}
                  alt={currentMoment.caption || 'Moment'}
                  className="max-h-[72dvh] max-w-full rounded-3xl object-contain"
                />
              ) : null}

              {currentMoment.sticker && (
                <div className="absolute top-6 left-6 cipher-glass-card cipher-glass-refraction px-4 py-2 rounded-2xl text-white text-sm font-semibold flex items-center gap-2 z-20">
                  <span>{currentMoment.sticker.glyph}</span>
                  <span>{currentMoment.sticker.label}</span>
                </div>
              )}

              {currentMoment.caption && (
                <div className="absolute bottom-4 inset-x-6 text-center z-20">
                  <span className="inline-block px-4 py-2 rounded-2xl bg-black/55 backdrop-blur-md text-white text-sm">
                    {currentMoment.caption}
                  </span>
                </div>
              )}

              <MomentCenterHeartBurst bursts={heartBursts} />
            </div>

            {currentMoment.authorId !== uid ? (
              <form
                onSubmit={handleSendMomentReply}
                className="px-4 py-3 flex items-center gap-2 z-20"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply privately to ${currentMoment.authorName}...`}
                  className="flex-1 h-11 px-4 rounded-full bg-white/14 border border-white/28 backdrop-blur-md text-white text-sm placeholder:text-white/65 focus:outline-none focus:border-white/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                />
                <MomentLikeButton
                  liked={getMomentLikeState(currentMoment).liked}
                  count={getMomentLikeState(currentMoment).count}
                  burstTick={likeBurstTick}
                  onToggle={() => handleToggleMomentLike(currentMoment)}
                />
                <button
                  type="submit"
                  disabled={replySending || !replyText.trim()}
                  className="min-h-[44px] min-w-[44px] rounded-full bg-[#0A84FF] hover:bg-[#409CFF] text-white flex items-center justify-center cursor-pointer disabled:opacity-45 shadow-[0_4px_14px_rgba(10,132,255,0.4),inset_0_1px_0_rgba(255,255,255,0.4)] transition-colors"
                  aria-label="Send reply to chat"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="px-4 py-3 flex items-center justify-between gap-3 z-20">
                <button
                  type="button"
                  onClick={() => setViewersMoment(currentMoment)}
                  className="min-h-[42px] px-3.5 rounded-full bg-white/12 border border-white/20 text-white/90 text-xs font-semibold flex items-center gap-2 cursor-pointer backdrop-blur-md"
                >
                  <Eye className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{(currentMoment.viewerIds || []).length} views</span>
                  <span className="opacity-45">·</span>
                  <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                  <span>{getMomentLikeState(currentMoment).count} likes</span>
                </button>
                <MomentLikeButton
                  liked={getMomentLikeState(currentMoment).liked}
                  count={getMomentLikeState(currentMoment).count}
                  burstTick={likeBurstTick}
                  onToggle={() => handleToggleMomentLike(currentMoment)}
                />
              </div>
            )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Long-press Moment Context Sheet */}
      <AnimatePresence>
        {contextAuthorUid && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setContextAuthorUid(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-2 sm:hidden" />
              {contextAuthorUid === uid ? (
                <button
                  type="button"
                  onClick={() => {
                    const latestMine = myMoments[myMoments.length - 1];
                    setContextAuthorUid(null);
                    if (latestMine) setViewersMoment(latestMine);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-black/5 dark:bg-white/10 flex items-center gap-3 text-sm font-semibold cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-emerald-400" />
                  See Viewers
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    muteMomentUser(contextAuthorUid);
                    setContextAuthorUid(null);
                    if (activeAuthorUid === contextAuthorUid) {
                      setActiveAuthorUid(null);
                    }
                  }}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-black/5 dark:bg-white/10 flex items-center gap-3 text-sm font-semibold cursor-pointer"
                >
                  <VolumeX className="w-4 h-4 text-rose-400" />
                  Mute Moments
                </button>
              )}
              <button
                type="button"
                onClick={() => setContextAuthorUid(null)}
                className="w-full min-h-[42px] rounded-2xl text-xs text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Viewers List Sheet */}
      <AnimatePresence>
        {viewersMoment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setViewersMoment(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[75dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-lg font-semibold">
                    Views &amp; Likes
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {(viewersMoment.viewerIds || []).length} views ·{' '}
                    {(viewersMoment.likeIds || []).length} likes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewersMoment(null)}
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {(() => {
                const combinedIds = Array.from(
                  new Set([
                    ...(viewersMoment.likeIds || []),
                    ...(viewersMoment.viewerIds || []),
                  ])
                );
                if (combinedIds.length === 0) {
                  return (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      <Users className="w-7 h-7 mx-auto mb-2 opacity-60" />
                      No views or likes yet
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {combinedIds.map((viewerId) => {
                      const viewer = usersMap[viewerId];
                      const viewedMs = viewersMoment.viewedBy?.[viewerId];
                      const hasLiked = Boolean(
                        viewersMoment.likeIds?.includes(viewerId)
                      );
                      return (
                        <div
                          key={viewerId}
                          className="flex items-center justify-between p-3 rounded-2xl bg-black/5 dark:bg-white/6"
                        >
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={formatHandle(viewer)}
                              photoURL={getEffectiveAvatarUrl(
                                viewer,
                                uid,
                                acceptedContactIds,
                                blockedIds
                              )}
                              size="sm"
                            />
                            <span className="text-sm font-medium">
                              {formatHandle(viewer)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {hasLiked && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 dark:text-rose-300 text-[11px] font-semibold">
                                <Heart className="w-3 h-3 fill-current" />
                                Liked
                              </span>
                            )}
                            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                              {viewedMs ? formatShortTime(viewedMs) : 'Liked'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>
      </Portal>
    </div>
  );
};
