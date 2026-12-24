import {
  BarChart3,
  BookOpen,
  BookText,
  ChevronRight,
  CircleDot,
  Compass,
  Download,
  FileQuestion,
  Heart,
  HelpCircle,
  Home,
  LayoutGrid,
  Lock,
  LogIn,
  Menu,
  Moon,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_MENU_BADGES } from '../data/constants';
import type { AppMenuItemConfig, CloudAuth, MenuBadge, QuizMode, TabId } from '../types';
import { BrandLogo } from './BrandLogo';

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
  cloudAuth: CloudAuth;
  isAdmin?: boolean;
  appVersion?: string;
  menuOrder?: AppMenuItemConfig[];
  onOpenAccount: () => void;
  onOpenLogin: () => void;
}

interface NavRowProps {
  active?: boolean;
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'new' | 'soon';
  isAdmin?: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}

function NavRow({
  active,
  title,
  subtitle,
  badge,
  badgeTone = 'new',
  isAdmin,
  icon,
  onClick,
}: NavRowProps) {
  const isLockedSoon = badgeTone === 'soon' && !isAdmin;
  const showBadge = Boolean(badge) && (!active || badgeTone === 'soon');
  return (
    <button
      type="button"
      onClick={onClick}
      title={
        badgeTone === 'soon'
          ? isAdmin
            ? 'Pratinjau Admin — menu ini masih Coming Soon bagi pengguna'
            : 'Segera hadir'
          : undefined
      }
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-all cursor-pointer ${
        active
          ? 'nav-item-active text-white'
          : 'border border-transparent hover:bg-white/5 hover:border-emerald-200/10 text-[var(--ink)]'
      } ${isLockedSoon ? 'opacity-80' : ''}`}
    >
      <span
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
          active
            ? 'bg-teal-400/20 border border-teal-300/30 text-teal-200'
            : 'bg-white/5 border border-white/10 text-emerald-200/80 dark:text-emerald-200/80 [html.theme-sepia_&]:bg-[#efe5d2] [html.theme-sepia_&]:border-[#b4782833] [html.theme-sepia_&]:text-[#92400e]'
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span
            className={`text-[13.5px] leading-tight truncate ${
              active
                ? 'font-semibold text-white'
                : 'font-medium text-[var(--ink)]'
            }`}
          >
            {title}
          </span>
          {showBadge && (
            <span
              className={`inline-flex items-center gap-0.5 text-[8.5px] font-extrabold px-1.5 py-0.5 rounded-full shrink-0 ${
                badgeTone === 'soon'
                  ? 'bg-amber-200/90 text-amber-950'
                  : 'bg-gradient-to-r from-amber-300 to-amber-500 text-amber-950 shadow-[0_2px_8px_rgba(245,185,81,0.3)]'
              }`}
            >
              {isLockedSoon && <Lock className="w-2.5 h-2.5" />}
              {badge}
            </span>
          )}
        </div>
        <div
          className={`text-[10.5px] truncate mt-0.5 ${
            active ? 'text-emerald-100/70' : 'text-[var(--ink-muted)]'
          }`}
        >
          {subtitle}
        </div>
      </div>
    </button>
  );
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
  cloudAuth,
  isAdmin,
  appVersion = '1.0.0',
  menuOrder,
  onOpenAccount,
  onOpenLogin,
}: SidebarProps) {
  const badgeMap = new Map<string, MenuBadge>();
  if (Array.isArray(menuOrder)) {
    for (const cfg of menuOrder) {
      if (cfg.badge === 'none' || cfg.badge === 'new' || cfg.badge === 'coming_soon') {
        badgeMap.set(cfg.id, cfg.badge);
      }
    }
  }
  const getLabelBadge = (
    id: string
  ): { badge?: string; badgeTone?: 'new' | 'soon'; isAdmin?: boolean } => {
    const val: MenuBadge = badgeMap.get(id) ?? DEFAULT_MENU_BADGES[id] ?? 'none';
    if (val === 'new') return { badge: 'BARU', badgeTone: 'new', isAdmin };
    if (val === 'coming_soon') return { badge: 'SOON', badgeTone: 'soon', isAdmin };
    return { isAdmin };
  };

  const handlePick = (action: () => void) => {
    action();
    if (mobileOpen) onToggleMobile();
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden shrink-0 sticky top-0 z-40 px-3 pt-3 pb-1">
        <div className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <BrandLogo className="w-9 h-9 rounded-xl shadow-sm" />
            <div>
              <div className="font-bold text-sm text-[var(--ink)] leading-tight tracking-tight">
                Lentera<span className="text-[var(--primary-ink)]">Ayat</span>
              </div>
              <div className="text-[9.5px] font-semibold text-[var(--ink-muted)] tracking-[0.14em] uppercase">
                Dashboard Belajar
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onToggleMobile}
            aria-label="Buka Menu Sidebar"
            className="p-2 rounded-xl bg-white/5 border border-[var(--border-subtle)] text-[var(--primary-ink)] cursor-pointer hover:bg-white/10 transition"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={onToggleMobile}
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
          aria-hidden="true"
        />
      )}

      {/* Floating Glass Neu Sidebar */}
      <aside
        className={`fixed lg:relative top-3 lg:top-auto left-3 lg:left-auto z-50 h-[calc(100dvh-1.5rem)] lg:h-full w-[268px] shrink-0 glass-panel rounded-[26px] flex flex-col justify-between p-4 transition-transform duration-300 ease-out overflow-hidden ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-[120%] lg:translate-x-0'
        }`}
      >
        {/* Top Brand & Scrollable Navigation */}
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header (keeps exact BrandLogo unchanged) */}
          <div className="flex items-center justify-between gap-2 px-1 pb-4 border-b border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => handlePick(() => onSelectTab('home'))}
              className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
            >
              <BrandLogo className="w-11 h-11 rounded-2xl shadow-sm" />
              <div className="min-w-0">
                <div className="font-bold text-base text-[var(--ink)] tracking-tight leading-tight truncate">
                  Lentera<span className="text-[var(--primary-ink)]">Ayat</span>
                </div>
                <p className="text-[10px] font-semibold text-[var(--ink-muted)] tracking-[0.14em] uppercase mt-0.5 truncate">
                  Dashboard Belajar
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={onToggleMobile}
              aria-label="Tutup Menu"
              className="lg:hidden p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Navigation Links */}
          <nav className="sidebar-scroll flex-1 overflow-y-auto pr-1 mt-4 space-y-5">
            {/* UTAMA */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold tracking-[0.14em] text-[var(--ink-muted)] opacity-80 px-3 mb-1.5 uppercase">
                Utama
              </div>
              <NavRow
                active={activeTab === 'home'}
                title="Beranda"
                subtitle="Jadwal sholat & menu"
                icon={<Home className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('home'))}
              />
              <NavRow
                active={activeTab === 'statistik'}
                title="Statistik"
                subtitle="Grafik & progres khatam"
                icon={<BarChart3 className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('statistik'))}
              />
              {isAdmin && (
                <NavRow
                  active={activeTab === 'admin'}
                  title="Admin Panel"
                  subtitle="Pengguna & konten"
                  icon={<Shield className="w-4 h-4" />}
                  onClick={() => handlePick(() => onSelectTab('admin'))}
                />
              )}
            </div>

            {/* AL-QUR'AN & HAFALAN */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold tracking-[0.14em] text-[var(--ink-muted)] opacity-80 px-3 mb-1.5 uppercase">
                Al-Qur&apos;an &amp; Hafalan
              </div>
              <NavRow
                active={activeTab === 'kuis' && quizInitialMode === 'puzzle'}
                title="Susun Ayat"
                subtitle="Game hafalan ayat"
                {...getLabelBadge('susun_ayat')}
                icon={<LayoutGrid className="w-4 h-4" />}
                onClick={() => handlePick(onOpenSusunAyat)}
              />
              <NavRow
                active={activeTab === 'quran'}
                title="Al-Qur'an"
                subtitle="Baca & terjemahan"
                {...getLabelBadge('quran')}
                icon={<BookOpen className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('quran'))}
              />
              <NavRow
                active={activeTab === 'iqra'}
                title="Iqra & Tajwid"
                subtitle="Hijaiyah, jilid & kuis"
                {...getLabelBadge('iqra')}
                icon={<BookText className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('iqra'))}
              />
              <NavRow
                active={activeTab === 'kuis' && quizInitialMode !== 'puzzle'}
                title="Kuis Ayat"
                subtitle="Tebak ayat & arti"
                {...getLabelBadge('kuis_ayat')}
                icon={<HelpCircle className="w-4 h-4" />}
                onClick={() => handlePick(onOpenQuiz)}
              />
            </div>

            {/* IBADAH & WAWASAN */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold tracking-[0.14em] text-[var(--ink-muted)] opacity-80 px-3 mb-1.5 uppercase">
                Ibadah &amp; Wawasan
              </div>
              <NavRow
                active={activeTab === 'doa'}
                title="Doa-Doa"
                subtitle="Kumpulan & doa kustom"
                {...getLabelBadge('doa')}
                icon={<Heart className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('doa'))}
              />
              <NavRow
                active={activeTab === 'dzikir'}
                title="Dzikir & Wirid"
                subtitle="Wirid & dzikir kustom"
                {...getLabelBadge('dzikir')}
                icon={<Sparkles className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('dzikir'))}
              />
              <NavRow
                active={activeTab === 'tasbih'}
                title="Tasbih Digital"
                subtitle="Hitung tasbih interaktif"
                icon={<CircleDot className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('tasbih'))}
              />
              <NavRow
                active={activeTab === 'ruqyah'}
                title="Ruqyah"
                subtitle="Audio & ayat syifa'"
                {...getLabelBadge('ruqyah')}
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={() => handlePick(onOpenRuqyah)}
              />
              <NavRow
                active={activeTab === 'hadits'}
                title="Kuis Hadits"
                subtitle="Tebak hadits acak"
                {...getLabelBadge('kuis_hadits')}
                icon={<FileQuestion className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('hadits'))}
              />
              <NavRow
                active={activeTab === 'ramadhan'}
                title="Ramadhan"
                subtitle="Imsakiyah & Khatam"
                {...getLabelBadge('ramadhan')}
                icon={<Moon className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('ramadhan'))}
              />
              <NavRow
                active={activeTab === 'kiblat'}
                title="Arah Kiblat"
                subtitle="Kompas & derajat Ka'bah"
                {...getLabelBadge('kiblat')}
                icon={<Compass className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('kiblat'))}
              />
              <NavRow
                active={activeTab === 'umroh'}
                title="Panduan Umroh"
                subtitle="Manasik & Thawaf"
                {...getLabelBadge('umroh')}
                icon={<ScrollText className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('umroh'))}
              />
              <NavRow
                active={activeTab === 'sholat'}
                title="Panduan Sholat"
                subtitle="Wajib & Sunnah"
                {...getLabelBadge('sholat')}
                icon={<BookOpen className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('sholat'))}
              />
              <NavRow
                active={activeTab === 'kisah_nabi'}
                title="Kisah Nabi"
                subtitle="25 nabi, ayat & audio"
                {...getLabelBadge('kisah_nabi')}
                icon={<BookText className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('kisah_nabi'))}
              />
              <NavRow
                active={activeTab === 'kisah_sahabat'}
                title="Kisah Sahabat"
                subtitle="Teladan, ayat & audio"
                {...getLabelBadge('kisah_sahabat')}
                icon={<ScrollText className="w-4 h-4" />}
                onClick={() => handlePick(() => onSelectTab('kisah_sahabat'))}
              />
            </div>
          </nav>
        </div>

        {/* Footer Sidebar Utilities */}
        <div className="pt-3 mt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          {/* 3 Quick Action Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handlePick(onOpenSupport)}
              className="neu-inset rounded-xl py-2 flex items-center justify-center text-rose-400 hover:text-rose-300 hover:border-rose-400/35 transition cursor-pointer"
              title="Support"
              aria-label="Support"
            >
              <Heart className="w-4 h-4 fill-rose-400/30" />
            </button>
            <button
              type="button"
              onClick={() => handlePick(onOpenAccount)}
              className="neu-inset rounded-xl py-2 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-teal-300/30 transition cursor-pointer"
              title="Profil"
              aria-label="Profil"
            >
              <User className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handlePick(() => onSelectTab('settings'))}
              className="neu-inset rounded-xl py-2 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-teal-300/30 transition cursor-pointer"
              title="Pengaturan"
              aria-label="Pengaturan"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Install App Promo Card — hidden when running in standalone PWA mode */}
          {!isInstalled && (
            <div className="rounded-2xl p-3 bg-gradient-to-br from-emerald-950/70 to-teal-950/60 border border-amber-300/20 text-center [html.theme-sepia_&]:from-[#efe5d2] [html.theme-sepia_&]:to-[#fcf7ec] [html.theme-sepia_&]:border-[#b4782833]">
              <p className="text-[10.5px] text-[var(--ink-muted)] leading-snug mb-2">
                Pasang ke layar utama HP, langsung pakai tanpa Play Store.
              </p>
              <button
                type="button"
                onClick={() => handlePick(onInstallApp)}
                className="btn-gold-neu w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Install Aplikasi
              </button>
            </div>
          )}

          {/* Apa yang Baru */}
          <button
            type="button"
            onClick={() => handlePick(onOpenChangelog)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl neu-inset hover:border-teal-300/30 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 text-left">
              <span className="h-6 w-6 rounded-lg bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-amber-300 shrink-0 [html.theme-sepia_&]:text-amber-700">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div>
                <div className="text-xs font-semibold text-[var(--ink)] leading-tight">
                  Apa yang Baru
                </div>
                <div className="text-[10px] text-[var(--ink-muted)]">Versi {appVersion}</div>
              </div>
            </div>
            <span className="text-[10px] font-medium text-[var(--primary-ink)]">Log</span>
          </button>

          {/* Bottom User / Login Pill */}
          <button
            type="button"
            onClick={() => handlePick(() => (cloudAuth.user ? onOpenAccount() : onOpenLogin()))}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-300/30 transition cursor-pointer [html.theme-sepia_&]:bg-[#92400e] [html.theme-sepia_&]:text-white [html.theme-sepia_&]:border-[#92400e]"
          >
            {cloudAuth.user ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-7 w-7 rounded-full bg-gradient-to-br from-teal-300 to-emerald-600 text-emerald-950 font-bold text-xs flex items-center justify-center shadow-inner shrink-0">
                    {cloudAuth.user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <span className="text-sm font-semibold text-white truncate">
                    {cloudAuth.user.name.split(' ')[0]}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-teal-200/80 shrink-0" />
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-full bg-gradient-to-br from-teal-300 to-emerald-600 text-emerald-950 flex items-center justify-center shadow-inner shrink-0">
                    <LogIn className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-sm font-semibold text-white">Login</span>
                </div>
                <ChevronRight className="w-4 h-4 text-teal-200/80 shrink-0" />
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
