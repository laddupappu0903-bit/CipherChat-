import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Palette,
  Lock,
  Sparkles,
  Check,
  X,
} from 'lucide-react';
import { Portal } from './Portal';
import { WaterDropSegmented } from './WaterDropSegmented';

interface UserGuideSlidesheetProps {
  onClose: () => void;
}

const GUIDE_SLIDES = [
  {
    title: 'Welcome to CipherChat',
    subtitle: 'Zero-Knowledge End-to-End Encrypted Messenger',
    description:
      'Your messages, media, and voice notes are secured with AES-256-GCM and ECDH P-256 keys generated strictly in your browser. Your private keys never touch any server.',
    icon: ShieldCheck,
    badge: 'AES-256-GCM E2EE',
    accentColor: '#10b981',
  },
  {
    title: 'My Space & Fluid Optics',
    subtitle: 'Unified Theme & Customization Engine',
    description:
      'Customize your chat wallpapers, glass bubble shapes, fonts, and tick styles with 10 signature presets and 60fps water-droplet refraction physics.',
    icon: Palette,
    badge: '10 Signature Presets',
    accentColor: '#38bdf8',
  },
  {
    title: 'Whisper Mask & Privacy Veil',
    subtitle: 'Anti-Shoulder-Surfing & On-Device Security',
    description:
      'Use the Dewdrop Lens magnifier for privacy in public, trigger the on-device Nudity Shield (Veil Guard), and send Peek-Once secrets or Time-Locked capsules.',
    icon: Sparkles,
    badge: 'Veil Guard & Dewdrop Lens',
    accentColor: '#8b5cf6',
  },
  {
    title: 'Vault Lock & Decoy PIN',
    subtitle: 'Multi-Tier Defense & Duress Protection',
    description:
      'Secure your workspace with a 6+ digit Vault PIN, hardware biometrics (Fingerprint / Face ID), and a second Decoy PIN that opens a clean empty workspace under duress.',
    icon: Lock,
    badge: 'Duress Protection',
    accentColor: '#f59e0b',
  },
];

export const UserGuideSlidesheet: React.FC<UserGuideSlidesheetProps> = ({
  onClose,
}) => {
  const [currentStep, setCurrentStep] = useState(0);

  const totalSteps = GUIDE_SLIDES.length;
  const slide = GUIDE_SLIDES[currentStep];
  const IconComponent = slide.icon;

  const handleNext = () => {
    if (currentStep < totalSteps - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((s) => s - 1);
    }
  };

  return (
    <Portal>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-xl text-slate-900 dark:text-slate-100"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-lg rounded-[36px] cipher-glass-card cipher-glass-refraction p-6 sm:p-8 shadow-2xl flex flex-col justify-between overflow-hidden"
        >
          {/* Top Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full animate-pulse"
                style={{ background: slide.accentColor }}
              />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono-tabular">
                Guide {currentStep + 1} of {totalSteps}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] rounded-full bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Skip Guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Slide Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="space-y-4 my-2"
            >
              <div
                className="w-16 h-16 rounded-3xl flex items-center justify-center shadow-lg border border-white/40 dark:border-white/20"
                style={{
                  background: `linear-gradient(135deg, ${slide.accentColor}28, ${slide.accentColor}68)`,
                  color: slide.accentColor,
                }}
              >
                <IconComponent className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold font-mono-tabular bg-white/12 border border-white/20 text-slate-700 dark:text-slate-200 backdrop-blur-md">
                  {slide.badge}
                </span>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  {slide.title}
                </h2>
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {slide.subtitle}
                </p>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                {slide.description}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Step Dots & Navigation Footer */}
          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
            {/* Dots */}
            <div className="flex items-center gap-1.5">
              {GUIDE_SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentStep(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === currentStep
                      ? 'w-6 bg-emerald-500'
                      : 'w-2 bg-slate-300 dark:bg-white/20'
                  }`}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-2">
              {currentStep > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="min-h-[44px] px-4 rounded-2xl bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg transition-colors"
              >
                <span>{currentStep === totalSteps - 1 ? 'Get Started' : 'Next'}</span>
                {currentStep === totalSteps - 1 ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </Portal>
  );
};
