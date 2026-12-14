import React, { useId } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  TickAnimationStyle,
  TickCustomShape,
  TickDesignId,
  TickStyleConfig,
} from '../types/cipher';
import { OutgoingMessageStatus, resolveTickStyle } from '../lib/ticks';

export interface MessageStatusTicksProps {
  status: OutgoingMessageStatus;
  tickStyle?: Partial<TickStyleConfig> | null;
  mode?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
}

const STATUS_ARIA_LABEL: Record<OutgoingMessageStatus, string> = {
  sending: 'Sending message',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
};

function resolveTickPalette(
  cfg: TickStyleConfig,
  status: OutgoingMessageStatus,
  mode: 'dark' | 'light'
): {
  stroke: string;
  secondary: string;
  useDesignGradient: boolean;
} {
  const neutralTint =
    mode === 'light' ? cfg.lightModeColor : cfg.darkModeColor;

  if (status === 'sending') {
    return {
      stroke: neutralTint,
      secondary: cfg.primaryColor,
      useDesignGradient: false,
    };
  }
  if (status === 'sent') {
    return {
      stroke: neutralTint,
      secondary: cfg.secondaryColor,
      useDesignGradient: cfg.designId === 'chrome' || cfg.designId === 'golden' || cfg.designId === 'holographic',
    };
  }
  if (status === 'delivered') {
    return {
      stroke: cfg.deliveredColor,
      secondary: cfg.secondaryColor,
      useDesignGradient:
        cfg.designId === 'holographic' ||
        cfg.designId === 'chrome' ||
        cfg.designId === 'golden' ||
        (cfg.designId === 'custom' && cfg.customConfig.useGradient),
    };
  }
  // status === 'read'
  return {
    stroke: cfg.readColor,
    secondary: cfg.secondaryColor,
    useDesignGradient: true,
  };
}

function getAnimationClass(
  animation: TickAnimationStyle,
  status: OutgoingMessageStatus,
  reducedMotion: boolean | null
): string {
  if (reducedMotion) return '';
  if (status === 'sending') return 'cipher-tick-anim-pending';
  if (animation === 'none') return '';
  if (status === 'sent' && animation !== 'glow') return '';
  switch (animation) {
    case 'pulse':
      return 'cipher-tick-anim-pulse';
    case 'bounce':
      return 'cipher-tick-anim-bounce';
    case 'shimmer':
      return 'cipher-tick-anim-shimmer';
    case 'glow':
      return 'cipher-tick-anim-glow';
    default:
      return '';
  }
}

export const MessageStatusTicks: React.FC<MessageStatusTicksProps> = React.memo(({
  status,
  tickStyle,
  mode = 'dark',
  compact = false,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reducedMotion = useReducedMotion();
  const cfg = resolveTickStyle(tickStyle);
  const design: TickDesignId = cfg.designId;

  const isSingle = status === 'sent' || status === 'sending';
  const heightPx =
    (cfg.size === 'sm' ? 13 : cfg.size === 'lg' ? 19 : 16) *
    (compact ? 0.85 : 1);
  const widthPx = Math.round(heightPx * (isSingle ? 1.15 : 1.75));
  const viewBox = isSingle ? '0 0 18 16' : '0 0 28 16';

  const { stroke, secondary, useDesignGradient } = resolveTickPalette(
    cfg,
    status,
    mode
  );

  // Build gradient paint id per instance
  const gradId = `tick_grad_${uid}`;
  const glassGradId = `tick_glass_${uid}`;
  const holoGradId = `tick_holo_${uid}`;
  const goldGradId = `tick_gold_${uid}`;
  const chromeGradId = `tick_chrome_${uid}`;
  const customGradId = `tick_custom_${uid}`;

  const glowRadius =
    status === 'read'
      ? Math.round((cfg.glowIntensity / 100) * 6)
      : status === 'delivered'
      ? Math.round((cfg.glowIntensity / 100) * 3)
      : 0;

  const glowColor =
    design === 'neon_green'
      ? '#22ff88'
      : design === 'holographic'
      ? '#c084fc'
      : design === 'golden'
      ? '#fbbf24'
      : design === 'flame'
      ? '#fb923c'
      : stroke;

  const filterStyle =
    glowRadius > 0 && design !== 'pixel'
      ? `drop-shadow(0 0 ${Math.max(1, glowRadius)}px ${glowColor})`
      : undefined;

  const animClass = getAnimationClass(cfg.animation, status, reducedMotion);

  // Sending State Indicator (lightweight orbital arc / pending mark)
  if (status === 'sending') {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 align-middle ${animClass} ${className}`}
        style={{
          width: widthPx,
          height: heightPx,
          opacity: Math.max(0.55, cfg.opacity * 0.82),
        }}
        title={STATUS_ARIA_LABEL[status]}
        aria-label={STATUS_ARIA_LABEL[status]}
        role="img"
      >
        <svg
          width={widthPx}
          height={heightPx}
          viewBox="0 0 18 16"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="9"
            cy="8"
            r="5.2"
            stroke={stroke}
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
          <path
            d="M9 2.8 A5.2 5.2 0 0 1 14.2 8"
            stroke={cfg.primaryColor}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="9" cy="8" r="1.4" fill={cfg.primaryColor} />
        </svg>
      </span>
    );
  }

  const paintRef = (): string => {
    if (design === 'chrome') return `url(#${chromeGradId})`;
    if (design === 'golden') return `url(#${goldGradId})`;
    if (design === 'holographic') return `url(#${holoGradId})`;
    if (design === 'custom' && cfg.customConfig.useGradient && status !== 'sent') {
      return `url(#${customGradId})`;
    }
    if (
      useDesignGradient &&
      (design === 'neon_green' ||
        design === 'sparkle' ||
        design === 'cyber' ||
        design === 'flame' ||
        design === 'wing')
    ) {
      return `url(#${gradId})`;
    }
    return stroke;
  };

  const mainPaint = paintRef();
  const angleRad = ((cfg.customConfig.gradientAngle || 135) * Math.PI) / 180;
  const gx2 = `${Math.round(50 + Math.cos(angleRad) * 50)}%`;
  const gy2 = `${Math.round(50 + Math.sin(angleRad) * 50)}%`;
  const gx1 = `${Math.round(50 - Math.cos(angleRad) * 50)}%`;
  const gy1 = `${Math.round(50 - Math.sin(angleRad) * 50)}%`;

  const renderShapeDesign = () => {
    switch (design) {
      /* 1. Classic Double Tick */
      case 'classic_double':
        return isSingle ? (
          <path
            d="M3.2 8.4L6.9 12.1L14.8 4.2"
            stroke={mainPaint}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <path
              d="M2.2 8.5L5.8 12.1L13.4 4.3"
              stroke={mainPaint}
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M9.8 9.9L12.1 12.1L20.5 3.9"
              stroke={mainPaint}
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );

      /* 2. Minimal Tick */
      case 'minimal':
        return isSingle ? (
          <path
            d="M3.5 8.5L7.1 12L14.5 4.4"
            stroke={mainPaint}
            strokeWidth="1.25"
            strokeLinecap="butt"
            strokeLinejoin="miter"
          />
        ) : (
          <>
            <path
              d="M2.6 8.6L6 12L13 4.6"
              stroke={mainPaint}
              strokeWidth="1.2"
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
            <path
              d="M10.4 10L12.5 12L20 4.4"
              stroke={mainPaint}
              strokeWidth="1.2"
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
          </>
        );

      /* 3. Neon Green */
      case 'neon_green': {
        const outer = status === 'sent' ? stroke : '#10b981';
        const core = status === 'sent' ? '#d1fae5' : '#ecfdf5';
        return isSingle ? (
          <>
            <path
              d="M3.2 8.4L7 12.1L14.9 4"
              stroke={outer}
              strokeOpacity="0.45"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3.2 8.4L7 12.1L14.9 4"
              stroke={mainPaint}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3.4 8.4L7 12L14.7 4.2"
              stroke={core}
              strokeOpacity="0.85"
              strokeWidth="0.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <path
              d="M2.3 8.5L5.8 12L13.3 4.3"
              stroke={outer}
              strokeOpacity="0.4"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.5 9.8L12.8 12.1L21 3.8"
              stroke={outer}
              strokeOpacity="0.45"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M2.3 8.5L5.8 12L13.3 4.3M10.5 9.8L12.8 12.1L21 3.8"
              stroke={mainPaint}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M2.5 8.5L5.8 11.8L13.1 4.5M10.7 9.8L12.8 11.9L20.8 4"
              stroke={core}
              strokeOpacity="0.88"
              strokeWidth="0.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );
      }

      /* 4. Liquid Glass */
      case 'liquid_glass':
        return isSingle ? (
          <>
            <rect
              x="1.5"
              y="1.5"
              width="15"
              height="13"
              rx="6.5"
              fill={`url(#${glassGradId})`}
              stroke={mainPaint}
              strokeOpacity="0.65"
              strokeWidth="1.1"
            />
            <path
              d="M4.2 3.8C6 2.8 11.8 2.8 13.6 3.8"
              stroke="#ffffff"
              strokeOpacity="0.65"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <path
              d="M5.4 8.3L7.8 10.6L12.7 5.5"
              stroke={mainPaint}
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <rect
              x="1.2"
              y="1.6"
              width="25.6"
              height="12.8"
              rx="6.4"
              fill={`url(#${glassGradId})`}
              stroke={mainPaint}
              strokeOpacity="0.68"
              strokeWidth="1.1"
            />
            <path
              d="M5 3.6C8.5 2.7 19.5 2.7 23 3.6"
              stroke="#ffffff"
              strokeOpacity="0.65"
              strokeWidth="0.85"
              strokeLinecap="round"
            />
            <path
              d="M5.2 8.2L7.7 10.6L13 5.2"
              stroke={mainPaint}
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12.5 9.3L14.2 10.9L20.5 4.8"
              stroke={mainPaint}
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );

      /* 5. Double Circle */
      case 'double_circle':
        return isSingle ? (
          <>
            <circle
              cx="9"
              cy="8"
              r="5.6"
              fill={mainPaint}
              fillOpacity="0.16"
              stroke={mainPaint}
              strokeWidth="1.45"
            />
            <path
              d="M6.3 8.1L8.1 9.9L11.8 6.1"
              stroke={mainPaint}
              strokeWidth="1.55"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <circle
              cx="9"
              cy="8"
              r="5.4"
              fill={mainPaint}
              fillOpacity="0.14"
              stroke={mainPaint}
              strokeWidth="1.4"
            />
            <circle
              cx="18.2"
              cy="8"
              r="5.4"
              fill={mainPaint}
              fillOpacity="0.2"
              stroke={mainPaint}
              strokeWidth="1.4"
            />
            <path
              d="M6.6 8.1L8.2 9.7L11.4 6.3"
              stroke={mainPaint}
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.8 8.1L17.4 9.7L20.6 6.3"
              stroke={mainPaint}
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );

      /* 6. Diamond Tick */
      case 'diamond':
        return isSingle ? (
          <>
            <polygon
              points="9,1.3 15.7,8 9,14.7 2.3,8"
              fill={mainPaint}
              fillOpacity="0.18"
              stroke={mainPaint}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M6.2 8.2L8.2 10.1L12.1 6"
              stroke={mainPaint}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <polygon
              points="8.8,1.5 15,8 8.8,14.5 2.6,8"
              fill={mainPaint}
              fillOpacity="0.15"
              stroke={mainPaint}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon
              points="18.6,1.5 24.8,8 18.6,14.5 12.4,8"
              fill={mainPaint}
              fillOpacity="0.22"
              stroke={mainPaint}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path
              d="M6.3 8.1L8 9.8L11.2 6.4"
              stroke={mainPaint}
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M16.1 8.1L17.8 9.8L21 6.4"
              stroke={mainPaint}
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );

      /* 7. Heart Tick */
      case 'heart': {
        const renderHeart = (cx: number, fillOp: number) => (
          <g transform={`translate(${cx - 8}, 0)`}>
            <path
              d="M8 13.7C8 13.7 2.2 10 2.2 5.9C2.2 3.9 3.8 2.4 5.7 2.4C6.8 2.4 7.7 3 8 3.9C8.3 3 9.2 2.4 10.3 2.4C12.2 2.4 13.8 3.9 13.8 5.9C13.8 10 8 13.7 8 13.7Z"
              fill={mainPaint}
              fillOpacity={fillOp}
              stroke={mainPaint}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path
              d="M5.5 7.4L7.3 9.1L10.7 5.7"
              stroke={status === 'read' ? '#ffffff' : mainPaint}
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
        return isSingle ? (
          renderHeart(9, status === 'sent' ? 0.2 : 0.35)
        ) : (
          <>
            {renderHeart(8.4, 0.25)}
            {renderHeart(19.2, status === 'read' ? 0.72 : 0.36)}
          </>
        );
      }

      /* 8. Star Tick */
      case 'star': {
        const starPath = (dx: number, fillOp: number) => (
          <g transform={`translate(${dx}, 0)`}>
            <polygon
              points="8,1.5 9.9,5.5 14.3,6.1 11.1,9.2 11.9,13.6 8,11.5 4.1,13.6 4.9,9.2 1.7,6.1 6.1,5.5"
              fill={mainPaint}
              fillOpacity={fillOp}
              stroke={mainPaint}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M5.7 8.1L7.3 9.6L10.5 6.3"
              stroke={status === 'read' ? '#ffffff' : mainPaint}
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
        return isSingle ? (
          starPath(1, 0.22)
        ) : (
          <>
            {starPath(0.6, 0.2)}
            {starPath(11.4, status === 'read' ? 0.65 : 0.3)}
          </>
        );
      }

      /* 9. Floral Tick */
      case 'floral': {
        const blossom = (cx: number, fillOp: number) => (
          <g transform={`translate(${cx - 8}, 0)`}>
            <circle cx="8" cy="4.1" r="2.2" fill={mainPaint} fillOpacity={fillOp} stroke={mainPaint} strokeWidth="1" />
            <circle cx="11.9" cy="8" r="2.2" fill={mainPaint} fillOpacity={fillOp} stroke={mainPaint} strokeWidth="1" />
            <circle cx="8" cy="11.9" r="2.2" fill={mainPaint} fillOpacity={fillOp} stroke={mainPaint} strokeWidth="1" />
            <circle cx="4.1" cy="8" r="2.2" fill={mainPaint} fillOpacity={fillOp} stroke={mainPaint} strokeWidth="1" />
            <circle cx="8" cy="8" r="2.6" fill="#0f172a" fillOpacity="0.35" stroke={mainPaint} strokeWidth="1.1" />
            <path
              d="M6.2 8.1L7.5 9.3L9.9 6.8"
              stroke={mainPaint}
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
        return isSingle ? (
          blossom(9, 0.25)
        ) : (
          <>
            {blossom(8.2, 0.24)}
            {blossom(19.6, status === 'read' ? 0.5 : 0.28)}
          </>
        );
      }

      /* 10. Sparkle Tick */
      case 'sparkle':
        return isSingle ? (
          <>
            <path
              d="M3.2 8.6L6.8 12.1L13.8 4.9"
              stroke={mainPaint}
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M14.2 1.6L14.8 3.3L16.5 3.9L14.8 4.5L14.2 6.2L13.6 4.5L11.9 3.9L13.6 3.3Z"
              fill={secondary}
            />
          </>
        ) : (
          <>
            <path
              d="M2.2 8.7L5.6 12L12.8 4.7M9.6 9.8L11.8 12L19.8 4.2"
              stroke={mainPaint}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M22.8 1.5L23.5 3.6L25.6 4.3L23.5 5L22.8 7.1L22.1 5L20 4.3L22.1 3.6Z"
              fill={secondary}
            />
            <circle cx="6.2" cy="3.8" r="0.9" fill={mainPaint} />
          </>
        );

      /* 11. Wing Tick */
      case 'wing':
        return isSingle ? (
          <>
            <path
              d="M2.5 9.4C4.2 11.5 6.4 12.3 7.4 11.9C10.2 8.6 13.2 5.2 16 3.2C13.6 3.6 11.1 5.1 8.8 7.4"
              stroke={mainPaint}
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M8.6 8.3C10.5 6.7 12.6 5.9 14.3 5.7"
              stroke={secondary}
              strokeOpacity="0.85"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <path
              d="M2 9.3L5.6 12.2C8.4 8.8 11.4 5.4 14.6 3.5"
              stroke={mainPaint}
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M9.6 10L12.2 12.2C15.5 8.5 19.6 4.7 25 2.7C21.6 3.4 18.6 5.4 15.8 7.8"
              stroke={mainPaint}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M17.2 7.5C19.6 6 22 5.3 23.8 5.2"
              stroke={secondary}
              strokeOpacity="0.85"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </>
        );

      /* 12. Chrome Tick */
      case 'chrome':
        return isSingle ? (
          <>
            <path
              d="M3.2 8.4L7 12.2L15 4"
              stroke={mainPaint}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3.5 8L7 11.5L14.6 3.8"
              stroke="#ffffff"
              strokeOpacity="0.7"
              strokeWidth="0.75"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <path
              d="M2.2 8.5L5.8 12.1L13.2 4.3"
              stroke={mainPaint}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.4 9.7L12.9 12.2L21.5 3.6"
              stroke={mainPaint}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.8 9.2L12.9 11.4L21.2 3.3"
              stroke="#ffffff"
              strokeOpacity="0.72"
              strokeWidth="0.7"
              strokeLinecap="round"
            />
          </>
        );

      /* 13. Golden Tick */
      case 'golden':
        return isSingle ? (
          <>
            <path
              d="M3.2 8.4L6.9 12.1L14.8 4"
              stroke={mainPaint}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="15.1" cy="3.6" r="1.1" fill="#fef08a" />
          </>
        ) : (
          <>
            <path
              d="M2.2 8.5L5.8 12.1L13.3 4.3M10.3 9.7L12.8 12.2L21.3 3.7"
              stroke={mainPaint}
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M22.8 2.2L23.3 3.4L24.5 3.9L23.3 4.4L22.8 5.6L22.3 4.4L21.1 3.9L22.3 3.4Z"
              fill="#fef08a"
            />
          </>
        );

      /* 14. Holographic Tick */
      case 'holographic':
        return isSingle ? (
          <>
            <path
              d="M3.2 8.4L7 12.2L14.8 4.1"
              stroke={mainPaint}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3.4 8.2L7 11.7L14.5 3.9"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="0.75"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <path
              d="M2.2 8.5L5.8 12.1L13.3 4.3"
              stroke={mainPaint}
              strokeWidth="2.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.4 9.8L12.9 12.2L21.6 3.7"
              stroke={mainPaint}
              strokeWidth="2.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="4.2" r="1.2" fill={mainPaint} />
          </>
        );

      /* 15. Pixel Tick */
      case 'pixel': {
        const pxBlocks1 = [
          [3, 8],
          [5, 10],
          [7, 12],
          [9, 10],
          [11, 8],
          [13, 6],
          [15, 4],
        ];
        const renderCheck = (offsetX: number, c: string) =>
          pxBlocks1.map(([x, y], idx) => (
            <rect
              key={`${offsetX}_${idx}`}
              x={x + offsetX}
              y={y}
              width="2"
              height="2"
              fill={c}
              shapeRendering="crispEdges"
            />
          ));
        return isSingle ? (
          <>{renderCheck(-1, mainPaint)}</>
        ) : (
          <>
            {renderCheck(-1, mainPaint)}
            {renderCheck(8, status === 'read' ? mainPaint : mainPaint)}
          </>
        );
      }

      /* 16. Cyber Tick */
      case 'cyber':
        return isSingle ? (
          <>
            <polyline
              points="2.5,8.2 5.2,8.2 7.5,12 14.5,3.5"
              stroke={mainPaint}
              strokeWidth="1.9"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <rect x="13.8" y="2.4" width="2.4" height="2.4" fill={secondary} />
          </>
        ) : (
          <>
            <polyline
              points="1.8,8.3 4,8.3 6.2,12 12.6,4"
              stroke={mainPaint}
              strokeWidth="1.8"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <polyline
              points="10,9.5 11.4,9.5 13.4,12.2 21.8,3.4"
              stroke={mainPaint}
              strokeWidth="1.8"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <rect x="21.4" y="2.3" width="2.5" height="2.5" fill={secondary} />
          </>
        );

      /* 17. Flame Tick */
      case 'flame': {
        const flameGlyph = (dx: number, fillOp: number) => (
          <g transform={`translate(${dx}, 0)`}>
            <path
              d="M8.4 1.6C9.5 3.7 12.4 5.3 12.4 8.6C12.4 11.3 10.4 13.5 7.9 13.5C5.2 13.5 3.4 11.5 3.4 8.9C3.4 6.9 4.5 5.3 5.5 4.3C5.6 5.6 6.4 6.2 6.9 6.2C6.7 4.4 7.3 2.8 8.4 1.6Z"
              fill={mainPaint}
              fillOpacity={fillOp}
              stroke={mainPaint}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M5.9 9.1L7.4 10.6L10.3 7.3"
              stroke={status === 'read' ? '#ffffff' : mainPaint}
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
        return isSingle ? (
          flameGlyph(1, 0.24)
        ) : (
          <>
            {flameGlyph(0.4, 0.22)}
            {flameGlyph(11.6, status === 'read' ? 0.65 : 0.34)}
          </>
        );
      }

      /* 18. Moon Tick */
      case 'moon': {
        const crescent = (dx: number, fillOp: number) => (
          <g transform={`translate(${dx}, 0)`}>
            <path
              d="M11.6 3.1C10.5 2.5 9.1 2.4 7.7 2.8C4.8 3.7 3 6.7 3.8 9.6C4.7 12.6 7.8 14.2 10.7 13.3C11.9 13 12.9 12.2 13.6 11.2C11.4 11.7 9 10.4 8.2 8.1C7.6 6 8.9 3.9 11.6 3.1Z"
              fill={mainPaint}
              fillOpacity={fillOp}
              stroke={mainPaint}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M9.7 7.6L11.4 9.2L14.8 5.6"
              stroke={mainPaint}
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
        return isSingle ? (
          crescent(0.5, 0.22)
        ) : (
          <>
            {crescent(0, 0.2)}
            {crescent(10.8, status === 'read' ? 0.55 : 0.3)}
          </>
        );
      }

      /* 19. Crystal Tick */
      case 'crystal': {
        const shard = (dx: number, fillOp: number) => (
          <g transform={`translate(${dx}, 0)`}>
            <polygon
              points="8,1.3 13.4,4.5 13.4,11.5 8,14.7 2.6,11.5 2.6,4.5"
              fill={mainPaint}
              fillOpacity={fillOp}
              stroke={mainPaint}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polyline
              points="2.8,4.6 8,7.4 13.2,4.6"
              stroke="#ffffff"
              strokeOpacity="0.4"
              strokeWidth="0.75"
              fill="none"
            />
            <path
              d="M5.6 8.3L7.4 10.1L10.8 6.4"
              stroke={status === 'read' ? '#ffffff' : mainPaint}
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
        return isSingle ? (
          shard(1, 0.22)
        ) : (
          <>
            {shard(0.5, 0.18)}
            {shard(11.5, status === 'read' ? 0.58 : 0.3)}
          </>
        );
      }

      /* 20. Custom Tick (Dynamic user combination) */
      case 'custom':
      default: {
        const sw = cfg.customConfig.strokeWidth || 2.0;
        const shape: TickCustomShape = cfg.customConfig.shape || 'rounded';

        if (shape === 'circle') {
          return isSingle ? (
            <>
              <circle cx="9" cy="8" r="5.6" fill={mainPaint} fillOpacity="0.2" stroke={mainPaint} strokeWidth="1.35" />
              <path d="M6.2 8.2L8.1 10.1L12 6" stroke={mainPaint} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            <>
              <circle cx="8.6" cy="8" r="5.3" fill={mainPaint} fillOpacity="0.16" stroke={mainPaint} strokeWidth="1.3" />
              <circle cx="18.6" cy="8" r="5.3" fill={mainPaint} fillOpacity="0.24" stroke={mainPaint} strokeWidth="1.3" />
              <path d="M6.3 8.1L7.9 9.7L11 6.3M16.3 8.1L17.9 9.7L21 6.3" stroke={mainPaint} strokeWidth={Math.min(sw, 2)} strokeLinecap="round" strokeLinejoin="round" />
            </>
          );
        }
        if (shape === 'diamond') {
          return isSingle ? (
            <>
              <polygon points="9,1.5 15.5,8 9,14.5 2.5,8" fill={mainPaint} fillOpacity="0.2" stroke={mainPaint} strokeWidth="1.3" />
              <path d="M6.2 8.2L8.1 10.1L12 6" stroke={mainPaint} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            <>
              <polygon points="8.6,1.6 14.6,8 8.6,14.4 2.6,8" fill={mainPaint} fillOpacity="0.18" stroke={mainPaint} strokeWidth="1.25" />
              <polygon points="18.8,1.6 24.8,8 18.8,14.4 12.8,8" fill={mainPaint} fillOpacity="0.26" stroke={mainPaint} strokeWidth="1.25" />
              <path d="M6.4 8.2L8 9.8L11 6.4M16.6 8.2L18.2 9.8L21.2 6.4" stroke={mainPaint} strokeWidth={Math.min(sw, 2)} strokeLinecap="round" strokeLinejoin="round" />
            </>
          );
        }
        if (shape === 'heart') {
          const customHeart = (cx: number, op: number) => (
            <g transform={`translate(${cx - 8}, 0)`}>
              <path d="M8 13.7C8 13.7 2.2 10 2.2 5.9C2.2 3.9 3.8 2.4 5.7 2.4C6.8 2.4 7.7 3 8 3.9C8.3 3 9.2 2.4 10.3 2.4C12.2 2.4 13.8 3.9 13.8 5.9C13.8 10 8 13.7 8 13.7Z" fill={mainPaint} fillOpacity={op} stroke={mainPaint} strokeWidth="1.25" />
              <path d="M5.5 7.4L7.3 9.1L10.7 5.7" stroke={status === 'read' ? '#ffffff' : mainPaint} strokeWidth={Math.min(sw, 1.8)} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
          return isSingle ? customHeart(9, 0.25) : <>{customHeart(8.4, 0.24)}{customHeart(19.2, 0.52)}</>;
        }
        if (shape === 'star') {
          const customStar = (dx: number, op: number) => (
            <g transform={`translate(${dx}, 0)`}>
              <polygon points="8,1.5 9.9,5.5 14.3,6.1 11.1,9.2 11.9,13.6 8,11.5 4.1,13.6 4.9,9.2 1.7,6.1 6.1,5.5" fill={mainPaint} fillOpacity={op} stroke={mainPaint} strokeWidth="1.2" strokeLinejoin="round" />
              <path d="M5.7 8.1L7.3 9.6L10.5 6.3" stroke={status === 'read' ? '#ffffff' : mainPaint} strokeWidth={Math.min(sw, 1.8)} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
          return isSingle ? customStar(1, 0.24) : <>{customStar(0.6, 0.22)}{customStar(11.4, 0.5)}</>;
        }
        if (shape === 'crystal') {
          const customShard = (dx: number, op: number) => (
            <g transform={`translate(${dx}, 0)`}>
              <polygon points="8,1.3 13.4,4.5 13.4,11.5 8,14.7 2.6,11.5 2.6,4.5" fill={mainPaint} fillOpacity={op} stroke={mainPaint} strokeWidth="1.2" />
              <path d="M5.6 8.3L7.4 10.1L10.8 6.4" stroke={status === 'read' ? '#ffffff' : mainPaint} strokeWidth={Math.min(sw, 1.8)} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
          return isSingle ? customShard(1, 0.24) : <>{customShard(0.5, 0.2)}{customShard(11.5, 0.48)}</>;
        }

        const isSharp = shape === 'sharp';
        const cap = isSharp ? 'butt' : 'round';
        const join = isSharp ? 'miter' : 'round';
        return isSingle ? (
          <path
            d="M3.2 8.4L6.9 12.1L14.8 4.1"
            stroke={mainPaint}
            strokeWidth={sw}
            strokeLinecap={cap}
            strokeLinejoin={join}
          />
        ) : (
          <>
            <path
              d="M2.2 8.5L5.8 12.1L13.3 4.3"
              stroke={mainPaint}
              strokeWidth={sw}
              strokeLinecap={cap}
              strokeLinejoin={join}
            />
            <path
              d="M10.1 9.8L12.6 12.2L21 3.8"
              stroke={mainPaint}
              strokeWidth={sw}
              strokeLinecap={cap}
              strokeLinejoin={join}
            />
          </>
        );
      }
    }
  };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 align-middle select-none ${animClass} ${className}`}
      style={{
        width: widthPx,
        height: heightPx,
        opacity: cfg.opacity,
        filter: filterStyle,
      }}
      title={STATUS_ARIA_LABEL[status]}
      aria-label={STATUS_ARIA_LABEL[status]}
      role="img"
    >
      <svg
        width={widthPx}
        height={heightPx}
        viewBox={viewBox}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={stroke} />
            <stop offset="100%" stopColor={secondary} />
          </linearGradient>

          <linearGradient id={glassGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="50%" stopColor={stroke} stopOpacity="0.18" />
            <stop offset="100%" stopColor={secondary} stopOpacity="0.28" />
          </linearGradient>

          <linearGradient id={chromeGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="42%" stopColor="#94a3b8" />
            <stop offset="55%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>

          <linearGradient id={holoGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="33%" stopColor="#38bdf8" />
            <stop offset="68%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#f472b6" />
          </linearGradient>

          <linearGradient id={customGradId} x1={gx1} y1={gy1} x2={gx2} y2={gy2}>
            <stop offset="0%" stopColor={stroke} />
            <stop offset="100%" stopColor={secondary} />
          </linearGradient>
        </defs>

        {renderShapeDesign()}
      </svg>
    </span>
  );
});
