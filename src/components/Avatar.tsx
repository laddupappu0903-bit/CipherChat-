import React from 'react';
import { CipherAura } from '../types/cipher';

export interface CipherPresetAvatar {
  id: string;
  value: string;
  label: string;
  bgFrom: string;
  bgMid: string;
  bgTo: string;
  accent: string;
}

export const CIPHER_PRESET_AVATARS: CipherPresetAvatar[] = [
  {
    id: 'prism',
    value: 'preset:prism',
    label: 'Prism',
    bgFrom: '#10b981',
    bgMid: '#06b6d4',
    bgTo: '#0f172a',
    accent: '#a7f3d0',
  },
  {
    id: 'aurora',
    value: 'preset:aurora',
    label: 'Aurora',
    bgFrom: '#34d399',
    bgMid: '#3b82f6',
    bgTo: '#1e1b4b',
    accent: '#99f6e4',
  },
  {
    id: 'nebula',
    value: 'preset:nebula',
    label: 'Nebula',
    bgFrom: '#a855f7',
    bgMid: '#6366f1',
    bgTo: '#090d16',
    accent: '#e9d5ff',
  },
  {
    id: 'solar',
    value: 'preset:solar',
    label: 'Solar',
    bgFrom: '#f59e0b',
    bgMid: '#ef4444',
    bgTo: '#1f1024',
    accent: '#fde68a',
  },
  {
    id: 'rose_lens',
    value: 'preset:rose_lens',
    label: 'Rose',
    bgFrom: '#fb7185',
    bgMid: '#ec4899',
    bgTo: '#240b1c',
    accent: '#fbcfe8',
  },
  {
    id: 'cobalt',
    value: 'preset:cobalt',
    label: 'Cobalt',
    bgFrom: '#38bdf8',
    bgMid: '#2563eb',
    bgTo: '#091124',
    accent: '#bae6fd',
  },
  {
    id: 'emerald',
    value: 'preset:emerald',
    label: 'Emerald',
    bgFrom: '#059669',
    bgMid: '#0d9488',
    bgTo: '#041c1a',
    accent: '#6ee7b7',
  },
  {
    id: 'obsidian',
    value: 'preset:obsidian',
    label: 'Obsidian',
    bgFrom: '#94a3b8',
    bgMid: '#475569',
    bgTo: '#0f172a',
    accent: '#f1f5f9',
  },
];

export const PresetAvatarArtwork: React.FC<{
  preset: CipherPresetAvatar;
  className?: string;
}> = React.memo(({ preset, className = 'w-full h-full' }) => {
  const gradId = `cg_${preset.id}`;
  const sheenId = `cs_${preset.id}`;
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      aria-label={preset.label}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={preset.bgFrom} />
          <stop offset="52%" stopColor={preset.bgMid} />
          <stop offset="100%" stopColor={preset.bgTo} />
        </linearGradient>
        <radialGradient id={sheenId} cx="30%" cy="25%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="45%" stopColor={preset.accent} stopOpacity="0.24" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
        </radialGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#${gradId})`} />
      <circle cx="60" cy="60" r="42" fill={`url(#${sheenId})`} />
      <circle
        cx="60"
        cy="60"
        r="34"
        fill="none"
        stroke="rgba(255,255,255,0.42)"
        strokeWidth="1.5"
      />
      <polygon
        points="60,26 86,60 60,94 34,60"
        fill="rgba(255,255,255,0.16)"
        stroke="rgba(255,255,255,0.58)"
        strokeWidth="1.6"
      />
      <circle cx="60" cy="60" r="10" fill={preset.accent} fillOpacity="0.88" />
    </svg>
  );
});

interface AvatarProps {
  name: string;
  photoURL?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  loverMode?: boolean;
  pulse?: 'live' | 'away' | 'cloaked';
  aura?: CipherAura | null;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-16 h-16 text-lg',
  '2xl': 'w-28 h-28 text-2xl',
};

const BEACON_SIZE_MAP = {
  sm: 'w-2.5 h-2.5 -right-0.5 -bottom-0.5 border-[1.5px]',
  md: 'w-3 h-3 right-0 bottom-0 border-2',
  lg: 'w-3.5 h-3.5 right-0.5 bottom-0.5 border-2',
  xl: 'w-3.5 h-3.5 right-0.5 bottom-0.5 border-2',
  '2xl': 'w-4 h-4 right-1.5 bottom-1.5 border-2',
};

export const Avatar: React.FC<AvatarProps> = React.memo(({
  name,
  photoURL,
  size = 'md',
  loverMode = false,
  pulse,
  aura,
  className = '',
}) => {
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [photoURL]);

  const cleanName = (name || 'C').replace(/^@+/, '');
  const initials = cleanName
    .split(/[\s._]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const preset = photoURL?.startsWith('preset:')
    ? CIPHER_PRESET_AVATARS.find((p) => p.value === photoURL)
    : undefined;

  const ringClass = loverMode
    ? 'ring-2 ring-rose-400/75 bg-gradient-to-br from-rose-500/30 to-amber-500/30 text-rose-200'
    : aura === 'male'
    ? 'ring-[2.5px] ring-sky-400/90 shadow-[0_0_12px_rgba(56,189,248,0.52)] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-sky-200/70 dark:border-sky-300/40'
    : aura === 'female'
    ? 'ring-[2.5px] ring-pink-300/95 shadow-[0_0_12px_rgba(249,168,212,0.58)] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-pink-200/80 dark:border-pink-300/45'
    : pulse === 'live'
    ? 'ring-2 ring-emerald-400/65 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-white/60 dark:border-white/25'
    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-white/15';

  return (
    <div className="relative inline-flex shrink-0">
      {!loverMode && (aura === 'male' || aura === 'female') && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[2px] rounded-full blur-[3px] opacity-80 ${
            aura === 'male'
              ? 'ring-2 ring-sky-400/75 bg-sky-400/10'
              : 'ring-2 ring-pink-300/80 bg-pink-300/10'
          } ${className.includes('!rounded-2xl') ? '!rounded-2xl' : ''}`}
        />
      )}
      <div
        className={`relative shrink-0 rounded-full overflow-hidden flex items-center justify-center font-display font-semibold select-none ${SIZE_MAP[size]} ${ringClass} ${className}`}
      >
        {preset ? (
          <PresetAvatarArtwork preset={preset} />
        ) : photoURL && !imgError ? (
          <img
            src={photoURL}
            alt={name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials || 'C'}</span>
        )}
        <span
          aria-hidden="true"
          className={`cipher-water-avatar-lens absolute inset-0 rounded-full ${
            className.includes('!rounded-2xl') ? '!rounded-2xl' : ''
          }`}
        />
      </div>

      {pulse === 'live' && (
        <span
          aria-label="Pulse Live"
          title="Pulse Live"
          className={`pointer-events-none absolute rounded-full rounded-br-[3px] -rotate-45 bg-gradient-to-br from-emerald-200 via-emerald-400 to-teal-500 border-white dark:border-[#07111e] shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_0_8px_rgba(16,185,129,0.75)] ${BEACON_SIZE_MAP[size]}`}
        >
          <span className="block w-[36%] h-[36%] rounded-full bg-white translate-x-[20%] translate-y-[20%]" />
        </span>
      )}
    </div>
  );
});
