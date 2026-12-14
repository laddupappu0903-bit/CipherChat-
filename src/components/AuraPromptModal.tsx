import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, ShieldCheck, Check } from 'lucide-react';
import { useCipher, useRegisterModal } from '../context/CipherContext';
import { CipherAura } from '../types/cipher';
import { Avatar } from './Avatar';

export const AuraPromptModal: React.FC = () => {
  const { myPublicUser, updateCipherAura } = useCipher();
  const [selectedAura, setSelectedAura] = useState<CipherAura>('male');
  const [saving, setSaving] = useState(false);

  const needsAura =
    Boolean(myPublicUser?.username) && !myPublicUser?.cipherAura;

  useRegisterModal(needsAura);

  if (!needsAura) return null;

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await updateCipherAura(selectedAura);
    } catch {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="cipher-glass-card cipher-glass-refraction w-full max-w-md rounded-[32px] p-6 sm:p-7 text-slate-900 dark:text-white space-y-6 shadow-2xl"
      >
        <div className="text-center space-y-2">
          <div className="cipher-droplet-breathe cipher-glass-lens cipher-glass-refraction w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-emerald-400">
            <Sparkles className="relative z-10 w-7 h-7" />
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Choose Your Cipher Aura
          </h2>
          <p className="text-xs text-slate-600 dark:text-white/70 leading-relaxed">
            Select your profile light aura ring for encrypted chats, circles, and moments.
          </p>
        </div>

        {/* Live Preview Ring */}
        <div className="flex flex-col items-center gap-2">
          <div className="p-1.5 rounded-full">
            <Avatar
              name={myPublicUser?.displayName || '@member'}
              photoURL={myPublicUser?.photoURL}
              size="2xl"
              aura={selectedAura}
            />
          </div>
          <span className="text-xs font-semibold text-emerald-500 dark:text-emerald-300">
            {selectedAura === 'male' ? 'Cobalt Key · Male (Frosted Blue Glow)' : 'Blush Key · Female (Baby Pink Glow)'}
          </span>
        </div>

        {/* Selection Cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setSelectedAura('male')}
            className={`relative p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
              selectedAura === 'male'
                ? 'bg-sky-500/20 border-sky-400/80 ring-2 ring-sky-400/40'
                : 'cipher-glass-surface hover:border-white/30'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm">Cobalt Key</span>
              {selectedAura === 'male' && <Check className="w-4 h-4 text-sky-400" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-white/60">
              Male · Frosted Blue Glow Ring
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedAura('female')}
            className={`relative p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
              selectedAura === 'female'
                ? 'bg-pink-500/20 border-pink-400/80 ring-2 ring-pink-400/40'
                : 'cipher-glass-surface hover:border-white/30'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm">Blush Key</span>
              {selectedAura === 'female' && <Check className="w-4 h-4 text-pink-400" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-white/60">
              Female · Baby Pink Glow Ring
            </p>
          </button>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="cipher-water-btn w-full min-h-[50px] rounded-2xl text-slate-950 font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{saving ? 'Saving Aura...' : 'Confirm Aura & Enter Vault'}</span>
          </button>

          <p className="text-center text-[11px] text-slate-500 dark:text-white/40 font-mono-tabular">
            Developed By Savikshan · Cipher Architect
          </p>
        </div>
      </motion.div>
    </div>
  );
};
