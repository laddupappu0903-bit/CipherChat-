import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { playWaterDropAcoustic } from '../lib/sound';
import { BottomTab, NavStyle } from '../types/cipher';

export interface WaterDropNavItem {
  id: BottomTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
}

interface WaterDropNavProps {
  orientation: 'horizontal' | 'vertical';
  items: WaterDropNavItem[];
  activeTab: BottomTab;
  onSelectTab: (tab: BottomTab) => void;
  navStyle?: NavStyle;
  navColor?: string;
  activeTabColor?: string;
  inactiveTabColor?: string;
  unreadBadgeColor?: string;
}

interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WaterDropNav: React.FC<WaterDropNavProps> = ({
  orientation,
  items,
  activeTab,
  onSelectTab,
  navStyle = 'pill',
  navColor,
  activeTabColor,
  inactiveTabColor,
  unreadBadgeColor,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const mainDropRef = useRef<HTMLDivElement | null>(null);
  const specularRef = useRef<HTMLDivElement | null>(null);
  const causticRef = useRef<HTMLDivElement | null>(null);
  const wake1Ref = useRef<HTMLDivElement | null>(null);
  const wake2Ref = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [rippleKey, setRippleKey] = useState(0);
  const prevTabRef = useRef<BottomTab>(activeTab);
  const reducedMotionRef = useRef(false);

  const targetRectRef = useRef<BoxRect>({ x: 0, y: 0, w: 0, h: 0 });
  const pointerTiltRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const gyroTiltRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const gravityImpulseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchSlidingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, moved: false });

  // Live 60/120fps spring physics state (mutated purely in rAF -> zero React re-renders)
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

  const measureButtonRect = useCallback((tabId: BottomTab): BoxRect | null => {
    const btn = btnRefs.current[tabId];
    if (!btn || !btn.offsetWidth || !btn.offsetHeight) return null;
    return {
      x: btn.offsetLeft,
      y: btn.offsetTop,
      w: btn.offsetWidth,
      h: btn.offsetHeight,
    };
  }, []);

  useEffect(() => {
    const rect = measureButtonRect(activeTab);
    if (!rect) return;

    const prevIndex = items.findIndex((i) => i.id === prevTabRef.current);
    const nextIndex = items.findIndex((i) => i.id === activeTab);
    const deltaIdx = nextIndex - prevIndex;

    if (prevTabRef.current !== activeTab && prevIndex !== -1 && nextIndex !== -1) {
      const sign = deltaIdx > 0 ? 1 : -1;
      const strength = Math.min(1.12, 0.62 + Math.abs(deltaIdx) * 0.22);
      if (orientation === 'horizontal') {
        gravityImpulseRef.current = { x: sign * strength, y: 0.28 };
      } else {
        gravityImpulseRef.current = { x: 0.24, y: sign * strength };
      }
      physicsRef.current.tensionEnergy = 1;
      setRippleKey((k) => k + 1);
      playWaterDropAcoustic('land');
    }
    prevTabRef.current = activeTab;
    targetRectRef.current = rect;

    if (!physicsRef.current.initialized) {
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;
      physicsRef.current = {
        ...physicsRef.current,
        initialized: true,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        wake1X: cx,
        wake1Y: cy,
        wake2X: cx,
        wake2Y: cy,
      };
    }
  }, [activeTab, items, orientation, navStyle, measureButtonRect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const rect = measureButtonRect(prevTabRef.current);
      if (rect) targetRectRef.current = rect;
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureButtonRect]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    reducedMotionRef.current =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (reducedMotionRef.current) return;
      if (ev.gamma == null && ev.beta == null) return;
      const gx = Math.max(-1, Math.min(1, (ev.gamma || 0) / 28));
      const gy = Math.max(-1, Math.min(1, ((ev.beta || 40) - 40) / 28));
      gyroTiltRef.current = { x: gx, y: gy, active: true };
    };

    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, []);

  useEffect(() => {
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

      // Exponentially decay click gravity impulse
      gravityImpulseRef.current.x *= Math.pow(0.88, dt);
      gravityImpulseRef.current.y *= Math.pow(0.88, dt);
      if (Math.abs(gravityImpulseRef.current.x) < 0.004) gravityImpulseRef.current.x = 0;
      if (Math.abs(gravityImpulseRef.current.y) < 0.004) gravityImpulseRef.current.y = 0;

      const desiredTiltX = Math.max(
        -1.25,
        Math.min(
          1.25,
          (pointerTiltRef.current.active ? pointerTiltRef.current.x : 0) +
            (gyroTiltRef.current.active ? gyroTiltRef.current.x * 0.78 : 0) +
            gravityImpulseRef.current.x
        )
      );
      const desiredTiltY = Math.max(
        -1.25,
        Math.min(
          1.25,
          (pointerTiltRef.current.active ? pointerTiltRef.current.y : 0) +
            (gyroTiltRef.current.active ? gyroTiltRef.current.y * 0.78 : 0) +
            gravityImpulseRef.current.y
        )
      );

      p.trayTiltX += (desiredTiltX - p.trayTiltX) * Math.min(1, 0.16 * dt);
      p.trayTiltY += (desiredTiltY - p.trayTiltY) * Math.min(1, 0.16 * dt);

      const targetSloshX = p.trayTiltX * (orientation === 'horizontal' ? 4.8 : 2.6);
      const targetSloshY = p.trayTiltY * (orientation === 'vertical' ? 4.8 : 2.6);
      p.sloshX += (targetSloshX - p.sloshX) * Math.min(1, 0.18 * dt);
      p.sloshY += (targetSloshY - p.sloshY) * Math.min(1, 0.18 * dt);

      // Underdamped spring-damper toward destination + tilt slosh
      const stiffness = 0.175;
      const damping = 0.72;
      const ax = (t.x + p.sloshX - p.x) * stiffness;
      const ay = (t.y + p.sloshY - p.y) * stiffness;
      const aw = (t.w - p.w) * 0.21;
      const ah = (t.h - p.h) * 0.21;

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

      // High-frequency surface-tension wobble upon arrival (micro capillary resonance)
      p.tensionEnergy *= Math.pow(0.91, dt);
      if (p.tensionEnergy < 0.005) p.tensionEnergy = 0;
      p.tensionPhase += dt * 0.62;
      const tensionWave = Math.sin(p.tensionPhase) * p.tensionEnergy * 0.055;

      const moveStretchX =
        1 + Math.min(0.46, speedX * 0.025) - Math.min(0.15, speedY * 0.011) + tensionWave;
      const moveStretchY =
        1 + Math.min(0.46, speedY * 0.025) - Math.min(0.15, speedX * 0.011) - tensionWave;

      const slopeScaleX = 1 + Math.abs(p.trayTiltX) * 0.072;
      const slopeScaleY = 1 + Math.abs(p.trayTiltY) * 0.072;

      const finalScaleX = Math.max(0.8, Math.min(1.48, moveStretchX * slopeScaleX));
      const finalScaleY = Math.max(0.8, Math.min(1.48, moveStretchY * slopeScaleY));
      const leanDeg =
        orientation === 'horizontal'
          ? Math.max(-5.8, Math.min(5.8, p.vx * 0.26 + p.trayTiltX * 2.6))
          : Math.max(-4.8, Math.min(4.8, p.vy * 0.23 + p.trayTiltY * 2.4));

      const baseR = navStyle === 'minimal' ? 999 : 20;
      const leadX = Math.max(-0.4, Math.min(0.4, p.vx * 0.034 + p.trayTiltX * 0.16));
      const leadY = Math.max(-0.4, Math.min(0.4, p.vy * 0.034 + p.trayTiltY * 0.16));
      const rTL = Math.round(baseR * (1 - leadX * 0.28 - leadY * 0.28));
      const rTR = Math.round(baseR * (1 + leadX * 0.28 - leadY * 0.28));
      const rBR = Math.round(baseR * (1 + leadX * 0.28 + leadY * 0.28));
      const rBL = Math.round(baseR * (1 - leadX * 0.28 + leadY * 0.28));
      const morphRadius =
        navStyle !== 'minimal'
          ? `${rTL}px ${rTR}px ${rBR}px ${rBL}px`
          : '9999px';

      dropEl.style.width = `${p.w}px`;
      dropEl.style.height = `${p.h}px`;
      dropEl.style.borderRadius = morphRadius;
      dropEl.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) rotate(${leanDeg}deg) scale(${finalScaleX}, ${finalScaleY})`;

      // Soft contact shadow + refracted caustic light core directly beneath droplet
      if (shadowEl) {
        const shX = p.x + p.trayTiltX * 4.5 + 1.5;
        const shY = p.y + p.trayTiltY * 4.5 + 4;
        shadowEl.style.width = `${p.w}px`;
        shadowEl.style.height = `${p.h}px`;
        shadowEl.style.borderRadius = morphRadius;
        shadowEl.style.opacity = Math.min(
          0.95,
          0.5 + Math.hypot(p.trayTiltX, p.trayTiltY) * 0.34
        ).toFixed(2);
        shadowEl.style.transform = `translate3d(${shX}px, ${shY}px, 0) rotate(${leanDeg}deg) scale(${finalScaleX * 1.04}, ${finalScaleY * 0.97})`;
      }

      // Opposing internal optics: razor-sharp upper specular opposite slope; bright caustic focus with slope
      if (specEl) {
        specEl.style.transform = `translate3d(${-p.trayTiltX * 5.2}px, ${-p.trayTiltY * 3.4}px, 0)`;
      }
      if (causticEl) {
        causticEl.style.transform = `translate3d(${p.trayTiltX * 6.2}px, ${p.trayTiltY * 3.8}px, 0) scale(${1 + totalSpeed * 0.012}, 1)`;
        causticEl.style.opacity = Math.min(
          1,
          0.62 + Math.hypot(p.trayTiltX, p.trayTiltY) * 0.34 + totalSpeed * 0.014
        ).toFixed(2);
      }

      // 2-Stage trailing wake beads (primary micro-bead + tiny trailing mist bead)
      const centerX = p.x + p.w * 0.5;
      const centerY = p.y + p.h * 0.5;

      p.wake1Vx = (p.wake1Vx + (centerX - p.wake1X) * 0.12 * dt) * Math.pow(0.75, dt);
      p.wake1Vy = (p.wake1Vy + (centerY - p.wake1Y) * 0.12 * dt) * Math.pow(0.75, dt);
      p.wake1X += p.wake1Vx * dt;
      p.wake1Y += p.wake1Vy * dt;

      if (wake1El) {
        const wake1Dist = Math.hypot(centerX - p.wake1X, centerY - p.wake1Y);
        const wake1Alpha = Math.max(
          0,
          Math.min(0.88, (wake1Dist - 3.5) / 26 + totalSpeed * 0.015)
        );
        const wake1Diam = Math.max(10, Math.min(20, Math.min(p.w, p.h) * 0.34));
        const wake1Stretch = 1 + Math.min(0.85, wake1Dist * 0.026);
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

      p.wake2Vx = (p.wake2Vx + (p.wake1X - p.wake2X) * 0.08 * dt) * Math.pow(0.78, dt);
      p.wake2Vy = (p.wake2Vy + (p.wake1Y - p.wake2Y) * 0.08 * dt) * Math.pow(0.78, dt);
      p.wake2X += p.wake2Vx * dt;
      p.wake2Y += p.wake2Vy * dt;

      if (wake2El) {
        const wake2Dist = Math.hypot(centerX - p.wake2X, centerY - p.wake2Y);
        const wake2Alpha = Math.max(
          0,
          Math.min(0.75, (wake2Dist - 7) / 30 + totalSpeed * 0.012)
        );
        const wake2Diam = Math.max(6, Math.min(11, Math.min(p.w, p.h) * 0.19));
        wake2El.style.width = `${wake2Diam}px`;
        wake2El.style.height = `${wake2Diam}px`;
        wake2El.style.borderRadius = '9999px';
        wake2El.style.opacity = wake2Alpha.toFixed(3);
        wake2El.style.transform = `translate3d(${p.wake2X - wake2Diam * 0.5}px, ${
          p.wake2Y - wake2Diam * 0.5
        }px, 0)`;
      }

      // Apply physical flat-tray 3D tilt + sliding surface film glare
      if (trayEl) {
        const rotX = -p.trayTiltY * (orientation === 'vertical' ? 7 : 5.5);
        const rotY = p.trayTiltX * (orientation === 'horizontal' ? 7 : 5.5);
        trayEl.style.transform = `perspective(820px) rotateX(${rotX.toFixed(
          2
        )}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }
      if (glareEl) {
        const gx = p.trayTiltX * 24;
        const gy = p.trayTiltY * 20;
        glareEl.style.transform = `translate3d(${gx.toFixed(1)}%, ${gy.toFixed(
          1
        )}%, 0)`;
        const intensity = Math.min(
          0.96,
          0.24 + Math.hypot(p.trayTiltX, p.trayTiltY) * 0.54
        );
        glareEl.style.opacity = intensity.toFixed(2);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [orientation, navStyle]);

  const updatePointerTilt = useCallback(
    (clientX: number, clientY: number, isActive: boolean) => {
      const tray = trayRef.current;
      if (!tray) return;
      const rect = tray.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
      pointerTiltRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
        active: isActive,
      };
    },
    []
  );

  const findTabUnderPoint = useCallback(
    (clientX: number, clientY: number): BottomTab | null => {
      for (const item of items) {
        const btn = btnRefs.current[item.id];
        if (!btn) continue;
        const r = btn.getBoundingClientRect();
        if (
          clientX >= r.left &&
          clientX <= r.right &&
          clientY >= r.top &&
          clientY <= r.bottom
        ) {
          return item.id;
        }
      }
      return null;
    },
    [items]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    updatePointerTilt(e.clientX, e.clientY, true);
    if (e.pointerType === 'touch') {
      touchSlidingRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    updatePointerTilt(e.clientX, e.clientY, true);
    if (touchSlidingRef.current.active) {
      const dist = Math.hypot(
        e.clientX - touchSlidingRef.current.startX,
        e.clientY - touchSlidingRef.current.startY
      );
      if (dist > 10) {
        touchSlidingRef.current.moved = true;
        const hovered = findTabUnderPoint(e.clientX, e.clientY);
        if (hovered && hovered !== prevTabRef.current) {
          onSelectTab(hovered);
        }
      }
    }
  };

  const handlePointerUpOrLeave = () => {
    pointerTiltRef.current.active = false;
    touchSlidingRef.current.active = false;
  };

  if (orientation === 'vertical') {
    return (
      <aside
        ref={trayRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrLeave}
        onPointerLeave={handlePointerUpOrLeave}
        style={{ backgroundColor: navColor || undefined }}
        className="cipher-water-tray hidden lg:flex flex-col items-center justify-between w-[76px] my-3 ml-3 py-4 rounded-[28px] cipher-glass-dock cipher-glass-refraction shrink-0 z-30 overflow-hidden"
      >
        <div ref={glareRef} className="cipher-water-tray-glare" aria-hidden="true" />
        <div
          ref={containerRef}
          className="relative flex flex-col items-center gap-2.5 w-full"
        >
          <div ref={shadowRef} className="cipher-water-drop-shadow" aria-hidden="true" />
          <div ref={wake2Ref} className="cipher-water-drop-wake-2" aria-hidden="true" />
          <div ref={wake1Ref} className="cipher-water-drop-wake" aria-hidden="true" />
          <div ref={mainDropRef} className="cipher-water-drop-body" aria-hidden="true">
            <div ref={specularRef} className="cipher-water-drop-specular" />
            <div ref={causticRef} className="cipher-water-drop-caustic" />
            {rippleKey > 0 && (
              <React.Fragment key={rippleKey}>
                <span className="cipher-water-drop-ripple" />
                <span className="cipher-water-drop-ripple-2" />
              </React.Fragment>
            )}
          </div>

          <div className="relative z-10 w-11 h-11 rounded-2xl bg-emerald-500/18 border border-emerald-400/40 flex items-center justify-center text-emerald-500 dark:text-emerald-300 mb-2 shadow-inner">
            <ShieldCheck className="w-6 h-6" />
          </div>

          {items.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  btnRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => onSelectTab(item.id)}
                style={{
                  color: active ? activeTabColor : inactiveTabColor,
                }}
                className={`relative z-10 w-12 h-12 rounded-2xl flex flex-col items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-92 cursor-pointer ${
                  active ? 'scale-[1.07] drop-shadow-[0_1px_2px_rgba(16,185,129,0.22)]' : ''
                }`}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="relative z-10 w-5 h-5" />
                {item.badge && (
                  <span
                    style={{ backgroundColor: unreadBadgeColor }}
                    className="z-10 absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-slate-950 text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow"
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  return (
    <div
      className={`lg:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none ${
        navStyle === 'full'
          ? 'px-0 pb-0'
          : 'px-4 pb-[calc(env(safe-area-inset-bottom,0px)+10px)]'
      }`}
    >
      <nav
        ref={trayRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrLeave}
        onPointerLeave={handlePointerUpOrLeave}
        style={{ backgroundColor: navColor || undefined }}
        className={`cipher-water-tray pointer-events-auto cipher-glass-dock cipher-glass-refraction overflow-hidden ${
          navStyle === 'full'
            ? 'w-full rounded-t-[24px] px-2 py-2 pb-safe'
            : navStyle === 'minimal'
            ? 'max-w-[340px] mx-auto rounded-full px-2 py-1'
            : 'max-w-md mx-auto rounded-[28px] px-1.5 py-1.5'
        }`}
        aria-label="Primary Navigation"
      >
        <div ref={glareRef} className="cipher-water-tray-glare" aria-hidden="true" />
        <div ref={containerRef} className="relative grid grid-cols-5 items-center gap-1">
          <div ref={shadowRef} className="cipher-water-drop-shadow" aria-hidden="true" />
          <div ref={wake2Ref} className="cipher-water-drop-wake-2" aria-hidden="true" />
          <div ref={wake1Ref} className="cipher-water-drop-wake" aria-hidden="true" />
          <div ref={mainDropRef} className="cipher-water-drop-body" aria-hidden="true">
            <div ref={specularRef} className="cipher-water-drop-specular" />
            <div ref={causticRef} className="cipher-water-drop-caustic" />
            {rippleKey > 0 && (
              <React.Fragment key={rippleKey}>
                <span className="cipher-water-drop-ripple" />
                <span className="cipher-water-drop-ripple-2" />
              </React.Fragment>
            )}
          </div>

          {items.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  btnRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => onSelectTab(item.id)}
                style={{
                  color: active ? activeTabColor : inactiveTabColor,
                }}
                className={`relative z-10 rounded-[22px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform duration-200 active:scale-94 ${
                  navStyle === 'minimal' ? 'min-h-[44px]' : 'min-h-[48px]'
                } ${active ? 'scale-[1.055] drop-shadow-[0_1px_2px_rgba(16,185,129,0.20)]' : ''}`}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <div className="relative z-10">
                  <Icon className="w-[20px] h-[20px]" />
                  {item.badge && (
                    <span
                      style={{ backgroundColor: unreadBadgeColor }}
                      className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full text-slate-950 text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow"
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                {navStyle !== 'minimal' && (
                  <span className="relative z-10 text-[10px] font-semibold tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
