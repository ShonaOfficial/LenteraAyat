import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  BookOpen,
  BookText,
  CircleDot,
  Compass,
  Download,
  Droplets,
  FileQuestion,
  Flame,
  Heart,
  HelpCircle,
  History,
  Home,
  LayoutGrid,
  Lock,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  SunMoon,
  TrendingUp,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_MENU_BADGES, MEMORIAL_INFO } from '../data/constants';
import type { AppMenuItemConfig, CloudAuth, MenuBadge, QuizMode, TabId } from '../types';
import { isSafeAvatarUrl } from '../utils/avatar';
import { BrandLogo } from './BrandLogo';

export interface NavWeeklyPoint {
  short: string;
  full: string;
  val: number;
}

export interface NavBentoStats {
  weeklySeries: NavWeeklyPoint[];
  metricLabel: string;
  metricUnit: string;
  todayIndex: number;
  deltaPct: number | null;
  missionDone: number;
  missionTotal: number;
  streak: number;
  currentJuz: number;
  userLevel: number;
}

interface SidebarProps {
  activeTab: TabId;
  quizInitialMode?: QuizMode;
  mobileOpen: boolean;
  onToggleMobile: () => void;
  onSelectTab: (tab: TabId) => void;
  onOpenSusunAyat: () => void;
  onOpenQuiz: () => void;
  onOpenRuqyah: () => void;
  onOpenSupport: () => void;
  onOpenChangelog: () => void;
  onInstallApp: () => void;
  isInstalled?: boolean;
  isDarkTheme?: boolean;
  onToggleTheme?: () => void;
  cloudAuth: CloudAuth;
  isAdmin?: boolean;
  appVersion?: string;
  headerSubtitle?: string;
  menuOrder?: AppMenuItemConfig[];
  navStats?: NavBentoStats;
  onOpenAccount: () => void;
  onOpenProfile?: () => void;
  onOpenLogin: () => void;
  unreadDm?: number;
  unreadNotif?: number;
  claimableQuests?: number;
  onOpenInbox?: () => void;
  onOpenNotifications?: () => void;
  onOpenSearch?: () => void;
}

interface NavCatalogEntry {
  id: string;
  section: 'quran' | 'ibadah' | 'admin';
  title: string;
  subtitle: string;
  keywords: string;
  active: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}

function formatClockHHMM(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function Sidebar({
  activeTab,
  quizInitialMode,
  mobileOpen,
  onToggleMobile,
  onSelectTab,
  onOpenSusunAyat,
  onOpenQuiz,
  onOpenRuqyah,
  onOpenSupport,
  onOpenChangelog,
  onInstallApp,
  isInstalled,
  isDarkTheme = false,
  onToggleTheme,
  cloudAuth,
  isAdmin,
  appVersion = '0.0.5',
  headerSubtitle,
  menuOrder,
  navStats,
  onOpenAccount,
  onOpenProfile,
  onOpenLogin,
  unreadDm = 0,
  unreadNotif = 0,
  claimableQuests = 0,
  onOpenInbox,
  onOpenNotifications,
  onOpenSearch,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [clock, setClock] = useState(() => formatClockHHMM(new Date()));
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => navStats?.todayIndex ?? 0);

  const navSubtitle = (headerSubtitle || MEMORIAL_INFO.headerSubtitle).trim();

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClockHHMM(new Date())), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof navStats?.todayIndex === 'number') {
      setSelectedDayIdx(navStats.todayIndex);
    }
  }, [navStats?.todayIndex]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggleMobile();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onToggleMobile]);

  const badgeMap = useMemo(() => {
    const map = new Map<string, MenuBadge>();
    if (Array.isArray(menuOrder)) {
      for (const cfg of menuOrder) {
        if (cfg.badge === 'none' || cfg.badge === 'new' || cfg.badge === 'coming_soon') {
          map.set(cfg.id, cfg.badge);
        }
      }
    }
    return map;
  }, [menuOrder]);

  const getBadgeMeta = (id: string): { label?: string; tone?: 'new' | 'soon'; locked?: boolean } => {
    const val: MenuBadge = badgeMap.get(id) ?? DEFAULT_MENU_BADGES[id] ?? 'none';
    if (val === 'new') return { label: 'Baru', tone: 'new', locked: false };
    if (val === 'coming_soon') return { label: 'Soon', tone: 'soon', locked: !isAdmin };
    return {};
  };

  const handlePick = (action: () => void) => {
    action();
    if (mobileOpen) onToggleMobile();
  };

  // Real weekly sparkline geometry
  const weeklySeries: NavWeeklyPoint[] = useMemo(() => {
    if (navStats?.weeklySeries && navStats.weeklySeries.length === 7) {
      return navStats.weeklySeries;
    }
    return [
      { short: 'Sn', full: 'Senin', val: 0 },
      { short: 'Sl', full: 'Selasa', val: 0 },
      { short: 'Rb', full: 'Rabu', val: 0 },
      { short: 'Km', full: 'Kamis', val: 0 },
      { short: 'Jm', full: 'Jumat', val: 0 },
      { short: 'Sb', full: 'Sabtu', val: 0 },
      { short: 'Mg', full: 'Minggu', val: 0 },
    ];
  }, [navStats?.weeklySeries]);

  const safeDayIdx = Math.max(0, Math.min(weeklySeries.length - 1, selectedDayIdx));
  const selectedDay = weeklySeries[safeDayIdx];
  const metricUnit = navStats?.metricUnit || 'dzikir';
  const metricLabel = navStats?.metricLabel || 'Dzikir';

  const sparkGeometry = useMemo(() => {
    const w = 180;
    const h = 42;
    const padX = 6;
    const padTop = 7;
    const padBot = 6;
    const vals = weeklySeries.map((d) => d.val);
    const maxVal = Math.max(...vals, 1);
    const minVal = Math.min(...vals, 0);
    const span = Math.max(1, maxVal - minVal);
    const hasAnyData = vals.some((v) => v > 0);
    const pts = weeklySeries.map((d, i) => {
      const x = padX + (i / (weeklySeries.length - 1)) * (w - padX * 2);
      const y = hasAnyData
        ? padTop + (1 - (d.val - minVal) / span) * (h - padTop - padBot)
        : h - padBot - 4;
      return { x, y };
    });
    const linePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${h} L${pts[0].x.toFixed(1)},${h} Z`;
    const dot = pts[safeDayIdx] || pts[0];
    return { linePath, areaPath, dot };
  }, [weeklySeries, safeDayIdx]);

  // Real mission ring progress
  const missionDone = navStats?.missionDone ?? 0;
  const missionTotal = Math.max(1, navStats?.missionTotal ?? 0);
  const hasMissions = (navStats?.missionTotal ?? 0) > 0;
  const ringCircumference = 2 * Math.PI * 17.5;
  const ringPct = hasMissions ? Math.min(1, missionDone / missionTotal) : 0;
  const ringDash = `${(ringPct * ringCircumference).toFixed(1)} ${ringCircumference.toFixed(1)}`;
  const streakCount = navStats?.streak ?? 0;
  const currentJuz = navStats?.currentJuz ?? 1;
  const userLevel = navStats?.userLevel ?? 1;

  // Complete LenteraAyat feature catalog (all existing routes preserved)
  const secondaryMenus: NavCatalogEntry[] = useMemo(() => {
    const list: NavCatalogEntry[] = [
      {
        id: 'susun_ayat',
        section: 'quran',
        title: 'Susun Ayat',
        subtitle: 'Game hafalan',
        keywords: 'susun ayat game hafalan puzzle quran',
        active: activeTab === 'kuis' && quizInitialMode === 'puzzle',
        icon: <LayoutGrid className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(onOpenSusunAyat),
      },
      {
        id: 'iqra',
        section: 'quran',
        title: 'Iqra & Tajwid',
        subtitle: 'Hijaiyah & jilid',
        keywords: 'iqra tajwid hijaiyah belajar baca',
        active: activeTab === 'iqra',
        icon: <BookText className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('iqra')),
      },
      {
        id: 'kuis_ayat',
        section: 'quran',
        title: 'Kuis Ayat',
        subtitle: 'Tebak ayat & arti',
        keywords: 'kuis ayat tebak sambung audio',
        active: activeTab === 'kuis' && quizInitialMode !== 'puzzle',
        icon: <HelpCircle className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(onOpenQuiz),
      },
      {
        id: 'doa',
        section: 'ibadah',
        title: 'Doa-Doa',
        subtitle: 'Kumpulan & kustom',
        keywords: 'doa harian kustom amalan',
        active: activeTab === 'doa',
        icon: <Heart className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('doa')),
      },
      {
        id: 'dzikir',
        section: 'ibadah',
        title: 'Dzikir & Wirid',
        subtitle: 'Pagi, petang & wirid',
        keywords: 'dzikir wirid pagi petang sholat',
        active: activeTab === 'dzikir',
        icon: <SunMoon className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('dzikir')),
      },
      {
        id: 'tasbih',
        section: 'ibadah',
        title: 'Tasbih Digital',
        subtitle: 'Hitung interaktif',
        keywords: 'tasbih digital hitung counter dzikir',
        active: activeTab === 'tasbih',
        icon: <CircleDot className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('tasbih')),
      },
      {
        id: 'ruqyah',
        section: 'ibadah',
        title: 'Ruqyah',
        subtitle: "Audio & ayat syifa'",
        keywords: 'ruqyah audio syifa terapi',
        active: activeTab === 'ruqyah',
        icon: <ShieldCheck className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(onOpenRuqyah),
      },
      {
        id: 'kuis_hadits',
        section: 'ibadah',
        title: 'Kuis Hadits',
        subtitle: 'Tebak hadits acak',
        keywords: 'kuis hadits nabawi sunnah',
        active: activeTab === 'hadits',
        icon: <FileQuestion className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('hadits')),
      },
      {
        id: 'ramadhan',
        section: 'ibadah',
        title: 'Ramadhan',
        subtitle: 'Imsakiyah & khatam',
        keywords: 'ramadhan puasa imsakiyah sahur buka',
        active: activeTab === 'ramadhan',
        icon: <Moon className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('ramadhan')),
      },
      {
        id: 'bekam',
        section: 'ibadah',
        title: 'Sunnah Bekam',
        subtitle: 'Jadwal 17, 19, 21 H',
        keywords: 'bekam sunnah hijriah kesehatan',
        active: activeTab === 'bekam',
        icon: <Droplets className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('bekam')),
      },
      {
        id: 'kiblat',
        section: 'ibadah',
        title: 'Arah Kiblat',
        subtitle: "Kompas Ka'bah",
        keywords: 'arah kiblat kompas kabah mekah',
        active: activeTab === 'kiblat',
        icon: <Compass className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('kiblat')),
      },
      {
        id: 'umroh',
        section: 'ibadah',
        title: 'Panduan Umroh',
        subtitle: 'Manasik & thawaf',
        keywords: 'umroh manasik thawaf sai haji',
        active: activeTab === 'umroh',
        icon: <ScrollText className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('umroh')),
      },
      {
        id: 'sholat',
        section: 'ibadah',
        title: 'Panduan Sholat',
        subtitle: 'Wajib & sunnah',
        keywords: 'panduan sholat wajib sunnah bacaan',
        active: activeTab === 'sholat',
        icon: <BookOpen className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('sholat')),
      },
      {
        id: 'kisah_nabi',
        section: 'ibadah',
        title: 'Kisah Nabi',
        subtitle: '25 nabi & audio',
        keywords: 'kisah nabi rasul sejarah audio',
        active: activeTab === 'kisah_nabi',
        icon: <BookText className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('kisah_nabi')),
      },
      {
        id: 'kisah_sahabat',
        section: 'ibadah',
        title: 'Kisah Sahabat',
        subtitle: 'Teladan & audio',
        keywords: 'kisah sahabat teladan islam audio',
        active: activeTab === 'kisah_sahabat',
        icon: <ScrollText className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('kisah_sahabat')),
      },
    ];
    if (isAdmin) {
      list.push({
        id: 'admin',
        section: 'admin',
        title: 'Admin Panel',
        subtitle: 'Pengguna & konten',
        keywords: 'admin panel kelola pengaturan',
        active: activeTab === 'admin',
        icon: <Shield className="w-4 h-4" strokeWidth={2} />,
        onClick: () => handlePick(() => onSelectTab('admin')),
      });
    }
    return list;
  }, [
    activeTab,
    isAdmin,
    onOpenQuiz,
    onOpenRuqyah,
    onOpenSusunAyat,
    onSelectTab,
    quizInitialMode,
  ]);

  const primarySearchItems = useMemo(
    () => [
      {
        id: 'home',
        title: 'Beranda',
        subtitle: 'Jadwal sholat & ringkasan',
        keywords: 'beranda home jadwal sholat adzan',
        icon: <Home className="w-4 h-4" />,
        onClick: () => handlePick(() => onSelectTab('home')),
      },
      {
        id: 'statistik',
        title: 'Statistik',
        subtitle: 'Grafik & progres khatam',
        keywords: 'statistik grafik progres khatam bacaan',
        icon: <Activity className="w-4 h-4" />,
        onClick: () => handlePick(() => onSelectTab('statistik')),
      },
      {
        id: 'quest',
        title: 'Quest & Level',
        subtitle: `Level ${userLevel} · Misi harian & mingguan`,
        keywords: 'quest level xp misi harian mingguan streak',
        icon: <Trophy className="w-4 h-4" />,
        onClick: () => handlePick(() => onSelectTab('quest')),
      },
      {
        id: 'quran',
        title: "Al-Qur'an",
        subtitle: 'Baca, terjemahan & murottal',
        keywords: 'quran alquran surah ayat juz murottal',
        icon: <BookOpen className="w-4 h-4" />,
        onClick: () => handlePick(() => onSelectTab('quran')),
      },
      {
        id: 'inbox',
        title: 'Pesan Langsung',
        subtitle: 'Obrolan antar pengguna',
        keywords: 'pesan chat dm inbox',
        icon: <MessageSquare className="w-4 h-4" />,
        onClick: () => handlePick(() => (onOpenInbox ? onOpenInbox() : onSelectTab('inbox'))),
      },
      {
        id: 'settings',
        title: 'Setelan',
        subtitle: 'Tema, audio & preferensi',
        keywords: 'setelan pengaturan tema mode gelap adzan',
        icon: <Settings className="w-4 h-4" />,
        onClick: () => handlePick(() => onSelectTab('settings')),
      },
    ],
    [onOpenInbox, onSelectTab, userLevel]
  );

  const normalizedQuery = query.trim().toLowerCase();
  const searchHits = useMemo(() => {
    if (!normalizedQuery) return [];
    const combined = [
      ...primarySearchItems,
      ...secondaryMenus.map((m) => ({
        id: m.id,
        title: m.title,
        subtitle: m.subtitle,
        keywords: m.keywords,
        icon: m.icon,
        onClick: m.onClick,
      })),
    ];
    return combined.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.subtitle.toLowerCase().includes(normalizedQuery) ||
        item.keywords.includes(normalizedQuery)
    );
  }, [normalizedQuery, primarySearchItems, secondaryMenus]);

  const quranMenus = secondaryMenus.filter((m) => m.section === 'quran');
  const ibadahMenus = secondaryMenus.filter((m) => m.section === 'ibadah');
  const adminMenus = secondaryMenus.filter((m) => m.section === 'admin');

  const renderCompactTile = (item: NavCatalogEntry, fullWidth = false) => {
    const badge = getBadgeMeta(item.id);
    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        title={
          badge.tone === 'soon'
            ? isAdmin
              ? 'Pratinjau Admin — menu ini masih Soon bagi pengguna'
              : 'Segera hadir'
            : item.subtitle
        }
        className={`la-aurora-tile rounded-2xl px-2.5 py-2.5 text-left flex items-center gap-2 min-w-0 cursor-pointer ${
          fullWidth ? 'col-span-2' : ''
        } ${
          item.active ? 'la-aurora-tile-active' : ''
        } ${badge.locked ? 'opacity-75' : ''}`}
      >
        <span
          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: item.active ? 'var(--ao-accent-soft)' : 'var(--ao-tile-hover)',
            color: item.active ? 'var(--ao-accent)' : 'var(--ao-text-main)',
          }}
        >
          {item.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-1">
            <span className="text-[12px] font-bold leading-tight truncate">{item.title}</span>
            {badge.label && (
              <span
                className="inline-flex items-center gap-0.5 text-[9.5px] font-bold shrink-0"
                style={{
                  color: badge.tone === 'soon' ? 'var(--ao-amber)' : 'var(--ao-accent)',
                }}
              >
                {badge.locked && <Lock className="w-2.5 h-2.5" />}
                {badge.label}
              </span>
            )}
          </span>
          <span
            className="block text-[10.5px] leading-tight truncate mt-0.5"
            style={{ color: 'var(--ao-text-sub)' }}
          >
            {item.subtitle}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="la-aurora-scope contents">
      {/* Mobile Topbar */}
      <header
        className="la-aurora-bar lg:hidden fixed top-0 inset-x-0 z-40 px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between h-[calc(58px+env(safe-area-inset-top,0px))]"
        style={{ borderBottom: '1px solid var(--ao-divider)' }}
      >
        <button
          type="button"
          onClick={onToggleMobile}
          aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
          className="la-aurora-icon-pill w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
        >
          {mobileOpen ? (
            <X className="w-[19px] h-[19px]" />
          ) : (
            <Menu className="w-[19px] h-[19px]" strokeWidth={2.2} />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2 min-w-0 cursor-pointer"
        >
          <span
            className="w-8 h-8 rounded-[11px] shrink-0 p-[1px] flex items-center justify-center"
            style={{
              background: 'linear-gradient(145deg, rgba(45,212,191,0.6), rgba(6,78,59,0.92))',
              boxShadow: '0 0 18px -5px rgba(45, 212, 191, 0.5)',
            }}
          >
            <BrandLogo className="w-full h-full rounded-[10px]" />
          </span>
          <span className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span
              className="text-[16px] font-extrabold tracking-tight leading-none"
              style={{ color: 'var(--ao-text-main)' }}
            >
              Lentera
              <span
                className="bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent"
              >
                Ayat
              </span>
            </span>
            <span
              className="font-arabic text-[13px] leading-none"
              style={{ color: 'var(--ao-amber)' }}
              dir="rtl"
            >
              لنتيرا آيات
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => (onToggleTheme ? onToggleTheme() : onSelectTab('settings'))}
          aria-label={isDarkTheme ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
          className="la-aurora-icon-pill w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
        >
          {isDarkTheme ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </header>

      {/* Mobile Scrim */}
      {mobileOpen && (
        <div
          onClick={onToggleMobile}
          className="la-aurora-scrim lg:hidden fixed inset-0 z-40 transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Obsidian Aurora Glass Drawer / Desktop Floating Sidebar */}
      <aside
        aria-label="Navigasi LenteraAyat"
        className={`la-aurora-drawer fixed lg:relative top-2.5 lg:top-auto bottom-2.5 lg:bottom-auto left-2.5 lg:left-auto z-50 lg:z-20 w-[calc(100%-44px)] max-w-[348px] lg:max-w-none lg:w-[320px] xl:w-[336px] lg:h-full shrink-0 rounded-[28px] flex flex-col overflow-hidden ${
          mobileOpen ? 'translate-x-0 opacity-100' : '-translate-x-[112%] opacity-0 pointer-events-none lg:translate-x-0 lg:opacity-100 lg:pointer-events-auto'
        }`}
      >
        {/* 1. Brand Masthead */}
        <div className="px-4 pt-4 pb-2.5 flex items-start justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handlePick(() => onSelectTab('home'))}
            className="flex items-start gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div
              className="w-10 h-10 rounded-2xl shrink-0 p-[1px] flex items-center justify-center"
              style={{
                background: 'linear-gradient(145deg, rgba(45,212,191,0.55), rgba(6,78,59,0.9))',
                boxShadow: '0 0 22px -6px rgba(45, 212, 191, 0.5)',
              }}
            >
              <BrandLogo className="w-full h-full rounded-[15px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="text-[16px] font-extrabold tracking-tight leading-none">
                  Lentera<span style={{ color: 'var(--ao-accent)' }}>Ayat</span>
                </span>
                <span
                  className="font-arabic text-[14px] leading-none"
                  style={{ color: 'var(--ao-amber)' }}
                  dir="rtl"
                >
                  لنتيرا آيات
                </span>
              </div>
              <p
                className="text-[11px] font-medium leading-snug mt-1 line-clamp-2"
                style={{ color: 'var(--ao-text-muted)' }}
                title={navSubtitle}
              >
                {navSubtitle}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDarkTheme ? 'Aktifkan mode terang' : 'Aktifkan mode Obsidian gelap'}
                title={isDarkTheme ? 'Mode Terang' : 'Mode Obsidian'}
                className="la-aurora-icon-pill w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
              >
                {isDarkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMobile}
              aria-label="Tutup menu"
              className="la-aurora-icon-pill lg:hidden w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Core Scrollable Stack */}
        <div className="sidebar-scroll flex-1 min-h-0 overflow-y-auto px-4 pb-3 space-y-2.5">
          {/* 2. Command Search Pill */}
          <div className="la-aurora-cmd rounded-2xl h-10 px-3 flex items-center gap-2">
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--ao-accent)' }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari menu, ayat, doa, dzikir..."
              aria-label="Cari menu navigasi"
              className="w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:opacity-75"
              style={{ color: 'var(--ao-text-main)' }}
              autoComplete="off"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ background: 'var(--ao-accent-soft)', color: 'var(--ao-accent)' }}
              >
                <X className="w-3 h-3" />
              </button>
            ) : (
              onOpenSearch && (
                <button
                  type="button"
                  onClick={() => handlePick(onOpenSearch)}
                  aria-label="Cari ayat, doa & dzikir lengkap"
                  title="Pencarian lengkap ayat, doa & dzikir (⌘K)"
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 cursor-pointer transition-opacity hover:opacity-100 opacity-80"
                  style={{
                    background: 'var(--ao-tile-hover)',
                    color: 'var(--ao-text-sub)',
                  }}
                >
                  ⌘K
                </button>
              )
            )}
          </div>

          {/* Inline Search Results */}
          {normalizedQuery ? (
            <div className="space-y-1.5">
              {searchHits.length > 0 ? (
                searchHits.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={hit.onClick}
                    className="la-aurora-tile w-full rounded-2xl p-2.5 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'var(--ao-accent-soft)', color: 'var(--ao-accent)' }}
                    >
                      {hit.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-bold leading-tight truncate">
                        {hit.title}
                      </span>
                      <span
                        className="block text-[11px] truncate mt-0.5"
                        style={{ color: 'var(--ao-text-sub)' }}
                      >
                        {hit.subtitle}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <div
                  className="la-aurora-tile rounded-2xl p-3 text-[12.5px] space-y-2"
                  style={{ color: 'var(--ao-text-sub)' }}
                >
                  <p>Tidak ditemukan menu untuk &ldquo;{query.trim()}&rdquo;.</p>
                  {onOpenSearch && (
                    <button
                      type="button"
                      onClick={() => handlePick(onOpenSearch)}
                      className="la-aurora-btn-accent w-full h-9 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Cari di Al-Qur&apos;an, Doa &amp; Dzikir</span>
                    </button>
                  )}
                </div>
              )}
              {searchHits.length > 0 && onOpenSearch && (
                <button
                  type="button"
                  onClick={() => handlePick(onOpenSearch)}
                  className="la-aurora-tile w-full rounded-2xl px-3 py-2 text-[12px] font-semibold flex items-center justify-between cursor-pointer"
                  style={{ color: 'var(--ao-accent)' }}
                >
                  <span>Cari di isi Al-Qur&apos;an, Doa &amp; Dzikir</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* 3. Live Statistics Bento Hub */}
              <div className="grid grid-cols-12 gap-2">
                {/* Interactive 7-day Sparkline Area Chart */}
                <div className="la-aurora-tile col-span-8 rounded-[22px] p-3 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div
                        className="text-[11px] font-medium truncate"
                        style={{ color: 'var(--ao-text-muted)' }}
                      >
                        {metricLabel} · {safeDayIdx === (navStats?.todayIndex ?? -1) ? 'Hari ini' : selectedDay.full}
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[20px] font-extrabold tracking-tight tabular-nums leading-none">
                          {selectedDay.val} {metricUnit}
                        </span>
                        {navStats?.deltaPct !== null &&
                          navStats?.deltaPct !== undefined &&
                          safeDayIdx === navStats.todayIndex && (
                            <span
                              className="text-[10.5px] font-bold tabular-nums"
                              style={{ color: 'var(--ao-accent)' }}
                            >
                              {navStats.deltaPct >= 0 ? `+${navStats.deltaPct}%` : `${navStats.deltaPct}%`}
                            </span>
                          )}
                      </div>
                    </div>
                    <TrendingUp
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--ao-accent)' }}
                    />
                  </div>

                  <svg
                    viewBox="0 0 180 42"
                    className="w-full h-[38px] mt-1.5"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="laAuroraSparkGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={sparkGeometry.areaPath} fill="url(#laAuroraSparkGrad)" />
                    <path
                      d={sparkGeometry.linePath}
                      fill="none"
                      stroke="var(--ao-accent)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle
                      cx={sparkGeometry.dot.x}
                      cy={sparkGeometry.dot.y}
                      r="3.5"
                      fill="var(--ao-amber-solid)"
                      stroke="var(--ao-drawer-bg)"
                      strokeWidth="1.5"
                    />
                  </svg>

                  <div className="grid grid-cols-7 gap-0.5 mt-1">
                    {weeklySeries.map((d, idx) => (
                      <button
                        key={d.short}
                        type="button"
                        onClick={() => setSelectedDayIdx(idx)}
                        className={`la-aurora-day-chip text-[10.5px] py-0.5 rounded-md tabular-nums cursor-pointer ${
                          idx === safeDayIdx ? 'la-aurora-day-chip-active' : ''
                        }`}
                        aria-label={`${d.full}: ${d.val} ${metricUnit}`}
                      >
                        {d.short}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Streak & Daily Mission Ring */}
                <button
                  type="button"
                  onClick={() => handlePick(() => onSelectTab('quest'))}
                  className="la-aurora-tile col-span-4 rounded-[22px] p-2.5 flex flex-col items-center justify-between text-center cursor-pointer"
                >
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: 'var(--ao-text-muted)' }}
                  >
                    Misi
                  </span>
                  <div className="relative w-14 h-14 flex items-center justify-center my-0.5">
                    <svg viewBox="0 0 44 44" className="w-14 h-14" aria-hidden="true">
                      <circle
                        cx="22"
                        cy="22"
                        r="17.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        style={{ color: 'var(--ao-divider)' }}
                      />
                      <circle
                        cx="22"
                        cy="22"
                        r="17.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={ringDash}
                        transform="rotate(-90 22 22)"
                        style={{ color: 'var(--ao-amber-solid)' }}
                      />
                    </svg>
                    <span className="absolute text-[12.5px] font-extrabold tabular-nums">
                      {hasMissions ? `${missionDone}/${missionTotal}` : `Lv${userLevel}`}
                    </span>
                  </div>
                  <span
                    className="flex items-center gap-1 text-[10.5px] font-bold tabular-nums"
                    style={{ color: 'var(--ao-amber)' }}
                  >
                    <Flame className="w-3 h-3 shrink-0" />
                    <span>{streakCount} hari</span>
                  </span>
                </button>
              </div>

              {/* 4. Sleek 2x2 Primary Navigation Grid */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePick(() => onSelectTab('home'))}
                  className={`la-aurora-tile rounded-[20px] p-3 text-left flex flex-col justify-between min-h-[82px] cursor-pointer ${
                    activeTab === 'home' ? 'la-aurora-tile-active' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        background:
                          activeTab === 'home' ? 'var(--ao-accent-soft)' : 'var(--ao-tile-hover)',
                        color: activeTab === 'home' ? 'var(--ao-accent)' : 'var(--ao-text-main)',
                      }}
                    >
                      <Home className="w-4 h-4" />
                    </span>
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ color: 'var(--ao-accent)' }}
                    >
                      {clock}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-[13.5px] font-bold leading-tight">Beranda</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--ao-text-sub)' }}>
                      Jadwal sholat
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handlePick(() => onSelectTab('statistik'))}
                  className={`la-aurora-tile rounded-[20px] p-3 text-left flex flex-col justify-between min-h-[82px] cursor-pointer ${
                    activeTab === 'statistik' ? 'la-aurora-tile-active' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        background:
                          activeTab === 'statistik'
                            ? 'var(--ao-accent-soft)'
                            : 'var(--ao-tile-hover)',
                        color:
                          activeTab === 'statistik' ? 'var(--ao-accent)' : 'var(--ao-text-main)',
                      }}
                    >
                      <Activity className="w-4 h-4" />
                    </span>
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ color: 'var(--ao-text-muted)' }}
                    >
                      Juz {currentJuz}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-[13.5px] font-bold leading-tight">Statistik</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--ao-text-sub)' }}>
                      Progres khatam
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handlePick(() => onSelectTab('quest'))}
                  className={`la-aurora-tile rounded-[20px] p-3 text-left flex flex-col justify-between min-h-[82px] cursor-pointer ${
                    activeTab === 'quest' ? 'la-aurora-tile-active' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        background: 'var(--ao-amber-soft)',
                        color: 'var(--ao-amber)',
                      }}
                    >
                      <Trophy className="w-4 h-4" />
                    </span>
                    {claimableQuests > 0 ? (
                      <span
                        className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-extrabold tabular-nums flex items-center justify-center"
                        style={{ background: 'var(--ao-amber-solid)', color: '#0b1312' }}
                      >
                        {claimableQuests > 99 ? '99+' : claimableQuests}
                      </span>
                    ) : (
                      <span
                        className="text-[11px] font-semibold tabular-nums"
                        style={{ color: 'var(--ao-text-muted)' }}
                      >
                        Lv.{userLevel}
                      </span>
                    )}
                  </div>
                  <div className="mt-2">
                    <div className="text-[13.5px] font-bold leading-tight">Quest &amp; Level</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--ao-text-sub)' }}>
                      Misi harian
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handlePick(() => onSelectTab('quran'))}
                  className={`la-aurora-tile rounded-[20px] p-3 text-left flex flex-col justify-between min-h-[82px] cursor-pointer ${
                    activeTab === 'quran' ? 'la-aurora-tile-active' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        background:
                          activeTab === 'quran' ? 'var(--ao-accent-soft)' : 'var(--ao-tile-hover)',
                        color: activeTab === 'quran' ? 'var(--ao-accent)' : 'var(--ao-text-main)',
                      }}
                    >
                      <BookOpen className="w-4 h-4" />
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" style={{ color: 'var(--ao-text-muted)' }} />
                  </div>
                  <div className="mt-2">
                    <div className="text-[13.5px] font-bold leading-tight">Al-Qur&apos;an</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--ao-text-sub)' }}>
                      Baca &amp; terjemahan
                    </div>
                  </div>
                </button>
              </div>

              {/* 5. Floating Utility Dock */}
              <div className="la-aurora-tile rounded-2xl p-1 grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => handlePick(() => (onOpenInbox ? onOpenInbox() : onSelectTab('inbox')))}
                  className="relative rounded-xl py-2 flex flex-col items-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-white/5"
                  style={{
                    color: activeTab === 'inbox' ? 'var(--ao-accent)' : 'var(--ao-text-sub)',
                  }}
                >
                  <MessageSquare className="w-4 h-4" />
                  {unreadDm > 0 && (
                    <span
                      className="w-1.5 h-1.5 rounded-full absolute top-1.5 right-3.5"
                      style={{ background: 'var(--ao-amber-solid)' }}
                      aria-label={`${unreadDm} pesan belum dibaca`}
                    />
                  )}
                  <span>Pesan</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handlePick(() => (onOpenNotifications ? onOpenNotifications() : undefined))
                  }
                  className="relative rounded-xl py-2 flex flex-col items-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-white/5"
                  style={{ color: 'var(--ao-text-sub)' }}
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotif > 0 && (
                    <span
                      className="w-1.5 h-1.5 rounded-full absolute top-1.5 right-3.5"
                      style={{ background: 'var(--ao-amber-solid)' }}
                      aria-label={`${unreadNotif} notifikasi belum dibaca`}
                    />
                  )}
                  <span>Notif</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handlePick(() =>
                      onOpenProfile && cloudAuth.user ? onOpenProfile() : onOpenAccount()
                    )
                  }
                  className="rounded-xl py-2 flex flex-col items-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-white/5"
                  style={{
                    color: activeTab === 'profile' ? 'var(--ao-accent)' : 'var(--ao-text-sub)',
                  }}
                >
                  <User className="w-4 h-4" />
                  <span>Profil</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePick(() => onSelectTab('settings'))}
                  className="rounded-xl py-2 flex flex-col items-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-white/5"
                  style={{
                    color: activeTab === 'settings' ? 'var(--ao-accent)' : 'var(--ao-text-sub)',
                  }}
                >
                  <Settings className="w-4 h-4" />
                  <span>Setelan</span>
                </button>
              </div>

              {/* 6. Slim PWA Install Strip */}
              {!isInstalled && (
                <div className="la-aurora-tile rounded-2xl px-3 py-2 flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'var(--ao-accent-soft)', color: 'var(--ao-accent)' }}
                  >
                    <Smartphone className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold leading-tight truncate">
                      Install Aplikasi
                    </div>
                    <div
                      className="text-[11px] leading-tight truncate"
                      style={{ color: 'var(--ao-text-sub)' }}
                    >
                      Tanpa Play Store
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePick(onInstallApp)}
                    className="la-aurora-btn-accent h-8 px-3 rounded-xl text-[12px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Pasang</span>
                  </button>
                </div>
              )}

              {/* 7. Complete Feature Navigation Groups */}
              <div className="pt-1 space-y-2">
                <div
                  className="text-[11px] font-semibold px-1"
                  style={{ color: 'var(--ao-text-muted)' }}
                >
                  Al-Qur&apos;an &amp; Hafalan
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {quranMenus.map((item, idx) =>
                    renderCompactTile(item, quranMenus.length % 2 === 1 && idx === quranMenus.length - 1)
                  )}
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <div
                  className="text-[11px] font-semibold px-1"
                  style={{ color: 'var(--ao-text-muted)' }}
                >
                  Ibadah &amp; Wawasan
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ibadahMenus.map((item, idx) =>
                    renderCompactTile(item, ibadahMenus.length % 2 === 1 && idx === ibadahMenus.length - 1)
                  )}
                </div>
              </div>

              {adminMenus.length > 0 && (
                <div className="pt-1 space-y-2">
                  <div
                    className="text-[11px] font-semibold px-1"
                    style={{ color: 'var(--ao-text-muted)' }}
                  >
                    Kelola Aplikasi
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {adminMenus.map((item) => renderCompactTile(item))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 8. Modern Footer Bar */}
        <div
          className="px-4 py-2.5 flex items-center justify-between gap-2 shrink-0"
          style={{ borderTop: '1px solid var(--ao-divider)' }}
        >
          <button
            type="button"
            onClick={() =>
              handlePick(() =>
                cloudAuth.user
                  ? onOpenProfile
                    ? onOpenProfile()
                    : onOpenAccount()
                  : onOpenLogin()
              )
            }
            className="la-aurora-btn-primary h-9 px-3.5 rounded-xl text-[13px] font-bold flex items-center gap-2 min-w-0 cursor-pointer"
          >
            {cloudAuth.user ? (
              <>
                {isSafeAvatarUrl(cloudAuth.user.picture) ? (
                  <img
                    src={cloudAuth.user.picture}
                    alt={cloudAuth.user.name}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-md object-cover shrink-0"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-md bg-teal-500/20 flex items-center justify-center text-[11px] font-extrabold shrink-0">
                    {cloudAuth.user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="truncate">{cloudAuth.user.name.split(' ')[0]}</span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Login</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handlePick(onOpenSupport)}
              aria-label="Dukung LenteraAyat"
              title="Dukung LenteraAyat"
              className="la-aurora-icon-pill w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <Heart className="w-4 h-4 text-rose-400" />
            </button>
            <button
              type="button"
              onClick={() => handlePick(onOpenChangelog)}
              className="la-aurora-icon-pill h-9 px-3 rounded-xl flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer"
            >
              <History className="w-3.5 h-3.5" style={{ color: 'var(--ao-amber)' }} />
              <span className="tabular-nums">v{appVersion}</span>
              <span style={{ color: 'var(--ao-accent)' }}>Log</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom App Bar */}
      <nav
        aria-label="Navigasi cepat"
        className="la-aurora-bar lg:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] h-[calc(64px+env(safe-area-inset-bottom,0px))] px-3 grid grid-cols-4 items-center"
        style={{ borderTop: '1px solid var(--ao-divider)' }}
      >
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
          style={{ color: activeTab === 'home' ? 'var(--ao-accent)' : 'var(--ao-text-muted)' }}
        >
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('statistik')}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
          style={{ color: activeTab === 'statistik' ? 'var(--ao-accent)' : 'var(--ao-text-muted)' }}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Statistik</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('quest')}
          className="relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
          style={{ color: activeTab === 'quest' ? 'var(--ao-accent)' : 'var(--ao-text-muted)' }}
        >
          <span className="relative">
            <Trophy className="w-5 h-5" />
            {claimableQuests > 0 && (
              <span
                className="w-2 h-2 rounded-full absolute -top-0.5 -right-1"
                style={{ background: 'var(--ao-amber-solid)' }}
              />
            )}
          </span>
          <span className="text-[11px] font-medium leading-none">Quest</span>
        </button>

        <button
          type="button"
          onClick={onToggleMobile}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
          style={{ color: mobileOpen ? 'var(--ao-accent)' : 'var(--ao-text-muted)' }}
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Menu</span>
        </button>
      </nav>
    </div>
  );
}
