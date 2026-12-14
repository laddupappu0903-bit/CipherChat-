import React, { useEffect, useRef, useState } from 'react';
import { playWaterDropAcoustic } from '../lib/sound';

interface WaterDropToggleProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}

export const WaterDropToggle: React.FC<WaterDropToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  size = 'md',
}) => {
  const trackRef = useRef<HTMLButtonElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const specRef = useRef<HTMLSpanElement | null>(null);
  const causticRef = useRef<HTMLSpanElement | null>(null);
  const wakeRef = useRef<HTMLSpanElement | null>(null);

  const [rippleKey, setRippleKey] = useState(0);
  const prevCheckedRef = useRef(checked);
  const reducedMotionRef = useRef(false);

  // Track sizes: md => 48x28, thumb 20x20, travel 20px; sm => 44x24, thumb 16x16, travel 20px
  const thumbDiameter = size === 'sm' ? 16 : 20;
  const maxTravel = 20;

  const targetXRef = useRef(checked ? maxTravel : 0);
  const gravityRef = useRef(0);
  const pointerTiltXRef = useRef(0);
  const pointerActiveRef = useRef(false);

  const physicsRef = useRef({
    initialized: false,
    x: checked ? maxTravel : 0,
    vx: 0,
    wakeX: checked ? maxTravel : 0,
    wakeVx: 0,
    tiltX: 0,
  });

  useEffect(() => {
    targetXRef.current = checked ? maxTravel : 0;
    if (prevCheckedRef.current !== checked) {
      gravityRef.current = checked ? 1.05 : -1.05;
      setRippleKey((k) => k + 1);
      playWaterDropAcoustic(checked ? 'toggle_on' : 'toggle_off');
      prevCheckedRef.current = checked;
    }
    if (!physicsRef.current.initialized) {
      physicsRef.current.initialized = true;
      physicsRef.current.x = targetXRef.current;
      physicsRef.current.wakeX = targetXRef.current;
    }
  }, [checked]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    reducedMotionRef.current =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(32, Math.max(4, now - lastTime));
      const dt = dtMs / 16.6667;
      lastTime = now;

      const p = physicsRef.current;
      const trackEl = trackRef.current;
      const thumbEl = thumbRef.current;
      const specEl = specRef.current;
      const causticEl = causticRef.current;
      const wakeEl = wakeRef.current;
      const glareEl = glareRef.current;

      if (!thumbEl) {
        rafId = requestAnimationFrame(step);
        return;
      }

      if (reducedMotionRef.current) {
        thumbEl.style.transform = `translate3d(${targetXRef.current}px, 0, 0)`;
        if (wakeEl) wakeEl.style.opacity = '0';
        if (trackEl) trackEl.style.transform = '';
        rafId = requestAnimationFrame(step);
        return;
      }

      gravityRef.current *= Math.pow(0.86, dt);
      if (Math.abs(gravityRef.current) < 0.005) gravityRef.current = 0;

      const desiredTilt = Math.max(
        -1.2,
        Math.min(
          1.2,
          (pointerActiveRef.current ? pointerTiltXRef.current * 0.75 : 0) +
            gravityRef.current
        )
      );
      p.tiltX += (desiredTilt - p.tiltX) * Math.min(1, 0.2 * dt);

      const slosh = p.tiltX * 1.4;
      const ax = (targetXRef.current + slosh - p.x) * 0.23;
      p.vx = (p.vx + ax * dt) * Math.pow(0.68, dt);
      p.x += p.vx * dt;

      const speed = Math.abs(p.vx);
      const stretchX = 1 + Math.min(0.45, speed * 0.085) + Math.abs(p.tiltX) * 0.05;
      const stretchY = 1 / Math.sqrt(stretchX);

      const lead = Math.max(-0.4, Math.min(0.4, p.vx * 0.08 + p.tiltX * 0.16));
      const rL = Math.round(50 + lead * 14);
      const rR = Math.round(50 - lead * 14);
      thumbEl.style.borderRadius = `${rL}% ${rR}% ${rR}% ${rL}% / 50% 50% 50% 50%`;
      thumbEl.style.transform = `translate3d(${p.x.toFixed(2)}px, 0, 0) scale(${stretchX.toFixed(
        3
      )}, ${stretchY.toFixed(3)})`;

      if (specEl) {
        specEl.style.transform = `translate3d(${(-p.tiltX * 2.6).toFixed(2)}px, 0, 0)`;
      }
      if (causticEl) {
        causticEl.style.transform = `translate3d(${(p.tiltX * 2.8).toFixed(2)}px, 0, 0)`;
        causticEl.style.opacity = Math.min(1, 0.6 + Math.abs(p.tiltX) * 0.35).toFixed(2);
      }

      // Micro satellite bead wake crossing behind thumb
      p.wakeVx = (p.wakeVx + (p.x - p.wakeX) * 0.14 * dt) * Math.pow(0.72, dt);
      p.wakeX += p.wakeVx * dt;
      if (wakeEl) {
        const dist = Math.abs(p.x - p.wakeX);
        const alpha = Math.max(0, Math.min(0.85, (dist - 1.5) / 6 + speed * 0.09));
        wakeEl.style.opacity = alpha.toFixed(2);
        wakeEl.style.transform = `translate3d(${(
          p.wakeX +
          thumbDiameter * 0.25
        ).toFixed(2)}px, 0, 0) scale(${(1 + Math.min(0.5, dist * 0.08)).toFixed(2)}, 0.85)`;
      }

      if (trackEl) {
        trackEl.style.transform = `perspective(420px) rotateY(${(p.tiltX * 8).toFixed(
          2
        )}deg)`;
      }
      if (glareEl) {
        glareEl.style.transform = `translate3d(${(p.tiltX * 26).toFixed(1)}%, 0, 0)`;
        glareEl.style.opacity = Math.min(0.9, 0.2 + Math.abs(p.tiltX) * 0.55).toFixed(2);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [thumbDiameter]);

  return (
    <div className="min-h-[44px] inline-flex items-center justify-center shrink-0">
      <button
        ref={trackRef}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        data-checked={checked ? 'true' : 'false'}
        onClick={onChange}
        onPointerMove={(e) => {
          const rect = trackRef.current?.getBoundingClientRect();
          if (!rect) return;
          pointerTiltXRef.current = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerActiveRef.current = true;
        }}
        onPointerLeave={() => {
          pointerActiveRef.current = false;
        }}
        className={`cipher-water-toggle-track rounded-full overflow-hidden cursor-pointer disabled:opacity-50 ${
          size === 'sm' ? 'w-11 h-6' : 'w-12 h-7'
        }`}
      >
        <div ref={glareRef} className="cipher-water-tray-glare" aria-hidden="true" />
        <span
          ref={wakeRef}
          aria-hidden="true"
          style={{
            width: `${Math.round(thumbDiameter * 0.48)}px`,
            height: `${Math.round(thumbDiameter * 0.48)}px`,
            top: `${Math.round(3 + thumbDiameter * 0.26)}px`,
            left: '3px',
            opacity: 0,
          }}
          className="cipher-water-drop-wake-2 rounded-full"
        />
        <span
          ref={thumbRef}
          aria-hidden="true"
          style={{
            width: `${thumbDiameter}px`,
            height: `${thumbDiameter}px`,
          }}
          className="cipher-water-toggle-thumb rounded-full"
        >
          <span
            ref={specRef}
            className="block absolute inset-x-[3px] top-[2px] h-[34%] rounded-full bg-gradient-to-b from-white via-white/75 to-transparent pointer-events-none"
          />
          <span
            ref={causticRef}
            className="block absolute inset-x-[4px] bottom-[1.5px] h-[28%] rounded-full bg-gradient-to-t from-emerald-200/90 via-sky-200/45 to-transparent pointer-events-none"
          />
          {rippleKey > 0 && (
            <React.Fragment key={rippleKey}>
              <span className="cipher-water-drop-ripple" />
              <span className="cipher-water-drop-ripple-2" />
            </React.Fragment>
          )}
        </span>
      </button>
    </div>
  );
};
