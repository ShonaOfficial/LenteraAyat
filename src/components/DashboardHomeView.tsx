import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  BookText,
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Compass,
  Droplets,
  FileQuestion,
  Heart,
  HelpCircle,
  Info,
  Landmark,
  LayoutGrid,
  Lock,
  LogIn,
  MapPin,
  Moon,
  ScrollText,
  Search,
  SearchX,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import {
  calculateQiblaBearing,
  INDONESIAN_CITIES,
  PRAYER_METHODS,
} from '../data/learningContent';
import { DEFAULT_MENU_BADGES } from '../data/constants';
import type {
  AppAnnouncement,
  AppMenuItemConfig,
  AppPublisherConfig,
  CloudAuth,
  KhatamState,
  LastRead,
  MenuBadge,
  PublisherPageId,
  ShareToProfilePayload,
  TabId,
} from '../types';
import { fetchWithTimeout, getTodayDateKey } from '../utils/helpers';
import {
  getNotificationPermission,
  requestPrayerNotificationPermission,
} from '../utils/adzan';
import { getMenuPalette } from '../utils/menuIconTheme';
import { BrandLogo } from './BrandLogo';
import { DailyInspirationSection } from './DailyInspirationSection';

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
  isAdmin?: boolean;
  lastRead: LastRead | null;
  khatam: KhatamState;
  announcement?: AppAnnouncement;
  menuOrder?: AppMenuItemConfig[];
  onSelectTab: (tab: TabId) => void;
  onOpenSusunAyat: () => void;
  onOpenQuiz: () => void;
  onOpenRuqyah: () => void;
  onOpenSupport: () => void;
  onOpenComingSoon: (title: string) => void;
  onOpenAccount: () => void;
  onOpenLogin: () => void;
  onResumeLastRead?: (surahNo: number, ayatNo: number) => void;
  qari?: string;
  onChangeQari?: (qari: string) => void;
  volume?: number;
  onChangeVolume?: (volume: number) => void;
  onOpenDoaDetail?: (doaPresetId?: string) => void;
  onPauseMurottal?: () => void;
  onMurottalTick?: (deltaSec: number) => void;
  tajwidOn?: boolean;
  onToggleTajwid?: () => void;
  tartilSyncMode?: boolean;
  onToggleTartilSync?: () => void;
  onShareToProfile?: (payload: ShareToProfilePayload) => void;
  publisher?: AppPublisherConfig;
  onOpenPublisherPage?: (page: PublisherPageId) => void;
  onToast?: (msg: string) => void;
  adzanEnabled?: boolean;
  onTestAdzan?: () => void;
  claimableQuestsCount?: number;
}

export function DashboardHomeView({
  selectedCityId,
  onChangeCity,
  cloudAuth,
  isAdmin = false,
  lastRead,
  khatam,
  announcement,
  menuOrder,
  onSelectTab,
  onOpenSusunAyat,
  onOpenQuiz,
  onOpenRuqyah,
  onOpenSupport,
  onOpenComingSoon,
  onOpenAccount,
  onOpenLogin,
  onResumeLastRead,
  qari = '05',
  onChangeQari,
  volume = 1,
  onChangeVolume,
  onOpenDoaDetail,
  onPauseMurottal,
  onMurottalTick,
  tajwidOn = true,
  onToggleTajwid,
  tartilSyncMode = true,
  onToggleTartilSync,
  onShareToProfile,
  publisher,
  onOpenPublisherPage,
  onToast,
  adzanEnabled = true,
  onTestAdzan,
  claimableQuestsCount = 0,
}: DashboardHomeViewProps) {
  const [calendarMode, setCalendarMode] = useState<'hijri' | 'masehi'>('hijri');
  const [methodId, setMethodId] = useState<number>(20);
  const [now, setNow] = useState(() => new Date());
  const [timings, setTimings] = useState<PrayerTimings | null>(null);
  const [hijriLabel, setHijriLabel] = useState('Memuat kalender Hijriyah...');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllMenus, setShowAllMenus] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());

  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );

  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(city.lat, city.lng),
    [city.lat, city.lng]
  );

  // Live digital clock tick every second
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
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
  const secondsText = String(now.getSeconds()).padStart(2, '0');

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
    id: string;
    title: string;
    subtitle: string;
    badge?: string;
    comingSoon?: boolean;
    tone?: 'emerald' | 'gold' | 'rose' | 'muted';
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'susun_ayat',
      title: 'Susun Ayat',
      subtitle: `${surahReadCount}/114 surah`,
      tone: 'emerald',
      icon: <LayoutGrid className="w-5 h-5" strokeWidth={1.8} />,
      onClick: onOpenSusunAyat,
    },
    {
      id: 'quran',
      title: "Al-Qur'an",
      subtitle: 'Mushaf & Tajwid',
      tone: 'emerald',
      icon: <BookOpen className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('quran'),
    },
    {
      id: 'iqra',
      title: 'Iqra & Tajwid',
      subtitle: 'Hijaiyah & Kuis',
      tone: 'emerald',
      icon: <BookText className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('iqra'),
    },
    {
      id: 'doa',
      title: 'Doa-Doa',
      subtitle: 'Kumpulan & doa kustom',
      tone: 'emerald',
      icon: <Heart className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('doa'),
    },
    {
      id: 'dzikir',
      title: 'Dzikir & Wirid',
      subtitle: 'Wirid & dzikir kustom',
      tone: 'emerald',
      icon: <CircleDot className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('dzikir'),
    },
    {
      id: 'kuis_ayat',
      title: 'Kuis Ayat',
      subtitle: 'Tebak ayat & arti',
      tone: 'emerald',
      icon: <HelpCircle className="w-5 h-5" strokeWidth={1.8} />,
      onClick: onOpenQuiz,
    },
    {
      id: 'ruqyah',
      title: 'Ruqyah',
      subtitle: "Audio & ayat syifa'",
      tone: 'emerald',
      icon: <ShieldCheck className="w-5 h-5" strokeWidth={1.8} />,
      onClick: onOpenRuqyah,
    },
    {
      id: 'kuis_hadits',
      title: 'Kuis Hadits',
      subtitle: 'Uji wawasan',
      tone: 'gold',
      icon: <FileQuestion className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('hadits'),
    },
    {
      id: 'ramadhan',
      title: 'Ramadhan',
      subtitle: 'Imsakiyah, Zakat & Khatam',
      tone: 'gold',
      icon: <Moon className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('ramadhan'),
    },
    {
      id: 'bekam',
      title: 'Sunnah Bekam',
      subtitle: 'Jadwal 17, 19, 21 H & Log',
      tone: 'emerald',
      icon: <Droplets className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('bekam'),
    },
    {
      id: 'kiblat',
      title: 'Arah Kiblat',
      subtitle: `${qiblaBearing}° dari Utara`,
      tone: 'gold',
      icon: <Compass className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('kiblat'),
    },
    {
      id: 'umroh',
      title: 'Panduan Umroh',
      subtitle: 'Manasik & Thawaf',
      tone: 'gold',
      icon: <Landmark className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('umroh'),
    },
    {
      id: 'sholat',
      title: 'Panduan Sholat',
      subtitle: 'Panduan lengkap',
      tone: 'gold',
      icon: <BookOpen className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('sholat'),
    },
    {
      id: 'jenazah',
      title: 'Panduan Jenazah',
      subtitle: 'Mandikan s/d Kuburkan',
      tone: 'gold',
      icon: <ScrollText className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('jenazah'),
    },
    {
      id: 'support',
      title: 'Support',
      subtitle: 'Dukung aplikasi',
      tone: 'rose',
      icon: <Heart className="w-5 h-5 fill-current" />,
      onClick: onOpenSupport,
    },
    {
      id: 'kisah_nabi',
      title: 'Kisah Nabi',
      subtitle: '25 nabi, ayat & audio',
      tone: 'gold',
      icon: <BookText className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('kisah_nabi'),
    },
    {
      id: 'kisah_sahabat',
      title: 'Kisah Sahabat',
      subtitle: 'Teladan, ayat & audio',
      tone: 'gold',
      icon: <ScrollText className="w-5 h-5" strokeWidth={1.8} />,
      onClick: () => onSelectTab('kisah_sahabat'),
    },
  ];

  const orderedTiles = useMemo(() => {
    const badgeById = new Map<string, MenuBadge>();
    if (Array.isArray(menuOrder)) {
      for (const cfg of menuOrder) {
        if (cfg.badge === 'none' || cfg.badge === 'new' || cfg.badge === 'coming_soon') {
          badgeById.set(cfg.id, cfg.badge);
        }
      }
    }

    const applyBadge = (tile: (typeof tiles)[number]) => {
      const status: MenuBadge = badgeById.get(tile.id) ?? DEFAULT_MENU_BADGES[tile.id] ?? 'none';
      const isComingSoon = status === 'coming_soon';
      return {
        ...tile,
        badge: status === 'new' ? 'BARU' : undefined,
        comingSoon: isComingSoon,
        onClick:
          isComingSoon && !isAdmin
            ? () => onOpenComingSoon(tile.title)
            : tile.onClick,
      };
    };

    if (!menuOrder || menuOrder.length === 0) return tiles.map(applyBadge);
    const byId = new Map(tiles.map((t) => [t.id, t]));
    const seen = new Set<string>();
    const result: typeof tiles = [];
    for (const cfg of menuOrder) {
      const tile = byId.get(cfg.id);
      if (!tile || seen.has(cfg.id)) continue;
      seen.add(cfg.id);
      if (cfg.enabled !== false) result.push(applyBadge(tile));
    }
    for (const tile of tiles) {
      if (!seen.has(tile.id)) result.push(applyBadge(tile));
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOrder, surahReadCount, qiblaBearing, isAdmin]);

  const filteredTiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orderedTiles;
    return orderedTiles.filter(
      (t) => t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)
    );
  }, [orderedTiles, searchQuery]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="p-3 sm:p-4 lg:p-1 max-w-[1320px] mx-auto w-full space-y-4 lg:space-y-5 pb-6">
        {/* Top Glass Notification Banner (admin-managed) */}
        {(announcement?.enabled ?? true) && !bannerDismissed && (
          <div className="glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border-teal-300/20">
            <button
              type="button"
              onClick={() => onSelectTab('iqra')}
              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="la-icon-tile la-tile-caramel h-10 w-10 rounded-xl flex items-center justify-center shrink-0 pointer-events-none">
                <Info className="w-4.5 h-4.5" strokeWidth={2.3} />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-[13px] font-bold tracking-wide text-[var(--ink)] uppercase truncate">
                  {announcement?.title || "Belajar Iqra' Lebih Interaktif, Cobain Deh!"}
                </p>
                <p className="text-xs text-[var(--ink-muted)] truncate sm:whitespace-normal">
                  {announcement?.message ||
                    'Klik menu Iqra & Tajwid -> Latihan Baca Iqra Jilid 1-6.'}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTab('iqra')}
                className="la-accent-btn hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Coba Sekarang
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 transition cursor-pointer"
                aria-label="Tutup banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Hero Card Jadwal Sholat & Waktu (Glass Neu / Liquid Glass) */}
        <section className="glass-panel la-clock-panel rounded-[26px] p-5 sm:p-6 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-teal-400/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/3 -bottom-16 h-48 w-64 rounded-full bg-amber-300/10 blur-3xl"
          />

          <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
            {/* Left: Greeting & Dropdown Pills */}
            <div className="xl:col-span-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => (cloudAuth.user ? onOpenAccount() : onOpenLogin())}
                  className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
                >
                  <div className="h-8 w-8 rounded-full neu-inset flex items-center justify-center text-[var(--primary-ink)] shrink-0">
                    <UserCircle className="w-4 h-4" />
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-[var(--ink)] tracking-tight truncate">
                    {greeting},{' '}
                    <span className="text-[var(--primary-ink)]">
                      {firstName || 'Sahabat'}
                    </span>
                  </h2>
                </button>

                {!cloudAuth.user && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="la-accent-btn inline-flex items-center gap-1 rounded-xl text-xs font-bold px-3 py-1.5 cursor-pointer shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Login
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Pilih Kalender"
                    value={calendarMode}
                    onChange={(e) => setCalendarMode(e.target.value as 'hijri' | 'masehi')}
                    className="w-full appearance-none neu-inset rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] focus:outline-none focus:border-teal-300/50 cursor-pointer"
                  >
                    <option value="hijri">Kalender Hijriyah</option>
                    <option value="masehi">Kalender Masehi</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <SlidersHorizontal className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Metode Perhitungan"
                    value={methodId}
                    onChange={(e) => setMethodId(Number(e.target.value))}
                    className="w-full appearance-none neu-inset rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] focus:outline-none focus:border-teal-300/50 cursor-pointer"
                  >
                    {PRAYER_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <MapPin className="w-4 h-4 la-amber-text absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Lokasi Kota"
                    value={selectedCityId}
                    onChange={(e) => onChangeCity(e.target.value)}
                    className="w-full appearance-none neu-inset rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] focus:outline-none focus:border-teal-300/50 cursor-pointer"
                  >
                    {INDONESIAN_CITIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Center: Date & Live Digital Clock with Seconds */}
            <div className="xl:col-span-4 text-center flex flex-col items-center justify-center py-2 xl:border-x xl:border-[var(--border-subtle)] xl:px-4">
              <p className="text-sm font-bold la-amber-text tracking-wide">
                {calendarMode === 'hijri' ? hijriLabel : dateText}
              </p>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5">
                {calendarMode === 'hijri' ? dateText : hijriLabel}
              </p>

              <div className="my-2 flex items-baseline justify-center gap-1">
                <span className="text-5xl sm:text-6xl font-extrabold tracking-tight text-[var(--ink)] tabular-nums">
                  {clockText}
                </span>
                <span className="text-base font-bold text-[var(--primary-ink)] opacity-90 tabular-nums">
                  {secondsText}
                </span>
              </div>

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full neu-inset text-xs">
                <span className="h-2 w-2 rounded-full bg-amber-400 pulse-dot" />
                {nextPrayer ? (
                  <>
                    <span className="font-bold la-amber-text">
                      {nextPrayer.label}
                    </span>
                    <span className="text-[var(--arti-ink)]">{nextPrayer.countdown}</span>
                  </>
                ) : (
                  <span className="text-[var(--ink-muted)]">
                    Menyelaraskan jadwal {city.name}...
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (notifPerm === 'default') {
                    const res = await requestPrayerNotificationPermission();
                    setNotifPerm(res);
                    if (res === 'granted') {
                      onToast?.('Notifikasi Adzan HP & Desktop aktif!');
                      return;
                    }
                  }
                  if (onTestAdzan) onTestAdzan();
                  else onSelectTab('settings');
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] text-[var(--primary-ink)] transition cursor-pointer"
                title="Pengingat Adzan & Notifikasi"
              >
                {adzanEnabled && notifPerm === 'granted' ? (
                  <Bell className="w-3 h-3" />
                ) : (
                  <BellOff className="w-3 h-3 la-amber-text" />
                )}
                <span>
                  {notifPerm === 'granted'
                    ? adzanEnabled
                      ? 'Adzan & Notif Aktif • Tes'
                      : 'Adzan Dijeda • Atur'
                    : 'Aktifkan Notif Adzan'}
                </span>
              </button>
            </div>

            {/* Right: 2x3 Glass Neu Prayer Time Grid */}
            <div className="xl:col-span-4 grid grid-cols-3 gap-2.5 sm:gap-3">
              {HERO_PRAYERS.map((p) => {
                const isNext = nextPrayer?.key === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onSelectTab('jadwal')}
                    className={`rounded-2xl p-3 text-center transition-all cursor-pointer ${
                      isNext
                        ? 'prayer-active hover:-translate-y-0.5'
                        : 'neu-inset hover:border-teal-300/30'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-semibold ${
                        isNext ? 'la-amber-text' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {p.label}
                    </div>
                    <div
                      className={`text-base sm:text-lg font-extrabold mt-1 tabular-nums ${
                        isNext ? 'la-amber-text' : 'text-[var(--ink)]'
                      }`}
                    >
                      {cleanTime(timings?.[p.key])}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Prominent Lanjut Baca Terakhir Card */}
        {(() => {
          const todayCount =
            khatam.todayDate === getTodayDateKey()
              ? khatam.todayCount
              : 0;
          const target = Math.max(1, khatam.dailyTarget || 20);
          const pct = Math.min(100, Math.round((todayCount / target) * 100));
          const resumeAction = () => {
            if (lastRead && onResumeLastRead) {
              onResumeLastRead(lastRead.surahNo, lastRead.ayatNo);
            } else {
              onSelectTab('quran');
            }
          };
          return (
            <section className="glass-panel la-resume-bar rounded-[24px] p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="la-icon-tile la-tile-amber w-12 h-12 rounded-2xl flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] la-amber-text">
                      {lastRead ? 'Lanjut Baca Terakhir' : 'Mulai Membaca Al-Qur\'an'}
                    </div>
                    <div className="text-base sm:text-lg font-extrabold text-[var(--ink)] truncate mt-0.5">
                      {lastRead
                        ? `QS. ${lastRead.surahName} · Ayat ${lastRead.ayatNo}`
                        : 'Buka Mushaf Digital & Tajwid'}
                    </div>
                    <div className="flex items-center gap-2.5 mt-1.5">
                      <div className="w-28 sm:w-36 h-2 rounded-full la-progress-track overflow-hidden">
                        <div
                          className="h-full rounded-full la-progress-fill transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        {todayCount}/{target} ayat hari ini
                        {khatam.streak > 0 ? ` · ${khatam.streak} hari streak` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectTab('statistik')}
                    className="la-soft-btn rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    Statistik
                  </button>
                  <button
                    type="button"
                    onClick={resumeAction}
                    className="btn-gold-neu inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    {lastRead ? 'Lanjutkan Baca' : 'Buka Mushaf'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </section>
          );
        })()}

        {/* Fokus Ibadah Harian */}
        <section className="glass-panel rounded-[26px] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--primary-ink)] tracking-tight">
                Ibadah Harian
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Akses cepat amalan utama setiap hari.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
            {[
              {
                id: 'quran',
                label: "Al-Qur'an",
                sub: 'Mushaf & Tajwid',
                icon: <BookOpen className="w-5 h-5" strokeWidth={2.2} />,
                tileClass: 'la-tile-emerald',
                onClick: () => onSelectTab('quran'),
              },
              {
                id: 'tasbih',
                label: 'Tasbih',
                sub: 'Hitung Dzikir',
                icon: <CircleDot className="w-5 h-5" strokeWidth={2.2} />,
                tileClass: 'la-tile-amber',
                onClick: () => onSelectTab('tasbih'),
              },
              {
                id: 'doa',
                label: 'Doa Harian',
                sub: 'Doa & Dzikir',
                icon: <Heart className="w-5 h-5" strokeWidth={2.2} />,
                tileClass: 'la-tile-rose',
                onClick: () => onSelectTab('doa'),
              },
              {
                id: 'jadwal',
                label: 'Jadwal & Adzan',
                sub: 'Waktu Sholat',
                icon: <Calendar className="w-5 h-5" strokeWidth={2.2} />,
                tileClass: 'la-tile-steel',
                onClick: () => onSelectTab('jadwal'),
              },
              {
                id: 'kiblat',
                label: 'Arah Kiblat',
                sub: `${qiblaBearing.toFixed(1)}°`,
                icon: <Compass className="w-5 h-5" strokeWidth={2.2} />,
                tileClass: 'la-tile-sage',
                onClick: () => onSelectTab('kiblat'),
              },
              {
                id: 'quest',
                label: 'Quest Harian',
                sub: claimableQuestsCount > 0 ? `${claimableQuestsCount} siap klaim` : 'Target & XP',
                icon: <Sparkles className="w-5 h-5" strokeWidth={2.2} />,
                tileClass: 'la-tile-violet',
                badge: claimableQuestsCount > 0 ? String(claimableQuestsCount) : undefined,
                onClick: () => onSelectTab('quest'),
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="glass-card rounded-2xl p-3.5 text-left flex flex-col gap-2.5 relative group cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                {item.badge && (
                  <span className="absolute top-2.5 right-2.5 min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-extrabold inline-flex items-center justify-center shadow-sm tabular-nums">
                    {item.badge}
                  </span>
                )}
                <div
                  className={`la-icon-tile ${item.tileClass} h-10 w-10 rounded-xl flex items-center justify-center`}
                >
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-[var(--ink)] group-hover:text-[var(--primary-ink)] transition-colors truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] font-medium text-[var(--ink-muted)] truncate mt-0.5">
                    {item.sub}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Ayat Harian & Doa Harian + Murottal */}
        <DailyInspirationSection
          qari={qari}
          onChangeQari={(next) => onChangeQari?.(next)}
          volume={volume}
          onChangeVolume={(next) => onChangeVolume?.(next)}
          onOpenAyatInMushaf={(surahNo, ayatNo) => {
            if (onResumeLastRead) onResumeLastRead(surahNo, ayatNo);
            else onSelectTab('quran');
          }}
          onOpenDoaDetail={(doaPresetId) => {
            if (onOpenDoaDetail) onOpenDoaDetail(doaPresetId);
            else onSelectTab('doa');
          }}
          onPauseMurottal={onPauseMurottal}
          onMurottalTick={onMurottalTick}
          tajwidOn={tajwidOn}
          onToggleTajwid={() => onToggleTajwid?.()}
          tartilSyncMode={tartilSyncMode}
          onToggleTartilSync={() => onToggleTartilSync?.()}
          onShareToProfile={onShareToProfile}
          onToast={onToast}
        />

        {/* Menu Ibadah & Belajar (Collapsible by default for calm daily focus) */}
        <section className="glass-panel rounded-[26px] p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--primary-ink)] tracking-tight">
                Menu Ibadah &amp; Belajar
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-1">
                {showAllMenus || searchQuery.trim().length > 0
                  ? "Pilih fitur untuk mulai belajar Al-Qur'an, hadits, atau berdzikir."
                  : `Tersedia ${filteredTiles.length} fitur belajar & ibadah lainnya.`}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari fitur belajar..."
                  className="w-full neu-inset rounded-2xl pl-10 pr-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] placeholder:opacity-70 focus:outline-none focus:border-teal-300/45 transition-colors"
                />
              </div>
              {searchQuery.trim().length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllMenus((v) => !v)}
                  className="la-soft-btn inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                >
                  <LayoutGrid className="w-4 h-4" />
                  {showAllMenus ? 'Tutup Daftar' : `Lihat Semua Fitur (${filteredTiles.length})`}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${showAllMenus ? 'rotate-180' : ''}`}
                  />
                </button>
              )}
            </div>
          </div>

          {(showAllMenus || searchQuery.trim().length > 0) && (
            <div className="mt-6">
              {filteredTiles.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="mx-auto h-12 w-12 rounded-2xl neu-inset flex items-center justify-center text-[var(--primary-ink)] opacity-70 mb-3">
                    <SearchX className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--ink)]">Fitur tidak ditemukan</p>
                  <p className="text-xs text-[var(--ink-muted)] mt-1">
                    Coba kata kunci lain seperti Al-Qur&apos;an, Doa, atau Kiblat.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 sm:gap-4">
                  {filteredTiles.map((tile) => {
                    const palette = getMenuPalette(tile.id);

                    return (
                      <button
                        key={tile.title}
                        type="button"
                        onClick={tile.onClick}
                        title={
                          tile.comingSoon
                            ? isAdmin
                              ? 'Pratinjau Admin — menu ini masih Coming Soon bagi pengguna'
                              : 'Segera hadir'
                            : undefined
                        }
                        className={`glass-card rounded-[22px] overflow-hidden flex flex-col items-center justify-center text-center relative group focus:outline-none focus:ring-2 focus:ring-emerald-500/40 min-h-[150px] cursor-pointer ${
                          tile.comingSoon && !isAdmin ? 'opacity-80' : ''
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-2"
                          style={{ backgroundColor: palette.ribbonHex }}
                        />
                        {tile.badge && (
                          <span className="absolute top-3.5 right-3 text-[9px] font-extrabold tracking-wider uppercase px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 text-amber-950 shadow-[0_2px_8px_rgba(217,119,6,0.35)]">
                            {tile.badge}
                          </span>
                        )}
                        <div className="p-4 sm:p-5 pt-6 flex flex-col items-center justify-center w-full">
                          <div
                            className={`la-icon-tile ${palette.tileClass} h-13 w-13 rounded-2xl flex items-center justify-center mb-3`}
                          >
                            {tile.icon}
                          </div>
                          <h3 className="font-display text-[15px] font-bold text-[var(--ink)] group-hover:text-[var(--primary-ink)] transition-colors leading-snug">
                            {tile.title}
                          </h3>
                          {tile.comingSoon ? (
                            <div className="mt-1.5 flex flex-col items-center gap-0.5">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-200/90 text-amber-950 shadow-sm">
                                {!isAdmin && <Lock className="w-2.5 h-2.5" />}
                                Coming Soon
                              </span>
                              {isAdmin && (
                                <span className="text-[9.5px] font-medium text-[var(--primary-ink)]/85">
                                  Pratinjau Admin
                                </span>
                              )}
                            </div>
                          ) : (
                            <p className="text-[11px] font-medium text-[var(--ink-muted)] mt-0.5 line-clamp-1">
                              {tile.subtitle}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Panduan & Artikel Edukasi Pilihan (Crawlable Static HTML + Live Admin Preview) */}
        {publisher?.showGuidesSection !== false && (
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[var(--primary-ink)] tracking-tight">
                  Panduan &amp; Artikel Edukasi
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Bacaan ringkas berbahasa Indonesia untuk memperdalam tajwid dan tata cara ibadah harian.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href="/panduan-tajwid.html"
                onClick={(e) => {
                  if (onOpenPublisherPage) {
                    e.preventDefault();
                    onOpenPublisherPage('panduan-tajwid');
                  }
                }}
                className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] p-4 flex items-start gap-3 transition no-underline"
              >
                <span className="w-10 h-10 rounded-xl la-icon-tile la-tile-steel flex items-center justify-center shrink-0">
                  <BookText className="w-5 h-5" strokeWidth={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-[15px] font-bold text-[var(--ink)] group-hover:text-[var(--primary-ink)] transition-colors">
                    {publisher?.tajwidTitle || 'Panduan Lengkap Ilmu Tajwid Dasar'}
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                    Hukum nun sukun, tanwin, mim sukun, mad, ghunnah, dan qalqalah lengkap dengan contoh lafaz Arab.
                  </p>
                </div>
              </a>

              <a
                href="/panduan-sholat.html"
                onClick={(e) => {
                  if (onOpenPublisherPage) {
                    e.preventDefault();
                    onOpenPublisherPage('panduan-sholat');
                  }
                }}
                className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] p-4 flex items-start gap-3 transition no-underline"
              >
                <span className="w-10 h-10 rounded-xl la-icon-tile la-tile-sage flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" strokeWidth={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-[var(--ink)] group-hover:text-[var(--primary-ink)] transition-colors">
                    {publisher?.sholatTitle || 'Panduan Sholat Fardhu, Wudhu & Dzikir'}
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                    Urutan wudhu yang benar, rukun sholat lima waktu, serta bacaan dzikir sesudah sholat.
                  </p>
                </div>
              </a>
            </div>
          </section>
        )}

        {/* Bottom Support Banner (keeps exact BrandLogo unchanged) */}
        <section className="glass-panel rounded-[26px] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <BrandLogo className="w-12 h-12 rounded-[25%] shadow-sm" />
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[var(--ink)]">
                {publisher?.supportBannerTitle || 'Gratis Tanpa Biaya Langganan'}
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5 max-w-2xl">
                {publisher?.supportBannerBody ||
                  'Seluruh fitur utama LenteraAyat dapat diakses gratis tanpa biaya langganan. Jika Anda ingin mendukung operasional server dan pengembangan konten edukasi, silakan kunjungi menu Support.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSupport}
            className="shrink-0 btn-gold-neu text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Support
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>

        <footer className="text-center text-[11.5px] text-[var(--ink-muted)] pb-4 space-y-2">
          {publisher?.showPolicyFooter !== false && (
            <nav
              aria-label="Informasi & Kebijakan Situs"
              className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 font-semibold"
            >
              {(
                [
                  { id: 'tentang', href: '/tentang.html', label: 'Tentang Kami' },
                  { id: 'panduan-tajwid', href: '/panduan-tajwid.html', label: 'Panduan Tajwid' },
                  { id: 'panduan-sholat', href: '/panduan-sholat.html', label: 'Panduan Sholat' },
                  { id: 'kebijakan-privasi', href: '/kebijakan-privasi.html', label: 'Kebijakan Privasi' },
                  { id: 'syarat-ketentuan', href: '/syarat-ketentuan.html', label: 'Syarat & Ketentuan' },
                  { id: 'kontak', href: '/kontak.html', label: 'Kontak' },
                ] as const
              ).map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => {
                    if (onOpenPublisherPage) {
                      e.preventDefault();
                      onOpenPublisherPage(item.id);
                    }
                  }}
                  className="hover:text-[var(--primary-ink)] transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          )}
          <p className="opacity-85">
            {publisher?.footerText ||
              "© 2026 LenteraAyat • Mushaf Al-Qur'an Digital & Edukasi Ibadah Berbahasa Indonesia"}
          </p>
        </footer>
      </div>
    </div>
  );
}
