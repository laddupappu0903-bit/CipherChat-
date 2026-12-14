import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Delete,
  Fingerprint,
  KeyRound,
  Lock,
  ScanFace,
  X,
} from 'lucide-react';
import { useCipher } from '../context/CipherContext';
import { VAULT_PIN_MAX_LENGTH, VAULT_PIN_MIN_LENGTH } from '../lib/crypto';
import { playWaterDropAcoustic } from '../lib/sound';
import { WaterDropSegmented } from './WaterDropSegmented';

interface UnlockScreenProps {
  mode: 'app' | 'sealed_chat';
  onCancelSealed?: () => void;
}

interface UnlockWaveOrigin {
  x: number;
  y: number;
  method: 'fingerprint' | 'face';
}

// Cipher Glass Unlock Screen:
// - Full-screen blurred wallpaper background
// - Frosted glass card with dynamic specular highlight & Fresnel meniscus refraction
// - Hardware Fingerprint & Face Unlock with radial Cipher Glass refraction wave on unlock
export const UnlockScreen: React.FC<UnlockScreenProps> = ({
  mode,
  onCancelSealed,
}) => {
  const {
    unlockWithBiometric,
    unlockWithFace,
    unlockWithPin,
    myPrivateUser,
    hasVaultPin,
    biometricHardwareAvailable,
    faceHardwareAvailable,
    biometricInIframe,
    pinLockoutUntilMs,
  } = useCipher();

  const canUseFingerprint = Boolean(
    myPrivateUser?.biometricEnabled &&
      myPrivateUser?.webAuthnCredentialId &&
      !myPrivateUser.webAuthnCredentialId.startsWith('device_touch_')
  );

  const canUseFace = Boolean(
    myPrivateUser?.faceUnlockEnabled &&
      myPrivateUser?.faceWebAuthnCredentialId &&
      !myPrivateUser.faceWebAuthnCredentialId.startsWith('device_touch_')
  );

  const hasAnyBiometric = canUseFingerprint || canUseFace;

  const [activeBioMethod, setActiveBioMethod] = useState<'fingerprint' | 'face'>(
    () => (canUseFace && !canUseFingerprint ? 'face' : 'fingerprint')
  );
  const userToggledPinRef = useRef(false);
  const [showPinPad, setShowPinPad] = useState(() =>
    Boolean(myPrivateUser && !hasAnyBiometric)
  );
  const [pin, setPin] = useState('');
  const [statusError, setStatusError] = useState('');
  const [iframeBlocked, setIframeBlocked] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bioFailedCount, setBioFailedCount] = useState(0);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [unlockWave, setUnlockWave] = useState<UnlockWaveOrigin | null>(null);

  const sensorBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!myPrivateUser) return;
    if (hasAnyBiometric && !userToggledPinRef.current) {
      setShowPinPad(false);
    } else if (!hasAnyBiometric && hasVaultPin) {
      setShowPinPad(true);
    }
    if (canUseFace && !canUseFingerprint) {
      setActiveBioMethod('face');
    } else if (canUseFingerprint && !canUseFace) {
      setActiveBioMethod('fingerprint');
    }
  }, [myPrivateUser, hasVaultPin, hasAnyBiometric, canUseFingerprint, canUseFace]);

  // Live countdown timer for 30s security lockout
  useEffect(() => {
    if (!pinLockoutUntilMs) {
      setLockoutSec(0);
      return;
    }
    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((pinLockoutUntilMs - Date.now()) / 1000)
      );
      setLockoutSec(remaining);
      if (remaining === 0) {
        setStatusError('');
      } else {
        setShowPinPad(true);
      }
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [pinLockoutUntilMs]);

  // Light refraction & tilt coordinates (top-left default at 18%, 16%)
  const [lightPos, setLightPos] = useState({ x: 18, y: 16 });
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const cardRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = cardRef.current?.getBoundingClientRect();
      if (!rect) return;
      const px = Math.max(
        0,
        Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
      );
      const py = Math.max(
        0,
        Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)
      );
      setLightPos({ x: px, y: py });
      const ry = ((px - 50) / 50) * 6;
      const rx = -((py - 50) / 50) * 6;
      setTilt({ rx, ry });
    },
    []
  );

  const handlePointerReset = useCallback(() => {
    setLightPos({ x: 18, y: 16 });
    setTilt({ rx: 0, ry: 0 });
  }, []);

  const launchCipherGlassWave = useCallback(
    (method: 'fingerprint' | 'face') => {
      const rect = sensorBtnRef.current?.getBoundingClientRect();
      const x = rect
        ? rect.left + rect.width / 2
        : typeof window !== 'undefined'
        ? window.innerWidth / 2
        : 200;
      const y = rect
        ? rect.top + rect.height / 2
        : typeof window !== 'undefined'
        ? window.innerHeight / 2
        : 320;
      setUnlockWave({ x, y, method });
      playWaterDropAcoustic('unlock');
    },
    []
  );

  const runHardwareBiometric = useCallback(
    async (method: 'fingerprint' | 'face') => {
      if (busy || unlockWave) return;
      userToggledPinRef.current = false;
      setActiveBioMethod(method);
      setShowPinPad(false);
      setBusy(true);
      setStatusError('');
      setIframeBlocked(false);
      const res =
        method === 'face'
          ? await unlockWithFace({ deferRevealMs: 780 })
          : await unlockWithBiometric({ deferRevealMs: 780 });
      setBusy(false);
      if (!res.ok) {
        if (res.blockedByIframe) {
          setIframeBlocked(true);
        }
        const nextFails = bioFailedCount + 1;
        if (nextFails >= 3) {
          setBioFailedCount(0);
          setStatusError(
            '3 failed biometric attempts. Switched to Vault PIN fallback.'
          );
          if (hasVaultPin) {
            userToggledPinRef.current = true;
            setShowPinPad(true);
          }
        } else {
          setBioFailedCount(nextFails);
          setStatusError(
            `${
              res.message ||
              (method === 'face'
                ? 'Face verification failed.'
                : 'Fingerprint verification failed.')
            } (Attempt ${nextFails}/3)`
          );
        }
      } else {
        setBioFailedCount(0);
        setIframeBlocked(false);
        launchCipherGlassWave(method);
      }
    },
    [
      busy,
      unlockWave,
      unlockWithFace,
      unlockWithBiometric,
      bioFailedCount,
      launchCipherGlassWave,
      hasVaultPin,
    ]
  );

  const submitPin = useCallback(
    async (candidate: string) => {
      if (candidate.length < VAULT_PIN_MIN_LENGTH) {
        setStatusError(`Enter at least ${VAULT_PIN_MIN_LENGTH} digits.`);
        return;
      }
      setBusy(true);
      setStatusError('');
      const res = await unlockWithPin(candidate);
      setBusy(false);
      if (!res.ok) {
        setStatusError(res.message || 'Incorrect PIN');
        setShakeKey((k) => k + 1);
        setPin('');
      }
    },
    [unlockWithPin]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (busy || unlockWave || pin.length >= VAULT_PIN_MAX_LENGTH || lockoutSec > 0) return;
      const next = pin + digit;
      setPin(next);
      setStatusError('');
    },
    [busy, unlockWave, pin, lockoutSec]
  );

  const handleBackspace = useCallback(() => {
    if (busy || unlockWave) return;
    setPin((prev) => prev.slice(0, -1));
  }, [busy, unlockWave]);

  useEffect(() => {
    if (!showPinPad) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length >= VAULT_PIN_MIN_LENGTH && !busy && lockoutSec <= 0) {
        submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPinPad, handleDigit, handleBackspace, submitPin, pin, busy, lockoutSec]);

  const currentMethodEnabled =
    activeBioMethod === 'face' ? canUseFace : canUseFingerprint;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex items-center justify-center p-5 overflow-hidden select-none pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'app' ? 'Unlock Vault' : 'Unlock Sealed Chat'}
    >
      {/* Full-screen blurred wallpaper background */}
      <motion.div
        animate={
          unlockWave
            ? { scale: 1.04, opacity: 0.2 }
            : { scale: 1, opacity: 1 }
        }
        transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-0 bg-[#050B12]"
      >
        <img
          src="/src/assets/images/cipher_glass_wallpaper_1796779568499.jpg"
          alt="Cipher Glass Vault Wallpaper"
          className="w-full h-full object-cover scale-110 blur-xl opacity-85"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 25% 20%, rgba(16, 185, 129, 0.22), transparent 55%), radial-gradient(circle at 80% 80%, rgba(59, 130, 246, 0.22), transparent 55%), rgba(4, 9, 16, 0.48)',
          }}
        />
      </motion.div>

      {/* Full-Viewport Cipher Glass Liquid-Crystal Wave on Successful Biometric Unlock */}
      {unlockWave && (
        <div
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="cipher-glass-wave-ring"
            style={{ left: unlockWave.x, top: unlockWave.y }}
          />
          <div
            className="cipher-glass-wave-crest"
            style={{
              left: unlockWave.x,
              top: unlockWave.y,
              animationDelay: '95ms',
            }}
          />
          <div
            className="cipher-glass-wave-ring"
            style={{
              left: unlockWave.x,
              top: unlockWave.y,
              animationDelay: '210ms',
              animationDuration: '860ms',
            }}
          />
        </div>
      )}

      {mode === 'sealed_chat' && onCancelSealed && !unlockWave && (
        <button
          type="button"
          onClick={onCancelSealed}
          className="absolute top-6 right-6 z-20 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-white/80 hover:text-white bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 transition-colors cursor-pointer"
          aria-label="Cancel Sealed Chat Unlock"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Center Cipher Glass Card */}
      <motion.div
        ref={cardRef}
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={
          unlockWave
            ? {
                opacity: 0,
                scale: 1.045,
                y: -4,
                rotateX: 0,
                rotateY: 0,
              }
            : {
                opacity: 1,
                scale: 1,
                y: 0,
                rotateX: tilt.rx,
                rotateY: tilt.ry,
              }
        }
        transition={
          unlockWave
            ? {
                opacity: { duration: 0.42, delay: 0.3, ease: [0.16, 1, 0.3, 1] },
                scale: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
                y: { duration: 0.55, ease: [0.16, 1, 0.3, 1] },
              }
            : {
                opacity: { duration: 0.28, ease: [0.16, 1, 0.3, 1] },
                scale: { type: 'spring', stiffness: 300, damping: 26 },
                y: { type: 'spring', stiffness: 300, damping: 26 },
                rotateX: { type: 'spring', stiffness: 260, damping: 24 },
                rotateY: { type: 'spring', stiffness: 260, damping: 24 },
              }
        }
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={handlePointerReset}
        style={{
          background:
            'radial-gradient(6px 3.5px at 13% 8%, rgba(255, 255, 255, 0.96) 0%, transparent 100%), linear-gradient(156deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.03) 48%, rgba(255, 255, 255, 0.09) 100%), rgba(6, 12, 22, 0.44)',
          backdropFilter: 'blur(16px) saturate(240%) contrast(1.08)',
          WebkitBackdropFilter: 'blur(16px) saturate(240%) contrast(1.08)',
          border: '1px solid rgba(255, 255, 255, 0.28)',
          boxShadow:
            'inset 0 1.5px 1.5px 0 rgba(255, 255, 255, 0.68), inset 0 -1px 0 0 rgba(0, 0, 0, 0.56), inset 0 -4px 12px 0 rgba(110, 231, 183, 0.16), 0 22px 48px rgba(0, 0, 0, 0.62)',
          transformPerspective: 1000,
        }}
        className="cipher-glass-refraction relative z-20 w-full max-w-[380px] rounded-[34px] p-7 text-white overflow-hidden touch-none"
      >
        {/* Dynamic Specular Catchlight (moves smoothly on drag/tilt) */}
        <div
          className="pointer-events-none absolute inset-0 rounded-[34px] transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at ${lightPos.x}% ${lightPos.y}%, rgba(255, 255, 255, 0.50) 0%, rgba(186, 230, 253, 0.16) 24%, rgba(255, 255, 255, 0) 58%)`,
          }}
        />
        {/* Crisp Fresnel Diagonal Caustic Film */}
        <div
          className="pointer-events-none absolute inset-0 rounded-[34px]"
          style={{
            background:
              'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.02) 38%, transparent 65%, rgba(110,231,183,0.12) 100%)',
          }}
        />

        <div className="relative z-10 flex flex-col items-center text-center">
          {/* CipherChat Logo */}
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-white/12 border border-white/30 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
              <svg
                viewBox="0 0 32 32"
                className="w-6 h-6 text-emerald-300"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M16 3L26 7.5V15.5C26 21.8 21.7 27.1 16 29C10.3 27.1 6 21.8 6 15.5V7.5L16 3Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <circle
                  cx="16"
                  cy="15"
                  r="3.2"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="M16 18.2V21.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              CipherChat
            </span>
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-white text-balance">
            {unlockWave
              ? 'Vault Unlocked'
              : mode === 'sealed_chat'
              ? 'Sealed Chat'
              : 'Unlock Vault'}
          </h1>
          <p className="mt-1.5 text-xs text-white/75">
            {unlockWave
              ? unlockWave.method === 'face'
                ? 'Face verified · Opening Cipher Glass vault'
                : 'Fingerprint verified · Opening Cipher Glass vault'
              : mode === 'sealed_chat'
              ? 'Verify identity to reveal this sealed thread'
              : 'End-to-end encrypted vault is protected'}
          </p>

          <AnimatePresence mode="wait">
            {!showPinPad ? (
              <motion.div
                key={`bio-${activeBioMethod}`}
                initial={{ opacity: 0, scale: 0.94, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: -6 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="my-7 flex flex-col items-center"
              >
                {canUseFingerprint && canUseFace && !unlockWave && (
                  <WaterDropSegmented<'fingerprint' | 'face'>
                    ariaLabel="Biometric verification method"
                    layout="grid-2"
                    size="xs"
                    variant="dark"
                    tone={activeBioMethod === 'face' ? 'cyan' : 'emerald'}
                    className="mb-5 max-w-[230px]"
                    value={activeBioMethod}
                    onChange={(method) => {
                      setActiveBioMethod(method);
                      setStatusError('');
                    }}
                    options={[
                      { id: 'fingerprint', label: 'Fingerprint' },
                      { id: 'face', label: 'Face Unlock' },
                    ]}
                  />
                )}

                <div className="relative flex items-center justify-center">
                  {unlockWave && (
                    <span
                      aria-hidden="true"
                      className="cipher-glass-sensor-bloom absolute inset-0 rounded-full border-2 border-emerald-200/80 bg-emerald-300/25"
                    />
                  )}
                  <motion.button
                    ref={sensorBtnRef}
                    type="button"
                    whileTap={unlockWave ? undefined : { scale: 0.94 }}
                    whileHover={unlockWave ? undefined : { scale: 1.03 }}
                    animate={
                      unlockWave
                        ? { scale: [0.95, 1.08, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => runHardwareBiometric(activeBioMethod)}
                    disabled={busy || !currentMethodEnabled || Boolean(unlockWave)}
                    aria-label={
                      activeBioMethod === 'face'
                        ? 'Verify with Device Face Unlock Sensor'
                        : 'Verify with Device Fingerprint Sensor'
                    }
                    className={`cipher-glass-refraction relative w-24 h-24 rounded-full border flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed shadow-[inset_0_2px_1.5px_rgba(255,255,255,0.72),inset_0_-1px_0_rgba(0,0,0,0.55),inset_0_-4px_8px_rgba(110,231,183,0.22),0_16px_36px_rgba(0,0,0,0.48)] ${
                      unlockWave
                        ? 'bg-emerald-400/32 border-emerald-200/90'
                        : 'bg-[radial-gradient(8px_4px_at_30%_18%,rgba(255,255,255,0.95)_0%,transparent_100%),radial-gradient(64%_42%_at_68%_88%,rgba(16,185,129,0.28)_0%,transparent_76%),rgba(255,255,255,0.10)] border-white/40 hover:brightness-110 disabled:opacity-45'
                    }`}
                  >
                    <AnimatePresence mode="wait">
                      {unlockWave ? (
                        <motion.div
                          key="verified-icon"
                          initial={{ scale: 0.5, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 22,
                          }}
                          className="flex items-center justify-center"
                        >
                          <Check className="w-11 h-11 text-emerald-200 stroke-[2.6]" />
                        </motion.div>
                      ) : mode === 'sealed_chat' ? (
                        <motion.div
                          key="sealed-sensor"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ duration: 0.18 }}
                          className="relative flex items-center justify-center"
                        >
                          {activeBioMethod === 'face' ? (
                            <ScanFace className="w-12 h-12 text-cyan-200" />
                          ) : (
                            <Fingerprint className="w-12 h-12 text-emerald-300" />
                          )}
                          <Lock className="w-4 h-4 text-white absolute -bottom-1 -right-1" />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="app-sensor"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ duration: 0.18 }}
                        >
                          {activeBioMethod === 'face' ? (
                            <ScanFace className="w-12 h-12 text-cyan-200" />
                          ) : (
                            <Fingerprint className="w-12 h-12 text-emerald-300" />
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.button>
                </div>

                <span className="mt-3 text-[11px] text-white/75 max-w-[240px]">
                  {unlockWave
                    ? 'Verified via hardware sensor'
                    : busy
                    ? activeBioMethod === 'face'
                      ? 'Waiting for device face sensor...'
                      : 'Waiting for device fingerprint sensor...'
                    : currentMethodEnabled
                    ? activeBioMethod === 'face'
                      ? faceHardwareAvailable
                        ? 'Tap to scan with your device face unlock sensor'
                        : 'Tap to prompt device face passkey, or use PIN'
                      : biometricHardwareAvailable
                      ? 'Tap to scan your device hardware fingerprint sensor'
                      : 'Tap to prompt device biometric passkey, or use PIN'
                    : 'Hardware biometrics not enabled. Use your Vault PIN.'}
                </span>
              </motion.div>
            ) : (
              <motion.div
                key={`pin-${shakeKey}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  x: shakeKey > 0 ? [0, -8, 8, -5, 5, 0] : 0,
                }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="w-full my-5"
              >
                <p className="text-[11px] text-white/65 mb-2.5">
                  Enter {VAULT_PIN_MIN_LENGTH}–{VAULT_PIN_MAX_LENGTH} digit Vault PIN
                </p>
                <div className="flex items-center justify-center flex-wrap gap-2.5 mb-5 min-h-[16px]">
                  {Array.from({
                    length: Math.max(VAULT_PIN_MIN_LENGTH, pin.length),
                  }).map((_, idx) => (
                    <motion.div
                      key={idx}
                      animate={{
                        scale: idx < pin.length ? 1.18 : 1,
                      }}
                      transition={{ type: 'spring', stiffness: 450, damping: 25 }}
                      className={`w-3 h-3 rounded-full border transition-colors duration-150 ${
                        idx < pin.length
                          ? 'bg-emerald-300 border-emerald-200 shadow-[0_0_12px_rgba(110,231,183,0.7)]'
                          : 'bg-white/10 border-white/35'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <motion.button
                      key={digit}
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => handleDigit(digit)}
                      disabled={busy || lockoutSec > 0}
                      className="min-h-[48px] rounded-2xl bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed border border-white/15 font-mono-tabular text-lg font-medium text-white transition-colors cursor-pointer"
                    >
                      {digit}
                    </motion.button>
                  ))}
                  <button
                    type="button"
                    onClick={handleBackspace}
                    disabled={busy || lockoutSec > 0}
                    aria-label="Backspace"
                    className="min-h-[48px] rounded-2xl bg-white/5 hover:bg-white/15 disabled:opacity-30 disabled:cursor-not-allowed border border-white/10 flex items-center justify-center text-white/80 transition-colors cursor-pointer"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => handleDigit('0')}
                    disabled={busy || lockoutSec > 0}
                    className="min-h-[48px] rounded-2xl bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed border border-white/15 font-mono-tabular text-lg font-medium text-white transition-colors cursor-pointer"
                  >
                    0
                  </motion.button>
                  <button
                    type="button"
                    disabled={busy || lockoutSec > 0 || pin.length < VAULT_PIN_MIN_LENGTH}
                    onClick={() => submitPin(pin)}
                    aria-label="Unlock with PIN"
                    className="min-h-[48px] rounded-2xl bg-emerald-400/25 hover:bg-emerald-400/40 disabled:opacity-30 disabled:cursor-not-allowed border border-emerald-300/40 flex items-center justify-center text-emerald-100 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {lockoutSec > 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 text-xs font-semibold text-rose-300 bg-rose-500/20 border border-rose-400/35 rounded-xl px-3.5 py-2.5 w-full flex items-center justify-center gap-2"
            >
              <span>
                Vault Locked:{' '}
                {lockoutSec >= 60
                  ? `${Math.floor(lockoutSec / 60)}m ${lockoutSec % 60}s`
                  : `${lockoutSec}s`}{' '}
                remaining
              </span>
            </motion.div>
          ) : statusError ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 text-xs text-rose-300 bg-rose-500/15 border border-rose-400/25 rounded-xl px-3 py-2 w-full space-y-2"
            >
              <p>{statusError}</p>
              {(iframeBlocked || biometricInIframe) && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full min-h-[34px] rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold transition-colors"
                >
                  Open Standalone Tab for Hardware Sensor
                </a>
              )}
            </motion.div>
          ) : null}

          <div
            className={`grid gap-2.5 w-full ${
              canUseFingerprint && canUseFace ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {(!canUseFace || canUseFingerprint) && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => runHardwareBiometric('fingerprint')}
                disabled={busy || !canUseFingerprint || Boolean(unlockWave)}
                className="min-h-[46px] px-3 py-2.5 rounded-2xl bg-emerald-400/25 hover:bg-emerald-400/35 disabled:opacity-40 disabled:cursor-not-allowed border border-emerald-300/40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Fingerprint className="w-4 h-4 text-emerald-200 shrink-0" />
                <span>{canUseFace ? 'Finger' : 'Fingerprint'}</span>
              </motion.button>
            )}
            {canUseFace && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => runHardwareBiometric('face')}
                disabled={busy || Boolean(unlockWave)}
                className="min-h-[46px] px-3 py-2.5 rounded-2xl bg-cyan-400/25 hover:bg-cyan-400/35 disabled:opacity-40 disabled:cursor-not-allowed border border-cyan-300/40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ScanFace className="w-4 h-4 text-cyan-200 shrink-0" />
                <span>Face</span>
              </motion.button>
            )}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={Boolean(unlockWave)}
              onClick={() => {
                setShowPinPad((v) => {
                  const next = !v;
                  userToggledPinRef.current = next;
                  return next;
                });
                setStatusError('');
              }}
              className="min-h-[46px] px-3 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 disabled:opacity-40 border border-white/25 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-white/85 shrink-0" />
              <span>Use PIN</span>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
