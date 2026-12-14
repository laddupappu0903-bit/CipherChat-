import React, { useState } from 'react';
import { Lock, Fingerprint, Sparkles, Mail } from 'lucide-react';
import { useCipher } from '../context/CipherContext';
import { WaterDropSegmented } from './WaterDropSegmented';

const AppleLogo: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
  </svg>
);

export const AuthGate: React.FC = () => {
  const {
    signInWithApple,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
  } = useCipher();
  const [loadingMethod, setLoadingMethod] = useState<
    null | 'apple' | 'google' | 'email'
  >(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  const handleAppleSignIn = async () => {
    setLoadingMethod('apple');
    setError('');
    setNotice('');
    try {
      await signInWithApple();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in with Apple right now.'
      );
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoadingMethod('google');
    setError('');
    setNotice('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passwordInput) return;
    setLoadingMethod('email');
    setError('');
    setNotice('');
    try {
      if (emailMode === 'signin') {
        await signInWithEmail(emailInput, passwordInput);
      } else {
        const res = await registerWithEmail(emailInput, passwordInput);
        if (res.needsVerification) {
          setNotice(
            'Verification email sent. Check your inbox and verify before signing in.'
          );
          setEmailMode('signin');
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in with email.'
      );
    } finally {
      setLoadingMethod(null);
    }
  };

  const busy = loadingMethod !== null;

  return (
    <div className="relative min-h-dvh w-full flex items-center justify-center p-5 overflow-y-auto overscroll-contain bg-[#060B12] text-white pt-safe pb-safe">
      {/* Ambient Cipher Glass Backdrop */}
      <img
        src="/src/assets/images/cipher_glass_wallpaper_1796779568499.jpg"
        alt="CipherChat Backdrop"
        className="fixed inset-0 w-full h-full object-cover opacity-75 blur-lg scale-105 pointer-events-none"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.2), transparent 50%), radial-gradient(circle at 80% 75%, rgba(56, 189, 248, 0.16), transparent 55%), rgba(5, 10, 16, 0.65)',
        }}
      />

      <div className="cipher-glass-card cipher-glass-refraction relative z-10 max-w-md w-full rounded-[34px] p-7 sm:p-8 text-center my-auto">
        <div className="cipher-droplet-breathe cipher-glass-lens cipher-glass-refraction w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-5">
          <svg
            viewBox="0 0 32 32"
            className="w-9 h-9 text-emerald-300"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 3L26 7.5V15.5C26 21.8 21.7 27.1 16 29C10.3 27.1 6 21.8 6 15.5V7.5L16 3Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="15" r="3.2" stroke="currentColor" strokeWidth="2" />
            <path
              d="M16 18.2V21.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <h1 className="font-display text-3xl font-bold tracking-tight text-white text-balance">
          CipherChat
        </h1>
        <p className="mt-2 text-sm text-white/80 leading-relaxed">
          Private end-to-end encrypted messaging with two-level Vault Lock, Vanish controls, and 24-hour Moments.
        </p>

        <div className="mt-6 space-y-2.5 text-left">
          <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white/10 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-md">
            <span className="text-xs text-white/90 font-medium">
              Device-generated ECDH P-256 + AES-256-GCM encryption
            </span>
          </div>
          <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white/10 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-md">
            <Fingerprint className="w-5 h-5 text-cyan-300 shrink-0" />
            <span className="text-xs text-white/90">
              Two-level Biometric Vault Lock & Sealed Chats
            </span>
          </div>
          <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white/10 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-md">
            <Sparkles className="w-5 h-5 text-violet-300 shrink-0" />
            <span className="text-xs text-white/90">
              24-hour Moments, Message Trace & Vanish controls
            </span>
          </div>
        </div>

        {error && (
          <p className="mt-4 text-xs text-rose-300 bg-rose-500/15 border border-rose-400/25 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        {notice && (
          <p className="mt-4 text-xs text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 rounded-xl px-3 py-2">
            {notice}
          </p>
        )}

        <div className="mt-6 space-y-2.5">
          {/* Continue with Apple */}
          <button
            type="button"
            onClick={handleAppleSignIn}
            disabled={busy}
            className="w-full min-h-[48px] px-5 py-3 rounded-[12px] bg-[#000000] hover:bg-[#141414] text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] border border-white/20 shadow-[0_10px_24px_rgba(0,0,0,0.45)] cursor-pointer disabled:opacity-60"
          >
            <AppleLogo className="w-4 h-4 shrink-0" />
            <span>
              {loadingMethod === 'apple'
                ? 'Connecting Apple ID...'
                : 'Continue with Apple'}
            </span>
          </button>

          {/* Continue with Google */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="cipher-water-btn w-full min-h-[48px] px-5 py-3 rounded-[14px] text-slate-950 font-semibold text-sm flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              {loadingMethod === 'google'
                ? 'Unlocking Identity...'
                : 'Continue with Google'}
            </span>
          </button>

          {/* Continue with Email */}
          <button
            type="button"
            onClick={() => {
              setShowEmailForm((v) => !v);
              setError('');
              setNotice('');
            }}
            className="w-full min-h-[44px] px-4 py-2 rounded-[12px] bg-white/8 hover:bg-white/12 border border-white/15 text-white/85 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-emerald-300" />
            <span>
              {showEmailForm ? 'Hide Email Login' : 'Continue with Email'}
            </span>
          </button>

          {showEmailForm && (
            <form
              onSubmit={handleEmailSubmit}
              className="mt-2 p-3.5 rounded-2xl bg-black/35 border border-white/15 space-y-2.5 text-left"
            >
              <WaterDropSegmented<'signin' | 'signup'>
                ariaLabel="Email authentication mode"
                layout="grid-2"
                size="xs"
                variant="dark"
                value={emailMode}
                onChange={(m) => setEmailMode(m)}
                options={[
                  { id: 'signin', label: 'Sign In' },
                  { id: 'signup', label: 'Create Account' },
                ]}
              />
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Email address"
                className="w-full h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
              />
              <input
                type="password"
                required
                minLength={8}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password (8+ characters)"
                className="w-full h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[42px] rounded-xl bg-white/18 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {loadingMethod === 'email'
                  ? 'Signing in...'
                  : emailMode === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>
          )}

        </div>
      </div>
    </div>
  );
};
