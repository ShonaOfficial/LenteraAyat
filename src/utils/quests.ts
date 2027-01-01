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
import { getSurahAyatCount } from './surahAyatCounts';

/** Maksimum kecepatan pemutaran audio yang diizinkan untuk progres quest anti-curang. */
export const MAX_QUEST_PLAYBACK_RATE = 1.25;

export const DEFAULT_LEVELING_CONFIG: AppLevelingConfig = {
  enabled: true,
  maxLevel: 100,
  baseXp: 100,
  stepXp: 35,
  customQuests: [],
  disabledBuiltinQuestIds: [],
  builtinQuestOverrides: {},
};

export const DAY_OF_WEEK_OPTIONS = [
  { day: 1, short: 'Sen', label: 'Senin' },
  { day: 2, short: 'Sel', label: 'Selasa' },
  { day: 3, short: 'Rab', label: 'Rabu' },
  { day: 4, short: 'Kam', label: 'Kamis' },
  { day: 5, short: 'Jum', label: 'Jumat' },
  { day: 6, short: 'Sab', label: 'Sabtu' },
  { day: 0, short: 'Min', label: 'Minggu' },
] as const;

const VALID_QUEST_CATEGORIES = new Set<string>([
  'login',
  'dzikir',
  'murottal',
  'surah',
  'ruqyah',
  'dzikir_item',
  'like',
  'share',
  'comment',
]);

export type QuestSocialAction = 'like' | 'share' | 'comment';
export const QUEST_ACTIVITY_EVENT = 'la:quest-activity';

export interface QuestActivityMeta {
  kind?: 'ayat' | 'doa' | 'dzikir' | 'post';
  surahNo?: number;
  ayatNo?: number;
  itemId?: string;
}

export function emitQuestActivity(
  action: QuestSocialAction,
  amount = 1,
  meta?: QuestActivityMeta
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(QUEST_ACTIVITY_EVENT, {
        detail: { action, amount: Math.max(1, Math.floor(amount)), meta },
      })
    );
  } catch {
    // ignore unsupported environments
  }
}

export function sanitizeScheduleDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw
    .map((d) => Math.floor(Number(d)))
    .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6);
  return Array.from(new Set(valid)).sort((a, b) => a - b);
}

export function sanitizeQuestStartTime(raw: unknown): string | undefined {
  const val = String(raw || '').trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) return undefined;
  return val;
}

export function isQuestTimeLocked(def: QuestDefinition, now = new Date()): boolean {
  const st = sanitizeQuestStartTime(def.startTime);
  if (!st) return false;
  const [hStr, mStr] = st.split(':');
  const unlockMinutes = Number(hStr) * 60 + Number(mStr);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return currentMinutes < unlockMinutes;
}

export function getQuestUnlockMs(def: QuestDefinition, now = new Date()): number {
  const st = sanitizeQuestStartTime(def.startTime);
  if (!st) return 0;
  const [hStr, mStr] = st.split(':');
  const target = new Date(now);
  target.setHours(Number(hStr), Number(mStr), 0, 0);
  const diff = target.getTime() - now.getTime();
  return diff > 0 ? diff : 0;
}

export function formatQuestStartTimeLabel(startTime?: string): string {
  const st = sanitizeQuestStartTime(startTime);
  if (!st) return '';
  return st.replace(':', '.');
}

export function sanitizeQuestDefinition(raw: unknown, idx = 0): QuestDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = String(obj.title || '').trim().slice(0, 90);
  if (!title) return null;

  const period = obj.period === 'weekly' ? 'weekly' : 'daily';
  const rawCategory = String(obj.category || 'murottal');
  const category = (VALID_QUEST_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'murottal') as QuestDefinition['category'];
  const rawShareKind = String(obj.targetShareKind || '');
  const targetShareKind: QuestDefinition['targetShareKind'] =
    category === 'share'
      ? rawShareKind === 'surah' || rawShareKind === 'doa' || rawShareKind === 'dzikir'
        ? rawShareKind
        : 'any'
      : undefined;

  const allowSurah =
    category === 'surah' || (category === 'share' && targetShareKind === 'surah');
  const rawSurah = Math.floor(Number(obj.targetSurah));
  const targetSurah =
    allowSurah && Number.isFinite(rawSurah) && rawSurah >= 1 && rawSurah <= 114
      ? rawSurah
      : undefined;

  const rawFrom = Math.floor(Number(obj.targetAyatFrom));
  const targetAyatFrom =
    targetSurah && Number.isFinite(rawFrom) && rawFrom >= 1 && rawFrom <= 286
      ? rawFrom
      : undefined;

  const rawTo = Math.floor(Number(obj.targetAyatTo));
  const targetAyatTo =
    targetAyatFrom && Number.isFinite(rawTo) && rawTo >= targetAyatFrom && rawTo <= 286
      ? rawTo
      : targetAyatFrom;

  const requireFullSurah = category === 'surah' && Boolean(obj.requireFullSurah);

  const unit: QuestDefinition['unit'] =
    category === 'login'
      ? 'days'
      : requireFullSurah ||
          category === 'dzikir' ||
          category === 'dzikir_item' ||
          category === 'like' ||
          category === 'share' ||
          category === 'comment'
        ? 'count'
        : 'seconds';

  const fullSurahCount = targetSurah
    ? targetAyatFrom
      ? Math.max(1, (targetAyatTo || targetAyatFrom) - targetAyatFrom + 1)
      : Math.max(1, getSurahAyatCount(targetSurah))
    : 1;

  const rawTarget = Math.floor(Number(obj.target));
  const defaultTarget = requireFullSurah
    ? targetSurah
      ? fullSurahCount
      : 1
    : unit === 'seconds'
      ? 300
      : category === 'like' || category === 'comment' || category === 'share'
        ? 3
        : unit === 'count'
          ? 33
          : 1;
  const maxTarget =
    requireFullSurah && !targetSurah
      ? 114
      : unit === 'seconds'
        ? 86400
        : unit === 'count'
          ? 100000
          : 7;
  const target =
    requireFullSurah && targetSurah
      ? fullSurahCount
      : Number.isFinite(rawTarget)
        ? Math.max(1, Math.min(maxTarget, rawTarget))
        : defaultTarget;

  const rawXp = Math.floor(Number(obj.rewardXp));
  const rewardXp = Number.isFinite(rawXp) ? Math.max(5, Math.min(10000, rawXp)) : 50;

  const rawId = String(obj.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const id = rawId || `custom_q_${Date.now()}_${idx}`;

  const targetDzikirId =
    category === 'dzikir_item'
      ? String(obj.targetDzikirId || '').trim().slice(0, 80) || undefined
      : undefined;

  const targetItemId =
    category === 'share' && (targetShareKind === 'doa' || targetShareKind === 'dzikir')
      ? String(obj.targetItemId || '').trim().slice(0, 120) || undefined
      : undefined;

  const targetLabel = String(obj.targetLabel || '').trim().slice(0, 90) || undefined;
  const scheduleDays = sanitizeScheduleDays(obj.scheduleDays);
  const autoSchedule = Boolean(obj.autoSchedule) && scheduleDays.length > 0 && scheduleDays.length < 7;
  const startTime = sanitizeQuestStartTime(obj.startTime);

  return {
    id,
    period,
    category,
    title,
    desc: String(obj.desc || '').trim().slice(0, 260) || title,
    target,
    unit,
    rewardXp,
    targetSurah,
    targetAyatFrom,
    targetAyatTo,
    requireFullSurah: requireFullSurah || undefined,
    targetDzikirId,
    targetShareKind,
    targetItemId,
    targetLabel,
    scheduleDays,
    autoSchedule,
    startTime,
    enabled: obj.enabled !== false,
    isCustom: true,
    createdAt: Number(obj.createdAt) || Date.now(),
  };
}

export function getQuestDedupeKey(q: Partial<QuestDefinition>): string {
  const title = String(q.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const period = q.period === 'weekly' ? 'weekly' : 'daily';
  const category = String(q.category || '');
  const surah = q.targetSurah ? String(q.targetSurah) : '';
  const from = q.targetAyatFrom ? String(q.targetAyatFrom) : '';
  const to = q.targetAyatTo ? String(q.targetAyatTo) : from;
  const fullFlag = q.requireFullSurah ? 'full' : '';
  const dzikirId = String(q.targetDzikirId || '').trim().toLowerCase();
  const shareKind = String(q.targetShareKind || '');
  const itemId = String(q.targetItemId || '').trim().toLowerCase();
  const target = String(Math.floor(Number(q.target) || 0));
  const days = q.autoSchedule ? sanitizeScheduleDays(q.scheduleDays).join(',') : 'all';
  const startTime = sanitizeQuestStartTime(q.startTime) || '';
  return [
    title,
    period,
    category,
    surah,
    from,
    to,
    fullFlag,
    dzikirId,
    shareKind,
    itemId,
    target,
    days,
    startTime,
  ].join('|');
}

export function sanitizeCustomQuests(raw: unknown): QuestDefinition[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: QuestDefinition[] = [];
  for (let i = 0; i < Math.min(raw.length, 60); i += 1) {
    const clean = sanitizeQuestDefinition(raw[i], i);
    if (!clean) continue;
    const key = getQuestDedupeKey(clean);
    if (seenIds.has(clean.id) || seenKeys.has(key)) continue;
    seenIds.add(clean.id);
    seenKeys.add(key);
    out.push(clean);
  }
  return out;
}

export function sanitizeLevelingConfig(raw?: Partial<AppLevelingConfig> | null): AppLevelingConfig {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawMax = Number(obj.maxLevel);
  const rawBase = Number(obj.baseXp);
  const rawStep = Number(obj.stepXp);
  const customQuests = sanitizeCustomQuests(obj.customQuests);
  const builtinIds = new Set(QUEST_DEFINITIONS.map((q) => q.id));
  const disabledBuiltinQuestIds = Array.isArray(obj.disabledBuiltinQuestIds)
    ? Array.from(
        new Set(
          obj.disabledBuiltinQuestIds
            .map((id) => String(id).trim())
            .filter((id) => builtinIds.has(id))
        )
      )
    : [];
  const builtinQuestOverrides: Record<string, QuestDefinition> = {};
  if (obj.builtinQuestOverrides && typeof obj.builtinQuestOverrides === 'object') {
    for (const [id, rawDef] of Object.entries(
      obj.builtinQuestOverrides as Record<string, unknown>
    )) {
      if (!builtinIds.has(id) || !rawDef || typeof rawDef !== 'object') continue;
      const clean = sanitizeQuestDefinition({ ...(rawDef as Record<string, unknown>), id });
      if (!clean) continue;
      builtinQuestOverrides[id] = {
        ...clean,
        id,
        isCustom: false,
      };
    }
  }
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
    customQuests,
    disabledBuiltinQuestIds,
    builtinQuestOverrides,
  };
}

export function getEffectiveBuiltinQuest(
  base: QuestDefinition,
  config?: Partial<AppLevelingConfig> | null
): QuestDefinition {
  const override = config?.builtinQuestOverrides?.[base.id];
  if (!override) return base;
  return {
    ...override,
    id: base.id,
    isCustom: false,
  };
}

export function isQuestActiveOnDate(def: QuestDefinition, date = new Date()): boolean {
  if (def.enabled === false) return false;
  if (!def.autoSchedule) return true;
  const days = Array.isArray(def.scheduleDays) ? def.scheduleDays : [];
  if (days.length === 0 || days.length >= 7) return true;
  return days.includes(date.getDay());
}

export function getActiveQuests(
  config?: Partial<AppLevelingConfig> | null,
  date = new Date()
): QuestDefinition[] {
  const cfg = sanitizeLevelingConfig(config);
  const disabledSet = new Set(cfg.disabledBuiltinQuestIds || []);
  const builtins = QUEST_DEFINITIONS.filter((q) => !disabledSet.has(q.id))
    .map((q) => getEffectiveBuiltinQuest(q, cfg))
    .filter((q) => isQuestActiveOnDate(q, date));
  const customs = (cfg.customQuests || []).filter((q) => isQuestActiveOnDate(q, date));
  return [...customs, ...builtins];
}

export function formatQuestScheduleLabel(def: QuestDefinition): string {
  const days = Array.isArray(def.scheduleDays) ? def.scheduleDays : [];
  if (!def.autoSchedule || days.length === 0 || days.length >= 7) {
    return def.period === 'weekly' ? 'Setiap pekan' : 'Setiap hari';
  }
  const orderMap = new Map<number, number>(DAY_OF_WEEK_OPTIONS.map((d, i) => [d.day, i]));
  const nameMap = new Map<number, string>(DAY_OF_WEEK_OPTIONS.map((d) => [d.day, d.short]));
  const sorted = [...days].sort((a, b) => (orderMap.get(a) ?? 9) - (orderMap.get(b) ?? 9));
  if (sorted.length === 1) {
    const full = DAY_OF_WEEK_OPTIONS.find((d) => d.day === sorted[0])?.label || nameMap.get(sorted[0]);
    return `Otomatis hari ${full}`;
  }
  return `Otomatis: ${sorted.map((d) => nameMap.get(d)).filter(Boolean).join(', ')}`;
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
  {
    id: 'daily_surah_full_1',
    period: 'daily',
    category: 'surah',
    title: 'Putar 1 Surah Full',
    desc: 'Dengarkan 1 surah lengkap dari awal hingga akhir tanpa loncat, bisu, atau kecepatan > 1.25x',
    target: 1,
    unit: 'count',
    rewardXp: 100,
    requireFullSurah: true,
    targetLabel: 'Bebas pilih surah',
  },
  {
    id: 'daily_like_3',
    period: 'daily',
    category: 'like',
    title: 'Apresiasi Kebaikan',
    desc: 'Berikan Like pada 3 kiriman, doa, atau komentar hari ini',
    target: 3,
    unit: 'count',
    rewardXp: 35,
  },
  {
    id: 'daily_comment_2',
    period: 'daily',
    category: 'comment',
    title: 'Sapa & Komentar Baik',
    desc: 'Tulis 2 komentar atau balasan bermanfaat hari ini',
    target: 2,
    unit: 'count',
    rewardXp: 45,
  },
  {
    id: 'daily_share_1',
    period: 'daily',
    category: 'share',
    title: 'Bagikan Inspirasi',
    desc: 'Bagikan 1 ayat, doa, dzikir, atau kutipan hari ini',
    target: 1,
    unit: 'count',
    rewardXp: 40,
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
  {
    id: 'weekly_surah_full_3',
    period: 'weekly',
    category: 'surah',
    title: 'Tuntaskan 3 Surah Full',
    desc: 'Dengarkan 3 surah berbeda secara penuh minggu ini dengan verifikasi anti-curang',
    target: 3,
    unit: 'count',
    rewardXp: 320,
    requireFullSurah: true,
    targetLabel: '3 surah berbeda',
  },
  {
    id: 'weekly_like_15',
    period: 'weekly',
    category: 'like',
    title: 'Penebar Apresiasi',
    desc: 'Berikan 15 Like pada kiriman, doa, atau komentar minggu ini',
    target: 15,
    unit: 'count',
    rewardXp: 160,
  },
  {
    id: 'weekly_comment_10',
    period: 'weekly',
    category: 'comment',
    title: 'Aktif Berdiskusi Baik',
    desc: 'Tulis 10 komentar atau balasan positif minggu ini',
    target: 10,
    unit: 'count',
    rewardXp: 220,
  },
  {
    id: 'weekly_share_5',
    period: 'weekly',
    category: 'share',
    title: 'Syiar & Berbagi',
    desc: 'Bagikan 5 ayat, doa, dzikir, atau kutipan minggu ini',
    target: 5,
    unit: 'count',
    rewardXp: 190,
  },
];

export function createEmptyQuestState(): UserQuestState {
  return {
    totalXp: 0,
    claimedDaily: {},
    claimedWeekly: {},
    loginDays: {},
    dailySurahSec: {},
    dailyAyatSec: {},
    dailyRuqyahSec: {},
    dailyDzikirById: {},
    dailyLikes: {},
    dailyShares: {},
    dailyComments: {},
    dailyShareSurah: {},
    dailyShareAyat: {},
    dailyShareById: {},
    dailySurahVerifiedAyat: {},
    dailyCheatFlags: {},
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

function sanitizeNestedNumberMap(raw: unknown): Record<string, Record<string, number>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, Record<string, number>> = {};
  for (const [dateKey, inner] of Object.entries(raw as Record<string, unknown>)) {
    if (!inner || typeof inner !== 'object') continue;
    const cleanInner: Record<string, number> = {};
    for (const [k, v] of Object.entries(inner as Record<string, unknown>)) {
      const n = Math.max(0, Number(v) || 0);
      if (n > 0) cleanInner[k] = Math.round(n * 10) / 10;
    }
    if (Object.keys(cleanInner).length > 0) out[dateKey] = cleanInner;
  }
  return pruneDateKeys(out, 21);
}

function mergeNestedNumberMaps(
  a?: Record<string, Record<string, number>>,
  b?: Record<string, Record<string, number>>
): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const dates = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const dateKey of dates) {
    const innerA = a?.[dateKey] || {};
    const innerB = b?.[dateKey] || {};
    const keys = new Set([...Object.keys(innerA), ...Object.keys(innerB)]);
    const merged: Record<string, number> = {};
    for (const k of keys) {
      merged[k] = Math.max(Number(innerA[k] || 0), Number(innerB[k] || 0));
    }
    out[dateKey] = merged;
  }
  return out;
}

function sanitizeVerifiedAyatMap(
  raw: unknown
): Record<string, Record<string, number[]>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, Record<string, number[]>> = {};
  for (const [dateKey, inner] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    if (!inner || typeof inner !== 'object') continue;
    const cleanSurahs: Record<string, number[]> = {};
    for (const [sKey, arr] of Object.entries(inner as Record<string, unknown>)) {
      const surahNo = Math.floor(Number(sKey));
      if (!Number.isFinite(surahNo) || surahNo < 1 || surahNo > 114) continue;
      if (!Array.isArray(arr)) continue;
      const maxAyat = getSurahAyatCount(surahNo) || 286;
      const unique = Array.from(
        new Set(
          arr
            .map((v) => Math.floor(Number(v)))
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= maxAyat)
        )
      ).sort((a, b) => a - b);
      if (unique.length > 0) cleanSurahs[String(surahNo)] = unique;
    }
    if (Object.keys(cleanSurahs).length > 0) out[dateKey] = cleanSurahs;
  }
  return pruneDateKeys(out, 21);
}

function mergeVerifiedAyatMaps(
  a?: Record<string, Record<string, number[]>>,
  b?: Record<string, Record<string, number[]>>
): Record<string, Record<string, number[]>> {
  const out: Record<string, Record<string, number[]>> = {};
  const dates = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const dateKey of dates) {
    const innerA = a?.[dateKey] || {};
    const innerB = b?.[dateKey] || {};
    const surahs = new Set([...Object.keys(innerA), ...Object.keys(innerB)]);
    const merged: Record<string, number[]> = {};
    for (const sKey of surahs) {
      const union = Array.from(
        new Set([...(innerA[sKey] || []), ...(innerB[sKey] || [])])
      ).sort((x, y) => x - y);
      if (union.length > 0) merged[sKey] = union;
    }
    if (Object.keys(merged).length > 0) out[dateKey] = merged;
  }
  return pruneDateKeys(out, 21);
}

type CheatFlagEntry = {
  seeks: number;
  speedHacks: number;
  mutedBlocks: number;
  lastReason?: string;
  lastAt?: number;
};

function sanitizeCheatFlagsMap(raw: unknown): Record<string, CheatFlagEntry> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, CheatFlagEntry> = {};
  for (const [dateKey, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const seeks = Math.max(0, Math.min(9999, Math.floor(Number(obj.seeks) || 0)));
    const speedHacks = Math.max(0, Math.min(9999, Math.floor(Number(obj.speedHacks) || 0)));
    const mutedBlocks = Math.max(0, Math.min(9999, Math.floor(Number(obj.mutedBlocks) || 0)));
    if (seeks + speedHacks + mutedBlocks <= 0) continue;
    out[dateKey] = {
      seeks,
      speedHacks,
      mutedBlocks,
      lastReason: typeof obj.lastReason === 'string' ? obj.lastReason.slice(0, 60) : undefined,
      lastAt: Math.max(0, Number(obj.lastAt) || 0) || undefined,
    };
  }
  return pruneDateKeys(out, 14);
}

function mergeCheatFlagsMaps(
  a?: Record<string, CheatFlagEntry>,
  b?: Record<string, CheatFlagEntry>
): Record<string, CheatFlagEntry> {
  const out: Record<string, CheatFlagEntry> = {};
  const dates = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const dateKey of dates) {
    const ea = a?.[dateKey];
    const eb = b?.[dateKey];
    const seeks = Math.max(ea?.seeks || 0, eb?.seeks || 0);
    const speedHacks = Math.max(ea?.speedHacks || 0, eb?.speedHacks || 0);
    const mutedBlocks = Math.max(ea?.mutedBlocks || 0, eb?.mutedBlocks || 0);
    if (seeks + speedHacks + mutedBlocks <= 0) continue;
    const newest = (eb?.lastAt || 0) >= (ea?.lastAt || 0) ? eb : ea;
    out[dateKey] = {
      seeks,
      speedHacks,
      mutedBlocks,
      lastReason: newest?.lastReason,
      lastAt: newest?.lastAt,
    };
  }
  return pruneDateKeys(out, 14);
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
  const dailyRuqyahRaw =
    obj.dailyRuqyahSec && typeof obj.dailyRuqyahSec === 'object'
      ? (obj.dailyRuqyahSec as Record<string, unknown>)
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

  const dailyRuqyahSec: Record<string, number> = {};
  for (const [k, v] of Object.entries(dailyRuqyahRaw)) {
    const n = Math.min(86400, Math.max(0, Number(v) || 0));
    if (n > 0) dailyRuqyahSec[k] = Math.round(n * 10) / 10;
  }

  const sanitizeCountMap = (rawMap: unknown): Record<string, number> => {
    if (!rawMap || typeof rawMap !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
      const n = Math.max(0, Math.floor(Number(v) || 0));
      if (n > 0) out[k] = n;
    }
    return pruneDateKeys(out, 30);
  };

  return {
    totalXp: Math.max(0, Math.floor(Number(obj.totalXp) || 0)),
    claimedDaily: pruneDateKeys(claimedDaily, 30),
    claimedWeekly: pruneDateKeys(claimedWeekly, 16),
    loginDays: pruneDateKeys(loginDays, 45),
    dailySurahSec: sanitizeNestedNumberMap(obj.dailySurahSec),
    dailyAyatSec: sanitizeNestedNumberMap(obj.dailyAyatSec),
    dailyRuqyahSec: pruneDateKeys(dailyRuqyahSec, 21),
    dailyDzikirById: sanitizeNestedNumberMap(obj.dailyDzikirById),
    dailyLikes: sanitizeCountMap(obj.dailyLikes),
    dailyShares: sanitizeCountMap(obj.dailyShares),
    dailyComments: sanitizeCountMap(obj.dailyComments),
    dailyShareSurah: sanitizeNestedNumberMap(obj.dailyShareSurah),
    dailyShareAyat: sanitizeNestedNumberMap(obj.dailyShareAyat),
    dailyShareById: sanitizeNestedNumberMap(obj.dailyShareById),
    dailySurahVerifiedAyat: sanitizeVerifiedAyatMap(obj.dailySurahVerifiedAyat),
    dailyCheatFlags: sanitizeCheatFlagsMap(obj.dailyCheatFlags),
    updatedAt: Math.max(0, Number(obj.updatedAt) || 0),
  };
}

function mergeFlatCountMaps(
  a?: Record<string, number>,
  b?: Record<string, number>
): Record<string, number> {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  const out: Record<string, number> = {};
  for (const key of keys) {
    out[key] = Math.max(
      Math.floor(Number(a?.[key] || 0)),
      Math.floor(Number(b?.[key] || 0))
    );
  }
  return out;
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

  const ruqyahDates = new Set([
    ...Object.keys(local.dailyRuqyahSec || {}),
    ...Object.keys(remote.dailyRuqyahSec || {}),
  ]);
  const dailyRuqyahSec: Record<string, number> = {};
  for (const key of ruqyahDates) {
    dailyRuqyahSec[key] = Math.max(
      Number(local.dailyRuqyahSec?.[key] || 0),
      Number(remote.dailyRuqyahSec?.[key] || 0)
    );
  }

  return sanitizeQuestState({
    totalXp: Math.max(local.totalXp, remote.totalXp),
    claimedDaily,
    claimedWeekly,
    loginDays,
    dailySurahSec: mergeNestedNumberMaps(local.dailySurahSec, remote.dailySurahSec),
    dailyAyatSec: mergeNestedNumberMaps(local.dailyAyatSec, remote.dailyAyatSec),
    dailyRuqyahSec,
    dailyDzikirById: mergeNestedNumberMaps(local.dailyDzikirById, remote.dailyDzikirById),
    dailyLikes: mergeFlatCountMaps(local.dailyLikes, remote.dailyLikes),
    dailyShares: mergeFlatCountMaps(local.dailyShares, remote.dailyShares),
    dailyComments: mergeFlatCountMaps(local.dailyComments, remote.dailyComments),
    dailyShareSurah: mergeNestedNumberMaps(local.dailyShareSurah, remote.dailyShareSurah),
    dailyShareAyat: mergeNestedNumberMaps(local.dailyShareAyat, remote.dailyShareAyat),
    dailyShareById: mergeNestedNumberMaps(local.dailyShareById, remote.dailyShareById),
    dailySurahVerifiedAyat: mergeVerifiedAyatMaps(
      local.dailySurahVerifiedAyat,
      remote.dailySurahVerifiedAyat
    ),
    dailyCheatFlags: mergeCheatFlagsMaps(local.dailyCheatFlags, remote.dailyCheatFlags),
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
  weekKeys: string[];
  todayLoggedIn: number;
  weekLoginDays: number;
  todayDzikir: number;
  weekDzikir: number;
  todayMurottalSec: number;
  weekMurottalSec: number;
  todayRuqyahSec: number;
  weekRuqyahSec: number;
  todayLikes: number;
  weekLikes: number;
  todayShares: number;
  weekShares: number;
  todayComments: number;
  weekComments: number;
  dailySurahSec: Record<string, Record<string, number>>;
  dailyAyatSec: Record<string, Record<string, number>>;
  dailyDzikirById: Record<string, Record<string, number>>;
  dailyShareSurah: Record<string, Record<string, number>>;
  dailyShareAyat: Record<string, Record<string, number>>;
  dailyShareById: Record<string, Record<string, number>>;
  dailySurahVerifiedAyat: Record<string, Record<string, number[]>>;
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
  let weekRuqyahSec = 0;
  let weekLikes = 0;
  let weekShares = 0;
  let weekComments = 0;

  for (const k of weekKeys) {
    if (questState.loginDays[k]) weekLoginDays += 1;
    weekDzikir += Math.max(0, Math.floor(Number(tasbih.dailyCounts?.[k] || 0)));
    weekMurottalSec += Math.max(0, Math.floor(Number(murottalStats.dailySec?.[k] || 0)));
    weekRuqyahSec += Math.max(0, Math.floor(Number(questState.dailyRuqyahSec?.[k] || 0)));
    weekLikes += Math.max(0, Math.floor(Number(questState.dailyLikes?.[k] || 0)));
    weekShares += Math.max(0, Math.floor(Number(questState.dailyShares?.[k] || 0)));
    weekComments += Math.max(0, Math.floor(Number(questState.dailyComments?.[k] || 0)));
  }

  const todayDzikir = Math.max(0, Math.floor(Number(tasbih.dailyCounts?.[todayKey] || 0)));
  const todayMurottalSec = Math.max(0, Math.floor(Number(murottalStats.dailySec?.[todayKey] || 0)));
  const todayRuqyahSec = Math.max(0, Math.floor(Number(questState.dailyRuqyahSec?.[todayKey] || 0)));
  const todayLikes = Math.max(0, Math.floor(Number(questState.dailyLikes?.[todayKey] || 0)));
  const todayShares = Math.max(0, Math.floor(Number(questState.dailyShares?.[todayKey] || 0)));
  const todayComments = Math.max(0, Math.floor(Number(questState.dailyComments?.[todayKey] || 0)));

  return {
    todayKey,
    weekKey,
    weekKeys,
    todayLoggedIn,
    weekLoginDays,
    todayDzikir,
    weekDzikir,
    todayMurottalSec,
    weekMurottalSec,
    todayRuqyahSec,
    weekRuqyahSec,
    todayLikes,
    weekLikes,
    todayShares,
    weekShares,
    todayComments,
    weekComments,
    dailySurahSec: questState.dailySurahSec || {},
    dailyAyatSec: questState.dailyAyatSec || {},
    dailyDzikirById: questState.dailyDzikirById || {},
    dailyShareSurah: questState.dailyShareSurah || {},
    dailyShareAyat: questState.dailyShareAyat || {},
    dailyShareById: questState.dailyShareById || {},
    dailySurahVerifiedAyat: questState.dailySurahVerifiedAyat || {},
  };
}

function sumSurahAyatSecForDate(
  def: QuestDefinition,
  dateKey: string,
  metrics: QuestProgressMetrics
): number {
  const surahNo = def.targetSurah;
  if (!surahNo) return 0;
  if (def.targetAyatFrom) {
    const from = def.targetAyatFrom;
    const to = def.targetAyatTo || from;
    const map = metrics.dailyAyatSec[dateKey];
    if (!map) return 0;
    let total = 0;
    for (const [k, v] of Object.entries(map)) {
      const [sStr, aStr] = k.split(':');
      if (Number(sStr) === surahNo) {
        const a = Number(aStr);
        if (a >= from && a <= to) total += Number(v) || 0;
      }
    }
    return Math.floor(total);
  }
  return Math.floor(Number(metrics.dailySurahSec[dateKey]?.[String(surahNo)] || 0));
}

export function getQuestRequiredAyatRange(
  def: QuestDefinition
): { from: number; to: number } | null {
  if (!def.targetSurah) return null;
  const maxAyat = getSurahAyatCount(def.targetSurah);
  if (maxAyat <= 0) return null;
  const from = def.targetAyatFrom ? Math.max(1, Math.min(maxAyat, def.targetAyatFrom)) : 1;
  const to = def.targetAyatTo
    ? Math.max(from, Math.min(maxAyat, def.targetAyatTo))
    : def.targetAyatFrom
      ? from
      : maxAyat;
  return { from, to };
}

export function getQuestVerifiedAyatSet(
  def: QuestDefinition,
  metrics: QuestProgressMetrics
): Set<number> {
  const verified = new Set<number>();
  if (!def.targetSurah) return verified;
  const range = getQuestRequiredAyatRange(def);
  if (!range) return verified;
  const sKey = String(def.targetSurah);
  const keys = def.period === 'daily' ? [metrics.todayKey] : metrics.weekKeys;
  for (const dk of keys) {
    const arr = metrics.dailySurahVerifiedAyat[dk]?.[sKey];
    if (!Array.isArray(arr)) continue;
    for (const raw of arr) {
      const n = Math.floor(Number(raw));
      if (n >= range.from && n <= range.to) verified.add(n);
    }
  }
  return verified;
}

export function getQuestMissingAyatNumbers(
  def: QuestDefinition,
  metrics: QuestProgressMetrics
): number[] {
  if (def.category !== 'surah' || !def.requireFullSurah || !def.targetSurah) return [];
  const range = getQuestRequiredAyatRange(def);
  if (!range) return [];
  const verified = getQuestVerifiedAyatSet(def, metrics);
  const missing: number[] = [];
  for (let i = range.from; i <= range.to; i += 1) {
    if (!verified.has(i)) missing.push(i);
  }
  return missing;
}

export function getVerifiedFullSurahNumbers(
  metrics: QuestProgressMetrics,
  period: QuestDefinition['period']
): number[] {
  const keys = period === 'daily' ? [metrics.todayKey] : metrics.weekKeys;
  const bySurah = new Map<number, Set<number>>();
  for (const dk of keys) {
    const dayMap = metrics.dailySurahVerifiedAyat[dk];
    if (!dayMap || typeof dayMap !== 'object') continue;
    for (const [sKey, arr] of Object.entries(dayMap)) {
      const sNo = Math.floor(Number(sKey));
      if (!Number.isFinite(sNo) || sNo < 1 || sNo > 114 || !Array.isArray(arr)) continue;
      const totalAyat = getSurahAyatCount(sNo);
      if (totalAyat <= 0) continue;
      let set = bySurah.get(sNo);
      if (!set) {
        set = new Set<number>();
        bySurah.set(sNo, set);
      }
      for (const raw of arr) {
        const n = Math.floor(Number(raw));
        if (n >= 1 && n <= totalAyat) set.add(n);
      }
    }
  }
  const completed: number[] = [];
  for (const [sNo, set] of bySurah.entries()) {
    const totalAyat = getSurahAyatCount(sNo);
    if (totalAyat > 0 && set.size >= totalAyat) {
      completed.push(sNo);
    }
  }
  return completed.sort((a, b) => a - b);
}

export interface ClosestSurahProgress {
  surahNo: number;
  verifiedCount: number;
  totalAyat: number;
  firstMissingAyat: number;
  ratio: number;
}

export function getClosestIncompleteSurah(
  metrics: QuestProgressMetrics,
  period: QuestDefinition['period']
): ClosestSurahProgress | null {
  const keys = period === 'daily' ? [metrics.todayKey] : metrics.weekKeys;
  const bySurah = new Map<number, Set<number>>();
  for (const dk of keys) {
    const dayMap = metrics.dailySurahVerifiedAyat[dk];
    if (!dayMap || typeof dayMap !== 'object') continue;
    for (const [sKey, arr] of Object.entries(dayMap)) {
      const sNo = Math.floor(Number(sKey));
      if (!Number.isFinite(sNo) || sNo < 1 || sNo > 114 || !Array.isArray(arr)) continue;
      const totalAyat = getSurahAyatCount(sNo);
      if (totalAyat <= 0) continue;
      let set = bySurah.get(sNo);
      if (!set) {
        set = new Set<number>();
        bySurah.set(sNo, set);
      }
      for (const raw of arr) {
        const n = Math.floor(Number(raw));
        if (n >= 1 && n <= totalAyat) set.add(n);
      }
    }
  }
  let best: ClosestSurahProgress | null = null;
  for (const [sNo, set] of bySurah.entries()) {
    const totalAyat = getSurahAyatCount(sNo);
    if (totalAyat <= 0 || set.size === 0 || set.size >= totalAyat) continue;
    const ratio = set.size / totalAyat;
    if (!best || ratio > best.ratio || (ratio === best.ratio && set.size > best.verifiedCount)) {
      let firstMissing = 1;
      for (let i = 1; i <= totalAyat; i += 1) {
        if (!set.has(i)) {
          firstMissing = i;
          break;
        }
      }
      best = {
        surahNo: sNo,
        verifiedCount: set.size,
        totalAyat,
        firstMissingAyat: firstMissing,
        ratio,
      };
    }
  }
  return best;
}

export function getQuestCurrentValue(def: QuestDefinition, metrics: QuestProgressMetrics): number {
  const keys = def.period === 'daily' ? [metrics.todayKey] : metrics.weekKeys;
  if (def.category === 'login') {
    return def.period === 'daily' ? metrics.todayLoggedIn : metrics.weekLoginDays;
  }
  if (def.category === 'dzikir') {
    return def.period === 'daily' ? metrics.todayDzikir : metrics.weekDzikir;
  }
  if (def.category === 'ruqyah') {
    return def.period === 'daily' ? metrics.todayRuqyahSec : metrics.weekRuqyahSec;
  }
  if (def.category === 'like') {
    return def.period === 'daily' ? metrics.todayLikes : metrics.weekLikes;
  }
  if (def.category === 'share') {
    if (def.targetShareKind === 'surah' && def.targetSurah) {
      return keys.reduce((sum, dk) => {
        if (def.targetAyatFrom) {
          const from = def.targetAyatFrom;
          const to = def.targetAyatTo || from;
          const map = metrics.dailyShareAyat[dk];
          if (!map) return sum;
          let daySum = 0;
          for (const [k, v] of Object.entries(map)) {
            const [sStr, aStr] = k.split(':');
            if (Number(sStr) === def.targetSurah) {
              const a = Number(aStr);
              if (a >= from && a <= to) daySum += Math.floor(Number(v) || 0);
            }
          }
          return sum + daySum;
        }
        return sum + Math.floor(Number(metrics.dailyShareSurah[dk]?.[String(def.targetSurah)] || 0));
      }, 0);
    }
    if ((def.targetShareKind === 'doa' || def.targetShareKind === 'dzikir') && def.targetItemId) {
      return keys.reduce(
        (sum, dk) => sum + Math.floor(Number(metrics.dailyShareById[dk]?.[def.targetItemId!] || 0)),
        0
      );
    }
    return def.period === 'daily' ? metrics.todayShares : metrics.weekShares;
  }
  if (def.category === 'comment') {
    return def.period === 'daily' ? metrics.todayComments : metrics.weekComments;
  }
  if (def.category === 'surah') {
    if (def.requireFullSurah && !def.targetSurah) {
      return getVerifiedFullSurahNumbers(metrics, def.period).length;
    }
    if (!def.targetSurah) {
      return def.period === 'daily' ? metrics.todayMurottalSec : metrics.weekMurottalSec;
    }
    if (def.requireFullSurah) {
      return getQuestVerifiedAyatSet(def, metrics).size;
    }
    return keys.reduce((sum, dk) => sum + sumSurahAyatSecForDate(def, dk, metrics), 0);
  }
  if (def.category === 'dzikir_item') {
    if (!def.targetDzikirId) {
      return def.period === 'daily' ? metrics.todayDzikir : metrics.weekDzikir;
    }
    return keys.reduce(
      (sum, dk) => sum + Math.floor(Number(metrics.dailyDzikirById[dk]?.[def.targetDzikirId!] || 0)),
      0
    );
  }
  return def.period === 'daily' ? metrics.todayMurottalSec : metrics.weekMurottalSec;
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
  now = new Date(),
  levelingConfig?: Partial<AppLevelingConfig> | null
): number {
  const metrics = computeQuestMetrics(questState, tasbih, murottalStats, now);
  const defs = levelingConfig ? getActiveQuests(levelingConfig, now) : QUEST_DEFINITIONS;
  let count = 0;
  for (const def of defs) {
    if (isQuestTimeLocked(def, now)) continue;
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

function parseDateKeyLocal(dateKey: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

export interface AutoCollectQuestResult {
  nextState: UserQuestState;
  collectedCount: number;
  collectedDailyCount: number;
  collectedWeeklyCount: number;
  gainedXp: number;
}

/**
 * Automatically collects any completed daily quests from previous days (before today's 00:00 reset)
 * and completed weekly quests from previous weeks (before this week's Monday 00:00 reset).
 * Keeps candidate ranges inside retention limits (28 days / 12 weeks) so rewards are never double-claimed.
 */
export function autoCollectExpiredQuests(
  questState: UserQuestState,
  tasbih: TasbihState,
  murottalStats: MurottalStats,
  levelingConfig?: Partial<AppLevelingConfig> | null,
  now = new Date()
): AutoCollectQuestResult {
  const cfg = sanitizeLevelingConfig(levelingConfig);
  if (!cfg.enabled) {
    return {
      nextState: questState,
      collectedCount: 0,
      collectedDailyCount: 0,
      collectedWeeklyCount: 0,
      gainedXp: 0,
    };
  }

  const todayKey = getTodayDateKey(now);
  const currentWeekKey = getWeekStartDateKey(now);
  const minDailyDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 28, 12, 0, 0, 0);
  const minDailyKey = getTodayDateKey(minDailyDate);
  const minWeekDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 84, 12, 0, 0, 0);
  const minWeekKey = getWeekStartDateKey(minWeekDate);

  const rawDateKeys = new Set<string>([
    ...Object.keys(questState.loginDays || {}),
    ...Object.keys(tasbih.dailyCounts || {}),
    ...Object.keys(murottalStats.dailySec || {}),
    ...Object.keys(questState.dailyRuqyahSec || {}),
    ...Object.keys(questState.dailySurahSec || {}),
    ...Object.keys(questState.dailyAyatSec || {}),
    ...Object.keys(questState.dailyDzikirById || {}),
    ...Object.keys(questState.dailyLikes || {}),
    ...Object.keys(questState.dailyShares || {}),
    ...Object.keys(questState.dailyComments || {}),
    ...Object.keys(questState.dailyShareSurah || {}),
    ...Object.keys(questState.dailyShareAyat || {}),
    ...Object.keys(questState.dailyShareById || {}),
    ...Object.keys(questState.dailySurahVerifiedAyat || {}),
  ]);

  const pastDateKeys = Array.from(rawDateKeys)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k < todayKey && k >= minDailyKey)
    .sort();

  const claimedDaily: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(questState.claimedDaily || {})) {
    claimedDaily[k] = [...list];
  }
  const claimedWeekly: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(questState.claimedWeekly || {})) {
    claimedWeekly[k] = [...list];
  }

  let collectedDailyCount = 0;
  let collectedWeeklyCount = 0;
  let gainedXp = 0;
  const pastWeekKeys = new Set<string>();

  for (const dateKey of pastDateKeys) {
    const dateObj = parseDateKeyLocal(dateKey);
    if (!dateObj) continue;

    const wk = getWeekStartDateKey(dateObj);
    if (wk < currentWeekKey && wk >= minWeekKey) {
      pastWeekKeys.add(wk);
    }

    const metrics = computeQuestMetrics(questState, tasbih, murottalStats, dateObj);
    const activeDefs = getActiveQuests(cfg, dateObj);
    const existing = new Set(claimedDaily[dateKey] || []);
    let changedDay = false;

    for (const def of activeDefs) {
      if (def.period !== 'daily') continue;
      if (existing.has(def.id)) continue;
      if (getQuestCurrentValue(def, metrics) >= def.target) {
        existing.add(def.id);
        gainedXp += def.rewardXp;
        collectedDailyCount += 1;
        changedDay = true;
      }
    }

    if (changedDay) {
      claimedDaily[dateKey] = Array.from(existing);
    }
  }

  const disabledSet = new Set(cfg.disabledBuiltinQuestIds || []);
  const weeklyDefs: QuestDefinition[] = [
    ...(cfg.customQuests || []).filter((q) => q.period === 'weekly' && q.enabled !== false),
    ...QUEST_DEFINITIONS.filter((q) => !disabledSet.has(q.id))
      .map((q) => getEffectiveBuiltinQuest(q, cfg))
      .filter((q) => q.period === 'weekly' && q.enabled !== false),
  ];

  for (const wk of Array.from(pastWeekKeys).sort()) {
    const wkDate = parseDateKeyLocal(wk);
    if (!wkDate) continue;
    const metrics = computeQuestMetrics(questState, tasbih, murottalStats, wkDate);
    const existing = new Set(claimedWeekly[wk] || []);
    let changedWeek = false;

    for (const def of weeklyDefs) {
      if (existing.has(def.id)) continue;
      if (getQuestCurrentValue(def, metrics) >= def.target) {
        existing.add(def.id);
        gainedXp += def.rewardXp;
        collectedWeeklyCount += 1;
        changedWeek = true;
      }
    }

    if (changedWeek) {
      claimedWeekly[wk] = Array.from(existing);
    }
  }

  const collectedCount = collectedDailyCount + collectedWeeklyCount;
  if (collectedCount === 0) {
    return {
      nextState: questState,
      collectedCount: 0,
      collectedDailyCount: 0,
      collectedWeeklyCount: 0,
      gainedXp: 0,
    };
  }

  return {
    nextState: sanitizeQuestState({
      ...questState,
      totalXp: questState.totalXp + gainedXp,
      claimedDaily,
      claimedWeekly,
      updatedAt: Date.now(),
    }),
    collectedCount,
    collectedDailyCount,
    collectedWeeklyCount,
    gainedXp,
  };
}

