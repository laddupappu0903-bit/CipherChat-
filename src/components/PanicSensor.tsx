import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useCipher } from '../context/CipherContext';

interface PanicSensorProps {
  onPanic: () => void;
}

const THRESHOLD_BY_SENSITIVITY: Record<'low' | 'medium' | 'high', number> = {
  low: 25,
  medium: 18,
  high: 12,
};

export const PanicSensor: React.FC<PanicSensorProps> = ({ onPanic }) => {
  const {
    firebaseUser,
    myPrivateUser,
    isAppLocked,
    isAnyModalOpen,
  } = useCipher();

  const panicShakeEnabled = Boolean(myPrivateUser?.panicShakeEnabled);
  const sensitivity = myPrivateUser?.panicShakeSensitivity || 'medium';
  const floatingEnabled = Boolean(myPrivateUser?.floatingPanicButtonEnabled);
  const [motionHardwareAvailable, setMotionHardwareAvailable] = useState(false);

  const shakeTimestampsRef = useRef<number[]>([]);
  const lastTriggeredRef = useRef<number>(0);

  useEffect(() => {
    const hasTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
    setMotionHardwareAvailable(
      typeof window !== 'undefined' && 'DeviceMotionEvent' in window && hasTouch
    );
  }, []);

  // Listen for explicit programmatic/test panic event
  useEffect(() => {
    const onCustomPanic = () => {
      const now = Date.now();
      if (now - lastTriggeredRef.current < 2000) return;
      lastTriggeredRef.current = now;
      onPanic();
    };
    window.addEventListener('cipher-panic-trigger', onCustomPanic);
    return () => {
      window.removeEventListener('cipher-panic-trigger', onCustomPanic);
    };
  }, [onPanic]);

  // Listen for accelerometer shakes when enabled & unlocked
  useEffect(() => {
    if (!panicShakeEnabled || isAppLocked || !firebaseUser) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const threshold = THRESHOLD_BY_SENSITIVITY[sensitivity] ?? 18;
    let lastSpikeMs = 0;

    const onMotion = (e: DeviceMotionEvent) => {
      const linear = e.acceleration;
      const hasLinear =
        linear !== null &&
        linear !== undefined &&
        typeof linear.x === 'number' &&
        typeof linear.y === 'number' &&
        typeof linear.z === 'number';
      const acc = hasLinear ? linear : e.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;
      // Subtract gravity (~9.81 m/s^2) only when reading accelerationIncludingGravity
      const rawMag = Math.sqrt(x * x + y * y + z * z);
      const netMag = hasLinear ? rawMag : Math.abs(rawMag - 9.81);

      const now = Date.now();
      if (netMag >= threshold && now - lastSpikeMs > 220) {
        lastSpikeMs = now;
        const recent = shakeTimestampsRef.current.filter((t) => now - t <= 1500);
        recent.push(now);
        shakeTimestampsRef.current = recent;

        if (recent.length >= 2 && now - lastTriggeredRef.current >= 2000) {
          lastTriggeredRef.current = now;
          shakeTimestampsRef.current = [];
          onPanic();
        }
      }
    };

    window.addEventListener('devicemotion', onMotion, { passive: true });
    return () => {
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [panicShakeEnabled, sensitivity, isAppLocked, firebaseUser, onPanic]);

  // Show discreet Floating Panic Button when explicitly toggled OR when shake is enabled on non-motion devices
  const showFloatingButton =
    Boolean(firebaseUser) &&
    !isAppLocked &&
    !isAnyModalOpen &&
    (floatingEnabled || (panicShakeEnabled && !motionHardwareAvailable));

  if (!showFloatingButton) return null;

  return (
    <button
      type="button"
      onClick={() => {
        const now = Date.now();
        if (now - lastTriggeredRef.current < 2000) return;
        lastTriggeredRef.current = now;
        onPanic();
      }}
      title="Emergency Lockdown (Panic Trigger)"
      aria-label="Emergency Lockdown"
      className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-40 min-h-[44px] px-3.5 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white border border-rose-300/40 shadow-[0_10px_28px_rgba(244,63,94,0.35)] backdrop-blur-md flex items-center gap-1.5 text-xs font-semibold transition-transform duration-150 active:scale-92 cursor-pointer"
    >
      <ShieldAlert className="w-4 h-4 shrink-0" />
      <span className="hidden sm:inline">Panic Lock</span>
    </button>
  );
};
