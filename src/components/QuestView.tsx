import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Clock,
  Headphones,
  Heart,
  Lock,
  LogIn,
  MessageCircle,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import type {
  AppLevelingConfig,
  MurottalStats,
  QuestCategory,
  QuestDefinition,
  SurahSummary,
  TabId,
  TasbihState,
  UserQuestState,
} from '../types';
import { getLevelFrameStyle, LEVEL_FRAME_SHOWCASE_LEVELS } from '../utils/levelFrames';
import {
  computeLevelProgress,
  computeQuestMetrics,
  formatQuestCountdown,
  formatQuestScheduleLabel,
  formatQuestStartTimeLabel,
  formatQuestUnitValue,
  getActiveQuests,
  getClosestIncompleteSurah,
  getNextDailyResetMs,
  getNextWeeklyResetMs,
  getQuestCurrentValue,
  getQuestMissingAyatNumbers,
  getQuestUnlockMs,
  getVerifiedFullSurahNumbers,
  isQuestClaimed,
  isQuestTimeLocked,
} from '../utils/quests';
import { LevelAvatarFrame } from './LevelAvatarFrame';

interface QuestViewProps {
  questState: UserQuestState;
  levelingConfig: AppLevelingConfig;
  tasbih: TasbihState;
  murottalStats: MurottalStats;
  surahList?: SurahSummary[];
  isLoggedIn: boolean;
  onClaimQuest: (questId: string) => void;
  onClaimAll: () => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenSurah?: (surahNo: number, ayatNo?: number) => void;
  onOpenDzikirPreset?: (presetId: string) => void;
  onOpenDoa?: (doaId: string) => void;
  onOpenDzikirItem?: (dzikirId: string) => void;
  onOpenProfile?: () => void;
  onRequireLogin: () => void;
  onBack: () => void;
}

type QuestFilter = 'all' | 'daily' | 'weekly' | 'custom';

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
  dzikir_item: {
    label: 'Dzikir Pilihan',
    tileClass: 'la-tile-teal',
    Icon: CircleDot,
  },
  murottal: {
    label: 'Murottal',
    tileClass: 'la-tile-steel',
    Icon: Headphones,
  },
  surah: {
    label: 'Surah / Ayat',
    tileClass: 'la-tile-quran',
    Icon: BookOpen,
  },
  ruqyah: {
    label: 'Ruqyah',
    tileClass: 'la-tile-plum',
    Icon: ShieldCheck,
  },
  like: {
    label: 'Like',
    tileClass: 'la-tile-rose',
    Icon: Heart,
  },
  comment: {
    label: 'Komentar',
    tileClass: 'la-tile-steel',
    Icon: MessageCircle,
  },
  share: {
    label: 'Berbagi',
    tileClass: 'la-tile-caramel',
    Icon: Share2,
  },
};

export function QuestView({
  questState,
  levelingConfig,
  tasbih,
  murottalStats,
  surahList,
  isLoggedIn,
  onClaimQuest,
  onClaimAll,
  onNavigateTab,
  onOpenSurah,
  onOpenDzikirPreset,
  onOpenDoa,
  onOpenDzikirItem,
  onOpenProfile,
  onRequireLogin,
  onBack,
}: QuestViewProps) {
  const [filter, setFilter] = useState<QuestFilter>('all');
  const [showFrameGallery, setShowFrameGallery] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const nowDate = useMemo(() => new Date(nowTick), [nowTick]);
  const todayLabel = useMemo(
    () =>
      nowDate.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      }),
    [nowDate]
  );

  const levelInfo = useMemo(
    () => computeLevelProgress(questState.totalXp, levelingConfig),
    [questState.totalXp, levelingConfig]
  );
  const metrics = useMemo(
    () => computeQuestMetrics(questState, tasbih, murottalStats, nowDate),
    [questState, tasbih, murottalStats, nowDate]
  );

  const activeDefs = useMemo(
    () => getActiveQuests(levelingConfig, nowDate),
    [levelingConfig, nowDate]
  );

  const surahNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of surahList || []) {
      map.set(s.nomor, s.namaLatin);
    }
    return map;
  }, [surahList]);

  const enrichedQuests = useMemo(
    () =>
      activeDefs.map((def) => {
        const current = getQuestCurrentValue(def, metrics);
        const claimed = isQuestClaimed(def, questState, metrics);
        const locked = !claimed && isQuestTimeLocked(def, nowDate);
        const unlockMs = locked ? getQuestUnlockMs(def, nowDate) : 0;
        const completed = current >= def.target;
        const pct = Math.max(0, Math.min(100, Math.round((current / Math.max(1, def.target)) * 100)));
        const missingAyat = getQuestMissingAyatNumbers(def, metrics);
        const isAnyFullSurah = Boolean(def.requireFullSurah && !def.targetSurah);
        const verifiedSurahNos = isAnyFullSurah
          ? getVerifiedFullSurahNumbers(metrics, def.period)
          : [];
        const closestSurah =
          isAnyFullSurah && !completed
            ? getClosestIncompleteSurah(metrics, def.period)
            : null;
        return {
          def,
          current,
          claimed,
          locked,
          unlockMs,
          completed,
          pct,
          missingAyat,
          isAnyFullSurah,
          verifiedSurahNos,
          closestSurah,
        };
      }),
    [activeDefs, metrics, questState, nowDate]
  );

  const todayCheatFlags = questState.dailyCheatFlags?.[metrics.todayKey];
  const todayCheatCount =
    (todayCheatFlags?.seeks || 0) +
    (todayCheatFlags?.speedHacks || 0) +
    (todayCheatFlags?.mutedBlocks || 0);

  const claimable = useMemo(
    () => enrichedQuests.filter((q) => q.completed && !q.claimed && !q.locked),
    [enrichedQuests]
  );
  const claimableXp = useMemo(
    () => claimable.reduce((sum, q) => sum + q.def.rewardXp, 0),
    [claimable]
  );

  const customQuests = useMemo(
    () => enrichedQuests.filter((q) => q.def.isCustom),
    [enrichedQuests]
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
    if (def.category === 'surah' && def.targetSurah && onOpenSurah) {
      onOpenSurah(def.targetSurah, def.targetAyatFrom || 1);
      return;
    }
    if (def.category === 'ruqyah') {
      onNavigateTab('ruqyah');
      return;
    }
    if (def.category === 'dzikir_item' && def.targetDzikirId && onOpenDzikirPreset) {
      onOpenDzikirPreset(def.targetDzikirId);
      return;
    }
    if (def.category === 'dzikir' || def.category === 'dzikir_item') {
      onNavigateTab('tasbih');
    } else if (def.category === 'murottal' || def.category === 'surah') {
      onNavigateTab('quran');
    } else if (def.category === 'like' || def.category === 'comment') {
      onNavigateTab('doa');
    } else if (def.category === 'share') {
      if (def.targetShareKind === 'surah' && def.targetSurah && onOpenSurah) {
        onOpenSurah(def.targetSurah, def.targetAyatFrom || 1);
      } else if (def.targetShareKind === 'doa' && def.targetItemId && onOpenDoa) {
        onOpenDoa(def.targetItemId);
      } else if (def.targetShareKind === 'dzikir' && def.targetItemId) {
        if (onOpenDzikirItem) onOpenDzikirItem(def.targetItemId);
        else if (onOpenDzikirPreset) onOpenDzikirPreset(def.targetItemId);
        else onNavigateTab('dzikir');
      } else if (def.targetShareKind === 'doa') {
        onNavigateTab('doa');
      } else if (def.targetShareKind === 'dzikir') {
        onNavigateTab('dzikir');
      } else {
        onNavigateTab('home');
      }
    } else if (!isLoggedIn) {
      onRequireLogin();
    }
  };

  const getActionLabel = (def: QuestDefinition) => {
    if (def.category === 'surah') return def.targetSurah ? 'Buka Surah' : 'Putar Murottal';
    if (def.category === 'ruqyah') return 'Buka Ruqyah';
    if (def.category === 'dzikir' || def.category === 'dzikir_item') return 'Buka Tasbih';
    if (def.category === 'murottal') return 'Putar Murottal';
    if (def.category === 'like') return 'Buka Doa & Kiriman';
    if (def.category === 'comment') return 'Tulis Komentar';
    if (def.category === 'share') {
      if (def.targetShareKind === 'surah') return def.targetSurah ? 'Bagikan Ayat' : 'Bagikan Kebaikan';
      if (def.targetShareKind === 'doa') return 'Bagikan Doa';
      if (def.targetShareKind === 'dzikir') return 'Bagikan Dzikir';
      return 'Bagikan Ayat';
    }
    return isLoggedIn ? 'Sedang Aktif' : 'Masuk Akun';
  };

  const renderQuestCard = (row: (typeof enrichedQuests)[number]) => {
    const {
      def,
      current,
      claimed,
      locked,
      unlockMs,
      completed,
      pct,
      missingAyat,
      isAnyFullSurah,
      verifiedSurahNos,
      closestSurah,
    } = row;
    const cat = CATEGORY_META[def.category] || CATEGORY_META.murottal;
    const Icon = cat.Icon;
    const clampedCurrent = Math.min(current, def.target);
    const canClaim = completed && !claimed && !locked;
    const scheduleText = def.isCustom || def.autoSchedule ? formatQuestScheduleLabel(def) : '';
    const startTimeLabel = formatQuestStartTimeLabel(def.startTime);
    const unlockCountdown = locked && unlockMs > 0 ? formatQuestCountdown(unlockMs) : '';
    const hasMissingAyat =
      Boolean(def.requireFullSurah) &&
      !isAnyFullSurah &&
      !completed &&
      !claimed &&
      current > 0 &&
      missingAyat.length > 0;
    const firstMissingAyat = hasMissingAyat ? missingAyat[0] : undefined;
    const unitLabel = def.requireFullSurah ? (isAnyFullSurah ? ' surah' : ' ayat') : '';
    const formatSurahLabel = (no: number) => surahNameMap.get(no) || `Surah ${no}`;

    return (
      <article
        key={def.id}
        className={`glass-panel rounded-2xl p-4 border transition flex flex-col justify-between gap-3 ${
          locked
            ? 'border-dashed border-amber-400/45 bg-[var(--surface)]/80'
            : canClaim
              ? 'border-amber-400/65 shadow-[0_8px_24px_rgba(217,119,6,0.16)]'
              : claimed
                ? 'border-emerald-500/35 opacity-90'
                : 'border-[var(--border-subtle)]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="relative shrink-0">
            <div
              className={`la-icon-tile ${cat.tileClass} w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center ${
                locked ? 'grayscale-[40%] opacity-60' : ''
              }`}
            >
              {locked ? (
                <Lock className="w-5 h-5" strokeWidth={2.3} />
              ) : (
                <Icon className="w-5 h-5" strokeWidth={2.2} />
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className={`text-sm font-extrabold leading-snug ${locked ? 'text-[var(--ink)]/85' : 'text-[var(--ink)]'}`}>
                {def.title}
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                +{def.rewardXp} XP
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] font-semibold text-[var(--ink-muted)]">
              <span>{cat.label}</span>
              {def.targetLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--primary-ink)]">{def.targetLabel}</span>
                </>
              )}
              {scheduleText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="w-3 h-3" />
                    {scheduleText}
                  </span>
                </>
              )}
              {startTimeLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      locked ? 'text-amber-700 dark:text-amber-300 font-bold' : ''
                    }`}
                  >
                    {locked ? <Lock className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {locked ? `Tersedia pukul ${startTimeLabel}` : `Mulai ${startTimeLabel}`}
                  </span>
                </>
              )}
              {def.requireFullSurah && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300 font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    Anti-Curang
                  </span>
                </>
              )}
            </div>

            <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
              {locked
                ? `Quest ini baru bisa dimulai pukul ${startTimeLabel}. ${
                    unlockCountdown ? `Terbuka dalam ${unlockCountdown}.` : 'Tunggu hingga waktunya tiba.'
                  }`
                : def.desc}
            </p>
            {hasMissingAyat && (
              <p className="text-[10.5px] font-semibold text-amber-800 dark:text-amber-300 leading-snug">
                Ayat belum terverifikasi: {missingAyat.slice(0, 6).join(', ')}
                {missingAyat.length > 6 ? `, +${missingAyat.length - 6} lainnya` : ''}
              </p>
            )}
            {isAnyFullSurah && verifiedSurahNos.length > 0 && (
              <p className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 leading-snug">
                Terverifikasi penuh: {verifiedSurahNos.slice(0, 4).map(formatSurahLabel).join(', ')}
                {verifiedSurahNos.length > 4 ? `, +${verifiedSurahNos.length - 4} lainnya` : ''}
              </p>
            )}
            {isAnyFullSurah && closestSurah && !completed && !claimed && (
              <p className="text-[10.5px] font-semibold text-amber-800 dark:text-amber-300 leading-snug">
                Progres terdekat: QS. {formatSurahLabel(closestSurah.surahNo)} ({closestSurah.verifiedCount}/
                {closestSurah.totalAyat} ayat) · mulai ayat {closestSurah.firstMissingAyat}
              </p>
            )}
            {def.requireFullSurah && !completed && !claimed && todayCheatCount > 0 && (
              <p className="text-[10px] font-semibold text-rose-700 dark:text-rose-300 leading-snug">
                Deteksi kecurangan aktif ({todayCheatCount}x peringatan hari ini) — putar berurutan tanpa loncat.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  locked
                    ? 'bg-slate-400/50'
                    : claimed
                      ? 'bg-emerald-500'
                      : canClaim
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400'
                        : 'bg-gradient-to-r from-[var(--primary)] to-amber-400'
                }`}
                style={{ width: `${locked ? 0 : pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="font-bold text-[var(--ink-muted)] tabular-nums">
                {locked
                  ? `Target: ${formatQuestUnitValue(def.target, def.unit)}${unitLabel}`
                  : `${formatQuestUnitValue(clampedCurrent, def.unit)}${unitLabel} / ${formatQuestUnitValue(def.target, def.unit)}${unitLabel}`}
              </span>
              <span className="font-extrabold text-[var(--primary-ink)] tabular-nums">
                {locked ? (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                    <Lock className="w-3 h-3" />
                    Terkunci
                  </span>
                ) : (
                  `${pct}%`
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end">
            {locked ? (
              <span
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold border border-amber-400/40 bg-amber-400/12 text-amber-800 dark:text-amber-200 select-none"
                title={`Quest dibuka pukul ${startTimeLabel}`}
              >
                <Lock className="w-3.5 h-3.5" />
                Dibuka {startTimeLabel}
              </span>
            ) : claimed ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Terklaim
              </span>
            ) : canClaim ? (
              <button
                type="button"
                onClick={() => onClaimQuest(def.id)}
                className="btn-gold-neu inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer active:scale-[0.97] transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Klaim +{def.rewardXp} XP
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (firstMissingAyat && def.targetSurah && onOpenSurah) {
                    onOpenSurah(def.targetSurah, firstMissingAyat);
                  } else if (isAnyFullSurah && closestSurah && onOpenSurah) {
                    onOpenSurah(closestSurah.surahNo, closestSurah.firstMissingAyat);
                  } else {
                    handleGoAction(def);
                  }
                }}
                className="la-soft-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold text-[var(--ink)] hover:text-[var(--primary-ink)] cursor-pointer transition"
              >
                {firstMissingAyat
                  ? `Lanjut Ayat ${firstMissingAyat}`
                  : isAnyFullSurah && closestSurah
                    ? `Lanjut ${formatSurahLabel(closestSurah.surahNo)}`
                    : isAnyFullSurah
                      ? 'Pilih Surah'
                      : getActionLabel(def)}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 pb-28">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="la-soft-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)]">
              <CalendarDays className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
              {todayLabel}
            </span>
            {isLoggedIn && onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="la-soft-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                <span className="hidden sm:inline">Lihat di Profil</span>
                <span className="sm:hidden">Profil</span>
              </button>
            )}
          </div>
        </div>

        {/* Hero Level & XP Card */}
        <section className="glass-panel rounded-[26px] border border-amber-400/40 p-4 sm:p-6 shadow-xl relative overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              background:
                'radial-gradient(circle at top right, rgba(245, 185, 81, 0.28), transparent 55%), radial-gradient(circle at bottom left, rgba(16, 185, 129, 0.18), transparent 50%)',
            }}
          />
          <div className="relative space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <LevelAvatarFrame level={levelInfo.level} size="lg" className="shrink-0">
                  <div
                    className="w-12 h-12 sm:w-16 sm:h-16 flex flex-col items-center justify-center"
                    style={{
                      background: getLevelFrameStyle(levelInfo.level).badgeGradient,
                      color: getLevelFrameStyle(levelInfo.level).badgeTextColor,
                    }}
                  >
                    <span className="text-[8.5px] font-extrabold uppercase tracking-wider opacity-90 leading-none">
                      Level
                    </span>
                    <span className="text-xl sm:text-2xl font-black leading-none mt-0.5 tabular-nums">
                      {levelInfo.level}
                    </span>
                  </div>
                </LevelAvatarFrame>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {levelInfo.title} · {getLevelFrameStyle(levelInfo.level).tierName}
                    </span>
                  </div>
                  <h1 className="font-display text-lg sm:text-2xl font-extrabold text-[var(--ink)] tracking-tight mt-0.5">
                    Quest &amp; Level Ibadah
                  </h1>
                  <p className="text-[11.5px] sm:text-xs text-[var(--ink-muted)] mt-0.5">
                    Level 1–{levelInfo.maxLevel} · Total{' '}
                    <strong className="text-[var(--ink)] tabular-nums">
                      {levelInfo.totalXp.toLocaleString('id-ID')} XP
                    </strong>
                    <span className="sm:hidden"> · {todayLabel}</span>
                  </p>
                </div>
              </div>

              {claimable.length > 0 && (
                <button
                  type="button"
                  onClick={onClaimAll}
                  className="btn-gold-neu inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer active:scale-[0.98] shrink-0 shadow-lg w-full sm:w-auto"
                >
                  <Award className="w-4 h-4" />
                  Klaim Semua ({claimable.length}) · +{claimableXp} XP
                </button>
              )}
            </div>

            {/* XP Progress Bar */}
            <div className="space-y-1.5">
              <div className="h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden p-0.5 border border-[var(--border-subtle)]">
                <div
                  className="h-full rounded-full transition-all duration-700 bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400"
                  style={{ width: `${Math.max(2, levelInfo.progressPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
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
              <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border-subtle)] px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Dzikir Hari Ini
                </p>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {metrics.todayDzikir.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border-subtle)] px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Murottal Hari Ini
                </p>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {formatQuestUnitValue(metrics.todayMurottalSec, 'seconds')}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border-subtle)] px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Login Minggu Ini
                </p>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {metrics.weekLoginDays} / 7 hari
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border-subtle)] px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Siap Diklaim
                </p>
                <p className="text-base font-extrabold text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">
                  {claimable.length} Quest
                </p>
              </div>
            </div>

            {todayCheatCount > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  Sistem anti-curang menjeda progres hari ini ({todayCheatFlags?.seeks || 0} loncat/skip,{' '}
                  {todayCheatFlags?.speedHacks || 0} kecepatan &gt; 1.25x, {todayCheatFlags?.mutedBlocks || 0} audio bisu).
                  Dengarkan seluruh ayat secara berurutan agar terverifikasi otomatis.
                </p>
              </div>
            )}

            {/* Expandable Unique Level Frame Gallery */}
            <div className="pt-1 border-t border-[var(--border-subtle)]/70">
              <button
                type="button"
                onClick={() => setShowFrameGallery((v) => !v)}
                className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Koleksi Bingkai Foto Level (unik di setiap level)
                </span>
                {showFrameGallery ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showFrameGallery && (
                <div className="pt-3 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {LEVEL_FRAME_SHOWCASE_LEVELS.map((lv) => {
                    const f = getLevelFrameStyle(lv);
                    const unlocked = levelInfo.level >= lv;
                    return (
                      <div
                        key={lv}
                        className={`flex flex-col items-center gap-2 rounded-2xl border p-2.5 text-center transition ${
                          unlocked
                            ? 'bg-[var(--surface)] border-amber-400/35'
                            : 'bg-[var(--surface)]/50 border-[var(--border-subtle)] opacity-65'
                        }`}
                      >
                        <LevelAvatarFrame level={lv} size="sm" showLevelBadge>
                          <div
                            className="w-10 h-10 flex items-center justify-center text-xs font-black"
                            style={{ background: f.badgeGradient, color: f.badgeTextColor }}
                          >
                            {unlocked ? lv : <Lock className="w-4 h-4" />}
                          </div>
                        </LevelAvatarFrame>
                        <div className="pt-1 min-w-0">
                          <p className="text-[10.5px] font-extrabold text-[var(--ink)] leading-tight truncate">
                            {f.tierName}
                          </p>
                          <p className="text-[9.5px] font-semibold text-[var(--ink-muted)]">
                            {unlocked ? f.rarityLabel : `Mulai Lv. ${lv}`}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {!isLoggedIn && (
          <div className="glass-panel rounded-2xl border border-amber-400/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-[var(--ink-muted)] leading-relaxed">
              Masuk dengan akun Google agar Level &amp; XP Anda tersimpan di cloud dan tampil di profil.
            </span>
            <button
              type="button"
              onClick={onRequireLogin}
              className="btn-gold-neu px-4 py-2 rounded-xl font-bold cursor-pointer shrink-0 w-full sm:w-auto"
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
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: `Semua (${enrichedQuests.length})` },
              ...(customQuests.length > 0
                ? [{ id: 'custom' as const, label: `Khusus (${customQuests.length})` }]
                : []),
              { id: 'daily', label: `Harian (${dailyQuests.length})` },
              { id: 'weekly', label: `Mingguan (${weeklyQuests.length})` },
            ] as Array<{ id: QuestFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition border whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--primary)] text-white border-[var(--primary)] shadow-sm'
                    : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Custom Scheduled Quests highlight */}
        {filter === 'custom' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="font-display text-base font-extrabold text-[var(--ink)]">
                Quest Khusus &amp; Terjadwal
              </h2>
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Aktif otomatis sesuai jadwal hari
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {customQuests.map(renderQuestCard)}
            </div>
          </section>
        )}

        {/* Daily Quests */}
        {(filter === 'all' || filter === 'daily') && dailyQuests.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="font-display text-base font-extrabold text-[var(--ink)]">
                Quest Harian
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                <Clock className="w-3.5 h-3.5" />
                Reset 00:00 ({dailyResetText}) · XP otomatis masuk saat reset
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {dailyQuests.map(renderQuestCard)}
            </div>
          </section>
        )}

        {/* Weekly Quests */}
        {(filter === 'all' || filter === 'weekly') && weeklyQuests.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="font-display text-base font-extrabold text-[var(--ink)]">
                Quest Mingguan
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                <Clock className="w-3.5 h-3.5" />
                Reset Senin 00:00 ({weeklyResetText}) · XP otomatis masuk saat reset
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {weeklyQuests.map(renderQuestCard)}
            </div>
          </section>
        )}

        {enrichedQuests.length === 0 && (
          <div className="glass-panel rounded-2xl border border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--ink-muted)]">
            Belum ada quest aktif untuk hari ini.
          </div>
        )}
      </div>
    </div>
  );
}
