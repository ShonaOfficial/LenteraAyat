import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  CircleDot,
  Clock,
  Headphones,
  LogIn,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import type {
  AppLevelingConfig,
  MurottalStats,
  QuestCategory,
  QuestDefinition,
  TabId,
  TasbihState,
  UserQuestState,
} from '../types';
import {
  computeLevelProgress,
  computeQuestMetrics,
  formatQuestCountdown,
  formatQuestUnitValue,
  getNextDailyResetMs,
  getNextWeeklyResetMs,
  getQuestCurrentValue,
  isQuestClaimed,
  QUEST_DEFINITIONS,
} from '../utils/quests';

interface QuestViewProps {
  questState: UserQuestState;
  levelingConfig: AppLevelingConfig;
  tasbih: TasbihState;
  murottalStats: MurottalStats;
  isLoggedIn: boolean;
  onClaimQuest: (questId: string) => void;
  onClaimAll: () => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenProfile?: () => void;
  onRequireLogin: () => void;
  onBack: () => void;
}

type QuestFilter = 'all' | 'daily' | 'weekly';

const CATEGORY_META: Record<
  QuestCategory,
  { label: string; tileClass: string; Icon: typeof LogIn }
> = {
  login: {
    label: 'Login',
    tileClass: 'la-tile-amber',
    Icon: LogIn,
  },
  dzikir: {
    label: 'Dzikir',
    tileClass: 'la-tile-teal',
    Icon: CircleDot,
  },
  murottal: {
    label: 'Murottal',
    tileClass: 'la-tile-steel',
    Icon: Headphones,
  },
};

export function QuestView({
  questState,
  levelingConfig,
  tasbih,
  murottalStats,
  isLoggedIn,
  onClaimQuest,
  onClaimAll,
  onNavigateTab,
  onOpenProfile,
  onRequireLogin,
  onBack,
}: QuestViewProps) {
  const [filter, setFilter] = useState<QuestFilter>('all');
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const nowDate = useMemo(() => new Date(nowTick), [nowTick]);
  const levelInfo = useMemo(
    () => computeLevelProgress(questState.totalXp, levelingConfig),
    [questState.totalXp, levelingConfig]
  );
  const metrics = useMemo(
    () => computeQuestMetrics(questState, tasbih, murottalStats, nowDate),
    [questState, tasbih, murottalStats, nowDate]
  );

  const enrichedQuests = useMemo(
    () =>
      QUEST_DEFINITIONS.map((def) => {
        const current = getQuestCurrentValue(def, metrics);
        const claimed = isQuestClaimed(def, questState, metrics);
        const completed = current >= def.target;
        const pct = Math.max(0, Math.min(100, Math.round((current / Math.max(1, def.target)) * 100)));
        return { def, current, claimed, completed, pct };
      }),
    [metrics, questState]
  );

  const claimable = useMemo(
    () => enrichedQuests.filter((q) => q.completed && !q.claimed),
    [enrichedQuests]
  );
  const claimableXp = useMemo(
    () => claimable.reduce((sum, q) => sum + q.def.rewardXp, 0),
    [claimable]
  );

  const dailyQuests = useMemo(
    () => enrichedQuests.filter((q) => q.def.period === 'daily'),
    [enrichedQuests]
  );
  const weeklyQuests = useMemo(
    () => enrichedQuests.filter((q) => q.def.period === 'weekly'),
    [enrichedQuests]
  );

  const dailyResetText = useMemo(
    () => formatQuestCountdown(getNextDailyResetMs(nowDate)),
    [nowDate]
  );
  const weeklyResetText = useMemo(
    () => formatQuestCountdown(getNextWeeklyResetMs(nowDate)),
    [nowDate]
  );

  const handleGoAction = (def: QuestDefinition) => {
    if (def.category === 'dzikir') onNavigateTab('tasbih');
    else if (def.category === 'murottal') onNavigateTab('quran');
    else if (!isLoggedIn) onRequireLogin();
  };

  const renderQuestCard = (row: (typeof enrichedQuests)[number]) => {
    const { def, current, claimed, completed, pct } = row;
    const cat = CATEGORY_META[def.category];
    const Icon = cat.Icon;
    const clampedCurrent = Math.min(current, def.target);
    const canClaim = completed && !claimed;

    return (
      <article
        key={def.id}
        className={`glass-panel rounded-2xl p-4 border transition ${
          canClaim
            ? 'border-amber-400/65 shadow-[0_8px_24px_rgba(217,119,6,0.16)]'
            : claimed
              ? 'border-emerald-500/35 opacity-90'
              : 'border-[var(--border-subtle)]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className={`la-icon-tile ${cat.tileClass} w-11 h-11 rounded-2xl flex items-center justify-center shrink-0`}>
            <Icon className="w-5 h-5" strokeWidth={2.2} />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-sm font-extrabold text-[var(--ink)] leading-snug">
                    {def.title}
                  </h3>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--surface-soft)] text-[var(--ink-muted)] border border-[var(--border-subtle)]">
                    {cat.label}
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                  {def.desc}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-amber-400/18 text-amber-700 dark:text-amber-300 border border-amber-400/40 shrink-0 tabular-nums">
                <Sparkles className="w-3 h-3" />+{def.rewardXp} XP
              </span>
            </div>

            {/* Progress bar */}
            <div className="space-y-1">
              <div className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    claimed
                      ? 'bg-emerald-500'
                      : canClaim
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400'
                        : 'bg-gradient-to-r from-[var(--primary)] to-amber-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="font-bold text-[var(--ink-muted)] tabular-nums">
                  {formatQuestUnitValue(clampedCurrent, def.unit)} /{' '}
                  {formatQuestUnitValue(def.target, def.unit)}
                </span>
                <span className="font-extrabold text-[var(--primary-ink)] tabular-nums">
                  {pct}%
                </span>
              </div>
            </div>

            {/* Action button */}
            <div className="flex items-center justify-end pt-0.5">
              {claimed ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300 bg-emerald-500/12 border border-emerald-500/30 px-3 py-1.5 rounded-xl">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Terklaim
                </span>
              ) : canClaim ? (
                <button
                  type="button"
                  onClick={() => onClaimQuest(def.id)}
                  className="btn-gold-neu inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer active:scale-[0.97] transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Klaim +{def.rewardXp} XP
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleGoAction(def)}
                  className="la-soft-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-[var(--ink)] hover:text-[var(--primary-ink)] cursor-pointer transition"
                >
                  {def.category === 'dzikir'
                    ? 'Buka Tasbih'
                    : def.category === 'murottal'
                      ? 'Putar Murottal'
                      : isLoggedIn
                        ? 'Sedang Aktif'
                        : 'Masuk Akun'}
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 pb-28">
      <div className="max-w-3xl mx-auto space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="la-soft-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali
        </button>

        {isLoggedIn && onOpenProfile && (
          <button
            type="button"
            onClick={onOpenProfile}
            className="la-soft-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
            Lihat di Profil
          </button>
        )}
      </div>

      {/* Hero Level & XP Card */}
      <section className="glass-panel rounded-[28px] border border-amber-400/40 p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            background:
              'radial-gradient(circle at top right, rgba(245, 185, 81, 0.28), transparent 55%), radial-gradient(circle at bottom left, rgba(16, 185, 129, 0.18), transparent 50%)',
          }}
        />
        <div className="relative space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl flex flex-col items-center justify-center shrink-0 border-2 border-amber-300/75 shadow-lg"
                style={{
                  background: 'linear-gradient(145deg, #d97706 0%, #f59e0b 48%, #b45309 100%)',
                  color: '#fffbeb',
                }}
              >
                <span className="text-[9.5px] font-extrabold uppercase tracking-wider opacity-90 leading-none">
                  Level
                </span>
                <span className="text-2xl sm:text-3xl font-black leading-none mt-0.5 tabular-nums">
                  {levelInfo.level}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                  <Trophy className="w-3.5 h-3.5" />
                  {levelInfo.title}
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--ink)] tracking-tight mt-0.5">
                  Quest &amp; Level Ibadah
                </h1>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Batas saat ini: Level 1 – Level {levelInfo.maxLevel} · Total{' '}
                  <strong className="text-[var(--ink)] tabular-nums">
                    {levelInfo.totalXp.toLocaleString('id-ID')} XP
                  </strong>
                </p>
              </div>
            </div>

            {claimable.length > 0 && (
              <button
                type="button"
                onClick={onClaimAll}
                className="btn-gold-neu inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer active:scale-[0.98] shrink-0 shadow-lg"
              >
                <Award className="w-4 h-4" />
                Klaim Semua ({claimable.length}) · +{claimableXp} XP
              </button>
            )}
          </div>

          {/* XP Progress Bar */}
          <div className="space-y-1.5">
            <div className="h-3.5 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden p-0.5 border border-[var(--border-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-700 bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400"
                style={{ width: `${Math.max(2, levelInfo.progressPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--ink)] tabular-nums">
                {levelInfo.isMaxLevel
                  ? 'Level Maksimal Tercapai!'
                  : `${levelInfo.currentLevelXp.toLocaleString('id-ID')} / ${levelInfo.nextLevelXp.toLocaleString('id-ID')} XP`}
              </span>
              <span className="font-semibold text-[var(--ink-muted)] tabular-nums">
                {levelInfo.isMaxLevel
                  ? `Lv. ${levelInfo.maxLevel}`
                  : `${(levelInfo.nextLevelXp - levelInfo.currentLevelXp).toLocaleString('id-ID')} XP menuju Lv. ${levelInfo.level + 1}`}
              </span>
            </div>
          </div>

          {/* Compact stats strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Dzikir Hari Ini
              </p>
              <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {metrics.todayDzikir.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Murottal Hari Ini
              </p>
              <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {formatQuestUnitValue(metrics.todayMurottalSec, 'seconds')}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Login Minggu Ini
              </p>
              <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {metrics.weekLoginDays} / 7 hari
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border-subtle)] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Siap Diklaim
              </p>
              <p className="text-base font-extrabold text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">
                {claimable.length} Quest
              </p>
            </div>
          </div>
        </div>
      </section>

      {!isLoggedIn && (
        <div className="glass-panel rounded-2xl border border-amber-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-[var(--ink-muted)] leading-relaxed">
            Masuk dengan akun Google agar Level &amp; XP Anda tersimpan di cloud dan tampil di profil.
          </span>
          <button
            type="button"
            onClick={onRequireLogin}
            className="btn-gold-neu px-3.5 py-1.5 rounded-xl font-bold cursor-pointer shrink-0"
          >
            Masuk Akun
          </button>
        </div>
      )}

      {!levelingConfig.enabled && (
        <div className="glass-panel rounded-2xl border border-rose-400/35 px-4 py-3 text-xs text-[var(--ink-muted)]">
          Sistem Quest &amp; Level sedang dinonaktifkan sementara oleh Admin.
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {(
          [
            { id: 'all', label: `Semua (${enrichedQuests.length})` },
            { id: 'daily', label: `Harian (${dailyQuests.length})` },
            { id: 'weekly', label: `Mingguan (${weeklyQuests.length})` },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition border ${
                active
                  ? 'bg-[var(--primary)] text-white border-[var(--primary)] shadow-sm'
                  : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Daily Quests */}
      {(filter === 'all' || filter === 'daily') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-base font-extrabold text-[var(--ink)]">
              Quest Harian
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
              <Clock className="w-3.5 h-3.5" />
              Reset 00:00 ({dailyResetText})
            </span>
          </div>
          <div className="space-y-2.5">{dailyQuests.map(renderQuestCard)}</div>
        </section>
      )}

      {/* Weekly Quests */}
      {(filter === 'all' || filter === 'weekly') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-base font-extrabold text-[var(--ink)]">
              Quest Mingguan
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
              <Clock className="w-3.5 h-3.5" />
              Reset Senin 00:00 ({weeklyResetText})
            </span>
          </div>
          <div className="space-y-2.5">{weeklyQuests.map(renderQuestCard)}</div>
        </section>
      )}
      </div>
    </div>
  );
}
