import { useState } from 'react';
import { Bell, BellOff, BellRing, Check, Play, Volume2 } from 'lucide-react';
import {
  ADZAN_PRAYER_META,
  ADZAN_VOICES,
  getNotificationPermission,
  requestPrayerNotificationPermission,
  type AdzanSettings,
  type BrowserNotifPermission,
  type PrayerAlertKey,
} from '../utils/adzan';

interface AdzanSettingsCardProps {
  settings: AdzanSettings;
  onChange: (next: AdzanSettings) => void;
  onTestAdzan: () => void;
  onToast?: (msg: string) => void;
}

export function AdzanSettingsCard({
  settings,
  onChange,
  onTestAdzan,
  onToast,
}: AdzanSettingsCardProps) {
  const [notifPerm, setNotifPerm] = useState<BrowserNotifPermission>(() =>
    getNotificationPermission()
  );

  const handleRequestNotif = async () => {
    const result = await requestPrayerNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      onChange({ ...settings, notifyEnabled: true });
      onToast?.('Notifikasi Adzan HP & Desktop berhasil diaktifkan!');
    } else if (result === 'denied') {
      onToast?.('Izin notifikasi diblokir browser. Aktifkan lewat pengaturan situs.');
    } else if (result === 'unsupported') {
      onToast?.('Browser ini tidak mendukung notifikasi sistem.');
    }
  };

  const togglePrayer = (key: PrayerAlertKey) => {
    onChange({
      ...settings,
      prayers: {
        ...settings.prayers,
        [key]: !settings.prayers[key],
      },
    });
  };

  return (
    <section
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-4"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="la-icon-tile la-tile-amber w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
            <BellRing className={`w-5 h-5 ${settings.enabled ? 'animate-bell-ring' : ''}`} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-bold text-[var(--ink)] leading-tight">
              Suara Adzan &amp; Notifikasi Sholat
            </h2>
            <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5">
              Otomatis berbunyi &amp; muncul di notifikasi HP/Desktop tepat saat masuk waktu sholat.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
          className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
            settings.enabled ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-slate-700'
          }`}
          role="switch"
          aria-checked={settings.enabled}
          aria-label="Aktifkan suara adzan otomatis"
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              settings.enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Notification permission status */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {notifPerm === 'granted' && settings.notifyEnabled ? (
            <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <BellOff className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--ink)]">
              Notifikasi HP &amp; Desktop:{' '}
              <span
                className={
                  notifPerm === 'granted'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : notifPerm === 'denied'
                      ? 'text-rose-600 dark:text-rose-300'
                      : 'text-amber-700 dark:text-amber-300'
                }
              >
                {notifPerm === 'granted'
                  ? settings.notifyEnabled
                    ? 'Aktif'
                    : 'Dijeda'
                  : notifPerm === 'denied'
                    ? 'Diblokir Browser'
                    : notifPerm === 'unsupported'
                      ? 'Tidak Didukung'
                      : 'Belum Diizinkan'}
              </span>
            </p>
            <p className="text-[11px] text-[var(--ink-muted)]">
              {notifPerm === 'granted'
                ? 'Pengingat akan muncul saat tab/aplikasi LenteraAyat aktif atau terbuka di latar.'
                : notifPerm === 'denied'
                  ? 'Buka ikon gembok di address bar browser untuk mengizinkan Notifikasi.'
                  : 'Ketuk tombol di samping agar notifikasi adzan bisa muncul di HP & Desktop.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={handleRequestNotif}
              className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer hover:brightness-110 transition whitespace-nowrap"
            >
              Izinkan Notifikasi
            </button>
          )}
          {notifPerm === 'granted' && (
            <button
              type="button"
              onClick={() => onChange({ ...settings, notifyEnabled: !settings.notifyEnabled })}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition whitespace-nowrap ${
                settings.notifyEnabled
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/40'
                  : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
              }`}
            >
              {settings.notifyEnabled ? 'Notif Aktif' : 'Aktifkan Notif'}
            </button>
          )}
        </div>
      </div>

      {/* Muadzin voice picker */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-[var(--ink)]">Pilihan Suara Adzan (Muadzin)</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ADZAN_VOICES.map((voice) => {
            const selected = settings.voiceId === voice.id;
            return (
              <button
                key={voice.id}
                type="button"
                onClick={() => onChange({ ...settings, voiceId: voice.id })}
                className={`rounded-2xl border-2 px-3 py-2.5 text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                  selected
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--ink)] truncate">{voice.name}</p>
                  <p className="text-[10.5px] text-[var(--ink-muted)]">{voice.origin}</p>
                </div>
                {selected && (
                  <span className="w-5 h-5 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-prayer toggles */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-[var(--ink)]">Waktu Sholat yang Diingatkan</p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {ADZAN_PRAYER_META.map((p) => {
            const active = settings.prayers[p.key];
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => togglePrayer(p.key)}
                className={`rounded-2xl border-2 px-2.5 py-2 text-center transition cursor-pointer ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] opacity-75'
                }`}
              >
                <div className="flex items-center justify-center gap-1 text-xs font-bold">
                  {active ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
                  <span>{p.label}</span>
                </div>
                <div className="font-arabic text-sm opacity-80 leading-tight mt-0.5">
                  {p.arabic}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Volume + Test button */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="flex items-center gap-2.5 flex-1 min-w-[190px]">
          <Volume2 className="w-4 h-4 text-[var(--primary-ink)] shrink-0" />
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => onChange({ ...settings, volume: Number(e.target.value) })}
            className="w-full"
            aria-label="Volume suara adzan"
          />
          <span className="text-xs font-bold text-[var(--ink-muted)] tabular-nums w-9 text-right">
            {Math.round(settings.volume * 100)}%
          </span>
        </label>

        <button
          type="button"
          onClick={async () => {
            if (notifPerm === 'default') {
              const perm = await requestPrayerNotificationPermission();
              setNotifPerm(perm);
            }
            onTestAdzan();
          }}
          className="btn-gold-neu inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Tes Adzan &amp; Notifikasi
        </button>
      </div>
    </section>
  );
}
