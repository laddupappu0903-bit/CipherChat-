import { registerSW } from 'virtual:pwa-register';
import {
  ChatNotificationConfig,
  GlobalNotificationConfig,
  NotificationSoundId,
} from '../types/cipher';
import { playNotificationSound } from './sound';

export const DEFAULT_GLOBAL_NOTIFICATIONS: GlobalNotificationConfig = {
  enabled: true,
  showPreview: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
};

export const DEFAULT_CHAT_NOTIFICATION: ChatNotificationConfig = {
  mode: 'all',
  sound: 'crystal',
  vibrate: true,
  popupStyle: 'banner',
};

export function isWithinQuietHours(cfg: GlobalNotificationConfig): boolean {
  if (!cfg.quietHoursEnabled || !cfg.quietStart || !cfg.quietEnd) return false;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = cfg.quietStart.split(':').map(Number);
  const [eh, em] = cfg.quietEnd.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin <= endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  return nowMin >= startMin || nowMin < endMin;
}

export async function registerCipherServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    registerSW({
      immediate: true,
      onRegisterError(error) {
        console.warn('Service worker registration skipped:', error);
      },
    });
    let reg = (await navigator.serviceWorker.getRegistration?.()) || null;
    if (!reg && import.meta.env.DEV) {
      reg = await navigator.serviceWorker
        .register('/sw-push.js', { scope: '/' })
        .catch(() => null);
    }
    return reg;
  } catch (err) {
    console.warn('Service worker registration skipped:', err);
    return null;
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function dispatchCipherNotification(opts: {
  title: string;
  body: string;
  chatId?: string;
  tag?: string;
  sound?: NotificationSoundId;
  vibrate?: boolean;
  silentSoundOnly?: boolean;
  globalCfg?: GlobalNotificationConfig;
  chatCfg?: ChatNotificationConfig;
  isGhost?: boolean;
  isGroupMention?: boolean;
}): Promise<void> {
  const globalCfg = opts.globalCfg || DEFAULT_GLOBAL_NOTIFICATIONS;
  const chatCfg = opts.chatCfg || DEFAULT_CHAT_NOTIFICATION;

  if (!globalCfg.enabled) return;
  if (isWithinQuietHours(globalCfg)) return;

  if (!opts.isGroupMention) {
    if (chatCfg.mode === 'mute') return;
    if (chatCfg.mode === 'mentions') return;
  }

  // Respect Ghost notification masking & silent requests
  const finalTitle = opts.isGhost ? 'Ghost Message' : opts.title;
  const finalBody = opts.isGhost
    ? 'Ghost Message'
    : globalCfg.showPreview
    ? opts.body
    : 'New encrypted message';

  if (!opts.silentSoundOnly && chatCfg.popupStyle !== 'silent') {
    playNotificationSound(opts.sound || chatCfg.sound);
    if ((opts.vibrate ?? chatCfg.vibrate) && 'vibrate' in navigator) {
      navigator.vibrate?.([100, 50, 100]);
    }
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg?.active) {
        reg.active.postMessage({
          type: 'SHOW_NOTIFICATION',
          payload: {
            title: finalTitle,
            body: finalBody,
            tag: opts.tag || opts.chatId || 'cipherchat',
            vibrate: opts.vibrate ?? chatCfg.vibrate,
            chatId: opts.chatId,
          },
        });
        return;
      }
      new Notification(finalTitle, {
        body: finalBody,
        icon: '/icon.svg',
        tag: opts.tag || opts.chatId || 'cipherchat',
      });
    } catch {
      // ignore if window notification unavailable
    }
  }
}
