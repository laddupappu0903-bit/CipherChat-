import React, { useCallback, useEffect, useRef, useState } from 'react';

export type WaterDropTone = 'emerald' | 'cyan' | 'amber' | 'rose';

export interface WaterDropSegmentedOption<T extends string | number> {
  id: T;
  label: React.ReactNode;
  disabled?: boolean;
  tone?: WaterDropTone;
}

interface WaterDropSegmentedProps<T extends string | number> {
  options: readonly WaterDropSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layout?: 'row' | 'grid-2' | 'grid-3' | 'grid-4' | 'grid-2-4' | 'wrap';
  size?: 'xs' | 'sm' | 'md';
  tone?: WaterDropTone;
  variant?: 'glass' | 'dark' | 'cyan';
  className?: string;
  ariaLabel?: string;
}

interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const LAYOUT_CLASSES: Record<
  NonNullable<WaterDropSegmentedProps<string>['layout']>,
  string
> = {
  row: 'flex items-center gap-1 min-w-full w-max',
  'grid-2': 'grid grid-cols-2 gap-1.5 w-full',
  'grid-3': 'grid grid-cols-3 gap-1.5 w-full',
  'grid-4': 'grid grid-cols-4 gap-1.5 w-full',
  'grid-2-4': 'grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full',
  wrap: 'flex flex-wrap items-center gap-1.5 w-full',
};

export function WaterDropSegmented<T extends string | number>({
  options,
  value,
  onChange,
  layout = 'grid-3',
  size = 'sm',
  tone = 'emerald',
  variant = 'glass',
  className = '',
  ariaLabel,
}: WaterDropSegmentedProps<T>) {
  const trayRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const mainDropRef = useRef<HTMLDivElement | null>(null);
  const specularRef = useRef<HTMLDivElement | null>(null);
  const causticRef = useRef<HTMLDivElement | null>(null);
  const wake1Ref = useRef<HTMLDivElement | null>(null);
  const wake2Ref = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [rippleKey, setRippleKey] = useState(0);
  const prevValueRef = useRef<T>(value);
  const reducedMotionRef = useRef(false);

  const targetRectRef = useRef<BoxRect>({ x: 0, y: 0, w: 0, h: 0 });
  const pointerTiltRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const gravityImpulseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchSlidingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
  }>({ active: false, startX: 0, startY: 0 });

  const physicsRef = useRef({
    initialized: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    vx: 0,
    vy: 0,
    vw: 0,
    vh: 0,
    wake1X: 0,
    wake1Y: 0,
    wake1Vx: 0,
    wake1Vy: 0,
    wake2X: 0,
    wake2Y: 0,
    wake2Vx: 0,
    wake2Vy: 0,
    trayTiltX: 0,
    trayTiltY: 0,
    sloshX: 0,
    sloshY: 0,
    tensionEnergy: 0,
    tensionPhase: 0,
  });

  const activeOption = options.find((o) => o.id === value);
  const activeTone: WaterDropTone = activeOption?.tone || tone;
  const optionsSignature = options.map((o) => String(o.id)).join('|');

  const measureRect = useCallback((id: T): BoxRect | null => {
    const btn = btnRefs.current[String(id)];
    if (!btn || !btn.offsetWidth || !btn.offsetHeight) return null;
    return {
      x: btn.offsetLeft,
      y: btn.offsetTop,
      w: btn.offsetWidth,
      h: btn.offsetHeight,
    };
  }, []);

  useEffect(() => {
    const nextRect = measureRect(value);
    if (!nextRect) return;

    const prevRect = measureRect(prevValueRef.current);
    if (prevValueRef.current !== value && prevRect) {
      const dx = nextRect.x - prevRect.x;
      const dy = nextRect.y - prevRect.y;
      const mag = Math.max(1, Math.hypot(dx, dy));
      const strength = Math.min(1.12, 0.56 + mag / 210);
      gravityImpulseRef.current = {
        x: (dx / mag) * strength,
        y: (dy / mag) * strength,
      };
      physicsRef.current.tensionEnergy = 1;
      setRippleKey((k) => k + 1);
    }

    if (layout === 'row') {
      const btn = btnRefs.current[String(value)];
      btn?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }

    prevValueRef.current = value;
    targetRectRef.current = nextRect;

    if (!physicsRef.current.initialized) {
      const cx = nextRect.x + nextRect.w * 0.5;
      const cy = nextRect.y + nextRect.h * 0.5;
      physicsRef.current = {
        ...physicsRef.current,
        initialized: true,
        x: nextRect.x,
        y: nextRect.y,
        w: nextRect.w,
        h: nextRect.h,
        wake1X: cx,
        wake1Y: cy,
        wake2X: cx,
        wake2Y: cy,
      };
    }
  }, [value, optionsSignature, layout, measureRect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const rect = measureRect(prevValueRef.current);
      if (rect) targetRectRef.current = rect;
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureRect]);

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
      const t = targetRectRef.current;
      const dropEl = mainDropRef.current;
      const shadowEl = shadowRef.current;
      const specEl = specularRef.current;
      const causticEl = causticRef.current;
      const wake1El = wake1Ref.current;
      const wake2El = wake2Ref.current;
      const trayEl = trayRef.current;
      const glareEl = glareRef.current;

      if (!p.initialized || t.w === 0 || !dropEl) {
        rafId = requestAnimationFrame(step);
        return;
      }

      if (reducedMotionRef.current) {
        dropEl.style.width = `${t.w}px`;
        dropEl.style.height = `${t.h}px`;
        dropEl.style.transform = `translate3d(${t.x}px, ${t.y}px, 0)`;
        if (shadowEl) shadowEl.style.opacity = '0';
        if (wake1El) wake1El.style.opacity = '0';
        if (wake2El) wake2El.style.opacity = '0';
        if (trayEl) trayEl.style.transform = '';
        rafId = requestAnimationFrame(step);
        return;
      }

      gravityImpulseRef.current.x *= Math.pow(0.87, dt);
      gravityImpulseRef.current.y *= Math.pow(0.87, dt);
      if (Math.abs(gravityImpulseRef.current.x) < 0.004) gravityImpulseRef.current.x = 0;
      if (Math.abs(gravityImpulseRef.current.y) < 0.004) gravityImpulseRef.current.y = 0;

      const desiredTiltX = Math.max(
        -1.2,
        Math.min(
          1.2,
          (pointerTiltRef.current.active ? pointerTiltRef.current.x * 0.85 : 0) +
            gravityImpulseRef.current.x
        )
      );
      const desiredTiltY = Math.max(
        -1.2,
        Math.min(
          1.2,
          (pointerTiltRef.current.active ? pointerTiltRef.current.y * 0.85 : 0) +
            gravityImpulseRef.current.y
        )
      );

      p.trayTiltX += (desiredTiltX - p.trayTiltX) * Math.min(1, 0.18 * dt);
      p.trayTiltY += (desiredTiltY - p.trayTiltY) * Math.min(1, 0.18 * dt);

      const targetSloshX = p.trayTiltX * 3.4;
      const targetSloshY = p.trayTiltY * 2.2;
      p.sloshX += (targetSloshX - p.sloshX) * Math.min(1, 0.2 * dt);
      p.sloshY += (targetSloshY - p.sloshY) * Math.min(1, 0.2 * dt);

      const stiffness = 0.2;
      const damping = 0.71;
      const ax = (t.x + p.sloshX - p.x) * stiffness;
      const ay = (t.y + p.sloshY - p.y) * stiffness;
      const aw = (t.w - p.w) * 0.24;
      const ah = (t.h - p.h) * 0.24;

      p.vx = (p.vx + ax * dt) * Math.pow(damping, dt);
      p.vy = (p.vy + ay * dt) * Math.pow(damping, dt);
      p.vw = (p.vw + aw * dt) * Math.pow(0.7, dt);
      p.vh = (p.vh + ah * dt) * Math.pow(0.7, dt);

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.w += p.vw * dt;
      p.h += p.vh * dt;

      const speedX = Math.abs(p.vx);
      const speedY = Math.abs(p.vy);
      const totalSpeed = Math.hypot(p.vx, p.vy);

      p.tensionEnergy *= Math.pow(0.90, dt);
      if (p.tensionEnergy < 0.005) p.tensionEnergy = 0;
      p.tensionPhase += dt * 0.65;
      const tensionWave = Math.sin(p.tensionPhase) * p.tensionEnergy * 0.048;

      const moveStretchX =
        1 + Math.min(0.44, speedX * 0.028) - Math.min(0.14, speedY * 0.012) + tensionWave;
      const moveStretchY =
        1 + Math.min(0.44, speedY * 0.028) - Math.min(0.14, speedX * 0.012) - tensionWave;

      const finalScaleX = Math.max(
        0.82,
        Math.min(1.46, moveStretchX * (1 + Math.abs(p.trayTiltX) * 0.058))
      );
      const finalScaleY = Math.max(
        0.82,
        Math.min(1.46, moveStretchY * (1 + Math.abs(p.trayTiltY) * 0.058))
      );
      const leanDeg = Math.max(-4.8, Math.min(4.8, p.vx * 0.25 + p.trayTiltX * 2.1));

      const baseR = size === 'xs' ? 10 : 12;
      const leadX = Math.max(-0.38, Math.min(0.38, p.vx * 0.034 + p.trayTiltX * 0.15));
      const leadY = Math.max(-0.38, Math.min(0.38, p.vy * 0.034 + p.trayTiltY * 0.15));
      const rTL = Math.round(baseR * (1 - leadX * 0.28 - leadY * 0.28));
      const rTR = Math.round(baseR * (1 + leadX * 0.28 - leadY * 0.28));
      const rBR = Math.round(baseR * (1 + leadX * 0.28 + leadY * 0.28));
      const rBL = Math.round(baseR * (1 - leadX * 0.28 + leadY * 0.28));
      const radiusCss = `${rTL}px ${rTR}px ${rBR}px ${rBL}px`;

      dropEl.style.width = `${p.w}px`;
      dropEl.style.height = `${p.h}px`;
      dropEl.style.borderRadius = radiusCss;
      dropEl.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) rotate(${leanDeg}deg) scale(${finalScaleX}, ${finalScaleY})`;

      if (shadowEl) {
        shadowEl.style.width = `${p.w}px`;
        shadowEl.style.height = `${p.h}px`;
        shadowEl.style.borderRadius = radiusCss;
        shadowEl.style.opacity = Math.min(
          0.92,
          0.42 + Math.hypot(p.trayTiltX, p.trayTiltY) * 0.34
        ).toFixed(2);
        shadowEl.style.transform = `translate3d(${p.x + p.trayTiltX * 3.4 + 1}px, ${
          p.y + p.trayTiltY * 3.4 + 3
        }px, 0) rotate(${leanDeg}deg) scale(${finalScaleX * 1.03}, ${finalScaleY * 0.96})`;
      }

      if (specEl) {
        specEl.style.transform = `translate3d(${-p.trayTiltX * 4.4}px, ${
          -p.trayTiltY * 2.8
        }px, 0)`;
      }
      if (causticEl) {
        causticEl.style.transform = `translate3d(${p.trayTiltX * 5.2}px, ${
          p.trayTiltY * 3.4
        }px, 0) scale(${1 + totalSpeed * 0.012}, 1)`;
        causticEl.style.opacity = Math.min(
          1,
          0.58 + Math.hypot(p.trayTiltX, p.trayTiltY) * 0.36 + totalSpeed * 0.014
        ).toFixed(2);
      }

      // 2-Stage trailing droplets inside segmented bar
      const centerX = p.x + p.w * 0.5;
      const centerY = p.y + p.h * 0.5;

      p.wake1Vx = (p.wake1Vx + (centerX - p.wake1X) * 0.14 * dt) * Math.pow(0.73, dt);
      p.wake1Vy = (p.wake1Vy + (centerY - p.wake1Y) * 0.14 * dt) * Math.pow(0.73, dt);
      p.wake1X += p.wake1Vx * dt;
      p.wake1Y += p.wake1Vy * dt;

      if (wake1El) {
        const wake1Dist = Math.hypot(centerX - p.wake1X, centerY - p.wake1Y);
        const wake1Alpha = Math.max(
          0,
          Math.min(0.85, (wake1Dist - 3) / 22 + totalSpeed * 0.016)
        );
        const wake1Diam = Math.max(8, Math.min(15, Math.min(p.w, p.h) * 0.4));
        const wake1Stretch = 1 + Math.min(0.8, wake1Dist * 0.03);
        const wake1Angle = Math.atan2(centerY - p.wake1Y, centerX - p.wake1X);
        wake1El.style.width = `${wake1Diam}px`;
        wake1El.style.height = `${wake1Diam}px`;
        wake1El.style.borderRadius = '9999px';
        wake1El.style.opacity = wake1Alpha.toFixed(3);
        wake1El.style.transform = `translate3d(${p.wake1X - wake1Diam * 0.5}px, ${
          p.wake1Y - wake1Diam * 0.5
        }px, 0) rotate(${wake1Angle}rad) scale(${wake1Stretch}, ${
          1 / Math.sqrt(wake1Stretch)
        })`;
      }

      p.wake2Vx = (p.wake2Vx + (p.wake1X - p.wake2X) * 0.09 * dt) * Math.pow(0.77, dt);
      p.wake2Vy = (p.wake2Vy + (p.wake1Y - p.wake2Y) * 0.09 * dt) * Math.pow(0.77, dt);
      p.wake2X += p.wake2Vx * dt;
      p.wake2Y += p.wake2Vy * dt;

      if (wake2El) {
        const wake2Dist = Math.hypot(centerX - p.wake2X, centerY - p.wake2Y);
        const wake2Alpha = Math.max(
          0,
          Math.min(0.72, (wake2Dist - 6) / 26 + totalSpeed * 0.012)
        );
        const wake2Diam = Math.max(5, Math.min(9, Math.min(p.w, p.h) * 0.22));
        wake2El.style.width = `${wake2Diam}px`;
        wake2El.style.height = `${wake2Diam}px`;
        wake2El.style.borderRadius = '9999px';
        wake2El.style.opacity = wake2Alpha.toFixed(3);
        wake2El.style.transform = `translate3d(${p.wake2X - wake2Diam * 0.5}px, ${
          p.wake2Y - wake2Diam * 0.5
        }px, 0)`;
      }

      if (trayEl) {
        const rotX = -p.trayTiltY * 4.5;
        const rotY = p.trayTiltX * 4.8;
        trayEl.style.transform = `perspective(720px) rotateX(${rotX.toFixed(
          2
        )}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }
      if (glareEl) {
        glareEl.style.transform = `translate3d(${(p.trayTiltX * 22).toFixed(1)}%, ${(
          p.trayTiltY * 18
        ).toFixed(1)}%, 0)`;
        glareEl.style.opacity = Math.min(
          0.95,
          0.18 + Math.hypot(p.trayTiltX, p.trayTiltY) * 0.52
        ).toFixed(2);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [size]);

  const updatePointerTilt = useCallback(
    (clientX: number, clientY: number, isActive: boolean) => {
      const tray = trayRef.current;
      if (!tray) return;
      const rect = tray.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerTiltRef.current = {
        x: Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1)),
        y: Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1)),
        active: isActive,
      };
    },
    []
  );

  const findOptionUnderPoint = useCallback(
    (clientX: number, clientY: number): T | null => {
      for (const opt of options) {
        if (opt.disabled) continue;
        const btn = btnRefs.current[String(opt.id)];
        if (!btn) continue;
        const r = btn.getBoundingClientRect();
        if (
          clientX >= r.left &&
          clientX <= r.right &&
          clientY >= r.top &&
          clientY <= r.bottom
        ) {
          return opt.id;
        }
      }
      return null;
    },
    [options]
  );

  const traySkin =
    variant === 'cyan'
      ? 'bg-cyan-950/35 border-cyan-400/25'
      : variant === 'dark'
      ? 'bg-white/8 border-white/12'
      : 'bg-black/5 dark:bg-white/6 border-black/8 dark:border-white/12';

  const sizeButtonClass =
    size === 'xs'
      ? 'min-h-[30px] px-2 py-1 text-[11px] rounded-[10px]'
      : size === 'sm'
      ? 'min-h-[36px] px-3 py-1.5 text-xs rounded-xl'
      : 'min-h-[42px] px-3.5 py-2 text-xs rounded-xl';

  return (
    <div
      ref={trayRef}
      role="tablist"
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        updatePointerTilt(e.clientX, e.clientY, true);
        if (e.pointerType === 'touch') {
          touchSlidingRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
          };
        }
      }}
      onPointerMove={(e) => {
        updatePointerTilt(e.clientX, e.clientY, true);
        if (touchSlidingRef.current.active) {
          const dist = Math.hypot(
            e.clientX - touchSlidingRef.current.startX,
            e.clientY - touchSlidingRef.current.startY
          );
          if (dist > 10) {
            const hovered = findOptionUnderPoint(e.clientX, e.clientY);
            if (hovered !== null && hovered !== prevValueRef.current) {
              onChange(hovered);
            }
          }
        }
      }}
      onPointerUp={() => {
        pointerTiltRef.current.active = false;
        touchSlidingRef.current.active = false;
      }}
      onPointerLeave={() => {
        pointerTiltRef.current.active = false;
        touchSlidingRef.current.active = false;
      }}
      className={`cipher-water-tray relative p-1 rounded-2xl border overflow-hidden ${traySkin} ${className}`}
    >
      <div ref={glareRef} className="cipher-water-tray-glare" aria-hidden="true" />
      <div
        className={
          layout === 'row' ? 'overflow-x-auto no-scrollbar relative z-10' : 'relative z-10'
        }
      >
        <div ref={containerRef} className={`relative ${LAYOUT_CLASSES[layout]}`}>
          <div ref={shadowRef} className="cipher-water-drop-shadow" aria-hidden="true" />
          <div ref={wake2Ref} className="cipher-water-drop-wake-2" aria-hidden="true" />
          <div ref={wake1Ref} className="cipher-water-drop-wake" aria-hidden="true" />
          <div
            ref={mainDropRef}
            data-tone={activeTone}
            className="cipher-water-drop-body"
            aria-hidden="true"
          >
            <div ref={specularRef} className="cipher-water-drop-specular" />
            <div ref={causticRef} className="cipher-water-drop-caustic" />
            {rippleKey > 0 && (
              <React.Fragment key={rippleKey}>
                <span className="cipher-water-drop-ripple" />
                <span className="cipher-water-drop-ripple-2" />
              </React.Fragment>
            )}
          </div>

          {options.map((opt) => {
            const active = value === opt.id;
            const optTone = opt.tone || tone;
            const activeColorClass =
              optTone === 'cyan'
                ? variant === 'dark' || variant === 'cyan'
                  ? 'text-cyan-100 font-bold'
                  : 'text-cyan-900 dark:text-cyan-200 font-bold'
                : optTone === 'amber'
                ? 'text-amber-900 dark:text-amber-200 font-bold'
                : optTone === 'rose'
                ? 'text-rose-800 dark:text-rose-200 font-bold'
                : variant === 'dark'
                ? 'text-white font-semibold'
                : 'text-emerald-900 dark:text-white font-semibold';

            const inactiveColorClass =
              variant === 'dark' || variant === 'cyan'
                ? 'text-slate-300/85 hover:text-white font-medium'
                : 'text-slate-600 dark:text-slate-300/85 hover:text-slate-900 dark:hover:text-white font-medium';

            return (
              <button
                key={String(opt.id)}
                ref={(el) => {
                  btnRefs.current[String(opt.id)] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={opt.disabled}
                onClick={() => onChange(opt.id)}
                className={`relative z-10 ${sizeButtonClass} flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-transform duration-200 active:scale-95 disabled:opacity-45 ${
                  layout === 'row' || layout === 'wrap' ? 'shrink-0' : 'w-full min-w-0'
                } ${active ? `${activeColorClass} scale-[1.045]` : inactiveColorClass}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
