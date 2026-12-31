import type { ThemeAutoMode, ThemeMode } from '../types';
import { getTodayDateKey, readJsonStorage, writeJsonStorage } from './helpers';

export interface SunTimesInfo {
  dateKey: string;
  cityId: string;
  sunrise: string; // HH:MM
  sunset: string;  // HH:MM
}

export const SUN_TIMES_CACHE_KEY = 'lentera_sun_times_v1';

export const DEFAULT_SUN_TIMES: Pick<SunTimesInfo, 'sunrise' | 'sunset'> = {
  sunrise: '06:00',
  sunset: '18:00',
};

function parseHHMMToMinutes(hhmm?: string): number | null {
  const clean = (hhmm || '').split(' ')[0].trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function cleanSunClock(raw?: string): string {
  const clean = (raw || '').split(' ')[0].trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export function readCachedSunTimes(cityId: string): SunTimesInfo | null {
  const cached = readJsonStorage<SunTimesInfo | null>(SUN_TIMES_CACHE_KEY, null);
  if (
    cached &&
    cached.dateKey === getTodayDateKey() &&
    cached.cityId === cityId &&
    cached.sunrise &&
    cached.sunset
  ) {
    return cached;
  }
  return null;
}

export function writeCachedSunTimes(info: SunTimesInfo): void {
  writeJsonStorage(SUN_TIMES_CACHE_KEY, info);
}

export function isNightBySun(
  sun: Pick<SunTimesInfo, 'sunrise' | 'sunset'> | null,
  now = new Date()
): boolean {
  const sunriseMin = parseHHMMToMinutes(sun?.sunrise) ?? parseHHMMToMinutes(DEFAULT_SUN_TIMES.sunrise)!;
  const sunsetMin = parseHHMMToMinutes(sun?.sunset) ?? parseHHMMToMinutes(DEFAULT_SUN_TIMES.sunset)!;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return nowMin < sunriseMin || nowMin >= sunsetMin;
}

export function getThemeColorMeta(mode: ThemeMode): string {
  switch (mode) {
    case 'theme-night':
      return '#051f1e';
    case 'theme-sepia':
      return '#efe4cd';
    case 'theme-liquid':
      return '#dbeafe';
    case 'theme-blush':
      return '#ffe4e6';
    case 'theme-sage':
      return '#d1fae5';
    default:
      return '#b8e1f5';
  }
}

export function resolveEffectiveTheme(params: {
  manualTheme: ThemeMode;
  autoMode: ThemeAutoMode;
  sunTimes: Pick<SunTimesInfo, 'sunrise' | 'sunset'> | null;
  systemDark: boolean;
  now?: Date;
}): ThemeMode {
  const { manualTheme, autoMode, sunTimes, systemDark, now = new Date() } = params;
  if (autoMode === 'manual') return manualTheme;
  const dayFallback: ThemeMode = manualTheme === 'theme-night' ? 'default' : manualTheme;
  if (autoMode === 'system') {
    return systemDark ? 'theme-night' : dayFallback;
  }
  // autoMode === 'sunset'
  return isNightBySun(sunTimes, now) ? 'theme-night' : dayFallback;
}
