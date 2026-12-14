import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  ChevronLeft,
  Fingerprint,
  ScanFace,
  Lock,
  KeyRound,
  Moon,
  Sun,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  Ban,
  Pencil,
  Camera,
  Image as ImageIcon,
  Sparkles,
  Trash2,
  Check,
  X,
  UserCheck,
  Palette,
  Bell,
  Heart,
  ShieldAlert,
  Link2Off,
  Reply,
  Star,
  Radio,
  Download,
  FlaskConical,
  Upload,
  Droplets,
} from 'lucide-react';
import {
  PendingBiometricEnrollment,
  useCipher,
  useRegisterModal,
  UsernameCheckResult,
} from '../context/CipherContext';
import {
  PassphraseKeyBackupBundle,
  VAULT_PIN_MAX_LENGTH,
  VAULT_PIN_MIN_LENGTH,
} from '../lib/crypto';
import { VeilGuardMode } from '../lib/safetyMedia';
import { requestNotificationPermission } from '../lib/notifications';
import {
  isLiquidAcousticsEnabled,
  playWaterDropAcoustic,
  setLiquidAcousticsEnabled,
} from '../lib/sound';
import { formatHandle, getUsernameCooldownRemainingDays, sanitizeUsernameInput } from '../lib/usernames';
import { MessageStatusTicks } from './MessageStatusTicks';

const MySpaceStudio = lazy(() =>
  import('./MySpaceStudio').then((m) => ({ default: m.MySpaceStudio }))
);
const CipherLabsSheet = lazy(() =>
  import('./CipherLabsSheet').then((m) => ({ default: m.CipherLabsSheet }))
);
const DevicePermissionsModal = lazy(() =>
  import('./DevicePermissionsModal').then((m) => ({
    default: m.DevicePermissionsModal,
  }))
);
import {
  AppLockTimeout,
  DpPrivacy,
  SealedAuthFrequency,
} from '../types/cipher';
import { compressAvatarFile } from '../lib/media';
import {
  Avatar,
  CIPHER_PRESET_AVATARS,
  PresetAvatarArtwork,
} from './Avatar';
import { WaterDropSegmented } from './WaterDropSegmented';
import { WaterDropToggle } from './WaterDropToggle';

const DP_PRIVACY_OPTIONS: { id: DpPrivacy; label: string }[] = [
  { id: 'everyone', label: 'Everyone' },
  { id: 'contacts', label: 'Contacts Only' },
  { id: 'nobody', label: 'Nobody' },
];

const PULSE_PRIVACY_OPTIONS: { id: DpPrivacy; label: string }[] = [
  { id: 'everyone', label: 'Everyone' },
  { id: 'contacts', label: 'Circles Only' },
  { id: 'nobody', label: 'Cloaked' },
];

export const SettingsTab: React.FC<{
  onOpenChat?: (chatId: string) => void;
  onOpenGuide?: () => void;
}> = ({ onOpenChat, onOpenGuide }) => {
  const {
    firebaseUser,
    myPublicUser,
    myPrivateUser,
    myFingerprint,
    usersMap,
    chats,
    acceptedContactIds,
    theme,
    toggleTheme,
    themeJson,
    rawThemeJson,
    saveThemeJson,
    hasVaultPin,
    sealedChatIds,
    biometricHardwareAvailable,
    faceHardwareAvailable,
    biometricInIframe,
    refreshBiometricCapabilities,
    updateVaultSettings,
    setupVaultPin,
    beginBiometricEnrollment,
    confirmAndEnableBiometric,
    forgetBiometric,
    beginFaceEnrollment,
    confirmAndEnableFaceUnlock,
    forgetFaceUnlock,
    lockVaultNow,
    updateReadReceiptsSetting,
    veilGuardMode,
    updateVeilGuardMode,
    trustedContactUid,
    updateTrustedContact,
    exportKeyBackup,
    restoreKeyBackup,
    updateAbout,
    checkUsernameAvailability,
    changeUsername,
    updateProfilePhoto,
    updateDpPrivacy,
    updatePulsePrivacy,
    unblockUser,
    toggleStarMessage,
    loverPairs,
    turnOffLoverMode,
    confirmLoverPairActive,
    globalNotifications,
    updateGlobalNotifications,
    unlinkAppleId,
    deleteAppleAccount,
    signOutUser,
    isDecoyActive,
    exitDecoyMode,
  } = useCipher();

  const uid = firebaseUser?.uid || '';
  const [section, setSection] = useState<
    'main' | 'vault_lock' | 'lover_mode' | 'notifications'
  >('main');
  const [showMySpace, setShowMySpace] = useState(false);
  const [showCipherLabs, setShowCipherLabs] = useState(false);
  const [showStarredModal, setShowStarredModal] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [aboutDraft, setAboutDraft] = useState(myPublicUser?.about || '');
  const [aboutDirty, setAboutDirty] = useState(false);
  const [aboutSaved, setAboutSaved] = useState(false);

  // Account management state (Unlink Apple ID / Delete Apple Account)
  const [showUnlinkModal, setShowUnlinkModal] = useState(false);
  const [unlinkPassword, setUnlinkPassword] = useState('');
  const [unlinkConfirm, setUnlinkConfirm] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);

  // Sync aboutDraft when myPublicUser finishes loading
  useEffect(() => {
    if (!aboutDirty && myPublicUser?.about !== undefined) {
      setAboutDraft(myPublicUser.about);
    }
  }, [myPublicUser?.about, aboutDirty]);

  // Edit Profile (Username & DP) Modal State
  const [showEditProfile, setShowEditProfile] = useState(false);

  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [liquidAcoustics, setLiquidAcoustics] = useState<boolean>(() =>
    isLiquidAcousticsEnabled()
  );

  useRegisterModal(
    Boolean(
      showMySpace ||
        showCipherLabs ||
        showStarredModal ||
        showUnlinkModal ||
        showDeleteAccountModal ||
        showEditProfile ||
        showPermissionsModal
    )
  );
  const [usernameDraft, setUsernameDraft] = useState('');
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameCheck, setUsernameCheck] =
    useState<UsernameCheckResult | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');

  // Edit DP controls inside Edit Profile Modal
  const [dpSubMode, setDpSubMode] = useState<'none' | 'camera' | 'avatars'>(
    'none'
  );
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [vaultMessage, setVaultMessage] = useState('');
  const [pendingBio, setPendingBio] =
    useState<PendingBiometricEnrollment | null>(null);
  const [pendingEnableAppLock, setPendingEnableAppLock] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [pendingFace, setPendingFace] =
    useState<PendingBiometricEnrollment | null>(null);
  const [faceBusy, setFaceBusy] = useState(false);
  const [bioIframeBlocked, setBioIframeBlocked] = useState(false);

  // Passphrase-wrapped Key Backup state
  const [backupPass, setBackupPass] = useState('');
  const [backupBundleJson, setBackupBundleJson] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const [backupError, setBackupError] = useState('');
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (section === 'vault_lock') {
      refreshBiometricCapabilities();
    }
  }, [section, refreshBiometricCapabilities]);

  const appLockEnabled = Boolean(myPrivateUser?.appLockEnabled);
  const hasPin = hasVaultPin;
  const biometricEnabled = Boolean(
    myPrivateUser?.biometricEnabled &&
      myPrivateUser?.webAuthnCredentialId &&
      !myPrivateUser.webAuthnCredentialId.startsWith('device_touch_')
  );
  const faceUnlockEnabled = Boolean(
    myPrivateUser?.faceUnlockEnabled &&
      myPrivateUser?.faceWebAuthnCredentialId &&
      !myPrivateUser.faceWebAuthnCredentialId.startsWith('device_touch_')
  );
  const hasLegacySimulatedBio = Boolean(
    myPrivateUser?.biometricEnabled &&
      myPrivateUser?.webAuthnCredentialId?.startsWith('device_touch_')
  );
  const readReceiptsEnabled = myPublicUser?.readReceiptsEnabled !== false;
  const privacyVeilEnabled = Boolean(myPrivateUser?.privacyVeilEnabled);
  const metadataShieldEnabled = Boolean(myPrivateUser?.metadataShieldEnabled);
  const ephemeralClipboardEnabled = Boolean(myPrivateUser?.ephemeralClipboardEnabled);
  const intruderCamouflageEnabled = Boolean(myPrivateUser?.intruderCamouflageEnabled);
  const quantumOnionRelayEnabled = Boolean(myPrivateUser?.quantumOnionRelayEnabled);
  const blockedIds = myPrivateUser?.blockedUserIds || [];

  useEffect(() => {
    if (isDecoyActive && section === 'vault_lock') {
      setSection('main');
    }
  }, [isDecoyActive, section]);
  const dpPrivacy: DpPrivacy = myPublicUser?.dpPrivacy || 'everyone';
  const pulsePrivacy: DpPrivacy = myPublicUser?.pulsePrivacy || 'everyone';

  const cooldownDays = getUsernameCooldownRemainingDays(
    myPublicUser?.usernameChangedAtMs
  );

  // Live check when typing new username in Edit modal
  useEffect(() => {
    if (!showEditProfile || cooldownDays > 0) return;
    const clean = sanitizeUsernameInput(usernameDraft);
    if (!clean || clean === myPublicUser?.usernameLower) {
      setUsernameCheck(null);
      setCheckingUsername(false);
      return;
    }
    let cancelled = false;
    setCheckingUsername(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(clean);
        if (!cancelled) setUsernameCheck(res);
      } finally {
        if (!cancelled) setCheckingUsername(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    showEditProfile,
    cooldownDays,
    usernameDraft,
    myPublicUser?.usernameLower,
    checkUsernameAvailability,
  ]);

  // Camera stream lifecycle for Edit DP
  const stopCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
  };

  useEffect(() => {
    if (!showEditProfile || dpSubMode !== 'camera') {
      stopCamera();
      return;
    }
    let cancelled = false;
    setProfileError('');
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        setProfileError(
          'Camera unavailable here. Choose Gallery or an Avatar instead.'
        );
        setDpSubMode('none');
      });
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [showEditProfile, dpSubMode]);

  const openProfileEditor = () => {
    setUsernameDraft(myPublicUser?.username || '');
    setUsernameCheck(null);
    setProfileNotice('');
    setProfileError('');
    setDpSubMode('none');
    setShowEditProfile(true);
  };

  const handleSaveUsername = async () => {
    if (cooldownDays > 0) return;
    setProfileError('');
    setProfileNotice('');
    setSavingUsername(true);
    try {
      await changeUsername(usernameDraft);
      setProfileNotice(
        'Username updated across all chats. Old handle releases after 7 days.'
      );
      setUsernameCheck(null);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to update username.'
      );
    } finally {
      setSavingUsername(false);
    }
  };

  const handleCaptureCamera = async () => {
    const video = cameraVideoRef.current;
    if (!video) return;
    const vw = video.videoWidth || 480;
    const vh = video.videoHeight || 480;
    const side = Math.min(vw, vh);
    const sx = Math.max(0, Math.floor((vw - side) / 2));
    const sy = Math.max(0, Math.floor((vh - side) / 2));

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, side, side, 0, 0, 240, 240);
    await updateProfilePhoto(canvas.toDataURL('image/jpeg', 0.78));
    stopCamera();
    setDpSubMode('none');
    setProfileNotice('Profile photo updated.');
  };

  const handleGalleryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError('');
    try {
      const compressed = await compressAvatarFile(file);
      await updateProfilePhoto(compressed);
      setDpSubMode('none');
      setProfileNotice('Profile photo updated.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not update profile photo.'
      );
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultMessage('');
    if (
      !/^\d+$/.test(pinInput) ||
      pinInput.length < VAULT_PIN_MIN_LENGTH ||
      pinInput.length > VAULT_PIN_MAX_LENGTH
    ) {
      setVaultMessage(
        `Enter ${VAULT_PIN_MIN_LENGTH} to ${VAULT_PIN_MAX_LENGTH} numeric digits.`
      );
      return;
    }
    if (pinInput !== pinConfirm) {
      setVaultMessage('PINs do not match.');
      return;
    }
    try {
      await setupVaultPin(pinInput);
      setPinInput('');
      setPinConfirm('');
      setVaultMessage(
        'Local scrypt Vault PIN saved strictly on this device (never uploaded).'
      );
    } catch (err) {
      setVaultMessage(
        err instanceof Error ? err.message : 'Unable to save Vault PIN.'
      );
    }
  };

  const handleSetupBiometric = async (enableAppLockToo = false) => {
    setVaultMessage('');
    setBioIframeBlocked(false);
    setBioBusy(true);
    try {
      const res = await beginBiometricEnrollment();
      if (res.ok && res.pending) {
        setPendingBio(res.pending);
        setPendingEnableAppLock(enableAppLockToo);
        setVaultMessage(
          'Fingerprint captured on your device sensor. Confirm your fingerprint below to verify a match and enable biometric lock.'
        );
      } else {
        setPendingBio(null);
        setPendingEnableAppLock(false);
        if (res.blockedByIframe) setBioIframeBlocked(true);
        setVaultMessage(
          res.message ||
            'Hardware fingerprint sensor unavailable here. Set a 6–12 digit Vault PIN instead.'
        );
      }
    } finally {
      setBioBusy(false);
    }
  };

  const handleConfirmBiometric = async () => {
    if (!pendingBio) return;
    setVaultMessage('');
    setBioIframeBlocked(false);
    setBioBusy(true);
    try {
      const shouldEnableAppLock =
        pendingEnableAppLock ||
        (!appLockEnabled && !hasPin && !biometricEnabled && !faceUnlockEnabled);
      const res = await confirmAndEnableBiometric(pendingBio, {
        enableAppLock: shouldEnableAppLock,
      });
      if (res.ok) {
        setVaultMessage(
          shouldEnableAppLock
            ? 'Fingerprint matched! Level 1 App Lock and Biometric Unlock are now enabled.'
            : 'Fingerprint matched and hardware biometric lock is now enabled on this device.'
        );
        setPendingBio(null);
        setPendingEnableAppLock(false);
      } else {
        if (res.blockedByIframe) setBioIframeBlocked(true);
        setVaultMessage(
          res.message ||
            'Fingerprint did not match your enrolled credential. Biometric lock remains disabled.'
        );
      }
    } catch (err) {
      setVaultMessage(
        err instanceof Error
          ? err.message
          : 'Could not verify fingerprint. Biometric lock remains disabled.'
      );
    } finally {
      setBioBusy(false);
    }
  };

  const handleSetupFace = async (enableAppLockToo = false) => {
    setVaultMessage('');
    setBioIframeBlocked(false);
    setFaceBusy(true);
    try {
      const res = await beginFaceEnrollment();
      if (res.ok && res.pending) {
        setPendingFace(res.pending);
        if (enableAppLockToo) setPendingEnableAppLock(true);
        setVaultMessage(
          'Face credential captured on your device sensor. Confirm your face below to verify a match and enable Face Unlock.'
        );
      } else {
        setPendingFace(null);
        if (res.blockedByIframe) setBioIframeBlocked(true);
        setVaultMessage(
          res.message ||
            'Hardware face unlock sensor unavailable here. Use Fingerprint or a 6–12 digit Vault PIN.'
        );
      }
    } finally {
      setFaceBusy(false);
    }
  };

  const handleConfirmFace = async () => {
    if (!pendingFace) return;
    setVaultMessage('');
    setBioIframeBlocked(false);
    setFaceBusy(true);
    try {
      const shouldEnableAppLock =
        pendingEnableAppLock ||
        (!appLockEnabled && !hasPin && !biometricEnabled && !faceUnlockEnabled);
      const res = await confirmAndEnableFaceUnlock(pendingFace, {
        enableAppLock: shouldEnableAppLock,
      });
      if (res.ok) {
        setVaultMessage(
          shouldEnableAppLock
            ? 'Face matched! Level 1 App Lock and Face Unlock are now enabled.'
            : 'Face matched and hardware Face Unlock is now enabled on this device.'
        );
        setPendingFace(null);
        setPendingEnableAppLock(false);
      } else {
        if (res.blockedByIframe) setBioIframeBlocked(true);
        setVaultMessage(
          res.message ||
            'Face did not match your enrolled credential. Face Unlock remains disabled.'
        );
      }
    } catch (err) {
      setVaultMessage(
        err instanceof Error
          ? err.message
          : 'Could not verify face credential. Face Unlock remains disabled.'
      );
    } finally {
      setFaceBusy(false);
    }
  };

  const handleToggleAppLock = async () => {
    setVaultMessage('');
    if (
      !appLockEnabled &&
      !hasPin &&
      !biometricEnabled &&
      !faceUnlockEnabled
    ) {
      await handleSetupBiometric(true);
      return;
    }
    await updateVaultSettings({ appLockEnabled: !appLockEnabled });
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-slate-900 dark:text-slate-100">
      <div className="px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-1 z-20 shrink-0">
        <header className="cipher-glass-bar cipher-glass-refraction rounded-[26px] px-4 py-1.5 border">
          <div className="flex items-center gap-2 h-12">
            {section !== 'main' && (
              <button
                type="button"
                onClick={() => setSection('main')}
                className="min-h-[44px] min-w-[44px] -ml-2 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Back to Vault"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <h1 className="font-display text-xl font-bold tracking-tight">
              {section === 'vault_lock'
                ? 'Vault Lock'
                : section === 'lover_mode'
                ? 'Lover Mode'
                : section === 'notifications'
                ? 'Notifications'
                : 'Vault'}
            </h1>
          </div>
        </header>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(env(safe-area-inset-bottom,0px)+100px)] lg:pb-6 space-y-5 max-w-3xl w-full mx-auto">
        {section === 'lover_mode' ? (
          <div key="section-lover-mode" className="cipher-panel-enter space-y-4">
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-2">
              <p className="text-sm font-semibold">Mutual Lover Mode Pairs</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Both users must accept. If blocked while Lover Mode is ON, a 15-minute calming timer starts and auto-unblocks gently. Either user can turn OFF anytime — even while blocked.
              </p>
            </div>

            {loverPairs.filter((p) => p.status !== 'disabled').length === 0 ? (
              <div className="rounded-[26px] p-6 text-center cipher-glass-surface">
                <Heart className="w-8 h-8 mx-auto text-rose-400/70 mb-2" />
                <p className="text-sm font-semibold">No Active Lover Mode Pairs</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Open any 1-on-1 chat &gt; Info to invite someone to Lover Mode.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {loverPairs
                  .filter((p) => p.status !== 'disabled')
                  .map((pair) => {
                    const partnerUid =
                      pair.user1_id === uid ? pair.user2_id : pair.user1_id;
                    const partner = usersMap[partnerUid];
                    return (
                      <div
                        key={pair.id}
                        className="rounded-[26px] p-4 cipher-glass-surface space-y-3 border border-rose-400/25"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              name={formatHandle(partner)}
                              photoURL={partner?.photoURL}
                              size="md"
                              loverMode={pair.status === 'active'}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {formatHandle(partner)}
                              </p>
                              <p className="text-xs text-rose-400">
                                {pair.status === 'pending'
                                  ? 'Invite pending acceptance'
                                  : pair.paused_needs_confirm
                                  ? 'Paused after 3 auto-unblocks in 24h'
                                  : `Active · ${pair.mood || 'Devoted'}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {pair.paused_needs_confirm && (
                              <button
                                type="button"
                                onClick={() => confirmLoverPairActive(pair.id)}
                                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                              >
                                Keep ON
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => turnOffLoverMode(pair.id)}
                              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-xs font-semibold cursor-pointer"
                            >
                              Turn Off
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        ) : section === 'notifications' ? (
          <div key="section-notifications" className="cipher-panel-enter space-y-4">
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Global Notifications</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Background push &amp; sound alerts for new messages and calls
                  </p>
                </div>
                <WaterDropToggle
                  ariaLabel="Global Notifications"
                  checked={globalNotifications.enabled}
                  onChange={() =>
                    updateGlobalNotifications({
                      ...globalNotifications,
                      enabled: !globalNotifications.enabled,
                    })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/8">
                <div>
                  <p className="text-sm font-semibold">Show Message Preview</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ghost messages always show &ldquo;Ghost Message&rdquo; only
                  </p>
                </div>
                <WaterDropToggle
                  ariaLabel="Show Message Preview"
                  checked={globalNotifications.showPreview}
                  onChange={() =>
                    updateGlobalNotifications({
                      ...globalNotifications,
                      showPreview: !globalNotifications.showPreview,
                    })
                  }
                />
              </div>

              <div className="pt-2 border-t border-black/5 dark:border-white/8 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Quiet Hours</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Silence sounds during your rest schedule
                    </p>
                  </div>
                  <WaterDropToggle
                    ariaLabel="Quiet Hours"
                    checked={globalNotifications.quietHoursEnabled}
                    onChange={() =>
                      updateGlobalNotifications({
                        ...globalNotifications,
                        quietHoursEnabled: !globalNotifications.quietHoursEnabled,
                      })
                    }
                  />
                </div>

                {globalNotifications.quietHoursEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-xs space-y-1">
                      <span className="text-slate-500 dark:text-slate-400">
                        Start Time
                      </span>
                      <input
                        type="time"
                        value={globalNotifications.quietStart}
                        onChange={(e) =>
                          updateGlobalNotifications({
                            ...globalNotifications,
                            quietStart: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 rounded-xl bg-black/5 dark:bg-white/10 text-sm"
                      />
                    </label>
                    <label className="text-xs space-y-1">
                      <span className="text-slate-500 dark:text-slate-400">
                        End Time
                      </span>
                      <input
                        type="time"
                        value={globalNotifications.quietEnd}
                        onChange={(e) =>
                          updateGlobalNotifications({
                            ...globalNotifications,
                            quietEnd: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 rounded-xl bg-black/5 dark:bg-white/10 text-sm"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-black/5 dark:border-white/8 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Browser permission: <strong className="uppercase">{notifPermission}</strong>
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const perm = await requestNotificationPermission();
                    setNotifPermission(perm);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500/20 text-cyan-400 text-xs font-semibold cursor-pointer"
                >
                  Enable Alerts
                </button>
              </div>
            </div>
          </div>
        ) : section === 'vault_lock' ? (
          <div key="section-vault-lock" className="cipher-panel-enter space-y-4">
            {/* Level 1: App Lock */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      Level 1 · App Lock
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Show Cipher Glass Unlock Screen before chats load
                    </p>
                  </div>
                </div>
                <WaterDropToggle
                  ariaLabel="Level 1 App Lock"
                  checked={appLockEnabled}
                  onChange={handleToggleAppLock}
                />
              </div>

              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  App Lock Timing
                </p>
                <WaterDropSegmented<AppLockTimeout>
                  ariaLabel="App Lock Timing"
                  layout="grid-2"
                  size="sm"
                  value={myPrivateUser?.appLockTimeout || 'immediate'}
                  onChange={(optId) =>
                    updateVaultSettings({ appLockTimeout: optId })
                  }
                  options={[
                    { id: 'immediate', label: 'Lock Immediately' },
                    { id: '1m', label: 'After 1 min' },
                    { id: '5m', label: 'After 5 min' },
                    { id: 'background', label: 'On Background' },
                  ]}
                />
              </div>
            </div>

            {/* Level 2: Sealed Chat Settings */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-3">
              <div>
                <p className="text-sm font-semibold">
                  Level 2 · Sealed Chat Auth
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {sealedChatIds.length} Sealed Chats (stored locally on this device) · Discreetly open via @sealed
                </p>
              </div>
              <WaterDropSegmented<SealedAuthFrequency>
                ariaLabel="Sealed Chat Auth Frequency"
                layout="grid-2"
                size="sm"
                value={myPrivateUser?.sealedAuthFrequency || 'every_time'}
                onChange={(optId) =>
                  updateVaultSettings({ sealedAuthFrequency: optId })
                }
                options={[
                  { id: 'every_time', label: 'Require Every Time' },
                  { id: 'once_per_session', label: 'Once Per Session' },
                ]}
              />
            </div>

            {/* Device Permissions & Sensors Hub */}
            <div className="rounded-[26px] p-4 cipher-glass-surface flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-500 shrink-0">
                  <Radio className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Device Hardware &amp; Sensors</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Manage permissions for mic, camera, sensors &amp; notifications
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPermissionsModal(true)}
                className="min-h-[38px] px-4 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0 shadow"
              >
                Configure
              </button>
            </div>

            {/* WebAuthn / Device Biometric Setup */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                      biometricEnabled
                        ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-400/40'
                        : pendingBio
                        ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/40'
                        : 'bg-cyan-500/15 text-cyan-400'
                    }`}
                  >
                    <Fingerprint className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      Fingerprint / Biometric Unlock
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Uses your device&apos;s real hardware fingerprint sensor · Zero biometric data stored
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={bioBusy}
                  onClick={async () => {
                    if (biometricEnabled) {
                      setPendingBio(null);
                      setPendingEnableAppLock(false);
                      await forgetBiometric();
                      setVaultMessage('Fingerprint unlock disabled.');
                    } else if (pendingBio) {
                      await handleConfirmBiometric();
                    } else {
                      await handleSetupBiometric(false);
                    }
                  }}
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                    biometricEnabled
                      ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                      : pendingBio
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-black/5 dark:bg-white/12 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {biometricEnabled
                    ? 'Enabled'
                    : pendingBio
                    ? 'Confirm'
                    : 'Off'}
                </button>
              </div>

              {biometricEnabled ? (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-emerald-500 dark:text-emerald-400 flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Hardware fingerprint verified &amp; active on this device
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={bioBusy}
                    onClick={async () => {
                      await forgetBiometric();
                      setVaultMessage(
                        'Biometric credential removed. Your local Vault PIN remains active.'
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : pendingBio ? (
                <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                      Step 2 of 2 · Confirm Fingerprint Match
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      Scan your fingerprint on your device sensor again to verify it matches before enabling biometric lock.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={bioBusy}
                      onClick={handleConfirmBiometric}
                      className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Fingerprint className="w-4 h-4" />
                      <span>
                        {bioBusy
                          ? 'Verifying Sensor...'
                          : 'Scan Sensor to Confirm Match'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={bioBusy}
                      onClick={() => {
                        setPendingBio(null);
                        setPendingEnableAppLock(false);
                        setVaultMessage(
                          'Fingerprint confirmation cancelled. Biometric lock remains disabled.'
                        );
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {hasLegacySimulatedBio && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2">
                      Legacy touch fallback was retired. Enroll and confirm with your device&apos;s real hardware fingerprint sensor.
                    </p>
                  )}
                  {!biometricHardwareAvailable && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-3 py-2">
                      No built-in hardware fingerprint sensor detected in this browser/frame. Use your 6–12 digit Vault PIN or open CipherChat in a standalone browser on a fingerprint-capable device.
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={bioBusy}
                    onClick={() => handleSetupBiometric(false)}
                    className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 hover:from-emerald-500/30 hover:to-cyan-500/30 disabled:opacity-60 border border-emerald-400/35 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <Fingerprint className="w-4 h-4" />
                    <span>
                      {bioBusy
                        ? 'Waiting for Device Sensor...'
                        : 'Enroll & Confirm Device Fingerprint'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* WebAuthn / Device Face Unlock Setup */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                      faceUnlockEnabled
                        ? 'bg-cyan-500/20 text-cyan-400 ring-1 ring-cyan-400/40'
                        : pendingFace
                        ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/40'
                        : 'bg-cyan-500/15 text-cyan-400'
                    }`}
                  >
                    <ScanFace className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      Face Unlock · Biometric
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Uses your device&apos;s hardware face recognition sensor · Zero biometric data stored
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={faceBusy}
                  onClick={async () => {
                    if (faceUnlockEnabled) {
                      setPendingFace(null);
                      await forgetFaceUnlock();
                      setVaultMessage('Face Unlock disabled.');
                    } else if (pendingFace) {
                      await handleConfirmFace();
                    } else {
                      await handleSetupFace(false);
                    }
                  }}
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    faceUnlockEnabled
                      ? 'bg-cyan-500 text-slate-950 font-semibold shadow-sm'
                      : pendingFace
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-black/5 dark:bg-white/12 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {faceUnlockEnabled
                    ? 'Enabled'
                    : pendingFace
                    ? 'Confirm'
                    : 'Off'}
                </button>
              </div>

              {faceUnlockEnabled ? (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-cyan-600 dark:text-cyan-300 flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Hardware Face Unlock verified &amp; active on this device
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={faceBusy}
                    onClick={async () => {
                      await forgetFaceUnlock();
                      setVaultMessage(
                        'Face Unlock credential removed.'
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : pendingFace ? (
                <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                      Step 2 of 2 · Confirm Face Match
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      Scan your face on your device sensor again to verify it matches before enabling Face Unlock.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={faceBusy}
                      onClick={handleConfirmFace}
                      className="flex-1 min-h-[44px] rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <ScanFace className="w-4 h-4" />
                      <span>
                        {faceBusy
                          ? 'Verifying Face Sensor...'
                          : 'Scan Face to Confirm Match'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={faceBusy}
                      onClick={() => {
                        setPendingFace(null);
                        setPendingEnableAppLock(false);
                        setVaultMessage(
                          'Face confirmation cancelled. Face Unlock remains disabled.'
                        );
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {!faceHardwareAvailable && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-3 py-2">
                      {biometricHardwareAvailable
                        ? 'Face Unlock hardware is not reported on this device/browser (use Fingerprint Unlock above).'
                        : 'No built-in hardware face unlock sensor detected in this browser/frame.'}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={faceBusy}
                    onClick={() => handleSetupFace(false)}
                    className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 hover:from-cyan-500/30 hover:to-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed border border-cyan-400/35 text-cyan-700 dark:text-cyan-300 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <ScanFace className="w-4 h-4" />
                    <span>
                      {faceBusy
                        ? 'Waiting for Face Sensor...'
                        : 'Enroll & Confirm Device Face Unlock'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* 6–12 Digit Local scrypt PIN Fallback Setup */}
            <form
              onSubmit={handleSavePin}
              className="rounded-[26px] p-4 cipher-glass-surface space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold">
                    {hasPin ? 'Change Vault PIN (6–12 Digits)' : 'Set Vault PIN (6–12 Digits)'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Hashed locally with salted scrypt · Escalating lockouts (30s / 2m / 10m)
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={VAULT_PIN_MAX_LENGTH}
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(
                      e.target.value.replace(/\D/g, '').slice(0, VAULT_PIN_MAX_LENGTH)
                    )
                  }
                  placeholder="6–12 digit PIN"
                  className="h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm font-mono-tabular focus:outline-none"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={VAULT_PIN_MAX_LENGTH}
                  value={pinConfirm}
                  onChange={(e) =>
                    setPinConfirm(
                      e.target.value.replace(/\D/g, '').slice(0, VAULT_PIN_MAX_LENGTH)
                    )
                  }
                  placeholder="Confirm PIN"
                  className="h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm font-mono-tabular focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Save Local Vault PIN
              </button>
            </form>

            {vaultMessage && (
              <div className="text-xs px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 space-y-2">
                <p>{vaultMessage}</p>
                {(bioIframeBlocked || (biometricInIframe && !biometricHardwareAvailable)) &&
                  typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center min-h-[36px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors"
                    >
                      Open Standalone Tab for Hardware Sensor
                    </a>
                  )}
              </div>
            )}

            {(hasPin || biometricEnabled || faceUnlockEnabled) && (
              <button
                type="button"
                onClick={lockVaultNow}
                className="w-full min-h-[46px] rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold cursor-pointer"
              >
                Test Unlock Screen Now
              </button>
            )}

            {/* Advanced Privacy & Armor Shield */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-4 border border-emerald-400/20">
              <div>
                <p className="text-sm font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-emerald-400" />
                  <span>Advanced Privacy &amp; Armor Shield</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Local-first duress protection, on-device media checks &amp; key safeguards
                </p>
              </div>

              {/* Decoy Vault Management moved into Cipher Labs */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/8">
                <div>
                  <p className="text-xs font-semibold">Decoy Vault Mode</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Opens an empty Locked workspace locally with your Decoy PIN
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCipherLabs(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer shrink-0"
                >
                  Open Labs
                </button>
              </div>

              {/* Shield-on-Share Verified EXIF/GPS Stripping */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/8">
                <div>
                  <p className="text-xs font-semibold">Shield-on-Share EXIF/GPS Strip</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Re-encodes images cleanly &amp; verifies 0 EXIF/GPS bytes before encrypting
                  </p>
                </div>
                <WaterDropToggle
                  ariaLabel="Shield-on-Share EXIF/GPS Strip"
                  size="sm"
                  checked={metadataShieldEnabled}
                  onChange={() =>
                    updateVaultSettings({
                      metadataShieldEnabled: !metadataShieldEnabled,
                    })
                  }
                />
              </div>

              {/* Ephemeral Clipboard Auto-Wipe */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/8">
                <div>
                  <p className="text-xs font-semibold">Ephemeral Clipboard Auto-Wipe</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Wipes copied encrypted text &amp; keys from clipboard after 30s
                  </p>
                </div>
                <WaterDropToggle
                  ariaLabel="Ephemeral Clipboard Auto-Wipe"
                  size="sm"
                  checked={ephemeralClipboardEnabled}
                  onChange={() =>
                    updateVaultSettings({
                      ephemeralClipboardEnabled: !ephemeralClipboardEnabled,
                    })
                  }
                />
              </div>

              {/* Biometric Intruder Camouflage */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/8">
                <div>
                  <p className="text-xs font-semibold">Intruder Camouflage Log</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Records failed unlock attempts into decoy error reports
                  </p>
                </div>
                <WaterDropToggle
                  ariaLabel="Intruder Camouflage Log"
                  size="sm"
                  checked={intruderCamouflageEnabled}
                  onChange={() =>
                    updateVaultSettings({
                      intruderCamouflageEnabled: !intruderCamouflageEnabled,
                    })
                  }
                />
              </div>

              {/* Quantum P2P Onion Relay Simulation */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/8">
                <div>
                  <p className="text-xs font-semibold">Quantum Onion Relay Simulation</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Multi-hop randomized network routing simulation for metadata resistance
                  </p>
                </div>
                <WaterDropToggle
                  ariaLabel="Quantum Onion Relay Simulation"
                  size="sm"
                  checked={quantumOnionRelayEnabled}
                  onChange={() =>
                    updateVaultSettings({
                      quantumOnionRelayEnabled: !quantumOnionRelayEnabled,
                    })
                  }
                />
              </div>
            </div>
          </div>
        ) : (
          <div key="section-main" className="cipher-panel-enter space-y-5">
            {isDecoyActive && (
              <div className="rounded-[24px] p-4 border border-amber-400/35 bg-amber-500/12 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-amber-700 dark:text-amber-200">
                    Decoy Mode
                  </p>
                  <p className="text-xs text-amber-800/80 dark:text-amber-200/80">
                    Guest workspace active · Real vault data hidden
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exitDecoyMode}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                >
                  Exit Decoy
                </button>
              </div>
            )}

            {/* Profile Card: Current DP + @username + [Edit] */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar
                    name={formatHandle(myPublicUser)}
                    photoURL={myPublicUser?.photoURL}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold truncate">
                      {formatHandle(myPublicUser)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {myPrivateUser?.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openProfileEditor}
                  className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={180}
                  value={aboutDraft}
                  onChange={(e) => {
                    setAboutDraft(e.target.value);
                    setAboutDirty(true);
                    setAboutSaved(false);
                  }}
                  placeholder="Your encrypted bio..."
                  className="flex-1 h-10 px-3.5 rounded-xl bg-black/5 dark:bg-white/8 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await updateAbout(aboutDraft);
                    setAboutDirty(false);
                    setAboutSaved(true);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  {aboutSaved ? 'Saved' : 'Save'}
                </button>
              </div>

              {myFingerprint && (
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    Key ID: {myFingerprint.slice(0, 24)}...
                  </span>
                </div>
              )}
            </div>

            {/* DP Privacy Control */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-2.5">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold">DP Privacy</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose who can see your profile photo (others see default avatar)
                  </p>
                </div>
              </div>
              <WaterDropSegmented<DpPrivacy>
                ariaLabel="DP Privacy"
                layout="grid-3"
                size="sm"
                className="pt-0.5"
                value={dpPrivacy}
                onChange={(id) => updateDpPrivacy(id)}
                options={DP_PRIVACY_OPTIONS}
              />
            </div>

            {/* Pulse Privacy Control */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-2.5">
              <div className="flex items-center gap-2.5">
                <Radio className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold">Pulse Privacy</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Control who sees Pulse Live &amp; Last Pulse. Cloaking also hides others&apos; Pulse from you.
                  </p>
                </div>
              </div>
              <WaterDropSegmented<DpPrivacy>
                ariaLabel="Pulse Privacy"
                layout="grid-3"
                size="sm"
                className="pt-0.5"
                value={pulsePrivacy}
                onChange={(id) => updatePulsePrivacy(id)}
                options={PULSE_PRIVACY_OPTIONS}
              />
            </div>

            {/* Veil Guard + Cipher SOS Trusted Contact */}
            {!isDecoyActive && (
              <div className="rounded-[26px] p-4 cipher-glass-surface space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <div>
                      <p className="text-sm font-semibold">Veil Guard (On-Device Image Safety)</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Inspects decrypted images locally on your device—no media is ever sent unencrypted
                      </p>
                    </div>
                  </div>
                  <WaterDropSegmented<VeilGuardMode>
                    ariaLabel="Veil Guard Mode"
                    layout="grid-3"
                    size="sm"
                    value={veilGuardMode}
                    onChange={(modeId) => updateVeilGuardMode(modeId)}
                    options={[
                      { id: 'off', label: 'Off' },
                      { id: 'blur', label: 'Blur & Ask' },
                      { id: 'block', label: 'Block Flagged', tone: 'rose' },
                    ]}
                  />
                </div>

                <div className="pt-3 border-t border-black/5 dark:border-white/8 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <div>
                      <p className="text-sm font-semibold">Cipher SOS · Trusted Contact</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Alerted automatically when you trigger one-tap Cipher SOS inside any chat
                      </p>
                    </div>
                  </div>
                  <select
                    value={trustedContactUid}
                    onChange={(e) => updateTrustedContact(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-xs font-semibold focus:outline-none"
                  >
                    <option value="">None selected</option>
                    {Array.from(acceptedContactIds).map((cid) => (
                      <option key={cid} value={cid}>
                        {formatHandle(usersMap[cid], myPrivateUser?.contactNicknames)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Passphrase-Wrapped Identity Key Backup */}
            {!isDecoyActive && (
              <div className="rounded-[26px] p-4 cipher-glass-surface space-y-3">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-4 h-4 text-cyan-400" />
                  <div>
                    <p className="text-sm font-semibold">Passphrase Key Backup</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Derives a recoverable backup key wrapped with PBKDF2 + AES-GCM (non-extractable primary keys never leave WebCrypto)
                    </p>
                  </div>
                </div>
                <input
                  type="password"
                  value={backupPass}
                  onChange={(e) => {
                    setBackupPass(e.target.value);
                    setBackupError('');
                  }}
                  placeholder="Backup passphrase (10+ characters)"
                  className="w-full h-10 px-3.5 rounded-xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-xs focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={backupBusy || backupPass.length < 10}
                    onClick={async () => {
                      setBackupBusy(true);
                      setBackupError('');
                      setBackupNotice('');
                      try {
                        const bundle = await exportKeyBackup(backupPass);
                        const raw = JSON.stringify(bundle, null, 2);
                        setBackupBundleJson(raw);
                        const blob = new Blob([raw], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `cipherchat-key-backup-${Date.now()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        setBackupNotice('Passphrase-wrapped key backup exported.');
                      } catch (err) {
                        setBackupError(
                          err instanceof Error ? err.message : 'Export failed.'
                        );
                      } finally {
                        setBackupBusy(false);
                      }
                    }}
                    className="min-h-[42px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Backup</span>
                  </button>
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => backupFileInputRef.current?.click()}
                    className="min-h-[42px] px-3 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Load File</span>
                  </button>
                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const txt = await f.text();
                      setBackupBundleJson(txt);
                    }}
                  />
                </div>
                {backupBundleJson && (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={backupBundleJson}
                      onChange={(e) => setBackupBundleJson(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-black/5 dark:bg-black/30 border border-black/10 dark:border-white/12 font-mono-tabular text-[10px]"
                    />
                    <button
                      type="button"
                      disabled={backupBusy || backupPass.length < 10}
                      onClick={async () => {
                        setBackupBusy(true);
                        setBackupError('');
                        setBackupNotice('');
                        try {
                          const parsed = JSON.parse(
                            backupBundleJson
                          ) as PassphraseKeyBackupBundle;
                          await restoreKeyBackup(parsed, backupPass);
                          setBackupNotice(
                            'Identity keys restored & public key published.'
                          );
                        } catch (err) {
                          setBackupError(
                            err instanceof Error ? err.message : 'Restore failed.'
                          );
                        } finally {
                          setBackupBusy(false);
                        }
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-45"
                    >
                      Restore Keys from Bundle
                    </button>
                  </div>
                )}
                {backupError && (
                  <p className="text-xs text-rose-400">{backupError}</p>
                )}
                {backupNotice && (
                  <p className="text-xs text-emerald-500 dark:text-emerald-300">
                    {backupNotice}
                  </p>
                )}
              </div>
            )}

            {/* Honest Security Model & Browser Trust Boundary */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-1.5 border border-cyan-400/20">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                <span>Encryption Scope &amp; Web Security Notice</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Message content is end-to-end encrypted with Cipher Ratchet (ephemeral P-256 + HKDF forward secrecy). Reactions, reply references, group names, timestamps, Pulse presence, and participant handles sit outside the ciphertext. Because web crypto code is served by this host, a compromised server or XSS bug could intercept keys—strict Content Security Policy headers mitigate script injection.
              </p>
            </div>

            {/* Settings Rows */}
            <div className="rounded-[26px] overflow-hidden cipher-glass-surface divide-y divide-black/5 dark:divide-white/8">
              <button
                type="button"
                onClick={() => setShowMySpace(true)}
                className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                    <Palette className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">My Space</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Chat, Home, Call &amp; Tick Studio · {themeJson.font_family}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <MessageStatusTicks
                    status="read"
                    tickStyle={themeJson.tick_style}
                    mode={theme}
                    compact
                  />
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSection('lover_mode')}
                className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
                    <Heart className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Lover Mode</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {loverPairs.filter((p) => p.status === 'active').length > 0
                        ? `${loverPairs.filter((p) => p.status === 'active').length} active mutual pair · Manage anytime`
                        : 'Mutual sanctuary & cooling timer'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => setSection('notifications')}
                className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Notifications</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {globalNotifications.enabled
                        ? globalNotifications.quietHoursEnabled
                          ? `On · Quiet ${globalNotifications.quietStart}–${globalNotifications.quietEnd}`
                          : 'Alerts enabled'
                        : 'Global notifications paused'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => setShowStarredModal(true)}
                className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                    <Star className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Starred Messages</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {(myPrivateUser?.starredMessages || []).length > 0
                        ? `${(myPrivateUser?.starredMessages || []).length} saved encrypted highlights`
                        : 'Save important messages inside chats'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => setShowCipherLabs(true)}
                className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <FlaskConical className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Cipher Labs</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Decoy Vault, Panic Shake, One-Time DP, Ink &amp; Physics
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left border-t border-black/5 dark:border-white/8"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-500 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">App User Guide</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Learn how CipherChat works &amp; explore features
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              {!isDecoyActive && (
                <button
                  type="button"
                  onClick={() => setSection('vault_lock')}
                  className="w-full min-h-[60px] px-4 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">Vault Lock</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {appLockEnabled
                          ? 'Level 1 App Lock Active'
                          : 'App Lock & Sealed Chats'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              )}

              <div className="min-h-[60px] px-4 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Read Receipts</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      When off, Message Trace shows — for Seen
                    </p>
                  </div>
                </div>
                <WaterDropToggle
                  ariaLabel="Read Receipts"
                  checked={readReceiptsEnabled}
                  onChange={() =>
                    updateReadReceiptsSetting(!readReceiptsEnabled)
                  }
                />
              </div>

              <div className="min-h-[60px] px-4 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                    <EyeOff className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Auto Privacy Veil</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Blur chat bubbles automatically when window loses focus
                    </p>
                  </div>
                </div>
                <WaterDropToggle
                  ariaLabel="Auto Privacy Veil"
                  checked={privacyVeilEnabled}
                  onChange={() =>
                    updateVaultSettings({
                      privacyVeilEnabled: !privacyVeilEnabled,
                    })
                  }
                />
              </div>

              <div className="min-h-[60px] px-4 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 flex items-center justify-center">
                    <Reply className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Swipe to Reply</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Swipe right or left on any message to quote &amp; reply
                    </p>
                  </div>
                </div>
                <WaterDropToggle
                  ariaLabel="Swipe to Reply"
                  checked={rawThemeJson.chat.swipe_to_reply !== false}
                  onChange={() =>
                    saveThemeJson({
                      ...rawThemeJson,
                      chat: {
                        ...rawThemeJson.chat,
                        swipe_to_reply:
                          rawThemeJson.chat.swipe_to_reply === false,
                      },
                    })
                  }
                />
              </div>

              <div className="min-h-[60px] px-4 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-500 dark:text-cyan-300 flex items-center justify-center">
                    <Droplets className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Liquid Acoustics</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Resonant water-droplet tones on navigation, toggles &amp; Dewdrop peek
                    </p>
                  </div>
                </div>
                <WaterDropToggle
                  ariaLabel="Liquid Acoustics"
                  checked={liquidAcoustics}
                  onChange={() => {
                    const next = !liquidAcoustics;
                    setLiquidAcousticsEnabled(next);
                    setLiquidAcoustics(next);
                    if (next) playWaterDropAcoustic('bead');
                  }}
                />
              </div>

              <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
                    {theme === 'dark' ? (
                      <Moon className="w-4 h-4" />
                    ) : (
                      <Sun className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Appearance</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {theme === 'dark' ? 'Dark Vault' : 'Daylight Glass'}
                    </p>
                  </div>
                </div>
                <WaterDropSegmented<'light' | 'dark'>
                  ariaLabel="Appearance theme"
                  layout="grid-2"
                  size="xs"
                  className="w-36 shrink-0"
                  value={theme}
                  onChange={(nextTheme) => {
                    if (nextTheme !== theme) toggleTheme();
                  }}
                  options={[
                    { id: 'light', label: 'Light' },
                    { id: 'dark', label: 'Dark' },
                  ]}
                />
              </div>
            </div>

            {/* Blocked Contacts */}
            {blockedIds.length > 0 && (
              <div className="rounded-[26px] p-4 cipher-glass-surface space-y-2.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Blocked Users ({blockedIds.length})
                </p>
                {blockedIds.map((bUid) => (
                  <div
                    key={bUid}
                    className="flex items-center justify-between py-1.5"
                  >
                    <span className="text-sm">
                      {formatHandle(usersMap[bUid]) || bUid}
                    </span>
                    <button
                      type="button"
                      onClick={() => unblockUser(bUid)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Account Section (Sign-in provider, Unlink Apple ID, Delete Apple Account) */}
            <div className="rounded-[26px] p-4 cipher-glass-surface space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">Account</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {myPrivateUser?.auth_provider === 'apple'
                      ? 'Logged in with Apple ID'
                      : myPrivateUser?.auth_provider === 'google'
                      ? 'Logged in with Google'
                      : 'Signed in with Email & Password'}
                  </p>
                </div>
                {myPrivateUser?.auth_provider === 'apple' && (
                  <span className="px-2.5 py-1 rounded-full bg-black text-white text-[11px] font-semibold border border-white/20">
                    Apple ID
                  </span>
                )}
              </div>

              {myPrivateUser?.email && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
                  {myPrivateUser.email}
                </p>
              )}

              {accountNotice && (
                <p className="text-xs text-emerald-500 dark:text-emerald-300 bg-emerald-500/12 border border-emerald-400/25 rounded-xl px-3 py-2">
                  {accountNotice}
                </p>
              )}

              {accountError && !showUnlinkModal && !showDeleteAccountModal && (
                <p className="text-xs text-rose-400 bg-rose-500/12 border border-rose-400/25 rounded-xl px-3 py-2">
                  {accountError}
                </p>
              )}

              {myPrivateUser?.auth_provider === 'apple' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUnlinkPassword('');
                      setUnlinkConfirm('');
                      setAccountError('');
                      setAccountNotice('');
                      setShowUnlinkModal(true);
                    }}
                    className="min-h-[42px] px-3 rounded-xl bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/12 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Link2Off className="w-3.5 h-3.5 text-amber-400" />
                    <span>Unlink Apple ID</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountError('');
                      setShowDeleteAccountModal(true);
                    }}
                    className="min-h-[42px] px-3 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-400/25 text-rose-500 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Apple Account</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={signOutUser}
              className="w-full min-h-[48px] rounded-2xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-400/25 text-rose-500 dark:text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        )}
      </div>

      {/* Unlink Apple ID Modal — requires setting password first */}
      <AnimatePresence>
        {showUnlinkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => !accountBusy && setShowUnlinkModal(false)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">
                  Unlink Apple ID
                </h3>
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={() => setShowUnlinkModal(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Close Unlink Apple ID"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Set a CipherChat password before removing Apple Sign-In. Going forward, you can sign in using{' '}
                <span className="font-semibold">
                  {myPrivateUser?.email || 'your account email'}
                </span>{' '}
                and this password.
              </p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAccountError('');
                  if (unlinkPassword.length < 8) {
                    setAccountError('Password must be at least 8 characters.');
                    return;
                  }
                  if (unlinkPassword !== unlinkConfirm) {
                    setAccountError('Passwords do not match.');
                    return;
                  }
                  setAccountBusy(true);
                  try {
                    await unlinkAppleId(unlinkPassword);
                    setShowUnlinkModal(false);
                    setAccountNotice(
                      'Apple ID unlinked. Password sign-in is now active.'
                    );
                  } catch (err) {
                    setAccountError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to unlink Apple ID.'
                    );
                  } finally {
                    setAccountBusy(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="password"
                  required
                  minLength={8}
                  value={unlinkPassword}
                  onChange={(e) => setUnlinkPassword(e.target.value)}
                  placeholder="New password (8+ characters)"
                  className="w-full h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={unlinkConfirm}
                  onChange={(e) => setUnlinkConfirm(e.target.value)}
                  placeholder="Confirm password"
                  className="w-full h-11 px-3.5 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                {accountError && (
                  <p className="text-xs text-rose-400 bg-rose-500/12 rounded-xl px-3 py-2">
                    {accountError}
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={accountBusy}
                    onClick={() => setShowUnlinkModal(false)}
                    className="flex-1 min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={accountBusy}
                    className="flex-1 min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    {accountBusy ? 'Unlinking...' : 'Set Password & Unlink'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Apple Account Confirmation Modal */}
      <AnimatePresence>
        {showDeleteAccountModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => !accountBusy && setShowDeleteAccountModal(false)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-4"
            >
              <div className="flex items-center gap-2.5 text-rose-400">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Delete Apple Account?
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                This permanently removes your CipherChat profile, @username reservation, Vault Lock configuration, Apple ID link, and local encryption keys. You cannot undo this action.
              </p>
              {accountError && (
                <p className="text-xs text-rose-400 bg-rose-500/12 rounded-xl px-3 py-2">
                  {accountError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={() => setShowDeleteAccountModal(false)}
                  className="flex-1 min-h-[44px] rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Keep Account
                </button>
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={async () => {
                    setAccountBusy(true);
                    setAccountError('');
                    try {
                      await deleteAppleAccount();
                    } catch (err) {
                      setAccountError(
                        err instanceof Error
                          ? err.message
                          : 'Unable to delete account right now.'
                      );
                      setAccountBusy(false);
                    }
                  }}
                  className="flex-1 min-h-[44px] rounded-2xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {accountBusy ? 'Deleting...' : 'Delete Forever'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* My Space Full Theme Studio Modal */}
      {showMySpace && (
        <Suspense fallback={null}>
          <MySpaceStudio onClose={() => setShowMySpace(false)} />
        </Suspense>
      )}

      {/* Cipher Labs Feature Modal */}
      {showCipherLabs && (
        <Suspense fallback={null}>
          <CipherLabsSheet
            open={showCipherLabs}
            onClose={() => setShowCipherLabs(false)}
          />
        </Suspense>
      )}

      {/* Starred Messages Modal */}
      <AnimatePresence>
        {showStarredModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setShowStarredModal(false)}
          >
            <motion.div
              initial={{ y: 28, opacity: 0, scale: 0.97 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 28, opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[82dvh] flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <h3 className="font-display text-base font-semibold">
                    Starred Messages
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStarredModal(false)}
                  className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(myPrivateUser?.starredMessages || []).length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Star className="w-8 h-8 text-amber-400/70 mx-auto" />
                  <p className="text-sm font-medium">No Starred Messages Yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Long-press any message in a chat and tap Star to keep it handy here.
                  </p>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {(myPrivateUser?.starredMessages || []).map((item) => {
                    const targetChat = chats.find((c) => c.id === item.chatId);
                    const pUid =
                      targetChat?.type === 'direct'
                        ? targetChat.participantIds.find((p) => p !== uid) || ''
                        : '';
                    const chatLabel = targetChat
                      ? targetChat.type === 'group'
                        ? targetChat.title || 'Encrypted Group'
                        : formatHandle(usersMap[pUid])
                      : 'Encrypted Chat';

                    return (
                      <div
                        key={`${item.chatId}_${item.messageId}`}
                        className="rounded-2xl p-3 bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-emerald-500 dark:text-emerald-400 truncate">
                            {chatLabel}
                          </span>
                          <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                            {new Date(item.savedAtMs).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed break-words">
                          {item.snippet}
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              toggleStarMessage(
                                item.chatId,
                                item.messageId,
                                item.snippet
                              )
                            }
                            className="px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/10 text-[11px] font-medium cursor-pointer"
                          >
                            Unstar
                          </button>
                          {onOpenChat && targetChat && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowStarredModal(false);
                                onOpenChat(item.chatId);
                              }}
                              className="px-3 py-1 rounded-xl bg-emerald-500 text-slate-950 text-[11px] font-semibold cursor-pointer"
                            >
                              Open Chat
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Profile Modal: Username (30-day rule) + DP (Camera / Gallery / Avatar / Remove DP) */}
      <AnimatePresence>
        {showEditProfile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setShowEditProfile(false)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="cipher-glass-sheet cipher-glass-refraction w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[90dvh] overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">Edit Profile</h3>
                <button
                  type="button"
                  onClick={() => setShowEditProfile(false)}
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Close Edit Profile"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Edit DP Section */}
              <div className="space-y-3">
                <div className="flex flex-col items-center gap-2.5">
                  {dpSubMode === 'camera' ? (
                    <div className="relative w-36 h-36 rounded-full overflow-hidden border-2 border-emerald-400 bg-black">
                      <video
                        ref={cameraVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleCaptureCamera}
                        className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Capture
                      </button>
                    </div>
                  ) : (
                    <Avatar
                      name={formatHandle(myPublicUser)}
                      photoURL={myPublicUser?.photoURL}
                      size="2xl"
                    />
                  )}
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Edit DP anytime
                  </p>
                </div>

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGalleryUpload}
                  className="hidden"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDpSubMode((m) => (m === 'camera' ? 'none' : 'camera'))
                    }
                    className="min-h-[42px] px-3 rounded-2xl cipher-glass-surface text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-emerald-400" />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-[42px] px-3 rounded-2xl cipher-glass-surface text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-cyan-400" />
                    Gallery
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDpSubMode((m) => (m === 'avatars' ? 'none' : 'avatars'))
                    }
                    className={`min-h-[42px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      dpSubMode === 'avatars'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'cipher-glass-surface'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    Avatar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateProfilePhoto('');
                      setDpSubMode('none');
                      setProfileNotice('Profile photo removed.');
                    }}
                    className="min-h-[42px] px-3 rounded-2xl bg-rose-500/12 text-rose-500 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove DP
                  </button>
                </div>

                {dpSubMode === 'avatars' && (
                  <div className="grid grid-cols-4 gap-2 p-2.5 rounded-2xl bg-black/5 dark:bg-white/6">
                    {CIPHER_PRESET_AVATARS.map((preset) => {
                      const active = myPublicUser?.photoURL === preset.value;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={async () => {
                            await updateProfilePhoto(preset.value);
                            setProfileNotice('Cipher Glass avatar updated.');
                          }}
                          className={`relative aspect-square rounded-full overflow-hidden border-2 cursor-pointer ${
                            active
                              ? 'border-emerald-400 ring-2 ring-emerald-400/50'
                              : 'border-white/20'
                          }`}
                        >
                          <PresetAvatarArtwork preset={preset} />
                          {active && (
                            <span className="absolute inset-0 bg-black/25 flex items-center justify-center text-white">
                              <Check className="w-4 h-4" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Edit Username Section (Once per 30 days) */}
              <div className="pt-3 border-t border-black/10 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Edit Username</p>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Once per 30 days
                  </span>
                </div>

                {cooldownDays > 0 ? (
                  <div className="rounded-2xl p-3.5 bg-amber-500/12 border border-amber-400/25 text-xs text-amber-700 dark:text-amber-300 font-medium">
                    You can change again in {cooldownDays}{' '}
                    {cooldownDays === 1 ? 'day' : 'days'}
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <div className="relative flex-1 flex items-center">
                        <span className="absolute left-3.5 text-sm font-bold text-emerald-500 pointer-events-none">
                          @
                        </span>
                        <input
                          type="text"
                          value={usernameDraft}
                          onChange={(e) =>
                            setUsernameDraft(
                              sanitizeUsernameInput(e.target.value)
                            )
                          }
                          maxLength={20}
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="w-full h-11 pl-8 pr-3 rounded-2xl bg-black/5 dark:bg-white/8 border border-black/10 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={
                          savingUsername ||
                          checkingUsername ||
                          !usernameCheck?.ok
                        }
                        onClick={handleSaveUsername}
                        className="min-h-[44px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-semibold cursor-pointer"
                      >
                        {savingUsername ? 'Saving...' : 'Save'}
                      </button>
                    </div>

                    {checkingUsername ? (
                      <p className="text-xs text-slate-500">
                        Checking availability...
                      </p>
                    ) : usernameCheck ? (
                      <p
                        className={`text-xs font-semibold ${
                          usernameCheck.ok
                            ? 'text-emerald-500'
                            : 'text-rose-400'
                        }`}
                      >
                        {usernameCheck.message}
                      </p>
                    ) : null}

                    {usernameCheck &&
                      !usernameCheck.ok &&
                      (usernameCheck.status === 'taken' ||
                        usernameCheck.status === 'reserved') && (
                        <div className="flex flex-wrap gap-1.5">
                          {usernameCheck.suggestions.map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => setUsernameDraft(sug)}
                              className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                            >
                              @{sug}
                            </button>
                          ))}
                        </div>
                      )}
                  </>
                )}
              </div>

              {profileError && (
                <p className="text-xs text-rose-400 bg-rose-500/12 rounded-xl px-3 py-2">
                  {profileError}
                </p>
              )}
              {profileNotice && (
                <p className="text-xs text-emerald-500 dark:text-emerald-300 bg-emerald-500/12 rounded-xl px-3 py-2">
                  {profileNotice}
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showPermissionsModal && (
        <Suspense fallback={null}>
          <DevicePermissionsModal
            open={showPermissionsModal}
            onClose={() => setShowPermissionsModal(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
