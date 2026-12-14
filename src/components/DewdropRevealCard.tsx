import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Droplets, Eye, EyeOff } from 'lucide-react';
import { playWaterDropAcoustic } from '../lib/sound';

interface DewdropRevealCardProps {
  children: React.ReactNode;
  revealed: boolean;
  onTogglePinned: () => void;
  hintLabel?: string;
  lensRadiusPx?: number;
  className?: string;
}

/**
 * Dewdrop Lens — CipherChat's signature anti-shoulder-surfing liquid optics.
 * Keeps content hidden beneath frosted condensation until you glide a pointer
 * or fingertip across it: a crystal-clear convex water droplet follows at 120fps
 * (pure CSS-variable + GPU transform updates, zero React drag re-renders),
 * clearing and optically magnifying only the region inside the droplet meniscus.
 */
export const DewdropRevealCard: React.FC<DewdropRevealCardProps> = ({
  children,
  revealed,
  onTogglePinned,
  hintLabel = 'Glide droplet to peek',
  lensRadiusPx = 46,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const lensDomeRef = useRef<HTMLDivElement | null>(null);
  const [isPeeking, setIsPeeking] = useState(false);
  const peekingRef = useRef(false);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = Boolean(mq?.matches);
  }, []);

  const updateLensPosition = useCallback(
    (clientX: number, clientY: number) => {
      const host = hostRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

      host.style.setProperty('--dew-x', `${x.toFixed(1)}px`);
      host.style.setProperty('--dew-y', `${y.toFixed(1)}px`);
      host.style.setProperty('--dew-r', `${lensRadiusPx}px`);

      if (lensDomeRef.current) {
        lensDomeRef.current.style.transform = `translate3d(${(
          x - lensRadiusPx
        ).toFixed(1)}px, ${(y - lensRadiusPx).toFixed(1)}px, 0) scale(1)`;
      }
    },
    [lensRadiusPx]
  );

  const openPeeking = useCallback(
    (clientX: number, clientY: number) => {
      if (revealed) return;
      updateLensPosition(clientX, clientY);
      if (!peekingRef.current) {
        peekingRef.current = true;
        setIsPeeking(true);
        playWaterDropAcoustic('bead');
      }
    },
    [revealed, updateLensPosition]
  );

  const closePeeking = useCallback(() => {
    if (!peekingRef.current) return;
    peekingRef.current = false;
    setIsPeeking(false);
    if (hostRef.current) {
      hostRef.current.style.setProperty('--dew-r', '0px');
    }
  }, []);

  if (revealed) {
    return (
      <div className={`relative ${className}`}>
        <div>{children}</div>
        <div className="mt-1 flex justify-start">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              playWaterDropAcoustic('toggle_off');
              onTogglePinned();
            }}
            aria-label="Re-veil whisper condensation"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/15 dark:bg-white/12 hover:bg-black/25 dark:hover:bg-white/20 text-[10px] font-semibold opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <EyeOff className="w-2.5 h-2.5" />
            <span>Re-veil</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      data-dewdrop-interactive="true"
      style={
        {
          '--dew-x': '50%',
          '--dew-y': '50%',
          '--dew-r': '0px',
          touchAction: 'none',
        } as React.CSSProperties
      }
      onPointerDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button')) return;
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unsupported
        }
        openPeeking(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' || peekingRef.current) {
          openPeeking(e.clientX, e.clientY);
        }
      }}
      onPointerUp={(e) => {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
        closePeeking();
      }}
      onPointerCancel={closePeeking}
      onPointerLeave={closePeeking}
      className={`relative rounded-xl overflow-hidden select-none cursor-crosshair min-h-[42px] pr-9 ${className}`}
    >
      {/* Layer 1: Frosted condensation veil */}
      <div
        className="blur-[7px] opacity-55 scale-[0.99] pointer-events-none"
        aria-hidden="true"
      >
        {children}
      </div>

      {/* Layer 2: Crystal-clear optically magnified reveal layer clipped under the water droplet */}
      <div
        style={{
          clipPath: isPeeking
            ? 'circle(var(--dew-r) at var(--dew-x) var(--dew-y))'
            : 'circle(0px at var(--dew-x) var(--dew-y))',
          transform:
            isPeeking && !reducedMotionRef.current ? 'scale(1.06)' : 'scale(1)',
          transformOrigin: 'var(--dew-x) var(--dew-y)',
        }}
        className="absolute inset-0 pr-9 pointer-events-none transition-[transform] duration-150 ease-out"
      >
        {children}
      </div>

      {/* Frosted hint badge */}
      <div
        className={`absolute inset-0 flex items-center px-2 pointer-events-none transition-opacity duration-150 ${
          isPeeking ? 'opacity-15' : 'opacity-100'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/68 backdrop-blur-md text-white text-[11px] font-semibold border border-white/25 shadow-sm">
          <Droplets className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className="truncate">{hintLabel}</span>
        </span>
      </div>

      {/* Corner Pin button to keep unmasked when reading alone */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          playWaterDropAcoustic('toggle_on');
          onTogglePinned();
        }}
        aria-label="Keep whisper revealed"
        title="Keep revealed"
        className="absolute top-1/2 -translate-y-1/2 right-1.5 z-20 min-h-[30px] min-w-[30px] rounded-full flex items-center justify-center bg-slate-950/72 hover:bg-slate-950/92 text-cyan-200 border border-cyan-300/35 transition-colors cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5" />
      </button>

      {/* Layer 3: Real Optical Convex Water-Droplet Dome following fingertip */}
      <div
        ref={lensDomeRef}
        style={{
          width: lensRadiusPx * 2,
          height: lensRadiusPx * 2,
          opacity: isPeeking ? 1 : 0,
          transition: 'opacity 130ms ease',
        }}
        className="cipher-dewdrop-lens pointer-events-none absolute top-0 left-0 z-10 rounded-full"
        aria-hidden="true"
      >
        <span className="cipher-dewdrop-catchlight" />
        <span className="cipher-dewdrop-caustic" />
      </div>
    </div>
  );
};
