import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface IosDotSpec {
  angleDeg: number;
  distance: number;
  radius: number;
  color: string;
}

// Clean geometric iOS-style radial micro-dots (no cluttered text glyphs)
const IOS_BURST_DOTS: IosDotSpec[] = [
  { angleDeg: -90, distance: 26, radius: 3.2, color: '#FF2D55' },
  { angleDeg: -45, distance: 24, radius: 2.3, color: '#FF6482' },
  { angleDeg: 0, distance: 26, radius: 3.0, color: '#FF375F' },
  { angleDeg: 45, distance: 24, radius: 2.2, color: '#FFD1DC' },
  { angleDeg: 90, distance: 26, radius: 3.0, color: '#FF2D55' },
  { angleDeg: 135, distance: 24, radius: 2.2, color: '#FF6482' },
  { angleDeg: 180, distance: 26, radius: 3.0, color: '#FF375F' },
  { angleDeg: -135, distance: 24, radius: 2.3, color: '#FFD1DC' },
];

interface MomentLikeButtonProps {
  liked: boolean;
  count: number;
  onToggle: () => void;
  burstTick?: number;
  compact?: boolean;
}

export const MomentLikeButton: React.FC<MomentLikeButtonProps> = ({
  liked,
  count,
  onToggle,
  burstTick = 0,
  compact = false,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [pulseId, setPulseId] = useState(0);
  const prevLikedRef = useRef(liked);
  const prevTickRef = useRef(burstTick);

  useEffect(() => {
    const becameLiked = !prevLikedRef.current && liked;
    const externalBurst = burstTick !== prevTickRef.current;
    prevLikedRef.current = liked;
    prevTickRef.current = burstTick;
    if (becameLiked || externalBurst) {
      setPulseId((n) => n + 1);
    }
  }, [liked, burstTick]);

  const showCount = count > 0;

  return (
    <motion.button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      whileTap={{ scale: 0.88 }}
      transition={{ type: 'spring', stiffness: 520, damping: 30 }}
      aria-label={liked ? 'Unlike Moment' : 'Like Moment'}
      aria-pressed={liked}
      className={`relative overflow-visible select-none cursor-pointer flex items-center justify-center rounded-full backdrop-blur-md transition-colors ${
        compact
          ? showCount
            ? 'h-[38px] px-3 gap-1.5'
            : 'w-[38px] h-[38px]'
          : showCount
          ? 'h-[44px] px-3.5 gap-1.5'
          : 'w-[44px] h-[44px]'
      } ${
        liked
          ? 'bg-[#FF2D55]/24 border border-[#FF375F]/55 text-white shadow-[0_6px_20px_rgba(255,45,85,0.34),inset_0_1px_0_rgba(255,255,255,0.42)]'
          : 'bg-white/14 hover:bg-white/22 border border-white/28 text-white shadow-[0_4px_14px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.38)]'
      }`}
    >
      {/* Crisp Single iOS Tapback Ripple Ring */}
      <AnimatePresence>
        {pulseId > 0 && (
          <motion.span
            key={pulseId}
            initial={{ scale: 0.72, opacity: 0.8 }}
            animate={{ scale: 1.85, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 rounded-full border border-[#FF375F]/75"
          />
        )}
      </AnimatePresence>

      {/* SF-Symbol Style Heart + Refined iOS Geometric Micro-Dots */}
      <span className="relative flex items-center justify-center w-[22px] h-[22px]">
        <AnimatePresence>
          {pulseId > 0 &&
            IOS_BURST_DOTS.map((dot, idx) => {
              const rad = (dot.angleDeg * Math.PI) / 180;
              return (
                <motion.span
                  key={`${pulseId}-${idx}`}
                  initial={{ x: 0, y: 0, scale: 0.2, opacity: 0.95 }}
                  animate={{
                    x: Math.cos(rad) * dot.distance,
                    y: Math.sin(rad) * dot.distance,
                    scale: [0.5, 1.1, 0],
                    opacity: [1, 0.95, 0],
                  }}
                  transition={{
                    duration: 0.52,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{
                    width: `${dot.radius * 2}px`,
                    height: `${dot.radius * 2}px`,
                    backgroundColor: dot.color,
                  }}
                  className="pointer-events-none absolute rounded-full"
                />
              );
            })}
        </AnimatePresence>

        {/* Smooth Apple System Heart SVG */}
        <motion.svg
          viewBox="0 0 24 24"
          className="w-[21px] h-[21px] overflow-visible"
          animate={
            liked
              ? {
                  scale: [1, 1.38, 0.92, 1.06, 1],
                }
              : { scale: [1, 0.9, 1] }
          }
          transition={{
            duration: 0.44,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <defs>
            <linearGradient id={`iosHeart-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FF5E7E" />
              <stop offset="100%" stopColor="#FF2D55" />
            </linearGradient>
          </defs>

          <path
            d="M12 20.55C11.68 20.55 11.37 20.43 11.13 20.22C6.16 15.86 2.5 12.56 2.5 8.5C2.5 5.42 4.92 3 8 3C9.74 3 11.41 3.81 12 5.09C12.59 3.81 14.26 3 16 3C19.08 3 21.5 5.42 21.5 8.5C21.5 12.56 17.84 15.86 12.87 20.22C12.63 20.43 12.32 20.55 12 20.55Z"
            fill={liked ? `url(#iosHeart-${gradId})` : 'transparent'}
            stroke={liked ? '#FF2D55' : 'rgba(255,255,255,0.92)'}
            strokeWidth={liked ? '1.2' : '1.85'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Subtle Apple Glass Top Highlight */}
          {liked && (
            <path
              d="M5.4 7.5C5.9 5.95 7.25 5.05 8.8 5.25"
              stroke="rgba(255,255,255,0.52)"
              strokeWidth="1.35"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </motion.svg>
      </span>

      {/* Tabular iOS Counter (smoothly slides when > 0) */}
      <AnimatePresence mode="popLayout" initial={false}>
        {showCount && (
          <motion.span
            key={count}
            initial={{ y: 7, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -7, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 32 }}
            className="font-mono-tabular text-[13px] font-semibold tracking-tight leading-none pr-0.5"
          >
            {count}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

export interface CenterHeartBurstItem {
  id: number;
  x?: number;
  y?: number;
}

export const MomentCenterHeartBurst: React.FC<{
  bursts: CenterHeartBurstItem[];
}> = ({ bursts }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      <AnimatePresence>
        {bursts.map((b) => (
          <motion.div
            key={b.id}
            style={
              b.x !== undefined && b.y !== undefined
                ? { left: b.x, top: b.y, transform: 'translate(-50%, -50%)' }
                : { left: '50%', top: '48%', transform: 'translate(-50%, -50%)' }
            }
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [0.45, 1.18, 0.96, 1.02],
              y: [0, -10, -28],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
            className="absolute flex items-center justify-center"
          >
            {/* iOS Liquid Glass Circular Aura behind Heart */}
            <motion.div
              initial={{ scale: 0.5, opacity: 0.85 }}
              animate={{ scale: 1.75, opacity: 0 }}
              transition={{ duration: 0.56, ease: 'easeOut' }}
              className="absolute w-20 h-20 rounded-full bg-white/18 border border-white/45 backdrop-blur-md shadow-[0_0_32px_rgba(255,45,85,0.45)]"
            />

            {/* Clean Apple System Pink/Red SF-Style Floating Heart */}
            <div className="relative w-20 h-20 flex items-center justify-center">
              <svg
                viewBox="0 0 24 24"
                className="w-20 h-20 drop-shadow-[0_12px_28px_rgba(255,45,85,0.55)]"
              >
                <defs>
                  <linearGradient id={`iosCenter-${b.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#FF6482" />
                    <stop offset="100%" stopColor="#FF2D55" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 20.55C11.68 20.55 11.37 20.43 11.13 20.22C6.16 15.86 2.5 12.56 2.5 8.5C2.5 5.42 4.92 3 8 3C9.74 3 11.41 3.81 12 5.09C12.59 3.81 14.26 3 16 3C19.08 3 21.5 5.42 21.5 8.5C21.5 12.56 17.84 15.86 12.87 20.22C12.63 20.43 12.32 20.55 12 20.55Z"
                  fill={`url(#iosCenter-${b.id})`}
                  stroke="rgba(255,255,255,0.72)"
                  strokeWidth="0.65"
                />
                <path
                  d="M5.4 7.5C5.9 5.95 7.25 5.05 8.8 5.25"
                  stroke="rgba(255,255,255,0.58)"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>

              {/* Clean Geometric iOS Halo Dots */}
              {IOS_BURST_DOTS.map((dot, idx) => {
                const rad = (dot.angleDeg * Math.PI) / 180;
                return (
                  <motion.span
                    key={idx}
                    initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                    animate={{
                      x: Math.cos(rad) * (dot.distance * 2.15),
                      y: Math.sin(rad) * (dot.distance * 2.15),
                      scale: [0.6, 1.2, 0],
                      opacity: [1, 0.9, 0],
                    }}
                    transition={{
                      duration: 0.62,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={{
                      width: `${dot.radius * 2.1}px`,
                      height: `${dot.radius * 2.1}px`,
                      backgroundColor: dot.color,
                    }}
                    className="absolute rounded-full"
                  />
                );
              })}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
