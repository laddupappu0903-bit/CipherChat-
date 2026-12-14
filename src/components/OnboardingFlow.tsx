import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  LogOut,
  X,
} from 'lucide-react';
import { useCipher, UsernameCheckResult } from '../context/CipherContext';
import { compressAvatarFile } from '../lib/media';
import { sanitizeUsernameInput } from '../lib/usernames';
import {
  Avatar,
  CIPHER_PRESET_AVATARS,
  PresetAvatarArtwork,
} from './Avatar';

type OnboardingStep = 1 | 2 | 3 | 4;

export const OnboardingFlow: React.FC = () => {
  const {
    firebaseUser,
    myPrivateUser,
    myPublicUser,
    checkUsernameAvailability,
    completeOnboarding,
    signOutUser,
  } = useCipher();

  const [step, setStep] = useState<OnboardingStep>(1);
  const needsDisplayName =
    myPrivateUser?.auth_provider === 'apple' &&
    !firebaseUser?.displayName?.trim() &&
    (!myPublicUser?.displayName ||
      myPublicUser.displayName === 'Cipher Member');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<UsernameCheckResult | null>(
    null
  );

  // Step 3 DP state
  const [photoURL, setPhotoURL] = useState('');
  const [dpSubMode, setDpSubMode] = useState<'none' | 'camera' | 'avatars'>(
    'none'
  );
  const [dpError, setDpError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Live debounced availability check on Step 2
  useEffect(() => {
    const clean = sanitizeUsernameInput(usernameInput);
    if (!clean) {
      setCheckResult(null);
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(clean);
        if (!cancelled) {
          setCheckResult(res);
        }
      } catch {
        if (!cancelled) {
          setCheckResult(null);
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [usernameInput, checkUsernameAvailability]);

  // Camera stream lifecycle for Step 3 Take Photo
  const stopCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
  };

  useEffect(() => {
    if (step !== 3 || dpSubMode !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setDpError('');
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
        setDpError(
          'Camera unavailable here. Choose from Gallery or Pick an Avatar.'
        );
        setDpSubMode('none');
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [step, dpSubMode]);

  const handleCaptureCamera = () => {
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
    setPhotoURL(canvas.toDataURL('image/jpeg', 0.78));
    stopCamera();
    setDpSubMode('none');
  };

  const handleGalleryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDpError('');
    try {
      const compressed = await compressAvatarFile(file);
      setPhotoURL(compressed);
      setDpSubMode('none');
    } catch (err) {
      setDpError(
        err instanceof Error ? err.message : 'Could not load image.'
      );
    }
  };

  const handleFinishOnboarding = async () => {
    if (!checkResult?.ok) return;
    setSaving(true);
    setSubmitError('');
    try {
      await completeOnboarding({
        username: checkResult.normalized,
        photoURL,
        displayName: displayNameInput.trim() || undefined,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to save profile. Please try again.'
      );
      setSaving(false);
    }
  };

  const finalHandle = checkResult?.normalized || usernameInput;

  return (
    <div className="relative flex items-center justify-center min-h-dvh w-full overflow-y-auto overscroll-contain px-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] cipher-ambient-bg text-slate-900 dark:text-white">
      {/* Caustic depth orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="cipher-caustic-orb absolute -top-24 -left-16 w-[380px] h-[380px] rounded-full opacity-45 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(16, 185, 129, 0.36) 0%, rgba(56, 189, 248, 0.16) 55%, transparent 75%)',
          }}
        />
        <div
          className="cipher-caustic-orb absolute -bottom-24 -right-16 w-[400px] h-[400px] rounded-full opacity-40 blur-3xl"
          style={{
            animationDelay: '-5s',
            background:
              'radial-gradient(circle, rgba(59, 130, 246, 0.34) 0%, rgba(168, 85, 247, 0.22) 55%, transparent 75%)',
          }}
        />
      </div>

      {/* Main Cipher Glass Onboarding Card */}
      <div className="relative z-10 w-full max-w-md cipher-glass-card cipher-glass-refraction rounded-[34px] p-6 sm:p-8 text-slate-900 dark:text-white">
        {/* Progress Dots + Switch Account */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-1.5">
            {([1, 2, 3, 4] as OnboardingStep[]).map((s) => (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  s === step
                    ? 'w-7 bg-emerald-400'
                    : s < step
                    ? 'w-3 bg-emerald-500/60'
                    : 'w-3 bg-slate-400/30 dark:bg-white/20'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-slate-500 dark:text-white/60 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="text-center space-y-6 py-4"
            >
              <div className="cipher-droplet-breathe cipher-glass-lens cipher-glass-refraction w-20 h-20 mx-auto rounded-[26px] flex items-center justify-center">
                <ShieldCheck className="relative z-10 w-10 h-10 text-emerald-400" />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  Welcome to CipherChat
                </h1>
                <p className="text-sm text-slate-600 dark:text-white/70 leading-relaxed">
                  Private end-to-end encrypted messaging using only your unique{' '}
                  <span className="text-emerald-500 dark:text-emerald-300 font-semibold">
                    @username
                  </span>
                  —zero personal numbers required.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="cipher-water-btn w-full min-h-[50px] rounded-2xl text-slate-950 font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="space-y-5"
            >
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Claim Your @username
                </h2>
                <p className="text-xs text-slate-600 dark:text-white/65 mt-1">
                  3–20 characters: lowercase letters, numbers, _ or .
                </p>
              </div>

              <div className="space-y-2.5">
                {needsDisplayName && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-white/70 mb-1">
                      Display Name (optional)
                    </label>
                    <input
                      type="text"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder="How friends recognize you (defaults to @username)"
                      maxLength={80}
                      className="w-full h-11 px-4 rounded-2xl cipher-glass-surface text-sm font-medium placeholder:text-slate-400 dark:placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
                    />
                  </div>
                )}

                <div className="relative flex items-center">
                  <span className="absolute left-4 font-display font-bold text-lg text-emerald-500 dark:text-emerald-300 pointer-events-none">
                    @
                  </span>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) =>
                      setUsernameInput(sanitizeUsernameInput(e.target.value))
                    }
                    placeholder="username"
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={20}
                    className="w-full h-13 pl-9 pr-4 rounded-2xl cipher-glass-surface text-base font-medium placeholder:text-slate-400 dark:placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
                  />
                </div>

                {/* Live Availability Feedback */}
                <div className="min-h-[24px] px-1 flex items-center justify-between text-xs">
                  {checking ? (
                    <span className="text-slate-500 dark:text-white/60">
                      Checking availability...
                    </span>
                  ) : checkResult ? (
                    <span
                      className={`font-semibold ${
                        checkResult.ok
                          ? 'text-emerald-500 dark:text-emerald-300'
                          : 'text-rose-500 dark:text-rose-300'
                      }`}
                    >
                      {checkResult.message}
                    </span>
                  ) : (
                    <span className="text-slate-400 dark:text-white/45">
                      Case-insensitive & globally unique
                    </span>
                  )}
                </div>

                {/* 3 Suggestions when Taken or Reserved */}
                {checkResult &&
                  !checkResult.ok &&
                  (checkResult.status === 'taken' ||
                    checkResult.status === 'reserved') &&
                  checkResult.suggestions.length > 0 && (
                    <div className="rounded-2xl p-3 bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-white/65">
                        Try an available alternative:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {checkResult.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => setUsernameInput(sug)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/35 text-emerald-700 dark:text-emerald-200 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            @{sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[48px] px-5 rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={checking || !checkResult?.ok}
                  onClick={() => setStep(3)}
                  className="cipher-water-btn flex-1 min-h-[48px] rounded-2xl disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="space-y-5"
            >
              <div className="text-center">
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Choose Your Profile Photo
                </h2>
                <p className="text-xs text-slate-600 dark:text-white/65 mt-1">
                  Pick a Cipher Glass avatar or upload a photo for @{finalHandle}
                </p>
              </div>

              {/* Big Circle Preview or Live Camera Feed */}
              <div className="flex flex-col items-center gap-3">
                {dpSubMode === 'camera' ? (
                  <div className="relative w-44 h-44 rounded-full overflow-hidden border-2 border-emerald-400 shadow-xl bg-black">
                    <video
                      ref={cameraVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleCaptureCamera}
                        className="px-3.5 py-1.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-bold shadow cursor-pointer"
                      >
                        Capture
                      </button>
                      <button
                        type="button"
                        onClick={() => setDpSubMode('none')}
                        className="p-1.5 rounded-full bg-black/65 text-white cursor-pointer"
                        aria-label="Cancel Camera"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-1.5 rounded-full cipher-glass-ring-unread">
                    <div className="rounded-full p-1 bg-[#EBF1F7] dark:bg-[#08101C]">
                      <Avatar
                        name={`@${finalHandle}`}
                        photoURL={photoURL}
                        size="2xl"
                      />
                    </div>
                  </div>
                )}

                {dpError && (
                  <p className="text-xs text-rose-400 text-center">{dpError}</p>
                )}
              </div>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleGalleryUpload}
                className="hidden"
              />

              {/* 4 DP Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDpSubMode('camera')}
                  className="min-h-[44px] px-3 rounded-2xl cipher-glass-surface text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-105"
                >
                  <Camera className="w-4 h-4 text-emerald-400" />
                  Take Photo
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] px-3 rounded-2xl cipher-glass-surface text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-105"
                >
                  <ImageIcon className="w-4 h-4 text-cyan-400" />
                  Choose from Gallery
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDpSubMode((m) => (m === 'avatars' ? 'none' : 'avatars'))
                  }
                  className={`min-h-[44px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    dpSubMode === 'avatars'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'cipher-glass-surface hover:brightness-105'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  Pick Avatar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoURL('');
                    setDpSubMode('none');
                    setStep(4);
                  }}
                  className="min-h-[44px] px-3 rounded-2xl bg-black/5 dark:bg-white/8 text-xs font-semibold text-slate-600 dark:text-white/75 hover:bg-black/10 dark:hover:bg-white/14 cursor-pointer"
                >
                  Skip for now
                </button>
              </div>

              {/* 8 Preset Cipher Glass Avatars Grid */}
              <AnimatePresence>
                {dpSubMode === 'avatars' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-4 gap-2.5 p-3 rounded-2xl bg-black/5 dark:bg-white/6 border border-black/5 dark:border-white/10">
                      {CIPHER_PRESET_AVATARS.map((preset) => {
                        const selected = photoURL === preset.value;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setPhotoURL(preset.value)}
                            className={`relative aspect-square rounded-full overflow-hidden border-2 transition-transform active:scale-95 cursor-pointer ${
                              selected
                                ? 'border-emerald-400 ring-2 ring-emerald-400/50 scale-105'
                                : 'border-white/20 hover:border-white/50'
                            }`}
                            title={preset.label}
                          >
                            <PresetAvatarArtwork preset={preset} />
                            {selected && (
                              <span className="absolute inset-0 bg-black/25 flex items-center justify-center text-white">
                                <Check className="w-4 h-4" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[48px] px-5 rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="cipher-water-btn flex-1 min-h-[48px] rounded-2xl text-slate-950 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="text-center space-y-6 py-2"
            >
              <div className="flex justify-center">
                <div className="p-1.5 rounded-full cipher-glass-ring-unread">
                  <div className="rounded-full p-1 bg-[#EBF1F7] dark:bg-[#08101C]">
                    <Avatar
                      name={`@${finalHandle}`}
                      photoURL={photoURL}
                      size="2xl"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500 dark:text-emerald-300">
                  Identity Ready
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  You&apos;re @{finalHandle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-white/65">
                  Friends can find and add you exclusively using @{finalHandle}.
                </p>
              </div>

              {submitError && (
                <p className="text-xs text-rose-400 bg-rose-500/12 border border-rose-400/25 rounded-xl px-3 py-2">
                  {submitError}
                </p>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep(3)}
                  className="min-h-[50px] px-5 rounded-2xl bg-black/5 dark:bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleFinishOnboarding}
                  className="cipher-water-btn flex-1 min-h-[50px] rounded-2xl disabled:opacity-60 text-slate-950 font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {saving ? 'Entering Vault...' : 'Enter CipherChat'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
