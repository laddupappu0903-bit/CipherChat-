import { CallRingtone, NotificationSoundId } from '../types/cipher';

let sharedAudioCtx: AudioContext | null = null;
const ACOUSTICS_STORAGE_KEY = 'cipherchat_liquid_acoustics';
let lastAcousticMs = 0;

export function isLiquidAcousticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = window.localStorage.getItem(ACOUSTICS_STORAGE_KEY);
    return val !== 'off';
  } catch {
    return true;
  }
}

export function setLiquidAcousticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACOUSTICS_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage quota errors
  }
}

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Physically inspired Minnaert resonant water-bubble acoustic chirp.
 * A real water droplet impact excites an air cavity whose pitch sweeps
 * exponentially upward as meniscus oscillation damps out.
 */
export function playWaterDropAcoustic(
  kind: 'bead' | 'land' | 'toggle_on' | 'toggle_off' | 'unlock'
): void {
  if (!isLiquidAcousticsEnabled()) return;
  if (typeof window !== 'undefined') {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
  }
  const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowPerf - lastAcousticMs < 48 && kind !== 'unlock') return;
  lastAcousticMs = nowPerf;

  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const triggerChirp = (
      startHz: number,
      endHz: number,
      durationSec: number,
      peakGain: number,
      delaySec = 0
    ) => {
      const t0 = now + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, t0);
      osc.frequency.exponentialRampToValueAtTime(endHz, t0 + durationSec);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + durationSec + 0.015);
    };

    switch (kind) {
      case 'bead':
        triggerChirp(740, 1460, 0.055, 0.022);
        break;
      case 'land':
        triggerChirp(520, 1180, 0.075, 0.028);
        triggerChirp(980, 1520, 0.05, 0.012, 0.024);
        break;
      case 'toggle_on':
        triggerChirp(580, 1340, 0.07, 0.026);
        break;
      case 'toggle_off':
        triggerChirp(980, 620, 0.065, 0.022);
        break;
      case 'unlock':
        triggerChirp(460, 960, 0.09, 0.032, 0);
        triggerChirp(720, 1480, 0.11, 0.028, 0.06);
        triggerChirp(1080, 1920, 0.13, 0.02, 0.12);
        break;
    }
  } catch {
    // ignore autoplay restriction prior to gesture
  }
}

function playTone(
  freq: number,
  durationSec: number,
  delaySec = 0,
  type: OscillatorType = 'sine',
  gainPeak = 0.08
) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const NOTIFICATION_SOUND_OPTIONS: {
  id: NotificationSoundId;
  label: string;
}[] = [
  { id: 'crystal', label: 'Crystal Glass' },
  { id: 'pulse', label: 'Vault Pulse' },
  { id: 'aurora', label: 'Aurora Chime' },
  { id: 'chime', label: 'Warm Chime' },
  { id: 'soft_drop', label: 'Soft Droplet' },
];

export function playNotificationSound(id: NotificationSoundId): void {
  try {
    switch (id) {
      case 'crystal':
        playTone(880, 0.14, 0, 'sine', 0.07);
        playTone(1318.5, 0.24, 0.09, 'sine', 0.06);
        break;
      case 'pulse':
        playTone(523.25, 0.1, 0, 'triangle', 0.08);
        playTone(659.25, 0.16, 0.11, 'triangle', 0.07);
        break;
      case 'aurora':
        playTone(587.33, 0.18, 0, 'sine', 0.06);
        playTone(880, 0.2, 0.1, 'sine', 0.06);
        playTone(1174.66, 0.28, 0.2, 'sine', 0.05);
        break;
      case 'chime':
        playTone(783.99, 0.2, 0, 'sine', 0.07);
        playTone(1046.5, 0.3, 0.12, 'sine', 0.06);
        break;
      case 'soft_drop':
        playTone(660, 0.12, 0, 'sine', 0.06);
        playTone(987.77, 0.18, 0.08, 'sine', 0.05);
        break;
    }
  } catch {
    // ignore browser autoplay restriction
  }
}

export function startRingtoneLoop(ringtone: CallRingtone): () => void {
  if (ringtone === 'silent') return () => {};

  const playCycle = () => {
    try {
      if (ringtone === 'soft') {
        playTone(523.25, 0.32, 0, 'sine', 0.07);
        playTone(659.25, 0.36, 0.25, 'sine', 0.07);
        playTone(783.99, 0.45, 0.5, 'sine', 0.06);
      } else if (ringtone === 'classic') {
        playTone(440, 0.18, 0, 'triangle', 0.08);
        playTone(480, 0.18, 0.2, 'triangle', 0.08);
        playTone(440, 0.18, 0.45, 'triangle', 0.08);
        playTone(480, 0.18, 0.65, 'triangle', 0.08);
      } else {
        // melody
        playTone(659.25, 0.22, 0, 'sine', 0.07);
        playTone(783.99, 0.22, 0.2, 'sine', 0.07);
        playTone(987.77, 0.26, 0.4, 'sine', 0.07);
        playTone(1174.66, 0.42, 0.62, 'sine', 0.06);
      }
    } catch {
      // ignore
    }
  };

  playCycle();
  const id = window.setInterval(playCycle, 2200);
  return () => clearInterval(id);
}

// Gentle synthesized ambient chord loop for TakeABreathOverlay
export function startCalmSongLoop(): () => void {
  let stopped = false;
  const chords = [
    [220, 277.18, 329.63], // A major soft
    [196, 246.94, 293.66], // G major soft
    [174.61, 220, 261.63], // F major7 warmth
    [164.81, 196, 246.94], // Em7 exhale
  ];
  let step = 0;

  const playPad = () => {
    if (stopped) return;
    const notes = chords[step % chords.length];
    step++;
    notes.forEach((f, idx) => {
      playTone(f, 3.2, idx * 0.15, 'sine', 0.045);
    });
  };

  playPad();
  const timer = window.setInterval(playPad, 3400);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
