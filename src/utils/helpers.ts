import { JUZ_START_MAP } from '../data/constants';
import type { MurottalStats } from '../types';

export function toArabicDigits(num: number | string): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num).replace(/[0-9]/g, (d) => map[Number(d)]);
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getTodayDateKey(d);
}

export function getTodayDzikirCount(tasbih: {
  dailyCounts?: Record<string, number>;
  countsMap?: Record<string, number>;
  lastResetDate?: string;
}): number {
  const today = getTodayDateKey();
  const dailyVal = tasbih.dailyCounts?.[today];
  if (typeof dailyVal === 'number' && Number.isFinite(dailyVal) && dailyVal >= 0) {
    return Math.floor(dailyVal);
  }
  if (tasbih.lastResetDate === today && tasbih.countsMap) {
    return Object.values(tasbih.countsMap).reduce(
      (sum, v) => sum + Math.max(0, Math.floor(Number(v) || 0)),
      0
    );
  }
  return 0;
}

export function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationCompact(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec || 0));
  if (s === 0) return '0 dtk';
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const remSec = s % 60;
  if (hrs > 0) return `${hrs}j ${mins}m`;
  if (mins > 0) return `${mins}m ${remSec}d`;
  return `${remSec} dtk`;
}

export function formatDurationLong(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec || 0));
  if (s === 0) return '0 detik';
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const remSec = s % 60;
  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs} jam`);
  if (mins > 0) parts.push(`${mins} menit`);
  if (hrs === 0 && remSec > 0) parts.push(`${remSec} detik`);
  return parts.join(' ') || '0 detik';
}

export function sumMurottalDays(stats: MurottalStats, days: number): number {
  const daily = stats.dailySec || {};
  let sum = 0;
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = getTodayDateKey(d);
    sum += Number(daily[key] || 0);
  }
  return Math.floor(sum);
}

export function resolveJuzBySurahAyat(surahNo: number, ayatNo: number): number {
  let result = 1;
  for (const entry of JUZ_START_MAP) {
    if (
      surahNo > entry.surah ||
      (surahNo === entry.surah && ayatNo >= entry.ayat)
    ) {
      result = entry.juz;
    } else {
      break;
    }
  }
  return result;
}

export function splitArabicClusters(wordText: string): string[] {
  if (!wordText) return [];
  const matches = wordText.match(
    /[ء-يٮ-ۓۺ-ۿ][ً-ٰٟۖ-ۭ]*|\s+|[^\sء-يٮ-ۓۺ-ۿ]+/g
  );
  return matches && matches.length > 0 ? matches : [wordText];
}

export interface TajwidSegment {
  text: string;
  rule: string | null;
}

const TAJWID_PATTERNS: Array<{ cls: string; regex: RegExp }> = [
  { cls: 'tj-mad', regex: /([اويىٰ][ً-ٟ]*ٓ)/g },
  { cls: 'tj-ghunnah', regex: /([نم]ّ[ً-ِٰ]*)/g },
  { cls: 'tj-iqlab', regex: /((?:ن[ْۡ]?|[ًٌٍ])[اوى]?\s*ب)/g },
  { cls: 'tj-ghunnah', regex: /((?:ن[ْۡ]?|[ًٌٍ])[اوى]?\s*[ينمو]ّ?)/g },
  { cls: 'tj-idgham', regex: /((?:ن[ْۡ]?|[ًٌٍ])[اوى]?\s*[لر]ّ?)/g },
  { cls: 'tj-ikhfa', regex: /((?:ن[ْۡ]?|[ًٌٍ])[اوى]?\s*[تثجدذزسشصضطظفقك])/g },
  { cls: 'tj-qalqalah', regex: /([قطبجد][ْۡ])/g },
];

/**
 * Safely tokenizes Arabic text into React-renderable tajwid rule spans
 * (avoids raw innerHTML / dangerouslySetInnerHTML).
 */
export function parseTajwidSegments(text: string): TajwidSegment[] {
  if (!text) return [];
  const tokens: TajwidSegment[] = [];
  let working = text;

  for (const pattern of TAJWID_PATTERNS) {
    working = working.replace(pattern.regex, (match) => {
      const idx = tokens.length;
      tokens.push({ text: match, rule: pattern.cls });
      return `\u0000TJ${idx}\u0000`;
    });
  }

  const parts = working.split(/(\u0000TJ\d+\u0000)/g);
  const out: TajwidSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    const m = part.match(/^\u0000TJ(\d+)\u0000$/);
    if (m) {
      out.push(tokens[Number(m[1])]);
    } else {
      out.push({ text: part, rule: null });
    }
  }
  return out;
}

export function highlightQueryParts(
  text: string,
  query: string
): Array<{ text: string; match: boolean }> {
  const q = query.trim();
  if (!q || q.length < 2) return [{ text, match: false }];
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${esc})`, 'gi');
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({
      text: p,
      match: p.toLowerCase() === q.toLowerCase(),
    }));
}

export function parseJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

let sharedAudioCtx: AudioContext | null = null;
let sharedBeadNoiseBuffer: AudioBuffer | null = null;

function getBeadNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedBeadNoiseBuffer && sharedBeadNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedBeadNoiseBuffer;
  }
  const durationSec = 0.06;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    // Rapid exponentially shaped noise grain for crisp wooden bead impact
    const env = Math.exp(-i / (ctx.sampleRate * 0.0085));
    data[i] = (Math.random() * 2 - 1) * env;
  }
  sharedBeadNoiseBuffer = buffer;
  return buffer;
}

/** Plays one realistic wooden/kokka tasbih bead clack at a scheduled start time */
function triggerWoodBeadClick(
  ctx: AudioContext,
  startTime: number,
  options: { pitch: number; gain: number; resonanceHz: number; filterHz: number }
): void {
  const { pitch, gain, resonanceHz, filterHz } = options;

  // 1) Short filtered noise burst — crisp organic bead-on-bead contact "tk"
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getBeadNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(filterHz * pitch, startTime);
  bp.Q.setValueAtTime(2.8, startTime);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, startTime);
  noiseGain.gain.linearRampToValueAtTime(gain * 0.9, startTime + 0.0018);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.028);
  noiseSrc.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noiseSrc.start(startTime);
  noiseSrc.stop(startTime + 0.036);

  // 2) Hollow wood body fundamental — warm rounded "tok"
  const bodyOsc = ctx.createOscillator();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(resonanceHz * pitch * 1.18, startTime);
  bodyOsc.frequency.exponentialRampToValueAtTime(resonanceHz * pitch, startTime + 0.018);
  const bodyLp = ctx.createBiquadFilter();
  bodyLp.type = 'lowpass';
  bodyLp.frequency.setValueAtTime(1600, startTime);
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.0001, startTime);
  bodyGain.gain.linearRampToValueAtTime(gain * 0.55, startTime + 0.002);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.046);
  bodyOsc.connect(bodyLp);
  bodyLp.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(startTime);
  bodyOsc.stop(startTime + 0.055);

  // 3) Subtle wood overtone snap
  const overOsc = ctx.createOscillator();
  overOsc.type = 'sine';
  overOsc.frequency.setValueAtTime(resonanceHz * 2.42 * pitch, startTime);
  overOsc.frequency.exponentialRampToValueAtTime(resonanceHz * 2.05 * pitch, startTime + 0.02);
  const overGain = ctx.createGain();
  overGain.gain.setValueAtTime(0.0001, startTime);
  overGain.gain.linearRampToValueAtTime(gain * 0.22, startTime + 0.0012);
  overGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.026);
  overOsc.connect(overGain);
  overGain.connect(ctx.destination);
  overOsc.start(startTime);
  overOsc.stop(startTime + 0.032);
}

/** Gentle resonant warm chord chime when target dzikir count is reached */
function triggerSoftChime(ctx: AudioContext, startTime: number, freqs: number[], gainScale = 0.05): void {
  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const t0 = startTime + idx * 0.045;
    osc.frequency.setValueAtTime(freq, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainScale / (idx + 1), t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85 - idx * 0.08);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.9);
  });
}

export function playTapTone(
  type: 'normal' | 'fasilah' | 'target' | 'minus' = 'normal'
): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // Slight human variation so consecutive beads never sound robotic
    const jitter = 0.94 + Math.random() * 0.12;
    const gainJitter = 0.92 + Math.random() * 0.16;

    if (type === 'target') {
      // Celebratory bead click + soft warm Cmaj harmonic chime
      triggerWoodBeadClick(ctx, now, {
        pitch: 1.04 * jitter,
        gain: 0.24,
        resonanceHz: 610,
        filterHz: 2150,
      });
      triggerSoftChime(ctx, now + 0.025, [523.25, 659.25, 783.99], 0.068);
    } else if (type === 'fasilah') {
      // Distinct double wooden divider-bead knock (imamah/fasilah every 33)
      triggerWoodBeadClick(ctx, now, {
        pitch: 1.02 * jitter,
        gain: 0.23,
        resonanceHz: 630,
        filterHz: 2250,
      });
      triggerWoodBeadClick(ctx, now + 0.065, {
        pitch: 1.14 * jitter,
        gain: 0.16,
        resonanceHz: 710,
        filterHz: 2500,
      });
      triggerSoftChime(ctx, now + 0.02, [587.33, 880], 0.032);
    } else if (type === 'minus') {
      // Soft lower muted wood tap for undo/decrement
      triggerWoodBeadClick(ctx, now, {
        pitch: 0.88 * jitter,
        gain: 0.12 * gainJitter,
        resonanceHz: 360,
        filterHz: 1150,
      });
    } else {
      // Realistic single wooden tasbih bead click + ultra-soft cord settle echo
      triggerWoodBeadClick(ctx, now, {
        pitch: jitter,
        gain: 0.21 * gainJitter,
        resonanceHz: 545,
        filterHz: 1920,
      });
      triggerWoodBeadClick(ctx, now + 0.021 + Math.random() * 0.008, {
        pitch: jitter * 1.08,
        gain: 0.048 * gainJitter,
        resonanceHz: 640,
        filterHz: 2350,
      });
    }
  } catch {
    // Ignore audio context errors silently
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration
  }
}

export function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export interface MemorialStats {
  dayCount: number; // Hari ke-X (hari wafat dihitung hari ke-1)
  daysElapsed: number;
  durationLabel: string; // e.g. "4 bulan 7 hari"
  milestone: string | null; // e.g. "Haul ke-1" / "100 Hari"
  ageYears: number;
  isUpcoming: boolean;
}

const MEMORIAL_BIRTH_DATE = new Date(1965, 3, 11); // 11 April 1965
const MEMORIAL_DEATH_DATE = new Date(2026, 7, 16); // 16 Agustus 2026

export function getMemorialStats(now = new Date()): MemorialStats {
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const deathMidnight = new Date(
    MEMORIAL_DEATH_DATE.getFullYear(),
    MEMORIAL_DEATH_DATE.getMonth(),
    MEMORIAL_DEATH_DATE.getDate()
  );

  // Age at passing (or current)
  let ageYears = deathMidnight.getFullYear() - MEMORIAL_BIRTH_DATE.getFullYear();
  const mDiffAge = deathMidnight.getMonth() - MEMORIAL_BIRTH_DATE.getMonth();
  if (
    mDiffAge < 0 ||
    (mDiffAge === 0 && deathMidnight.getDate() < MEMORIAL_BIRTH_DATE.getDate())
  ) {
    ageYears -= 1;
  }

  const rawDiffMs = todayMidnight.getTime() - deathMidnight.getTime();
  const daysElapsed = Math.floor(rawDiffMs / 86400000);

  if (daysElapsed < 0) {
    return {
      dayCount: 0,
      daysElapsed: 0,
      durationLabel: 'Dalam doa dan kenangan',
      milestone: null,
      ageYears,
      isUpcoming: true,
    };
  }

  const dayCount = daysElapsed + 1;

  // Accurate calendar years/months/days breakdown
  let years = todayMidnight.getFullYear() - deathMidnight.getFullYear();
  let months = todayMidnight.getMonth() - deathMidnight.getMonth();
  let days = todayMidnight.getDate() - deathMidnight.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(todayMidnight.getFullYear(), todayMidnight.getMonth(), 0);
    days += prevMonthEnd.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} tahun`);
  if (months > 0) parts.push(`${months} bulan`);
  if (days > 0 || parts.length === 0) parts.push(`${days} hari`);

  let milestone: string | null = null;
  if (dayCount === 7) milestone = 'Peringatan 7 Hari';
  else if (dayCount === 40) milestone = 'Peringatan 40 Hari';
  else if (dayCount === 100) milestone = 'Peringatan 100 Hari';
  else if (dayCount === 1000) milestone = 'Peringatan 1000 Hari';
  else if (years >= 1 && months === 0 && days === 0) milestone = `Haul ke-${years}`;

  return {
    dayCount,
    daysElapsed,
    durationLabel: parts.join(' '),
    milestone,
    ageYears,
    isUpcoming: false,
  };
}

