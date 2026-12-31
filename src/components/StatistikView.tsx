import { BookOpen, CheckCircle2, Flame, Minus, Plus, RefreshCw, Target } from 'lucide-react';
import { WeeklyStatsChart } from './WeeklyStatsChart';
import type {
  GlobalStats,
  KhatamState,
  MurottalStats,
  TasbihState,
  ThemeMode,
} from '../types';
import {
  formatDurationCompact,
  formatDurationLong,
  getTodayDateKey,
  getTodayDzikirCount,
  sumMurottalDays,
} from '../utils/helpers';

const TOTAL_QURAN_AYAT = 6236;

interface StatistikViewProps {
  themeMode: ThemeMode;
  murottalStats: MurottalStats;
  tasbih: TasbihState;
  khatam: KhatamState;
  customDzikirCount: number;
  globalStats: GlobalStats;
  onRefreshGlobalStats: () => void;
  onUpdateDailyTarget: (nextTarget: number) => void;
  onToggleJuzComplete: (juz: number) => void;
  onOpenQuran: () => void;
}

export function StatistikView({
  themeMode,
  murottalStats,
  tasbih,
  khatam,
  customDzikirCount,
  globalStats,
  onRefreshGlobalStats,
  onUpdateDailyTarget,
  onToggleJuzComplete,
  onOpenQuran,
}: StatistikViewProps) {
  const todayKey = getTodayDateKey();
  const todayAyat = khatam.todayDate === todayKey ? khatam.todayCount : 0;
  const dailyTarget = Math.max(1, khatam.dailyTarget || 20);
  const dailyPct = Math.min(100, Math.round((todayAyat / dailyTarget) * 100));

  const readAyatTotal = Object.values(khatam.readAyatKeys || {}).filter(Boolean).length;
  const quranPct = Math.min(100, Math.round((readAyatTotal / TOTAL_QURAN_AYAT) * 1000) / 10);

  const completedJuzCount = Array.from({ length: 30 }, (_, idx) => idx + 1).filter((j) =>
    Boolean(khatam.completedJuz?.[j])
  ).length;

  const todaySec = Number(murottalStats.dailySec?.[todayKey] || 0);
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
      <div className="max-w-[900px] mx-auto space-y-5 pb-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--ink)]">
              Statistik &amp; Khatam
            </h1>
            <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
              Pantau progres bacaan Al-Qur&apos;an, murottal, dan dzikir harian Anda
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshGlobalStats}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
              Segarkan
            </button>
            <button
              type="button"
              onClick={onOpenQuran}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white px-3.5 py-2 text-xs font-bold hover:opacity-95 cursor-pointer transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Buka Mushaf
            </button>
          </div>
        </div>

        {/* Progres Khatam Al-Qur'an */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-4"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-400/25 text-[var(--primary-ink)] flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-[15px] font-bold text-[var(--ink)] leading-tight">
                  Progres Khatam Al-Qur&apos;an
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Target harian, konsistensi streak, dan daftar 30 Juz selesai
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mr-1">
                Target / hari:
              </span>
              <button
                type="button"
                aria-label="Kurangi target harian"
                onClick={() => onUpdateDailyTarget(Math.max(5, dailyTarget - 5))}
                className="w-6 h-6 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="text-xs font-extrabold text-[var(--ink)] tabular-nums w-8 text-center">
                {dailyTarget}
              </span>
              <button
                type="button"
                aria-label="Tambah target harian"
                onClick={() => onUpdateDailyTarget(Math.min(500, dailyTarget + 5))}
                className="w-6 h-6 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* 3 Khatam KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-muted)]">
                <span>Bacaan Hari Ini</span>
                <span className="font-bold text-[var(--primary-ink)] tabular-nums">
                  {dailyPct}%
                </span>
              </div>
              <p className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums mt-1">
                {todayAyat}{' '}
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  / {dailyTarget} ayat
                </span>
              </p>
              <div className="h-2 rounded-full la-progress-track overflow-hidden mt-2">
                <div
                  className="h-full rounded-full la-progress-fill transition-all duration-300"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                <Flame className="w-3.5 h-3.5 la-amber-text" />
                <span>Streak Konsistensi</span>
              </div>
              <p className="text-[20px] font-extrabold la-amber-text tabular-nums mt-1">
                {khatam.streak || 0}{' '}
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  hari berturut
                </span>
              </p>
              <p className="text-[10.5px] text-[var(--ink-muted)] mt-1.5">
                {khatam.streak > 0
                  ? 'Pertahankan bacaan harian Anda.'
                  : 'Tandai ayat dibaca di Mushaf untuk memulai streak.'}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-muted)]">
                <span>Total Ayat Tercatat</span>
                <span className="font-bold text-[var(--primary-ink)] tabular-nums">
                  {quranPct}%
                </span>
              </div>
              <p className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums mt-1">
                {readAyatTotal.toLocaleString('id-ID')}{' '}
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  / {TOTAL_QURAN_AYAT.toLocaleString('id-ID')}
                </span>
              </p>
              <div className="h-2 rounded-full la-progress-track overflow-hidden mt-2">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${quranPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 30 Juz Grid */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-[var(--ink)]">
                Centang Juz Selesai
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary-ink)] tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {completedJuzCount} / 30 Juz ({Math.round((completedJuzCount / 30) * 100)}%)
              </span>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
              {Array.from({ length: 30 }, (_, idx) => {
                const juz = idx + 1;
                const done = Boolean(khatam.completedJuz?.[juz]);
                return (
                  <button
                    key={juz}
                    type="button"
                    onClick={() => onToggleJuzComplete(juz)}
                    title={done ? `Juz ${juz} selesai — ketuk untuk batalkan` : `Tandai Juz ${juz} selesai`}
                    className={`h-9 rounded-xl border text-[11.5px] font-bold tabular-nums transition cursor-pointer ${
                      done
                        ? 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white border-teal-300/50 shadow-sm'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {juz}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Weekly Murottal & Dzikir Chart (Recharts) */}
        <WeeklyStatsChart
          murottalStats={murottalStats}
          tasbih={tasbih}
          themeMode={themeMode}
        />

        {/* Murottal Listening Summary */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Statistik Mendengarkan Murottal
          </h2>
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

        {/* Dzikir & Doa Summary */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Statistik Dzikir &amp; Doa
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Dzikir Hari Ini
              </p>
              <p className="text-[20px] font-extrabold text-[var(--primary-ink)] tabular-nums mt-0.5">
                {getTodayDzikirCount(tasbih).toLocaleString('id-ID')}
              </p>
              <p className="text-[9.5px] text-[var(--ink-muted)] mt-0.5">
                Reset setiap 00.00
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Total Dzikir
              </p>
              <p className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {tasbih.lifetimeTotal.toLocaleString('id-ID')}
              </p>
              <p className="text-[9.5px] text-[var(--ink-muted)] mt-0.5">
                Akumulasi pribadi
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
      </div>
    </div>
  );
}
