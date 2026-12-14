import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  Check,
  Cpu,
  Fingerprint,
  ScanFace,
  Mic,
  Radio,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  PendingBiometricEnrollment,
  useCipher,
  useRegisterModal,
} from '../context/CipherContext';
import { Portal } from './Portal';

interface DevicePermissionsModalProps {
  open: boolean;
  onClose: () => void;
}

export const DevicePermissionsModal: React.FC<DevicePermissionsModalProps> = ({
  open,
  onClose,
}) => {
  useRegisterModal(open);
  const {
    myPrivateUser,
    hasVaultPin,
    biometricHardwareAvailable,
    faceHardwareAvailable,
    biometricInIframe,
    refreshBiometricCapabilities,
    beginBiometricEnrollment,
    confirmAndEnableBiometric,
    beginFaceEnrollment,
    confirmAndEnableFaceUnlock,
  } = useCipher();

  const [micStatus, setMicStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [camStatus, setCamStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [motionStatus, setMotionStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [bioStatus, setBioStatus] = useState<'prompt' | 'pending' | 'granted' | 'denied'>('prompt');
  const [pendingBio, setPendingBio] = useState<PendingBiometricEnrollment | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [faceStatus, setFaceStatus] = useState<'prompt' | 'pending' | 'granted' | 'denied'>('prompt');
  const [pendingFace, setPendingFace] = useState<PendingBiometricEnrollment | null>(null);
  const [faceBusy, setFaceBusy] = useState(false);
  const [notifStatus, setNotifStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [globalNotice, setGlobalNotice] = useState('');
  const [iframeBlocked, setIframeBlocked] = useState(false);

  useEffect(() => {
    if (!open) return;
    refreshBiometricCapabilities();
    const hasHardwareBio = Boolean(
      myPrivateUser?.biometricEnabled &&
        myPrivateUser?.webAuthnCredentialId &&
        !myPrivateUser.webAuthnCredentialId.startsWith('device_touch_')
    );
    if (hasHardwareBio) {
      setBioStatus('granted');
    } else if (!pendingBio) {
      setBioStatus('prompt');
    }
    const hasHardwareFace = Boolean(
      myPrivateUser?.faceUnlockEnabled &&
        myPrivateUser?.faceWebAuthnCredentialId &&
        !myPrivateUser.faceWebAuthnCredentialId.startsWith('device_touch_')
    );
    if (hasHardwareFace) {
      setFaceStatus('granted');
    } else if (!pendingFace) {
      setFaceStatus('prompt');
    }
    if (typeof navigator !== 'undefined') {
      if (typeof Notification !== 'undefined') {
        if (Notification.permission === 'granted') setNotifStatus('granted');
        else if (Notification.permission === 'denied') setNotifStatus('denied');
      }
    }
  }, [
    open,
    myPrivateUser?.biometricEnabled,
    myPrivateUser?.webAuthnCredentialId,
    myPrivateUser?.faceUnlockEnabled,
    myPrivateUser?.faceWebAuthnCredentialId,
    pendingBio,
    pendingFace,
  ]);

  const requestMicrophone = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('granted');
      setGlobalNotice('Microphone permission granted successfully.');
    } catch {
      setMicStatus('denied');
      setGlobalNotice('Microphone permission was denied.');
    }
  };

  const requestCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setCamStatus('granted');
      setGlobalNotice('Camera permission granted successfully.');
    } catch {
      setCamStatus('denied');
      setGlobalNotice('Camera permission was denied.');
    }
  };

  const requestMotion = async () => {
    const DevMotion = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DevMotion && typeof DevMotion.requestPermission === 'function') {
      try {
        const res = await DevMotion.requestPermission();
        if (res === 'granted') {
          setMotionStatus('granted');
          setGlobalNotice('Motion sensor access granted.');
        } else {
          setMotionStatus('denied');
          setGlobalNotice('Motion sensor permission declined.');
        }
      } catch {
        setMotionStatus('denied');
        setGlobalNotice('Could not request motion sensor here.');
      }
    } else {
      setMotionStatus('granted');
      setGlobalNotice('Motion sensor is active on this device.');
    }
  };

  const requestBiometrics = async () => {
    setBioBusy(true);
    setIframeBlocked(false);
    try {
      const res = await beginBiometricEnrollment();
      if (res.ok && res.pending) {
        setPendingBio(res.pending);
        setBioStatus('pending');
        setGlobalNotice(
          'Fingerprint captured on your device sensor. Tap "Confirm Match" and scan your fingerprint again to enable biometric lock.'
        );
      } else {
        setPendingBio(null);
        setBioStatus('denied');
        if (res.blockedByIframe) setIframeBlocked(true);
        setGlobalNotice(
          res.message || 'Hardware fingerprint sensor unavailable on this device.'
        );
      }
    } catch {
      setPendingBio(null);
      setBioStatus('denied');
      setGlobalNotice('Hardware fingerprint sensor unavailable.');
    } finally {
      setBioBusy(false);
    }
  };

  const confirmBiometrics = async () => {
    if (!pendingBio) return;
    setBioBusy(true);
    setIframeBlocked(false);
    try {
      const shouldEnableAppLock =
        !myPrivateUser?.appLockEnabled &&
        !hasVaultPin &&
        !myPrivateUser?.biometricEnabled &&
        !myPrivateUser?.faceUnlockEnabled;
      const res = await confirmAndEnableBiometric(pendingBio, {
        enableAppLock: shouldEnableAppLock,
      });
      if (res.ok) {
        setPendingBio(null);
        setBioStatus('granted');
        setGlobalNotice(
          'Fingerprint matched and biometric lock enabled on this device.'
        );
      } else {
        if (res.blockedByIframe) setIframeBlocked(true);
        setGlobalNotice(
          res.message ||
            'Fingerprint did not match. Scan again or cancel.'
        );
      }
    } catch {
      setGlobalNotice('Fingerprint verification failed. Try again.');
    } finally {
      setBioBusy(false);
    }
  };

  const requestFaceUnlock = async () => {
    setFaceBusy(true);
    setIframeBlocked(false);
    try {
      const res = await beginFaceEnrollment();
      if (res.ok && res.pending) {
        setPendingFace(res.pending);
        setFaceStatus('pending');
        setGlobalNotice(
          'Face credential captured on your device sensor. Tap "Confirm Match" and scan your face again to enable Face Unlock.'
        );
      } else {
        setPendingFace(null);
        setFaceStatus('denied');
        if (res.blockedByIframe) setIframeBlocked(true);
        setGlobalNotice(
          res.message || 'Hardware face unlock sensor unavailable on this device.'
        );
      }
    } catch {
      setPendingFace(null);
      setFaceStatus('denied');
      setGlobalNotice('Hardware face unlock sensor unavailable.');
    } finally {
      setFaceBusy(false);
    }
  };

  const confirmFaceUnlock = async () => {
    if (!pendingFace) return;
    setFaceBusy(true);
    setIframeBlocked(false);
    try {
      const shouldEnableAppLock =
        !myPrivateUser?.appLockEnabled &&
        !hasVaultPin &&
        !myPrivateUser?.biometricEnabled &&
        !myPrivateUser?.faceUnlockEnabled;
      const res = await confirmAndEnableFaceUnlock(pendingFace, {
        enableAppLock: shouldEnableAppLock,
      });
      if (res.ok) {
        setPendingFace(null);
        setFaceStatus('granted');
        setGlobalNotice(
          'Face matched and Face Unlock enabled on this device.'
        );
      } else {
        if (res.blockedByIframe) setIframeBlocked(true);
        setGlobalNotice(
          res.message || 'Face did not match. Scan again or cancel.'
        );
      }
    } catch {
      setGlobalNotice('Face verification failed. Try again.');
    } finally {
      setFaceBusy(false);
    }
  };

  const requestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('denied');
      setGlobalNotice('Notifications not supported in this browser.');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      if (res === 'granted') {
        setNotifStatus('granted');
        setGlobalNotice('Push notifications granted.');
      } else {
        setNotifStatus('denied');
        setGlobalNotice('Push notifications denied.');
      }
    } catch {
      setNotifStatus('denied');
      setGlobalNotice('Could not request notifications.');
    }
  };

  const grantAll = async () => {
    setGlobalNotice('Requesting device sensors & permissions...');
    await requestMicrophone();
    await requestCamera();
    await requestMotion();
    await requestNotifications();
    if (biometricHardwareAvailable && bioStatus !== 'granted') {
      await requestBiometrics();
    } else {
      setGlobalNotice('Permission requests completed.');
    }
  };

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Device Permissions Hub"
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[30px] border border-slate-200/70 dark:border-white/15 bg-white/95 dark:bg-[#08101c]/95 backdrop-blur-2xl text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/70 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/18 border border-emerald-400/40 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold truncate">
                      Device Permissions &amp; Sensors
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Grant hardware access for microphone, camera, sensors &amp; biometrics
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close permissions hub"
                  className="min-h-[44px] min-w-[44px] rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                {globalNotice && (
                  <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 space-y-2">
                    <p>{globalNotice}</p>
                    {(iframeBlocked || (biometricInIframe && !biometricHardwareAvailable)) &&
                      typeof window !== 'undefined' && (
                        <a
                          href={window.location.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center min-h-[34px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
                        >
                          Open Standalone Tab for Hardware Sensor
                        </a>
                      )}
                  </div>
                )}

                {/* Microphone */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-500 shrink-0">
                      <Mic className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">Microphone</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Required for encrypted voice notes &amp; voice calls
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={requestMicrophone}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      micStatus === 'granted'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                        : micStatus === 'denied'
                        ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-400/30'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {micStatus === 'granted' ? 'Granted' : micStatus === 'denied' ? 'Denied' : 'Grant'}
                  </button>
                </div>

                {/* Camera */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 flex items-center justify-center text-cyan-500 shrink-0">
                      <Camera className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">Camera</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Required for video calls &amp; Echoes (Moments) capture
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={requestCamera}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      camStatus === 'granted'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                        : camStatus === 'denied'
                        ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-400/30'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {camStatus === 'granted' ? 'Granted' : camStatus === 'denied' ? 'Denied' : 'Grant'}
                  </button>
                </div>

                {/* Motion Sensors */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-purple-500/15 flex items-center justify-center text-purple-500 shrink-0">
                      <Radio className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">Motion &amp; Accelerometer</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Required for Panic Shake emergency lockdown detection
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={requestMotion}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      motionStatus === 'granted'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                        : motionStatus === 'denied'
                        ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-400/30'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {motionStatus === 'granted' ? 'Granted' : motionStatus === 'denied' ? 'Denied' : 'Grant'}
                  </button>
                </div>

                {/* Fingerprint / Biometrics */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-500 shrink-0">
                        <Fingerprint className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold">Fingerprint &amp; Passkey</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {biometricHardwareAvailable
                            ? 'Real hardware fingerprint sensor for Vault unlocking'
                            : 'No hardware fingerprint sensor detected here'}
                        </p>
                      </div>
                    </div>
                    {bioStatus === 'pending' && pendingBio ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={bioBusy}
                          onClick={confirmBiometrics}
                          className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {bioBusy ? 'Verifying...' : 'Confirm Match'}
                        </button>
                        <button
                          type="button"
                          disabled={bioBusy}
                          onClick={() => {
                            setPendingBio(null);
                            setBioStatus('prompt');
                            setGlobalNotice('Fingerprint confirmation cancelled.');
                          }}
                          className="min-h-[38px] px-2.5 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={bioBusy}
                        onClick={requestBiometrics}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                          bioStatus === 'granted'
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                            : bioStatus === 'denied'
                            ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-400/30'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        }`}
                      >
                        {bioStatus === 'granted'
                          ? 'Configured'
                          : bioStatus === 'denied'
                          ? 'Unavailable'
                          : bioBusy
                          ? 'Scanning...'
                          : 'Enroll'}
                      </button>
                    )}
                  </div>
                  {bioStatus === 'pending' && pendingBio && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                      Step 2: Tap Confirm Match and scan your fingerprint on your device sensor again to verify it matches.
                    </p>
                  )}
                </div>

                {/* Face Unlock */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/15 flex items-center justify-center text-cyan-500 shrink-0">
                        <ScanFace className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold">Face Unlock</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {faceHardwareAvailable
                            ? 'Real hardware face sensor for Vault unlocking'
                            : 'Hardware face sensor unavailable here'}
                        </p>
                      </div>
                    </div>
                    {faceStatus === 'pending' && pendingFace ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={faceBusy}
                          onClick={confirmFaceUnlock}
                          className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {faceBusy ? 'Verifying...' : 'Confirm Match'}
                        </button>
                        <button
                          type="button"
                          disabled={faceBusy}
                          onClick={() => {
                            setPendingFace(null);
                            setFaceStatus('prompt');
                            setGlobalNotice('Face confirmation cancelled.');
                          }}
                          className="min-h-[38px] px-2.5 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={faceBusy}
                        onClick={requestFaceUnlock}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                          faceStatus === 'granted'
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                            : faceStatus === 'denied'
                            ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-400/30'
                            : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                        }`}
                      >
                        {faceStatus === 'granted'
                          ? 'Configured'
                          : faceStatus === 'denied'
                          ? 'Unavailable'
                          : faceBusy
                          ? 'Scanning...'
                          : 'Enroll'}
                      </button>
                    )}
                  </div>
                  {faceStatus === 'pending' && pendingFace && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                      Step 2: Tap Confirm Match and scan your face on your device sensor again to verify it matches.
                    </p>
                  )}
                </div>

                {/* Push Notifications */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center text-blue-500 shrink-0">
                      <Volume2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">Push Notifications</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Alerts for incoming encrypted cipher messages
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={requestNotifications}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      notifStatus === 'granted'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                        : notifStatus === 'denied'
                        ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-400/30'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {notifStatus === 'granted' ? 'Granted' : notifStatus === 'denied' ? 'Denied' : 'Grant'}
                  </button>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200/70 dark:border-white/15 bg-slate-50/70 dark:bg-black/20 shrink-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  CipherChat operates securely in your browser sandbox.
                </p>
                <button
                  type="button"
                  onClick={grantAll}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer shrink-0 shadow"
                >
                  Grant All Permissions
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};
