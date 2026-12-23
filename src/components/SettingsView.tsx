import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Sunset,
} from 'lucide-react';
import { GOOGLE_CLIENT_ID, MEMORIAL_INFO } from '../data/constants';
import type {
  CloudAuth,
  GlobalStats,
  MurottalStats,
  TasbihState,
  ThemeMode,
} from '../types';
import {
  formatDurationCompact,
  formatDurationLong,
  getMemorialStats,
  getTodayDateKey,
  sumMurottalDays,
} from '../utils/helpers';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

interface SettingsViewProps {
  themeMode: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  autoNextSurah: boolean;
  onToggleAutoNext: () => void;
  cloudAuth: CloudAuth;
  syncing: boolean;
  onGoogleCredential: (credential: string) => void;
  onSyncNow: () => void;
  onLogout: () => void;
  murottalStats: MurottalStats;
  tasbih: TasbihState;
  customDzikirCount: number;
  globalStats: GlobalStats;
  onRefreshGlobalStats: () => void;
  onReopenCover: () => void;
}

export function SettingsView({
  themeMode,
  onSetTheme,
  autoNextSurah,
  onToggleAutoNext,
  cloudAuth,
  syncing,
  onGoogleCredential,
  onSyncNow,
  onLogout,
  murottalStats,
  tasbih,
  customDzikirCount,
  globalStats,
  onRefreshGlobalStats,
  onReopenCover,
}: SettingsViewProps) {
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [dateTick, setDateTick] = useState(() => new Date().toDateString());

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = new Date().toDateString();
      setDateTick((prev) => (prev === next ? prev : next));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const memorial = useMemo(() => getMemorialStats(new Date()), [dateTick]);

  useEffect(() => {
    if (cloudAuth.user || !googleBtnRef.current) return;
    const tryRender = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !googleBtnRef.current) return;
      try {
        gsi.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (response.credential) {
              onGoogleCredential(response.credential);
            }
          },
        });
        googleBtnRef.current.innerHTML = '';
        gsi.renderButton(googleBtnRef.current, {
          theme: themeMode === 'theme-night' ? 'filled_black' : 'outline',
          size: 'medium',
          shape: 'pill',
          text: 'signin_with',
          locale: 'id',
        });
      } catch {
        // Silently ignore if blocked by iframe origin
      }
    };
    const timer = window.setTimeout(tryRender, 350);
    return () => window.clearTimeout(timer);
  }, [cloudAuth.user, themeMode, onGoogleCredential]);

  const todaySec = Number(murottalStats.dailySec[getTodayDateKey()] || 0);
  const weekSec = sumMurottalDays(murottalStats, 7);
  const monthSec = sumMurottalDays(murottalStats, 30);
  const quarterSec = sumMurottalDays(murottalStats, 90);
  const halfYearSec = sumMurottalDays(murottalStats, 180);
  const yearSec = sumMurottalDays(murottalStats, 365);

  const murottalGrid = [
    { label: 'Hari Ini', value: formatDurationCompact(todaySec) },
    { label: '7 Hari', value: formatDurationCompact(weekSec) },
    { label: 'Bulan Ini', value: formatDurationCompact(monthSec) },
    { label: '3 Bulan', value: formatDurationCompact(quarterSec) },
    { label: '6 Bulan', value: formatDurationCompact(halfYearSec) },
    { label: '1 Tahun', value: formatDurationCompact(yearSec) },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 py-5">
      <div className="max-w-[820px] mx-auto space-y-5 pb-6">
        <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--ink)]">
          Pengaturan &amp; Statistik
        </h1>

        {/* Theme & Playback Preferences */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-4"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div>
            <h2 className="text-[14px] font-bold text-[var(--ink)] mb-2.5">
              Tema Tampilan
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 'default' as ThemeMode, label: 'Liquid Blue', Icon: Sun },
                { id: 'theme-sepia' as ThemeMode, label: 'Sepia Hangat', Icon: Sunset },
                { id: 'theme-night' as ThemeMode, label: 'Mode Malam', Icon: Moon },
              ].map(({ id, label, Icon }) => {
                const active = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSetTheme(id)}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-2 rounded-2xl py-3 px-3 border text-[12px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--primary)] text-white border-transparent'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <div>
              <p className="text-[13.5px] font-bold text-[var(--ink)]">
                Lanjut Surat Otomatis
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)]">
                Otomatis memutar surat berikutnya setelah murottal selesai.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleAutoNext}
              className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                autoNextSurah ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              role="switch"
              aria-checked={autoNextSurah}
              aria-label="Lanjut surat otomatis"
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  autoNextSurah ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Google Account & Cloud Sync */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--primary-ink)]" />
              <h2 className="text-[14px] font-bold text-[var(--ink)]">
                Sinkronisasi Akun Google
              </h2>
            </div>
            <span className="text-[11px] font-bold text-[var(--ink-muted)]">
              {cloudAuth.user ? 'Terhubung' : 'Mode Tamu'}
            </span>
          </div>

          {cloudAuth.user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3 min-w-0">
                {cloudAuth.user.picture ? (
                  <img
                    src={cloudAuth.user.picture}
                    alt={cloudAuth.user.name}
                    className="w-10 h-10 rounded-full object-cover border border-[var(--border-subtle)]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center font-bold">
                    {cloudAuth.user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[var(--ink)] truncate">
                    {cloudAuth.user.name}
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                    {cloudAuth.user.email}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Sinkronkan
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[12px] text-[var(--ink-muted)] leading-relaxed">
                Data bacaan dan dzikir saat ini tersimpan di perangkat ini. Masuk dengan Google untuk mencadangkan progres ke cloud.
              </p>
              <div ref={googleBtnRef} className="min-h-[38px]" />
            </div>
          )}
        </section>

        {/* Murottal Listening Stats */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-[var(--ink)]">
              Statistik Mendengarkan Murottal
            </h2>
            <button
              type="button"
              onClick={onRefreshGlobalStats}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary-ink)] cursor-pointer hover:underline"
            >
              <RefreshCw className="w-3 h-3" /> Segarkan
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {murottalGrid.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3"
              >
                <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  {item.label}
                </p>
                <p className="text-[18px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
            <div className="rounded-2xl bg-[var(--primary-soft)] p-3.5">
              <p className="text-[11px] font-bold text-[var(--primary-ink)]">
                Total Pribadi
              </p>
              <p className="text-[18px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {formatDurationLong(murottalStats.totalSec)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--emerald-soft)] p-3.5">
              <p className="text-[11px] font-bold text-[var(--emerald)]">
                Total Semua Jamaah
              </p>
              <p className="text-[18px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {globalStats.totalMurotalSeconds > 0
                  ? formatDurationLong(globalStats.totalMurotalSeconds)
                  : 'Belum dimuat'}
              </p>
            </div>
          </div>
        </section>

        {/* Dzikir & Doa Stats */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Statistik Dzikir &amp; Doa
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Total Pribadi
              </p>
              <p className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {tasbih.lifetimeTotal.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Dzikir Kustom
              </p>
              <p className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {customDzikirCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Total Jamaah
              </p>
              <p className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {globalStats.totalDzikir > 0
                  ? globalStats.totalDzikir.toLocaleString('id-ID')
                  : '—'}
              </p>
            </div>
          </div>
          {globalStats.totalUsers > 0 && (
            <p className="text-[11.5px] text-[var(--ink-muted)] tabular-nums">
              {globalStats.totalUsers.toLocaleString('id-ID')} pengguna terdaftar dalam jaringan sinkronisasi.
            </p>
          )}
        </section>

        {/* Memorial Dedication Card */}
        <section
          className="relative rounded-3xl px-5 py-7 sm:p-8 text-center overflow-hidden"
          style={{
            background:
              'linear-gradient(155deg, #0d2540 0%, #071627 60%, #040d18 100%)',
            border: '1.5px solid rgba(212, 175, 55, 0.45)',
            boxShadow:
              '0 16px 36px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(243, 229, 171, 0.16)',
          }}
        >
          {/* Subtle inner gilded frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-[18px]"
            style={{ border: '1px solid rgba(212, 175, 55, 0.22)' }}
          />

          <div className="relative z-10 max-w-[440px] mx-auto">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#fde68a] mb-3">
              {MEMORIAL_INFO.badge}
            </p>

            <p
              dir="rtl"
              className="font-arabic text-[22px] sm:text-[25px] leading-[1.8] text-[#f3e5ab] mb-3"
            >
              {MEMORIAL_INFO.arabicFull}
            </p>

            <p className="font-amiri text-[16px] sm:text-[18px] text-[#e2c275] leading-tight">
              Mengenang
            </p>
            <h3
              className="text-[22px] sm:text-[25px] font-bold text-[#e0f2fe] tracking-tight whitespace-nowrap mt-0.5 mb-5"
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                textShadow: '0 2px 12px rgba(56, 189, 248, 0.24)',
              }}
            >
              {MEMORIAL_INFO.name}
            </h3>

            {/* Symmetrical Birth & Passing Box */}
            <div
              className="grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5"
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(212, 175, 55, 0.3)',
              }}
            >
              <div className="px-3 py-3 text-center">
                <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                  Lahir
                </span>
                <span className="block text-[11.5px] font-semibold text-slate-300 leading-tight">
                  Sambas
                </span>
                <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                  11 April 1965
                </span>
              </div>
              <div
                className="px-3 py-3 text-center"
                style={{ borderLeft: '1px solid rgba(212, 175, 55, 0.25)' }}
              >
                <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                  Wafat
                </span>
                <span className="block text-[11.5px] font-semibold text-slate-300 leading-tight">
                  Singkawang
                </span>
                <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                  16 Agustus 2026
                </span>
              </div>
            </div>

            {/* Automatic Hari Mengenang Counter */}
            {!memorial.isUpcoming && (
              <div
                className="py-2.5 px-4 mb-5"
                style={{
                  borderTop: '1px solid rgba(212, 175, 55, 0.28)',
                  borderBottom: '1px solid rgba(212, 175, 55, 0.28)',
                }}
              >
                <p className="text-[14px] font-extrabold text-[#fde68a] tracking-wide tabular-nums">
                  {memorial.milestone
                    ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                    : `Mengenang Hari ke-${memorial.dayCount}`}
                </p>
                <p className="text-[11.5px] font-medium text-slate-300/90 mt-0.5 tabular-nums">
                  {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
                </p>
              </div>
            )}

            <p className="text-[12.5px] leading-[1.7] text-slate-300 italic max-w-[360px] mx-auto">
              &ldquo;{MEMORIAL_INFO.prayer}&rdquo;
            </p>
            <p className="mt-3.5 text-[11.5px] font-bold text-[#fde68a]">
              {MEMORIAL_INFO.fatihah}
            </p>
            <button
              type="button"
              onClick={onReopenCover}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/50 bg-white/5 hover:bg-white/12 px-5 py-2 text-[12px] font-bold text-[#fde68a] cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Lihat Sampul Mushaf
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
