import {
  BookOpen,
  BookText,
  CircleDot,
  Compass,
  Download,
  FileQuestion,
  Heart,
  HelpCircle,
  Home,
  LayoutGrid,
  Lightbulb,
  LogIn,
  Menu,
  Moon,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { CloudAuth, QuizMode, TabId } from '../types';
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
  cloudAuth: CloudAuth;
  isAdmin?: boolean;
  appVersion?: string;
  onOpenAccount: () => void;
}

interface NavRowProps {
  active?: boolean;
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ReactNode;
  onClick: () => void;
}

function NavRow({ active, title, subtitle, badge, icon, onClick }: NavRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl transition text-left cursor-pointer ${
        active
          ? 'bg-emeraldDeep text-white shadow-sm rounded-2xl py-2.5'
          : 'hover:bg-[var(--surface)] text-[var(--ink)]'
      }`}
    >
      <span
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
          active
            ? 'bg-white text-emeraldDeep'
            : 'bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)]'
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span
            className={`text-[13px] leading-tight truncate ${
              active ? 'font-bold text-white' : 'font-semibold text-[var(--ink)]'
            }`}
          >
            {title}
          </span>
          {badge && !active && (
            <span className="bg-amber-400 text-amber-950 text-[8px] font-extrabold px-1.5 py-0.5 rounded-full shrink-0">
              {badge}
            </span>
          )}
        </div>
        <div
          className={`text-[10px] truncate mt-0.5 ${
            active ? 'text-emerald-100/85' : 'text-[var(--ink-muted)]'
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
  cloudAuth,
  isAdmin,
  appVersion = '1.0.0',
  onOpenAccount,
}: SidebarProps) {
  const handlePick = (action: () => void) => {
    action();
    if (mobileOpen) onToggleMobile();
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden shrink-0 sticky top-0 z-40 bg-[var(--surface-strong)] border-b border-[var(--border-subtle)] px-4 py-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <BrandLogo className="w-9 h-9 rounded-xl shadow-sm" />
          <div>
            <div className="font-extrabold text-sm text-[var(--primary-ink)] leading-tight">
              LenteraAyat
            </div>
            <div className="text-[10px] font-semibold text-[var(--ink-muted)] tracking-wider">
              DASHBOARD BELAJAR
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleMobile}
          aria-label="Buka Menu Sidebar"
          className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={onToggleMobile}
          className="fixed inset-0 bg-black/35 z-40 lg:hidden backdrop-blur-[1px]"
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-[100dvh] w-[256px] shrink-0 bg-[var(--surface-strong)] border-r border-[var(--border-subtle)] flex flex-col justify-between p-3.5 transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1.5 pb-3.5 border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => handlePick(() => onSelectTab('home'))}
            className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
          >
            <BrandLogo className="w-10 h-10 rounded-xl shadow-sm" />
            <div className="min-w-0">
              <div className="font-extrabold text-[15px] text-[var(--primary-ink)] tracking-tight leading-none truncate">
                LenteraAyat
              </div>
              <p className="text-[10px] font-semibold text-[var(--ink-muted)] tracking-wider mt-1 truncate">
                DASHBOARD BELAJAR
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={onToggleMobile}
            aria-label="Tutup Menu"
            className="lg:hidden p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Navigation Links */}
        <nav className="sidebar-scroll flex-1 overflow-y-auto py-3 pr-1 space-y-5">
          {/* UTAMA */}
          <div>
            <div className="text-[10px] font-bold tracking-widest text-[var(--ink-muted)] px-2.5 mb-1.5">
              UTAMA
            </div>
            <NavRow
              active={activeTab === 'home'}
              title="Beranda"
              subtitle="Jadwal sholat & menu"
              icon={<Home className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('home'))}
            />
            {isAdmin && (
              <div className="mt-1">
                <NavRow
                  active={activeTab === 'admin'}
                  title="Admin Panel"
                  subtitle="Pengguna & konten"
                  icon={<Shield className="w-4 h-4" />}
                  onClick={() => handlePick(() => onSelectTab('admin'))}
                />
              </div>
            )}
          </div>

          {/* AL-QUR'AN & HAFALAN */}
          <div className="space-y-1">
            <div className="text-[10px] font-bold tracking-widest text-[var(--ink-muted)] px-2.5 mb-1.5">
              AL-QUR&apos;AN &amp; HAFALAN
            </div>
            <NavRow
              active={activeTab === 'kuis' && quizInitialMode === 'puzzle'}
              title="Susun Ayat"
              subtitle="Game hafalan ayat"
              icon={<LayoutGrid className="w-4 h-4" />}
              onClick={() => handlePick(onOpenSusunAyat)}
            />
            <NavRow
              active={activeTab === 'quran'}
              title="Al-Qur'an"
              subtitle="Baca & terjemahan"
              icon={<BookOpen className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('quran'))}
            />
            <NavRow
              active={activeTab === 'iqra'}
              title="Iqra & Tajwid"
              subtitle="Hijaiyah, jilid & kuis"
              icon={<BookText className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('iqra'))}
            />
            <NavRow
              active={activeTab === 'kuis' && quizInitialMode !== 'puzzle'}
              title="Kuis Ayat"
              subtitle="Tebak ayat & arti"
              icon={<HelpCircle className="w-4 h-4" />}
              onClick={() => handlePick(onOpenQuiz)}
            />
          </div>

          {/* IBADAH & WAWASAN */}
          <div className="space-y-1">
            <div className="text-[10px] font-bold tracking-widest text-[var(--ink-muted)] px-2.5 mb-1.5">
              IBADAH &amp; WAWASAN
            </div>
            <NavRow
              active={activeTab === 'dzikir'}
              title="Doa-Doa"
              subtitle="Kumpulan doa harian"
              icon={<Heart className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('dzikir'))}
            />
            <NavRow
              active={activeTab === 'tasbih'}
              title="Dzikir & Wirid"
              subtitle="Pagi, petang & tasbih"
              icon={<CircleDot className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('tasbih'))}
            />
            <NavRow
              active={activeTab === 'ruqyah'}
              title="Ruqyah"
              subtitle="Audio & ayat syifa'"
              icon={<ShieldCheck className="w-4 h-4" />}
              onClick={() => handlePick(onOpenRuqyah)}
            />
            <NavRow
              active={activeTab === 'hadits'}
              title="Kuis Hadits"
              subtitle="Tebak hadits acak"
              icon={<FileQuestion className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('hadits'))}
            />
            <NavRow
              active={activeTab === 'ramadhan'}
              title="Ramadhan"
              subtitle="Imsakiyah & Khatam"
              badge="BARU"
              icon={<Moon className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('ramadhan'))}
            />
            <NavRow
              active={activeTab === 'kiblat'}
              title="Arah Kiblat"
              subtitle="Kompas & derajat Ka'bah"
              badge="BARU"
              icon={<Compass className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('kiblat'))}
            />
            <NavRow
              active={activeTab === 'umroh'}
              title="Panduan Umroh"
              subtitle="Manasik & Thawaf"
              badge="BARU"
              icon={<ScrollText className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('umroh'))}
            />
            <NavRow
              active={activeTab === 'sholat'}
              title="Panduan Sholat"
              subtitle="Wajib & Sunnah"
              badge="BARU"
              icon={<BookOpen className="w-4 h-4" />}
              onClick={() => handlePick(() => onSelectTab('sholat'))}
            />
          </div>
        </nav>

        {/* Footer Sidebar */}
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          {/* 3 Quick Icon Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handlePick(onOpenSupport)}
              className="h-10 rounded-xl bg-[#fdf0f3] dark:bg-rose-950/40 border border-[#f5cbd6] dark:border-rose-900/50 text-rose-500 flex items-center justify-center hover:bg-rose-100 dark:hover:bg-rose-900/40 transition cursor-pointer"
              title="Support"
              aria-label="Support"
            >
              <Heart className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => handlePick(onOpenAccount)}
              className="h-10 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--border-strong)] transition cursor-pointer"
              title="Profil"
              aria-label="Profil"
            >
              <User className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handlePick(() => onSelectTab('settings'))}
              className="h-10 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)] flex items-center justify-center hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition cursor-pointer"
              title="Pengaturan"
              aria-label="Pengaturan"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Install Aplikasi Card */}
          <div className="bg-[#faf6eb] dark:bg-[var(--surface)] border border-[var(--border-subtle)] rounded-2xl p-3 text-center">
            <p className="text-[10.5px] text-[var(--ink-muted)] leading-snug mb-2">
              Pasang ke layar utama HP, langsung pakai tanpa Play Store.
            </p>
            <button
              type="button"
              onClick={() => handlePick(onInstallApp)}
              className="btn-gold w-full text-emeraldDark font-bold text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Install Aplikasi
            </button>
          </div>

          {/* Apa yang Baru */}
          <button
            type="button"
            onClick={() => handlePick(onOpenChangelog)}
            className="w-full bg-[var(--surface-strong)] hover:bg-[var(--surface)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 flex items-center justify-between transition cursor-pointer"
          >
            <div className="flex items-center gap-2 text-left">
              <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Lightbulb className="w-3.5 h-3.5" />
              </span>
              <div>
                <div className="text-[11px] font-bold text-[var(--ink)] leading-tight">
                  Apa yang Baru
                </div>
                <div className="text-[9.5px] text-[var(--ink-muted)]">Versi {appVersion}</div>
              </div>
            </div>
            <span className="text-[10px] font-semibold text-[var(--ink-muted)]">Log</span>
          </button>

          {/* Bottom Login / Account Button */}
          <button
            type="button"
            onClick={() => handlePick(onOpenAccount)}
            className="w-full bg-[#0d7c49] hover:bg-[#0a663b] text-white font-bold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            {cloudAuth.user ? (
              <>
                <User className="w-4 h-4" />
                <span className="truncate max-w-[175px]">
                  {cloudAuth.user.name.split(' ')[0]}
                </span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                Login
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
