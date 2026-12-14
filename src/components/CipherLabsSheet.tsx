import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Check,
  Eye,
  FlaskConical,
  KeyRound,
  PenTool,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useCipher, useRegisterModal } from '../context/CipherContext';
import { compressAvatarFile } from '../lib/media';
import { BubblePhysicsType } from '../types/cipher';
import { Avatar, CIPHER_PRESET_AVATARS } from './Avatar';
import { HandwritingFontStudio } from './HandwritingFontStudio';
import { Portal } from './Portal';
import { WaterDropSegmented } from './WaterDropSegmented';
import { WaterDropToggle } from './WaterDropToggle';

export type CipherLabsTab = 'decoy' | 'panic' | 'onedp' | 'fonts' | 'physics';

interface CipherLabsSheetProps {
  open: boolean;
  onClose: () => void;
  initialTab?: CipherLabsTab;
}

const LAB_TABS: {
  id: CipherLabsTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'decoy', label: 'Decoy Vault', icon: KeyRound },
  { id: 'panic', label: 'Panic Shake', icon: ShieldAlert },
  { id: 'onedp', label: 'One-Time DP', icon: Eye },
  { id: 'fonts', label: 'Typewriter & Ink', icon: PenTool },
  { id: 'physics', label: 'Bubble Physics', icon: Sparkles },
];

const PHYSICS_OPTIONS: {
  id: BubblePhysicsType;
  label: string;
  description: string;
}[] = [
  { id: 'off', label: 'Off', description: 'Standard crisp motion without extra physics.' },
  { id: 'bounce', label: 'Bounce', description: 'Drops smoothly into place when sending messages.' },
  { id: 'wobble', label: 'Wobble', description: 'Subtle gelatinous tilt on incoming replies.' },
  { id: 'float', label: 'Float', description: 'Weightless ambient drift (also defaults in Lover Mode).' },
  { id: 'shake', label: 'Shake', description: 'Impact tremor on emphasized messages with "!!".' },
  { id: 'pop', label: 'Pop', description: 'Tactile elastic scale pop on new bubbles.' },
];

export const CipherLabsSheet: React.FC<CipherLabsSheetProps> = ({
  open,
  onClose,
  initialTab = 'decoy',
}) => {
  useRegisterModal(open);

  const {
    myPrivateUser,
    myPublicUser,
    hasDecoyPin,
    isDecoyActive,
    enterDecoyMode,
    exitDecoyMode,
    setupDecoyPin,
    toggleDecoyVault,
    updatePanicShake,
    updateOneTimeDp,
    dpViewers,
    resetDpViews,
    updateBubblePhysics,
    resetCipherLabsDefaults,
  } = useCipher();

  const [activeTab, setActiveTab] = useState<CipherLabsTab>(initialTab);
  const [decoyPinInput, setDecoyPinInput] = useState('');
  const [decoyMsg, setDecoyMsg] = useState('');
  const [decoyError, setDecoyError] = useState('');
  const [motionNotice, setMotionNotice] = useState('');
  const [dpNotice, setDpNotice] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [previewReplayKey, setPreviewReplayKey] = useState(0);

  const handleResetAllLabs = async () => {
    await resetCipherLabsDefaults();
    setResetNotice('All Cipher Labs options reset to default.');
    window.setTimeout(() => setResetNotice(''), 3000);
  };

  const backupUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setDecoyError('');
      setDecoyMsg('');
      setMotionNotice('');
      setDpNotice('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const decoyEnabled = Boolean(myPrivateUser?.decoyEnabled);
  const panicShakeEnabled = Boolean(myPrivateUser?.panicShakeEnabled);
  const panicSensitivity = myPrivateUser?.panicShakeSensitivity || 'medium';
  const floatingPanicEnabled = Boolean(myPrivateUser?.floatingPanicButtonEnabled);
  const oneTimeDpEnabled = Boolean(
    myPrivateUser?.oneTimeDpEnabled ?? myPublicUser?.oneTimeDpEnabled
  );
  const backupPhotoUrl =
    myPrivateUser?.backupPhotoUrl ?? myPublicUser?.backupPhotoUrl ?? '';
  const activePhysics: BubblePhysicsType = myPrivateUser?.bubblePhysics || 'off';
  const physicsScope = myPrivateUser?.bubblePhysicsScope || 'global';

  const handleSaveDecoyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setDecoyError('');
    setDecoyMsg('');
    const res = await setupDecoyPin(decoyPinInput.trim());
    if (!res.ok) {
      setDecoyError(res.message || 'Unable to set Decoy PIN.');
      return;
    }
    setDecoyPinInput('');
    setDecoyMsg('Decoy PIN saved & armed.');
  };

  const handleEnableIosMotion = async () => {
    setMotionNotice('');
    const DevMotion = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DevMotion && typeof DevMotion.requestPermission === 'function') {
      try {
        const res = await DevMotion.requestPermission();
        setMotionNotice(
          res === 'granted'
            ? 'Motion sensor access granted.'
            : 'Motion sensor permission declined.'
        );
      } catch {
        setMotionNotice('Could not request motion sensor permission here.');
      }
    } else {
      setMotionNotice('Motion sensor is active natively in this browser.');
    }
  };

  const handleUploadBackupDp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAvatarFile(file);
      await updateOneTimeDp({ backupPhotoUrl: compressed });
      setDpNotice('Backup photo updated.');
    } catch (err) {
      setDpNotice(
        err instanceof Error ? err.message : 'Unable to upload backup photo.'
      );
    }
  };

  const handleResetViews = async () => {
    await resetDpViews();
    setDpNotice('Reset fullscreen view counters for all peers.');
  };

  const physicsPreviewClass =
    activePhysics === 'bounce'
      ? 'bubble-physics-bounce'
      : activePhysics === 'wobble'
      ? 'bubble-physics-wobble'
      : activePhysics === 'float'
      ? 'bubble-physics-float'
      : activePhysics === 'shake'
      ? 'bubble-physics-shake'
      : activePhysics === 'pop'
      ? 'bubble-physics-pop'
      : '';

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
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Cipher Labs"
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[30px] border border-slate-200/70 dark:border-white/15 bg-white/95 dark:bg-[#09121e]/95 backdrop-blur-2xl text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/70 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0">
                    <FlaskConical className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold truncate">
                      Cipher Labs
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Experimental privacy, ink studio &amp; motion physics
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Cipher Labs"
                  className="min-h-[44px] min-w-[44px] rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tilted-Surface Liquid Lab Navigation Strip */}
              <div className="px-4 py-2.5 border-b border-slate-200/60 dark:border-white/10 shrink-0">
                <WaterDropSegmented<CipherLabsTab>
                  ariaLabel="Cipher Labs sections"
                  layout="row"
                  size="md"
                  value={activeTab}
                  onChange={(tabId) => setActiveTab(tabId)}
                  options={LAB_TABS.map((tab) => {
                    const Icon = tab.icon;
                    return {
                      id: tab.id,
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{tab.label}</span>
                        </span>
                      ),
                    };
                  })}
                />
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {activeTab === 'decoy' && (
                  <div key="lab-decoy" className="cipher-panel-enter space-y-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold">
                          Decoy Vault Mode
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Entering your Decoy PIN opens a clean, empty Locked/Vault workspace stored locally on this device so no sensitive chats are visible or leaked.
                        </p>
                      </div>
                      <WaterDropToggle
                        ariaLabel="Decoy Vault Mode"
                        checked={decoyEnabled}
                        onChange={() => toggleDecoyVault(!decoyEnabled)}
                      />
                    </div>

                    {!isDecoyActive && (
                      <form
                        onSubmit={handleSaveDecoyPin}
                        className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="decoy-pin-input"
                            className="text-sm font-bold"
                          >
                            {hasDecoyPin ? 'Update Decoy PIN (6–12 Digits)' : 'Set Decoy PIN (6–12 Digits)'}
                          </label>
                          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-300">
                            {hasDecoyPin ? 'Configured' : 'Not set'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            id="decoy-pin-input"
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={12}
                            value={decoyPinInput}
                            onChange={(e) => {
                              setDecoyPinInput(
                                e.target.value.replace(/[^0-9]/g, '').slice(0, 12)
                              );
                              setDecoyError('');
                              setDecoyMsg('');
                            }}
                            placeholder="6–12 digits (local scrypt)"
                            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 text-sm font-mono-tabular tracking-[0.2em] outline-none focus:border-emerald-400"
                          />
                          <button
                            type="submit"
                            className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer shrink-0"
                          >
                            Save PIN
                          </button>
                        </div>
                        {decoyError && (
                          <p className="text-xs font-medium text-rose-600 dark:text-rose-300">
                            {decoyError}
                          </p>
                        )}
                        {decoyMsg && (
                          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-300">
                            {decoyMsg}
                          </p>
                        )}
                      </form>
                    )}

                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold">
                          {isDecoyActive
                            ? 'Currently in Decoy Workspace'
                            : 'Preview Guest Workspace'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {isDecoyActive
                            ? 'Return to the lock screen to unlock with your real credentials.'
                            : 'Inspect what someone sees when unlocking with your Decoy PIN.'}
                        </p>
                      </div>
                      {isDecoyActive ? (
                        <button
                          type="button"
                          onClick={() => {
                            exitDecoyMode();
                            onClose();
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Exit Decoy
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            enterDecoyMode();
                            onClose();
                          }}
                          className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200 dark:hover:bg-white/15 text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Preview Decoy
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'panic' && (
                  <div key="lab-panic" className="cipher-panel-enter space-y-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold">
                          Panic Shake Lockdown
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Two quick shakes within 1.5s wipe active thread view, lock the vault, and reset page title.
                        </p>
                      </div>
                      <WaterDropToggle
                        ariaLabel="Panic Shake Lockdown"
                        checked={panicShakeEnabled}
                        onChange={() =>
                          updatePanicShake({
                            panicShakeEnabled: !panicShakeEnabled,
                          })
                        }
                      />
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Shake Sensitivity
                      </p>
                      <WaterDropSegmented<'low' | 'medium' | 'high'>
                        ariaLabel="Shake Sensitivity"
                        layout="grid-3"
                        size="md"
                        value={panicSensitivity}
                        onChange={(lvl) =>
                          updatePanicShake({
                            panicShakeSensitivity: lvl,
                          })
                        }
                        options={[
                          { id: 'low', label: 'Low (>25)' },
                          { id: 'medium', label: 'Medium (>18)' },
                          { id: 'high', label: 'High (>12)' },
                        ]}
                      />
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold">
                          Discreet Floating Panic Button
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Shows an instant one-tap lockdown control on desktops and touch devices.
                        </p>
                      </div>
                      <WaterDropToggle
                        ariaLabel="Discreet Floating Panic Button"
                        checked={floatingPanicEnabled}
                        onChange={() =>
                          updatePanicShake({
                            floatingPanicButtonEnabled: !floatingPanicEnabled,
                          })
                        }
                      />
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleEnableIosMotion}
                        className="min-h-[44px] flex-1 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/12 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Activity className="w-4 h-4 text-emerald-500" />
                        Enable Motion Sensor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          window.dispatchEvent(
                            new CustomEvent('cipher-panic-trigger')
                          );
                        }}
                        className="min-h-[44px] flex-1 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        Test Panic Sequence
                      </button>
                    </div>
                    {motionNotice && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {motionNotice}
                      </p>
                    )}
                  </div>
                )}

                {activeTab === 'onedp' && (
                  <div key="lab-onedp" className="cipher-panel-enter space-y-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold">
                          One-Time DP Protection
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          After a contact opens your profile photo fullscreen 3 times, they silently see your Backup DP instead.
                        </p>
                      </div>
                      <WaterDropToggle
                        ariaLabel="One-Time DP Protection"
                        checked={oneTimeDpEnabled}
                        onChange={() =>
                          updateOneTimeDp({
                            oneTimeDpEnabled: !oneTimeDpEnabled,
                          })
                        }
                      />
                    </div>

                    {/* Backup DP Picker */}
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            name={myPublicUser?.username || 'Backup'}
                            photoURL={backupPhotoUrl || undefined}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold">Backup Profile Photo</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {backupPhotoUrl
                                ? 'Shown after 3 fullscreen opens'
                                : 'Using default glass monogram avatar'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            ref={backupUploadRef}
                            type="file"
                            accept="image/*"
                            onChange={handleUploadBackupDp}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => backupUploadRef.current?.click()}
                            className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Upload
                          </button>
                          {backupPhotoUrl && (
                            <button
                              type="button"
                              onClick={() => updateOneTimeDp({ backupPhotoUrl: '' })}
                              className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                        {CIPHER_PRESET_AVATARS.map((preset) => {
                          const selected = backupPhotoUrl === preset.value;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                updateOneTimeDp({ backupPhotoUrl: preset.value })
                              }
                              title={`Use ${preset.label}`}
                              className={`p-1 rounded-2xl border transition-transform cursor-pointer shrink-0 ${
                                selected
                                  ? 'border-emerald-500 scale-105 bg-emerald-500/15'
                                  : 'border-transparent hover:border-white/20'
                              }`}
                            >
                              <Avatar
                                name={preset.label}
                                photoURL={preset.value}
                                size="md"
                              />
                            </button>
                          );
                        })}
                      </div>
                      {dpNotice && (
                        <p className="text-xs text-emerald-600 dark:text-emerald-300">
                          {dpNotice}
                        </p>
                      )}
                    </div>

                    {/* Peer View Summary */}
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-emerald-500" />
                          <h3 className="text-sm font-bold">
                            Peer Fullscreen Views ({dpViewers.length})
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={handleResetViews}
                          disabled={dpViewers.length === 0}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/12 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset Views for All
                        </button>
                      </div>

                      {dpViewers.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          No peer has opened your profile photo fullscreen yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                          {dpViewers.map((viewer) => (
                            <div
                              key={viewer.viewerUid}
                              className="py-2 flex items-center justify-between text-xs"
                            >
                              <span className="font-semibold">
                                {viewer.viewerUsername
                                  ? `@${viewer.viewerUsername}`
                                  : `Member ${viewer.viewerUid.slice(0, 6)}`}
                              </span>
                              <span
                                className={`font-mono-tabular ${
                                  viewer.viewCount >= 3
                                    ? 'text-amber-500 dark:text-amber-300 font-semibold'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {viewer.viewCount} / 3 views
                                {viewer.viewCount >= 3 ? ' · Backup active' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'fonts' && (
                  <div key="lab-fonts" className="cipher-panel-enter">
                    <HandwritingFontStudio />
                  </div>
                )}

                {activeTab === 'physics' && (
                  <div key="lab-physics" className="cipher-panel-enter space-y-4">
                    {/* Scope */}
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Application Scope
                        </p>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Override individual chats inside Chat Info
                        </span>
                      </div>
                      <WaterDropSegmented<'global' | 'chat'>
                        ariaLabel="Bubble Physics Scope"
                        layout="grid-2"
                        size="md"
                        value={physicsScope}
                        onChange={(s) =>
                          updateBubblePhysics({ bubblePhysicsScope: s })
                        }
                        options={[
                          { id: 'global', label: 'All Chats (Global)' },
                          { id: 'chat', label: 'Per-Chat Custom' },
                        ]}
                      />
                    </div>

                    {/* Effect Selector */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {PHYSICS_OPTIONS.map((opt) => {
                        const selected = activePhysics === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              updateBubblePhysics({ bubblePhysics: opt.id });
                              setPreviewReplayKey((k) => k + 1);
                            }}
                            className={`min-h-[58px] p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-emerald-500 bg-emerald-500/15'
                                : 'border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold">{opt.label}</span>
                              {selected && (
                                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Interactive Preview */}
                    <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-black/30 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Interactive Physics Preview
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewReplayKey((k) => k + 1)}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-200 text-xs font-semibold cursor-pointer"
                        >
                          Replay Motion
                        </button>
                      </div>

                      <div
                        key={previewReplayKey}
                        className="flex flex-col gap-2.5"
                      >
                        <div
                          className={`self-start max-w-[80%] rounded-[20px] rounded-bl-md bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs shadow-sm ${
                            activePhysics === 'wobble' ||
                            activePhysics === 'float' ||
                            activePhysics === 'pop'
                              ? physicsPreviewClass
                              : ''
                          }`}
                        >
                          Feeling weightless in Cipher Labs
                        </div>
                        <div
                          className={`self-end max-w-[80%] rounded-[20px] rounded-br-md bg-emerald-500 text-slate-950 px-3.5 py-2 text-xs font-medium shadow-sm ${
                            activePhysics === 'shake'
                              ? 'bubble-physics-shake'
                              : physicsPreviewClass
                          }`}
                        >
                          Physics active!! Look at that motion
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer / Reset Action */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200/70 dark:border-white/15 bg-slate-50/70 dark:bg-black/20 shrink-0">
                {resetNotice ? (
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                    {resetNotice}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Restores pristine settings across Decoy, Panic, DP, Fonts &amp; Physics.
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleResetAllLabs}
                  className="min-h-[40px] px-4 rounded-xl border border-rose-300/50 dark:border-rose-400/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  Reset All Labs to Default
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};
