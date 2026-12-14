import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  EmailAuthProvider,
  OAuthProvider,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  unlink,
  updatePassword,
} from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  appleProvider,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import {
  LocalVaultConfig,
  PassphraseKeyBackupBundle,
  VAULT_PIN_MAX_LENGTH,
  VAULT_PIN_MIN_LENGTH,
  authenticateBiometricCredential,
  computeLockoutDurationMs,
  decryptPayload,
  deriveDirectAesKey,
  detectDeviceBiometricCapabilities,
  DeviceBiometricCapabilities,
  encryptPayload,
  ensureIdentityKeyPair,
  exportPassphraseKeyBackup,
  generateGroupRoomAesKey,
  generatePinSalt,
  hashVaultPin,
  importPassphraseKeyBackup,
  isEmbeddedCrossOriginFrame,
  readLocalVaultConfig,
  registerBiometricCredential,
  unwrapGroupRoomKey,
  validateVaultPin,
  verifyVaultPin,
  wrapGroupRoomKey,
  writeLocalVaultConfig,
} from '../lib/crypto';
import {
  RatchetHeader,
  decryptRatchetMessage,
  encryptRatchetMessage,
} from '../lib/ratchet';
import { VeilGuardMode } from '../lib/safetyMedia';
import {
  buildUsernameSuggestions,
  getUsernameCooldownRemainingDays,
  normalizeUsername,
  validateUsernameFormat,
} from '../lib/usernames';
import {
  DEFAULT_THEME_JSON,
  applyTheme,
  resolveEffectiveTheme,
} from '../lib/theme';
import {
  OutgoingMessageStatus,
  loadLocalTickStyle,
  resolveTickStyle,
  saveLocalTickStyle,
} from '../lib/ticks';
import {
  DEFAULT_CHAT_NOTIFICATION,
  DEFAULT_GLOBAL_NOTIFICATIONS,
  dispatchCipherNotification,
  registerCipherServiceWorker,
} from '../lib/notifications';
import {
  getTimezoneFallbackLocation,
  resolveLoginLocation,
} from '../lib/location';
import {
  DECOY_CHATS,
  DECOY_GUEST_USER,
  DECOY_USERS,
  isDecoyChatId,
} from '../lib/decoy';
import {
  AppLockTimeout,
  AuthProviderId,
  BlockRecord,
  BlockRequest,
  BubblePhysicsType,
  CallProvider,
  CallSession,
  CallType,
  ChatNotificationConfig,
  ChatRoom,
  ChatThemeConfig,
  CipherAura,
  ContactRequest,
  DecryptedMessage,
  DecryptedPayload,
  DpPrivacy,
  EncryptedMessageDoc,
  GlobalNotificationConfig,
  LoginLocationInfo,
  LoverPair,
  MomentAudienceList,
  MomentItem,
  PrivateUser,
  PublicUser,
  SafetyReportRecord,
  SosAlertRecord,
  TalkRequest,
  ThemeJson,
  TickStyleConfig,
} from '../types/cipher';

export interface DpViewRecord {
  viewerUid: string;
  viewerUsername?: string;
  viewCount: number;
  lastViewedAtMs?: number;
}

export interface UsernameCheckResult {
  ok: boolean;
  normalized: string;
  status: 'available' | 'taken' | 'reserved' | 'invalid';
  message: string;
  suggestions: string[];
}

export const MASTER_ADMIN_EMAIL = 'sssavikshan@gmail.com';
export const BLOCK_REQUEST_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const LOVER_COOLDOWN_MS = 15 * 60 * 1000;
export const LOVER_THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export interface PendingBiometricEnrollment {
  credentialId: string;
  publicKey?: string;
}

interface CipherContextValue {
  authReady: boolean;
  publicProfileLoaded: boolean;
  firebaseUser: User | null;
  isMasterAdmin: boolean;
  myPublicUser: PublicUser | null;
  myPrivateUser: PrivateUser | null;
  usersMap: Record<string, PublicUser>;
  allUsers: PublicUser[];
  chats: ChatRoom[];
  unreadChatIds: Set<string>;
  incomingRequests: TalkRequest[];
  outgoingRequests: TalkRequest[];
  contactRequestsIncoming: ContactRequest[];
  contactRequestsOutgoing: ContactRequest[];
  acceptedContactIds: Set<string>;
  moments: MomentItem[];
  myPrivateKey: CryptoKey | null;
  myPublicKeyJwk: JsonWebKey | null;
  myFingerprint: string;
  biometricHardwareAvailable: boolean;
  faceHardwareAvailable: boolean;
  biometricInIframe: boolean;
  refreshBiometricCapabilities: () => Promise<DeviceBiometricCapabilities>;
  theme: 'dark' | 'light';
  toggleTheme: () => Promise<void>;
  // Unified Theme Engine (My Space + Per-Chat Themes)
  themeJson: ThemeJson;
  rawThemeJson: ThemeJson;
  chatThemes: Record<string, Partial<ChatThemeConfig>>;
  activeThemeChatId: string | null;
  setActiveThemeChatId: (chatId: string | null) => void;
  saveThemeJson: (next: ThemeJson) => Promise<void>;
  saveTickStyle: (next: TickStyleConfig) => Promise<void>;
  previewChatTrigger: number;
  previewTickStyleInChat: (next?: TickStyleConfig) => Promise<void>;
  latestOutgoingStatusByChatId: Record<string, OutgoingMessageStatus>;
  setChatLatestOutgoingStatus: (
    chatId: string,
    status: OutgoingMessageStatus
  ) => void;
  saveChatThemeOverride: (
    chatId: string,
    override: Partial<ChatThemeConfig> | null
  ) => Promise<void>;
  // Vault Lock (Level 1 & Level 2) & Security Lockout & Cipher Labs
  isAppLocked: boolean;
  pinLockoutUntilMs: number | null;
  isDecoyActive: boolean;
  hasVaultPin: boolean;
  hasDecoyPin: boolean;
  sealedChatIds: string[];
  enterDecoyMode: () => void;
  exitDecoyMode: () => void;
  setupDecoyPin: (pin: string) => Promise<{ ok: boolean; message?: string }>;
  toggleDecoyVault: (enabled: boolean) => Promise<void>;
  updatePanicShake: (cfg: {
    panicShakeEnabled?: boolean;
    panicShakeSensitivity?: 'low' | 'medium' | 'high';
    floatingPanicButtonEnabled?: boolean;
  }) => Promise<void>;
  updateOneTimeDp: (cfg: {
    oneTimeDpEnabled?: boolean;
    backupPhotoUrl?: string;
  }) => Promise<void>;
  dpViewers: DpViewRecord[];
  peerDpViewCounts: Record<string, number>;
  recordDpView: (
    ownerUid: string
  ) => Promise<{ count: number; switchedToBackup: boolean }>;
  resetDpViews: () => Promise<void>;
  saveCustomFontMap: (userFonts: Record<string, string>) => Promise<void>;
  updateHandwritingSettings: (cfg: {
    useHandwritingForMyMessages?: boolean;
  }) => Promise<void>;
  updateBubblePhysics: (cfg: {
    bubblePhysics?: BubblePhysicsType;
    bubblePhysicsScope?: 'global' | 'chat';
    chatBubblePhysics?: Record<string, BubblePhysicsType>;
  }) => Promise<void>;
  resetCipherLabsDefaults: () => Promise<void>;
  pendingSealedChatId: string | null;
  sessionUnlockedSealedChats: string[];
  activeOnceUnlockedChatId: string | null;
  hasVaultAuthConfigured: boolean;
  openSealedChatUnlock: (chatId: string) => void;
  cancelSealedChatUnlock: () => void;
  clearOnceUnlockedChat: () => void;
  unlockWithBiometric: (opts?: {
    deferRevealMs?: number;
  }) => Promise<{ ok: boolean; message?: string; blockedByIframe?: boolean }>;
  unlockWithFace: (opts?: {
    deferRevealMs?: number;
  }) => Promise<{ ok: boolean; message?: string; blockedByIframe?: boolean }>;
  unlockWithPin: (pin: string) => Promise<{ ok: boolean; message?: string }>;
  lockVaultNow: () => void;
  updateVaultSettings: (patch: Partial<PrivateUser>) => Promise<void>;
  setupVaultPin: (pin: string) => Promise<void>;
  // Veil Guard, Cipher SOS, Passphrase Key Backup, Forward Secrecy & Group Key Rotation
  veilGuardMode: VeilGuardMode;
  updateVeilGuardMode: (mode: VeilGuardMode) => Promise<void>;
  trustedContactUid: string;
  updateTrustedContact: (peerUid: string) => Promise<void>;
  incomingSosAlerts: SosAlertRecord[];
  triggerCipherSos: (params: {
    chat: ChatRoom;
    offenderUid: string;
    reason?: string;
    recentMessages?: DecryptedMessage[];
  }) => Promise<{ sosSent: boolean; reportId: string }>;
  dismissSosAlert: (alertId: string) => Promise<void>;
  exportKeyBackup: (passphrase: string) => Promise<PassphraseKeyBackupBundle>;
  restoreKeyBackup: (
    bundle: PassphraseKeyBackupBundle,
    passphrase: string
  ) => Promise<void>;
  lookupRateLimitedUntilMs: number | null;
  dailyTalkRequestsRemaining: number;
  isPeerKeyChanged: (peerUid: string) => boolean;
  acceptPeerKeyChange: (peerUid: string) => Promise<void>;
  clearExpiredLastPreview: (chatId: string) => Promise<void>;
  beginBiometricEnrollment: () => Promise<{
    ok: boolean;
    pending?: PendingBiometricEnrollment;
    message?: string;
    blockedByIframe?: boolean;
  }>;
  confirmAndEnableBiometric: (
    pending: PendingBiometricEnrollment,
    opts?: { enableAppLock?: boolean }
  ) => Promise<{ ok: boolean; message?: string; blockedByIframe?: boolean }>;
  forgetBiometric: () => Promise<void>;
  beginFaceEnrollment: () => Promise<{
    ok: boolean;
    pending?: PendingBiometricEnrollment;
    message?: string;
    blockedByIframe?: boolean;
  }>;
  confirmAndEnableFaceUnlock: (
    pending: PendingBiometricEnrollment,
    opts?: { enableAppLock?: boolean }
  ) => Promise<{ ok: boolean; message?: string; blockedByIframe?: boolean }>;
  forgetFaceUnlock: () => Promise<void>;
  toggleSealChat: (chatId: string) => Promise<void>;
  isChatSealed: (chatId: string) => boolean;
  isChatUnlockedInSession: (chatId: string) => boolean;
  markChatRead: (chatId: string) => void;
  // Auth & Onboarding / Profile
  signInWithApple: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (
    email: string,
    password: string
  ) => Promise<{ needsVerification: boolean }>;
  unlinkAppleId: (newPassword: string) => Promise<void>;
  deleteAppleAccount: () => Promise<void>;
  signOutUser: () => Promise<void>;
  checkUsernameAvailability: (raw: string) => Promise<UsernameCheckResult>;
  completeOnboarding: (opts: {
    username: string;
    photoURL: string;
    displayName?: string;
    cipherAura?: CipherAura;
  }) => Promise<void>;
  changeUsername: (newRaw: string) => Promise<void>;
  updateProfilePhoto: (photoURL: string) => Promise<void>;
  updateDpPrivacy: (dpPrivacy: DpPrivacy) => Promise<void>;
  updatePulsePrivacy: (pulsePrivacy: DpPrivacy) => Promise<void>;
  updateCipherAura: (cipherAura: CipherAura) => Promise<void>;
  refreshLoginLocation: () => Promise<LoginLocationInfo | null>;
  upsertKnownUser: (user: PublicUser) => void;
  // Contacts by Username
  searchUsersByUsername: (rawQuery: string) => Promise<PublicUser[]>;
  sendContactRequest: (peer: PublicUser) => Promise<void>;
  respondToContactRequest: (
    req: ContactRequest,
    action: 'accepted' | 'declined' | 'blocked'
  ) => Promise<void>;
  removeContact: (targetUid: string) => Promise<void>;
  renameSavedContact: (targetUid: string, nickname: string) => Promise<void>;
  // Crypto & Chats
  getChatAesKey: (chat: ChatRoom) => Promise<CryptoKey | null>;
  encryptDirectRatchet: (
    chat: ChatRoom,
    plaintext: string
  ) => Promise<{
    ciphertext: string;
    iv: string;
    ratchetHeader?: RatchetHeader;
    ratchetVersion?: number;
  }>;
  decryptDirectRatchet: (
    chat: ChatRoom,
    msg: EncryptedMessageDoc
  ) => Promise<string>;
  startDirectChat: (
    peer: PublicUser,
    opts?: { viaAcceptedRequest?: boolean }
  ) => Promise<string>;
  createGroupChat: (title: string, members: PublicUser[]) => Promise<string>;
  leaveGroupChat: (chatId: string) => Promise<void>;
  removeGroupMember: (chatId: string, memberUid: string) => Promise<void>;
  rotateGroupRoomKey: (chatId: string, excludeUid?: string) => Promise<void>;
  sendTalkRequest: (peer: PublicUser, introNote: string) => Promise<void>;
  respondToTalkRequest: (
    req: TalkRequest,
    action: 'accepted' | 'declined' | 'blocked'
  ) => Promise<string | null>;
  toggleLoverMode: (
    chatId: string,
    enabled: boolean,
    mood?: string
  ) => Promise<void>;
  updateReadReceiptsSetting: (enabled: boolean) => Promise<void>;
  updateAbout: (about: string) => Promise<void>;
  markSafetyNumberVerified: (peerUid: string, fingerprint: string) => Promise<void>;
  // Block Second-Chance Requests + Mutual Lover Mode
  blocksOutgoing: BlockRecord[];
  blocksIncoming: BlockRecord[];
  blockRequestsIncoming: BlockRequest[];
  blockRequestsOutgoing: BlockRequest[];
  getActiveBlockWith: (peerUid: string) => {
    blockedByMe: BlockRecord | null;
    blockedByPeer: BlockRecord | null;
  };
  sendBlockRequestMessage: (blockerUid: string, message: string) => Promise<void>;
  respondToBlockRequest: (
    req: BlockRequest,
    action: 'unblock_reply' | 'read_keep' | 'block_requests_too'
  ) => Promise<string | null>;
  blockUser: (targetUid: string, forceFullBlock?: boolean) => Promise<void>;
  unblockUser: (targetUid: string) => Promise<void>;
  loverPairs: LoverPair[];
  getLoverPairWith: (peerUid: string) => LoverPair | null;
  sendLoverModeInvite: (peerUid: string, chatId: string, mood?: string) => Promise<void>;
  respondToLoverInvite: (
    pairId: string,
    chatId: string,
    accept: boolean
  ) => Promise<void>;
  turnOffLoverMode: (pairId: string, chatId?: string) => Promise<void>;
  confirmLoverPairActive: (pairId: string) => Promise<void>;
  saveLoverPrivateNote: (peerUid: string, note: string) => Promise<void>;
  // Voice + Video Calls + Notifications
  calls: CallSession[];
  activeCall: CallSession | null;
  incomingCall: CallSession | null;
  startCall: (
    chat: ChatRoom,
    callType: CallType,
    provider?: CallProvider
  ) => Promise<{ ok: boolean; reason?: string }>;
  switchCallProvider: (call: CallSession, provider: CallProvider) => Promise<void>;
  acceptCall: (call: CallSession) => Promise<void>;
  declineCall: (call: CallSession, quickText?: string) => Promise<void>;
  endCall: (call: CallSession, durationSec: number) => Promise<void>;
  globalNotifications: GlobalNotificationConfig;
  getChatNotificationConfig: (chatId: string) => ChatNotificationConfig;
  updateGlobalNotifications: (cfg: GlobalNotificationConfig) => Promise<void>;
  updateChatNotification: (
    chatId: string,
    cfg: ChatNotificationConfig
  ) => Promise<void>;
  // Ghost Message Cleanup & Reporting
  cleanupExpiredGhostMessages: (chatId: string) => Promise<void>;
  reportAndDeleteGhostMessage: (
    chatId: string,
    msg: EncryptedMessageDoc,
    reason: string
  ) => Promise<void>;
  // Moments helpers
  toggleCloseCircle: (targetUid: string) => Promise<void>;
  saveMomentList: (list: MomentAudienceList) => Promise<void>;
  deleteMomentList: (listId: string) => Promise<void>;
  muteMomentUser: (targetUid: string) => Promise<void>;
  unmuteMomentUser: (targetUid: string) => Promise<void>;
  // Chat Organization (Pin, Archive, Star, Forward, Pin Message)
  togglePinChat: (chatId: string) => Promise<void>;
  toggleArchiveChat: (chatId: string) => Promise<void>;
  toggleStarMessage: (
    chatId: string,
    messageId: string,
    snippet: string
  ) => Promise<void>;
  togglePinMessageInChat: (
    chatId: string,
    messageId?: string,
    preview?: string
  ) => Promise<void>;
  forwardMessageToChat: (
    targetChatId: string,
    messageDoc: DecryptedMessage
  ) => Promise<void>;
  // Global modal overlay tracker to prevent mobile dock overlap
  isAnyModalOpen: boolean;
  registerModal: (isOpen: boolean) => void;
}

export const CipherContext = createContext<CipherContextValue | null>(null);

const LOCAL_LOCK_META_KEY = 'cipherchat_vault_lock_meta';
const LOCAL_READ_MAP_KEY = 'cipherchat_last_read_ms';
const LOCAL_PIN_LOCKOUT_KEY = 'cipherchat_pin_lockout';
const LOCAL_DP_VIEWS_KEY = 'cipherchat_dp_views';

function readLocalDpViews(uid: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${LOCAL_DP_VIEWS_KEY}_${uid}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalDpViews(uid: string, map: Record<string, number>) {
  try {
    localStorage.setItem(`${LOCAL_DP_VIEWS_KEY}_${uid}`, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalLockMeta(uid: string): {
  appLockEnabled: boolean;
  appLockTimeout: AppLockTimeout;
} | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_LOCK_META_KEY}_${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalLockMeta(
  uid: string,
  appLockEnabled: boolean,
  appLockTimeout: AppLockTimeout
) {
  try {
    localStorage.setItem(
      `${LOCAL_LOCK_META_KEY}_${uid}`,
      JSON.stringify({ appLockEnabled, appLockTimeout })
    );
  } catch {
    // ignore storage quota errors
  }
}

function readLocalLastReadMap(uid: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${LOCAL_READ_MAP_KEY}_${uid}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function resolveAuthProviderFields(user: User): {
  auth_provider: AuthProviderId;
  apple_id: string | null;
  email: string;
} {
  const appleEntry = user.providerData?.find(
    (p) => p.providerId === 'apple.com'
  );
  const googleEntry = user.providerData?.find(
    (p) => p.providerId === 'google.com'
  );
  const email = (
    user.email ||
    appleEntry?.email ||
    googleEntry?.email ||
    ''
  ).slice(0, 160);

  if (appleEntry) {
    return {
      auth_provider: 'apple',
      apple_id: (appleEntry.uid || user.uid).slice(0, 256),
      email,
    };
  }
  if (googleEntry) {
    return {
      auth_provider: 'google',
      apple_id: null,
      email,
    };
  }
  return {
    auth_provider: 'email',
    apple_id: null,
    email,
  };
}

function mapFirebaseAuthError(err: unknown, fallback: string): Error {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Sign in was cancelled.');
  }
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'This sign-in provider is not enabled in Firebase Authentication yet. Enable it in Firebase Console > Authentication > Sign-in method.'
    );
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return new Error(
      'An account already exists with this email. Sign in with your previous method first.'
    );
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return new Error('Invalid email or password.');
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('An account already exists with this email.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Choose a stronger password (at least 8 characters).');
  }
  if (code === 'auth/popup-blocked') {
    return new Error(
      'Popup was blocked by your browser. Allow popups for this site and try again.'
    );
  }
  if (code === 'auth/unauthorized-domain') {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return new Error(
      `Sign-in is not authorized for ${host}. Add this domain in Firebase Console > Authentication > Settings > Authorized domains.`
    );
  }
  if (code === 'auth/requires-recent-login') {
    return new Error('Please re-verify your login and try again.');
  }
  return err instanceof Error ? err : new Error(fallback);
}

export const CipherProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [publicProfileLoaded, setPublicProfileLoaded] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [myPublicUser, setMyPublicUser] = useState<PublicUser | null>(null);
  const [myPrivateUser, setMyPrivateUser] = useState<PrivateUser | null>(null);
  const [allUsers, setAllUsers] = useState<PublicUser[]>([]);
  const [knownUsers, setKnownUsers] = useState<Record<string, PublicUser>>({});
  const fetchedKnownUidsRef = useRef<Set<string>>(new Set());
  const [chats, setChats] = useState<ChatRoom[]>([]);
  const [lastReadMap, setLastReadMap] = useState<Record<string, number>>({});
  const [incomingRequests, setIncomingRequests] = useState<TalkRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<TalkRequest[]>([]);
  const [contactRequestsIncoming, setContactRequestsIncoming] = useState<
    ContactRequest[]
  >([]);
  const [contactRequestsOutgoing, setContactRequestsOutgoing] = useState<
    ContactRequest[]
  >([]);
  const [blocksOutgoing, setBlocksOutgoing] = useState<BlockRecord[]>([]);
  const [blocksIncoming, setBlocksIncoming] = useState<BlockRecord[]>([]);
  const [blockRequestsIncoming, setBlockRequestsIncoming] = useState<
    BlockRequest[]
  >([]);
  const [blockRequestsOutgoing, setBlockRequestsOutgoing] = useState<
    BlockRequest[]
  >([]);
  const [loverPairs, setLoverPairs] = useState<LoverPair[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [rawMoments, setRawMoments] = useState<MomentItem[]>([]);

  const [myPrivateKey, setMyPrivateKey] = useState<CryptoKey | null>(null);
  const [myPublicKeyJwk, setMyPublicKeyJwk] = useState<JsonWebKey | null>(null);
  const [myFingerprint, setMyFingerprint] = useState('');
  const [biometricHardwareAvailable, setBiometricHardwareAvailable] =
    useState(false);
  const [faceHardwareAvailable, setFaceHardwareAvailable] = useState(false);
  const [biometricInIframe, setBiometricInIframe] = useState(() =>
    isEmbeddedCrossOriginFrame()
  );
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeThemeChatId, setActiveThemeChatId] = useState<string | null>(null);
  const [previewChatTrigger, setPreviewChatTrigger] = useState(0);
  const [latestOutgoingStatusByChatId, setLatestOutgoingStatusByChatId] =
    useState<Record<string, OutgoingMessageStatus>>({});

  // Global modal overlay tracker
  const [modalCount, setModalCount] = useState(0);
  const registerModal = useCallback((isOpen: boolean) => {
    setModalCount((prev) => Math.max(0, prev + (isOpen ? 1 : -1)));
  }, []);
  const isAnyModalOpen = modalCount > 0;

  // Vault Lock & Cipher Labs state (local-only salted scrypt hashes, decoy & sealed list)
  const [localVaultConfig, setLocalVaultConfig] = useState<LocalVaultConfig>(() => ({
    sealedChatIds: [],
    failedAttempts: 0,
    lockedUntilMs: 0,
    lockoutLevel: 0,
    updatedAtMs: 0,
  }));
  const localVaultConfigRef = useRef<LocalVaultConfig>(localVaultConfig);
  localVaultConfigRef.current = localVaultConfig;
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [isDecoyActive, setIsDecoyActive] = useState(false);
  const [pinLockoutUntilMs, setPinLockoutUntilMs] = useState<number | null>(
    null
  );
  const [sosAlerts, setSosAlerts] = useState<SosAlertRecord[]>([]);
  const [lookupRateLimitedUntilMs, setLookupRateLimitedUntilMs] = useState<
    number | null
  >(null);
  const exactLookupTimestampsRef = useRef<number[]>([]);
  const recordedBaselineKeyUidsRef = useRef<Set<string>>(new Set());
  const [dpViewers, setDpViewers] = useState<DpViewRecord[]>([]);
  const [peerDpViewCounts, setPeerDpViewCounts] = useState<
    Record<string, number>
  >({});
  const [pendingSealedChatId, setPendingSealedChatId] = useState<string | null>(
    null
  );
  const [sessionUnlockedSealedChats, setSessionUnlockedSealedChats] = useState<
    string[]
  >([]);
  const [activeOnceUnlockedChatId, setActiveOnceUnlockedChatId] = useState<
    string | null
  >(null);

  const chatKeyCacheRef = useRef<Map<string, CryptoKey>>(new Map());
  const backgroundedAtRef = useRef<number | null>(null);
  const initialLockEvaluatedRef = useRef(false);
  const notifiedChatTimestampsRef = useRef<Record<string, number>>({});
  const pendingAppleTokenRef = useRef<string | null>(null);
  const biometricRevealTimerRef = useRef<number | null>(null);

  const refreshBiometricCapabilities = useCallback(async () => {
    const caps = await detectDeviceBiometricCapabilities();
    setBiometricHardwareAvailable(caps.platformAvailable);
    setFaceHardwareAvailable(caps.faceAvailable);
    setBiometricInIframe(caps.inIframe);
    return caps;
  }, []);

  // Boot connection test + biometric availability + service worker registration
  useEffect(() => {
    testConnection();
    refreshBiometricCapabilities();
    registerCipherServiceWorker();
    return () => {
      if (biometricRevealTimerRef.current !== null) {
        window.clearTimeout(biometricRevealTimerRef.current);
      }
    };
  }, [refreshBiometricCapabilities]);

  // Sync theme class + unified theme_json CSS variables
  const rawThemeJson = useMemo<ThemeJson>(() => {
    const base = myPrivateUser?.themeJson || DEFAULT_THEME_JSON;
    if (base.tick_style) {
      return {
        ...base,
        tick_style: resolveTickStyle(base.tick_style),
      };
    }
    const localTick = loadLocalTickStyle(firebaseUser?.uid);
    return {
      ...base,
      tick_style: resolveTickStyle(localTick),
    };
  }, [myPrivateUser?.themeJson, firebaseUser?.uid]);

  const themeJson = useMemo<ThemeJson>(() => {
    return resolveEffectiveTheme(rawThemeJson, theme);
  }, [rawThemeJson, theme]);

  const chatThemes = useMemo<Record<string, Partial<ChatThemeConfig>>>(() => {
    return myPrivateUser?.chatThemes || {};
  }, [myPrivateUser?.chatThemes]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const activeOverride = activeThemeChatId
      ? chatThemes[activeThemeChatId]
      : undefined;
    applyTheme(themeJson, activeOverride);
  }, [theme, themeJson, chatThemes, activeThemeChatId]);

  // Auth listener + identity keypair bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      chatKeyCacheRef.current.clear();
      initialLockEvaluatedRef.current = false;
      setSessionUnlockedSealedChats([]);
      setActiveOnceUnlockedChatId(null);
      setPendingSealedChatId(null);
      setActiveCallId(null);

      if (!user) {
        setMyPublicUser(null);
        setPublicProfileLoaded(false);
        setMyPrivateUser(null);
        setAllUsers([]);
        setKnownUsers({});
        fetchedKnownUidsRef.current.clear();
        setMyPrivateKey(null);
        setMyPublicKeyJwk(null);
        setMyFingerprint('');
        setChats([]);
        setLastReadMap({});
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setContactRequestsIncoming([]);
        setContactRequestsOutgoing([]);
        setBlocksOutgoing([]);
        setBlocksIncoming([]);
        setBlockRequestsIncoming([]);
        setBlockRequestsOutgoing([]);
        setLoverPairs([]);
        setCalls([]);
        setRawMoments([]);
        setDpViewers([]);
        setPeerDpViewCounts({});
        setSosAlerts([]);
        setLocalVaultConfig({
          sealedChatIds: [],
          failedAttempts: 0,
          lockedUntilMs: 0,
          lockoutLevel: 0,
          updatedAtMs: 0,
        });
        setPinLockoutUntilMs(null);
        setLookupRateLimitedUntilMs(null);
        exactLookupTimestampsRef.current = [];
        recordedBaselineKeyUidsRef.current.clear();
        setIsDecoyActive(false);
        setIsAppLocked(false);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      setPublicProfileLoaded(false);
      setLastReadMap(readLocalLastReadMap(user.uid));
      setPeerDpViewCounts(readLocalDpViews(user.uid));
      const localCfg = readLocalVaultConfig(user.uid);
      setLocalVaultConfig(localCfg);
      if (localCfg.lockedUntilMs > Date.now()) {
        setPinLockoutUntilMs(localCfg.lockedUntilMs);
      } else {
        setPinLockoutUntilMs(null);
        if (localCfg.lockedUntilMs > 0) {
          const cleared = writeLocalVaultConfig(user.uid, {
            lockedUntilMs: 0,
          });
          setLocalVaultConfig(cleared);
        }
      }
      const cachedMeta = readLocalLockMeta(user.uid);
      if (cachedMeta?.appLockEnabled) {
        setIsAppLocked(true);
      }

      try {
        const { privateKey, publicKeyJwk, fingerprint } =
          await ensureIdentityKeyPair(user.uid);
        setMyPrivateKey(privateKey);
        setMyPublicKeyJwk(publicKeyJwk);
        setMyFingerprint(fingerprint);

        const providerInfo = resolveAuthProviderFields(user);
        const pubRef = doc(db, 'users_public', user.uid);
        const pubSnap = await getDoc(pubRef);
        const displayName = (
          user.displayName?.trim() || 'Cipher Member'
        ).slice(0, 80);

        if (!pubSnap.exists()) {
          const fallbackLoc = getTimezoneFallbackLocation();
          const initialDoc: PublicUser = {
            uid: user.uid,
            displayName,
            photoURL: user.photoURL || '',
            dpPrivacy: 'everyone' as DpPrivacy,
            pulsePrivacy: 'everyone' as DpPrivacy,
            loginLocation: fallbackLoc,
            about: 'Protected by CipherChat Vault',
            publicKeyJwk,
            keyFingerprint: fingerprint,
            readReceiptsEnabled: true,
            createdAtMs: Date.now(),
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(pubRef, initialDoc);
          setMyPublicUser(initialDoc);
        } else {
          const existingPub = pubSnap.data() as PublicUser;
          setMyPublicUser(existingPub);
          await updateDoc(pubRef, {
            publicKeyJwk,
            keyFingerprint: fingerprint,
            ...(!existingPub.createdAtMs ? { createdAtMs: Date.now() } : {}),
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setPublicProfileLoaded(true);

        // Non-blocking login location enrichment so auth boot remains instant
        resolveLoginLocation()
          .then((loc) =>
            updateDoc(pubRef, {
              loginLocation: loc,
              updatedAt: serverTimestamp(),
            })
          )
          .catch(() => {
            // Keep existing or fallback timezone location
          });

        const privRef = doc(db, 'users_private', user.uid);
        const privSnap = await getDoc(privRef);
        const appleToken = pendingAppleTokenRef.current;
        pendingAppleTokenRef.current = null;

        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid: user.uid,
            email: providerInfo.email,
            apple_id: providerInfo.apple_id,
            auth_provider: providerInfo.auth_provider,
            ...(appleToken ? { appleCredentialToken: appleToken } : {}),
            appLockEnabled: false,
            appLockTimeout: 'immediate',
            sealedAuthFrequency: 'every_time',
            biometricEnabled: false,
            closeCircleIds: [],
            momentLists: [
              { id: 'list_friends', name: 'Friends', memberIds: [] },
              { id: 'list_family', name: 'Family', memberIds: [] },
              { id: 'list_work', name: 'Work', memberIds: [] },
            ],
            mutedMomentUserIds: [],
            blockedUserIds: [],
            contactNicknames: {},
            verifiedSafetyNumbers: {},
            knownKeyFingerprints: {},
            veilGuardMode: 'blur',
            trustedContactUid: '',
            dailyTalkRequestTimestamps: [],
            privacyVeilEnabled: false,
            themePreference: 'dark',
            themeJson: DEFAULT_THEME_JSON,
            chatThemes: {},
            notificationSettings: DEFAULT_GLOBAL_NOTIFICATIONS,
            chatNotifications: {},
            loverPrivateNotes: {},
            updatedAt: serverTimestamp(),
          });
        } else {
          const existingPriv = privSnap.data() as PrivateUser;
          const patch: Record<string, unknown> = {};
          if (
            providerInfo.email &&
            existingPriv.email !== providerInfo.email
          ) {
            patch.email = providerInfo.email;
          }
          if (existingPriv.auth_provider !== providerInfo.auth_provider) {
            patch.auth_provider = providerInfo.auth_provider;
          }
          if (
            providerInfo.apple_id &&
            existingPriv.apple_id !== providerInfo.apple_id
          ) {
            patch.apple_id = providerInfo.apple_id;
          }
          if (appleToken) {
            patch.appleCredentialToken = appleToken;
          }
          // One-time migration: move legacy Firestore PIN/decoy/sealedChatIds into local-only storage & scrub Firestore
          const hasLegacyFirestoreSecrets = Boolean(
            existingPriv.pinHash ||
              existingPriv.pinSalt ||
              existingPriv.decoyPinHash ||
              (existingPriv.sealedChatIds && existingPriv.sealedChatIds.length > 0)
          );
          if (hasLegacyFirestoreSecrets) {
            const currentLocal = readLocalVaultConfig(user.uid);
            const nextLocalPatch: Partial<LocalVaultConfig> = {};
            if (!currentLocal.pinHash && existingPriv.pinHash) {
              nextLocalPatch.pinHash = existingPriv.pinHash;
              nextLocalPatch.pinSalt = existingPriv.pinSalt;
            }
            if (!currentLocal.decoyPinHash && existingPriv.decoyPinHash) {
              nextLocalPatch.decoyPinHash = existingPriv.decoyPinHash;
              nextLocalPatch.decoyPinSalt = existingPriv.pinSalt;
            }
            if (
              currentLocal.sealedChatIds.length === 0 &&
              existingPriv.sealedChatIds &&
              existingPriv.sealedChatIds.length > 0
            ) {
              nextLocalPatch.sealedChatIds = existingPriv.sealedChatIds;
            }
            if (Object.keys(nextLocalPatch).length > 0) {
              const updatedLocal = writeLocalVaultConfig(user.uid, nextLocalPatch);
              setLocalVaultConfig(updatedLocal);
            }
            if (existingPriv.pinHash) patch.pinHash = deleteField();
            if (existingPriv.pinSalt) patch.pinSalt = deleteField();
            if (existingPriv.decoyPinHash) patch.decoyPinHash = deleteField();
            if (existingPriv.sealedChatIds && existingPriv.sealedChatIds.length > 0) {
              patch.sealedChatIds = [];
            }
          }
          if (!existingPriv.veilGuardMode) {
            patch.veilGuardMode = 'blur';
          }
          if (Object.keys(patch).length > 0) {
            await updateDoc(privRef, {
              ...patch,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        console.error('Bootstrap error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  const uid = firebaseUser?.uid || null;

  // Live listener: users_private/{uid}
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users_private/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'users_private', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PrivateUser;
          setMyPrivateUser(data);
          writeLocalLockMeta(uid, data.appLockEnabled, data.appLockTimeout);
          if (data.themePreference) {
            setTheme(data.themePreference);
          }
          if (!initialLockEvaluatedRef.current) {
            initialLockEvaluatedRef.current = true;
            const hasHardwareBio = Boolean(
              data.biometricEnabled &&
                data.webAuthnCredentialId &&
                !data.webAuthnCredentialId.startsWith('device_touch_')
            );
            const hasHardwareFace = Boolean(
              data.faceUnlockEnabled &&
                data.faceWebAuthnCredentialId &&
                !data.faceWebAuthnCredentialId.startsWith('device_touch_')
            );
            if (
              data.appLockEnabled &&
              (Boolean(readLocalVaultConfig(uid).pinHash) ||
                hasHardwareBio ||
                hasHardwareFace)
            ) {
              setIsAppLocked(true);
            } else {
              setIsAppLocked(false);
            }
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Live listener: incoming sos_alerts for Trusted Contact
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = onSnapshot(
      query(collection(db, 'sos_alerts'), where('toUid', '==', uid), limit(25)),
      (snap) => {
        const list: SosAlertRecord[] = [];
        snap.forEach((d) => {
          const rec = { ...(d.data() as Omit<SosAlertRecord, 'id'>), id: d.id };
          if (!rec.dismissed) list.push(rec);
        });
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setSosAlerts(list);
      },
      () => {
        // Ignore transient offline errors
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Clear PIN lockout automatically when timer expires
  useEffect(() => {
    if (!pinLockoutUntilMs) return;
    const delay = pinLockoutUntilMs - Date.now();
    if (delay <= 0) {
      setPinLockoutUntilMs(null);
      if (uid) {
        const nextCfg = writeLocalVaultConfig(uid, { lockedUntilMs: 0 });
        setLocalVaultConfig(nextCfg);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setPinLockoutUntilMs(null);
      if (uid) {
        const nextCfg = writeLocalVaultConfig(uid, { lockedUntilMs: 0 });
        setLocalVaultConfig(nextCfg);
      }
    }, delay + 50);
    return () => window.clearTimeout(timer);
  }, [pinLockoutUntilMs, uid]);

  // Live listener: users_public/{uid}/dp_views (owner summary for One-Time DP)
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = onSnapshot(
      query(collection(db, 'users_public', uid, 'dp_views'), limit(50)),
      (snap) => {
        const list: DpViewRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as {
            viewerUid?: string;
            viewerUsername?: string;
            viewCount?: number;
            lastViewedAtMs?: number;
          };
          list.push({
            viewerUid: data.viewerUid || d.id,
            viewerUsername: data.viewerUsername,
            viewCount: Number(data.viewCount || 0),
            lastViewedAtMs: data.lastViewedAtMs,
          });
        });
        list.sort((a, b) => (b.lastViewedAtMs || 0) - (a.lastViewedAtMs || 0));
        setDpViewers(list);
      },
      () => {
        // Ignore transient permission errors during sign-out or offline mode
      }
    );
    return unsub;
  }, [authReady, uid]);

  // App Lock background / visibility timer (Level 1)
  useEffect(() => {
    if (!myPrivateUser?.appLockEnabled) return;
    const mode = myPrivateUser.appLockTimeout;

    const handleVisibility = () => {
      if (document.hidden) {
        backgroundedAtRef.current = Date.now();
        if (mode === 'background' || mode === 'immediate') {
          setActiveOnceUnlockedChatId(null);
          setIsAppLocked(true);
        }
      } else {
        if (backgroundedAtRef.current) {
          const elapsed = Date.now() - backgroundedAtRef.current;
          if (mode === '1m' && elapsed >= 60 * 1000) {
            setActiveOnceUnlockedChatId(null);
            setIsAppLocked(true);
          } else if (mode === '5m' && elapsed >= 5 * 60 * 1000) {
            setActiveOnceUnlockedChatId(null);
            setIsAppLocked(true);
          }
          backgroundedAtRef.current = null;
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibility);
  }, [myPrivateUser?.appLockEnabled, myPrivateUser?.appLockTimeout]);

  const isMasterAdmin = Boolean(
    firebaseUser?.email &&
      firebaseUser.email.toLowerCase() === MASTER_ADMIN_EMAIL
  );

  // Live listener: own profile doc + Master Admin exclusive users_public directory
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubSelf = onSnapshot(
      doc(db, 'users_public', uid),
      (snap) => {
        if (snap.exists()) {
          setMyPublicUser(snap.data() as PublicUser);
        }
        setPublicProfileLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users_public/${uid}`)
    );

    if (!isMasterAdmin) {
      setAllUsers([]);
      return () => {
        unsubSelf();
      };
    }

    const q = query(collection(db, 'users_public'), limit(100));
    const unsubDir = onSnapshot(
      q,
      (snap) => {
        const list: PublicUser[] = [];
        snap.forEach((d) => list.push(d.data() as PublicUser));
        setAllUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users_public')
    );
    return () => {
      unsubSelf();
      unsubDir();
    };
  }, [authReady, uid, isMasterAdmin]);

  // Quota-friendly CipherChat Pulse heartbeat (writes lastSeen while active & not cloaked)
  const lastPulseWriteRef = useRef<number>(0);
  useEffect(() => {
    if (!authReady || !uid || !publicProfileLoaded) return;
    if (myPublicUser?.pulsePrivacy === 'nobody') return;

    const pingPulse = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastPulseWriteRef.current < 25000) return;
      lastPulseWriteRef.current = now;
      updateDoc(doc(db, 'users_public', uid), {
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient network errors during background heartbeat
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        pingPulse();
      }
    };

    pingPulse();
    const timer = window.setInterval(pingPulse, 45000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authReady, uid, publicProfileLoaded, myPublicUser?.pulsePrivacy]);

  // Live listener: chats
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'chats'),
      where('participantIds', 'array-contains', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatRoom[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<ChatRoom, 'id'>), id: d.id })
        );
        list.sort((a, b) => {
          const tA =
            (a.lastMessageAt as { seconds?: number })?.seconds ||
            (a.updatedAt as { seconds?: number })?.seconds ||
            0;
          const tB =
            (b.lastMessageAt as { seconds?: number })?.seconds ||
            (b.updatedAt as { seconds?: number })?.seconds ||
            0;
          return tB - tA;
        });
        setChats(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chats')
    );
    return unsub;
  }, [authReady, uid]);

  // Live listener: incoming & outgoing talk_requests
  useEffect(() => {
    if (!authReady || !uid) return;
    const qIn = query(
      collection(db, 'talk_requests'),
      where('toUid', '==', uid),
      limit(50)
    );
    const qOut = query(
      collection(db, 'talk_requests'),
      where('fromUid', '==', uid),
      limit(50)
    );

    const unsubIn = onSnapshot(
      qIn,
      (snap) => {
        const list: TalkRequest[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<TalkRequest, 'id'>), id: d.id })
        );
        setIncomingRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'talk_requests')
    );

    const unsubOut = onSnapshot(
      qOut,
      (snap) => {
        const list: TalkRequest[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<TalkRequest, 'id'>), id: d.id })
        );
        setOutgoingRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'talk_requests')
    );

    return () => {
      unsubIn();
      unsubOut();
    };
  }, [authReady, uid]);

  // Live listener: contact_requests
  useEffect(() => {
    if (!authReady || !uid) return;
    const qIn = query(
      collection(db, 'contact_requests'),
      where('toUid', '==', uid),
      limit(100)
    );
    const qOut = query(
      collection(db, 'contact_requests'),
      where('fromUid', '==', uid),
      limit(100)
    );

    const unsubIn = onSnapshot(
      qIn,
      (snap) => {
        const list: ContactRequest[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<ContactRequest, 'id'>), id: d.id })
        );
        setContactRequestsIncoming(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'contact_requests')
    );

    const unsubOut = onSnapshot(
      qOut,
      (snap) => {
        const list: ContactRequest[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<ContactRequest, 'id'>), id: d.id })
        );
        setContactRequestsOutgoing(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'contact_requests')
    );

    return () => {
      unsubIn();
      unsubOut();
    };
  }, [authReady, uid]);

  // Live listeners: blocks & block_requests (Second Chance)
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubBlocksOut = onSnapshot(
      query(collection(db, 'blocks'), where('blocker_id', '==', uid), limit(100)),
      (snap) => {
        const list: BlockRecord[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<BlockRecord, 'id'>), id: d.id })
        );
        setBlocksOutgoing(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
    );

    const unsubBlocksIn = onSnapshot(
      query(collection(db, 'blocks'), where('blocked_id', '==', uid), limit(100)),
      (snap) => {
        const list: BlockRecord[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<BlockRecord, 'id'>), id: d.id })
        );
        setBlocksIncoming(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
    );

    const unsubReqIn = onSnapshot(
      query(
        collection(db, 'block_requests'),
        where('blocker_id', '==', uid),
        limit(100)
      ),
      (snap) => {
        const list: BlockRequest[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<BlockRequest, 'id'>), id: d.id })
        );
        list.sort((a, b) => (b.created_at_ms || 0) - (a.created_at_ms || 0));
        setBlockRequestsIncoming(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'block_requests')
    );

    const unsubReqOut = onSnapshot(
      query(
        collection(db, 'block_requests'),
        where('blocked_id', '==', uid),
        limit(100)
      ),
      (snap) => {
        const list: BlockRequest[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<BlockRequest, 'id'>), id: d.id })
        );
        list.sort((a, b) => (b.created_at_ms || 0) - (a.created_at_ms || 0));
        setBlockRequestsOutgoing(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'block_requests')
    );

    return () => {
      unsubBlocksOut();
      unsubBlocksIn();
      unsubReqIn();
      unsubReqOut();
    };
  }, [authReady, uid]);

  // Live listener: lover_pairs
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'lover_pairs'),
        where('participantIds', 'array-contains', uid),
        limit(50)
      ),
      (snap) => {
        const list: LoverPair[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<LoverPair, 'id'>), id: d.id })
        );
        setLoverPairs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'lover_pairs')
    );
    return unsub;
  }, [authReady, uid]);

  // 30-day Lover Mode re-confirm auto-disable safety check (if stale > 32 days unconfirmed)
  useEffect(() => {
    if (!uid || loverPairs.length === 0) return;
    const graceMs = LOVER_THIRTY_DAYS_MS + 2 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    for (const pair of loverPairs) {
      if (
        pair.status === 'active' &&
        pair.last_confirmed_at_ms &&
        now - pair.last_confirmed_at_ms > graceMs
      ) {
        updateDoc(doc(db, 'lover_pairs', pair.id), {
          status: 'disabled',
          disabled_by_user_id: uid,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  }, [uid, loverPairs]);

  // Live listener: calls
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'calls'),
        where('participantIds', 'array-contains', uid),
        limit(100)
      ),
      (snap) => {
        const list: CallSession[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<CallSession, 'id'>), id: d.id })
        );
        setCalls(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );
    return unsub;
  }, [authReady, uid]);

  // Live listener: moments (24h ephemeral stories visible to uid)
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'moments'),
        where('visibleToIds', 'array-contains', uid),
        limit(100)
      ),
      (snap) => {
        const list: MomentItem[] = [];
        snap.forEach((d) =>
          list.push({ ...(d.data() as Omit<MomentItem, 'id'>), id: d.id })
        );
        list.sort((a, b) => a.expiresAtMs - b.expiresAtMs);
        setRawMoments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'moments')
    );
    return unsub;
  }, [authReady, uid]);

  const moments = useMemo(() => {
    if (!uid) return [];
    const now = Date.now();
    const blocked = new Set<string>(myPrivateUser?.blockedUserIds || []);
    for (const b of blocksOutgoing) {
      if (b.active) blocked.add(b.blocked_id);
    }
    for (const b of blocksIncoming) {
      if (b.active) blocked.add(b.blocker_id);
    }
    return rawMoments.filter(
      (item) =>
        item.expiresAtMs > now &&
        (item.authorId === uid ||
          (!blocked.has(item.authorId) &&
            !(item.blockedViewerIds || []).includes(uid)))
    );
  }, [rawMoments, uid, myPrivateUser?.blockedUserIds, blocksOutgoing, blocksIncoming]);

  const knownUsersRef = useRef<Record<string, PublicUser>>(knownUsers);
  knownUsersRef.current = knownUsers;

  const allUserIdsSet = useMemo(() => {
    const s = new Set<string>();
    for (const u of allUsers) s.add(u.uid);
    return s;
  }, [allUsers]);

  // Resolve public profiles ONLY for peers the user has interacted with via requests, contacts, chats, calls, or moments
  useEffect(() => {
    if (!authReady || !uid) return;
    const candidateIds = new Set<string>();
    for (const chat of chats) {
      for (const p of chat.participantIds || []) candidateIds.add(p);
    }
    for (const c of calls) {
      if (c.callerId) candidateIds.add(c.callerId);
      for (const p of c.participantIds || []) candidateIds.add(p);
    }
    for (const r of incomingRequests) candidateIds.add(r.fromUid);
    for (const r of outgoingRequests) candidateIds.add(r.toUid);
    for (const r of contactRequestsIncoming) candidateIds.add(r.fromUid);
    for (const r of contactRequestsOutgoing) candidateIds.add(r.toUid);
    for (const r of blockRequestsIncoming) candidateIds.add(r.blocked_id);
    for (const r of blockRequestsOutgoing) candidateIds.add(r.blocker_id);
    for (const pair of loverPairs) {
      candidateIds.add(pair.user1_id);
      candidateIds.add(pair.user2_id);
    }
    for (const m of rawMoments) {
      if (m.authorId) candidateIds.add(m.authorId);
      for (const v of m.viewerIds || []) candidateIds.add(v);
      for (const l of m.likeIds || []) candidateIds.add(l);
    }
    for (const id of myPrivateUser?.closeCircleIds || []) candidateIds.add(id);
    for (const list of myPrivateUser?.momentLists || []) {
      for (const id of list.memberIds || []) candidateIds.add(id);
    }

    const toFetch: string[] = [];
    candidateIds.forEach((id) => {
      if (
        id &&
        id !== uid &&
        !fetchedKnownUidsRef.current.has(id) &&
        !allUserIdsSet.has(id)
      ) {
        toFetch.push(id);
      }
    });
    if (toFetch.length === 0) return;

    toFetch.forEach((id) => fetchedKnownUidsRef.current.add(id));
    let cancelled = false;
    Promise.all(
      toFetch.map(async (targetUid) => {
        try {
          const snap = await getDoc(doc(db, 'users_public', targetUid));
          return snap.exists() ? (snap.data() as PublicUser) : null;
        } catch {
          return null;
        }
      })
    ).then((profiles) => {
      if (cancelled) return;
      const valid = profiles.filter((p): p is PublicUser => Boolean(p));
      if (valid.length === 0) return;
      setKnownUsers((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const p of valid) {
          if (!prev[p.uid]) changed = true;
          next[p.uid] = p;
        }
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    uid,
    chats,
    calls,
    incomingRequests,
    outgoingRequests,
    contactRequestsIncoming,
    contactRequestsOutgoing,
    blockRequestsIncoming,
    blockRequestsOutgoing,
    loverPairs,
    rawMoments,
    myPrivateUser?.closeCircleIds,
    myPrivateUser?.momentLists,
    allUserIdsSet,
  ]);

  // Refresh peer Pulse timestamps periodically while visible (bounded to known chat/circle peers)
  useEffect(() => {
    if (!authReady || !uid || isMasterAdmin) return;
    const refreshPeers = async () => {
      if (document.visibilityState !== 'visible') return;
      const ids = Object.keys(knownUsersRef.current)
        .filter((id) => id !== uid)
        .slice(0, 30);
      if (ids.length === 0) return;
      try {
        const profiles = await Promise.all(
          ids.map(async (targetUid) => {
            try {
              const snap = await getDoc(doc(db, 'users_public', targetUid));
              return snap.exists() ? (snap.data() as PublicUser) : null;
            } catch {
              return null;
            }
          })
        );
        const valid = profiles.filter((p): p is PublicUser => Boolean(p));
        if (valid.length === 0) return;
        setKnownUsers((prev) => {
          let changed = false;
          let next: Record<string, PublicUser> | null = null;
          for (const p of valid) {
            const cur = prev[p.uid];
            const prevSeen = (cur?.lastSeen as { seconds?: number } | undefined)?.seconds;
            const nextSeen = (p.lastSeen as { seconds?: number } | undefined)?.seconds;
            if (
              !cur ||
              cur.photoURL !== p.photoURL ||
              cur.username !== p.username ||
              cur.dpPrivacy !== p.dpPrivacy ||
              cur.pulsePrivacy !== p.pulsePrivacy ||
              cur.cipherAura !== p.cipherAura ||
              cur.about !== p.about ||
              cur.readReceiptsEnabled !== p.readReceiptsEnabled ||
              prevSeen !== nextSeen
            ) {
              if (!next) next = { ...prev };
              next[p.uid] = p;
              changed = true;
            }
          }
          return changed && next ? next : prev;
        });
      } catch {
        // Ignore transient refresh failures
      }
    };
    const timer = window.setInterval(refreshPeers, 60000);
    return () => window.clearInterval(timer);
  }, [authReady, uid, isMasterAdmin]);

  const usersMap = useMemo(() => {
    const map: Record<string, PublicUser> = { ...knownUsers };
    for (const u of allUsers) {
      map[u.uid] = u;
    }
    if (myPublicUser) {
      map[myPublicUser.uid] = myPublicUser;
    }
    return map;
  }, [knownUsers, allUsers, myPublicUser]);

  const usersMapRef = useRef<Record<string, PublicUser>>(usersMap);
  usersMapRef.current = usersMap;

  const acceptedContactIds = useMemo(() => {
    const set = new Set<string>();
    const blocked = new Set(myPrivateUser?.blockedUserIds || []);
    for (const req of contactRequestsIncoming) {
      if (req.status === 'accepted' && !blocked.has(req.fromUid)) {
        set.add(req.fromUid);
      }
    }
    for (const req of contactRequestsOutgoing) {
      if (req.status === 'accepted' && !blocked.has(req.toUid)) {
        set.add(req.toUid);
      }
    }
    return set;
  }, [
    contactRequestsIncoming,
    contactRequestsOutgoing,
    myPrivateUser?.blockedUserIds,
  ]);

  const unreadChatIds = useMemo(() => {
    const set = new Set<string>();
    if (!uid) return set;
    for (const chat of chats) {
      if (chat.lastMessageSenderId && chat.lastMessageSenderId !== uid) {
        const msgSec =
          (chat.lastMessageAt as { seconds?: number })?.seconds || 0;
        const msgMs = msgSec * 1000;
        const readMs = lastReadMap[chat.id] || 0;
        if (msgMs > readMs) {
          set.add(chat.id);
        }
      }
    }
    return set;
  }, [chats, uid, lastReadMap]);

  const markChatRead = useCallback(
    (chatId: string) => {
      if (!uid) return;
      const now = Date.now();
      setLastReadMap((prev) => {
        if (prev[chatId] && now - prev[chatId] < 1000) {
          return prev;
        }
        const next = { ...prev, [chatId]: now };
        try {
          localStorage.setItem(
            `${LOCAL_READ_MAP_KEY}_${uid}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });
    },
    [uid]
  );

  const signInWithApple = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, appleProvider);
      const cred = OAuthProvider.credentialFromResult(result);
      const token = (cred?.idToken || cred?.accessToken || '').slice(0, 2048);
      if (token) {
        pendingAppleTokenRef.current = token;
        const privRef = doc(db, 'users_private', result.user.uid);
        const existingPriv = await getDoc(privRef);
        if (existingPriv.exists()) {
          const appleEntry = result.user.providerData?.find(
            (p) => p.providerId === 'apple.com'
          );
          await updateDoc(privRef, {
            appleCredentialToken: token,
            auth_provider: 'apple',
            apple_id: (appleEntry?.uid || result.user.uid).slice(0, 256),
            email: (result.user.email || appleEntry?.email || '').slice(0, 160),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      pendingAppleTokenRef.current = null;
      throw mapFirebaseAuthError(err, 'Unable to sign in with Apple right now.');
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Unable to sign in with Google right now.');
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => {});
        await signOut(auth);
        throw new Error(
          'Please verify your email address first. A verification link has been sent.'
        );
      }
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Unable to sign in with email.');
    }
  }, []);

  const registerWithEmail = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ needsVerification: boolean }> => {
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          await signOut(auth);
          return { needsVerification: true };
        }
        return { needsVerification: false };
      } catch (err) {
        throw mapFirebaseAuthError(err, 'Unable to create email account.');
      }
    },
    []
  );

  const unlinkAppleId = useCallback(
    async (newPassword: string) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Not signed in.');
      const trimmedPassword = newPassword.trim();
      if (trimmedPassword.length < 8) {
        throw new Error('Password must be at least 8 characters.');
      }
      const userEmail = (
        user.email ||
        myPrivateUser?.email ||
        ''
      ).trim();
      if (!userEmail) {
        throw new Error('No email found on this account to attach a password.');
      }

      const hasPasswordProvider = user.providerData?.some(
        (p) => p.providerId === 'password'
      );
      const hasAppleProvider = user.providerData?.some(
        (p) => p.providerId === 'apple.com'
      );

      try {
        if (hasPasswordProvider) {
          await updatePassword(user, trimmedPassword);
        } else {
          const emailCred = EmailAuthProvider.credential(
            userEmail,
            trimmedPassword
          );
          try {
            await linkWithCredential(user, emailCred);
          } catch (linkErr) {
            if (
              (linkErr as { code?: string })?.code ===
              'auth/requires-recent-login'
            ) {
              await reauthenticateWithPopup(user, appleProvider);
              await linkWithCredential(user, emailCred);
            } else {
              throw linkErr;
            }
          }
        }

        if (hasAppleProvider) {
          try {
            await unlink(user, 'apple.com');
          } catch (unlinkErr) {
            if (
              (unlinkErr as { code?: string })?.code ===
              'auth/requires-recent-login'
            ) {
              await reauthenticateWithPopup(user, appleProvider);
              await unlink(user, 'apple.com');
            } else {
              throw unlinkErr;
            }
          }
        }

        await updateDoc(doc(db, 'users_private', user.uid), {
          apple_id: null,
          auth_provider: 'email',
          appleCredentialToken: deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw mapFirebaseAuthError(err, 'Unable to unlink Apple ID right now.');
      }
    },
    [myPrivateUser?.email]
  );

  const deleteAppleAccount = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Not signed in.');
    const targetUid = user.uid;
    const usernameLower = myPublicUser?.usernameLower;
    const hasAppleProvider = user.providerData?.some(
      (p) => p.providerId === 'apple.com'
    );

    const lastSignInMs = user.metadata?.lastSignInTime
      ? Date.parse(user.metadata.lastSignInTime)
      : 0;
    const needsFreshReauth =
      hasAppleProvider &&
      (!lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000);

    try {
      if (needsFreshReauth) {
        await reauthenticateWithPopup(user, appleProvider);
      }

      const batch = writeBatch(db);
      if (usernameLower) {
        batch.delete(doc(db, 'usernames', usernameLower));
      }
      batch.delete(doc(db, 'users_public', targetUid));
      batch.delete(doc(db, 'users_private', targetUid));
      await batch.commit();

      try {
        localStorage.removeItem(`cipherchat_ecdh_${targetUid}_priv`);
        localStorage.removeItem(`cipherchat_ecdh_${targetUid}_pub`);
        localStorage.removeItem(`${LOCAL_LOCK_META_KEY}_${targetUid}`);
        localStorage.removeItem(`${LOCAL_READ_MAP_KEY}_${targetUid}`);
      } catch {
        // ignore storage errors
      }

      try {
        await deleteUser(user);
      } catch (delErr) {
        if (
          (delErr as { code?: string })?.code === 'auth/requires-recent-login'
        ) {
          await reauthenticateWithPopup(
            user,
            hasAppleProvider ? appleProvider : googleProvider
          );
          await deleteUser(user);
        } else {
          throw delErr;
        }
      }

      setSessionUnlockedSealedChats([]);
      setActiveOnceUnlockedChatId(null);
      setPendingSealedChatId(null);
      setIsAppLocked(false);
      setActiveCallId(null);
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Unable to delete account right now.');
    }
  }, [myPublicUser?.usernameLower]);

  const signOutUser = useCallback(async () => {
    setSessionUnlockedSealedChats([]);
    setActiveOnceUnlockedChatId(null);
    setPendingSealedChatId(null);
    setIsDecoyActive(false);
    setPinLockoutUntilMs(null);
    setIsAppLocked(false);
    setActiveCallId(null);
    await signOut(auth);
  }, []);

  const updateVaultSettings = useCallback(
    async (patch: Partial<PrivateUser>) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_private', uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_private/${uid}`);
      }
    },
    [uid]
  );

  const saveThemeJson = useCallback(
    async (next: ThemeJson) => {
      const normalizedTick = resolveTickStyle(
        next.tick_style || rawThemeJson.tick_style
      );
      const nextWithTicks: ThemeJson = {
        ...next,
        tick_style: normalizedTick,
      };
      if (uid) {
        saveLocalTickStyle(normalizedTick, uid);
      }

      const presetChanged =
        next.preset_id && next.preset_id !== rawThemeJson.preset_id;
      const impliedAppearance: 'dark' | 'light' | undefined = presetChanged
        ? next.preset_id === 'paper_white'
          ? 'light'
          : 'dark'
        : undefined;

      if (impliedAppearance) {
        setTheme(impliedAppearance);
      }
      setMyPrivateUser((prev) =>
        prev
          ? {
              ...prev,
              themeJson: nextWithTicks,
              ...(impliedAppearance ? { themePreference: impliedAppearance } : {}),
            }
          : prev
      );
      await updateVaultSettings({
        themeJson: nextWithTicks,
        ...(impliedAppearance ? { themePreference: impliedAppearance } : {}),
      });
    },
    [rawThemeJson.preset_id, rawThemeJson.tick_style, uid, updateVaultSettings]
  );

  const saveTickStyle = useCallback(
    async (nextTick: TickStyleConfig) => {
      const normalized = resolveTickStyle(nextTick);
      if (uid) {
        saveLocalTickStyle(normalized, uid);
      }
      const nextTheme: ThemeJson = {
        ...rawThemeJson,
        tick_style: normalized,
      };
      setMyPrivateUser((prev) =>
        prev
          ? {
              ...prev,
              themeJson: nextTheme,
            }
          : prev
      );
      await updateVaultSettings({
        themeJson: nextTheme,
      });
    },
    [rawThemeJson, uid, updateVaultSettings]
  );

  const previewTickStyleInChat = useCallback(
    async (nextTick?: TickStyleConfig) => {
      if (nextTick) {
        await saveTickStyle(nextTick);
      }
      setPreviewChatTrigger((n) => n + 1);
    },
    [saveTickStyle]
  );

  const setChatLatestOutgoingStatus = useCallback(
    (chatId: string, status: OutgoingMessageStatus) => {
      setLatestOutgoingStatusByChatId((prev) => {
        if (prev[chatId] === status) return prev;
        return { ...prev, [chatId]: status };
      });
    },
    []
  );

  const saveChatThemeOverride = useCallback(
    async (chatId: string, override: Partial<ChatThemeConfig> | null) => {
      const current = { ...(myPrivateUser?.chatThemes || {}) };
      if (!override) {
        delete current[chatId];
      } else {
        current[chatId] = override;
      }
      await updateVaultSettings({ chatThemes: current });
    },
    [myPrivateUser?.chatThemes, updateVaultSettings]
  );

  const toggleTheme = useCallback(async () => {
    const next: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setMyPrivateUser((prev) =>
      prev ? { ...prev, themePreference: next } : prev
    );
    if (uid) {
      await updateVaultSettings({
        themePreference: next,
      });
    }
  }, [theme, uid, updateVaultSettings]);

  const setupVaultPin = useCallback(
    async (pin: string) => {
      if (!uid) throw new Error('Not signed in.');
      const check = validateVaultPin(pin);
      if (!check.ok) throw new Error(check.reason || 'Invalid PIN.');
      const cfg = localVaultConfigRef.current;
      if (cfg.decoyPinHash && cfg.decoyPinSalt) {
        const matchesDecoy = await verifyVaultPin(
          pin,
          cfg.decoyPinSalt,
          cfg.decoyPinHash
        );
        if (matchesDecoy) {
          throw new Error('Real PIN must be different from Decoy PIN.');
        }
      }
      const salt = cfg.pinSalt || generatePinSalt();
      const pinHash = await hashVaultPin(pin, salt);
      const nextCfg = writeLocalVaultConfig(uid, {
        pinSalt: salt,
        pinHash,
        failedAttempts: 0,
        lockedUntilMs: 0,
      });
      setLocalVaultConfig(nextCfg);
    },
    [uid]
  );

  const setupDecoyPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; message?: string }> => {
      if (!uid) return { ok: false, message: 'Not signed in.' };
      const check = validateVaultPin(pin);
      if (!check.ok) {
        return {
          ok: false,
          message: `Enter a ${VAULT_PIN_MIN_LENGTH}–${VAULT_PIN_MAX_LENGTH} digit Decoy PIN.`,
        };
      }
      const cfg = localVaultConfigRef.current;
      if (cfg.pinHash && cfg.pinSalt) {
        const sameAsReal = await verifyVaultPin(pin, cfg.pinSalt, cfg.pinHash);
        if (sameAsReal) {
          return {
            ok: false,
            message: 'Decoy PIN must be different from Real PIN',
          };
        }
      }
      const salt = cfg.decoyPinSalt || generatePinSalt();
      const decoyPinHash = await hashVaultPin(pin, salt);
      const nextCfg = writeLocalVaultConfig(uid, {
        decoyPinSalt: salt,
        decoyPinHash,
      });
      setLocalVaultConfig(nextCfg);
      setMyPrivateUser((prev) =>
        prev ? { ...prev, decoyEnabled: true } : prev
      );
      await updateVaultSettings({ decoyEnabled: true });
      return { ok: true };
    },
    [uid, updateVaultSettings]
  );

  const toggleDecoyVault = useCallback(
    async (enabled: boolean) => {
      setMyPrivateUser((prev) =>
        prev ? { ...prev, decoyEnabled: enabled } : prev
      );
      await updateVaultSettings({ decoyEnabled: enabled });
    },
    [updateVaultSettings]
  );

  const updatePanicShake = useCallback(
    async (cfg: {
      panicShakeEnabled?: boolean;
      panicShakeSensitivity?: 'low' | 'medium' | 'high';
      floatingPanicButtonEnabled?: boolean;
    }) => {
      setMyPrivateUser((prev) => (prev ? { ...prev, ...cfg } : prev));
      await updateVaultSettings(cfg);
    },
    [updateVaultSettings]
  );

  const updateOneTimeDp = useCallback(
    async (cfg: { oneTimeDpEnabled?: boolean; backupPhotoUrl?: string }) => {
      if (!uid) return;
      setMyPrivateUser((prev) => (prev ? { ...prev, ...cfg } : prev));
      setMyPublicUser((prev) => (prev ? { ...prev, ...cfg } : prev));
      await updateVaultSettings(cfg);
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          ...cfg,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `users_public/${uid}`
        );
      }
    },
    [uid, updateVaultSettings]
  );

  const recordDpView = useCallback(
    async (
      ownerUid: string
    ): Promise<{ count: number; switchedToBackup: boolean }> => {
      if (!uid || !ownerUid || ownerUid === uid || isDecoyActive) {
        return { count: 0, switchedToBackup: false };
      }
      const localCount = peerDpViewCounts[ownerUid] || 0;
      let existingRemoteCount = 0;
      const viewRef = doc(db, 'users_public', ownerUid, 'dp_views', uid);
      try {
        const snap = await getDoc(viewRef);
        if (snap.exists()) {
          existingRemoteCount = Number(
            (snap.data() as { viewCount?: number }).viewCount || 0
          );
        }
      } catch {
        // Fallback to local count if read fails
      }
      const nextCount = Math.max(localCount, existingRemoteCount) + 1;
      setPeerDpViewCounts((prev) => {
        const nextMap = { ...prev, [ownerUid]: nextCount };
        writeLocalDpViews(uid, nextMap);
        return nextMap;
      });
      try {
        await setDoc(
          viewRef,
          {
            viewerUid: uid,
            viewerUsername: myPublicUser?.username || '',
            viewCount: nextCount,
            lastViewedAtMs: Date.now(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Local count remains preserved even offline
      }
      return {
        count: nextCount,
        switchedToBackup: nextCount >= 3,
      };
    },
    [uid, isDecoyActive, peerDpViewCounts, myPublicUser?.username]
  );

  const resetDpViews = useCallback(async () => {
    if (!uid) return;
    try {
      const snap = await getDocs(collection(db, 'users_public', uid, 'dp_views'));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users_public/${uid}/dp_views`
      );
    }
    setDpViewers([]);
    setMyPrivateUser((prev) => (prev ? { ...prev, dpViews: {} } : prev));
    await updateVaultSettings({ dpViews: {} });
  }, [uid, updateVaultSettings]);

  const saveCustomFontMap = useCallback(
    async (userFonts: Record<string, string>) => {
      setMyPrivateUser((prev) => (prev ? { ...prev, userFonts } : prev));
      await updateVaultSettings({ userFonts });
    },
    [updateVaultSettings]
  );

  const updateHandwritingSettings = useCallback(
    async (cfg: { useHandwritingForMyMessages?: boolean }) => {
      setMyPrivateUser((prev) => (prev ? { ...prev, ...cfg } : prev));
      await updateVaultSettings(cfg);
    },
    [updateVaultSettings]
  );

  const updateBubblePhysics = useCallback(
    async (cfg: {
      bubblePhysics?: BubblePhysicsType;
      bubblePhysicsScope?: 'global' | 'chat';
      chatBubblePhysics?: Record<string, BubblePhysicsType>;
    }) => {
      setMyPrivateUser((prev) => (prev ? { ...prev, ...cfg } : prev));
      await updateVaultSettings(cfg);
    },
    [updateVaultSettings]
  );

  const resetCipherLabsDefaults = useCallback(async () => {
    if (!uid) return;
    const clearedLocal = writeLocalVaultConfig(uid, {
      decoyPinHash: undefined,
      decoyPinSalt: undefined,
    });
    setLocalVaultConfig(clearedLocal);
    const patch = {
      decoyEnabled: false,
      panicShakeEnabled: false,
      panicShakeSensitivity: 'medium' as const,
      floatingPanicButtonEnabled: false,
      oneTimeDpEnabled: false,
      backupPhotoUrl: '',
      userFonts: {},
      useHandwritingForMyMessages: false,
      bubblePhysics: 'off' as const,
      bubblePhysicsScope: 'global' as const,
      chatBubblePhysics: {},
    };
    setMyPrivateUser((prev) => (prev ? {
      ...prev,
      decoyEnabled: false,
      panicShakeEnabled: false,
      panicShakeSensitivity: 'medium',
      floatingPanicButtonEnabled: false,
      oneTimeDpEnabled: false,
      backupPhotoUrl: '',
      userFonts: {},
      useHandwritingForMyMessages: false,
      bubblePhysics: 'off',
      bubblePhysicsScope: 'global',
      chatBubblePhysics: {},
    } : prev));
    setMyPublicUser((prev) => (prev ? { ...prev, oneTimeDpEnabled: false, backupPhotoUrl: '' } : prev));
    await updateVaultSettings(patch);
    try {
      await updateDoc(doc(db, 'users_public', uid), {
        oneTimeDpEnabled: false,
        backupPhotoUrl: '',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore
    }
  }, [uid, updateVaultSettings]);

  const beginBiometricEnrollment = useCallback(async (): Promise<{
    ok: boolean;
    pending?: PendingBiometricEnrollment;
    message?: string;
    blockedByIframe?: boolean;
  }> => {
    if (!uid) return { ok: false, message: 'Not signed in.' };
    const name = myPublicUser?.displayName || firebaseUser?.email || uid;
    const res = await registerBiometricCredential(uid, name, 'fingerprint');
    void refreshBiometricCapabilities();
    if (res.ok && res.credentialId) {
      return {
        ok: true,
        pending: {
          credentialId: res.credentialId,
          publicKey: res.publicKey,
        },
      };
    }
    return {
      ok: false,
      message: res.reason,
      blockedByIframe: res.blockedByIframe,
    };
  }, [
    uid,
    myPublicUser?.displayName,
    firebaseUser?.email,
    refreshBiometricCapabilities,
  ]);

  const confirmAndEnableBiometric = useCallback(
    async (
      pending: PendingBiometricEnrollment,
      opts?: { enableAppLock?: boolean }
    ): Promise<{ ok: boolean; message?: string; blockedByIframe?: boolean }> => {
      if (!uid) return { ok: false, message: 'Not signed in.' };
      if (
        !pending?.credentialId ||
        pending.credentialId.startsWith('device_touch_')
      ) {
        return {
          ok: false,
          message: 'No valid hardware biometric credential to confirm.',
        };
      }
      const verifyRes = await authenticateBiometricCredential(
        pending.credentialId,
        pending.publicKey,
        'fingerprint'
      );
      if (!verifyRes.ok) {
        return {
          ok: false,
          message:
            verifyRes.reason ||
            'Fingerprint did not match. Biometric lock was not enabled.',
          blockedByIframe: verifyRes.blockedByIframe,
        };
      }
      const patch: Partial<PrivateUser> = {
        biometricEnabled: true,
        webAuthnCredentialId: pending.credentialId,
        webAuthnPublicKey:
          pending.publicKey || (deleteField() as unknown as string),
        ...(opts?.enableAppLock ? { appLockEnabled: true } : {}),
      };
      try {
        await updateVaultSettings(patch);
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Could not save fingerprint lock setting.',
        };
      }
      setMyPrivateUser((prev) =>
        prev
          ? {
              ...prev,
              biometricEnabled: true,
              webAuthnCredentialId: pending.credentialId,
              webAuthnPublicKey: pending.publicKey,
              ...(opts?.enableAppLock ? { appLockEnabled: true } : {}),
            }
          : prev
      );
      return { ok: true };
    },
    [uid, updateVaultSettings]
  );

  const forgetBiometric = useCallback(async () => {
    if (!uid) return;
    const hasOtherAuth = Boolean(
      localVaultConfigRef.current.pinHash ||
        (myPrivateUser?.faceUnlockEnabled &&
          myPrivateUser?.faceWebAuthnCredentialId &&
          !myPrivateUser.faceWebAuthnCredentialId.startsWith('device_touch_'))
    );
    setMyPrivateUser((prev) =>
      prev
        ? {
            ...prev,
            biometricEnabled: false,
            webAuthnCredentialId: undefined,
            webAuthnPublicKey: undefined,
            ...(hasOtherAuth ? {} : { appLockEnabled: false }),
          }
        : prev
    );
    try {
      await updateDoc(doc(db, 'users_private', uid), {
        biometricEnabled: false,
        webAuthnCredentialId: deleteField(),
        webAuthnPublicKey: deleteField(),
        ...(hasOtherAuth ? {} : { appLockEnabled: false }),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_private/${uid}`);
    }
  }, [
    uid,
    myPrivateUser?.faceUnlockEnabled,
    myPrivateUser?.faceWebAuthnCredentialId,
  ]);

  const beginFaceEnrollment = useCallback(async (): Promise<{
    ok: boolean;
    pending?: PendingBiometricEnrollment;
    message?: string;
    blockedByIframe?: boolean;
  }> => {
    if (!uid) return { ok: false, message: 'Not signed in.' };
    const name = myPublicUser?.displayName || firebaseUser?.email || uid;
    const res = await registerBiometricCredential(uid, name, 'face');
    void refreshBiometricCapabilities();
    if (res.ok && res.credentialId) {
      return {
        ok: true,
        pending: {
          credentialId: res.credentialId,
          publicKey: res.publicKey,
        },
      };
    }
    return {
      ok: false,
      message: res.reason,
      blockedByIframe: res.blockedByIframe,
    };
  }, [
    uid,
    myPublicUser?.displayName,
    firebaseUser?.email,
    refreshBiometricCapabilities,
  ]);

  const confirmAndEnableFaceUnlock = useCallback(
    async (
      pending: PendingBiometricEnrollment,
      opts?: { enableAppLock?: boolean }
    ): Promise<{ ok: boolean; message?: string; blockedByIframe?: boolean }> => {
      if (!uid) return { ok: false, message: 'Not signed in.' };
      if (
        !pending?.credentialId ||
        pending.credentialId.startsWith('device_touch_')
      ) {
        return {
          ok: false,
          message: 'No valid hardware face unlock credential to confirm.',
        };
      }
      const verifyRes = await authenticateBiometricCredential(
        pending.credentialId,
        pending.publicKey,
        'face'
      );
      if (!verifyRes.ok) {
        return {
          ok: false,
          message:
            verifyRes.reason ||
            'Face verification did not match. Face unlock was not enabled.',
          blockedByIframe: verifyRes.blockedByIframe,
        };
      }
      const patch: Partial<PrivateUser> = {
        faceUnlockEnabled: true,
        faceWebAuthnCredentialId: pending.credentialId,
        faceWebAuthnPublicKey:
          pending.publicKey || (deleteField() as unknown as string),
        ...(opts?.enableAppLock ? { appLockEnabled: true } : {}),
      };
      try {
        await updateVaultSettings(patch);
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Could not save face unlock setting.',
        };
      }
      setMyPrivateUser((prev) =>
        prev
          ? {
              ...prev,
              faceUnlockEnabled: true,
              faceWebAuthnCredentialId: pending.credentialId,
              faceWebAuthnPublicKey: pending.publicKey,
              ...(opts?.enableAppLock ? { appLockEnabled: true } : {}),
            }
          : prev
      );
      return { ok: true };
    },
    [uid, updateVaultSettings]
  );

  const forgetFaceUnlock = useCallback(async () => {
    if (!uid) return;
    const hasOtherAuth = Boolean(
      localVaultConfigRef.current.pinHash ||
        (myPrivateUser?.biometricEnabled &&
          myPrivateUser?.webAuthnCredentialId &&
          !myPrivateUser.webAuthnCredentialId.startsWith('device_touch_'))
    );
    setMyPrivateUser((prev) =>
      prev
        ? {
            ...prev,
            faceUnlockEnabled: false,
            faceWebAuthnCredentialId: undefined,
            faceWebAuthnPublicKey: undefined,
            ...(hasOtherAuth ? {} : { appLockEnabled: false }),
          }
        : prev
    );
    try {
      await updateDoc(doc(db, 'users_private', uid), {
        faceUnlockEnabled: false,
        faceWebAuthnCredentialId: deleteField(),
        faceWebAuthnPublicKey: deleteField(),
        ...(hasOtherAuth ? {} : { appLockEnabled: false }),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_private/${uid}`);
    }
  }, [
    uid,
    myPrivateUser?.biometricEnabled,
    myPrivateUser?.webAuthnCredentialId,
  ]);

  const hasHardwareBiometricConfigured = Boolean(
    myPrivateUser?.biometricEnabled &&
      myPrivateUser?.webAuthnCredentialId &&
      !myPrivateUser.webAuthnCredentialId.startsWith('device_touch_')
  );

  const hasHardwareFaceConfigured = Boolean(
    myPrivateUser?.faceUnlockEnabled &&
      myPrivateUser?.faceWebAuthnCredentialId &&
      !myPrivateUser.faceWebAuthnCredentialId.startsWith('device_touch_')
  );

  const hasVaultAuthConfigured = Boolean(
    localVaultConfig.pinHash ||
      hasHardwareBiometricConfigured ||
      hasHardwareFaceConfigured
  );

  const completeUnlockSuccess = useCallback(() => {
    if (pendingSealedChatId) {
      const targetChatId = pendingSealedChatId;
      setActiveOnceUnlockedChatId(targetChatId);
      setSessionUnlockedSealedChats((prev) =>
        prev.includes(targetChatId) ? prev : [...prev, targetChatId]
      );
      setPendingSealedChatId(null);
    } else {
      setIsAppLocked(false);
    }
  }, [pendingSealedChatId]);

  const scheduleUnlockCompletion = useCallback(
    (deferRevealMs?: number) => {
      if (biometricRevealTimerRef.current !== null) {
        window.clearTimeout(biometricRevealTimerRef.current);
        biometricRevealTimerRef.current = null;
      }
      if (deferRevealMs && deferRevealMs > 0) {
        biometricRevealTimerRef.current = window.setTimeout(() => {
          biometricRevealTimerRef.current = null;
          completeUnlockSuccess();
        }, deferRevealMs);
      } else {
        completeUnlockSuccess();
      }
    },
    [completeUnlockSuccess]
  );

  const unlockWithBiometric = useCallback(
    async (opts?: {
      deferRevealMs?: number;
    }): Promise<{
      ok: boolean;
      message?: string;
      blockedByIframe?: boolean;
    }> => {
      if (
        !myPrivateUser?.biometricEnabled ||
        !myPrivateUser?.webAuthnCredentialId ||
        myPrivateUser.webAuthnCredentialId.startsWith('device_touch_')
      ) {
        return {
          ok: false,
          message:
            'Hardware fingerprint lock is not enabled on this device. Use your Vault PIN.',
        };
      }
      const res = await authenticateBiometricCredential(
        myPrivateUser.webAuthnCredentialId,
        myPrivateUser.webAuthnPublicKey,
        'fingerprint'
      );
      if (res.ok) {
        if (uid) {
          const nextCfg = writeLocalVaultConfig(uid, {
            failedAttempts: 0,
            lockedUntilMs: 0,
          });
          setLocalVaultConfig(nextCfg);
        }
        setPinLockoutUntilMs(null);
        setIsDecoyActive(false);
        scheduleUnlockCompletion(opts?.deferRevealMs);
        return { ok: true };
      }
      return {
        ok: false,
        message:
          res.reason || 'Fingerprint did not match. Try again or use your PIN.',
        blockedByIframe: res.blockedByIframe,
      };
    },
    [myPrivateUser, uid, scheduleUnlockCompletion]
  );

  const unlockWithFace = useCallback(
    async (opts?: {
      deferRevealMs?: number;
    }): Promise<{
      ok: boolean;
      message?: string;
      blockedByIframe?: boolean;
    }> => {
      if (
        !myPrivateUser?.faceUnlockEnabled ||
        !myPrivateUser?.faceWebAuthnCredentialId ||
        myPrivateUser.faceWebAuthnCredentialId.startsWith('device_touch_')
      ) {
        return {
          ok: false,
          message:
            'Hardware face unlock is not enabled on this device. Use Fingerprint or your Vault PIN.',
        };
      }
      const res = await authenticateBiometricCredential(
        myPrivateUser.faceWebAuthnCredentialId,
        myPrivateUser.faceWebAuthnPublicKey,
        'face'
      );
      if (res.ok) {
        if (uid) {
          const nextCfg = writeLocalVaultConfig(uid, {
            failedAttempts: 0,
            lockedUntilMs: 0,
          });
          setLocalVaultConfig(nextCfg);
        }
        setPinLockoutUntilMs(null);
        setIsDecoyActive(false);
        scheduleUnlockCompletion(opts?.deferRevealMs);
        return { ok: true };
      }
      return {
        ok: false,
        message:
          res.reason ||
          'Face verification did not match. Try again or use your PIN.',
        blockedByIframe: res.blockedByIframe,
      };
    },
    [myPrivateUser, uid, scheduleUnlockCompletion]
  );

  const unlockWithPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; message?: string }> => {
      if (!uid) return { ok: false, message: 'Not signed in.' };
      const cfg = readLocalVaultConfig(uid);
      const activeLockUntil = Math.max(
        pinLockoutUntilMs || 0,
        cfg.lockedUntilMs || 0
      );
      if (activeLockUntil > Date.now()) {
        const remaining = Math.max(
          1,
          Math.ceil((activeLockUntil - Date.now()) / 1000)
        );
        return {
          ok: false,
          message: `Vault Locked: ${remaining}s remaining`,
        };
      }

      if (
        myPrivateUser?.decoyEnabled &&
        cfg.decoyPinHash &&
        (cfg.decoyPinSalt || cfg.pinSalt)
      ) {
        const matchedDecoy = await verifyVaultPin(
          pin,
          cfg.decoyPinSalt || cfg.pinSalt || '',
          cfg.decoyPinHash
        );
        if (matchedDecoy) {
          const resetCfg = writeLocalVaultConfig(uid, {
            failedAttempts: 0,
            lockedUntilMs: 0,
          });
          setLocalVaultConfig(resetCfg);
          setPinLockoutUntilMs(null);
          setIsDecoyActive(true);
          setPendingSealedChatId(null);
          setSessionUnlockedSealedChats([]);
          setActiveOnceUnlockedChatId(null);
          setIsAppLocked(false);
          return { ok: true };
        }
      }

      if (!cfg.pinHash || !cfg.pinSalt) {
        return {
          ok: false,
          message: 'No Vault PIN configured on this device yet.',
        };
      }

      const valid = await verifyVaultPin(pin, cfg.pinSalt, cfg.pinHash);
      if (!valid) {
        const nextAttempts = (cfg.failedAttempts || 0) + 1;
        const lockoutMs = computeLockoutDurationMs(nextAttempts);
        if (lockoutMs > 0) {
          const until = Date.now() + lockoutMs;
          const nextCfg = writeLocalVaultConfig(uid, {
            failedAttempts: nextAttempts,
            lockedUntilMs: until,
            lockoutLevel: (cfg.lockoutLevel || 0) + 1,
          });
          setLocalVaultConfig(nextCfg);
          setPinLockoutUntilMs(until);
          const durLabel =
            lockoutMs >= 60000
              ? `${Math.round(lockoutMs / 60000)} minutes`
              : `${Math.round(lockoutMs / 1000)} seconds`;
          return {
            ok: false,
            message: `Too many wrong attempts. Vault locked for ${durLabel}.`,
          };
        }
        const nextCfg = writeLocalVaultConfig(uid, {
          failedAttempts: nextAttempts,
        });
        setLocalVaultConfig(nextCfg);
        const left = 3 - nextAttempts;
        return {
          ok: false,
          message: `Incorrect Vault PIN (${left} attempt${left === 1 ? '' : 's'} left before lockout)`,
        };
      }

      // Silently upgrade legacy SHA-256 PIN digest to salted scrypt on verified login
      const upgradedHash = !cfg.pinHash.startsWith('scrypt_v1:')
        ? await hashVaultPin(pin, cfg.pinSalt)
        : cfg.pinHash;

      const clearCfg = writeLocalVaultConfig(uid, {
        pinHash: upgradedHash,
        failedAttempts: 0,
        lockedUntilMs: 0,
        lockoutLevel: 0,
      });
      setLocalVaultConfig(clearCfg);
      setPinLockoutUntilMs(null);
      setIsDecoyActive(false);
      completeUnlockSuccess();
      return { ok: true };
    },
    [myPrivateUser?.decoyEnabled, pinLockoutUntilMs, uid, completeUnlockSuccess]
  );

  const lockVaultNow = useCallback(() => {
    if (biometricRevealTimerRef.current !== null) {
      window.clearTimeout(biometricRevealTimerRef.current);
      biometricRevealTimerRef.current = null;
    }
    setSessionUnlockedSealedChats([]);
    setActiveOnceUnlockedChatId(null);
    setPendingSealedChatId(null);
    setIsDecoyActive(false);
    setIsAppLocked(true);
  }, []);

  const enterDecoyMode = useCallback(() => {
    setSessionUnlockedSealedChats([]);
    setActiveOnceUnlockedChatId(null);
    setPendingSealedChatId(null);
    setIsDecoyActive(true);
    setIsAppLocked(false);
  }, []);

  const exitDecoyMode = useCallback(() => {
    setSessionUnlockedSealedChats([]);
    setActiveOnceUnlockedChatId(null);
    setPendingSealedChatId(null);
    setIsDecoyActive(false);
    setIsAppLocked(true);
  }, []);

  const isChatSealed = useCallback(
    (chatId: string) => {
      if (isDecoyActive || isDecoyChatId(chatId)) return false;
      return Boolean(localVaultConfig.sealedChatIds.includes(chatId));
    },
    [isDecoyActive, localVaultConfig.sealedChatIds]
  );

  const isChatUnlockedInSession = useCallback(
    (chatId: string) => {
      if (!isChatSealed(chatId)) return true;
      if (myPrivateUser?.sealedAuthFrequency === 'every_time') {
        return activeOnceUnlockedChatId === chatId;
      }
      return sessionUnlockedSealedChats.includes(chatId);
    },
    [
      isChatSealed,
      myPrivateUser?.sealedAuthFrequency,
      activeOnceUnlockedChatId,
      sessionUnlockedSealedChats,
    ]
  );

  const openSealedChatUnlock = useCallback((chatId: string) => {
    setPendingSealedChatId(chatId);
  }, []);

  const cancelSealedChatUnlock = useCallback(() => {
    setPendingSealedChatId(null);
  }, []);

  const clearOnceUnlockedChat = useCallback(() => {
    setActiveOnceUnlockedChatId(null);
  }, []);

  const toggleSealChat = useCallback(
    async (chatId: string) => {
      if (!uid || isDecoyActive || isDecoyChatId(chatId)) return;
      const current = localVaultConfigRef.current.sealedChatIds || [];
      const exists = current.includes(chatId);
      const next = exists
        ? current.filter((id) => id !== chatId)
        : [...current, chatId];
      const updatedLocal = writeLocalVaultConfig(uid, { sealedChatIds: next });
      setLocalVaultConfig(updatedLocal);
      if (!exists) {
        setSessionUnlockedSealedChats((prev) =>
          prev.filter((id) => id !== chatId)
        );
        if (activeOnceUnlockedChatId === chatId) {
          setActiveOnceUnlockedChatId(null);
        }
      }
    },
    [uid, isDecoyActive, activeOnceUnlockedChatId]
  );

  // Derive / Unwrap AES-256-GCM key for a chat room
  const getChatAesKey = useCallback(
    async (chat: ChatRoom): Promise<CryptoKey | null> => {
      if (!uid || !myPrivateKey) return null;
      const cached = chatKeyCacheRef.current.get(chat.id);
      if (cached) return cached;

      try {
        if (chat.type === 'direct') {
          const peerUid = chat.participantIds.find((p) => p !== uid) || uid;
          let peerJwk = usersMapRef.current[peerUid]?.publicKeyJwk;
          if (!peerJwk) {
            const snap = await getDoc(doc(db, 'users_public', peerUid));
            peerJwk = (snap.data() as PublicUser | undefined)?.publicKeyJwk;
          }
          if (!peerJwk) return null;
          const key = await deriveDirectAesKey(myPrivateKey, peerJwk);
          chatKeyCacheRef.current.set(chat.id, key);
          return key;
        } else {
          const memberSnap = await getDoc(
            doc(db, 'chats', chat.id, 'members', uid)
          );
          if (!memberSnap.exists()) return null;
          const m = memberSnap.data();
          if (
            !m.encryptedRoomKey ||
            !m.roomKeyIv ||
            !m.keySenderPublicJwk
          ) {
            return null;
          }
          const key = await unwrapGroupRoomKey(
            m.encryptedRoomKey,
            m.roomKeyIv,
            myPrivateKey,
            m.keySenderPublicJwk
          );
          chatKeyCacheRef.current.set(chat.id, key);
          return key;
        }
      } catch (err) {
        console.error('Key derivation error for chat', chat.id, err);
        return null;
      }
    },
    [uid, myPrivateKey]
  );

  const startDirectChat = useCallback(
    async (
      peer: PublicUser,
      opts?: { viaAcceptedRequest?: boolean }
    ): Promise<string> => {
      if (!uid) throw new Error('Not authenticated');
      const pair = [uid, peer.uid].sort();
      const chatId = `dm_${pair[0].slice(0, 20)}_${pair[1].slice(0, 20)}`;
      if (chats.some((c) => c.id === chatId)) {
        return chatId;
      }

      const isContact = acceptedContactIds.has(peer.uid);
      const isSelf = peer.uid === uid;
      if (!isSelf && !isContact && !opts?.viaAcceptedRequest) {
        const hasAcceptedTalk =
          incomingRequests.some(
            (r) => r.fromUid === peer.uid && r.status === 'accepted'
          ) ||
          outgoingRequests.some(
            (r) => r.toUid === peer.uid && r.status === 'accepted'
          );
        if (!hasAcceptedTalk) {
          throw new Error(
            'Send a Talk Request (1 intro message) first — direct chat opens after they accept.'
          );
        }
      }

      const chatRef = doc(db, 'chats', chatId);
      try {
        const existingSnap = await getDoc(chatRef);
        if (existingSnap.exists()) {
          return chatId;
        }
      } catch {
        // Proceed to create if existence check is denied before creation
      }

      try {
        const batch = writeBatch(db);
        batch.set(chatRef, {
          type: 'direct',
          title: '',
          avatarUrl: '',
          createdBy: uid,
          participantIds: pair,
          disappearingDurationSec: 0,
          loverMode: false,
          loverModeBy: '',
          loverModeMood: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const memberId of pair) {
          batch.set(doc(db, 'chats', chatId, 'members', memberId), {
            uid: memberId,
            role: memberId === uid ? 'admin' : 'member',
            unreadCount: 0,
            joinedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        return chatId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `chats/${chatId}`);
      }
    },
    [uid, chats, acceptedContactIds, incomingRequests, outgoingRequests]
  );

  // Forward Secrecy (Cipher Ratchet) helpers for 1:1 chats + fallback
  const encryptDirectRatchet = useCallback(
    async (
      chat: ChatRoom,
      plaintext: string
    ): Promise<{
      ciphertext: string;
      iv: string;
      ratchetHeader?: RatchetHeader;
      ratchetVersion?: number;
    }> => {
      if (!uid || !myPrivateKey) {
        throw new Error('Identity encryption key not ready.');
      }
      if (chat.type === 'direct') {
        const peerUid = chat.participantIds.find((p) => p !== uid) || uid;
        let peerJwk = usersMapRef.current[peerUid]?.publicKeyJwk;
        if (!peerJwk) {
          const snap = await getDoc(doc(db, 'users_public', peerUid));
          peerJwk = (snap.data() as PublicUser | undefined)?.publicKeyJwk;
        }
        if (peerJwk) {
          const res = await encryptRatchetMessage({
            uid,
            chatId: chat.id,
            myIdentityPrivateKey: myPrivateKey,
            peerIdentityPubJwk: peerJwk,
            plaintext,
          });
          return {
            ciphertext: res.ciphertext,
            iv: res.iv,
            ratchetHeader: res.ratchetHeader,
            ratchetVersion: res.ratchetVersion,
          };
        }
      }
      const aesKey = await getChatAesKey(chat);
      if (!aesKey) throw new Error('Could not derive chat encryption key.');
      return encryptPayload(aesKey, plaintext);
    },
    [uid, myPrivateKey, getChatAesKey]
  );

  const decryptDirectRatchet = useCallback(
    async (chat: ChatRoom, msg: EncryptedMessageDoc): Promise<string> => {
      if (
        msg.ratchetVersion === 2 &&
        msg.ratchetHeader &&
        chat.type === 'direct' &&
        uid &&
        myPrivateKey &&
        myPublicKeyJwk
      ) {
        if (msg.senderId === uid) {
          // Sender decrypts from local ratchet cache if available
          const peerUid = chat.participantIds.find((p) => p !== uid) || uid;
          const peerJwk = usersMapRef.current[peerUid]?.publicKeyJwk;
          if (peerJwk) {
            return decryptRatchetMessage({
              uid,
              chatId: chat.id,
              myIdentityPrivateKey: myPrivateKey,
              myIdentityPublicJwk: myPublicKeyJwk,
              peerIdentityPubJwk: peerJwk,
              ciphertext: msg.ciphertext,
              iv: msg.iv,
              ratchetHeader: msg.ratchetHeader,
            });
          }
        } else {
          let senderJwk = usersMapRef.current[msg.senderId]?.publicKeyJwk;
          if (!senderJwk) {
            const snap = await getDoc(doc(db, 'users_public', msg.senderId));
            senderJwk = (snap.data() as PublicUser | undefined)?.publicKeyJwk;
          }
          if (senderJwk) {
            return decryptRatchetMessage({
              uid,
              chatId: chat.id,
              myIdentityPrivateKey: myPrivateKey,
              myIdentityPublicJwk: myPublicKeyJwk,
              peerIdentityPubJwk: senderJwk,
              ciphertext: msg.ciphertext,
              iv: msg.iv,
              ratchetHeader: msg.ratchetHeader,
            });
          }
        }
      }
      const aesKey = await getChatAesKey(chat);
      if (!aesKey) throw new Error('Chat key missing');
      return decryptPayload(aesKey, msg.ciphertext, msg.iv);
    },
    [uid, myPrivateKey, myPublicKeyJwk, getChatAesKey]
  );

  const createGroupChat = useCallback(
    async (title: string, members: PublicUser[]): Promise<string> => {
      if (!uid || !myPrivateKey || !myPublicKeyJwk) {
        throw new Error('Keys not ready');
      }
      const participantIds = Array.from(
        new Set([uid, ...members.map((m) => m.uid)])
      );
      const chatId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const roomKey = await generateGroupRoomAesKey();
      chatKeyCacheRef.current.set(chatId, roomKey);

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'chats', chatId), {
          type: 'group',
          title: title.trim() || 'Encrypted Group',
          avatarUrl: '',
          createdBy: uid,
          participantIds,
          disappearingDurationSec: 0,
          roomKeyEpoch: 1,
          loverMode: false,
          loverModeBy: '',
          loverModeMood: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const memberId of participantIds) {
          const memberObj = members.find((m) => m.uid === memberId);
          const targetJwk =
            memberId === uid
              ? myPublicKeyJwk
              : memberObj?.publicKeyJwk || usersMap[memberId]?.publicKeyJwk;
          if (!targetJwk) continue;
          const wrapped = await wrapGroupRoomKey(
            roomKey,
            myPrivateKey,
            targetJwk
          );
          batch.set(doc(db, 'chats', chatId, 'members', memberId), {
            uid: memberId,
            role: memberId === uid ? 'admin' : 'member',
            encryptedRoomKey: wrapped.encryptedRoomKey,
            roomKeyIv: wrapped.roomKeyIv,
            keySenderPublicJwk: myPublicKeyJwk,
            roomKeyEpoch: 1,
            unreadCount: 0,
            joinedAt: serverTimestamp(),
          });
        }

        await batch.commit();
        return chatId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `chats/${chatId}`);
      }
    },
    [uid, myPrivateKey, myPublicKeyJwk, usersMap]
  );

  const rotateGroupRoomKey = useCallback(
    async (chatId: string, excludeUid?: string) => {
      if (!uid || !myPrivateKey || !myPublicKeyJwk) {
        throw new Error('Identity encryption keys are not ready.');
      }
      const chat = chats.find((c) => c.id === chatId);
      if (!chat || chat.type !== 'group') return;

      const remainingIds = chat.participantIds.filter((id) => id !== excludeUid);
      const nextEpoch = (chat.roomKeyEpoch || 1) + 1;
      const newRoomKey = await generateGroupRoomAesKey();
      const batch = writeBatch(db);

      for (const memberId of remainingIds) {
        let targetJwk =
          memberId === uid
            ? myPublicKeyJwk
            : usersMapRef.current[memberId]?.publicKeyJwk;
        if (!targetJwk) {
          const snap = await getDoc(doc(db, 'users_public', memberId));
          targetJwk = (snap.data() as PublicUser | undefined)?.publicKeyJwk;
        }
        if (!targetJwk) continue;
        const wrapped = await wrapGroupRoomKey(
          newRoomKey,
          myPrivateKey,
          targetJwk
        );
        batch.update(doc(db, 'chats', chatId, 'members', memberId), {
          encryptedRoomKey: wrapped.encryptedRoomKey,
          roomKeyIv: wrapped.roomKeyIv,
          keySenderPublicJwk: myPublicKeyJwk,
          roomKeyEpoch: nextEpoch,
        });
      }

      if (excludeUid) {
        batch.delete(doc(db, 'chats', chatId, 'members', excludeUid));
      }

      batch.update(doc(db, 'chats', chatId), {
        participantIds: remainingIds,
        roomKeyEpoch: nextEpoch,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      if (excludeUid === uid) {
        chatKeyCacheRef.current.delete(chatId);
      } else {
        chatKeyCacheRef.current.set(chatId, newRoomKey);
      }
    },
    [uid, myPrivateKey, myPublicKeyJwk, chats]
  );

  const removeGroupMember = useCallback(
    async (chatId: string, memberUid: string) => {
      await rotateGroupRoomKey(chatId, memberUid);
    },
    [rotateGroupRoomKey]
  );

  const leaveGroupChat = useCallback(
    async (chatId: string) => {
      if (!uid) return;
      await rotateGroupRoomKey(chatId, uid);
    },
    [uid, rotateGroupRoomKey]
  );

  const sendTalkRequest = useCallback(
    async (peer: PublicUser, introNote: string) => {
      if (!uid || !myPublicUser) return;
      if (peer.uid === uid) {
        throw new Error('Cannot send a Talk Request to yourself.');
      }
      const existingPending = outgoingRequests.some(
        (r) => r.toUid === peer.uid && r.status === 'pending'
      );
      if (existingPending) {
        throw new Error(
          'You already have a pending Talk Request with this member (1 intro message limit until accepted).'
        );
      }
      const now = Date.now();
      const dayAgo = now - 24 * 60 * 60 * 1000;
      const recentOutreach = (
        myPrivateUser?.dailyTalkRequestTimestamps || []
      ).filter((t) => t > dayAgo);
      if (recentOutreach.length >= 5) {
        throw new Error(
          'Daily outreach limit reached (max 5 new non-contact requests per 24h).'
        );
      }

      const reqId = `req_${uid.slice(0, 14)}_${peer.uid.slice(0, 14)}_${now}`;
      const fromLocation = (
        myPublicUser.loginLocation?.label ||
        getTimezoneFallbackLocation().label
      ).slice(0, 160);
      try {
        await setDoc(doc(db, 'talk_requests', reqId), {
          fromUid: uid,
          fromName: myPublicUser.displayName,
          fromPhoto: myPublicUser.photoURL || '',
          fromLocation,
          toUid: peer.uid,
          toName: peer.displayName,
          toPhoto: peer.photoURL || '',
          introNote: introNote.trim().slice(0, 280),
          status: 'pending',
          chatId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateVaultSettings({
          dailyTalkRequestTimestamps: [...recentOutreach, now].slice(0, 20),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `talk_requests/${reqId}`
        );
      }
    },
    [
      uid,
      myPublicUser,
      outgoingRequests,
      myPrivateUser?.dailyTalkRequestTimestamps,
      updateVaultSettings,
    ]
  );

  const respondToTalkRequest = useCallback(
    async (
      req: TalkRequest,
      action: 'accepted' | 'declined' | 'blocked'
    ): Promise<string | null> => {
      if (!uid) return null;
      let createdChatId = '';
      if (action === 'accepted') {
        const peerUser: PublicUser = usersMap[req.fromUid] || {
          uid: req.fromUid,
          displayName: req.fromName,
          photoURL: req.fromPhoto,
          readReceiptsEnabled: true,
        };
        createdChatId = await startDirectChat(peerUser, {
          viaAcceptedRequest: true,
        });
      }

      try {
        await updateDoc(doc(db, 'talk_requests', req.id), {
          status: action,
          chatId: createdChatId,
          updatedAt: serverTimestamp(),
        });
        if (action === 'blocked') {
          await blockUser(req.fromUid, true);
        }
        return createdChatId || null;
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `talk_requests/${req.id}`
        );
      }
    },
    [uid, usersMap, startDirectChat]
  );

  // Mutual Lover Mode Helpers
  const getLoverPairWith = useCallback(
    (peerUid: string): LoverPair | null => {
      if (!uid || !peerUid) return null;
      return (
        loverPairs.find(
          (p) =>
            (p.user1_id === uid && p.user2_id === peerUid) ||
            (p.user2_id === uid && p.user1_id === peerUid)
        ) || null
      );
    },
    [uid, loverPairs]
  );

  const sendLoverModeInvite = useCallback(
    async (peerUid: string, _chatId: string, mood = 'Devoted') => {
      if (!uid || !peerUid || peerUid === uid) return;
      const sorted = [uid, peerUid].sort();
      const pairId = `${sorted[0]}_${sorted[1]}`;
      const existing = loverPairs.find((p) => p.id === pairId);
      try {
        if (!existing) {
          await setDoc(doc(db, 'lover_pairs', pairId), {
            user1_id: sorted[0],
            user2_id: sorted[1],
            participantIds: sorted,
            initiator_id: uid,
            status: 'pending',
            mood,
            last_confirmed_at_ms: Date.now(),
            unblock_timestamps_ms: [],
            paused_needs_confirm: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'lover_pairs', pairId), {
            initiator_id: uid,
            status: 'pending',
            mood,
            disabled_by_user_id: '',
            last_confirmed_at_ms: Date.now(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `lover_pairs/${pairId}`);
      }
    },
    [uid, loverPairs]
  );

  const respondToLoverInvite = useCallback(
    async (pairId: string, chatId: string, accept: boolean) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'lover_pairs', pairId), {
          status: accept ? 'active' : 'disabled',
          disabled_by_user_id: accept ? '' : uid,
          last_confirmed_at_ms: Date.now(),
          paused_needs_confirm: false,
          updatedAt: serverTimestamp(),
        });
        if (chatId) {
          await updateDoc(doc(db, 'chats', chatId), {
            loverMode: accept,
            loverModeBy: accept ? uid : '',
            loverModeMood: accept ? 'Devoted' : '',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `lover_pairs/${pairId}`);
      }
    },
    [uid]
  );

  const turnOffLoverMode = useCallback(
    async (pairId: string, chatId?: string) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'lover_pairs', pairId), {
          status: 'disabled',
          disabled_by_user_id: uid,
          paused_needs_confirm: false,
          updatedAt: serverTimestamp(),
        });

        const pair = loverPairs.find((p) => p.id === pairId);
        const peerUid = pair
          ? pair.user1_id === uid
            ? pair.user2_id
            : pair.user1_id
          : '';

        if (chatId) {
          await updateDoc(doc(db, 'chats', chatId), {
            loverMode: false,
            loverModeBy: '',
            loverModeMood: '',
            updatedAt: serverTimestamp(),
          });
        } else if (peerUid) {
          const sorted = [uid, peerUid].sort();
          const dmId = `dm_${sorted[0].slice(0, 20)}_${sorted[1].slice(0, 20)}`;
          await updateDoc(doc(db, 'chats', dmId), {
            loverMode: false,
            loverModeBy: '',
            loverModeMood: '',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        // Cancel auto-unblock timer if either party has an active lover_cooldown block
        const activeOut = blocksOutgoing.find(
          (b) => b.blocked_id === peerUid && b.active && b.is_lover_cooldown
        );
        if (activeOut) {
          await updateDoc(doc(db, 'blocks', activeOut.id), {
            is_lover_cooldown: false,
            auto_unblock_at_ms: 0,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `lover_pairs/${pairId}`);
      }
    },
    [uid, loverPairs, blocksOutgoing]
  );

  const confirmLoverPairActive = useCallback(
    async (pairId: string) => {
      await updateDoc(doc(db, 'lover_pairs', pairId), {
        last_confirmed_at_ms: Date.now(),
        paused_needs_confirm: false,
        updatedAt: serverTimestamp(),
      });
    },
    []
  );

  const saveLoverPrivateNote = useCallback(
    async (peerUid: string, note: string) => {
      if (!uid || !note.trim()) return;
      const existing = myPrivateUser?.loverPrivateNotes || {};
      const list = existing[peerUid] || [];
      await updateVaultSettings({
        loverPrivateNotes: {
          ...existing,
          [peerUid]: [note.trim().slice(0, 400), ...list].slice(0, 25),
        },
      });
    },
    [uid, myPrivateUser?.loverPrivateNotes, updateVaultSettings]
  );

  const toggleLoverMode = useCallback(
    async (chatId: string, enabled: boolean, mood?: string) => {
      if (!uid) return;
      const chat = chats.find((c) => c.id === chatId);
      const peerUid = chat?.participantIds.find((p) => p !== uid);
      const existingPair = peerUid ? getLoverPairWith(peerUid) : null;

      if (!enabled) {
        if (existingPair) {
          await turnOffLoverMode(existingPair.id, chatId);
        } else {
          await updateDoc(doc(db, 'chats', chatId), {
            loverMode: false,
            loverModeBy: '',
            loverModeMood: '',
            updatedAt: serverTimestamp(),
          });
        }
        return;
      }

      // Mutual Lover Mode: if pair is already active, update mood; otherwise send mutual invite
      if (existingPair?.status === 'active') {
        await updateDoc(doc(db, 'lover_pairs', existingPair.id), {
          mood: mood || 'Devoted',
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'chats', chatId), {
          loverMode: true,
          loverModeBy: uid,
          loverModeMood: mood || 'Devoted',
          updatedAt: serverTimestamp(),
        });
      } else if (peerUid) {
        await sendLoverModeInvite(peerUid, chatId, mood || 'Devoted');
      }
    },
    [uid, chats, getLoverPairWith, turnOffLoverMode, sendLoverModeInvite]
  );

  // Active Block Inspection
  const getActiveBlockWith = useCallback(
    (peerUid: string) => {
      const blockedByMe =
        blocksOutgoing.find((b) => b.blocked_id === peerUid && b.active) || null;
      const blockedByPeer =
        blocksIncoming.find((b) => b.blocker_id === peerUid && b.active) || null;
      return { blockedByMe, blockedByPeer };
    },
    [blocksOutgoing, blocksIncoming]
  );

  const syncMyMomentsBlockedList = useCallback(
    async (nextBlocked: string[]) => {
      if (!uid) return;
      const q = query(
        collection(db, 'moments'),
        where('visibleToIds', 'array-contains', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const batch = writeBatch(db);
      let count = 0;
      snap.forEach((d) => {
        const m = d.data() as MomentItem;
        if (m.authorId === uid) {
          const nextVisible = (m.visibleToIds || []).filter(
            (id) => !nextBlocked.includes(id)
          );
          if (!nextVisible.includes(uid)) nextVisible.unshift(uid);
          batch.update(d.ref, {
            visibleToIds: nextVisible,
            blockedViewerIds: nextBlocked,
            updatedAt: serverTimestamp(),
          });
          count++;
        }
      });
      if (count > 0) {
        await batch.commit();
      }
    },
    [uid]
  );

  const blockUser = useCallback(
    async (targetUid: string, forceFullBlock = false) => {
      if (!uid || !targetUid || targetUid === uid) return;
      const current = myPrivateUser?.blockedUserIds || [];
      if (!current.includes(targetUid)) {
        const next = [...current, targetUid];
        await updateVaultSettings({ blockedUserIds: next });
        await syncMyMomentsBlockedList(next);
      }

      const activeLover = getLoverPairWith(targetUid);
      const isActiveLoverCooldown =
        !forceFullBlock &&
        activeLover?.status === 'active' &&
        !activeLover.paused_needs_confirm;

      if (forceFullBlock && activeLover?.status === 'active') {
        await updateDoc(doc(db, 'lover_pairs', activeLover.id), {
          status: 'disabled',
          disabled_by_user_id: uid,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      const blockId = `${uid.slice(0, 24)}_${targetUid.slice(0, 24)}`;
      const blockRef = doc(db, 'blocks', blockId);
      const existingInState = blocksOutgoing.some((b) => b.id === blockId);
      let docExists = existingInState;
      if (!docExists) {
        try {
          const existingSnap = await getDoc(blockRef);
          docExists = existingSnap.exists();
        } catch {
          docExists = false;
        }
      }
      const payload = {
        blocker_id: uid,
        blocked_id: targetUid,
        allow_requests: isActiveLoverCooldown ? false : !forceFullBlock,
        active: true,
        request_count: 0,
        last_request_at_ms: 0,
        is_lover_cooldown: isActiveLoverCooldown,
        auto_unblock_at_ms: isActiveLoverCooldown
          ? Date.now() + LOVER_COOLDOWN_MS
          : 0,
        updatedAt: serverTimestamp(),
      };

      if (!docExists) {
        await setDoc(blockRef, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(blockRef, payload);
      }
    },
    [
      uid,
      blocksOutgoing,
      myPrivateUser?.blockedUserIds,
      updateVaultSettings,
      syncMyMomentsBlockedList,
      getLoverPairWith,
    ]
  );

  const unblockUser = useCallback(
    async (targetUid: string) => {
      if (!uid) return;
      const current = myPrivateUser?.blockedUserIds || [];
      const next = current.filter((id) => id !== targetUid);
      await updateVaultSettings({ blockedUserIds: next });
      await syncMyMomentsBlockedList(next);

      const blockId = `${uid.slice(0, 24)}_${targetUid.slice(0, 24)}`;
      const blockRef = doc(db, 'blocks', blockId);
      const snap = await getDoc(blockRef);
      if (snap.exists()) {
        await updateDoc(blockRef, {
          active: false,
          is_lover_cooldown: false,
          auto_unblock_at_ms: 0,
          updatedAt: serverTimestamp(),
        });
      }
    },
    [uid, myPrivateUser?.blockedUserIds, updateVaultSettings, syncMyMomentsBlockedList]
  );

  // Lover Mode 15-minute Auto-Unblock Scheduler (runs cleanly for both participants)
  useEffect(() => {
    if (!uid) return;
    const activeCooldowns = [...blocksOutgoing, ...blocksIncoming].filter(
      (b) => b.active && b.is_lover_cooldown && (b.auto_unblock_at_ms || 0) > 0
    );
    if (activeCooldowns.length === 0) return;

    const processExpired = async () => {
      const now = Date.now();
      for (const b of activeCooldowns) {
        if (!b.auto_unblock_at_ms || now < b.auto_unblock_at_ms) continue;
        const peerUid = b.blocker_id === uid ? b.blocked_id : b.blocker_id;
        const sorted = [b.blocker_id, b.blocked_id].sort();
        const pairId = `${sorted[0]}_${sorted[1]}`;
        const pair = loverPairs.find((p) => p.id === pairId);
        if (!pair || pair.status !== 'active') continue;

        try {
          await updateDoc(doc(db, 'blocks', b.id), {
            active: false,
            is_lover_cooldown: false,
            auto_unblock_at_ms: 0,
            updatedAt: serverTimestamp(),
          });

          if (b.blocker_id === uid) {
            const nextBlocked = (myPrivateUser?.blockedUserIds || []).filter(
              (id) => id !== peerUid
            );
            await updateVaultSettings({ blockedUserIds: nextBlocked });
            await syncMyMomentsBlockedList(nextBlocked);

            // Track 24h auto-unblock count (pause after 3 in 24h)
            const dayAgo = now - 24 * 60 * 60 * 1000;
            const recent = [
              ...(pair.unblock_timestamps_ms || []).filter((t) => t > dayAgo),
              now,
            ];
            await updateDoc(doc(db, 'lover_pairs', pairId), {
              unblock_timestamps_ms: recent,
              paused_needs_confirm: recent.length >= 3,
              updatedAt: serverTimestamp(),
            });
          }

          // Deterministic encrypted system message so both sides see it exactly once
          const dmId = `dm_${sorted[0].slice(0, 20)}_${sorted[1].slice(0, 20)}`;
          const chat = chats.find((c) => c.id === dmId);
          if (chat) {
            const key = await getChatAesKey(chat);
            if (key) {
              const sysId = `lover_auto_${b.auto_unblock_at_ms}`;
              const msgRef = doc(db, 'chats', dmId, 'messages', sysId);
              const existingMsg = await getDoc(msgRef);
              if (!existingMsg.exists()) {
                const text = 'Lover Mode auto-unblocked you. Take it slow.';
                const { ciphertext, iv } = await encryptPayload(key, text);
                await setDoc(msgRef, {
                  senderId: uid,
                  kind: 'system',
                  ciphertext,
                  iv,
                  vanishedForAll: false,
                  vanishedFor: [],
                  deliveredBy: [uid],
                  deliveredReceipts: { [uid]: now },
                  readBy: [uid],
                  seenReceipts: { [uid]: now },
                  reactions: {},
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            }
          }
        } catch {
          // Will reconcile cleanly on next tick or by peer
        }
      }
    };

    processExpired();
    const timer = window.setInterval(processExpired, 3000);
    return () => clearInterval(timer);
  }, [
    uid,
    blocksOutgoing,
    blocksIncoming,
    loverPairs,
    chats,
    myPrivateUser?.blockedUserIds,
    updateVaultSettings,
    syncMyMomentsBlockedList,
    getChatAesKey,
  ]);

  const sendBlockRequestMessage = useCallback(
    async (blockerUid: string, message: string) => {
      if (!uid || !message.trim()) return;
      const activeBlock = blocksIncoming.find(
        (b) => b.blocker_id === blockerUid && b.active
      );
      if (!activeBlock) throw new Error('No active block record.');
      if (!activeBlock.allow_requests || activeBlock.is_lover_cooldown) {
        throw new Error('Request messages are currently disabled.');
      }
      if ((activeBlock.request_count || 0) >= 5) {
        throw new Error('No more requests. Wait for unblock.');
      }
      const now = Date.now();
      if (
        activeBlock.last_request_at_ms &&
        now - activeBlock.last_request_at_ms < BLOCK_REQUEST_COOLDOWN_MS
      ) {
        throw new Error('24-hour cooldown active before next request.');
      }

      const nextNum = (activeBlock.request_count || 0) + 1;
      const reqId = `br_${uid.slice(0, 12)}_${blockerUid.slice(0, 12)}_${now}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'block_requests', reqId), {
        blocker_id: blockerUid,
        blocked_id: uid,
        block_id: activeBlock.id,
        fromUsername: myPublicUser?.username || 'member',
        fromPhoto: (myPublicUser?.photoURL || '').slice(0, 120000),
        message: message.trim().slice(0, 500),
        request_number: nextNum,
        status: 'pending',
        created_at_ms: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'blocks', activeBlock.id), {
        request_count: nextNum,
        last_request_at_ms: now,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [uid, blocksIncoming, myPublicUser]
  );

  const respondToBlockRequest = useCallback(
    async (
      req: BlockRequest,
      action: 'unblock_reply' | 'read_keep' | 'block_requests_too'
    ): Promise<string | null> => {
      if (!uid) return null;
      if (action === 'unblock_reply') {
        await unblockUser(req.blocked_id);
        await updateDoc(doc(db, 'block_requests', req.id), {
          status: 'unblocked',
          updatedAt: serverTimestamp(),
        });
        const peer = usersMap[req.blocked_id] || {
          uid: req.blocked_id,
          username: req.fromUsername,
          displayName: req.fromUsername ? `@${req.fromUsername}` : 'Member',
          photoURL: req.fromPhoto,
          readReceiptsEnabled: true,
        };
        return startDirectChat(peer);
      }

      if (action === 'read_keep') {
        await updateDoc(doc(db, 'block_requests', req.id), {
          status: 'read',
          updatedAt: serverTimestamp(),
        });
        return null;
      }

      if (action === 'block_requests_too') {
        await updateDoc(doc(db, 'block_requests', req.id), {
          status: 'read',
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'blocks', req.block_id), {
          allow_requests: false,
          is_lover_cooldown: false,
          auto_unblock_at_ms: 0,
          updatedAt: serverTimestamp(),
        });
        // Full Block overrides Lover Mode
        const pair = getLoverPairWith(req.blocked_id);
        if (pair && pair.status === 'active') {
          await updateDoc(doc(db, 'lover_pairs', pair.id), {
            status: 'disabled',
            disabled_by_user_id: uid,
            updatedAt: serverTimestamp(),
          });
        }
        return null;
      }
      return null;
    },
    [uid, unblockUser, usersMap, startDirectChat, getLoverPairWith]
  );

  // Voice & Video Calls
  const activeCall = useMemo(() => {
    if (!activeCallId) return null;
    return (
      calls.find(
        (c) =>
          c.id === activeCallId &&
          (c.status === 'ringing' || c.status === 'active')
      ) || null
    );
  }, [calls, activeCallId]);

  const incomingCall = useMemo(() => {
    if (!uid) return null;
    const blocked = new Set(myPrivateUser?.blockedUserIds || []);
    return (
      calls.find(
        (c) =>
          c.status === 'ringing' &&
          c.callerId !== uid &&
          !blocked.has(c.callerId) &&
          !c.activeParticipantIds.includes(uid)
      ) || null
    );
  }, [calls, uid, myPrivateUser?.blockedUserIds]);

  // Auto-mark busy if a second call arrives while already in an active call
  useEffect(() => {
    if (!uid || !incomingCall || !activeCall) return;
    if (incomingCall.id !== activeCall.id && !incomingCall.isGroup) {
      updateDoc(doc(db, 'calls', incomingCall.id), {
        status: 'busy',
        endedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [uid, incomingCall, activeCall]);

  const logCallHistoryMessage = useCallback(
    async (
      chatId: string,
      callType: CallType,
      durationSec: number,
      outcome: 'Answered' | 'Missed' | 'Declined' | 'Busy'
    ) => {
      if (!uid) return;
      const chat = chats.find((c) => c.id === chatId);
      if (!chat) return;
      const key = await getChatAesKey(chat);
      if (!key) return;
      const mins = Math.floor(durationSec / 60);
      const secs = durationSec % 60;
      const durText = `${mins}:${String(secs).padStart(2, '0')}`;
      const label = `${callType === 'video' ? 'Video' : 'Voice'} call • ${durText} • ${outcome}`;
      const { ciphertext, iv } = await encryptPayload(key, label);
      const prev = await encryptPayload(key, label);
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        senderId: uid,
        kind: 'call',
        ciphertext,
        iv,
        vanishedForAll: false,
        vanishedFor: [],
        deliveredBy: [uid],
        deliveredReceipts: { [uid]: Date.now() },
        readBy: [uid],
        seenReceipts: { [uid]: Date.now() },
        reactions: {},
        callMeta: { callType, durationSec, outcome },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chats', chatId), {
        lastMessagePreviewCipher: prev.ciphertext,
        lastMessageIv: prev.iv,
        lastMessageSenderId: uid,
        lastMessageVanished: false,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [uid, chats, getChatAesKey]
  );

  const togglePinChat = useCallback(
    async (chatId: string) => {
      if (!myPrivateUser) return;
      const pinned = myPrivateUser.pinnedChatIds || [];
      const next = pinned.includes(chatId)
        ? pinned.filter((id) => id !== chatId)
        : [...pinned, chatId].slice(0, 50);
      await updateVaultSettings({ pinnedChatIds: next });
    },
    [myPrivateUser, updateVaultSettings]
  );

  const toggleArchiveChat = useCallback(
    async (chatId: string) => {
      if (!myPrivateUser) return;
      const archived = myPrivateUser.archivedChatIds || [];
      const next = archived.includes(chatId)
        ? archived.filter((id) => id !== chatId)
        : [...archived, chatId].slice(0, 100);
      await updateVaultSettings({ archivedChatIds: next });
    },
    [myPrivateUser, updateVaultSettings]
  );

  const toggleStarMessage = useCallback(
    async (chatId: string, messageId: string, snippet: string) => {
      if (!myPrivateUser) return;
      const starred = myPrivateUser.starredMessages || [];
      const exists = starred.some(
        (s) => s.chatId === chatId && s.messageId === messageId
      );
      const next = exists
        ? starred.filter(
            (s) => !(s.chatId === chatId && s.messageId === messageId)
          )
        : [
            { chatId, messageId, snippet, savedAtMs: Date.now() },
            ...starred,
          ].slice(0, 100);
      await updateVaultSettings({ starredMessages: next });
    },
    [myPrivateUser, updateVaultSettings]
  );

  const togglePinMessageInChat = useCallback(
    async (chatId: string, messageId?: string, preview?: string) => {
      await updateDoc(doc(db, 'chats', chatId), {
        pinnedMessageId: messageId || null,
        pinnedMessagePreview: preview || null,
        updatedAt: serverTimestamp(),
      });
    },
    []
  );

  const forwardMessageToChat = useCallback(
    async (targetChatId: string, sourceMsg: DecryptedMessage) => {
      if (!uid) return;
      const targetChat = chats.find((c) => c.id === targetChatId);
      if (!targetChat) return;
      const key = await getChatAesKey(targetChat);
      if (!key) throw new Error('Could not decrypt target room key.');

      const payload: DecryptedPayload = {
        ...(sourceMsg.decryptedText ? { text: sourceMsg.decryptedText } : {}),
        ...(sourceMsg.decryptedMediaUrl
          ? { mediaDataUrl: sourceMsg.decryptedMediaUrl }
          : {}),
        ...(sourceMsg.decryptedWaveform
          ? { waveform: sourceMsg.decryptedWaveform }
          : {}),
      };
      const { ciphertext, iv } = await encryptPayload(
        key,
        JSON.stringify(payload)
      );
      const previewLabel =
        sourceMsg.kind === 'image'
          ? '📷 Photo (Forwarded)'
          : sourceMsg.kind === 'voice'
          ? '🎤 Voice Note (Forwarded)'
          : (sourceMsg.decryptedText || 'Forwarded message').slice(0, 60);
      const prev = await encryptPayload(key, previewLabel);
      await addDoc(collection(db, 'chats', targetChatId, 'messages'), {
        senderId: uid,
        kind: sourceMsg.kind,
        ciphertext,
        iv,
        ...(sourceMsg.durationMs ? { durationMs: sourceMsg.durationMs } : {}),
        vanishedForAll: false,
        vanishedFor: [],
        deliveredBy: [uid],
        deliveredReceipts: { [uid]: Date.now() },
        readBy: [uid],
        seenReceipts: { [uid]: Date.now() },
        reactions: {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chats', targetChatId), {
        lastMessagePreviewCipher: prev.ciphertext,
        lastMessageIv: prev.iv,
        lastMessageSenderId: uid,
        lastMessageVanished: false,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [uid, chats, getChatAesKey]
  );

  const startCall = useCallback(
    async (
      chat: ChatRoom,
      callType: CallType,
      provider: CallProvider = 'webrtc'
    ): Promise<{ ok: boolean; reason?: string }> => {
      if (isDecoyActive || isDecoyChatId(chat.id)) {
        return { ok: false, reason: 'Guest workspace is read-only.' };
      }
      if (!uid || !myPublicUser) return { ok: false, reason: 'Not signed in.' };
      const blocked = new Set(myPrivateUser?.blockedUserIds || []);
      if (chat.type === 'direct') {
        const peerUid = chat.participantIds.find((p) => p !== uid) || '';
        const { blockedByMe, blockedByPeer } = getActiveBlockWith(peerUid);
        if (blocked.has(peerUid) || blockedByMe || blockedByPeer) {
          return {
            ok: false,
            reason: 'Calls are blocked between you and this user.',
          };
        }
      }

      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const invited = chat.participantIds.slice(0, 4);
      if (invited.length < 2) {
        return {
          ok: false,
          reason: 'At least 2 participants are required to start a call.',
        };
      }

      const cleanChatId = chat.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
      const cleanCallId = callId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
      const roomUrl = `https://meet.jit.si/CipherChat-${cleanChatId}-${cleanCallId}#config.prejoinPageEnabled=false&config.startWithAudioMuted=false&config.startWithVideoMuted=${callType === 'voice' ? 'true' : 'false'}`;

      const nowMs = Date.now();
      await setDoc(doc(db, 'calls', callId), {
        chatId: chat.id,
        callerId: uid,
        callerName: myPublicUser.username
          ? `@${myPublicUser.username}`
          : myPublicUser.displayName,
        callerPhoto: (myPublicUser.photoURL || '').slice(0, 120000),
        callType,
        callProvider: provider,
        roomUrl,
        isGroup: chat.type === 'group',
        participantIds: invited,
        activeParticipantIds: [uid],
        status: 'ringing',
        startedAtMs: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveCallId(callId);
      return { ok: true };
    },
    [uid, myPublicUser, myPrivateUser?.blockedUserIds, getActiveBlockWith]
  );

  const switchCallProvider = useCallback(
    async (call: CallSession, provider: CallProvider) => {
      if (!uid) return;
      const cleanChatId = call.chatId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
      const cleanCallId = call.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
      const roomUrl =
        call.roomUrl ||
        `https://meet.jit.si/CipherChat-${cleanChatId}-${cleanCallId}#config.prejoinPageEnabled=false&config.startWithAudioMuted=false&config.startWithVideoMuted=${call.callType === 'voice' ? 'true' : 'false'}`;

      await updateDoc(doc(db, 'calls', call.id), {
        callProvider: provider,
        roomUrl,
        updatedAt: serverTimestamp(),
      });
    },
    [uid]
  );

  const acceptCall = useCallback(
    async (call: CallSession) => {
      if (!uid) return;
      const nextActive = Array.from(
        new Set([...call.activeParticipantIds, uid])
      ).slice(0, 4);
      await updateDoc(doc(db, 'calls', call.id), {
        status: 'active',
        activeParticipantIds: nextActive,
        startedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      setActiveCallId(call.id);
    },
    [uid]
  );

  const declineCall = useCallback(
    async (call: CallSession, quickText?: string) => {
      if (!uid) return;
      if (!call.isGroup) {
        await updateDoc(doc(db, 'calls', call.id), {
          status: 'declined',
          declineNote: quickText || '',
          endedAtMs: Date.now(),
          durationSec: 0,
          updatedAt: serverTimestamp(),
        });
        await logCallHistoryMessage(call.chatId, call.callType, 0, 'Declined');
      }
      if (quickText) {
        const chat = chats.find((c) => c.id === call.chatId);
        if (chat) {
          const key = await getChatAesKey(chat);
          if (key) {
            const { ciphertext, iv } = await encryptPayload(key, quickText);
            const prev = await encryptPayload(key, quickText);
            await addDoc(collection(db, 'chats', call.chatId, 'messages'), {
              senderId: uid,
              kind: 'text',
              ciphertext,
              iv,
              vanishedForAll: false,
              vanishedFor: [],
              deliveredBy: [uid],
              deliveredReceipts: { [uid]: Date.now() },
              readBy: [uid],
              seenReceipts: { [uid]: Date.now() },
              reactions: {},
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await updateDoc(doc(db, 'chats', call.chatId), {
              lastMessagePreviewCipher: prev.ciphertext,
              lastMessageIv: prev.iv,
              lastMessageSenderId: uid,
              lastMessageVanished: false,
              lastMessageAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      if (activeCallId === call.id) setActiveCallId(null);
    },
    [uid, activeCallId, chats, getChatAesKey, logCallHistoryMessage]
  );

  const endCall = useCallback(
    async (call: CallSession, durationSec: number) => {
      if (!uid) return;
      const outcome =
        call.status === 'ringing' && durationSec === 0 ? 'Missed' : 'Answered';
      const nextStatus = outcome === 'Missed' ? 'missed' : 'ended';
      const remaining = call.activeParticipantIds.filter((id) => id !== uid);

      if (!call.isGroup || remaining.length <= 1) {
        await updateDoc(doc(db, 'calls', call.id), {
          status: nextStatus,
          activeParticipantIds: remaining,
          endedAtMs: Date.now(),
          durationSec,
          updatedAt: serverTimestamp(),
        });
        await logCallHistoryMessage(
          call.chatId,
          call.callType,
          durationSec,
          outcome
        );
      } else {
        await updateDoc(doc(db, 'calls', call.id), {
          activeParticipantIds: remaining,
          updatedAt: serverTimestamp(),
        });
      }
      if (activeCallId === call.id) setActiveCallId(null);
    },
    [uid, activeCallId, logCallHistoryMessage]
  );

  // Notification Settings + Background Message Dispatcher
  const globalNotifications = useMemo<GlobalNotificationConfig>(() => {
    return (
      myPrivateUser?.notificationSettings || DEFAULT_GLOBAL_NOTIFICATIONS
    );
  }, [myPrivateUser?.notificationSettings]);

  const getChatNotificationConfig = useCallback(
    (chatId: string): ChatNotificationConfig => {
      return (
        myPrivateUser?.chatNotifications?.[chatId] || DEFAULT_CHAT_NOTIFICATION
      );
    },
    [myPrivateUser?.chatNotifications]
  );

  const updateGlobalNotifications = useCallback(
    async (cfg: GlobalNotificationConfig) => {
      await updateVaultSettings({ notificationSettings: cfg });
    },
    [updateVaultSettings]
  );

  const updateChatNotification = useCallback(
    async (chatId: string, cfg: ChatNotificationConfig) => {
      const current = { ...(myPrivateUser?.chatNotifications || {}) };
      current[chatId] = cfg;
      await updateVaultSettings({ chatNotifications: current });
    },
    [myPrivateUser?.chatNotifications, updateVaultSettings]
  );

  // Dispatch Web Push / SW notifications when new messages arrive across chats
  useEffect(() => {
    if (!uid || !myPublicUser?.username) return;
    const blocked = new Set(myPrivateUser?.blockedUserIds || []);

    const checkIncoming = async () => {
      for (const chat of chats) {
        const msgSec =
          (chat.lastMessageAt as { seconds?: number })?.seconds || 0;
        const msgMs = msgSec * 1000;
        const prevMs = notifiedChatTimestampsRef.current[chat.id];
        if (!prevMs) {
          notifiedChatTimestampsRef.current[chat.id] = msgMs || Date.now();
          continue;
        }
        if (
          msgMs > prevMs &&
          chat.lastMessageSenderId &&
          chat.lastMessageSenderId !== uid
        ) {
          notifiedChatTimestampsRef.current[chat.id] = msgMs;
          if (blocked.has(chat.lastMessageSenderId)) continue;
          if (activeThemeChatId === chat.id && !document.hidden) continue;

          const chatCfg = getChatNotificationConfig(chat.id);
          let body = 'New encrypted message';
          let isGhost = false;
          let isGroupMention = false;

          if (chat.lastMessagePreviewCipher && chat.lastMessageIv) {
            try {
              const key = await getChatAesKey(chat);
              if (key) {
                const plain = await decryptPayload(
                  key,
                  chat.lastMessagePreviewCipher,
                  chat.lastMessageIv
                );
                if (plain === 'Ghost Message' || plain.includes('👻 Ghost Message')) {
                  isGhost = true;
                }
                body = plain;
                if (
                  chat.type === 'group' &&
                  myPublicUser.username &&
                  plain.toLowerCase().includes(`@${myPublicUser.username.toLowerCase()}`)
                ) {
                  isGroupMention = true;
                }
              }
            } catch {
              // fallback preview
            }
          }

          const sender = usersMap[chat.lastMessageSenderId];
          const title = isGhost
            ? 'Ghost Message'
            : chat.type === 'group'
            ? chat.title || 'Encrypted Group'
            : sender?.username
            ? `@${sender.username}`
            : 'CipherChat';

          await dispatchCipherNotification({
            title,
            body,
            chatId: chat.id,
            globalCfg: globalNotifications,
            chatCfg,
            isGhost,
            isGroupMention,
          });
        }
      }
    };

    checkIncoming();
  }, [
    chats,
    uid,
    myPublicUser?.username,
    myPrivateUser?.blockedUserIds,
    activeThemeChatId,
    usersMap,
    globalNotifications,
    getChatNotificationConfig,
    getChatAesKey,
  ]);

  const clearExpiredLastPreview = useCallback(async (chatId: string) => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        lastMessagePreviewCipher: '',
        lastMessageIv: '',
        lastMessageVanished: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if already cleared or offline
    }
  }, [uid]);

  // Ghost Message 1-Minute Cleanup Job (expired unseen_3h or no_reply messages + last-message preview clear)
  const cleanupExpiredGhostMessages = useCallback(
    async (chatId: string) => {
      if (!uid) return;
      try {
        const q = query(
          collection(db, 'chats', chatId, 'messages'),
          where('is_ghost', '==', true),
          limit(50)
        );
        const snap = await getDocs(q);
        const now = Date.now();
        let deletedAny = false;
        for (const d of snap.docs) {
          const m = d.data() as EncryptedMessageDoc;
          if (m.ghost_expires_at && m.ghost_expires_at > 0 && now >= m.ghost_expires_at) {
            await deleteDoc(d.ref).catch(() => {});
            deletedAny = true;
          }
        }
        if (deletedAny) {
          await clearExpiredLastPreview(chatId);
        }
      } catch {
        // Ignore transient permission or missing index errors
      }
    },
    [uid, clearExpiredLastPreview]
  );

  useEffect(() => {
    if (!uid || chats.length === 0) return;
    const sweepAll = () => {
      for (const chat of chats.slice(0, 15)) {
        if (chat.type === 'direct') {
          cleanupExpiredGhostMessages(chat.id);
        }
      }
    };
    sweepAll();
    const interval = window.setInterval(sweepAll, 60 * 1000);
    return () => clearInterval(interval);
  }, [uid, chats, cleanupExpiredGhostMessages]);

  const reportAndDeleteGhostMessage = useCallback(
    async (chatId: string, msg: EncryptedMessageDoc, reason: string) => {
      if (!uid) return;
      const now = Date.now();
      const expiresAtMs = now + 24 * 60 * 60 * 1000;
      const reportId = `gr_${uid.slice(0, 12)}_${msg.id.slice(0, 12)}_${now}`;
      await setDoc(doc(db, 'ghost_reports', reportId), {
        chatId,
        messageId: msg.id,
        reporterUid: uid,
        reportedUid: msg.senderId,
        encryptedSnapshot: msg.ciphertext,
        iv: msg.iv,
        reason: (reason || 'Safety report').slice(0, 280),
        expiresAtMs,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        createdAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'chats', chatId, 'messages', msg.id));
    },
    [uid]
  );

  const updateVeilGuardMode = useCallback(
    async (mode: VeilGuardMode) => {
      setMyPrivateUser((prev) =>
        prev ? { ...prev, veilGuardMode: mode } : prev
      );
      await updateVaultSettings({ veilGuardMode: mode });
    },
    [updateVaultSettings]
  );

  const updateTrustedContact = useCallback(
    async (peerUid: string) => {
      const cleaned = peerUid === uid ? '' : peerUid;
      setMyPrivateUser((prev) =>
        prev ? { ...prev, trustedContactUid: cleaned } : prev
      );
      await updateVaultSettings({ trustedContactUid: cleaned });
    },
    [uid, updateVaultSettings]
  );

  const triggerCipherSos = useCallback(
    async ({
      chat,
      offenderUid,
      reason,
      recentMessages,
    }: {
      chat: ChatRoom;
      offenderUid: string;
      reason?: string;
      recentMessages?: DecryptedMessage[];
    }): Promise<{ sosSent: boolean; reportId: string }> => {
      if (!uid) throw new Error('Not signed in.');
      const now = Date.now();
      await blockUser(offenderUid, true);

      // Freeze chat so offender cannot send further messages (enforced server-side)
      await updateDoc(doc(db, 'chats', chat.id), {
        frozenBy: uid,
        frozenAtMs: now,
        updatedAt: serverTimestamp(),
      });

      // Preserve encrypted snapshot evidence with 30-day TTL
      const key = (await getChatAesKey(chat)) || (await generateGroupRoomAesKey());
      const evidenceItems = (recentMessages || [])
        .filter((m) => !m.vanishedForAll)
        .slice(-10)
        .map((m) => ({
          id: m.id,
          senderId: m.senderId,
          kind: m.kind,
          text: (m.decryptedText || '').slice(0, 500),
          ts:
            (m.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ||
            now,
        }));
      const encEvidence = await encryptPayload(
        key,
        JSON.stringify({
          chatId: chat.id,
          offenderUid,
          capturedAtMs: now,
          items: evidenceItems,
        })
      );
      const reportId = `sr_${uid.slice(0, 12)}_${now}`;
      const expiresAtMs = now + 30 * 24 * 60 * 60 * 1000;
      await setDoc(doc(db, 'safety_reports', reportId), {
        chatId: chat.id,
        reporterUid: uid,
        reportedUid: offenderUid,
        encryptedEvidence: encEvidence.ciphertext.slice(0, 740000),
        iv: encEvidence.iv,
        reason: (reason || 'Cipher SOS emergency trigger').slice(0, 280),
        evidenceCount: evidenceItems.length,
        expiresAtMs,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        createdAt: serverTimestamp(),
      });

      const trustedUid = myPrivateUser?.trustedContactUid || '';
      let sosSent = false;
      if (trustedUid && trustedUid !== uid && trustedUid !== offenderUid) {
        const alertId = `sos_${uid.slice(0, 12)}_${now}`;
        const offenderUser = usersMapRef.current[offenderUid];
        const myHandle = myPublicUser?.username
          ? `@${myPublicUser.username}`
          : myPublicUser?.displayName || 'Cipher Member';
        const offenderHandle = offenderUser?.username
          ? `@${offenderUser.username}`
          : offenderUser?.displayName || 'User';

        await setDoc(doc(db, 'sos_alerts', alertId), {
          fromUid: uid,
          fromHandle: myHandle.slice(0, 80),
          toUid: trustedUid,
          chatId: chat.id,
          offenderUid,
          offenderHandle: offenderHandle.slice(0, 80),
          dismissed: false,
          expiresAt: Timestamp.fromMillis(now + 7 * 24 * 60 * 60 * 1000),
          createdAtMs: now,
          createdAt: serverTimestamp(),
        });
        sosSent = true;
      }

      return { sosSent, reportId };
    },
    [
      uid,
      blockUser,
      getChatAesKey,
      myPrivateUser?.trustedContactUid,
      myPublicUser?.username,
      myPublicUser?.displayName,
    ]
  );

  const dismissSosAlert = useCallback(async (alertId: string) => {
    setSosAlerts((prev) => prev.filter((a) => a.id !== alertId));
    try {
      await updateDoc(doc(db, 'sos_alerts', alertId), {
        dismissed: true,
      });
    } catch {
      // ignore
    }
  }, []);

  const exportKeyBackup = useCallback(
    async (passphrase: string): Promise<PassphraseKeyBackupBundle> => {
      if (!uid) throw new Error('Not signed in.');
      return exportPassphraseKeyBackup(
        uid,
        passphrase,
        myPrivateKey && myPublicKeyJwk
          ? { privateKey: myPrivateKey, publicKeyJwk: myPublicKeyJwk }
          : undefined
      );
    },
    [uid, myPrivateKey, myPublicKeyJwk]
  );

  const restoreKeyBackup = useCallback(
    async (bundle: PassphraseKeyBackupBundle, passphrase: string) => {
      if (!uid) throw new Error('Not signed in.');
      const imported = await importPassphraseKeyBackup(uid, bundle, passphrase);
      setMyPrivateKey(imported.privateKey);
      setMyPublicKeyJwk(imported.publicKeyJwk);
      setMyFingerprint(imported.fingerprint);
      chatKeyCacheRef.current.clear();
      await updateDoc(doc(db, 'users_public', uid), {
        publicKeyJwk: imported.publicKeyJwk,
        keyFingerprint: imported.fingerprint,
        updatedAt: serverTimestamp(),
      });
    },
    [uid]
  );

  // Baseline peer key fingerprints so identity key swaps raise an explicit alert
  useEffect(() => {
    if (!uid || !myPrivateUser) return;
    const baseline = { ...(myPrivateUser.knownKeyFingerprints || {}) };
    const additions: Record<string, string> = {};

    for (const peer of Object.values(knownUsers)) {
      if (
        peer.uid &&
        peer.uid !== uid &&
        peer.keyFingerprint &&
        !baseline[peer.uid] &&
        !recordedBaselineKeyUidsRef.current.has(peer.uid)
      ) {
        recordedBaselineKeyUidsRef.current.add(peer.uid);
        additions[peer.uid] = peer.keyFingerprint;
      }
    }
    if (Object.keys(additions).length > 0) {
      updateVaultSettings({
        knownKeyFingerprints: { ...baseline, ...additions },
      }).catch(() => {});
    }
  }, [uid, knownUsers, myPrivateUser?.knownKeyFingerprints, updateVaultSettings]);

  const isPeerKeyChanged = useCallback(
    (peerUid: string): boolean => {
      if (!peerUid || peerUid === uid) return false;
      const recorded = myPrivateUser?.knownKeyFingerprints?.[peerUid];
      const current = usersMapRef.current[peerUid]?.keyFingerprint;
      if (!recorded || !current) return false;
      return recorded !== current;
    },
    [uid, myPrivateUser?.knownKeyFingerprints]
  );

  const acceptPeerKeyChange = useCallback(
    async (peerUid: string) => {
      if (!peerUid || !myPrivateUser) return;
      const currentFp = usersMapRef.current[peerUid]?.keyFingerprint;
      if (!currentFp) return;
      const next = {
        ...(myPrivateUser.knownKeyFingerprints || {}),
        [peerUid]: currentFp,
      };
      setMyPrivateUser((prev) =>
        prev ? { ...prev, knownKeyFingerprints: next } : prev
      );
      chatKeyCacheRef.current.clear();
      await updateVaultSettings({ knownKeyFingerprints: next });
    },
    [myPrivateUser, updateVaultSettings]
  );

  const updateReadReceiptsSetting = useCallback(
    async (enabled: boolean) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          readReceiptsEnabled: enabled,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
      }
    },
    [uid]
  );

  const updateAbout = useCallback(
    async (about: string) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          about: about.trim().slice(0, 180),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
      }
    },
    [uid]
  );

  const markSafetyNumberVerified = useCallback(
    async (peerUid: string, fingerprint: string) => {
      if (!myPrivateUser) return;
      const existing = myPrivateUser.verifiedSafetyNumbers || {};
      await updateVaultSettings({
        verifiedSafetyNumbers: {
          ...existing,
          [peerUid]: fingerprint,
        },
      });
    },
    [myPrivateUser, updateVaultSettings]
  );

  const toggleCloseCircle = useCallback(
    async (targetUid: string) => {
      const current = myPrivateUser?.closeCircleIds || [];
      const next = current.includes(targetUid)
        ? current.filter((id) => id !== targetUid)
        : [...current, targetUid];
      await updateVaultSettings({ closeCircleIds: next });
    },
    [myPrivateUser?.closeCircleIds, updateVaultSettings]
  );

  const saveMomentList = useCallback(
    async (list: MomentAudienceList) => {
      const current = myPrivateUser?.momentLists || [];
      const exists = current.some((l) => l.id === list.id);
      const next = exists
        ? current.map((l) => (l.id === list.id ? list : l))
        : [...current, list].slice(0, 20);
      await updateVaultSettings({ momentLists: next });
    },
    [myPrivateUser?.momentLists, updateVaultSettings]
  );

  const deleteMomentList = useCallback(
    async (listId: string) => {
      const current = myPrivateUser?.momentLists || [];
      const next = current.filter((l) => l.id !== listId);
      await updateVaultSettings({ momentLists: next });
    },
    [myPrivateUser?.momentLists, updateVaultSettings]
  );

  const muteMomentUser = useCallback(
    async (targetUid: string) => {
      const current = myPrivateUser?.mutedMomentUserIds || [];
      if (current.includes(targetUid)) return;
      await updateVaultSettings({ mutedMomentUserIds: [...current, targetUid] });
    },
    [myPrivateUser?.mutedMomentUserIds, updateVaultSettings]
  );

  const unmuteMomentUser = useCallback(
    async (targetUid: string) => {
      const current = myPrivateUser?.mutedMomentUserIds || [];
      await updateVaultSettings({
        mutedMomentUserIds: current.filter((id) => id !== targetUid),
      });
    },
    [myPrivateUser?.mutedMomentUserIds, updateVaultSettings]
  );

  const checkUsernameAvailability = useCallback(
    async (raw: string): Promise<UsernameCheckResult> => {
      const format = validateUsernameFormat(raw);
      const suggestions = buildUsernameSuggestions(format.normalized || raw);
      if (!format.ok) {
        return {
          ok: false,
          normalized: format.normalized,
          status:
            format.reason === 'This username is reserved.'
              ? 'reserved'
              : 'invalid',
          message: format.reason || 'Invalid username.',
          suggestions,
        };
      }

      const snap = await getDoc(doc(db, 'usernames', format.normalized));
      if (!snap.exists()) {
        return {
          ok: true,
          normalized: format.normalized,
          status: 'available',
          message: 'Available ✅',
          suggestions: [],
        };
      }

      const data = snap.data() as {
        uid?: string;
        freeAfterAt?: Timestamp;
      };
      const freeAfterMs = data.freeAfterAt?.toMillis?.() || 0;
      const isReleasedAndFree = Boolean(freeAfterMs && freeAfterMs <= Date.now());
      const isOwnedActiveByMe = data.uid === uid && !data.freeAfterAt;
      const isReleasedByMe = data.uid === uid && Boolean(data.freeAfterAt);

      if (isReleasedAndFree || isOwnedActiveByMe || isReleasedByMe) {
        return {
          ok: true,
          normalized: format.normalized,
          status: 'available',
          message: 'Available ✅',
          suggestions: [],
        };
      }

      return {
        ok: false,
        normalized: format.normalized,
        status: 'taken',
        message: 'Taken ❌',
        suggestions,
      };
    },
    [uid]
  );

  const completeOnboarding = useCallback(
    async ({
      username,
      photoURL,
      displayName,
      cipherAura,
    }: {
      username: string;
      photoURL: string;
      displayName?: string;
      cipherAura?: CipherAura;
    }) => {
      if (!uid) throw new Error('Not signed in.');
      const res = await checkUsernameAvailability(username);
      if (!res.ok) {
        throw new Error(res.message);
      }

      const normalized = res.normalized;
      const cleanPhoto = (photoURL || '').slice(0, 120000);
      const cleanDisplayName = (displayName?.trim() || `@${normalized}`).slice(
        0,
        80
      );
      const loginLocation = await resolveLoginLocation().catch(() =>
        getTimezoneFallbackLocation()
      );
      const batch = writeBatch(db);
      batch.set(doc(db, 'usernames', normalized), {
        uid,
        username: normalized,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users_public', uid), {
        username: normalized,
        usernameLower: normalized,
        displayName: cleanDisplayName,
        photoURL: cleanPhoto,
        dpPrivacy: myPublicUser?.dpPrivacy || 'everyone',
        ...(cipherAura ? { cipherAura } : {}),
        loginLocation,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [uid, checkUsernameAvailability, myPublicUser?.dpPrivacy]
  );

  const changeUsername = useCallback(
    async (newRaw: string) => {
      if (!uid || !myPublicUser) throw new Error('Profile not ready.');
      const remainingDays = getUsernameCooldownRemainingDays(
        myPublicUser.usernameChangedAtMs
      );
      if (remainingDays > 0) {
        throw new Error(
          `You can change again in ${remainingDays} ${
            remainingDays === 1 ? 'day' : 'days'
          }.`
        );
      }

      const nextLower = normalizeUsername(newRaw);
      if (nextLower === myPublicUser.usernameLower) {
        throw new Error('That is already your current @username.');
      }

      const res = await checkUsernameAvailability(nextLower);
      if (!res.ok) {
        throw new Error(res.message);
      }

      const nowMs = Date.now();
      const sevenDaysLater = Timestamp.fromMillis(
        nowMs + 7 * 24 * 60 * 60 * 1000
      );
      const batch = writeBatch(db);
      batch.set(doc(db, 'usernames', nextLower), {
        uid,
        username: nextLower,
        updatedAt: serverTimestamp(),
      });
      if (
        myPublicUser.usernameLower &&
        myPublicUser.usernameLower !== nextLower
      ) {
        batch.set(doc(db, 'usernames', myPublicUser.usernameLower), {
          uid,
          username: myPublicUser.usernameLower,
          releasedByUid: uid,
          freeAfterAt: sevenDaysLater,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users_public', uid), {
        username: nextLower,
        usernameLower: nextLower,
        displayName: `@${nextLower}`,
        usernameChangedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [uid, myPublicUser, checkUsernameAvailability]
  );

  const updateProfilePhoto = useCallback(
    async (photoURL: string) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          photoURL: (photoURL || '').slice(0, 120000),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
      }
    },
    [uid]
  );

  const updateDpPrivacy = useCallback(
    async (dpPrivacy: DpPrivacy) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          dpPrivacy,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
      }
    },
    [uid]
  );

  const updatePulsePrivacy = useCallback(
    async (pulsePrivacy: DpPrivacy) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          pulsePrivacy,
          ...(pulsePrivacy !== 'nobody' ? { lastSeen: serverTimestamp() } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
      }
    },
    [uid]
  );

  const updateCipherAura = useCallback(
    async (cipherAura: CipherAura) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users_public', uid), {
          cipherAura,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
      }
    },
    [uid]
  );

  const refreshLoginLocation = useCallback(async (): Promise<LoginLocationInfo | null> => {
    if (!uid) return null;
    const loc = await resolveLoginLocation(true);
    try {
      await updateDoc(doc(db, 'users_public', uid), {
        loginLocation: loc,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${uid}`);
    }
    return loc;
  }, [uid]);

  const upsertKnownUser = useCallback((user: PublicUser) => {
    if (!user?.uid) return;
    setKnownUsers((prev) => {
      const cur = prev[user.uid];
      const prevSeen = (cur?.lastSeen as { seconds?: number } | undefined)?.seconds;
      const nextSeen = (user.lastSeen as { seconds?: number } | undefined)?.seconds;
      if (
        cur &&
        cur.photoURL === user.photoURL &&
        cur.username === user.username &&
        cur.displayName === user.displayName &&
        cur.dpPrivacy === user.dpPrivacy &&
        cur.pulsePrivacy === user.pulsePrivacy &&
        cur.cipherAura === user.cipherAura &&
        cur.about === user.about &&
        cur.oneTimeDpEnabled === user.oneTimeDpEnabled &&
        cur.readReceiptsEnabled === user.readReceiptsEnabled &&
        cur.publicKeyJwk?.x === user.publicKeyJwk?.x &&
        prevSeen === nextSeen
      ) {
        return prev;
      }
      return { ...prev, [user.uid]: user };
    });
  }, []);

  const searchUsersByUsername = useCallback(
    async (rawQuery: string): Promise<PublicUser[]> => {
      if (isDecoyActive) return [];
      const clean = normalizeUsername(rawQuery);
      const blocked = new Set(myPrivateUser?.blockedUserIds || []);
      if (!clean) return [];

      const merged = new Map<string, PublicUser>();
      // Always search existing known contacts/peers + (for master admin) full directory
      const localPool = isMasterAdmin ? allUsers : Object.values(knownUsers);
      for (const u of localPool) {
        if (
          u.uid !== uid &&
          !blocked.has(u.uid) &&
          u.usernameLower &&
          u.usernameLower.includes(clean)
        ) {
          merged.set(u.uid, u);
        }
      }

      // Exact @username lookup via /usernames/{clean} with anti-scraping rate limit (12/min)
      if (!isMasterAdmin && clean.length >= 3 && /^[a-z0-9_.]{3,20}$/.test(clean)) {
        const now = Date.now();
        const windowStart = now - 60 * 1000;
        const recent = exactLookupTimestampsRef.current.filter(
          (t) => t > windowStart
        );
        if (recent.length >= 12) {
          const until = recent[0] + 60 * 1000;
          setLookupRateLimitedUntilMs(until);
          return Array.from(merged.values());
        }
        setLookupRateLimitedUntilMs(null);
        exactLookupTimestampsRef.current = [...recent, now];
      }

      if (clean.length >= 3 && /^[a-z0-9_.]{3,20}$/.test(clean)) {
        try {
          const claimSnap = await getDoc(doc(db, 'usernames', clean));
          if (claimSnap.exists()) {
            const claim = claimSnap.data() as {
              uid?: string;
              freeAfterAt?: Timestamp;
            };
            const isReleased = Boolean(claim.freeAfterAt);
            if (
              claim.uid &&
              !isReleased &&
              claim.uid !== uid &&
              !blocked.has(claim.uid)
            ) {
              const userSnap = await getDoc(doc(db, 'users_public', claim.uid));
              if (userSnap.exists()) {
                const found = userSnap.data() as PublicUser;
                merged.set(found.uid, found);
              }
            }
          }
        } catch {
          // Ignore lookup error
        }
      }

      // Prefix search across full directory ONLY permitted for Master Admin
      if (isMasterAdmin) {
        try {
          const q = query(
            collection(db, 'users_public'),
            where('usernameLower', '>=', clean),
            where('usernameLower', '<=', `${clean}\uf8ff`),
            limit(25)
          );
          const snap = await getDocs(q);
          snap.forEach((d) => {
            const u = d.data() as PublicUser;
            if (u.uid !== uid && !blocked.has(u.uid) && u.usernameLower) {
              merged.set(u.uid, u);
            }
          });
        } catch {
          // Fallback to cached allUsers directory
        }
      }

      return Array.from(merged.values());
    },
    [
      isDecoyActive,
      isMasterAdmin,
      allUsers,
      knownUsers,
      uid,
      myPrivateUser?.blockedUserIds,
    ]
  );

  const sendContactRequest = useCallback(
    async (peer: PublicUser) => {
      if (!uid || !myPublicUser?.username) return;
      const blocked = new Set(myPrivateUser?.blockedUserIds || []);
      if (blocked.has(peer.uid) || peer.uid === uid || !peer.username) return;

      const alreadyPending =
        contactRequestsOutgoing.some(
          (r) => r.toUid === peer.uid && r.status === 'pending'
        ) ||
        contactRequestsIncoming.some(
          (r) => r.fromUid === peer.uid && r.status === 'pending'
        );
      if (alreadyPending || acceptedContactIds.has(peer.uid)) return;

      const reqId = `cr_${uid.slice(0, 14)}_${peer.uid.slice(0, 14)}_${Date.now()}`;
      try {
        await setDoc(doc(db, 'contact_requests', reqId), {
          fromUid: uid,
          fromUsername: myPublicUser.username,
          fromName: `@${myPublicUser.username}`,
          fromPhoto: (myPublicUser.photoURL || '').slice(0, 120000),
          toUid: peer.uid,
          toUsername: peer.username,
          toName: `@${peer.username}`,
          toPhoto: (peer.photoURL || '').slice(0, 120000),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `contact_requests/${reqId}`
        );
      }
    },
    [
      uid,
      myPublicUser,
      myPrivateUser?.blockedUserIds,
      contactRequestsOutgoing,
      contactRequestsIncoming,
      acceptedContactIds,
    ]
  );

  const respondToContactRequest = useCallback(
    async (
      req: ContactRequest,
      action: 'accepted' | 'declined' | 'blocked'
    ) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'contact_requests', req.id), {
          status: action,
          updatedAt: serverTimestamp(),
        });
        if (action === 'blocked') {
          const otherUid = req.fromUid === uid ? req.toUid : req.fromUid;
          await blockUser(otherUid);
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `contact_requests/${req.id}`
        );
      }
    },
    [uid, blockUser]
  );

  const removeContact = useCallback(
    async (targetUid: string) => {
      const matching = [
        ...contactRequestsIncoming.filter(
          (r) => r.fromUid === targetUid && r.status === 'accepted'
        ),
        ...contactRequestsOutgoing.filter(
          (r) => r.toUid === targetUid && r.status === 'accepted'
        ),
      ];
      for (const req of matching) {
        await updateDoc(doc(db, 'contact_requests', req.id), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      }
    },
    [contactRequestsIncoming, contactRequestsOutgoing]
  );

  const renameSavedContact = useCallback(
    async (targetUid: string, nickname: string) => {
      if (!uid || !targetUid) return;
      const nextMap = { ...(myPrivateUser?.contactNicknames || {}) };
      const cleaned = nickname.trim().slice(0, 40);
      if (!cleaned) {
        delete nextMap[targetUid];
      } else {
        nextMap[targetUid] = cleaned;
      }
      await updateVaultSettings({ contactNicknames: nextMap });
    },
    [uid, myPrivateUser?.contactNicknames, updateVaultSettings]
  );

  const decoyGuestUser = useMemo<PublicUser | null>(() => {
    if (!isDecoyActive) return null;
    return {
      ...DECOY_GUEST_USER,
      uid: uid || DECOY_GUEST_USER.uid,
    };
  }, [isDecoyActive, uid]);

  const decoyChats = useMemo<ChatRoom[]>(() => {
    if (!isDecoyActive) return [];
    const guestUid = uid || DECOY_GUEST_USER.uid;
    return DECOY_CHATS.map((c) => ({
      ...c,
      createdBy: guestUid,
      participantIds: c.participantIds.map((p) =>
        p === 'decoy_guest' ? guestUid : p
      ),
      lastMessageSenderId:
        c.lastMessageSenderId === 'decoy_guest'
          ? guestUid
          : c.lastMessageSenderId,
    }));
  }, [isDecoyActive, uid]);

  const decoyUsersMap = useMemo<Record<string, PublicUser>>(() => {
    if (!isDecoyActive) return {};
    const map: Record<string, PublicUser> = { ...DECOY_USERS };
    if (decoyGuestUser) {
      map[decoyGuestUser.uid] = decoyGuestUser;
    }
    return map;
  }, [isDecoyActive, decoyGuestUser]);

  const emptySet = useMemo(() => new Set<string>(), []);

  const exposedMyPublicUser = isDecoyActive ? decoyGuestUser : myPublicUser;
  const exposedUsersMap = isDecoyActive ? decoyUsersMap : usersMap;
  const exposedAllUsers = useMemo(
    () => (isDecoyActive ? Object.values(DECOY_USERS) : allUsers),
    [isDecoyActive, allUsers]
  );
  const exposedChats = isDecoyActive ? decoyChats : chats;
  const exposedUnreadChatIds = isDecoyActive ? emptySet : unreadChatIds;
  const exposedIncomingRequests = isDecoyActive ? [] : incomingRequests;
  const exposedOutgoingRequests = isDecoyActive ? [] : outgoingRequests;
  const exposedContactRequestsIncoming = isDecoyActive
    ? []
    : contactRequestsIncoming;
  const exposedContactRequestsOutgoing = isDecoyActive
    ? []
    : contactRequestsOutgoing;
  const exposedAcceptedContactIds = isDecoyActive
    ? emptySet
    : acceptedContactIds;
  const exposedMoments = isDecoyActive ? [] : moments;
  const exposedCalls = isDecoyActive ? [] : calls;
  const exposedSosAlerts = isDecoyActive ? [] : sosAlerts;
  const hasVaultPin = Boolean(localVaultConfig.pinHash);
  const hasDecoyPin = Boolean(localVaultConfig.decoyPinHash);
  const sealedChatIds = useMemo(
    () => (isDecoyActive ? [] : localVaultConfig.sealedChatIds),
    [isDecoyActive, localVaultConfig.sealedChatIds]
  );
  const veilGuardMode: VeilGuardMode =
    myPrivateUser?.veilGuardMode || 'blur';
  const trustedContactUid = myPrivateUser?.trustedContactUid || '';
  const dailyTalkRequestsRemaining = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const recentCount = (myPrivateUser?.dailyTalkRequestTimestamps || []).filter(
      (t) => t > cutoff
    ).length;
    return Math.max(0, 5 - recentCount);
  }, [myPrivateUser?.dailyTalkRequestTimestamps]);

  const value = useMemo<CipherContextValue>(
    () => ({
      authReady,
      publicProfileLoaded,
      firebaseUser,
      isMasterAdmin: isDecoyActive ? false : isMasterAdmin,
      myPublicUser: exposedMyPublicUser,
      myPrivateUser,
      usersMap: exposedUsersMap,
      allUsers: exposedAllUsers,
      chats: exposedChats,
      unreadChatIds: exposedUnreadChatIds,
      incomingRequests: exposedIncomingRequests,
      outgoingRequests: exposedOutgoingRequests,
      contactRequestsIncoming: exposedContactRequestsIncoming,
      contactRequestsOutgoing: exposedContactRequestsOutgoing,
      acceptedContactIds: exposedAcceptedContactIds,
      moments: exposedMoments,
      myPrivateKey,
      myPublicKeyJwk,
      myFingerprint,
      biometricHardwareAvailable,
      faceHardwareAvailable,
      biometricInIframe,
      refreshBiometricCapabilities,
      theme,
      toggleTheme,
      themeJson,
      rawThemeJson,
      chatThemes,
      activeThemeChatId,
      setActiveThemeChatId,
      saveThemeJson,
      saveChatThemeOverride,
      isAppLocked,
      pinLockoutUntilMs,
      isDecoyActive,
      hasVaultPin,
      hasDecoyPin,
      sealedChatIds,
      enterDecoyMode,
      exitDecoyMode,
      setupDecoyPin,
      toggleDecoyVault,
      updatePanicShake,
      updateOneTimeDp,
      dpViewers,
      peerDpViewCounts,
      recordDpView,
      resetDpViews,
      saveCustomFontMap,
      updateHandwritingSettings,
      updateBubblePhysics,
      resetCipherLabsDefaults,
      pendingSealedChatId,
      sessionUnlockedSealedChats,
      activeOnceUnlockedChatId,
      hasVaultAuthConfigured,
      openSealedChatUnlock,
      cancelSealedChatUnlock,
      clearOnceUnlockedChat,
      unlockWithBiometric,
      unlockWithFace,
      unlockWithPin,
      lockVaultNow,
      updateVaultSettings,
      setupVaultPin,
      veilGuardMode,
      updateVeilGuardMode,
      trustedContactUid,
      updateTrustedContact,
      incomingSosAlerts: exposedSosAlerts,
      triggerCipherSos,
      dismissSosAlert,
      exportKeyBackup,
      restoreKeyBackup,
      lookupRateLimitedUntilMs,
      dailyTalkRequestsRemaining,
      isPeerKeyChanged,
      acceptPeerKeyChange,
      clearExpiredLastPreview,
      beginBiometricEnrollment,
      confirmAndEnableBiometric,
      forgetBiometric,
      beginFaceEnrollment,
      confirmAndEnableFaceUnlock,
      forgetFaceUnlock,
      toggleSealChat,
      isChatSealed,
      isChatUnlockedInSession,
      markChatRead,
      signInWithApple,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      unlinkAppleId,
      deleteAppleAccount,
      signOutUser,
      checkUsernameAvailability,
      completeOnboarding,
      changeUsername,
      updateProfilePhoto,
      updateDpPrivacy,
      updatePulsePrivacy,
      updateCipherAura,
      refreshLoginLocation,
      upsertKnownUser,
      searchUsersByUsername,
      sendContactRequest,
      respondToContactRequest,
      removeContact,
      renameSavedContact,
      getChatAesKey,
      encryptDirectRatchet,
      decryptDirectRatchet,
      startDirectChat,
      createGroupChat,
      leaveGroupChat,
      removeGroupMember,
      rotateGroupRoomKey,
      sendTalkRequest,
      respondToTalkRequest,
      toggleLoverMode,
      updateReadReceiptsSetting,
      updateAbout,
      markSafetyNumberVerified,
      blocksOutgoing,
      blocksIncoming,
      blockRequestsIncoming,
      blockRequestsOutgoing,
      getActiveBlockWith,
      sendBlockRequestMessage,
      respondToBlockRequest,
      blockUser,
      unblockUser,
      loverPairs,
      getLoverPairWith,
      sendLoverModeInvite,
      respondToLoverInvite,
      turnOffLoverMode,
      confirmLoverPairActive,
      saveLoverPrivateNote,
      calls: exposedCalls,
      activeCall: isDecoyActive ? null : activeCall,
      incomingCall: isDecoyActive ? null : incomingCall,
      startCall,
      switchCallProvider,
      acceptCall,
      declineCall,
      endCall,
      globalNotifications,
      getChatNotificationConfig,
      updateGlobalNotifications,
      updateChatNotification,
      cleanupExpiredGhostMessages,
      reportAndDeleteGhostMessage,
      toggleCloseCircle,
      saveMomentList,
      deleteMomentList,
      muteMomentUser,
      unmuteMomentUser,
      togglePinChat,
      toggleArchiveChat,
      toggleStarMessage,
      togglePinMessageInChat,
      forwardMessageToChat,
      saveTickStyle,
      previewChatTrigger,
      previewTickStyleInChat,
      latestOutgoingStatusByChatId,
      setChatLatestOutgoingStatus,
      isAnyModalOpen,
      registerModal,
    }),
    [
      authReady,
      publicProfileLoaded,
      firebaseUser,
      isDecoyActive,
      isMasterAdmin,
      exposedMyPublicUser,
      myPrivateUser,
      exposedUsersMap,
      exposedAllUsers,
      exposedChats,
      exposedUnreadChatIds,
      exposedIncomingRequests,
      exposedOutgoingRequests,
      exposedContactRequestsIncoming,
      exposedContactRequestsOutgoing,
      exposedAcceptedContactIds,
      exposedMoments,
      myPrivateKey,
      myPublicKeyJwk,
      myFingerprint,
      biometricHardwareAvailable,
      faceHardwareAvailable,
      biometricInIframe,
      refreshBiometricCapabilities,
      theme,
      toggleTheme,
      themeJson,
      rawThemeJson,
      chatThemes,
      activeThemeChatId,
      saveThemeJson,
      saveChatThemeOverride,
      isAppLocked,
      pinLockoutUntilMs,
      hasVaultPin,
      hasDecoyPin,
      sealedChatIds,
      enterDecoyMode,
      exitDecoyMode,
      setupDecoyPin,
      toggleDecoyVault,
      updatePanicShake,
      updateOneTimeDp,
      dpViewers,
      peerDpViewCounts,
      recordDpView,
      resetDpViews,
      saveCustomFontMap,
      updateHandwritingSettings,
      updateBubblePhysics,
      resetCipherLabsDefaults,
      pendingSealedChatId,
      sessionUnlockedSealedChats,
      activeOnceUnlockedChatId,
      hasVaultAuthConfigured,
      openSealedChatUnlock,
      cancelSealedChatUnlock,
      clearOnceUnlockedChat,
      unlockWithBiometric,
      unlockWithFace,
      unlockWithPin,
      lockVaultNow,
      updateVaultSettings,
      setupVaultPin,
      veilGuardMode,
      updateVeilGuardMode,
      trustedContactUid,
      updateTrustedContact,
      exposedSosAlerts,
      triggerCipherSos,
      dismissSosAlert,
      exportKeyBackup,
      restoreKeyBackup,
      lookupRateLimitedUntilMs,
      dailyTalkRequestsRemaining,
      isPeerKeyChanged,
      acceptPeerKeyChange,
      clearExpiredLastPreview,
      beginBiometricEnrollment,
      confirmAndEnableBiometric,
      forgetBiometric,
      beginFaceEnrollment,
      confirmAndEnableFaceUnlock,
      forgetFaceUnlock,
      toggleSealChat,
      isChatSealed,
      isChatUnlockedInSession,
      markChatRead,
      signInWithApple,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      unlinkAppleId,
      deleteAppleAccount,
      signOutUser,
      checkUsernameAvailability,
      completeOnboarding,
      changeUsername,
      updateProfilePhoto,
      updateDpPrivacy,
      updatePulsePrivacy,
      updateCipherAura,
      refreshLoginLocation,
      upsertKnownUser,
      searchUsersByUsername,
      sendContactRequest,
      respondToContactRequest,
      removeContact,
      renameSavedContact,
      getChatAesKey,
      encryptDirectRatchet,
      decryptDirectRatchet,
      startDirectChat,
      createGroupChat,
      leaveGroupChat,
      removeGroupMember,
      rotateGroupRoomKey,
      sendTalkRequest,
      respondToTalkRequest,
      toggleLoverMode,
      updateReadReceiptsSetting,
      updateAbout,
      markSafetyNumberVerified,
      blocksOutgoing,
      blocksIncoming,
      blockRequestsIncoming,
      blockRequestsOutgoing,
      getActiveBlockWith,
      sendBlockRequestMessage,
      respondToBlockRequest,
      blockUser,
      unblockUser,
      loverPairs,
      getLoverPairWith,
      sendLoverModeInvite,
      respondToLoverInvite,
      turnOffLoverMode,
      confirmLoverPairActive,
      saveLoverPrivateNote,
      exposedCalls,
      activeCall,
      incomingCall,
      startCall,
      switchCallProvider,
      acceptCall,
      declineCall,
      endCall,
      globalNotifications,
      getChatNotificationConfig,
      updateGlobalNotifications,
      updateChatNotification,
      cleanupExpiredGhostMessages,
      reportAndDeleteGhostMessage,
      toggleCloseCircle,
      saveMomentList,
      deleteMomentList,
      muteMomentUser,
      unmuteMomentUser,
      togglePinChat,
      toggleArchiveChat,
      toggleStarMessage,
      togglePinMessageInChat,
      forwardMessageToChat,
      saveTickStyle,
      previewChatTrigger,
      previewTickStyleInChat,
      latestOutgoingStatusByChatId,
      setChatLatestOutgoingStatus,
      isAnyModalOpen,
      registerModal,
    ]
  );

  return (
    <CipherContext.Provider value={value}>{children}</CipherContext.Provider>
  );
};

export function useCipher() {
  const ctx = useContext(CipherContext);
  if (!ctx) throw new Error('useCipher must be used within CipherProvider');
  return ctx;
}

export function useRegisterModal(isOpen: boolean) {
  const { registerModal } = useCipher();
  useEffect(() => {
    if (isOpen) {
      registerModal(true);
      return () => {
        registerModal(false);
      };
    }
  }, [isOpen, registerModal]);
}
