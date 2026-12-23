import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookText,
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Compass,
  FileQuestion,
  Heart,
  HelpCircle,
  Info,
  Landmark,
  LayoutGrid,
  ListFilter,
  LogIn,
  MapPin,
  Moon,
  ScrollText,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  calculateQiblaBearing,
  INDONESIAN_CITIES,
  PRAYER_METHODS,
} from '../data/learningContent';
import type { AppAnnouncement, CloudAuth, KhatamState, LastRead, TabId } from '../types';
import { fetchWithTimeout } from '../utils/helpers';
import { BrandLogo } from './BrandLogo';

interface PrayerTimings {
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

const HERO_PRAYERS: Array<{ key: keyof PrayerTimings; label: string }> = [
  { key: 'Fajr', label: 'Subuh' },
  { key: 'Sunrise', label: 'Terbit' },
  { key: 'Dhuhr', label: 'Dzuhur' },
  { key: 'Asr', label: 'Ashar' },
  { key: 'Maghrib', label: 'Maghrib' },
  { key: 'Isha', label: 'Isya' },
];

function cleanTime(t?: string): string {
  return (t || '--:--').split(' ')[0];
}

function toMinutes(t?: string): number {
  const [h, m] = cleanTime(t).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

function getGreeting(hour: number): string {
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

interface DashboardHomeViewProps {
  selectedCityId: string;
  onChangeCity: (cityId: string) => void;
  cloudAuth: CloudAuth;
  lastRead: LastRead | null;
  khatam: KhatamState;
  announcement?: AppAnnouncement;
  onSelectTab: (tab: TabId) => void;
  onOpenSusunAyat: () => void;
  onOpenQuiz: () => void;
  onOpenRuqyah: () => void;
  onOpenSupport: () => void;
  onOpenComingSoon: (title: string) => void;
  onOpenAccount: () => void;
}

export function DashboardHomeView({
  selectedCityId,
  onChangeCity,
  cloudAuth,
  khatam,
  announcement,
  onSelectTab,
  onOpenSusunAyat,
  onOpenQuiz,
  onOpenRuqyah,
  onOpenSupport,
  onOpenComingSoon,
  onOpenAccount,
}: DashboardHomeViewProps) {
  const [calendarMode, setCalendarMode] = useState<'hijri' | 'masehi'>('hijri');
  const [methodId, setMethodId] = useState<number>(20);
  const [now, setNow] = useState(() => new Date());
  const [timings, setTimings] = useState<PrayerTimings | null>(null);
  const [hijriLabel, setHijriLabel] = useState('Memuat kalender Hijriyah...');

  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );

  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(city.lat, city.lng),
    [city.lat, city.lng]
  );

  // Live clock tick every 15s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Real Aladhan prayer time fetch
  useEffect(() => {
    let active = true;
    fetchWithTimeout(
      `https://api.aladhan.com/v1/timings?latitude=${city.lat}&longitude=${city.lng}&method=${methodId}`,
      {},
      9000
    )
      .then((res) => res.json())
      .then(
        (json: {
          data?: {
            timings?: PrayerTimings;
            date?: {
              hijri?: { day: string; month: { en: string }; year: string };
            };
          };
        }) => {
          if (!active || !json.data?.timings) return;
          setTimings(json.data.timings);
          const h = json.data.date?.hijri;
          if (h) setHijriLabel(`${h.day} ${h.month.en} ${h.year} H`);
        }
      )
      .catch(() => {
        // Keep last loaded timings if offline
      });
    return () => {
      active = false;
    };
  }, [city.lat, city.lng, methodId]);

  const clockText = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const dateText = now.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const greeting = getGreeting(now.getHours());
  const firstName = cloudAuth.user?.name?.split(' ')[0];

  const nextPrayer = useMemo(() => {
    if (!timings) return null;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (const item of HERO_PRAYERS) {
      if (item.key === 'Sunrise') continue;
      const pm = toMinutes(timings[item.key]);
      if (pm > nowMin) {
        const diff = pm - nowMin;
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        return {
          key: item.key,
          label: item.label,
          countdown: hrs > 0 ? `${hrs} jam ${mins} menit lagi` : `${mins} menit lagi`,
        };
      }
    }
    return {
      key: 'Fajr' as keyof PrayerTimings,
      label: 'Subuh',
      countdown: 'Menunggu fajar esok hari',
    };
  }, [timings, now]);

  const surahReadCount = useMemo(() => {
    const set = new Set<string>();
    Object.keys(khatam.readAyatKeys || {}).forEach((k) => {
      const s = k.split(':')[0];
      if (s) set.add(s);
    });
    return set.size;
  }, [khatam.readAyatKeys]);

  const tiles: Array<{
    title: string;
    subtitle: string;
    badge?: string;
    comingSoon?: boolean;
    rose?: boolean;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      title: 'Susun Ayat',
      subtitle: `${surahReadCount}/114 surah`,
      icon: <LayoutGrid className="w-8 h-8" strokeWidth={1.6} />,
      onClick: onOpenSusunAyat,
    },
    {
      title: "Al-Qur'an",
      subtitle: 'Mushaf & Tajwid',
      icon: <BookOpen className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('quran'),
    },
    {
      title: 'Iqra & Tajwid',
      subtitle: 'Hijaiyah & Kuis',
      icon: <BookText className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('iqra'),
    },
    {
      title: 'Doa-Doa',
      subtitle: 'Kumpulan doa harian',
      icon: <Heart className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('dzikir'),
    },
    {
      title: 'Dzikir & Wirid',
      subtitle: 'Pagi, petang & tasbih',
      icon: <CircleDot className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('tasbih'),
    },
    {
      title: 'Kuis Ayat',
      subtitle: 'Tebak ayat & arti',
      icon: <HelpCircle className="w-8 h-8" strokeWidth={1.6} />,
      onClick: onOpenQuiz,
    },
    {
      title: 'Ruqyah',
      subtitle: 'Audio & ayat syifa\'',
      icon: <ShieldCheck className="w-8 h-8" strokeWidth={1.6} />,
      onClick: onOpenRuqyah,
    },
    {
      title: 'Kuis Hadits',
      subtitle: 'Uji wawasan',
      icon: <FileQuestion className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('hadits'),
    },
    {
      title: 'Ramadhan',
      subtitle: 'Imsakiyah & Khatam',
      badge: 'BARU',
      icon: <Moon className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('ramadhan'),
    },
    {
      title: 'Arah Kiblat',
      subtitle: `${qiblaBearing}° dari Utara`,
      badge: 'BARU',
      icon: <Compass className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('kiblat'),
    },
    {
      title: 'Panduan Umroh',
      subtitle: 'Manasik & Thawaf',
      badge: 'BARU',
      icon: <Landmark className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('umroh'),
    },
    {
      title: 'Panduan Sholat',
      subtitle: 'Panduan lengkap',
      badge: 'BARU',
      icon: <BookOpen className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('sholat'),
    },
    {
      title: 'Panduan Jenazah',
      subtitle: 'Mandikan s/d Kuburkan',
      badge: 'BARU',
      icon: <ScrollText className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onSelectTab('jenazah'),
    },
    {
      title: 'Support',
      subtitle: 'Dukung aplikasi',
      rose: true,
      icon: <Heart className="w-8 h-8 fill-current" />,
      onClick: onOpenSupport,
    },
    {
      title: 'Kisah Nabi',
      subtitle: 'Coming Soon',
      comingSoon: true,
      icon: <BookText className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onOpenComingSoon('Kisah Nabi'),
    },
    {
      title: 'Kisah Sahabat',
      subtitle: 'Coming Soon',
      comingSoon: true,
      icon: <ScrollText className="w-8 h-8" strokeWidth={1.6} />,
      onClick: () => onOpenComingSoon('Kisah Sahabat'),
    },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="p-4 sm:p-6 lg:p-7 max-w-[1220px] mx-auto w-full space-y-5">
        {/* Top Mint Info Banner (admin-managed) */}
        {(announcement?.enabled ?? true) && (
          <button
            type="button"
            onClick={() => onSelectTab('iqra')}
            className="w-full text-left cursor-pointer bg-mintBanner hover:bg-[#dcf3ea] dark:bg-emerald-950/60 dark:border-emerald-800/60 border border-[#b9e6d5] rounded-2xl px-4 py-3 flex items-center gap-3 transition"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <span className="w-7 h-7 rounded-full border border-emerald-500/40 bg-white dark:bg-emerald-900 text-emerald-700 dark:text-emerald-200 flex items-center justify-center shrink-0">
              <Info className="w-3.5 h-3.5" />
            </span>
            <div className="text-xs sm:text-[13px] min-w-0">
              <div className="font-extrabold text-emeraldDeep dark:text-emerald-200 uppercase tracking-wide">
                {announcement?.title || "Belajar Iqra' lebih interaktif cobain deh!"}
              </div>
              <div className="text-emerald-900/80 dark:text-emerald-100/80 text-[11.5px] sm:text-xs truncate">
                {announcement?.message || 'Klik menu Iqra & tajwid -> Latihan Baca Iqra Jilid 1-6...'}
              </div>
            </div>
          </button>
        )}

        {/* Emerald Hero Card: Greeting + Live Clock + Real Prayer Times */}
        <section
          className="hero-pattern rounded-3xl p-5 sm:p-6 text-white border border-[#1d5e4c] grid grid-cols-1 xl:grid-cols-12 gap-6 items-center"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {/* Left: Greeting & Dropdowns */}
          <div className="xl:col-span-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={onOpenAccount}
                className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
              >
                <span className="w-8 h-8 rounded-full border border-goldAccent/70 bg-white/5 text-goldLight flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </span>
                <span className="font-bold text-sm sm:text-[15px] truncate">
                  {firstName ? `${greeting}, ${firstName}` : `${greeting},...`}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-goldLight shrink-0" />
              </button>

              {!cloudAuth.user && (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="bg-[#1fa362] hover:bg-[#198c53] text-white text-xs font-bold px-3.5 py-1.5 rounded-full shadow-sm transition inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Login
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="relative">
                <select
                  aria-label="Pilih Kalender"
                  value={calendarMode}
                  onChange={(e) => setCalendarMode(e.target.value as 'hijri' | 'masehi')}
                  className="w-full appearance-none bg-emeraldDark/70 border border-goldAccent/40 rounded-xl pl-8 pr-8 py-2 text-xs font-medium text-emerald-50 focus:outline-none focus:border-goldLight cursor-pointer"
                >
                  <option value="hijri" className="bg-emeraldDark text-white">
                    Kalender Hijriyah
                  </option>
                  <option value="masehi" className="bg-emeraldDark text-white">
                    Kalender Masehi
                  </option>
                </select>
                <Calendar className="w-3.5 h-3.5 text-goldLight absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <ChevronDown className="w-3.5 h-3.5 text-emerald-200 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  aria-label="Metode Perhitungan"
                  value={methodId}
                  onChange={(e) => setMethodId(Number(e.target.value))}
                  className="w-full appearance-none bg-emeraldDark/70 border border-goldAccent/40 rounded-xl pl-8 pr-8 py-2 text-xs font-medium text-emerald-50 focus:outline-none focus:border-goldLight cursor-pointer"
                >
                  {PRAYER_METHODS.map((m) => (
                    <option key={m.id} value={m.id} className="bg-emeraldDark text-white">
                      {m.label}
                    </option>
                  ))}
                </select>
                <ListFilter className="w-3.5 h-3.5 text-goldLight absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <ChevronDown className="w-3.5 h-3.5 text-emerald-200 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  aria-label="Lokasi Kota"
                  value={selectedCityId}
                  onChange={(e) => onChangeCity(e.target.value)}
                  className="w-full appearance-none bg-emeraldDark/70 border border-goldAccent/40 rounded-xl pl-8 pr-8 py-2 text-xs font-medium text-emerald-50 focus:outline-none focus:border-goldLight cursor-pointer"
                >
                  {INDONESIAN_CITIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-emeraldDark text-white">
                      {c.name}
                    </option>
                  ))}
                </select>
                <MapPin className="w-3.5 h-3.5 text-goldLight absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <ChevronDown className="w-3.5 h-3.5 text-emerald-200 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Center: Live Clock */}
          <div className="xl:col-span-4 text-center py-2 xl:border-x xl:border-white/10">
            <div className="text-goldLight text-xs sm:text-sm font-bold tracking-wide">
              {calendarMode === 'hijri' ? hijriLabel : dateText}
            </div>
            <div className="text-emerald-100/90 text-xs mt-0.5">
              {calendarMode === 'hijri' ? dateText : hijriLabel}
            </div>
            <div className="text-5xl sm:text-[56px] font-extrabold tracking-tight leading-none my-2 tabular-nums">
              {clockText}
            </div>
            <div className="text-xs sm:text-sm font-bold text-goldLight">
              {nextPrayer ? (
                <>
                  {nextPrayer.label}{' '}
                  <span className="text-emerald-100 font-medium">{nextPrayer.countdown}</span>
                </>
              ) : (
                <span className="text-emerald-100/80 font-medium">
                  Menyelaraskan jadwal {city.name}...
                </span>
              )}
            </div>
          </div>

          {/* Right: 6 Prayer Times */}
          <div className="xl:col-span-4 grid grid-cols-3 gap-y-4 gap-x-2 text-center">
            {HERO_PRAYERS.map((p) => {
              const isNext = nextPrayer?.key === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onSelectTab('jadwal')}
                  className={`cursor-pointer rounded-xl py-1.5 transition ${
                    isNext
                      ? 'bg-white/10 border border-goldAccent/50'
                      : 'hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <div
                    className={`text-[11px] ${
                      isNext ? 'text-goldLight font-bold' : 'text-emerald-100/80'
                    }`}
                  >
                    {p.label}
                  </div>
                  <div
                    className={`text-sm mt-0.5 tabular-nums ${
                      isNext ? 'font-extrabold text-goldLight' : 'font-bold text-white'
                    }`}
                  >
                    {cleanTime(timings?.[p.key])}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Menu Ibadah & Belajar 5-Col Grid */}
        <section
          className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-7"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="mb-6">
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--primary-ink)]">
              Menu Ibadah &amp; Belajar
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5">
              Pilih fitur untuk mulai belajar Al-Qur&apos;an, hadits, atau berdzikir.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-y-7 gap-x-4 text-center">
            {tiles.map((tile) => (
              <button
                key={tile.title}
                type="button"
                onClick={tile.onClick}
                className={`menu-tile flex flex-col items-center cursor-pointer ${
                  tile.comingSoon ? 'opacity-90' : ''
                }`}
              >
                <div
                  className={`tile-box relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm transition-colors ${
                    tile.rose
                      ? 'bg-[#fdecf1] dark:bg-rose-950/45 border border-[#f5c2d1] dark:border-rose-900/50 text-rose-500'
                      : 'bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)]'
                  }`}
                >
                  {tile.badge && (
                    <span className="absolute -top-2 -right-2 bg-amber-400 text-amber-950 text-[8.5px] font-extrabold px-1.5 py-0.5 rounded-full shadow-sm">
                      {tile.badge}
                    </span>
                  )}
                  {tile.icon}
                </div>
                <div className="font-bold text-[13px] text-[var(--primary-ink)] mt-2.5">
                  {tile.title}
                </div>
                {tile.comingSoon ? (
                  <span className="mt-1 bg-amber-100 text-amber-800 border border-amber-300/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    Coming Soon
                  </span>
                ) : (
                  <div className="text-[11px] text-[var(--ink-muted)]">{tile.subtitle}</div>
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Bottom Support Banner */}
        <section
          className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center gap-3.5">
            <BrandLogo className="w-12 h-12 rounded-2xl shadow-sm" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[var(--primary-ink)]">
                Gratis Tanpa Iklan &amp; Langganan
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5 max-w-2xl">
                Kami berkomitmen aplikasi ini tetap gratis tanpa iklan dan langganan. Namun jika Anda ingin berpartisipasi dan berdonasi, silakan kunjungi menu Support.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSupport}
            className="shrink-0 bg-[#0d7c49] hover:bg-[#0a663b] text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-sm transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Support
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>

        {/* Footer */}
        <footer className="text-center text-[11px] text-[var(--ink-muted)] pb-4">
          LenteraAyat &bull; Latihan Merangkai Urutan Kata Ayat Al-Qur&apos;an
        </footer>
      </div>
    </div>
  );
}
