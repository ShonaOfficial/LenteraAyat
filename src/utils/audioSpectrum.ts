import type { VerseTiming } from '../types';

export const EQ_BAR_COUNT = 5;

/** Frequency bands tuned to Quranic male recitation vocal formants (Hz). */
const VOCAL_BAND_HZ = [130, 290, 620, 1350, 2800] as const;

/** Frame resolution for extracted per-ayat vocal spectrum (25 fps = 40ms/frame). */
const FRAME_MS = 40;
const FRAME_SEC = FRAME_MS / 1000;
const MAX_CACHE_ENTRIES = 48;

/** Only CORS-enabled verses.quran.com reciters can be decoded cleanly without touching main <audio>. */
const QC_VERSES_FOLDER_MAP: Record<string, string> = {
  '05': 'Alafasy/mp3',
  '03': 'Sudais/mp3',
};

interface AyatSpectrum {
  durationSec: number;
  frameCount: number;
  /** Interleaved normalized band energies 0..255 (`frameCount * EQ_BAR_COUNT`). */
  data: Uint8Array;
}

export interface RuqyahSpectrumClock {
  getSample: (out: Float32Array) => boolean;
}

const spectrumCache = new Map<string, AyatSpectrum>();
const pendingKeys = new Set<string>();
let activeAbort: AbortController | null = null;
let sharedDecodeCtx: AudioContext | null = null;

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function getDecodeContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedDecodeCtx) return sharedDecodeCtx;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    // Only used for offline buffer decoding — NEVER connected to destination or <audio> element!
    sharedDecodeCtx = new Ctx();
    return sharedDecodeCtx;
  } catch {
    return null;
  }
}

function getCacheKey(qari: string, surah: number, ayat: number): string {
  return `${qari}:${surah}:${ayat}`;
}

function trimCache(): void {
  while (spectrumCache.size > MAX_CACHE_ENTRIES) {
    const oldest = spectrumCache.keys().next().value;
    if (oldest !== undefined) spectrumCache.delete(oldest);
    else break;
  }
}

/**
 * Extract 5 real vocal frequency-band energies per 40ms frame directly from decoded PCM audio
 * using lightweight windowed Goertzel resonators. Runs in ~2–8ms per ayat on mobile CPUs.
 */
function extractSpectrum(buffer: AudioBuffer): AyatSpectrum {
  const sampleRate = buffer.sampleRate;
  const totalSamples = buffer.length;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;

  const durationSec = Math.max(0.1, totalSamples / sampleRate);
  const hopSamples = Math.max(1, Math.round(sampleRate * FRAME_SEC));
  const frameCount = Math.max(1, Math.ceil(totalSamples / hopSamples));
  const raw = new Float32Array(frameCount * EQ_BAR_COUNT);

  // Use a modest sub-window stride so long ayats like Ayat Kursi still analyse in a few ms
  const winLen = Math.min(hopSamples, 1024);
  const stride = Math.max(1, Math.floor(winLen / 96));
  const nSub = Math.max(8, Math.floor(winLen / stride));
  const effRate = sampleRate / stride;

  // Precompute Hann window & Goertzel coefficients for all 5 vocal bands
  const hann = new Float32Array(nSub);
  for (let i = 0; i < nSub; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (nSub - 1)));
  }
  const coeffs = VOCAL_BAND_HZ.map((hz) => {
    const omega = (2 * Math.PI * hz) / effRate;
    return 2 * Math.cos(omega);
  });

  // Track per-band high percentiles for balanced visual response across low/high vocal bands
  const bandPeaks = new Float32Array(EQ_BAR_COUNT);
  const bandSum = new Float32Array(EQ_BAR_COUNT);
  let activeFrames = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    const end = Math.min(totalSamples, start + winLen);
    if (end - start < 8) continue;

    // Frame RMS for true silence/waqaf detection
    let rmsAcc = 0;
    let count = 0;
    for (let s = start; s < end; s += stride) {
      const sample = ch1 ? 0.5 * (ch0[s] + ch1[s]) : ch0[s];
      rmsAcc += sample * sample;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(rmsAcc / count) : 0;

    // Run Goertzel per band on strided Hann-windowed samples
    const baseIdx = f * EQ_BAR_COUNT;
    for (let b = 0; b < EQ_BAR_COUNT; b++) {
      const coeff = coeffs[b];
      let q0 = 0;
      let q1 = 0;
      let q2 = 0;
      let wi = 0;
      for (let s = start; s < end && wi < nSub; s += stride, wi++) {
        const sample = (ch1 ? 0.5 * (ch0[s] + ch1[s]) : ch0[s]) * hann[wi];
        q0 = coeff * q1 - q2 + sample;
        q2 = q1;
        q1 = q0;
      }
      const mag = Math.sqrt(Math.max(0, q1 * q1 + q2 * q2 - q1 * q2 * coeff)) / nSub;
      // Blend narrowband Goertzel resonance with broadband RMS so articulation stays lively
      const energy = mag * 0.72 + rms * (b === 1 || b === 2 ? 0.52 : b === 3 ? 0.34 : 0.22);
      raw[baseIdx + b] = energy;
      if (energy > bandPeaks[b]) bandPeaks[b] = energy;
      bandSum[b] += energy;
    }
    if (rms > 0.01) activeFrames++;
  }

  // Normalize each band relative to its own mean+peak so treble consonants remain visible alongside chest bass
  const normRef = new Float32Array(EQ_BAR_COUNT);
  for (let b = 0; b < EQ_BAR_COUNT; b++) {
    const avg = activeFrames > 0 ? bandSum[b] / activeFrames : 0.05;
    normRef[b] = Math.max(0.018, bandPeaks[b] * 0.68 + avg * 0.62);
  }

  const data = new Uint8Array(frameCount * EQ_BAR_COUNT);
  for (let f = 0; f < frameCount; f++) {
    const baseIdx = f * EQ_BAR_COUNT;
    for (let b = 0; b < EQ_BAR_COUNT; b++) {
      const n = raw[baseIdx + b] / normRef[b];
      // Noise gate + soft musical compression
      const gated = n < 0.08 ? 0 : (n - 0.08) / 0.92;
      const curved = Math.min(1, Math.pow(Math.max(0, gated), 0.74));
      data[baseIdx + b] = Math.round(curved * 255);
    }
  }

  return { durationSec, frameCount, data };
}

/**
 * Prefetch and decode the real audio spectrum for the given Quran ayat in the background.
 * Completely isolated from the main <audio> element so background/lock-screen playback is never affected.
 */
export function ensureAyatSpectrum(qari: string, surah: number, ayat: number): void {
  const folder = QC_VERSES_FOLDER_MAP[qari];
  if (!folder) return;

  const key = getCacheKey(qari, surah, ayat);
  if (spectrumCache.has(key) || pendingKeys.has(key)) return;

  const ctx = getDecodeContext();
  if (!ctx) return;

  // Abort previous unrelated fetch so rapid skipping stays snappy
  if (activeAbort) {
    try {
      activeAbort.abort();
    } catch {
      // Ignore
    }
  }
  const controller = new AbortController();
  activeAbort = controller;
  pendingKeys.add(key);

  const url = `https://verses.quran.com/${folder}/${pad3(surah)}${pad3(ayat)}.mp3`;

  fetch(url, { signal: controller.signal, mode: 'cors' })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((arr) => ctx.decodeAudioData(arr))
    .then((decoded) => {
      if (controller.signal.aborted) return;
      spectrumCache.set(key, extractSpectrum(decoded));
      trimCache();
    })
    .catch(() => {
      // Fail silently — graceful fallback envelope keeps the visualizer alive
    })
    .finally(() => {
      pendingKeys.delete(key);
      if (activeAbort === controller) activeAbort = null;
    });
}

// ---------- Live Shared Bridge between RuqyahView & RuqyahMiniPlayer ----------

interface LiveAudioSnapshot {
  isPlaying: boolean;
  isBuffering: boolean;
  qari: string;
  surah: number;
  ayat: number;
  volume: number;
  /** Returns current relative time within the active ayat in seconds. */
  getRelativeTimeSec: () => number;
  /** Duration of the active ayat in seconds (used to align decoded spectrum & timing segments). */
  getAyatDurationSec: () => number;
  /** Optional Quran.com word timing segments for non-CORS fallback alignment. */
  getTiming: () => VerseTiming | null;
}

let liveSnapshot: LiveAudioSnapshot | null = null;
let mushafLiveSnapshot: LiveAudioSnapshot | null = null;

export function registerRuqyahLiveAudio(snapshot: LiveAudioSnapshot | null): void {
  liveSnapshot = snapshot;
}

export function registerMushafLiveAudio(snapshot: LiveAudioSnapshot | null): void {
  mushafLiveSnapshot = snapshot;
}

function sampleSnapshotAudioBands(
  snap: LiveAudioSnapshot | null,
  out: Float32Array
): boolean {
  for (let i = 0; i < out.length; i++) out[i] = 0;
  if (!snap || !snap.isPlaying || snap.isBuffering) return false;

  const vol = Math.max(0, Math.min(1, snap.volume));
  if (vol <= 0.005) return false;
  const volScale = 0.25 + 0.75 * Math.pow(vol, 0.45);

  const relSec = Math.max(0, snap.getRelativeTimeSec());
  const ayatDurSec = Math.max(0.1, snap.getAyatDurationSec());

  const cached = spectrumCache.get(getCacheKey(snap.qari, snap.surah, snap.ayat));
  if (cached && cached.frameCount > 0) {
    // Map relative playback time accurately into the decoded spectrum timeline
    const ratio =
      ayatDurSec > 0.2
        ? Math.max(0, Math.min(1, relSec / ayatDurSec))
        : Math.max(0, Math.min(1, relSec / cached.durationSec));
    const exactFrame = ratio * (cached.frameCount - 1);
    const f0 = Math.floor(exactFrame);
    const f1 = Math.min(cached.frameCount - 1, f0 + 1);
    const frac = exactFrame - f0;

    const b0 = f0 * EQ_BAR_COUNT;
    const b1 = f1 * EQ_BAR_COUNT;
    for (let b = 0; b < Math.min(EQ_BAR_COUNT, out.length); b++) {
      const v0 = cached.data[b0 + b] / 255;
      const v1 = cached.data[b1 + b] / 255;
      out[b] = (v0 + (v1 - v0) * frac) * volScale;
    }
    return true;
  }

  // Fallback for non-CORS qaris (01, 02, 04) or while spectrum is still decoding:
  // Follow real Quran.com word-segment speech boundaries when available so pauses/waqaf drop cleanly.
  const timing = snap.getTiming();
  let speechGain = 0.68;
  if (timing?.segments?.length) {
    const absMs = timing.timestampFrom + relSec * 1000;
    let inWord = false;
    let segPhase = 0;
    for (let i = 0; i < timing.segments.length; i++) {
      const seg = timing.segments[i];
      if (absMs >= seg.start && absMs <= seg.end) {
        inWord = true;
        segPhase = (absMs - seg.start) / Math.max(1, seg.end - seg.start);
        break;
      }
    }
    if (inWord) {
      // Natural syllable envelope: rise smoothly on attack, gently taper at word end
      speechGain = 0.42 + 0.52 * Math.sin(Math.min(1, Math.max(0, segPhase)) * Math.PI);
    } else {
      speechGain = 0.08;
    }
  } else {
    // Gentle recitation-paced breathing modulation keyed directly to playback time
    const breath = 0.55 + 0.45 * Math.sin(relSec * 2.15) * Math.cos(relSec * 0.83);
    speechGain = 0.24 + 0.62 * Math.max(0, breath);
  }

  for (let b = 0; b < Math.min(EQ_BAR_COUNT, out.length); b++) {
    const freq = 3.2 + b * 1.45;
    const wave = 0.58 + 0.42 * Math.sin(relSec * freq + b * 1.17);
    const bandWeight = b === 2 ? 1.0 : b === 1 || b === 3 ? 0.86 : 0.68;
    out[b] = Math.min(1, speechGain * wave * bandWeight) * volScale;
  }
  return true;
}

/**
 * Sample the current 5-band equalizer levels (0..1) aligned directly with the active Ruqyah audio.
 * Returns `true` when audio is actively playing (non-paused, non-buffering).
 */
export function sampleRuqyahAudioBands(out: Float32Array): boolean {
  return sampleSnapshotAudioBands(liveSnapshot, out);
}

/**
 * Sample the current 5-band equalizer levels (0..1) aligned directly with the active Murottal audio.
 * Returns `true` when audio is actively playing (non-paused, non-buffering).
 */
export function sampleMushafAudioBands(out: Float32Array): boolean {
  return sampleSnapshotAudioBands(mushafLiveSnapshot, out);
}
