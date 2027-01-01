/**
 * Authoritative server-side Quest & XP validation engine.
 * Keeps XP totals, claimed quest IDs, full-surah ayat checks, and cheat flags
 * strictly enforced on the server so client payloads cannot forge rewards.
 */

export const SURAH_AYAT_COUNTS: readonly number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
];

export function getServerSurahAyatCount(surahNo?: number): number {
  const n = Math.floor(Number(surahNo));
  if (!Number.isFinite(n) || n < 1 || n > 114) return 0;
  return SURAH_AYAT_COUNTS[n - 1] || 0;
}

export interface ServerQuestDefinition {
  id: string;
  period: 'daily' | 'weekly';
  category:
    | 'login'
    | 'dzikir'
    | 'murottal'
    | 'surah'
    | 'ruqyah'
    | 'dzikir_item'
    | 'like'
    | 'share'
    | 'comment';
  title: string;
  desc: string;
  target: number;
  unit: 'count' | 'seconds' | 'days';
  rewardXp: number;
  targetSurah?: number;
  targetAyatFrom?: number;
  targetAyatTo?: number;
  requireFullSurah?: boolean;
  targetDzikirId?: string;
  targetShareKind?: 'any' | 'surah' | 'doa' | 'dzikir';
  targetItemId?: string;
  targetLabel?: string;
  scheduleDays?: number[];
  autoSchedule?: boolean;
  startTime?: string;
  enabled?: boolean;
  isCustom?: boolean;
  createdAt?: number;
}

export interface ServerLevelingConfig {
  enabled: boolean;
  maxLevel: number;
  baseXp: number;
  stepXp: number;
  customQuests?: ServerQuestDefinition[];
  disabledBuiltinQuestIds?: string[];
  builtinQuestOverrides?: Record<string, ServerQuestDefinition>;
}

export const BUILTIN_QUEST_DEFINITIONS: readonly ServerQuestDefinition[] = [
  { id: 'daily_login', period: 'daily', category: 'login', title: 'Absen Login Harian', desc: 'Buka dan aktif di LenteraAyat hari ini', target: 1, unit: 'days', rewardXp: 30 },
  { id: 'daily_dzikir_33', period: 'daily', category: 'dzikir', title: 'Dzikir Ringan', desc: 'Selesaikan 33x bacaan dzikir hari ini', target: 33, unit: 'count', rewardXp: 40 },
  { id: 'daily_dzikir_100', period: 'daily', category: 'dzikir', title: 'Istiqomah Dzikir', desc: 'Selesaikan 100x bacaan dzikir hari ini', target: 100, unit: 'count', rewardXp: 85 },
  { id: 'daily_murottal_5m', period: 'daily', category: 'murottal', title: 'Simak Murottal', desc: 'Dengarkan murottal selama 5 menit hari ini', target: 300, unit: 'seconds', rewardXp: 50 },
  { id: 'daily_murottal_15m', period: 'daily', category: 'murottal', title: 'Hati Tenang dengan Murottal', desc: 'Dengarkan murottal selama 15 menit hari ini', target: 900, unit: 'seconds', rewardXp: 95 },
  { id: 'daily_surah_full_1', period: 'daily', category: 'surah', title: 'Putar 1 Surah Full', desc: 'Dengarkan 1 surah lengkap tanpa loncat, bisu, atau kecepatan > 1.25x', target: 1, unit: 'count', rewardXp: 100, requireFullSurah: true, targetLabel: 'Bebas pilih surah' },
  { id: 'daily_like_3', period: 'daily', category: 'like', title: 'Apresiasi Kebaikan', desc: 'Berikan Like pada 3 kiriman, doa, atau komentar hari ini', target: 3, unit: 'count', rewardXp: 35 },
  { id: 'daily_comment_2', period: 'daily', category: 'comment', title: 'Sapa & Komentar Baik', desc: 'Tulis 2 komentar atau balasan bermanfaat hari ini', target: 2, unit: 'count', rewardXp: 45 },
  { id: 'daily_share_1', period: 'daily', category: 'share', title: 'Bagikan Inspirasi', desc: 'Bagikan 1 ayat, doa, dzikir, atau kutipan hari ini', target: 1, unit: 'count', rewardXp: 40 },
  { id: 'weekly_login_5', period: 'weekly', category: 'login', title: 'Hadir 5 Hari', desc: 'Login pada 5 hari berbeda minggu ini', target: 5, unit: 'days', rewardXp: 180 },
  { id: 'weekly_login_7', period: 'weekly', category: 'login', title: 'Pekan Penuh Istiqomah', desc: 'Login setiap hari selama 7 hari minggu ini', target: 7, unit: 'days', rewardXp: 320 },
  { id: 'weekly_dzikir_500', period: 'weekly', category: 'dzikir', title: 'Dzikir Mingguan 500x', desc: 'Kumpulkan 500x dzikir minggu ini', target: 500, unit: 'count', rewardXp: 240 },
  { id: 'weekly_dzikir_1000', period: 'weekly', category: 'dzikir', title: 'Dzikir Mingguan 1.000x', desc: 'Kumpulkan 1.000x dzikir minggu ini', target: 1000, unit: 'count', rewardXp: 460 },
  { id: 'weekly_murottal_60m', period: 'weekly', category: 'murottal', title: 'Murottal 60 Menit', desc: 'Dengarkan murottal 60 menit minggu ini', target: 3600, unit: 'seconds', rewardXp: 280 },
  { id: 'weekly_murottal_180m', period: 'weekly', category: 'murottal', title: 'Murottal 3 Jam', desc: 'Dengarkan murottal 3 jam minggu ini', target: 10800, unit: 'seconds', rewardXp: 540 },
  { id: 'weekly_surah_full_3', period: 'weekly', category: 'surah', title: 'Tuntaskan 3 Surah Full', desc: 'Dengarkan 3 surah berbeda secara penuh minggu ini', target: 3, unit: 'count', rewardXp: 320, requireFullSurah: true, targetLabel: '3 surah berbeda' },
  { id: 'weekly_like_15', period: 'weekly', category: 'like', title: 'Penebar Apresiasi', desc: 'Berikan 15 Like minggu ini', target: 15, unit: 'count', rewardXp: 160 },
  { id: 'weekly_comment_10', period: 'weekly', category: 'comment', title: 'Aktif Berdiskusi Baik', desc: 'Tulis 10 komentar minggu ini', target: 10, unit: 'count', rewardXp: 220 },
  { id: 'weekly_share_5', period: 'weekly', category: 'share', title: 'Syiar & Berbagi', desc: 'Bagikan 5 inspirasi minggu ini', target: 5, unit: 'count', rewardXp: 190 },
];

export interface CheatFlagEntry {
  seeks: number;
  speedHacks: number;
  mutedBlocks: number;
  lastReason?: string;
  lastAt?: number;
}

export interface NormalizedQuestState {
  totalXp: number;
  claimedDaily: Record<string, string[]>;
  claimedWeekly: Record<string, string[]>;
  loginDays: Record<string, boolean>;
  dailySurahSec: Record<string, Record<string, number>>;
  dailyAyatSec: Record<string, Record<string, number>>;
  dailyRuqyahSec: Record<string, number>;
  dailyDzikirById: Record<string, Record<string, number>>;
  dailyLikes: Record<string, number>;
  dailyShares: Record<string, number>;
  dailyComments: Record<string, number>;
  dailyShareSurah: Record<string, Record<string, number>>;
  dailyShareAyat: Record<string, Record<string, number>>;
  dailyShareById: Record<string, Record<string, number>>;
  dailySurahVerifiedAyat: Record<string, Record<string, number[]>>;
  dailyCheatFlags: Record<string, CheatFlagEntry>;
  updatedAt: number;
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CHEAT_REASONS = new Set(['seek', 'speed', 'muted']);

function toClientNowDate(tzOffsetMin?: number): Date {
  // JS getTimezoneOffset() returns UTC - local in minutes (WIB = -420)
  const raw = Number(tzOffsetMin);
  if (!Number.isFinite(raw)) return new Date();
  const clamped = Math.max(-840, Math.min(840, Math.round(raw)));
  return new Date(Date.now() - clamped * 60_000);
}

export function getDateKeyUTC(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekStartDateKeyUTC(d: Date): string {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = copy.getUTCDay(); // 0=Sun, 1=Mon
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  copy.setUTCDate(copy.getUTCDate() + diffToMon);
  return getDateKeyUTC(copy);
}

export function getCurrentWeekDateKeysUTC(d: Date): string[] {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = copy.getUTCDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  copy.setUTCDate(copy.getUTCDate() + diffToMon);
  const out: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(Date.UTC(copy.getUTCFullYear(), copy.getUTCMonth(), copy.getUTCDate() + i));
    out.push(getDateKeyUTC(cur));
  }
  return out;
}

function pruneMap<T>(record: Record<string, T>, keep: number): Record<string, T> {
  const keys = Object.keys(record).sort();
  if (keys.length <= keep) return record;
  const out: Record<string, T> = {};
  for (const k of keys.slice(keys.length - keep)) out[k] = record[k];
  return out;
}

function cleanNestedSec(raw: unknown, maxPerKey = 86400): Record<string, Record<string, number>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, Record<string, number>> = {};
  for (const [dk, inner] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_RE.test(dk) || !inner || typeof inner !== 'object') continue;
    const ci: Record<string, number> = {};
    for (const [k, v] of Object.entries(inner as Record<string, unknown>)) {
      const n = Math.min(maxPerKey, Math.max(0, Number(v) || 0));
      if (n > 0) ci[k.slice(0, 120)] = Math.round(n * 10) / 10;
    }
    if (Object.keys(ci).length > 0) out[dk] = ci;
  }
  return pruneMap(out, 25);
}

function cleanFlatNumberMap(raw: unknown, maxVal = 86400, isInt = false): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [dk, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_RE.test(dk)) continue;
    const num = Math.min(maxVal, Math.max(0, Number(v) || 0));
    const cleaned = isInt ? Math.floor(num) : Math.round(num * 10) / 10;
    if (cleaned > 0) out[dk] = cleaned;
  }
  return pruneMap(out, 30);
}

function cleanClaimedMap(raw: unknown, keep: number): Record<string, string[]> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string[]> = {};
  for (const [dk, arr] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_RE.test(dk) || !Array.isArray(arr)) continue;
    const uniq = Array.from(new Set(arr.map((x) => String(x).slice(0, 80)).filter(Boolean)));
    if (uniq.length > 0) out[dk] = uniq;
  }
  return pruneMap(out, keep);
}

function cleanVerifiedAyat(raw: unknown): Record<string, Record<string, number[]>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, Record<string, number[]>> = {};
  for (const [dk, inner] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_RE.test(dk) || !inner || typeof inner !== 'object') continue;
    const cs: Record<string, number[]> = {};
    for (const [sKey, arr] of Object.entries(inner as Record<string, unknown>)) {
      const sNo = Math.floor(Number(sKey));
      const maxAyat = getServerSurahAyatCount(sNo);
      if (maxAyat <= 0 || !Array.isArray(arr)) continue;
      const uniq = Array.from(
        new Set(
          arr
            .map((v) => Math.floor(Number(v)))
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= maxAyat)
        )
      ).sort((a, b) => a - b);
      if (uniq.length > 0) cs[String(sNo)] = uniq;
    }
    if (Object.keys(cs).length > 0) out[dk] = cs;
  }
  return pruneMap(out, 25);
}

function cleanCheatFlags(raw: unknown): Record<string, CheatFlagEntry> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, CheatFlagEntry> = {};
  for (const [dk, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_RE.test(dk) || !val || typeof val !== 'object') continue;
    const f = val as Record<string, unknown>;
    const seeks = Math.max(0, Math.min(9999, Math.floor(Number(f.seeks) || 0)));
    const speedHacks = Math.max(0, Math.min(9999, Math.floor(Number(f.speedHacks) || 0)));
    const mutedBlocks = Math.max(0, Math.min(9999, Math.floor(Number(f.mutedBlocks) || 0)));
    if (seeks + speedHacks + mutedBlocks <= 0) continue;
    out[dk] = {
      seeks,
      speedHacks,
      mutedBlocks,
      lastReason:
        typeof f.lastReason === 'string' && VALID_CHEAT_REASONS.has(f.lastReason)
          ? f.lastReason
          : undefined,
      lastAt: Math.max(0, Number(f.lastAt) || 0) || undefined,
    };
  }
  return pruneMap(out, 14);
}

export function normalizeQuestState(raw: unknown): NormalizedQuestState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const loginDays: Record<string, boolean> = {};
  if (obj.loginDays && typeof obj.loginDays === 'object') {
    for (const [dk, v] of Object.entries(obj.loginDays as Record<string, unknown>)) {
      if (DATE_KEY_RE.test(dk) && v) loginDays[dk] = true;
    }
  }
  return {
    totalXp: Math.max(0, Math.floor(Number(obj.totalXp) || 0)),
    claimedDaily: cleanClaimedMap(obj.claimedDaily, 30),
    claimedWeekly: cleanClaimedMap(obj.claimedWeekly, 16),
    loginDays: pruneMap(loginDays, 45),
    dailySurahSec: cleanNestedSec(obj.dailySurahSec, 86400),
    dailyAyatSec: cleanNestedSec(obj.dailyAyatSec, 86400),
    dailyRuqyahSec: cleanFlatNumberMap(obj.dailyRuqyahSec, 86400, false),
    dailyDzikirById: cleanNestedSec(obj.dailyDzikirById, 100000),
    dailyLikes: cleanFlatNumberMap(obj.dailyLikes, 5000, true),
    dailyShares: cleanFlatNumberMap(obj.dailyShares, 5000, true),
    dailyComments: cleanFlatNumberMap(obj.dailyComments, 5000, true),
    dailyShareSurah: cleanNestedSec(obj.dailyShareSurah, 5000),
    dailyShareAyat: cleanNestedSec(obj.dailyShareAyat, 5000),
    dailyShareById: cleanNestedSec(obj.dailyShareById, 5000),
    dailySurahVerifiedAyat: cleanVerifiedAyat(obj.dailySurahVerifiedAyat),
    dailyCheatFlags: cleanCheatFlags(obj.dailyCheatFlags),
    updatedAt: Math.max(0, Number(obj.updatedAt) || 0),
  };
}

function mergeNestedMax(
  a: Record<string, Record<string, number>>,
  b: Record<string, Record<string, number>>
): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const dates = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const dk of dates) {
    const ma = a[dk] || {};
    const mb = b[dk] || {};
    const keys = new Set([...Object.keys(ma), ...Object.keys(mb)]);
    const merged: Record<string, number> = {};
    for (const k of keys) {
      merged[k] = Math.max(Number(ma[k] || 0), Number(mb[k] || 0));
    }
    out[dk] = merged;
  }
  return pruneMap(out, 25);
}

function mergeFlatMax(
  a: Record<string, number>,
  b: Record<string, number>
): Record<string, number> {
  const out: Record<string, number> = {};
  const dates = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const dk of dates) {
    out[dk] = Math.max(Number(a[dk] || 0), Number(b[dk] || 0));
  }
  return pruneMap(out, 30);
}

/**
 * Merges incoming client progress with the server's authoritative quest state.
 * - Client can NEVER increase totalXp, claimedDaily, or claimedWeekly directly.
 * - Client can NEVER erase or reduce dailyCheatFlags.
 * - Verified ayats are validated against real per-surah counts and burst-limited
 *   against elapsed wall time when an existing server snapshot is present.
 */
export function mergeAuthoritativeQuestState(
  existingRaw: unknown,
  incomingRaw: unknown,
  elapsedMsSinceLastSync: number
): NormalizedQuestState {
  const existing = normalizeQuestState(existingRaw);
  const incoming = normalizeQuestState(incomingRaw);
  const hasExisting = Boolean(existingRaw && typeof existingRaw === 'object');

  // Monotonic cheat flags (cannot be erased by client)
  const mergedCheatFlags: Record<string, CheatFlagEntry> = {};
  const flagDates = new Set([
    ...Object.keys(existing.dailyCheatFlags),
    ...Object.keys(incoming.dailyCheatFlags),
  ]);
  for (const dk of flagDates) {
    const a = existing.dailyCheatFlags[dk];
    const b = incoming.dailyCheatFlags[dk];
    const seeks = Math.max(a?.seeks || 0, b?.seeks || 0);
    const speedHacks = Math.max(a?.speedHacks || 0, b?.speedHacks || 0);
    const mutedBlocks = Math.max(a?.mutedBlocks || 0, b?.mutedBlocks || 0);
    if (seeks + speedHacks + mutedBlocks <= 0) continue;
    const newest = (b?.lastAt || 0) >= (a?.lastAt || 0) ? b : a;
    mergedCheatFlags[dk] = {
      seeks,
      speedHacks,
      mutedBlocks,
      lastReason: newest?.lastReason,
      lastAt: newest?.lastAt,
    };
  }

  // Verified ayats: union with burst protection on repeated syncs
  const mergedVerified: Record<string, Record<string, number[]>> = {};
  const allDates = new Set([
    ...Object.keys(existing.dailySurahVerifiedAyat),
    ...Object.keys(incoming.dailySurahVerifiedAyat),
  ]);
  const maxNewBudget = hasExisting
    ? Math.max(30, Math.ceil(Math.max(0, elapsedMsSinceLastSync) / 1500) + 15)
    : 6236;
  let newAyatAdded = 0;

  for (const dk of Array.from(allDates).sort()) {
    const ea = existing.dailySurahVerifiedAyat[dk] || {};
    const ia = incoming.dailySurahVerifiedAyat[dk] || {};
    const surahs = new Set([...Object.keys(ea), ...Object.keys(ia)]);
    const dayMerged: Record<string, number[]> = {};
    for (const sKey of surahs) {
      const sNo = Math.floor(Number(sKey));
      const maxAyat = getServerSurahAyatCount(sNo);
      if (maxAyat <= 0) continue;
      const baseSet = new Set((ea[sKey] || []).filter((n) => n >= 1 && n <= maxAyat));
      for (const n of ia[sKey] || []) {
        if (n < 1 || n > maxAyat || baseSet.has(n)) continue;
        if (newAyatAdded >= maxNewBudget) break;
        baseSet.add(n);
        newAyatAdded += 1;
      }
      if (baseSet.size > 0) {
        dayMerged[String(sNo)] = Array.from(baseSet).sort((x, y) => x - y);
      }
    }
    if (Object.keys(dayMerged).length > 0) mergedVerified[dk] = dayMerged;
  }

  return {
    // STRICT: Only server /api/quests/claim* can mutate XP & claimed lists
    totalXp: existing.totalXp,
    claimedDaily: existing.claimedDaily,
    claimedWeekly: existing.claimedWeekly,
    loginDays: pruneMap({ ...incoming.loginDays, ...existing.loginDays }, 45),
    dailySurahSec: mergeNestedMax(existing.dailySurahSec, incoming.dailySurahSec),
    dailyAyatSec: mergeNestedMax(existing.dailyAyatSec, incoming.dailyAyatSec),
    dailyRuqyahSec: mergeFlatMax(existing.dailyRuqyahSec, incoming.dailyRuqyahSec),
    dailyDzikirById: mergeNestedMax(existing.dailyDzikirById, incoming.dailyDzikirById),
    dailyLikes: mergeFlatMax(existing.dailyLikes, incoming.dailyLikes),
    dailyShares: mergeFlatMax(existing.dailyShares, incoming.dailyShares),
    dailyComments: mergeFlatMax(existing.dailyComments, incoming.dailyComments),
    dailyShareSurah: mergeNestedMax(existing.dailyShareSurah, incoming.dailyShareSurah),
    dailyShareAyat: mergeNestedMax(existing.dailyShareAyat, incoming.dailyShareAyat),
    dailyShareById: mergeNestedMax(existing.dailyShareById, incoming.dailyShareById),
    dailySurahVerifiedAyat: pruneMap(mergedVerified, 25),
    dailyCheatFlags: pruneMap(mergedCheatFlags, 14),
    updatedAt: Date.now(),
  };
}

export function getActiveServerQuests(
  cfg: ServerLevelingConfig,
  nowDate: Date
): ServerQuestDefinition[] {
  const disabledSet = new Set(cfg.disabledBuiltinQuestIds || []);
  const overrides = cfg.builtinQuestOverrides || {};
  const isDayActive = (q: ServerQuestDefinition) => {
    if (q.enabled === false) return false;
    if (!q.autoSchedule) return true;
    const days = Array.isArray(q.scheduleDays) ? q.scheduleDays : [];
    if (days.length === 0 || days.length >= 7) return true;
    return days.includes(nowDate.getUTCDay());
  };
  const builtins = BUILTIN_QUEST_DEFINITIONS.filter((q) => !disabledSet.has(q.id))
    .map((q) => {
      const ov = overrides[q.id];
      return ov ? { ...ov, id: q.id, isCustom: false } : q;
    })
    .filter(isDayActive);
  const customs = (cfg.customQuests || []).filter(isDayActive);
  return [...customs, ...builtins];
}

function isQuestTimeLockedServer(def: ServerQuestDefinition, nowDate: Date): boolean {
  const st = String(def.startTime || '').trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(st)) return false;
  const [hStr, mStr] = st.split(':');
  const unlockMin = Number(hStr) * 60 + Number(mStr);
  const curMin = nowDate.getUTCHours() * 60 + nowDate.getUTCMinutes();
  return curMin < unlockMin;
}

export function computeServerLevel(
  totalXp: number,
  cfg: ServerLevelingConfig
): number {
  let lv = 1;
  let rem = Math.max(0, Math.floor(totalXp));
  while (lv < cfg.maxLevel) {
    const need = cfg.baseXp + (lv - 1) * cfg.stepXp;
    if (rem < need) break;
    rem -= need;
    lv += 1;
  }
  return lv;
}

function getQuestValueServer(
  def: ServerQuestDefinition,
  qs: NormalizedQuestState,
  tasbih: Record<string, unknown> | null,
  murotal: Record<string, unknown> | null,
  todayKey: string,
  weekKeys: string[]
): number {
  const keys = def.period === 'daily' ? [todayKey] : weekKeys;
  const dailyCounts = (tasbih?.dailyCounts && typeof tasbih.dailyCounts === 'object'
    ? tasbih.dailyCounts
    : {}) as Record<string, number>;
  const murotalDaily = (murotal?.dailySec && typeof murotal.dailySec === 'object'
    ? murotal.dailySec
    : {}) as Record<string, number>;

  if (def.category === 'login') {
    return def.period === 'daily'
      ? qs.loginDays[todayKey]
        ? 1
        : 0
      : weekKeys.filter((k) => Boolean(qs.loginDays[k])).length;
  }
  if (def.category === 'dzikir') {
    return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(dailyCounts[k] || 0))), 0);
  }
  if (def.category === 'ruqyah') {
    return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(qs.dailyRuqyahSec[k] || 0))), 0);
  }
  if (def.category === 'like') {
    return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(qs.dailyLikes[k] || 0))), 0);
  }
  if (def.category === 'comment') {
    return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(qs.dailyComments[k] || 0))), 0);
  }
  if (def.category === 'share') {
    if (def.targetShareKind === 'surah' && def.targetSurah) {
      return keys.reduce((sum, dk) => {
        if (def.targetAyatFrom) {
          const from = def.targetAyatFrom;
          const to = def.targetAyatTo || from;
          const map = qs.dailyShareAyat[dk] || {};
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
        return sum + Math.floor(Number(qs.dailyShareSurah[dk]?.[String(def.targetSurah)] || 0));
      }, 0);
    }
    if ((def.targetShareKind === 'doa' || def.targetShareKind === 'dzikir') && def.targetItemId) {
      return keys.reduce(
        (sum, dk) => sum + Math.floor(Number(qs.dailyShareById[dk]?.[def.targetItemId!] || 0)),
        0
      );
    }
    return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(qs.dailyShares[k] || 0))), 0);
  }
  if (def.category === 'dzikir_item') {
    if (!def.targetDzikirId) {
      return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(dailyCounts[k] || 0))), 0);
    }
    return keys.reduce(
      (s, k) => s + Math.floor(Number(qs.dailyDzikirById[k]?.[def.targetDzikirId!] || 0)),
      0
    );
  }
  if (def.category === 'surah') {
    if (def.requireFullSurah && !def.targetSurah) {
      const bySurah = new Map<number, Set<number>>();
      for (const dk of keys) {
        const dayMap = qs.dailySurahVerifiedAyat[dk] || {};
        for (const [sKey, arr] of Object.entries(dayMap)) {
          const sNo = Math.floor(Number(sKey));
          const maxAyat = getServerSurahAyatCount(sNo);
          if (maxAyat <= 0 || !Array.isArray(arr)) continue;
          let set = bySurah.get(sNo);
          if (!set) {
            set = new Set();
            bySurah.set(sNo, set);
          }
          for (const raw of arr) {
            const n = Math.floor(Number(raw));
            if (n >= 1 && n <= maxAyat) set.add(n);
          }
        }
      }
      let fullCount = 0;
      for (const [sNo, set] of bySurah.entries()) {
        if (set.size >= getServerSurahAyatCount(sNo)) fullCount += 1;
      }
      return fullCount;
    }
    if (!def.targetSurah) {
      return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(murotalDaily[k] || 0))), 0);
    }
    const maxAyat = getServerSurahAyatCount(def.targetSurah);
    if (def.requireFullSurah && maxAyat > 0) {
      const from = def.targetAyatFrom ? Math.max(1, Math.min(maxAyat, def.targetAyatFrom)) : 1;
      const to = def.targetAyatTo
        ? Math.max(from, Math.min(maxAyat, def.targetAyatTo))
        : def.targetAyatFrom
          ? from
          : maxAyat;
      const verified = new Set<number>();
      for (const dk of keys) {
        const arr = qs.dailySurahVerifiedAyat[dk]?.[String(def.targetSurah)];
        if (!Array.isArray(arr)) continue;
        for (const raw of arr) {
          const n = Math.floor(Number(raw));
          if (n >= from && n <= to) verified.add(n);
        }
      }
      return verified.size;
    }
    return keys.reduce((sum, dk) => {
      if (def.targetAyatFrom) {
        const from = def.targetAyatFrom;
        const to = def.targetAyatTo || from;
        const map = qs.dailyAyatSec[dk] || {};
        let t = 0;
        for (const [k, v] of Object.entries(map)) {
          const [sStr, aStr] = k.split(':');
          if (Number(sStr) === def.targetSurah) {
            const a = Number(aStr);
            if (a >= from && a <= to) t += Number(v) || 0;
          }
        }
        return sum + Math.floor(t);
      }
      return sum + Math.floor(Number(qs.dailySurahSec[dk]?.[String(def.targetSurah)] || 0));
    }, 0);
  }
  return keys.reduce((s, k) => s + Math.max(0, Math.floor(Number(murotalDaily[k] || 0))), 0);
}

export type ClaimQuestOutcome =
  | {
      ok: true;
      claimedIds: string[];
      gainedXp: number;
      totalXp: number;
      prevLevel: number;
      level: number;
      questState: NormalizedQuestState;
    }
  | { ok: false; status: number; error: string };

export function executeServerClaimQuest(params: {
  questId: string;
  leveling: ServerLevelingConfig;
  questStateRaw: unknown;
  tasbih: Record<string, unknown> | null;
  murotal: Record<string, unknown> | null;
  tzOffsetMin?: number;
}): ClaimQuestOutcome {
  if (!params.leveling.enabled) {
    return { ok: false, status: 403, error: 'LEVELING_DISABLED' };
  }
  const nowDate = toClientNowDate(params.tzOffsetMin);
  const todayKey = getDateKeyUTC(nowDate);
  const weekKey = getWeekStartDateKeyUTC(nowDate);
  const weekKeys = getCurrentWeekDateKeysUTC(nowDate);

  const def = getActiveServerQuests(params.leveling, nowDate).find((q) => q.id === params.questId);
  if (!def) return { ok: false, status: 404, error: 'QUEST_NOT_FOUND' };
  if (isQuestTimeLockedServer(def, nowDate)) {
    return { ok: false, status: 403, error: 'QUEST_LOCKED' };
  }

  const qs = normalizeQuestState(params.questStateRaw);
  const already =
    def.period === 'daily'
      ? (qs.claimedDaily[todayKey] || []).includes(def.id)
      : (qs.claimedWeekly[weekKey] || []).includes(def.id);
  if (already) return { ok: false, status: 409, error: 'ALREADY_CLAIMED' };

  const current = getQuestValueServer(def, qs, params.tasbih, params.murotal, todayKey, weekKeys);
  if (current < def.target) {
    return { ok: false, status: 400, error: 'QUEST_INCOMPLETE' };
  }

  const prevLevel = computeServerLevel(qs.totalXp, params.leveling);
  const nextXp = qs.totalXp + def.rewardXp;
  const level = computeServerLevel(nextXp, params.leveling);

  const nextState: NormalizedQuestState = {
    ...qs,
    totalXp: nextXp,
    claimedDaily:
      def.period === 'daily'
        ? {
            ...qs.claimedDaily,
            [todayKey]: Array.from(new Set([...(qs.claimedDaily[todayKey] || []), def.id])),
          }
        : qs.claimedDaily,
    claimedWeekly:
      def.period === 'weekly'
        ? {
            ...qs.claimedWeekly,
            [weekKey]: Array.from(new Set([...(qs.claimedWeekly[weekKey] || []), def.id])),
          }
        : qs.claimedWeekly,
    updatedAt: Date.now(),
  };

  return {
    ok: true,
    claimedIds: [def.id],
    gainedXp: def.rewardXp,
    totalXp: nextXp,
    prevLevel,
    level,
    questState: nextState,
  };
}

export function executeServerClaimAllQuests(params: {
  leveling: ServerLevelingConfig;
  questStateRaw: unknown;
  tasbih: Record<string, unknown> | null;
  murotal: Record<string, unknown> | null;
  tzOffsetMin?: number;
}): ClaimQuestOutcome {
  if (!params.leveling.enabled) {
    return { ok: false, status: 403, error: 'LEVELING_DISABLED' };
  }
  const nowDate = toClientNowDate(params.tzOffsetMin);
  const todayKey = getDateKeyUTC(nowDate);
  const weekKey = getWeekStartDateKeyUTC(nowDate);
  const weekKeys = getCurrentWeekDateKeysUTC(nowDate);

  const qs = normalizeQuestState(params.questStateRaw);
  const ready = getActiveServerQuests(params.leveling, nowDate).filter((def) => {
    if (isQuestTimeLockedServer(def, nowDate)) return false;
    const claimed =
      def.period === 'daily'
        ? (qs.claimedDaily[todayKey] || []).includes(def.id)
        : (qs.claimedWeekly[weekKey] || []).includes(def.id);
    if (claimed) return false;
    return getQuestValueServer(def, qs, params.tasbih, params.murotal, todayKey, weekKeys) >= def.target;
  });

  if (ready.length === 0) {
    return { ok: false, status: 400, error: 'NOTHING_TO_CLAIM' };
  }

  const gainedXp = ready.reduce((sum, q) => sum + q.rewardXp, 0);
  const prevLevel = computeServerLevel(qs.totalXp, params.leveling);
  const nextXp = qs.totalXp + gainedXp;
  const level = computeServerLevel(nextXp, params.leveling);
  const dailyIds = ready.filter((q) => q.period === 'daily').map((q) => q.id);
  const weeklyIds = ready.filter((q) => q.period === 'weekly').map((q) => q.id);

  const nextState: NormalizedQuestState = {
    ...qs,
    totalXp: nextXp,
    claimedDaily:
      dailyIds.length > 0
        ? {
            ...qs.claimedDaily,
            [todayKey]: Array.from(new Set([...(qs.claimedDaily[todayKey] || []), ...dailyIds])),
          }
        : qs.claimedDaily,
    claimedWeekly:
      weeklyIds.length > 0
        ? {
            ...qs.claimedWeekly,
            [weekKey]: Array.from(new Set([...(qs.claimedWeekly[weekKey] || []), ...weeklyIds])),
          }
        : qs.claimedWeekly,
    updatedAt: Date.now(),
  };

  return {
    ok: true,
    claimedIds: ready.map((q) => q.id),
    gainedXp,
    totalXp: nextXp,
    prevLevel,
    level,
    questState: nextState,
  };
}
