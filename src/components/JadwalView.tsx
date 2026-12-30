import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, Clock, MapPin, RefreshCw, Volume2 } from 'lucide-react';
import {
  getNotificationPermission,
  requestPrayerNotificationPermission,
  type AdzanSettings,
  type PrayerAlertKey,
} from '../utils/adzan';
import { fetchWithTimeout } from '../utils/helpers';

interface PrayerTimings {
  Imsak: string;
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

const PRAYER_LIST: Array<{ key: keyof PrayerTimings; label: string; desc: string }> = [
  { key: 'Imsak', label: 'Imsak', desc: 'Batas sahur' },
  { key: 'Fajr', label: 'Subuh', desc: 'Sholat fajar' },
  { key: 'Sunrise', label: 'Terbit', desc: 'Syuruq' },
  { key: 'Dhuhr', label: 'Dzuhur', desc: 'Tengah hari' },
  { key: 'Asr', label: 'Ashar', desc: 'Sore hari' },
  { key: 'Maghrib', label: 'Maghrib', desc: 'Terbenam matahari' },
  { key: 'Isha', label: 'Isya', desc: 'Malam hari' },
];

function cleanTime(t: string): string {
  return (t || '').split(' ')[0];
}

function toMinutes(t: string): number {
  const [h, m] = cleanTime(t).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

interface JadwalViewProps {
  onToast: (msg: string) => void;
  adzanSettings: AdzanSettings;
  onChangeAdzanSettings: (next: AdzanSettings) => void;
  onTestAdzan: () => void;
}

const ADZAN_KEYS = new Set<PrayerAlertKey>(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);

export function JadwalView({
  onToast,
  adzanSettings,
  onChangeAdzanSettings,
  onTestAdzan,
}: JadwalViewProps) {
  const [locationLabel, setLocationLabel] = useState('Kota Singkawang, Kalbar');
  const [coords, setCoords] = useState({ lat: 0.9092, lng: 108.9846 });
  const [timings, setTimings] = useState<PrayerTimings | null>(null);
  const [hijriDate, setHijriDate] = useState('');
  const [gregorianDate, setGregorianDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [nowMin, setNowMin] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const loadSchedule = useCallback(async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const res = await fetchWithTimeout(
        `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lng}&method=20`,
        {},
        10000
      );
      const json = (await res.json()) as {
        data?: {
          timings?: PrayerTimings;
          date?: {
            readable?: string;
            hijri?: { day: string; month: { en: string }; year: string };
          };
        };
      };
      if (json.data?.timings) {
        setTimings(json.data.timings);
        const h = json.data.date?.hijri;
        if (h) setHijriDate(`${h.day} ${h.month.en} ${h.year} H`);
        setGregorianDate(json.data.date?.readable || new Date().toLocaleDateString('id-ID'));
      }
    } catch {
      onToast('Gagal memuat jadwal sholat');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadSchedule(coords.lat, coords.lng);
  }, [coords, loadSchedule]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      onToast('Perangkat tidak mendukung GPS');
      return;
    }
    onToast('Mencari lokasi GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        setLocationLabel(`Lokasi GPS (${lat}, ${lng})`);
        setCoords({ lat, lng });
      },
      () => {
        onToast('Izin lokasi ditolak, menggunakan Singkawang');
      },
      { timeout: 10000 }
    );
  };

  const nextPrayer = useMemo(() => {
    if (!timings) return null;
    for (const p of PRAYER_LIST) {
      if (p.key === 'Sunrise') continue;
      const pm = toMinutes(timings[p.key]);
      if (pm > nowMin) {
        const diff = pm - nowMin;
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        return {
          key: p.key,
          label: p.label,
          time: cleanTime(timings[p.key]),
          countdown: hrs > 0 ? `${hrs} jam ${mins} menit lagi` : `${mins} menit lagi`,
        };
      }
    }
    return {
      key: 'Fajr' as keyof PrayerTimings,
      label: 'Subuh (Besok)',
      time: cleanTime(timings.Fajr),
      countdown: 'Menunggu waktu fajar',
    };
  }, [timings, nowMin]);

  return (
    <div className="h-full overflow-y-auto px-4 py-5">
      <div className="max-w-[780px] mx-auto space-y-4">
        {/* Header Card */}
        <div
          className="hero-pattern rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-[#1d5e4c]"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-goldLight mb-1">
              Jadwal Sholat · Kemenag RI (Method 20)
            </p>
            <h1 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight">
              {locationLabel}
            </h1>
            <p className="text-[12.5px] text-emerald-100/90 mt-1">
              {hijriDate || 'Kalender Hijriyah'}
              {gregorianDate ? ` · ${gregorianDate}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                if (getNotificationPermission() === 'default') {
                  await requestPrayerNotificationPermission();
                }
                onTestAdzan();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#e5b94c] hover:bg-[#f0c75e] text-[#143d32] px-4 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors shadow-sm"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Tes Adzan
            </button>
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              Gunakan GPS
            </button>
            <button
              type="button"
              onClick={() => loadSchedule(coords.lat, coords.lng)}
              className="inline-flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 border border-white/30 p-2 cursor-pointer transition-colors"
              aria-label="Muat ulang jadwal"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Next Prayer Highlight */}
        {nextPrayer && !loading && (
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Waktu Berikutnya
                </p>
                <p className="text-[17px] font-extrabold text-[var(--ink)]">
                  {nextPrayer.label}
                </p>
                <p className="text-[12px] font-semibold text-[var(--primary-ink)]">
                  {nextPrayer.countdown}
                </p>
              </div>
            </div>
            <p className="text-[28px] font-extrabold text-[var(--primary-ink)] tabular-nums">
              {nextPrayer.time}
            </p>
          </div>
        )}

        {/* Prayer Rows */}
        <div
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden divide-y divide-[var(--border-subtle)]"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {loading ? (
            <div className="py-12 text-center text-[13px] font-semibold text-[var(--ink-muted)]">
              Memuat jadwal sholat...
            </div>
          ) : timings ? (
            PRAYER_LIST.map((p) => {
              const isNext = nextPrayer?.key === p.key && !nextPrayer.label.includes('Besok');
              const supportsAdzan = ADZAN_KEYS.has(p.key as PrayerAlertKey);
              const adzanKey = p.key as PrayerAlertKey;
              const adzanOn = supportsAdzan && adzanSettings.enabled && adzanSettings.prayers[adzanKey];
              return (
                <div
                  key={p.key}
                  className={`flex items-center justify-between gap-3 px-5 py-4 transition-colors ${
                    isNext ? 'bg-[var(--primary-soft)]' : ''
                  }`}
                >
                  <div>
                    <p
                      className={`text-[15px] font-bold ${
                        isNext ? 'text-[var(--primary-ink)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {p.label}
                    </p>
                    <p className="text-[11.5px] text-[var(--ink-muted)]">{p.desc}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {supportsAdzan && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!adzanSettings.prayers[adzanKey] && getNotificationPermission() === 'default') {
                            await requestPrayerNotificationPermission();
                          }
                          const nextVal = !adzanSettings.prayers[adzanKey];
                          onChangeAdzanSettings({
                            ...adzanSettings,
                            enabled: nextVal ? true : adzanSettings.enabled,
                            prayers: {
                              ...adzanSettings.prayers,
                              [adzanKey]: nextVal,
                            },
                          });
                          onToast(
                            nextVal
                              ? `Adzan ${p.label} diaktifkan`
                              : `Adzan ${p.label} dimatikan`
                          );
                        }}
                        title={adzanOn ? `Matikan adzan ${p.label}` : `Aktifkan adzan ${p.label}`}
                        aria-label={adzanOn ? `Matikan adzan ${p.label}` : `Aktifkan adzan ${p.label}`}
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                          adzanOn
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {adzanOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                      </button>
                    )}
                    <p
                      className={`text-[20px] font-extrabold tabular-nums ${
                        isNext ? 'text-[var(--primary-ink)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {cleanTime(timings[p.key])}
                    </p>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
              Jadwal tidak tersedia. Tekan tombol muat ulang.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
