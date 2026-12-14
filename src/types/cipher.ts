export type AppLockTimeout = 'immediate' | '1m' | '5m' | 'background';
export type SealedAuthFrequency = 'every_time' | 'once_per_session';
export type BottomTab = 'chats' | 'signals' | 'moments' | 'contacts' | 'settings';
export type ChatFilter =
  | 'all'
  | 'unread'
  | 'groups'
  | 'requests'
  | 'sealed'
  | 'archived';

export interface MomentAudienceList {
  id: string;
  name: string;
  memberIds: string[];
}

export type DpPrivacy = 'everyone' | 'contacts' | 'nobody';
export type AuthProviderId = 'email' | 'google' | 'apple';

export type ThemeFontFamily =
  | 'Inter'
  | 'Quicksand'
  | 'JetBrains Mono'
  | 'Playfair Display'
  | 'Caveat'
  | 'Patrick Hand'
  | 'Poppins';

export type BubblePhysicsType = 'off' | 'bounce' | 'wobble' | 'float' | 'shake' | 'pop';

export type WallpaperType = 'color' | 'gradient' | 'image' | 'video';
export type BubbleShape = 'rounded' | 'tail' | 'square' | 'pill';
export type HeaderStyle = 'glass' | 'solid' | 'transparent';
export type HomeListStyle = 'list' | 'cards' | 'compact';
export type HomeDpShape = 'circle' | 'square' | 'hide';
export type NavStyle = 'pill' | 'full' | 'minimal';
export type CallBgType = 'color' | 'gradient' | 'image' | 'blurred_dp';
export type CallAvatarSize = 'small' | 'medium' | 'large';
export type CallButtonStyle = 'round' | 'pill';
export type CallRingtone = 'soft' | 'classic' | 'melody' | 'silent';
export type CallTimerSize = 'large' | 'small';
export type MyVideoPosition = 'top_right' | 'bottom_right' | 'full';

export interface ChatThemeConfig {
  wallpaper_type: WallpaperType;
  wallpaper_value: string;
  my_bubble_color: string;
  my_bubble_text: string;
  other_bubble_color: string;
  other_bubble_text: string;
  bubble_shape: BubbleShape;
  bubble_opacity: number;
  show_dp_in_chat: boolean;
  show_time: boolean;
  header_style: HeaderStyle;
  swipe_to_reply?: boolean;
}

export interface HomeThemeConfig {
  wallpaper_type: 'color' | 'gradient' | 'image';
  wallpaper_value: string;
  list_style: HomeListStyle;
  dp_shape: HomeDpShape;
  show_preview: boolean;
  show_time: boolean;
  unread_badge_color: string;
  header_color: string;
  nav_style: NavStyle;
  nav_color: string;
  active_tab_color: string;
  inactive_tab_color: string;
}

export interface CallThemeConfig {
  background_type: CallBgType;
  background_value: string;
  avatar_size: CallAvatarSize;
  avatar_shape: 'circle' | 'square';
  button_style: CallButtonStyle;
  accept_color: string;
  decline_color: string;
  ringtone: CallRingtone;
  vibrate: boolean;
  timer_size: CallTimerSize;
  my_video_position: MyVideoPosition;
}

export type TickDesignId =
  | 'classic_double'
  | 'minimal'
  | 'neon_green'
  | 'liquid_glass'
  | 'double_circle'
  | 'diamond'
  | 'heart'
  | 'star'
  | 'floral'
  | 'sparkle'
  | 'wing'
  | 'chrome'
  | 'golden'
  | 'holographic'
  | 'pixel'
  | 'cyber'
  | 'flame'
  | 'moon'
  | 'crystal'
  | 'custom';

export type TickPresetThemeId =
  | 'emerald'
  | 'ocean_blue'
  | 'royal_purple'
  | 'rose_pink'
  | 'champagne_gold'
  | 'monochrome'
  | 'amoled'
  | 'liquid_glass';

export type TickAnimationStyle =
  | 'none'
  | 'pulse'
  | 'bounce'
  | 'shimmer'
  | 'glow';

export type TickSizeOption = 'sm' | 'md' | 'lg';

export type TickCustomShape =
  | 'check'
  | 'rounded'
  | 'sharp'
  | 'circle'
  | 'diamond'
  | 'heart'
  | 'star'
  | 'crystal';

export interface CustomTickConfig {
  shape: TickCustomShape;
  useGradient: boolean;
  gradientAngle: number;
  strokeWidth: number;
}

export interface CustomTickPreset {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  deliveredColor: string;
  readColor: string;
  lightModeColor: string;
  darkModeColor: string;
  size: TickSizeOption;
  animation: TickAnimationStyle;
  glowIntensity: number;
  opacity: number;
  customConfig: CustomTickConfig;
  createdAtMs: number;
}

export interface TickStyleConfig {
  version: 1;
  designId: TickDesignId;
  presetThemeId?: TickPresetThemeId;
  primaryColor: string;
  secondaryColor: string;
  deliveredColor: string;
  readColor: string;
  lightModeColor: string;
  darkModeColor: string;
  size: TickSizeOption;
  animation: TickAnimationStyle;
  glowIntensity: number; // 0 to 100
  opacity: number; // 0.4 to 1
  customConfig: CustomTickConfig;
  savedCustomPresets?: CustomTickPreset[];
}

export interface ThemeJson {
  preset_id?: string;
  font_family: ThemeFontFamily;
  font_size: number;
  accent_color: string;
  text_color: string;
  sub_text_color: string;
  chat: ChatThemeConfig;
  home: HomeThemeConfig;
  call: CallThemeConfig;
  tick_style?: TickStyleConfig;
}

export type NotificationSoundId =
  | 'crystal'
  | 'pulse'
  | 'aurora'
  | 'chime'
  | 'soft_drop';

export type NotificationMode = 'all' | 'mentions' | 'mute';
export type NotificationPopupStyle = 'banner' | 'minimal' | 'silent';

export interface ChatNotificationConfig {
  mode: NotificationMode;
  sound: NotificationSoundId;
  vibrate: boolean;
  popupStyle: NotificationPopupStyle;
}

export interface GlobalNotificationConfig {
  enabled: boolean;
  showPreview: boolean;
  quietHoursEnabled: boolean;
  quietStart: string; // e.g. '22:00'
  quietEnd: string;   // e.g. '07:00'
}

export type CipherAura = 'male' | 'female';

export interface LoginLocationInfo {
  label: string;
  city?: string;
  region?: string;
  country?: string;
  timezone?: string;
  capturedAtMs: number;
}

export interface PublicUser {
  uid: string;
  username?: string;
  usernameLower?: string;
  usernameChangedAtMs?: number;
  dpPrivacy?: DpPrivacy;
  pulsePrivacy?: DpPrivacy;
  cipherAura?: CipherAura;
  loginLocation?: LoginLocationInfo;
  displayName: string;
  photoURL?: string;
  about?: string;
  publicKeyJwk?: JsonWebKey;
  keyFingerprint?: string;
  readReceiptsEnabled: boolean;
  oneTimeDpEnabled?: boolean;
  backupPhotoUrl?: string;
  createdAtMs?: number;
  lastSeen?: unknown;
  updatedAt?: unknown;
}

export interface ContactRequest {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromName: string;
  fromPhoto?: string;
  toUid: string;
  toUsername: string;
  toName: string;
  toPhoto?: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StarredMessageItem {
  chatId: string;
  messageId: string;
  snippet: string;
  savedAtMs: number;
}

export interface PrivateUser {
  uid: string;
  email?: string;
  apple_id?: string | null;
  auth_provider?: AuthProviderId;
  appleCredentialToken?: string;
  appLockEnabled: boolean;
  appLockTimeout: AppLockTimeout;
  sealedAuthFrequency: SealedAuthFrequency;
  biometricEnabled: boolean;
  webAuthnCredentialId?: string;
  webAuthnPublicKey?: string;
  faceUnlockEnabled?: boolean;
  faceWebAuthnCredentialId?: string;
  faceWebAuthnPublicKey?: string;
  pinHash?: string;
  pinSalt?: string;
  sealedChatIds?: string[];
  pinnedChatIds?: string[];
  archivedChatIds?: string[];
  starredMessages?: StarredMessageItem[];
  closeCircleIds?: string[];
  momentLists?: MomentAudienceList[];
  mutedMomentUserIds?: string[];
  blockedUserIds?: string[];
  contactNicknames?: Record<string, string>;
  verifiedSafetyNumbers?: Record<string, string>;
  privacyVeilEnabled?: boolean;
  decoyPinHash?: string;
  decoyEnabled?: boolean;
  panicShakeEnabled?: boolean;
  panicShakeSensitivity?: 'low' | 'medium' | 'high';
  oneTimeDpEnabled?: boolean;
  backupPhotoUrl?: string;
  dpViews?: Record<string, number>; // ownerUid_viewerUid -> count
  userFonts?: Record<string, string>; // char -> transparent png/svg dataUrl
  useHandwritingForMyMessages?: boolean;
  bubblePhysics?: BubblePhysicsType;
  bubblePhysicsScope?: 'global' | 'chat';
  chatBubblePhysics?: Record<string, BubblePhysicsType>;
  floatingPanicButtonEnabled?: boolean;
  metadataShieldEnabled?: boolean;
  ephemeralClipboardEnabled?: boolean;
  intruderCamouflageEnabled?: boolean;
  quantumOnionRelayEnabled?: boolean;
  veilGuardMode?: 'off' | 'blur' | 'block';
  trustedContactUid?: string;
  dailyTalkRequestTimestamps?: number[];
  knownKeyFingerprints?: Record<string, string>;
  themePreference?: 'dark' | 'light';
  themeJson?: ThemeJson;
  chatThemes?: Record<string, Partial<ChatThemeConfig>>;
  notificationSettings?: GlobalNotificationConfig;
  chatNotifications?: Record<string, ChatNotificationConfig>;
  loverPrivateNotes?: Record<string, string[]>;
  updatedAt?: unknown;
}

export interface TalkRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhoto?: string;
  fromLocation?: string;
  toUid: string;
  toName: string;
  toPhoto?: string;
  introNote?: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  chatId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlockRecord {
  id: string;
  blocker_id: string;
  blocked_id: string;
  allow_requests: boolean;
  active: boolean;
  request_count: number;
  last_request_at_ms?: number;
  is_lover_cooldown?: boolean;
  auto_unblock_at_ms?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlockRequest {
  id: string;
  blocker_id: string;
  blocked_id: string;
  block_id: string;
  fromUsername?: string;
  fromPhoto?: string;
  message: string;
  request_number: number; // 1..5
  status: 'pending' | 'read' | 'unblocked';
  created_at_ms: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LoverPair {
  id: string;
  user1_id: string;
  user2_id: string;
  participantIds: string[];
  initiator_id: string;
  status: 'pending' | 'active' | 'disabled';
  disabled_by_user_id?: string;
  mood?: string;
  last_confirmed_at_ms: number;
  unblock_timestamps_ms?: number[];
  paused_needs_confirm?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CallType = 'voice' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed' | 'busy';
export type CallProvider = 'webrtc' | 'secure_room';

export interface CallSession {
  id: string;
  chatId: string;
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  callType: CallType;
  isGroup: boolean;
  participantIds: string[];
  activeParticipantIds: string[];
  status: CallStatus;
  declineNote?: string;
  callProvider?: CallProvider;
  roomUrl?: string;
  durationSec?: number;
  startedAtMs?: number;
  endedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CallSignalDoc {
  id: string;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice' | 'mute_state';
  payloadJson: string;
  createdAt?: unknown;
}

export interface ChatRoom {
  id: string;
  type: 'direct' | 'group';
  title?: string;
  avatarUrl?: string;
  createdBy: string;
  participantIds: string[];
  disappearingDurationSec: 0 | 86400 | 604800 | 7776000;
  loverMode: boolean;
  loverModeBy?: string;
  loverModeMood?: string;
  pinnedMessageId?: string;
  pinnedMessagePreview?: string;
  frozenBy?: string;
  frozenAtMs?: number;
  roomKeyEpoch?: number;
  lastMessagePreviewCipher?: string;
  lastMessageIv?: string;
  lastMessageSenderId?: string;
  lastMessageVanished?: boolean;
  lastMessageAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}


export interface ChatMember {
  uid: string;
  role: 'admin' | 'member';
  encryptedRoomKey?: string;
  roomKeyIv?: string;
  keySenderPublicJwk?: JsonWebKey;
  roomKeyEpoch?: number;
  unreadCount: number;
  lastReadAt?: unknown;
  joinedAt?: unknown;
}

export interface MomentReplyContext {
  momentId: string;
  momentAuthorName: string;
  momentPreviewText: string;
}

export type GhostMode = 'once_seen' | 'unseen_3h' | 'no_reply';

export interface EncryptedMessageDoc {
  id: string;
  senderId: string;
  kind: 'text' | 'image' | 'voice' | 'system' | 'moment_reply' | 'call';
  ciphertext: string;
  iv: string;
  originalCiphertext?: string;
  originalIv?: string;
  editedAt?: unknown;
  vanishedForAll: boolean;
  vanishedAt?: unknown;
  vanishedFor?: string[];
  deliveredBy?: string[];
  deliveredReceipts?: Record<string, number>;
  readBy?: string[];
  seenReceipts?: Record<string, number>;
  replyToId?: string;
  momentReplyContext?: MomentReplyContext;
  reactions?: Record<string, string>;
  durationMs?: number;
  expiresAtMs?: number;
  expiresAt?: unknown; // Firestore Timestamp for TTL auto-deletion policy
  ratchetVersion?: number;
  ratchetHeader?: {
    dhPub: JsonWebKey;
    targetDhPub: JsonWebKey;
    pn: number;
    n: number;
  };
  unlockAtMs?: number;
  peekOnce?: boolean;
  whisperMask?: boolean;
  // Ghost Message fields
  is_ghost?: boolean;
  ghost_mode?: GhostMode;
  ghost_expires_at?: number;
  ghost_revealed_at?: number;
  ghost_reply_timeout?: 3600000 | 10800000 | 43200000;
  // Call History metadata
  callMeta?: {
    callType: CallType;
    durationSec: number;
    outcome: 'Answered' | 'Missed' | 'Declined' | 'Busy';
  };
  /** Client-only snapshot metadata flag (never persisted to Firestore) */
  isPendingWrite?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DecryptedPayload {
  text?: string;
  mediaDataUrl?: string;
  waveform?: number[];
}

export interface DecryptedMessage extends EncryptedMessageDoc {
  decryptedText?: string;
  decryptedMediaUrl?: string;
  decryptedWaveform?: number[];
  decryptionFailed?: boolean;
}

export interface MomentSticker {
  id: string;
  label: string;
  glyph: string;
  x: number;
  y: number;
}

export type MomentAudienceMode =
  | 'all'
  | 'except'
  | 'lists'
  | 'close_circle'
  | 'only';

export interface MomentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  kind: 'photo' | 'video' | 'text';
  mediaDataUrl?: string;
  textContent?: string;
  bgGradient?: string;
  caption?: string;
  sticker?: MomentSticker;
  audience: MomentAudienceMode;
  visibleToIds: string[];
  blockedViewerIds?: string[];
  viewedBy?: Record<string, number>;
  viewerIds?: string[];
  likedBy?: Record<string, number>;
  likeIds?: string[];
  expiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GhostReportRecord {
  id: string;
  chatId: string;
  messageId: string;
  reporterUid: string;
  reportedUid: string;
  encryptedSnapshot: string;
  iv: string;
  reason: string;
  expiresAtMs: number;
  expiresAt?: unknown;
  createdAt?: unknown;
}

export interface SafetyReportRecord {
  id: string;
  chatId: string;
  reporterUid: string;
  reportedUid: string;
  encryptedEvidence: string;
  iv: string;
  reason: string;
  evidenceCount: number;
  expiresAtMs: number;
  expiresAt?: unknown;
  createdAt?: unknown;
}

export interface SosAlertRecord {
  id: string;
  fromUid: string;
  fromHandle: string;
  toUid: string;
  chatId: string;
  offenderUid: string;
  offenderHandle?: string;
  dismissed?: boolean;
  expiresAt?: unknown;
  createdAtMs: number;
  createdAt?: unknown;
}
