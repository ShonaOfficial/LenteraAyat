import { STORAGE_KEYS } from '../data/constants';
import type {
  AppLevelingConfig,
  LevelProgressInfo,
  MurottalStats,
  QuestDefinition,
  TasbihState,
  UserQuestState,
} from '../types';
import { getTodayDateKey, readJsonStorage, writeJsonStorage } from './helpers';

export const DEFAULT_LEVELING_CONFIG: AppLevelingConfig = {
  enabled: true,
  maxLevel: 100,
  baseXp: 100,
  stepXp: 35,
};

export function sanitizeLevelingConfig(raw?: Partial<AppLevelingConfig> | null): AppLevelingConfig {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawMax = Number(obj.maxLevel);
  const rawBase = Number(obj.baseXp);
  const rawStep = Number(obj.stepXp);
  return {
    enabled: obj.enabled !== false,
    maxLevel: Number.isFinite(rawMax)
      ? Math.max(10, Math.min(1000, Math.floor(rawMax)))
      : DEFAULT_LEVELING_CONFIG.maxLevel,
    baseXp: Number.isFinite(rawBase)
      ? Math.max(20, Math.min(5000, Math.floor(rawBase)))
      : DEFAULT_LEVELING_CONFIG.baseXp,
    stepXp: Number.isFinite(rawStep)
      ? Math.max(0, Math.min(1000, Math.floor(rawStep)))
      : DEFAULT_LEVELING_CONFIG.stepXp,
  };
}

/**
 * XP required to advance from `level` to `level + 1`.
 */
export function xpRequiredForLevel(level: number, config?: Partial<AppLevelingConfig> | null): number {
  const cfg = sanitizeLevelingConfig(config);
  const safeLv = Math.max(1, Math.floor(level));
  return cfg.baseXp + (safeLv - 1) * cfg.stepXp;
}

/**
 * Total cumulative XP required to reach `level`.
 */
export function totalXpForLevel(level: number, config?: Partial<AppLevelingConfig> | null): number {
  const cfg = sanitizeLevelingConfig(config);
  const target = Math.max(1, Math.min(cfg.maxLevel, Math.floor(level)));
  const n = target - 1;
  if (n <= 0) return 0;
  // Arithmetic series sum: n * (2*base + (n-1)*step) / 2
  return Math.floor((n * (2 * cfg.baseXp + (n - 1) * cfg.stepXp)) / 2);
}

export function getLevelTitle(level: number, maxLevel = 100): string {
  if (level >= maxLevel) return 'Cahaya Qur’an';
  if (level >= 75) return 'Pejuang Istiqomah';
  if (level >= 50) return 'Ahli Murottal';
  if (level >= 25) return 'Ahli Dzikir';
  if (level >= 10) return 'Penuntut Ilmu';
  return 'Pemula';
}

export function computeLevelProgress(
  rawXp: number,
  config?: Partial<AppLevelingConfig> | null
): LevelProgressInfo {
  const cfg = sanitizeLevelingConfig(config);
  const totalXp = Math.max(0, Math.floor(Number(rawXp) || 0));

  let level = 1;
  let remaining = totalXp;
  while (level < cfg.maxLevel) {
    const need = xpRequiredForLevel(level, cfg);
    if (remaining < need) break;
    remaining -= need;
    level += 1;
  }

  const isMaxLevel = level >= cfg.maxLevel;
  const nextLevelXp = isMaxLevel ? xpRequiredForLevel(cfg.maxLevel, cfg) : xpRequiredForLevel(level, cfg);
  const currentLevelXp = isMaxLevel ? nextLevelXp : remaining;
  const progressPct = isMaxLevel
    ? 100
    : Math.max(0, Math.min(100, Math.round((currentLevelXp / Math.max(1, nextLevelXp)) * 100)));

  return {
    level,
    maxLevel: cfg.maxLevel,
    totalXp,
    currentLevelXp,
    nextLevelXp,
    progressPct,
    isMaxLevel,
    title: getLevelTitle(level, cfg.maxLevel),
  };
}

/**
 * Local Monday-start week key, e.g. "2026-W53", matching 00:00 local Monday reset.
 */
export function getWeekStartDateKey(date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return getTodayDateKey(d);
}

export function getCurrentWeekDateKeys(date = new Date()): string[] {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = start.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMonday);
  const keys: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    keys.push(getTodayDateKey(cur));
  }
  return keys;
}

export function getNextDailyResetMs(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}

export function getNextWeeklyResetMs(now = new Date()): number {
  const day = now.getDay();
  const daysUntilMonday = day === 0 ? 1 : 8 - day;
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMonday, 0, 0, 0, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}

export function formatQuestCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j lagi`;
  if (hours > 0) return `${hours}j ${mins}m lagi`;
  return `${Math.max(1, mins)}m lagi`;
}

export const QUEST_DEFINITIONS: QuestDefinition[] = [
  // Daily Quests
  {
    id: 'daily_login',
    period: 'daily',
    category: 'login',
    title: 'Absen Login Harian',
    desc: 'Buka dan aktif di LenteraAyat hari ini',
    target: 1,
    unit: 'days',
    rewardXp: 30,
  },
  {
    id: 'daily_dzikir_33',
    period: 'daily',
    category: 'dzikir',
    title: 'Dzikir Ringan',
    desc: 'Selesaikan 33x bacaan dzikir hari ini',
    target: 33,
    unit: 'count',
    rewardXp: 40,
  },
  {
    id: 'daily_dzikir_100',
    period: 'daily',
    category: 'dzikir',
    title: 'Istiqomah Dzikir',
    desc: 'Selesaikan 100x bacaan dzikir hari ini',
    target: 100,
    unit: 'count',
    rewardXp: 85,
  },
  {
    id: 'daily_murottal_5m',
    period: 'daily',
    category: 'murottal',
    title: 'Simak Murottal',
    desc: 'Dengarkan murottal atau audio Al-Qur’an selama 5 menit hari ini',
    target: 300,
    unit: 'seconds',
    rewardXp: 50,
  },
  {
    id: 'daily_murottal_15m',
    period: 'daily',
    category: 'murottal',
    title: 'Hati Tenang dengan Murottal',
    desc: 'Dengarkan murottal selama 15 menit hari ini',
    target: 900,
    unit: 'seconds',
    rewardXp: 95,
  },

  // Weekly Quests
  {
    id: 'weekly_login_5',
    period: 'weekly',
    category: 'login',
    title: 'Hadir 5 Hari',
    desc: 'Login / buka LenteraAyat pada 5 hari berbeda minggu ini',
    target: 5,
    unit: 'days',
    rewardXp: 180,
  },
  {
    id: 'weekly_login_7',
    period: 'weekly',
    category: 'login',
    title: 'Pekan Penuh Istiqomah',
    desc: 'Login / buka LenteraAyat setiap hari selama 7 hari minggu ini',
    target: 7,
    unit: 'days',
    rewardXp: 320,
  },
  {
    id: 'weekly_dzikir_500',
    period: 'weekly',
    category: 'dzikir',
    title: 'Dzikir Mingguan 500x',
    desc: 'Kumpulkan 500x dzikir sepanjang minggu ini',
    target: 500,
    unit: 'count',
    rewardXp: 240,
  },
  {
    id: 'weekly_dzikir_1000',
    period: 'weekly',
    category: 'dzikir',
    title: 'Dzikir Mingguan 1.000x',
    desc: 'Kumpulkan 1.000x dzikir sepanjang minggu ini',
    target: 1000,
    unit: 'count',
    rewardXp: 460,
  },
  {
    id: 'weekly_murottal_60m',
    period: 'weekly',
    category: 'murottal',
    title: 'Murottal 60 Menit',
    desc: 'Dengarkan murottal selama 60 menit minggu ini',
    target: 3600,
    unit: 'seconds',
    rewardXp: 280,
  },
  {
    id: 'weekly_murottal_180m',
    period: 'weekly',
    category: 'murottal',
    title: 'Murottal 3 Jam',
    desc: 'Dengarkan murottal selama 3 jam (180 menit) minggu ini',
    target: 10800,
    unit: 'seconds',
    rewardXp: 540,
  },
];

export function createEmptyQuestState(): UserQuestState {
  return {
    totalXp: 0,
    claimedDaily: {},
    claimedWeekly: {},
    loginDays: {},
    updatedAt: 0,
  };
}

function pruneDateKeys<T>(record: Record<string, T> | undefined, keepCount = 45): Record<string, T> {
  if (!record || typeof record !== 'object') return {};
  const keys = Object.keys(record).sort();
  if (keys.length <= keepCount) return { ...record };
  const next: Record<string, T> = {};
  for (const key of keys.slice(keys.length - keepCount)) {
    next[key] = record[key];
  }
  return next;
}

export function sanitizeQuestState(raw: unknown): UserQuestState {
  if (!raw || typeof raw !== 'object') return createEmptyQuestState();
  const obj = raw as Record<string, unknown>;
  const claimedDailyRaw =
    obj.claimedDaily && typeof obj.claimedDaily === 'object'
      ? (obj.claimedDaily as Record<string, unknown>)
      : {};
  const claimedWeeklyRaw =
    obj.claimedWeekly && typeof obj.claimedWeekly === 'object'
      ? (obj.claimedWeekly as Record<string, unknown>)
      : {};
  const loginDaysRaw =
    obj.loginDays && typeof obj.loginDays === 'object'
      ? (obj.loginDays as Record<string, unknown>)
      : {};

  const claimedDaily: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(claimedDailyRaw)) {
    if (Array.isArray(v)) claimedDaily[k] = Array.from(new Set(v.map((x) => String(x)).filter(Boolean)));
  }

  const claimedWeekly: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(claimedWeeklyRaw)) {
    if (Array.isArray(v)) claimedWeekly[k] = Array.from(new Set(v.map((x) => String(x)).filter(Boolean)));
  }

  const loginDays: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(loginDaysRaw)) {
    if (v) loginDays[k] = true;
  }

  return {
    totalXp: Math.max(0, Math.floor(Number(obj.totalXp) || 0)),
    claimedDaily: pruneDateKeys(claimedDaily, 30),
    claimedWeekly: pruneDateKeys(claimedWeekly, 16),
    loginDays: pruneDateKeys(loginDays, 45),
    updatedAt: Math.max(0, Number(obj.updatedAt) || 0),
  };
}

export function mergeQuestStates(local: UserQuestState, remote: UserQuestState): UserQuestState {
  const claimedDaily: Record<string, string[]> = {};
  const dailyKeys = new Set([...Object.keys(local.claimedDaily), ...Object.keys(remote.claimedDaily)]);
  for (const key of dailyKeys) {
    claimedDaily[key] = Array.from(
      new Set([...(local.claimedDaily[key] || []), ...(remote.claimedDaily[key] || [])])
    );
  }

  const claimedWeekly: Record<string, string[]> = {};
  const weeklyKeys = new Set([
    ...Object.keys(local.claimedWeekly),
    ...Object.keys(remote.claimedWeekly),
  ]);
  for (const key of weeklyKeys) {
    claimedWeekly[key] = Array.from(
      new Set([...(local.claimedWeekly[key] || []), ...(remote.claimedWeekly[key] || [])])
    );
  }

  const loginDays: Record<string, boolean> = {
    ...local.loginDays,
    ...remote.loginDays,
  };

  return sanitizeQuestState({
    totalXp: Math.max(local.totalXp, remote.totalXp),
    claimedDaily,
    claimedWeekly,
    loginDays,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  });
}

export function readQuestState(): UserQuestState {
  return sanitizeQuestState(readJsonStorage<unknown>(STORAGE_KEYS.QUEST_STATE, null));
}

export function writeQuestState(state: UserQuestState): void {
  writeJsonStorage(STORAGE_KEYS.QUEST_STATE, sanitizeQuestState(state));
}

export interface QuestProgressMetrics {
  todayKey: string;
  weekKey: string;
  todayLoggedIn: number;
  weekLoginDays: number;
  todayDzikir: number;
  weekDzikir: number;
  todayMurottalSec: number;
  weekMurottalSec: number;
}

export function computeQuestMetrics(
  questState: UserQuestState,
  tasbih: TasbihState,
  murottalStats: MurottalStats,
  now = new Date()
): QuestProgressMetrics {
  const todayKey = getTodayDateKey(now);
  const weekKey = getWeekStartDateKey(now);
  const weekKeys = getCurrentWeekDateKeys(now);

  const todayLoggedIn = questState.loginDays[todayKey] ? 1 : 0;
  let weekLoginDays = 0;
  let weekDzikir = 0;
  let weekMurottalSec = 0;

  for (const k of weekKeys) {
    if (questState.loginDays[k]) weekLoginDays += 1;
    weekDzikir += Math.max(0, Math.floor(Number(tasbih.dailyCounts?.[k] || 0)));
    weekMurottalSec += Math.max(0, Math.floor(Number(murottalStats.dailySec?.[k] || 0)));
  }

  const todayDzikir = Math.max(0, Math.floor(Number(tasbih.dailyCounts?.[todayKey] || 0)));
  const todayMurottalSec = Math.max(0, Math.floor(Number(murottalStats.dailySec?.[todayKey] || 0)));

  return {
    todayKey,
    weekKey,
    todayLoggedIn,
    weekLoginDays,
    todayDzikir,
    weekDzikir,
    todayMurottalSec,
    weekMurottalSec,
  };
}

export function getQuestCurrentValue(def: QuestDefinition, metrics: QuestProgressMetrics): number {
  if (def.period === 'daily') {
    if (def.category === 'login') return metrics.todayLoggedIn;
    if (def.category === 'dzikir') return metrics.todayDzikir;
    return metrics.todayMurottalSec;
  }
  if (def.category === 'login') return metrics.weekLoginDays;
  if (def.category === 'dzikir') return metrics.weekDzikir;
  return metrics.weekMurottalSec;
}

export function isQuestClaimed(
  def: QuestDefinition,
  questState: UserQuestState,
  metrics: QuestProgressMetrics
): boolean {
  if (def.period === 'daily') {
    return (questState.claimedDaily[metrics.todayKey] || []).includes(def.id);
  }
  return (questState.claimedWeekly[metrics.weekKey] || []).includes(def.id);
}

export function countClaimableQuests(
  questState: UserQuestState,
  tasbih: TasbihState,
  murottalStats: MurottalStats,
  now = new Date()
): number {
  const metrics = computeQuestMetrics(questState, tasbih, murottalStats, now);
  let count = 0;
  for (const def of QUEST_DEFINITIONS) {
    if (isQuestClaimed(def, questState, metrics)) continue;
    if (getQuestCurrentValue(def, metrics) >= def.target) count += 1;
  }
  return count;
}

export function formatQuestUnitValue(val: number, unit: QuestDefinition['unit']): string {
  if (unit === 'seconds') {
    if (val < 60) return `${val} dtk`;
    const mins = Math.floor(val / 60);
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h}j ${m}m` : `${h} jam`;
    }
    return `${mins} mnt`;
  }
  if (unit === 'days') return `${val} hari`;
  return val.toLocaleString('id-ID');
}
