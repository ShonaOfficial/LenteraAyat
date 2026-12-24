import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Download,
  LogOut,
  Moon,
  RefreshCw,
  Shield,
  Sparkles,
  Sunset,
} from 'lucide-react';
import {
  GOOGLE_CLIENT_ID,
  MEMORIAL_INFO,
} from '../data/constants';
import { BrandLogo } from './BrandLogo';
import { WeeklyStatsChart } from './WeeklyStatsChart';
import type {
  AppMemorialConfig,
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
            auto_select?: boolean;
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
  syncStatus: string;
  onGoogleCredential: (credential: string) => void;
  onSyncNow: () => void;
  onLogout: () => void;
  murottalStats: MurottalStats;
  tasbih: TasbihState;
  customDzikirCount: number;
  globalStats: GlobalStats;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  memorialConfig?: AppMemorialConfig;
  onRefreshGlobalStats: () => void;
  onReopenCover: () => void;
}

function splitPlaceDate(value: string): { place: string; date: string } {
  const parts = value.split(',');
  if (parts.length >= 2) {
    return { place: parts[0].trim(), date: parts.slice(1).join(',').trim() };
  }
  return { place: '', date: value.trim() };
}

export function SettingsView({
  themeMode,
  onSetTheme,
  autoNextSurah,
  onToggleAutoNext,
  cloudAuth,
  syncing,
  syncStatus,
  onGoogleCredential,
  onSyncNow,
  onLogout,
  murottalStats,
  tasbih,
  customDzikirCount,
  globalStats,
  isAdmin,
  onOpenAdmin,
  memorialConfig,
  onRefreshGlobalStats,
  onReopenCover,
}: SettingsViewProps) {
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [dateTick, setDateTick] = useState(() => new Date().toDateString());
  const [gsiStatus, setGsiStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [gsiRetryTick, setGsiRetryTick] = useState(0);
  const [downloadingLogo, setDownloadingLogo] = useState<number | null>(null);
  const [logoNotice, setLogoNotice] = useState('');

  const handleDownloadLogoPng = async (size: number) => {
    setDownloadingLogo(size);
    setLogoNotice('');
    try {
      const resp = await fetch('/favicon.svg');
      if (!resp.ok) throw new Error('Gagal memuat logo');
      const svgText = await resp.text();
      const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(svgBlob);
      try {
        await new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.onerror = () => reject(new Error('Gagal merender logo'));
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas tidak tersedia'));
              return;
            }
            ctx.drawImage(img, 0, 0, size, size);
            canvas.toBlob((pngBlob) => {
              if (!pngBlob) {
                reject(new Error('Gagal membuat file PNG'));
                return;
              }
              const pngUrl = URL.createObjectURL(pngBlob);
              const a = document.createElement('a');
              a.href = pngUrl;
              a.download = `logo-lenteraayat-${size}px.png`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
              resolve();
            }, 'image/png');
          };
          img.src = blobUrl;
        });
        setLogoNotice(`Logo PNG ${size}×${size}px berhasil diunduh.`);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch {
      setLogoNotice('Gagal mengunduh logo PNG. Silakan coba lagi.');
    } finally {
      setDownloadingLogo(null);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = new Date().toDateString();
      setDateTick((prev) => (prev === next ? prev : next));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const memorial = useMemo(() => getMemorialStats(new Date()), [dateTick]);
  const mem: AppMemorialConfig = {
    badge: memorialConfig?.badge || MEMORIAL_INFO.badge,
    arabicFull: memorialConfig?.arabicFull || MEMORIAL_INFO.arabicFull,
    heading: memorialConfig?.heading || MEMORIAL_INFO.heading,
    name: memorialConfig?.name || MEMORIAL_INFO.name,
    birth: memorialConfig?.birth || MEMORIAL_INFO.birth,
    death: memorialConfig?.death || MEMORIAL_INFO.death,
    prayer: memorialConfig?.prayer || MEMORIAL_INFO.prayer,
    fatihah: memorialConfig?.fatihah || MEMORIAL_INFO.fatihah,
  };
  const birthInfo = splitPlaceDate(mem.birth);
  const deathInfo = splitPlaceDate(mem.death);

  useEffect(() => {
    if (cloudAuth.user || !googleBtnRef.current) return;
    let cancelled = false;
    let attempts = 0;
    let timerId: number | undefined;
    const maxAttempts = 24;

    setGsiStatus('loading');

    const tryInitGoogle = () => {
      if (cancelled || !googleBtnRef.current) return;
      const gsi = window.google?.accounts?.id;
      if (gsi) {
        try {
          gsi.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (response) => {
              if (response.credential) {
                onGoogleCredential(response.credential);
              }
            },
            auto_select: false,
          });
          googleBtnRef.current.innerHTML = '';
          gsi.renderButton(googleBtnRef.current, {
            theme: themeMode === 'theme-night' ? 'filled_black' : 'outline',
            size: 'medium',
            shape: 'pill',
            text: 'signin_with',
            locale: 'id',
          });
          setGsiStatus('ready');
        } catch {
          setGsiStatus('unavailable');
        }
        return;
      }

      attempts += 1;
      if (attempts >= maxAttempts) {
        setGsiStatus('unavailable');
        return;
      }
      timerId = window.setTimeout(tryInitGoogle, 500);
    };

    tryInitGoogle();
    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [cloudAuth.user, themeMode, onGoogleCredential, gsiRetryTick]);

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
                { id: 'default' as ThemeMode, label: 'Glass Neu', Icon: Sparkles },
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

        {/* Google Login + Cloud Sync */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--primary-ink)]" />
              <h2 className="text-[14px] font-bold text-[var(--ink)]">
                Akun Google &amp; Sinkronisasi Cloud
              </h2>
            </div>
            <span className="text-[11px] font-bold text-[var(--ink-muted)]">
              {cloudAuth.user ? 'Terhubung' : 'Mode Tamu'}
            </span>
          </div>

          {cloudAuth.user ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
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
              <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                {syncStatus || 'Seluruh data bacaan, penanda, khatam, tasbih, murottal, dzikir, dan preferensi tersinkronisasi otomatis ke server cloud.'}
              </p>
              {isAdmin && onOpenAdmin && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <span className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                    Akun Anda memiliki akses pengelola aplikasi.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-goldLight px-3.5 py-1.5 text-xs font-bold cursor-pointer transition shrink-0"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Admin Panel
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[12px] text-[var(--ink-muted)] leading-relaxed">
                Masuk dengan akun Google untuk menyinkronkan data bacaan, penanda, khatam, tasbih, murottal, dzikir kustom, dan pengaturan secara otomatis di berbagai perangkat.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 min-h-[40px]">
                <div ref={googleBtnRef} className="min-h-[38px]" />
                {gsiStatus === 'loading' && (
                  <span className="text-[11.5px] text-[var(--ink-muted)]">
                    Memuat tombol Google...
                  </span>
                )}
                {gsiStatus === 'unavailable' && (
                  <button
                    type="button"
                    onClick={() => setGsiRetryTick((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer hover:border-[var(--primary)]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Muat Ulang Tombol Google
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Weekly Murottal & Dzikir Chart (Recharts) */}
        <WeeklyStatsChart
          murottalStats={murottalStats}
          tasbih={tasbih}
          themeMode={themeMode}
        />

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
              'linear-gradient(155deg, #165242 0%, #124638 52%, #0b3228 100%)',
            border: '1.5px solid rgba(217, 158, 50, 0.45)',
            boxShadow:
              '0 16px 36px rgba(11, 50, 40, 0.24), inset 0 1px 0 rgba(243, 208, 130, 0.16)',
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
              {mem.badge}
            </p>

            <p
              dir="rtl"
              className="font-arabic text-[22px] sm:text-[25px] leading-[1.8] text-[#f3e5ab] mb-3"
            >
              {mem.arabicFull}
            </p>

            <p className="font-amiri text-[16px] sm:text-[18px] text-[#e2c275] leading-tight">
              {mem.heading}
            </p>
            <h3
              className="text-[22px] sm:text-[25px] font-bold text-[#fdfbf6] tracking-tight whitespace-nowrap mt-0.5 mb-5"
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                textShadow: '0 2px 12px rgba(217, 158, 50, 0.28)',
              }}
            >
              {mem.name}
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
                {birthInfo.place && (
                  <span className="block text-[11.5px] font-semibold text-slate-300 leading-tight">
                    {birthInfo.place}
                  </span>
                )}
                <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                  {birthInfo.date}
                </span>
              </div>
              <div
                className="px-3 py-3 text-center"
                style={{ borderLeft: '1px solid rgba(212, 175, 55, 0.25)' }}
              >
                <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                  Wafat
                </span>
                {deathInfo.place && (
                  <span className="block text-[11.5px] font-semibold text-slate-300 leading-tight">
                    {deathInfo.place}
                  </span>
                )}
                <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                  {deathInfo.date}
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
              &ldquo;{mem.prayer}&rdquo;
            </p>
            <p className="mt-3.5 text-[11.5px] font-bold text-[#fde68a]">
              {mem.fatihah}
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

        {/* Download Brand Logo (PNG / SVG) */}
        <section
          className="rounded-3xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo className="w-14 h-14 rounded-2xl shadow-md" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--primary-ink)]">
                Unduh Logo LenteraAyat
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Simpan ikon resmi lentera &amp; ayat dalam format PNG tajam (latar sudut transparan) atau SVG asli.
              </p>
              {logoNotice && (
                <p className="text-[11px] font-semibold text-[var(--primary-ink)] mt-1">
                  {logoNotice}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloadingLogo !== null}
              onClick={() => handleDownloadLogoPng(512)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-teal-300/60 px-3.5 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer disabled:opacity-60 transition"
            >
              <Download className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
              {downloadingLogo === 512 ? 'Menyiapkan...' : 'PNG 512px'}
            </button>
            <button
              type="button"
              disabled={downloadingLogo !== null}
              onClick={() => handleDownloadLogoPng(1024)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingLogo === 1024 ? 'Menyiapkan...' : 'PNG 1024px'}
            </button>
            <a
              href="/favicon.svg"
              download="logo-lenteraayat.svg"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-teal-300/60 px-3 py-2 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] transition"
            >
              SVG
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
