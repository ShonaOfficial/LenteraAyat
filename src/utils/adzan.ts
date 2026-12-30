import { readJsonStorage, writeJsonStorage } from './helpers';

export type PrayerAlertKey = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export type AdzanVoiceId = 'alafasy' | 'nafees' | 'ozcan';

export interface AdzanVoiceOption {
  id: AdzanVoiceId;
  name: string;
  origin: string;
  url: string;
}

export const ADZAN_VOICES: AdzanVoiceOption[] = [
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    origin: 'Kuwait',
    url: 'https://cdn.aladhan.com/audio/adhans/a9.mp3',
  },
  {
    id: 'nafees',
    name: 'Ahmad al-Nafees',
    origin: 'Kuwait',
    url: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
  },
  {
    id: 'ozcan',
    name: 'Hafiz Mustafa Özcan',
    origin: 'Turki',
    url: 'https://cdn.aladhan.com/audio/adhans/a2.mp3',
  },
];

export const ADZAN_PRAYER_META: Array<{
  key: PrayerAlertKey;
  label: string;
  arabic: string;
}> = [
  { key: 'Fajr', label: 'Subuh', arabic: 'الفجر' },
  { key: 'Dhuhr', label: 'Dzuhur', arabic: 'الظهر' },
  { key: 'Asr', label: 'Ashar', arabic: 'العصر' },
  { key: 'Maghrib', label: 'Maghrib', arabic: 'المغرب' },
  { key: 'Isha', label: 'Isya', arabic: 'العشاء' },
];

export interface AdzanSettings {
  enabled: boolean;
  notifyEnabled: boolean;
  voiceId: AdzanVoiceId;
  volume: number;
  methodId: number;
  prayers: Record<PrayerAlertKey, boolean>;
}

export const DEFAULT_ADZAN_SETTINGS: AdzanSettings = {
  enabled: true,
  notifyEnabled: true,
  voiceId: 'alafasy',
  volume: 0.9,
  methodId: 20,
  prayers: {
    Fajr: true,
    Dhuhr: true,
    Asr: true,
    Maghrib: true,
    Isha: true,
  },
};

export interface CachedPrayerTimings {
  dateKey: string;
  cityId: string;
  methodId: number;
  timings: Record<PrayerAlertKey, string>;
}

export const ADZAN_SETTINGS_KEY = 'lentera_adzan_settings_v1';
export const ADZAN_TIMINGS_CACHE_KEY = 'lentera_adzan_timings_v1';
export const ADZAN_TRIGGERED_KEY = 'lentera_adzan_triggered_v1';

export function readAdzanSettings(): AdzanSettings {
  const saved = readJsonStorage<Partial<AdzanSettings>>(ADZAN_SETTINGS_KEY, {});
  const validVoice = ADZAN_VOICES.some((v) => v.id === saved.voiceId)
    ? (saved.voiceId as AdzanVoiceId)
    : DEFAULT_ADZAN_SETTINGS.voiceId;
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_ADZAN_SETTINGS.enabled,
    notifyEnabled:
      typeof saved.notifyEnabled === 'boolean'
        ? saved.notifyEnabled
        : DEFAULT_ADZAN_SETTINGS.notifyEnabled,
    voiceId: validVoice,
    volume:
      typeof saved.volume === 'number' && Number.isFinite(saved.volume)
        ? Math.min(1, Math.max(0.1, saved.volume))
        : DEFAULT_ADZAN_SETTINGS.volume,
    methodId:
      typeof saved.methodId === 'number' && Number.isFinite(saved.methodId)
        ? saved.methodId
        : DEFAULT_ADZAN_SETTINGS.methodId,
    prayers: {
      Fajr: saved.prayers?.Fajr ?? true,
      Dhuhr: saved.prayers?.Dhuhr ?? true,
      Asr: saved.prayers?.Asr ?? true,
      Maghrib: saved.prayers?.Maghrib ?? true,
      Isha: saved.prayers?.Isha ?? true,
    },
  };
}

export function writeAdzanSettings(settings: AdzanSettings): void {
  writeJsonStorage(ADZAN_SETTINGS_KEY, settings);
}

export function getAdzanVoice(voiceId: AdzanVoiceId): AdzanVoiceOption {
  return ADZAN_VOICES.find((v) => v.id === voiceId) || ADZAN_VOICES[0];
}

export function cleanPrayerClock(raw?: string): string {
  const first = (raw || '').split(' ')[0].trim();
  const match = first.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export type BrowserNotifPermission = NotificationPermission | 'unsupported';

export function getNotificationPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestPrayerNotificationPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function showPrayerNotification(params: {
  title: string;
  body: string;
  tag: string;
  prayerKey?: PrayerAlertKey | 'test';
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: params.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: params.tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [250, 120, 250, 120, 420],
    data: {
      url: '/?tab=jadwal',
      prayerKey: params.prayerKey || 'test',
    },
  };

  // Prefer Service Worker notification so Mobile/Android/PWA displays it reliably
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification API below
  }

  try {
    const notif = new Notification(params.title, options);
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
