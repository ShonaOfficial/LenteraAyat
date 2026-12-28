export const HIJRI_MONTHS_ID = [
  'Muharram',
  'Safar',
  'Rabiul Awal',
  'Rabiul Akhir',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  "Sya'ban",
  'Ramadhan',
  'Syawal',
  "Dzulqa'dah",
  'Dzulhijjah',
] as const;

export const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const SUNNAH_BEKAM_HIJRI_DAYS = [17, 19, 21] as const;

/** Days highlighted as most preferred in HR. Ibnu Majah no. 3487: Senin (1), Selasa (2), Kamis (4). */
export const PRIORITY_WEEKDAYS = [1, 2, 4] as const;

export interface HijriDateInfo {
  day: number;
  month: number; // 1..12
  monthName: string;
  year: number;
  label: string;
  monthYearLabel: string;
}

export interface SunnahBekamEntry {
  dateKey: string; // YYYY-MM-DD (local Masehi)
  date: Date;
  weekdayIdx: number;
  weekdayName: string;
  masehiLabel: string;
  hijri: HijriDateInfo;
  isSunnahDate: boolean;
  isPriorityDay: boolean;
  dayDiff: number; // 0 = today, positive = future, negative = past
}

let cachedFormatter: Intl.DateTimeFormat | null | undefined;

function getHijriFormatter(): Intl.DateTimeFormat | null {
  if (cachedFormatter !== undefined) return cachedFormatter;
  for (const cal of ['islamic-umalqura', 'islamic', 'islamic-civil']) {
    try {
      const fmt = new Intl.DateTimeFormat(`en-u-ca-${cal}`, {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      });
      // Sanity probe
      fmt.formatToParts(new Date('2026-12-28T12:00:00Z'));
      cachedFormatter = fmt;
      return fmt;
    } catch {
      // Try next calendar identifier
    }
  }
  cachedFormatter = null;
  return null;
}

/**
 * Convert a Date to local YYYY-MM-DD without UTC timezone drift.
 */
export function toDateInputKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse YYYY-MM-DD into a local midday Date (immune to DST midnight shifts).
 */
export function parseDateInputKey(key: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
}

export function getLocalTodayMidday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

export function formatMasehiLong(date: Date): string {
  const dayName = DAYS_ID[date.getDay()] || '';
  const monthName = MONTHS_ID[date.getMonth()] || '';
  return `${dayName}, ${date.getDate()} ${monthName} ${date.getFullYear()}`;
}

export function formatMasehiShort(date: Date): string {
  const monthName = MONTHS_ID[date.getMonth()] || '';
  return `${date.getDate()} ${monthName} ${date.getFullYear()}`;
}

/**
 * Convert a Gregorian Date into Hijriah date info using Umm al-Qura calendar.
 * `hijriOffset` shifts the calendar by -2..+2 days to align with local/Kemenag RI ru'yatul hilal.
 */
export function getHijriDate(date: Date, hijriOffset = 0): HijriDateInfo {
  const shifted = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + hijriOffset,
    12,
    0,
    0,
    0
  );

  const fmt = getHijriFormatter();
  let day = 1;
  let month = 1;
  let year = 1448;

  if (fmt) {
    const parts = fmt.formatToParts(shifted);
    const dPart = parts.find((p) => p.type === 'day')?.value;
    const mPart = parts.find((p) => p.type === 'month')?.value;
    const yPart = parts.find((p) => p.type === 'year')?.value;
    if (dPart) day = Math.max(1, Math.min(30, parseInt(dPart, 10) || 1));
    if (mPart) month = Math.max(1, Math.min(12, parseInt(mPart, 10) || 1));
    if (yPart) year = parseInt(yPart, 10) || year;
  }

  const monthName = HIJRI_MONTHS_ID[month - 1] || 'Muharram';
  const monthYearLabel = `${monthName} ${year} H`;
  return {
    day,
    month,
    monthName,
    year,
    label: `${day} ${monthYearLabel}`,
    monthYearLabel,
  };
}

export function isSunnahBekamDay(hijriDay: number): boolean {
  return (SUNNAH_BEKAM_HIJRI_DAYS as readonly number[]).includes(hijriDay);
}

export function isPriorityBekamWeekday(weekdayIdx: number): boolean {
  return (PRIORITY_WEEKDAYS as readonly number[]).includes(weekdayIdx);
}

/**
 * Build list of upcoming Sunnah bekam dates (17, 19, 21 Hijriah) starting from today.
 * Includes the past 7 days optionally so users can quickly log a recent session.
 */
export function buildSunnahBekamSchedule(options: {
  monthsAhead?: number;
  hijriOffset?: number;
  includeRecentDays?: number;
}): SunnahBekamEntry[] {
  const { monthsAhead = 6, hijriOffset = 0, includeRecentDays = 0 } = options;
  const today = getLocalTodayMidday();
  const totalDays = Math.round(monthsAhead * 30.5) + 4;
  const results: SunnahBekamEntry[] = [];

  for (let offset = -includeRecentDays; offset <= totalDays; offset++) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12, 0, 0, 0);
    const hijri = getHijriDate(dt, hijriOffset);
    if (!isSunnahBekamDay(hijri.day)) continue;
    const weekdayIdx = dt.getDay();
    results.push({
      dateKey: toDateInputKey(dt),
      date: dt,
      weekdayIdx,
      weekdayName: DAYS_ID[weekdayIdx] || '',
      masehiLabel: formatMasehiLong(dt),
      hijri,
      isSunnahDate: true,
      isPriorityDay: isPriorityBekamWeekday(weekdayIdx),
      dayDiff: offset,
    });
  }

  return results;
}
