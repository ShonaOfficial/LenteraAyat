import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Loader2, Play, Square, Volume2, X } from 'lucide-react';
import { INDONESIAN_CITIES } from '../data/learningContent';
import {
  ADZAN_PRAYER_META,
  ADZAN_TIMINGS_CACHE_KEY,
  ADZAN_TRIGGERED_KEY,
  cleanPrayerClock,
  getAdzanVoice,
  showPrayerNotification,
  type AdzanSettings,
  type CachedPrayerTimings,
  type PrayerAlertKey,
} from '../utils/adzan';
import { announceAudioPlay, subscribeOtherAudioPlay } from '../utils/audioHub';
import {
  fetchWithTimeout,
  getTodayDateKey,
  readJsonStorage,
  writeJsonStorage,
} from '../utils/helpers';

interface AdzanAlertState {
  prayerKey: PrayerAlertKey | 'test';
  label: string;
  arabic: string;
  timeText: string;
  cityName: string;
  voiceName: string;
  status: 'loading' | 'playing' | 'blocked' | 'error' | 'done';
}

interface AdzanAlertManagerProps {
  selectedCityId: string;
  settings: AdzanSettings;
  testSignal: number;
  stopSignal: number;
  onToast: (msg: string) => void;
}

function getClockHHMM(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function AdzanAlertManager({
  selectedCityId,
  settings,
  testSignal,
  stopSignal,
  onToast,
}: AdzanAlertManagerProps) {
  const [timings, setTimings] = useState<Record<PrayerAlertKey, string> | null>(() => {
    const cached = readJsonStorage<CachedPrayerTimings | null>(ADZAN_TIMINGS_CACHE_KEY, null);
    if (
      cached &&
      cached.dateKey === getTodayDateKey() &&
      cached.cityId === selectedCityId &&
      cached.methodId === settings.methodId
    ) {
      return cached.timings;
    }
    return null;
  });
  const [activeAlert, setActiveAlert] = useState<AdzanAlertState | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoCloseTimerRef = useRef<number | null>(null);
  const lastTestSignalRef = useRef<number>(testSignal);
  const lastStopSignalRef = useRef<number>(stopSignal);
  const unlockedRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const timingsRef = useRef(timings);
  timingsRef.current = timings;

  const clearAutoCloseTimer = useCallback(() => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }, []);

  const scheduleAutoClose = useCallback(
    (delayMs = 1200) => {
      clearAutoCloseTimer();
      autoCloseTimerRef.current = window.setTimeout(() => {
        autoCloseTimerRef.current = null;
        setActiveAlert(null);
      }, delayMs);
    },
    [clearAutoCloseTimer]
  );

  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );

  // Stop & dismiss active adzan
  const stopAdzan = useCallback(
    (dismiss = true) => {
      clearAutoCloseTimer();
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore pause reset errors
        }
      }
      if (dismiss) setActiveAlert(null);
      else setActiveAlert((prev) => (prev ? { ...prev, status: 'done' } : null));
    },
    [clearAutoCloseTimer]
  );

  // Sync live volume changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.min(1, Math.max(0.05, settings.volume));
    }
  }, [settings.volume]);

  // Pause adzan if another audio source starts playing
  useEffect(() => {
    return subscribeOtherAudioPlay('adzan', () => {
      if (audioRef.current && !audioRef.current.paused) {
        stopAdzan(true);
      }
    });
  }, [stopAdzan]);

  // Unlock shared HTMLAudioElement on first user gesture so scheduled adzan plays reliably
  useEffect(() => {
    const handleUnlock = () => {
      if (unlockedRef.current) return;
      unlockedRef.current = true;
      if (!audioRef.current) {
        const audio = new Audio();
        audio.preload = 'none';
        audioRef.current = audio;
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', handleUnlock);
  }, []);

  // Cleanup audio and timers on unmount
  useEffect(() => {
    return () => {
      clearAutoCloseTimer();
      if (audioRef.current) {
        audioRef.current.onplaying = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, [clearAutoCloseTimer]);

  // Fetch today's prayer timings from Aladhan API (cached locally)
  useEffect(() => {
    let active = true;
    const todayKey = getTodayDateKey();
    const cached = readJsonStorage<CachedPrayerTimings | null>(ADZAN_TIMINGS_CACHE_KEY, null);
    if (
      cached &&
      cached.dateKey === todayKey &&
      cached.cityId === selectedCityId &&
      cached.methodId === settings.methodId
    ) {
      setTimings(cached.timings);
    }

    fetchWithTimeout(
      `https://api.aladhan.com/v1/timings?latitude=${city.lat}&longitude=${city.lng}&method=${settings.methodId}`,
      {},
      9000
    )
      .then((res) => res.json())
      .then((json: { data?: { timings?: Partial<Record<PrayerAlertKey, string>> } }) => {
        if (!active || !json.data?.timings) return;
        const raw = json.data.timings;
        const normalized: Record<PrayerAlertKey, string> = {
          Fajr: cleanPrayerClock(raw.Fajr),
          Dhuhr: cleanPrayerClock(raw.Dhuhr),
          Asr: cleanPrayerClock(raw.Asr),
          Maghrib: cleanPrayerClock(raw.Maghrib),
          Isha: cleanPrayerClock(raw.Isha),
        };
        if (!normalized.Fajr || !normalized.Maghrib) return;
        setTimings(normalized);
        writeJsonStorage<CachedPrayerTimings>(ADZAN_TIMINGS_CACHE_KEY, {
          dateKey: todayKey,
          cityId: selectedCityId,
          methodId: settings.methodId,
          timings: normalized,
        });
      })
      .catch(() => {
        // Keep cached timings if offline
      });

    return () => {
      active = false;
    };
  }, [city.lat, city.lng, selectedCityId, settings.methodId]);

  const playAdzanAudio = useCallback(
    async (voiceId: AdzanSettings['voiceId'], volume: number) => {
      clearAutoCloseTimer();
      const voice = getAdzanVoice(voiceId);
      announceAudioPlay('adzan');

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      audio.src = voice.url;
      audio.volume = Math.min(1, Math.max(0.05, volume));
      audio.currentTime = 0;

      audio.onplaying = () => {
        clearAutoCloseTimer();
        setActiveAlert((prev) => (prev ? { ...prev, status: 'playing' } : null));
      };
      audio.onended = () => {
        setActiveAlert((prev) => (prev ? { ...prev, status: 'done' } : null));
        scheduleAutoClose(1200);
      };
      audio.onerror = () => {
        clearAutoCloseTimer();
        setActiveAlert((prev) => (prev ? { ...prev, status: 'error' } : null));
      };

      try {
        await audio.play();
        setActiveAlert((prev) => (prev ? { ...prev, status: 'playing' } : null));
      } catch {
        setActiveAlert((prev) => (prev ? { ...prev, status: 'blocked' } : null));
      }
    },
    [clearAutoCloseTimer, scheduleAutoClose]
  );

  const triggerPrayerAlert = useCallback(
    async (prayerKey: PrayerAlertKey | 'test', timeText: string) => {
      const cfg = settingsRef.current;
      const voice = getAdzanVoice(cfg.voiceId);
      const meta = ADZAN_PRAYER_META.find((p) => p.key === prayerKey);
      const label = prayerKey === 'test' ? 'Tes Adzan' : meta?.label || prayerKey;
      const arabic = prayerKey === 'test' ? 'الله أكبر' : meta?.arabic || 'الصلاة';

      setActiveAlert({
        prayerKey,
        label,
        arabic,
        timeText,
        cityName: city.name,
        voiceName: voice.name,
        status: cfg.enabled || prayerKey === 'test' ? 'loading' : 'done',
      });

      // Fire HP / Desktop Notification
      if (cfg.notifyEnabled || prayerKey === 'test') {
        const title =
          prayerKey === 'test'
            ? `Tes Pengingat Adzan · ${city.name}`
            : `Telah Masuk Waktu ${label} (${timeText})`;
        const body =
          prayerKey === 'test'
            ? `Notifikasi dan suara adzan (${voice.name}) aktif untuk wilayah ${city.name}.`
            : `Mari tunaikan sholat ${label} tepat waktu • Wilayah ${city.name}.`;
        await showPrayerNotification({
          title,
          body,
          tag: `lentera-adzan-${prayerKey}-${getTodayDateKey()}`,
          prayerKey,
        });
      }

      // Vibrate briefly on supported mobile devices
      try {
        navigator.vibrate?.([200, 100, 200, 100, 320]);
      } catch {
        // Ignore unsupported vibration API
      }

      // Play Adzan sound, or auto-close silent notification reminder after 12s
      if (cfg.enabled || prayerKey === 'test') {
        await playAdzanAudio(cfg.voiceId, cfg.volume);
      } else {
        scheduleAutoClose(12000);
      }
    },
    [city.name, playAdzanAudio, scheduleAutoClose]
  );

  // Trigger test adzan from Settings or JadwalView
  useEffect(() => {
    if (testSignal === lastTestSignalRef.current) return;
    lastTestSignalRef.current = testSignal;
    const nowText = getClockHHMM();
    triggerPrayerAlert('test', nowText);
    onToast('Memutar tes adzan & mengirim notifikasi...');
  }, [testSignal, triggerPrayerAlert, onToast]);

  // External stop trigger
  useEffect(() => {
    if (stopSignal === lastStopSignalRef.current) return;
    lastStopSignalRef.current = stopSignal;
    stopAdzan(true);
  }, [stopSignal, stopAdzan]);

  // Monitor exact prayer minute every 10s + on tab visibility/focus
  useEffect(() => {
    const checkPrayerTime = () => {
      const cfg = settingsRef.current;
      const curTimings = timingsRef.current;
      if (!curTimings || (!cfg.enabled && !cfg.notifyEnabled)) return;

      const now = new Date();
      const dateKey = getTodayDateKey(now);
      const hhmm = getClockHHMM(now);
      const triggered = readJsonStorage<Record<string, boolean>>(ADZAN_TRIGGERED_KEY, {});

      for (const p of ADZAN_PRAYER_META) {
        if (!cfg.prayers[p.key]) continue;
        const targetClock = curTimings[p.key];
        if (!targetClock || targetClock !== hhmm) continue;

        const trigKey = `${dateKey}_${selectedCityId}_${p.key}`;
        if (triggered[trigKey]) continue;

        // Keep only today's keys so localStorage stays tiny
        const nextTriggered: Record<string, boolean> = {};
        for (const [k, v] of Object.entries(triggered)) {
          if (k.startsWith(dateKey)) nextTriggered[k] = v;
        }
        nextTriggered[trigKey] = true;
        writeJsonStorage(ADZAN_TRIGGERED_KEY, nextTriggered);

        triggerPrayerAlert(p.key, targetClock);
        break;
      }
    };

    checkPrayerTime();
    const interval = window.setInterval(checkPrayerTime, 10000);
    const onWake = () => {
      if (document.visibilityState === 'visible') checkPrayerTime();
    };
    window.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', checkPrayerTime);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', checkPrayerTime);
    };
  }, [selectedCityId, triggerPrayerAlert]);

  if (!activeAlert) return null;

  return (
    <div
      className="pointer-events-auto w-full rounded-2xl border-2 border-[#e5b94c]/80 bg-[var(--surface-strong)] p-3.5 sm:p-4 animate-modal-rise"
      role="alert"
      aria-live="assertive"
      style={{
        boxShadow: '0 20px 44px rgba(15, 23, 42, 0.34), 0 0 0 1px rgba(229, 185, 76, 0.25)',
      }}
    >
      <div className="flex items-start gap-3">
        <div className="la-icon-tile la-tile-amber w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
          {activeAlert.status === 'loading' ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : activeAlert.status === 'playing' ? (
            <Volume2 className="w-5 h-5 animate-pulse" />
          ) : (
            <BellRing className="w-5 h-5 animate-bell-ring" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[15px] font-bold text-[var(--primary-ink)] truncate">
              {activeAlert.prayerKey === 'test'
                ? 'Tes Pengingat Adzan'
                : `Waktu ${activeAlert.label} • ${activeAlert.timeText}`}
            </p>
            <button
              type="button"
              onClick={() => stopAdzan(true)}
              className="p-1 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              aria-label="Tutup pengingat adzan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11.5px] text-[var(--ink-muted)] truncate mt-0.5">
            {activeAlert.cityName} · {activeAlert.voiceName}
          </p>

          <div className="flex items-center justify-between gap-2 mt-2.5">
            <span className="text-[11px] font-semibold text-[var(--arti-ink)]">
              {activeAlert.status === 'loading' && 'Menyiapkan suara adzan...'}
              {activeAlert.status === 'playing' && 'Suara adzan sedang berkumandang'}
              {activeAlert.status === 'blocked' && 'Browser menahan putar otomatis — ketuk Putar'}
              {activeAlert.status === 'error' && 'Gagal memuat audio adzan (cek koneksi)'}
              {activeAlert.status === 'done' &&
                `Adzan ${activeAlert.label} selesai`}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              {(activeAlert.status === 'blocked' || activeAlert.status === 'error') && (
                <button
                  type="button"
                  onClick={() => playAdzanAudio(settings.voiceId, settings.volume)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-[var(--primary)] text-white cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  Putar
                </button>
              )}
              {(activeAlert.status === 'playing' || activeAlert.status === 'loading') && (
                <button
                  type="button"
                  onClick={() => stopAdzan(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Hentikan
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
