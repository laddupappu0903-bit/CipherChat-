import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  MessageCircle,
  Radio,
  Sparkles,
  Users,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { CipherProvider, useCipher } from './context/CipherContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { UnlockScreen } from './components/UnlockScreen';
import { ChatListPane } from './components/ChatListPane';
import { ChatThreadPane } from './components/ChatThreadPane';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PanicSensor } from './components/PanicSensor';
import { WaterDropNav, WaterDropNavItem } from './components/WaterDropNav';
import {
  getCallTimestampMs,
  isMissedSignalForUser,
} from './lib/presence';
import { resolveWallpaperCss } from './lib/theme';
import { BottomTab } from './types/cipher';

const OnboardingFlow = lazy(() =>
  import('./components/OnboardingFlow').then((m) => ({
    default: m.OnboardingFlow,
  }))
);
const SignalsTab = lazy(() =>
  import('./components/SignalsTab').then((m) => ({
    default: m.SignalsTab,
  }))
);
const MomentsTab = lazy(() =>
  import('./components/MomentsTab').then((m) => ({
    default: m.MomentsTab,
  }))
);
const ContactsTab = lazy(() =>
  import('./components/ContactsTab').then((m) => ({
    default: m.ContactsTab,
  }))
);
const SettingsTab = lazy(() =>
  import('./components/SettingsTab').then((m) => ({
    default: m.SettingsTab,
  }))
);
const CallOverlay = lazy(() =>
  import('./components/CallOverlay').then((m) => ({
    default: m.CallOverlay,
  }))
);
const AuraPromptModal = lazy(() =>
  import('./components/AuraPromptModal').then((m) => ({
    default: m.AuraPromptModal,
  }))
);
const UserGuideSlidesheet = lazy(() =>
  import('./components/UserGuideSlidesheet').then((m) => ({
    default: m.UserGuideSlidesheet,
  }))
);

const DropletPaneFallback: React.FC = () => (
  <div className="flex-1 h-full flex items-center justify-center p-6">
    <div className="cipher-droplet-breathe cipher-glass-lens cipher-glass-refraction w-12 h-12 rounded-2xl flex items-center justify-center text-emerald-500 dark:text-emerald-300">
      <ShieldCheck className="relative z-10 w-6 h-6" />
    </div>
  </div>
);

const CipherChatShell: React.FC = () => {
  const {
    authReady,
    publicProfileLoaded,
    firebaseUser,
    myPublicUser,
    isAppLocked,
    pendingSealedChatId,
    cancelSealedChatUnlock,
    clearOnceUnlockedChat,
    lockVaultNow,
    chats,
    isChatSealed,
    isChatUnlockedInSession,
    incomingRequests,
    contactRequestsIncoming,
    calls,
    themeJson,
    isAnyModalOpen,
    previewChatTrigger,
  } = useCipher();

  const [activeTab, setActiveTab] = useState<BottomTab>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [signalsSeenAtMs, setSignalsSeenAtMs] = useState<number>(0);
  const [showUserGuide, setShowUserGuide] = useState(false);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    try {
      const seen = window.localStorage.getItem('cipherchat_user_guide_seen_v1');
      if (seen !== 'true') {
        setShowUserGuide(true);
      }
    } catch {
      // ignore
    }
  }, [firebaseUser?.uid]);

  const handleCloseGuide = () => {
    try {
      window.localStorage.setItem('cipherchat_user_guide_seen_v1', 'true');
    } catch {
      // ignore
    }
    setShowUserGuide(false);
  };

  const handlePanic = React.useCallback(() => {
    setActiveChatId(null);
    lockVaultNow();
    document.title = 'CipherChat';
  }, [lockVaultNow]);

  useEffect(() => {
    if (!firebaseUser?.uid) {
      setSignalsSeenAtMs(0);
      return;
    }
    try {
      const saved = Number(
        window.localStorage.getItem(
          `cipherchat_signals_seen_${firebaseUser.uid}`
        ) || '0'
      );
      setSignalsSeenAtMs(Number.isFinite(saved) ? saved : 0);
    } catch {
      setSignalsSeenAtMs(0);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (activeTab !== 'signals' || !firebaseUser?.uid) return;
    const latestCallMs = calls.reduce(
      (max, c) => Math.max(max, getCallTimestampMs(c)),
      0
    );
    const seenAt = Math.max(Date.now(), latestCallMs);
    setSignalsSeenAtMs(seenAt);
    try {
      window.localStorage.setItem(
        `cipherchat_signals_seen_${firebaseUser.uid}`,
        String(seenAt)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [activeTab, calls, firebaseUser?.uid]);

  // Jump into an actual conversation when user clicks [Preview in Chat] in Tick Studio
  useEffect(() => {
    if (previewChatTrigger === 0) return;
    setActiveTab('chats');
    if (!activeChatId && chats.length > 0) {
      const openable =
        chats.find((c) => !isChatSealed(c.id)) || chats[0];
      if (openable) {
        setActiveChatId(openable.id);
      }
    }
  }, [previewChatTrigger, activeChatId, chats, isChatSealed]);

  // Open target chat when user clicks a Service Worker push notification
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'OPEN_CHAT_FROM_NOTIFICATION' && ev.data.chatId) {
        setActiveTab('chats');
        setActiveChatId(String(ev.data.chatId));
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () =>
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // If a Sealed Chat was just unlocked via UnlockScreen, open it automatically
  const prevPendingRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (
      prevPendingRef.current &&
      !pendingSealedChatId &&
      isChatUnlockedInSession(prevPendingRef.current)
    ) {
      setActiveChatId(prevPendingRef.current);
      setActiveTab('chats');
    }
    prevPendingRef.current = pendingSealedChatId;
  }, [pendingSealedChatId, isChatUnlockedInSession]);

  // Clear one-time Sealed Chat unlock whenever navigating away from that thread
  const handleSelectChat = (cid: string | null) => {
    if (cid !== activeChatId) {
      clearOnceUnlockedChat();
    }
    setActiveChatId(cid);
  };

  const handleSelectTab = (tab: BottomTab) => {
    if (tab !== 'chats') {
      clearOnceUnlockedChat();
    }
    setActiveTab(tab);
  };

  if (!authReady || (firebaseUser && !publicProfileLoaded)) {
    return (
      <div className="h-dvh w-full flex items-center justify-center bg-[#060B12] text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="cipher-droplet-breathe cipher-glass-lens cipher-glass-refraction w-13 h-13 rounded-2xl flex items-center justify-center text-emerald-300">
            <ShieldCheck className="relative z-10 w-6 h-6" />
          </div>
          <p className="text-xs text-white/75 font-medium">
            Initializing Vault...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate />;
  }

  // Mandatory First-Launch Onboarding: blocks all other screens until @username is claimed
  if (!myPublicUser?.username) {
    return (
      <Suspense fallback={<DropletPaneFallback />}>
        <OnboardingFlow />
      </Suspense>
    );
  }

  const unlockOverlay = isAppLocked ? (
    <UnlockScreen key="unlock-app" mode="app" />
  ) : pendingSealedChatId ? (
    <UnlockScreen
      key={`unlock-sealed-${pendingSealedChatId}`}
      mode="sealed_chat"
      onCancelSealed={cancelSealedChatUnlock}
    />
  ) : null;

  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const canRenderThread =
    activeChat &&
    (!isChatSealed(activeChat.id) || isChatUnlockedInSession(activeChat.id));

  const pendingReqCount = incomingRequests.filter(
    (r) => r.status === 'pending'
  ).length;
  const pendingContactCount = contactRequestsIncoming.filter(
    (r) => r.status === 'pending'
  ).length;

  const missedSignalsCount = calls.filter(
    (c) =>
      isMissedSignalForUser(c, firebaseUser?.uid || '') &&
      getCallTimestampMs(c) > signalsSeenAtMs
  ).length;

  const navItems: WaterDropNavItem[] = [
    {
      id: 'chats',
      label: 'Ciphers',
      icon: MessageCircle,
      badge: pendingReqCount > 0 ? pendingReqCount : undefined,
    },
    {
      id: 'signals',
      label: 'Signals',
      icon: Radio,
      badge: missedSignalsCount > 0 ? missedSignalsCount : undefined,
    },
    { id: 'moments', label: 'Echoes', icon: Sparkles },
    {
      id: 'contacts',
      label: 'Circles',
      icon: Users,
      badge: pendingContactCount > 0 ? pendingContactCount : undefined,
    },
    { id: 'settings', label: 'Vault', icon: Settings },
  ];

  const homeTheme = themeJson.home;
  const homeBgCss = homeTheme.wallpaper_value
    ? resolveWallpaperCss(
        homeTheme.wallpaper_type,
        homeTheme.wallpaper_value
      )
    : undefined;

  return (
    <AnimatePresence mode="wait">
      {unlockOverlay ? (
        unlockOverlay
      ) : (
        <motion.div
          key="cipher-workspace"
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          style={
            homeBgCss
              ? { background: homeBgCss, color: themeJson.text_color }
              : undefined
          }
          className="relative flex h-dvh w-full overflow-hidden cipher-ambient-bg text-slate-900 dark:text-slate-100"
        >
      {/* Living Drifting Water-Light Caustics behind Frosted Glass (100% GPU-composited) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden cipher-ambient-static">
        <div className="cipher-water-caustics-layer absolute inset-[-10%]">
          <div className="cipher-water-blob cipher-water-blob-1" />
          <div className="cipher-water-blob cipher-water-blob-2" />
          <div className="cipher-water-blob cipher-water-blob-3" />
          <div className="cipher-water-caustic-web" />
        </div>
      </div>

      {/* Desktop Left Floating Tilted-Surface Water-Drop Dock */}
      <WaterDropNav
        orientation="vertical"
        items={navItems}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        navStyle={homeTheme.nav_style}
        navColor={homeTheme.nav_color}
        activeTabColor={homeTheme.active_tab_color}
        inactiveTabColor={homeTheme.inactive_tab_color}
        unreadBadgeColor={homeTheme.unread_badge_color}
      />

      {/* Main Content Area with Compositor-Only Tab Transitions */}
      <div className="relative z-10 flex-1 flex h-full min-w-0 overflow-hidden">
        {activeTab === 'chats' ? (
          <div
            key="tab-chats"
            className="cipher-tab-enter flex-1 flex h-full min-w-0 overflow-hidden"
          >
            <div
              className={`${
                canRenderThread ? 'hidden lg:block' : 'block'
              } w-full lg:w-[360px] xl:w-[390px] h-full shrink-0`}
            >
              <ChatListPane
                activeChatId={activeChatId}
                onSelectChat={handleSelectChat}
              />
            </div>

            <div
              className={`${
                canRenderThread ? 'block' : 'hidden lg:flex'
              } flex-1 h-full min-w-0 flex-col`}
            >
              {canRenderThread ? (
                <div
                  key={activeChat.id}
                  className="cipher-thread-enter h-full w-full"
                >
                  <ChatThreadPane
                    chat={activeChat}
                    onBackMobile={() => handleSelectChat(null)}
                  />
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8">
                  <div className="cipher-glass-card cipher-glass-refraction max-w-sm w-full rounded-[32px] p-7 text-center text-slate-800 dark:text-slate-100">
                    <div className="cipher-droplet-breathe cipher-glass-lens cipher-glass-refraction w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-300 mb-4">
                      <ShieldCheck className="relative z-10 w-7 h-7" />
                    </div>
                    <h2 className="font-display text-lg font-bold">
                      Select an Encrypted Cipher
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300/80 mt-1.5 leading-relaxed">
                      Send Time-Locked Capsules, Peek-Once secrets, or enable Privacy Veil alongside 5-minute Edit and 24-hour Vanish.
                    </p>
                    <p className="mt-4 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      AES-256-GCM · ECDH P-256 · Device-Bound Keys
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            key={`tab-${activeTab}`}
            className="cipher-tab-enter flex-1 h-full min-w-0"
          >
            <Suspense fallback={<DropletPaneFallback />}>
              {activeTab === 'signals' ? (
                <SignalsTab
                  onOpenChat={(cid) => {
                    handleSelectChat(cid);
                    setActiveTab('chats');
                  }}
                />
              ) : activeTab === 'moments' ? (
                <MomentsTab
                  onOpenChatFromReply={(cid) => {
                    handleSelectChat(cid);
                    setActiveTab('chats');
                  }}
                />
              ) : activeTab === 'contacts' ? (
                <ContactsTab
                  onOpenChat={(cid) => {
                    handleSelectChat(cid);
                    setActiveTab('chats');
                  }}
                />
              ) : (
                <SettingsTab
                  onOpenChat={(cid) => {
                    handleSelectChat(cid);
                    setActiveTab('chats');
                  }}
                  onOpenGuide={() => setShowUserGuide(true)}
                />
              )}
            </Suspense>
          </div>
        )}
      </div>

      {/* Mobile Floating Tilted-Surface Water-Drop Capsule Dock */}
      {!(activeTab === 'chats' && canRenderThread) && !isAnyModalOpen && (
        <WaterDropNav
          orientation="horizontal"
          items={navItems}
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          navStyle={homeTheme.nav_style}
          navColor={homeTheme.nav_color}
          activeTabColor={homeTheme.active_tab_color}
          inactiveTabColor={homeTheme.inactive_tab_color}
          unreadBadgeColor={homeTheme.unread_badge_color}
        />
      )}

      {/* Emergency Panic Sensor & Floating Button */}
      <PanicSensor onPanic={handlePanic} />

      {/* Voice & Video Call Overlay */}
      <Suspense fallback={null}>
        <AnimatePresence>
          <CallOverlay />
        </AnimatePresence>
      </Suspense>

      {/* Aura Prompt Modal for Existing Users */}
      <Suspense fallback={null}>
        <AuraPromptModal />
      </Suspense>

      {/* App User Guide Slidesheet */}
      {showUserGuide && (
        <Suspense fallback={null}>
          <UserGuideSlidesheet onClose={handleCloseGuide} />
        </Suspense>
      )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <CipherProvider>
          <OfflineIndicator />
          <CipherChatShell />
        </CipherProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
