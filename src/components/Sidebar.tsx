import {
  BarChart3,
  Bell,
  BookOpen,
  BookText,
  ChevronRight,
  CircleDot,
  Compass,
  Download,
  Droplets,
  FileQuestion,
  Heart,
  HelpCircle,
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
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_MENU_BADGES, MEMORIAL_INFO } from '../data/constants';
import type { AppMenuItemConfig, CloudAuth, MenuBadge, QuizMode, TabId } from '../types';
import { isSafeAvatarUrl } from '../utils/avatar';
import { getMenuPalette } from '../utils/menuIconTheme';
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
  headerSubtitle?: string;
  menuOrder?: AppMenuItemConfig[];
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

interface NavRowProps {
  active?: boolean;
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'new' | 'soon';
  pulseBadge?: boolean;
  isAdmin?: boolean;
  menuId?: string;
  icon: React.ReactNode;
  onClick: () => void;
}

function NavRow({
  active,
  title,
  subtitle,
  badge,
  badgeTone = 'new',
  pulseBadge = false,
  isAdmin,
  menuId,
  icon,
  onClick,
}: NavRowProps) {
  const isLockedSoon = badgeTone === 'soon' && !isAdmin;
  const showBadge = Boolean(badge) && (!active || badgeTone === 'soon');
  const tilePalette = getMenuPalette(menuId || 'home');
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
        active ? 'nav-item-active' : 'la-nav-row'
      } ${isLockedSoon ? 'opacity-80' : ''}`}
    >
      <span
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
          active
            ? 'la-nav-icon-active'
            : `la-icon-tile la-nav-icon-tile ${tilePalette.tileClass}`
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span
            className={`text-[13.5px] leading-tight truncate ${
              active ? 'font-bold' : 'font-medium'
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
              } ${pulseBadge ? 'animate-badge-pulse-amber' : ''}`}
            >
              {isLockedSoon && <Lock className="w-2.5 h-2.5" />}
              {badge}
            </span>
          )}
        </div>
        <div
          className={`text-[10.5px] truncate mt-0.5 ${
            active ? 'la-nav-sub-active' : 'text-[var(--ink-muted)]'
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
  appVersion = '0.0.1',
  headerSubtitle,
  menuOrder,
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
  const navSubtitle = (headerSubtitle || MEMORIAL_INFO.headerSubtitle).trim();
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
      {/* Floating Mobile Top Bar — only the nav panel itself floats over scrolling content */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-40 px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pointer-events-none">
        <div className="pointer-events-auto la-floating-nav-bar rounded-2xl px-2.5 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className="flex items-center gap-2.5 min-w-0 text-left pl-0.5 cursor-pointer"
            >
              <BrandLogo className="w-9 h-9 rounded-[26%] shadow-sm shrink-0" />
              <div className="min-w-0">
                <div className="font-extrabold text-[15px] text-[var(--ink)] leading-none tracking-tight truncate">
                  Lentera<span className="text-[var(--primary-ink)]">Ayat</span>
                </div>
                <div className="text-[9px] font-semibold text-[var(--ink-muted)] tracking-[0.11em] uppercase mt-1 truncate">
                  Al-Qur&apos;an &amp; Ibadah
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenSearch && (
                <button
                  type="button"
                  onClick={onOpenSearch}
                  aria-label="Cari ayat, doa, dzikir"
                  title="Cari ayat, doa, dzikir"
                  className="la-soft-btn la-btn-search w-9 h-9 rounded-xl flex items-center justify-center text-[var(--primary-ink)] cursor-pointer active:scale-95"
                >
                  <Search className="w-[18px] h-[18px]" />
                </button>
              )}
              {onOpenInbox && (
                <button
                  type="button"
                  onClick={onOpenInbox}
                  aria-label="Pesan Langsung"
                  className="la-soft-btn la-btn-msg relative w-9 h-9 rounded-xl flex items-center justify-center text-[var(--primary-ink)] cursor-pointer active:scale-95"
                >
                  <MessageSquare
                    className={`w-[18px] h-[18px] ${unreadDm > 0 ? 'animate-msg-wiggle' : ''}`}
                  />
                  {unreadDm > 0 && (
                    <span className="animate-badge-pulse-amber absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-amber-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                      {unreadDm > 99 ? '99+' : unreadDm}
                    </span>
                  )}
                </button>
              )}
              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  aria-label="Notifikasi"
                  className="la-soft-btn la-btn-bell relative w-9 h-9 rounded-xl flex items-center justify-center text-[var(--primary-ink)] cursor-pointer active:scale-95"
                >
                  <Bell
                    className={`w-[18px] h-[18px] ${unreadNotif > 0 ? 'animate-bell-ring' : ''}`}
                  />
                  {unreadNotif > 0 && (
                    <span className="animate-badge-pulse-rose absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center shadow">
                      {unreadNotif > 99 ? '99+' : unreadNotif}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMobile}
                aria-label="Buka Menu Sidebar"
                className="la-soft-btn w-9 h-9 rounded-xl flex items-center justify-center text-[var(--primary-ink)] cursor-pointer"
              >
                {mobileOpen ? <X className="w-[18px] h-[18px]" /> : <Menu className="w-[18px] h-[18px]" />}
              </button>
            </div>
          </div>
          {navSubtitle && (
            <div
              className="border-t border-[var(--border-subtle)]/70 pt-1 px-0.5 text-[9.5px] font-medium text-[var(--ink-muted)] leading-tight text-center truncate"
              title={navSubtitle}
            >
              {navSubtitle}
            </div>
          )}
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={onToggleMobile}
          className="fixed inset-0 bg-black/55 z-40 lg:hidden backdrop-blur-sm"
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
          {/* Refined Sidebar Header */}
          <div className="pb-3 border-b border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <button
                type="button"
                onClick={() => handlePick(() => onSelectTab('home'))}
                className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
              >
                <BrandLogo className="w-10 h-10 rounded-[26%] shadow-sm shrink-0" />
                <div className="min-w-0">
                  <div className="font-extrabold text-[15.5px] text-[var(--ink)] tracking-tight leading-none truncate">
                    Lentera<span className="text-[var(--primary-ink)]">Ayat</span>
                  </div>
                  <p
                    className="text-[10px] font-medium text-[var(--ink-muted)] leading-snug mt-1 line-clamp-2"
                    title={navSubtitle}
                  >
                    {navSubtitle}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={onToggleMobile}
                aria-label="Tutup Menu"
                className="lg:hidden w-8 h-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)]/50 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Search Trigger */}
            {onOpenSearch && (
              <button
                type="button"
                onClick={() => handlePick(onOpenSearch)}
                className="la-btn-search w-full flex items-center gap-2.5 px-3 py-2 rounded-xl neu-inset text-[var(--ink)] hover:border-teal-300/35 text-left transition cursor-pointer active:scale-[0.98] group"
                aria-label="Cari ayat, doa, dzikir dan lainnya"
              >
                <Search className="w-3.5 h-3.5 shrink-0 text-[var(--primary-ink)]" />
                <span className="flex-1 min-w-0 text-xs font-semibold text-[var(--ink-muted)] group-hover:text-[var(--ink)] truncate">
                  Cari ayat, doa, dzikir...
                </span>
                <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[9.5px] font-bold text-[var(--ink-muted)] shrink-0">
                  ⌘K
                </kbd>
              </button>
            )}

            {/* Quick Actions: Inbox & Notifications */}
            {(onOpenInbox || onOpenNotifications) && (
              <div className="grid grid-cols-2 gap-2">
                {onOpenInbox && (
                  <button
                    type="button"
                    onClick={() => handlePick(onOpenInbox)}
                    className={`la-btn-msg relative flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold transition cursor-pointer active:scale-[0.97] ${
                      activeTab === 'inbox'
                        ? 'nav-item-active'
                        : 'neu-inset text-[var(--ink)] hover:border-teal-300/35'
                    }`}
                  >
                    <MessageSquare
                      className={`w-3.5 h-3.5 shrink-0 ${unreadDm > 0 ? 'animate-msg-wiggle' : ''}`}
                    />
                    <span>Pesan</span>
                    {unreadDm > 0 && (
                      <span className="animate-badge-pulse-amber min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-amber-950 text-[9px] font-extrabold flex items-center justify-center">
                        {unreadDm > 99 ? '99+' : unreadDm}
                      </span>
                    )}
                  </button>
                )}
                {onOpenNotifications && (
                  <button
                    type="button"
                    onClick={() => handlePick(onOpenNotifications)}
                    className="la-btn-bell relative flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold neu-inset text-[var(--ink)] hover:border-amber-300/35 transition cursor-pointer active:scale-[0.97]"
                  >
                    <Bell
                      className={`w-3.5 h-3.5 shrink-0 ${unreadNotif > 0 ? 'animate-bell-ring' : ''}`}
                    />
                    <span>Notif</span>
                    {unreadNotif > 0 && (
                      <span className="animate-badge-pulse-rose min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                        {unreadNotif > 99 ? '99+' : unreadNotif}
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Scrollable Navigation Links */}
          <nav className="sidebar-scroll flex-1 overflow-y-auto pr-1 mt-3 space-y-5">
            {/* UTAMA */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold tracking-[0.14em] text-[var(--ink-muted)] opacity-80 px-3 mb-1.5 uppercase">
                Utama
              </div>
              <NavRow
                active={activeTab === 'home'}
                menuId="home"
                title="Beranda"
                subtitle="Jadwal sholat & menu"
                icon={<Home className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('home'))}
              />
              <NavRow
                active={activeTab === 'statistik'}
                menuId="statistik"
                title="Statistik"
                subtitle="Grafik & progres khatam"
                icon={<BarChart3 className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('statistik'))}
              />
              <NavRow
                active={activeTab === 'quest'}
                menuId="quest"
                title="Quest & Level"
                subtitle="XP harian, mingguan & level"
                badge={claimableQuests > 0 ? String(claimableQuests) : undefined}
                badgeTone="new"
                pulseBadge={claimableQuests > 0}
                icon={<Trophy className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('quest'))}
              />
              <NavRow
                active={activeTab === 'inbox'}
                menuId="inbox"
                title="Pesan Langsung"
                subtitle="Obrolan antar pengguna"
                badge={unreadDm > 0 ? String(unreadDm > 99 ? '99+' : unreadDm) : undefined}
                badgeTone="new"
                pulseBadge={unreadDm > 0}
                icon={<MessageSquare className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => (onOpenInbox ? onOpenInbox() : onSelectTab('inbox')))}
              />
              {cloudAuth.user && onOpenProfile && (
                <NavRow
                  active={activeTab === 'profile'}
                  menuId="profile"
                  title="Profil Saya"
                  subtitle="Kiriman, teman & statistik"
                  icon={<User className="w-4 h-4" strokeWidth={2.2} />}
                  onClick={() => handlePick(onOpenProfile)}
                />
              )}
              {isAdmin && (
                <NavRow
                  active={activeTab === 'admin'}
                  menuId="admin"
                  title="Admin Panel"
                  subtitle="Pengguna & konten"
                  icon={<Shield className="w-4 h-4" strokeWidth={2.2} />}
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
                menuId="susun_ayat"
                title="Susun Ayat"
                subtitle="Game hafalan ayat"
                {...getLabelBadge('susun_ayat')}
                icon={<LayoutGrid className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(onOpenSusunAyat)}
              />
              <NavRow
                active={activeTab === 'quran'}
                menuId="quran"
                title="Al-Qur'an"
                subtitle="Baca & terjemahan"
                {...getLabelBadge('quran')}
                icon={<BookOpen className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('quran'))}
              />
              <NavRow
                active={activeTab === 'iqra'}
                menuId="iqra"
                title="Iqra & Tajwid"
                subtitle="Hijaiyah, jilid & kuis"
                {...getLabelBadge('iqra')}
                icon={<BookText className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('iqra'))}
              />
              <NavRow
                active={activeTab === 'kuis' && quizInitialMode !== 'puzzle'}
                menuId="kuis_ayat"
                title="Kuis Ayat"
                subtitle="Tebak ayat & arti"
                {...getLabelBadge('kuis_ayat')}
                icon={<HelpCircle className="w-4 h-4" strokeWidth={2.2} />}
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
                menuId="doa"
                title="Doa-Doa"
                subtitle="Kumpulan & doa kustom"
                {...getLabelBadge('doa')}
                icon={<Heart className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('doa'))}
              />
              <NavRow
                active={activeTab === 'dzikir'}
                menuId="dzikir"
                title="Dzikir & Wirid"
                subtitle="Wirid & dzikir kustom"
                {...getLabelBadge('dzikir')}
                icon={<Sparkles className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('dzikir'))}
              />
              <NavRow
                active={activeTab === 'tasbih'}
                menuId="tasbih"
                title="Tasbih Digital"
                subtitle="Hitung tasbih interaktif"
                icon={<CircleDot className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('tasbih'))}
              />
              <NavRow
                active={activeTab === 'ruqyah'}
                menuId="ruqyah"
                title="Ruqyah"
                subtitle="Audio & ayat syifa'"
                {...getLabelBadge('ruqyah')}
                icon={<ShieldCheck className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(onOpenRuqyah)}
              />
              <NavRow
                active={activeTab === 'hadits'}
                menuId="kuis_hadits"
                title="Kuis Hadits"
                subtitle="Tebak hadits acak"
                {...getLabelBadge('kuis_hadits')}
                icon={<FileQuestion className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('hadits'))}
              />
              <NavRow
                active={activeTab === 'ramadhan'}
                menuId="ramadhan"
                title="Ramadhan"
                subtitle="Imsakiyah & Khatam"
                {...getLabelBadge('ramadhan')}
                icon={<Moon className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('ramadhan'))}
              />
              <NavRow
                active={activeTab === 'bekam'}
                menuId="bekam"
                title="Sunnah Bekam"
                subtitle="Jadwal 17, 19, 21 H & Log"
                {...getLabelBadge('bekam')}
                icon={<Droplets className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('bekam'))}
              />
              <NavRow
                active={activeTab === 'kiblat'}
                menuId="kiblat"
                title="Arah Kiblat"
                subtitle="Kompas & derajat Ka'bah"
                {...getLabelBadge('kiblat')}
                icon={<Compass className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('kiblat'))}
              />
              <NavRow
                active={activeTab === 'umroh'}
                menuId="umroh"
                title="Panduan Umroh"
                subtitle="Manasik & Thawaf"
                {...getLabelBadge('umroh')}
                icon={<ScrollText className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('umroh'))}
              />
              <NavRow
                active={activeTab === 'sholat'}
                menuId="sholat"
                title="Panduan Sholat"
                subtitle="Wajib & Sunnah"
                {...getLabelBadge('sholat')}
                icon={<BookOpen className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('sholat'))}
              />
              <NavRow
                active={activeTab === 'kisah_nabi'}
                menuId="kisah_nabi"
                title="Kisah Nabi"
                subtitle="25 nabi, ayat & audio"
                {...getLabelBadge('kisah_nabi')}
                icon={<BookText className="w-4 h-4" strokeWidth={2.2} />}
                onClick={() => handlePick(() => onSelectTab('kisah_nabi'))}
              />
              <NavRow
                active={activeTab === 'kisah_sahabat'}
                menuId="kisah_sahabat"
                title="Kisah Sahabat"
                subtitle="Teladan, ayat & audio"
                {...getLabelBadge('kisah_sahabat')}
                icon={<ScrollText className="w-4 h-4" strokeWidth={2.2} />}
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
              className="neu-inset la-rose-icon-btn rounded-xl py-2 flex items-center justify-center cursor-pointer"
              title="Support"
              aria-label="Support"
            >
              <Heart className="w-4 h-4 fill-rose-400/30" />
            </button>
            <button
              type="button"
              onClick={() => handlePick(() => (onOpenProfile && cloudAuth.user ? onOpenProfile() : onOpenAccount()))}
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
            <div className="la-promo-card rounded-2xl p-3 text-center">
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
              <span className="h-6 w-6 rounded-lg bg-amber-400/20 border border-amber-300/35 flex items-center justify-center la-amber-text shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div>
                <div className="text-xs font-semibold text-[var(--ink)] leading-tight">
                  Apa yang Baru
                </div>
                <div className="text-[10px] text-[var(--ink-muted)]">Versi {appVersion}</div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-[var(--primary-ink)]">Log</span>
          </button>

          {/* Bottom User / Login Pill */}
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
            className="la-sidebar-login group w-full flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer"
          >
            {cloudAuth.user ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  {isSafeAvatarUrl(cloudAuth.user.picture) ? (
                    <img
                      src={cloudAuth.user.picture}
                      alt={cloudAuth.user.name}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
                    />
                  ) : (
                    <div
                      className="h-7 w-7 rounded-lg font-bold text-xs flex items-center justify-center shadow-sm shrink-0"
                      style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
                    >
                      {cloudAuth.user.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="text-sm font-semibold truncate">
                    {cloudAuth.user.name.split(' ')[0]}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-7 w-7 rounded-lg flex items-center justify-center shadow-sm shrink-0"
                    style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-sm font-semibold">Login</span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
