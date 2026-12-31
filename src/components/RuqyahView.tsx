import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  Pause,
  Play,
  Repeat,
  ShieldCheck,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import {
  EQURAN_API,
  QURAN_COM_API,
  RUQYAH_CATALOG,
  RUQYAH_CATEGORY_ORDER,
  RUQYAH_QARI_OPTIONS,
  TAJWID_RULES_DB,
} from '../data/constants';
import type {
  Ayat,
  RuqyahCategoryKey,
  SurahDetail,
  VerseTiming,
  WordData,
} from '../types';
import {
  fmtTime,
  parseTajwidSegments,
  resolveJuzBySurahAyat,
  splitArabicClusters,
  toArabicDigits,
} from '../utils/helpers';
import { VolumeControl } from './VolumeControl';
import {
  announceAudioPlay,
  subscribeOtherAudioPlay,
  type RuqyahMiniPlayerState,
} from '../utils/audioHub';
import {
  ensureAyatSpectrum,
  registerRuqyahLiveAudio,
} from '../utils/audioSpectrum';

interface RuqyahViewProps {
  visible?: boolean;
  qari: string;
  onChangeQari: (q: string) => void;
  volume: number;
  onChangeVolume: (v: number) => void;
  tajwidOn: boolean;
  onToggleTajwid: () => void;
  tartilSyncMode: boolean;
  onToggleTartilSync: () => void;
  onBack: () => void;
  onPauseMurottal: () => void;
  onMurottalTick: (
    secondsDelta: number,
    meta?: { kind?: 'surah' | 'ruqyah'; surahNo?: number; ayatNo?: number }
  ) => void;
  externalToggleSignal?: number;
  externalStopSignal?: number;
  externalPrevSignal?: number;
  externalNextSignal?: number;
  externalSeekRequest?: { id: number; time: number } | null;
  onPlayerStateChange?: (state: RuqyahMiniPlayerState) => void;
}

interface LoadedAyatState {
  trackKey: string;
  surah: SurahDetail;
  ayat: Ayat;
  words: WordData[];
  juzNumber?: number;
  pageNumber?: number;
}

interface PlaybackCursor {
  catKey: RuqyahCategoryKey;
  trackIdx: number;
  ayatOffset: number;
  repeatCount: number;
}

interface ChapterStreamCache {
  audioUrl: string;
  timings: Record<number, VerseTiming>;
  orderedTimings: VerseTiming[];
}

type ActiveMode =
  | { kind: 'chapter'; surah: number; trackStartSec: number; trackEndSec: number; qari: string }
  | { kind: 'ayat'; surah: number; ayatNo: number; qari: string };

const REPEAT_OPTIONS = [1, 3, 5, 7, 10, 0] as const;

const EQURAN_QARI_FOLDERS: Record<string, string> = {
  '01': 'Abdullah-Al-Juhany',
  '02': 'Abdul-Muhsin-Al-Qasim',
  '03': 'Abdurrahman-as-Sudais',
  '04': 'Ibrahim-Al-Dossari',
  '05': 'Misyari-Rasyid-Al-Afasi',
};

// Direct Quran.com full-surah & per-ayat mirrors (CORS-enabled, Accept-Ranges: bytes)
const QC_QARI_MAP: Record<string, { qcId: string; versesFolder: string; chapterSlug: string }> = {
  '05': {
    qcId: '7',
    versesFolder: 'Alafasy/mp3',
    chapterSlug: 'mishari_al_afasy',
  },
  '03': {
    qcId: '3',
    versesFolder: 'Sudais/mp3',
    chapterSlug: 'abdurrahmaan_as_sudais',
  },
};

const MAX_RETRY_PER_URL = 2;
const WATCHDOG_STALL_MS = 10000;

/**
 * Generates a 4-second pure digital-silence (all 0x00 PCM samples, -infinity dB) WAV Blob URL.
 * Zero hiss, zero clicks, zero pops. Keeps Android/iOS browser AudioFocus & MediaSession alive
 * seamlessly across track swaps when the browser is minimized or the phone screen is locked.
 */
let cachedSilenceUrl: string | null = null;
function getPureSilenceWavUrl(): string {
  if (cachedSilenceUrl) return cachedSilenceUrl;
  const sampleRate = 8000;
  const numSamples = sampleRate * 4; // 4 seconds
  const dataSize = numSamples * 2; // 16-bit mono
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  // Bytes 44..end are already 0x00 — pure mathematical silence!

  cachedSilenceUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  return cachedSilenceUrl;
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function getCursorTrackInfo(cur: PlaybackCursor) {
  const cat = RUQYAH_CATALOG[cur.catKey];
  const track = cat.tracks[cur.trackIdx] || cat.tracks[0];
  const ayatNo = track ? Math.min(track.end, track.start + cur.ayatOffset) : 1;
  return { cat, track, ayatNo };
}

function buildDirectAyatCandidates(
  surahNo: number,
  ayatNo: number,
  qari: string,
  ayatFallbackMap?: Ayat['audio']
): string[] {
  const urls: string[] = [];
  const fileKey = `${pad3(surahNo)}${pad3(ayatNo)}.mp3`;
  const qc = QC_QARI_MAP[qari];

  if (qc) {
    urls.push(`https://verses.quran.com/${qc.versesFolder}/${fileKey}`);
  }
  const folder = EQURAN_QARI_FOLDERS[qari];
  if (folder) {
    const directEq = `https://cdn.equran.id/audio-partial/${folder}/${fileKey}`;
    if (!urls.includes(directEq)) urls.push(directEq);
  }
  const mappedEq = ayatFallbackMap?.[qari];
  if (mappedEq && !urls.includes(mappedEq)) {
    urls.push(mappedEq);
  }
  return urls;
}

function getSafeVerseEndMs(
  timing: VerseTiming,
  nextTiming?: VerseTiming
): number {
  const segs = timing.segments || [];
  const lastSegEnd = segs.length > 0 ? segs[segs.length - 1].end : timing.timestampTo;
  // Add small natural trailing breath margin while NEVER crossing into next verse
  const desired = Math.max(lastSegEnd + 110, timing.timestampTo - 90);
  if (nextTiming) {
    return Math.min(desired, nextTiming.timestampFrom - 55);
  }
  return Math.min(desired, timing.timestampTo);
}

export function RuqyahView({
  visible = true,
  qari,
  onChangeQari,
  volume,
  onChangeVolume,
  tajwidOn,
  onToggleTajwid,
  tartilSyncMode,
  onToggleTartilSync,
  onBack,
  onPauseMurottal,
  onMurottalTick,
  externalToggleSignal = 0,
  externalStopSignal = 0,
  externalPrevSignal = 0,
  externalNextSignal = 0,
  externalSeekRequest = null,
  onPlayerStateChange,
}: RuqyahViewProps) {
  const [catKey, setCatKey] = useState<RuqyahCategoryKey>('semua');
  const [trackIdx, setTrackIdx] = useState(0);
  const [ayatOffset, setAyatOffset] = useState(0);
  const [repeatMax, setRepeatMax] = useState(1);
  const [repeatCount, setRepeatCount] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasActivatedAudio, setHasActivatedAudio] = useState(false);
  const [loading, setLoading] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [loaded, setLoaded] = useState<LoadedAyatState | null>(null);
  const [activeTiming, setActiveTiming] = useState<VerseTiming | null>(null);
  const [activeTajwidRule, setActiveTajwidRule] = useState<string | null>(null);
  const [activeWordPopup, setActiveWordPopup] = useState<WordData | null>(null);

  const cat = RUQYAH_CATALOG[catKey];
  const track = cat.tracks[trackIdx] || cat.tracks[0];
  const trackLen = track ? track.end - track.start + 1 : 1;
  const targetAyatNo = track ? Math.min(track.end, track.start + ayatOffset) : 1;
  const targetTrackKey = track ? `${catKey}:${trackIdx}:${track.surah}:${targetAyatNo}` : '';

  const clampedVolume = Math.max(0, Math.min(1, volume));
  const hasExactSegments = Boolean(QC_QARI_MAP[qari] && activeTiming?.segments?.length);

  // Audio refs — ONE main recitation element + ONE pure digital-silence keep-alive anchor.
  // Never create a second media-loading preload <audio> element (steals Android AudioFocus!).
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const anchorRef = useRef<HTMLAudioElement | null>(null);
  const readingCardRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const surahCacheRef = useRef<Record<number, SurahDetail>>({});
  const wordsCacheRef = useRef<
    Record<string, { words: WordData[]; juzNumber?: number; pageNumber?: number }>
  >({});
  const chapterCacheRef = useRef<Record<string, ChapterStreamCache>>({});

  const shouldPlayRef = useRef(false);
  const playGenRef = useRef(0);
  const advancingTrackRef = useRef(false);
  const activeUrlRef = useRef('');
  const activeModeRef = useRef<ActiveMode | null>(null);
  const lastStatTickRef = useRef<number>(0);
  const onMurottalTickRef = useRef(onMurottalTick);
  onMurottalTickRef.current = onMurottalTick;

  const flushStatTick = useCallback((discard = false) => {
    const prev = lastStatTickRef.current;
    if (!discard && prev > 0) {
      const delta = (Date.now() - prev) / 1000;
      if (delta > 0 && delta <= 15) {
        onMurottalTickRef.current(delta, { kind: 'ruqyah' });
      }
    }
    lastStatTickRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      flushStatTick();
    };
  }, [flushStatTick]);
  const candidatesRef = useRef<string[]>([]);
  const candidateIdxRef = useRef(0);
  const retryCountRef = useRef(0);
  const lastProgressRef = useRef<{ time: number; at: number }>({ time: 0, at: 0 });
  const lastPosStateRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingSeekSecRef = useRef<number | null>(null);

  const cursorRef = useRef<PlaybackCursor>({ catKey, trackIdx, ayatOffset, repeatCount });
  const repeatMaxRef = useRef(repeatMax);
  repeatMaxRef.current = repeatMax;
  const volumeRef = useRef(clampedVolume);
  volumeRef.current = clampedVolume;
  const tartilRef = useRef(tartilSyncMode);
  tartilRef.current = tartilSyncMode;
  const timingRef = useRef<VerseTiming | null>(activeTiming);
  timingRef.current = activeTiming;
  const qariRef = useRef(qari);
  qariRef.current = qari;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const onPlayerStateChangeRef = useRef(onPlayerStateChange);
  onPlayerStateChangeRef.current = onPlayerStateChange;

  const lastExtToggleRef = useRef(externalToggleSignal);
  const lastExtStopRef = useRef(externalStopSignal);
  const lastExtPrevRef = useRef(externalPrevSignal);
  const lastExtNextRef = useRef(externalNextSignal);
  const lastExtSeekIdRef = useRef(externalSeekRequest?.id ?? 0);

  const syncReactCursor = useCallback((cur: PlaybackCursor) => {
    setCatKey(cur.catKey);
    setTrackIdx(cur.trackIdx);
    setAyatOffset(cur.ayatOffset);
    setRepeatCount(cur.repeatCount);
  }, []);

  // Pure digital-silence anchor control (keeps browser background audio session alive across swaps)
  const startSilenceAnchor = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    try {
      const url = getPureSilenceWavUrl();
      if (anchor.src !== url) anchor.src = url;
      anchor.muted = false;
      anchor.volume = 1;
      anchor.loop = true;
      if (anchor.paused) {
        anchor.play().catch(() => {});
      }
    } catch {
      // Ignore unsupported audio error
    }
  }, []);

  const stopSilenceAnchor = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    try {
      anchor.pause();
    } catch {
      // Ignore
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: string) => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current && !document.hidden) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Ignore unsupported wakeLock
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
  }, []);

  const setMediaPlaybackState = useCallback((state: MediaSessionPlaybackState) => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }, []);

  const updateMediaSessionMetadata = useCallback((cur: PlaybackCursor, qariId: string) => {
    if (!('mediaSession' in navigator)) return;
    const { cat: curCat, track: curTrack, ayatNo } = getCursorTrackInfo(cur);
    if (!curTrack) return;
    const cachedSurah = surahCacheRef.current[curTrack.surah];
    const title = cachedSurah
      ? `QS. ${cachedSurah.nomor}. ${cachedSurah.namaLatin} · Ayat ${ayatNo}`
      : `QS. ${curTrack.surah} · ${curTrack.label} (Ayat ${ayatNo})`;
    const artist = RUQYAH_QARI_OPTIONS.find((q) => q.id === qariId)?.name || 'LenteraAyat';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: `Ruqyah · ${curCat.title}`,
        artwork: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
    } catch {
      // Ignore
    }
  }, []);

  const updateMediaPositionState = useCallback((el: HTMLAudioElement, force = false) => {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) {
      return;
    }
    const now = Date.now();
    if (!force && now - lastPosStateRef.current < 1000) return;

    const mode = activeModeRef.current;
    let dispDur = el.duration;
    let dispPos = el.currentTime;
    if (mode?.kind === 'chapter') {
      dispDur = Math.max(0.1, mode.trackEndSec - mode.trackStartSec);
      dispPos = Math.max(0, Math.min(dispDur, el.currentTime - mode.trackStartSec));
    }
    if (!Number.isFinite(dispDur) || dispDur <= 0) return;
    lastPosStateRef.current = now;
    try {
      navigator.mediaSession.setPositionState({
        duration: dispDur,
        playbackRate: el.playbackRate || 1,
        position: Math.max(0, Math.min(dispDur, dispPos || 0)),
      });
    } catch {
      // Ignore invalid positionState
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearInterval(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const clearTartilDomHighlights = useCallback(() => {
    const root = readingCardRef.current;
    if (!root) return;
    root
      .querySelectorAll('.word-active, .word-passed, .char-active, .char-passed')
      .forEach((node) => {
        node.classList.remove(
          'word-active',
          'word-passed',
          'char-active',
          'char-passed'
        );
      });
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Compute next whole track (used when in continuous chapter mode or skipping past end)
  const computeNextTrackCursor = useCallback(
    (cur: PlaybackCursor): PlaybackCursor | null => {
      const c = RUQYAH_CATALOG[cur.catKey];
      if (repeatMaxRef.current === 0 || cur.repeatCount + 1 < repeatMaxRef.current) {
        return { ...cur, repeatCount: cur.repeatCount + 1, ayatOffset: 0 };
      }
      if (cur.trackIdx + 1 < c.tracks.length) {
        return {
          ...cur,
          trackIdx: cur.trackIdx + 1,
          ayatOffset: 0,
          repeatCount: 0,
        };
      }
      return null;
    },
    []
  );

  // Compute next ayat cursor (per-ayat mode)
  const computeNextAyatCursor = useCallback(
    (cur: PlaybackCursor): PlaybackCursor | null => {
      const c = RUQYAH_CATALOG[cur.catKey];
      const tr = c.tracks[cur.trackIdx];
      if (!tr) return null;
      const len = tr.end - tr.start + 1;
      if (cur.ayatOffset + 1 < len) {
        return { ...cur, ayatOffset: cur.ayatOffset + 1 };
      }
      return computeNextTrackCursor(cur);
    },
    [computeNextTrackCursor]
  );

  // Pre-warm CORS-enabled next ayat file using fetch() (never touches OS audio focus!)
  const prewarmHttpCache = useCallback(
    (cur: PlaybackCursor, qariId: string) => {
      const qc = QC_QARI_MAP[qariId];
      if (!qc) return;
      const next = computeNextAyatCursor(cur);
      if (!next) return;
      const { track: nextTr, ayatNo: nextNo } = getCursorTrackInfo(next);
      if (!nextTr) return;
      const url = `https://verses.quran.com/${qc.versesFolder}/${pad3(nextTr.surah)}${pad3(nextNo)}.mp3`;
      fetch(url, { mode: 'cors', cache: 'force-cache' }).catch(() => {});
    },
    [computeNextAyatCursor]
  );

  // Resolve continuous chapter stream info ONLY if already cached & multi-ayat & non-Baqarah (instant, synchronous!)
  const getCachedChapterRange = useCallback(
    (cur: PlaybackCursor, qariId: string): { cache: ChapterStreamCache; startSec: number; endSec: number } | null => {
      const qc = QC_QARI_MAP[qariId];
      if (!qc) return null;
      const { track: tr } = getCursorTrackInfo(cur);
      if (!tr) return null;
      // Only use continuous full-surah stream when track has >= 2 ayat (zero cut between ayat!)
      if (tr.end <= tr.start) return null;
      const cache = chapterCacheRef.current[`${qc.qcId}:${tr.surah}`];
      if (!cache?.audioUrl) return null;
      const startTiming = cache.timings[tr.start];
      const endTiming = cache.timings[tr.end];
      if (!startTiming || !endTiming) return null;
      const nextTiming = cache.timings[tr.end + 1];
      const startSec = Math.max(0, startTiming.timestampFrom / 1000);
      const endSec = Math.max(startSec + 0.5, getSafeVerseEndMs(endTiming, nextTiming) / 1000);
      return { cache, startSec, endSec };
    },
    []
  );

  /**
   * SYNCHRONOUS background-safe playback engine.
   * - Uses continuous full-surah stream for multi-ayat tracks when cached (ZERO src swaps across ayat!)
   * - Never calls audio.load() during normal transitions (prevents dropping Android AudioFocus!)
   * - Keeps pure zero-amplitude WAV silence anchor active across track swaps
   */
  const playCursorSync = useCallback(
    (
      cur: PlaybackCursor,
      qariId: string,
      options: {
        resumeOffsetSec?: number;
        isRetry?: boolean;
        fromBackgroundAdvance?: boolean;
        forceAyatMode?: boolean;
        skipReactSync?: boolean;
      } = {}
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      const {
        resumeOffsetSec = 0,
        isRetry = false,
        fromBackgroundAdvance = false,
        forceAyatMode = false,
        skipReactSync = false,
      } = options;

      const myGen = ++playGenRef.current;
      advancingTrackRef.current = false;
      clearTimers();
      cursorRef.current = cur;
      if (!skipReactSync) syncReactCursor(cur);

      const { track: curTrack, ayatNo } = getCursorTrackInfo(cur);
      if (!curTrack) return;

      onPauseMurottal();
      announceAudioPlay('ruqyah');
      shouldPlayRef.current = true;
      setHasActivatedAudio(true);
      setAudioNotice(null);
      setIsBuffering(true);
      setIsPlaying(true);

      // Start pure-silence anchor FIRST inside the call stack to keep OS AudioFocus unbroken
      startSilenceAnchor();

      // Decide playback mode: continuous full-surah stream vs isolated per-ayat MP3
      const chRange =
        !forceAyatMode && !isRetry ? getCachedChapterRange(cur, qariId) : null;

      let targetUrl = '';
      let targetSeekSec = 0;
      let nextMode: ActiveMode;

      if (chRange) {
        const curAyatTiming = chRange.cache.timings[ayatNo];
        const ayatStartSec = curAyatTiming
          ? Math.max(chRange.startSec, curAyatTiming.timestampFrom / 1000)
          : chRange.startSec;
        targetUrl = chRange.cache.audioUrl;
        targetSeekSec =
          resumeOffsetSec > 0.25 ? ayatStartSec + resumeOffsetSec : ayatStartSec;
        nextMode = {
          kind: 'chapter',
          surah: curTrack.surah,
          trackStartSec: chRange.startSec,
          trackEndSec: chRange.endSec,
          qari: qariId,
        };
        candidatesRef.current = [targetUrl];
        candidateIdxRef.current = 0;
        retryCountRef.current = 0;
      } else {
        if (!isRetry) {
          const cachedAyat = surahCacheRef.current[curTrack.surah]?.ayat.find(
            (a) => a.nomorAyat === ayatNo
          );
          candidatesRef.current = buildDirectAyatCandidates(
            curTrack.surah,
            ayatNo,
            qariId,
            cachedAyat?.audio
          );
          candidateIdxRef.current = 0;
          retryCountRef.current = 0;
          clearTartilDomHighlights();
        }
        targetUrl = candidatesRef.current[candidateIdxRef.current] || '';
        targetSeekSec = resumeOffsetSec > 0.25 ? resumeOffsetSec : 0;
        nextMode = { kind: 'ayat', surah: curTrack.surah, ayatNo, qari: qariId };
      }

      if (!targetUrl) {
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setIsBuffering(false);
        setMediaPlaybackState('none');
        stopSilenceAnchor();
        releaseWakeLock();
        setAudioNotice('Audio ayat ini tidak tersedia untuk qari terpilih.');
        return;
      }

      activeModeRef.current = nextMode;
      const sameSource = activeUrlRef.current === targetUrl && !isRetry;

      // Enable native <audio loop> when repeating a single-ayat track infinitely!
      const isSingleAyatInfinite =
        nextMode.kind === 'ayat' &&
        curTrack.start === curTrack.end &&
        repeatMaxRef.current === 0;
      audio.loop = isSingleAyatInfinite;

      if (sameSource) {
        // Same continuous stream: just seek cleanly with ZERO src swap!
        try {
          if (Math.abs(audio.currentTime - targetSeekSec) > 0.15) {
            audio.currentTime = targetSeekSec;
          }
          pendingSeekSecRef.current = null;
        } catch {
          pendingSeekSecRef.current = targetSeekSec;
        }
      } else {
        // Swap src WITHOUT calling audio.load() (calling load() drops Android MediaSession!)
        activeUrlRef.current = targetUrl;
        pendingSeekSecRef.current = targetSeekSec > 0.05 ? targetSeekSec : null;
        if (!fromBackgroundAdvance && isRetry) {
          try {
            audio.pause();
          } catch {
            // Ignore
          }
        }
        audio.src = targetUrl;
        if (!isRetry) {
          setCurrentTime(0);
          setDuration(
            nextMode.kind === 'chapter'
              ? Math.max(0.1, nextMode.trackEndSec - nextMode.trackStartSec)
              : 0
          );
        }
      }

      try {
        audio.volume = volumeRef.current;
        audio.muted = volumeRef.current === 0;
      } catch {
        // iOS Safari hardware volume
      }

      updateMediaSessionMetadata(cur, qariId);
      setMediaPlaybackState('playing');
      if (nextMode.kind === 'ayat') {
        prewarmHttpCache(cur, qariId);
      }
      // Always pre-cache next track metadata (even while minimized) so tracks 3+ stay in continuous stream mode
      const upcomingTrackCur = computeNextTrackCursor(cur);
      if (upcomingTrackCur) {
        const { track: upcomingTr } = getCursorTrackInfo(upcomingTrackCur);
        if (upcomingTr && upcomingTr.end > upcomingTr.start) {
          const qcInfo = QC_QARI_MAP[qariId];
          if (qcInfo && !chapterCacheRef.current[`${qcInfo.qcId}:${upcomingTr.surah}`]) {
            fetch(`${QURAN_COM_API}/chapter_recitations/${qcInfo.qcId}/${upcomingTr.surah}?segments=true`)
              .then((r) => r.json())
              .then((json: {
                audio_file?: {
                  audio_url?: string;
                  timestamps?: Array<{
                    verse_key: string;
                    timestamp_from: number;
                    timestamp_to: number;
                    segments?: number[][];
                  }>;
                };
              }) => {
                const af = json.audio_file;
                if (!af?.audio_url) return;
                const timings: Record<number, VerseTiming> = {};
                const orderedTimings: VerseTiming[] = [];
                for (const t of af.timestamps || []) {
                  const aNo = Number(t.verse_key.split(':')[1]);
                  const segments = (t.segments || [])
                    .filter((s) => s.length >= 3)
                    .map((s) => ({ pos: s[0], start: s[1], end: s[2] }));
                  const vt: VerseTiming = {
                    ayatNo: aNo,
                    verseKey: t.verse_key,
                    timestampFrom: t.timestamp_from,
                    timestampTo: t.timestamp_to,
                    segments,
                  };
                  timings[aNo] = vt;
                  orderedTimings.push(vt);
                }
                chapterCacheRef.current[`${qcInfo.qcId}:${upcomingTr.surah}`] = {
                  audioUrl: af.audio_url,
                  timings,
                  orderedTimings,
                };
              })
              .catch(() => {});
          }
        }
      }

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (playGenRef.current !== myGen) return;
            if (pendingSeekSecRef.current !== null) {
              try {
                audio.currentTime = pendingSeekSecRef.current;
                pendingSeekSecRef.current = null;
              } catch {
                // Will be applied in onLoadedMetadata
              }
            }
            lastProgressRef.current = { time: audio.currentTime || 0, at: Date.now() };
            setIsPlaying(true);
            setIsBuffering(false);
            setMediaPlaybackState('playing');
            requestWakeLock();
          })
          .catch((err) => {
            if (playGenRef.current !== myGen) return;
            const name = err instanceof Error ? err.name : '';
            if (name === 'AbortError') return;
            if (name === 'NotAllowedError') {
              shouldPlayRef.current = false;
              setIsPlaying(false);
              setIsBuffering(false);
              stopSilenceAnchor();
              setMediaPlaybackState('paused');
              setAudioNotice('Ketuk tombol Putar untuk memulai audio Ruqyah.');
              return;
            }
            // Retry or switch cleanly from chapter stream to isolated ayat MP3
            if (nextMode.kind === 'chapter') {
              playCursorSync(cur, qariId, {
                resumeOffsetSec: 0,
                forceAyatMode: true,
                skipReactSync: true,
              });
              return;
            }
            if (retryCountRef.current < MAX_RETRY_PER_URL) {
              retryCountRef.current += 1;
              retryTimerRef.current = window.setTimeout(() => {
                if (playGenRef.current === myGen && shouldPlayRef.current) {
                  playCursorSync(cursorRef.current, qariRef.current, {
                    resumeOffsetSec,
                    isRetry: true,
                    skipReactSync: true,
                  });
                }
              }, 400);
            } else if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
              candidateIdxRef.current += 1;
              retryCountRef.current = 0;
              playCursorSync(cursorRef.current, qariRef.current, {
                resumeOffsetSec,
                isRetry: true,
                skipReactSync: true,
              });
            } else {
              shouldPlayRef.current = false;
              setIsPlaying(false);
              setIsBuffering(false);
              stopSilenceAnchor();
              setMediaPlaybackState('paused');
              setAudioNotice('Gagal memuat audio. Periksa koneksi lalu tekan Putar.');
              releaseWakeLock();
            }
          });
      }

      // Gentle stall recovery — only fires when network genuinely stalls (readyState < 3)
      watchdogTimerRef.current = window.setInterval(() => {
        const el = audioRef.current;
        if (!el || !shouldPlayRef.current || el.ended) return;
        if (el.paused) return;
        const now = Date.now();
        if (Math.abs(el.currentTime - lastProgressRef.current.time) > 0.05) {
          lastProgressRef.current = { time: el.currentTime, at: now };
          return;
        }
        if (el.readyState < 3 && now - lastProgressRef.current.at >= WATCHDOG_STALL_MS) {
          lastProgressRef.current = { time: el.currentTime, at: now };
          const modeNow = activeModeRef.current;
          if (modeNow?.kind === 'chapter') {
            playCursorSync(cursorRef.current, qariRef.current, {
              resumeOffsetSec: 0,
              forceAyatMode: true,
              skipReactSync: true,
            });
            return;
          }
          if (retryCountRef.current < MAX_RETRY_PER_URL) {
            retryCountRef.current += 1;
            setAudioNotice('Koneksi melambat, memulihkan audio...');
            playCursorSync(cursorRef.current, qariRef.current, {
              resumeOffsetSec: el.currentTime,
              isRetry: true,
              skipReactSync: true,
            });
          } else if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
            candidateIdxRef.current += 1;
            retryCountRef.current = 0;
            setAudioNotice('Beralih ke server audio cadangan...');
            playCursorSync(cursorRef.current, qariRef.current, {
              resumeOffsetSec: el.currentTime,
              isRetry: true,
              skipReactSync: true,
            });
          }
        }
      }, 2500);
    },
    [
      clearTartilDomHighlights,
      clearTimers,
      computeNextTrackCursor,
      getCachedChapterRange,
      onPauseMurottal,
      prewarmHttpCache,
      releaseWakeLock,
      requestWakeLock,
      setMediaPlaybackState,
      startSilenceAnchor,
      stopSilenceAnchor,
      syncReactCursor,
      updateMediaSessionMetadata,
    ]
  );

  // Check chapter boundaries & auto-update current ayat during continuous full-surah playback.
  // Called from BOTH onTimeUpdate (works when browser is minimized!) AND rAF (smooth when active).
  const syncChapterPlayback = useCallback(
    (audio: HTMLAudioElement) => {
      const mode = activeModeRef.current;
      if (!mode || mode.kind !== 'chapter' || !shouldPlayRef.current || advancingTrackRef.current) {
        return;
      }
      const qc = QC_QARI_MAP[mode.qari];
      if (!qc) return;
      const cache = chapterCacheRef.current[`${qc.qcId}:${mode.surah}`];
      if (!cache) return;

      const cur = cursorRef.current;
      const { track: tr } = getCursorTrackInfo(cur);
      if (!tr || tr.surah !== mode.surah) return;

      const nowSec = audio.currentTime;
      const nowMs = nowSec * 1000;

      // Clean boundary transition BEFORE next ayat/surah bleeds in
      if (nowSec >= mode.trackEndSec - 0.08) {
        advancingTrackRef.current = true;
        const next = computeNextTrackCursor(cur);
        if (!next) {
          playGenRef.current += 1;
          shouldPlayRef.current = false;
          clearTimers();
          stopRaf();
          clearTartilDomHighlights();
          audio.pause();
          stopSilenceAnchor();
          setIsPlaying(false);
          setIsBuffering(false);
          setCurrentTime(0);
          setMediaPlaybackState('none');
          releaseWakeLock();
          advancingTrackRef.current = false;
          return;
        }

        // Repeating the exact same track -> seek straight back to start with ZERO src swap!
        if (next.catKey === cur.catKey && next.trackIdx === cur.trackIdx) {
          cursorRef.current = next;
          try {
            audio.currentTime = mode.trackStartSec;
          } catch {
            // Ignore
          }
          setCurrentTime(0);
          setRepeatCount(next.repeatCount);
          setAyatOffset(0);
          updateMediaSessionMetadata(next, mode.qari);
          advancingTrackRef.current = false;
          return;
        }

        // Advancing to a different track seamlessly
        playCursorSync(next, qariRef.current, {
          resumeOffsetSec: 0,
          fromBackgroundAdvance: true,
        });
        return;
      }

      // Track which ayat inside the range is currently being recited (updates badge & Tartil)
      const activeVerse = cache.orderedTimings.find(
        (vt) =>
          vt.ayatNo >= tr.start &&
          vt.ayatNo <= tr.end &&
          nowMs >= vt.timestampFrom &&
          nowMs <= vt.timestampTo
      );
      if (activeVerse) {
        const expectedOffset = activeVerse.ayatNo - tr.start;
        if (expectedOffset !== cur.ayatOffset) {
          const updated: PlaybackCursor = { ...cur, ayatOffset: expectedOffset };
          cursorRef.current = updated;
          timingRef.current = activeVerse;
          if (!document.hidden) {
            setAyatOffset(expectedOffset);
            setActiveTiming(activeVerse);
          }
          updateMediaSessionMetadata(updated, mode.qari);
        }
      }
    },
    [
      clearTartilDomHighlights,
      clearTimers,
      computeNextTrackCursor,
      playCursorSync,
      releaseWakeLock,
      setMediaPlaybackState,
      stopRaf,
      stopSilenceAnchor,
      updateMediaSessionMetadata,
    ]
  );

  // Sync volume safely
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.volume = clampedVolume;
      audio.muted = clampedVolume === 0;
    } catch {
      // iOS hardware volume
    }
  }, [clampedVolume]);

  // Smooth rAF loop for Tartil word/char/latin/arti highlight sync (pauses while screen off)
  const updateTartilFrame = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audio.paused || document.hidden || !visibleRef.current) {
      rafRef.current = null;
      return;
    }

    syncChapterPlayback(audio);

    const mode = activeModeRef.current;
    const nowMs = audio.currentTime * 1000;
    const root = readingCardRef.current;

    if (tartilRef.current && root) {
      const wordNodes = root.querySelectorAll<HTMLElement>('.q-word');
      const totalWords = wordNodes.length;
      if (totalWords > 0) {
        const tm = timingRef.current;
        const audioDurMs =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration * 1000
            : 0;

        let activePos: number | null = null;
        let activeSegRatio = 0;

        if (QC_QARI_MAP[qariRef.current] && tm?.segments?.length) {
          if (mode?.kind === 'chapter') {
            // Exact native chapter timestamps — zero drift!
            for (const seg of tm.segments) {
              if (nowMs >= seg.start && nowMs <= seg.end) {
                activePos = seg.pos;
                activeSegRatio = Math.min(
                  1,
                  Math.max(0, (nowMs - seg.start) / Math.max(1, seg.end - seg.start))
                );
                break;
              } else if (nowMs > seg.end) {
                activePos = seg.pos;
                activeSegRatio = 1;
              }
            }
          } else {
            // Relative timestamps normalized for isolated per-ayat MP3
            const rawSpan = Math.max(1, tm.timestampTo - tm.timestampFrom);
            const scale = audioDurMs > 0 ? audioDurMs / rawSpan : 1;
            for (const seg of tm.segments) {
              const relStart = Math.max(0, (seg.start - tm.timestampFrom) * scale);
              const relEnd = Math.max(relStart + 1, (seg.end - tm.timestampFrom) * scale);
              if (nowMs >= relStart && nowMs <= relEnd) {
                activePos = seg.pos;
                activeSegRatio = Math.min(
                  1,
                  Math.max(0, (nowMs - relStart) / Math.max(1, relEnd - relStart))
                );
                break;
              } else if (nowMs > relEnd) {
                activePos = seg.pos;
                activeSegRatio = 1;
              }
            }
          }
        } else if (audioDurMs > 0 && mode?.kind === 'ayat') {
          const leadMs = Math.min(280, audioDurMs * 0.035);
          const tailMs = Math.min(360, audioDurMs * 0.045);
          const usableMs = Math.max(1, audioDurMs - leadMs - tailMs);
          if (nowMs >= leadMs) {
            const weights: number[] = [];
            let totalWeight = 0;
            wordNodes.forEach((wEl) => {
              const charLen = Math.max(2, (wEl.textContent || '').trim().length);
              weights.push(charLen);
              totalWeight += charLen;
            });
            const elapsed = Math.min(usableMs, nowMs - leadMs);
            let acc = 0;
            for (let i = 0; i < weights.length; i++) {
              const segMs = (weights[i] / Math.max(1, totalWeight)) * usableMs;
              const start = acc;
              const end = acc + segMs;
              acc = end;
              if (elapsed >= start && elapsed <= end) {
                activePos = Number(wordNodes[i].dataset.pos || i + 1);
                activeSegRatio = Math.min(
                  1,
                  Math.max(0, (elapsed - start) / Math.max(1, segMs))
                );
                break;
              } else if (elapsed > end) {
                activePos = Number(wordNodes[i].dataset.pos || i + 1);
                activeSegRatio = 1;
              }
            }
          }
        }

        wordNodes.forEach((wEl, idx) => {
          const pos = Number(wEl.dataset.pos || idx + 1);
          const chars = wEl.querySelectorAll<HTMLElement>('.q-char');
          if (activePos !== null && pos < activePos) {
            wEl.classList.add('word-passed');
            wEl.classList.remove('word-active');
            chars.forEach((c) => {
              c.classList.add('char-passed');
              c.classList.remove('char-active');
            });
          } else if (activePos !== null && pos === activePos) {
            wEl.classList.add('word-active');
            wEl.classList.remove('word-passed');
            const targetCharIdx =
              chars.length > 0
                ? Math.min(chars.length - 1, Math.floor(activeSegRatio * chars.length))
                : 0;
            chars.forEach((c, ci) => {
              if (ci < targetCharIdx) {
                c.classList.add('char-passed');
                c.classList.remove('char-active');
              } else if (ci === targetCharIdx && activeSegRatio < 1) {
                c.classList.add('char-active');
                c.classList.remove('char-passed');
              } else {
                c.classList.remove('char-active', 'char-passed');
              }
            });
          } else {
            wEl.classList.remove('word-active', 'word-passed');
            chars.forEach((c) => c.classList.remove('char-active', 'char-passed'));
          }
        });

        root.querySelectorAll<HTMLElement>('.latin-word').forEach((lEl, idx) => {
          const pos = Number(lEl.dataset.pos || idx + 1);
          if (activePos !== null && pos < activePos) {
            lEl.classList.add('word-passed');
            lEl.classList.remove('word-active');
          } else if (activePos !== null && pos === activePos && activeSegRatio < 1) {
            lEl.classList.add('word-active');
            lEl.classList.remove('word-passed');
          } else {
            lEl.classList.remove('word-active', 'word-passed');
          }
        });

        const artiNodes = root.querySelectorAll<HTMLElement>('.arti-word');
        if (artiNodes.length > 0 && activePos !== null) {
          const verseProg = Math.min(
            1,
            Math.max(0, (activePos - 1 + activeSegRatio) / Math.max(1, totalWords))
          );
          const activeArtiIdx = Math.min(
            artiNodes.length - 1,
            Math.floor(verseProg * artiNodes.length)
          );
          artiNodes.forEach((aEl, idx) => {
            if (idx < activeArtiIdx) {
              aEl.classList.add('word-passed');
              aEl.classList.remove('word-active');
            } else if (idx === activeArtiIdx) {
              aEl.classList.add('word-active');
              aEl.classList.remove('word-passed');
            } else {
              aEl.classList.remove('word-active', 'word-passed');
            }
          });
        }
      }
    }

    rafRef.current = requestAnimationFrame(updateTartilFrame);
  }, [syncChapterPlayback]);

  // Re-sync UI & Tartil immediately when unlocking phone / returning from minimized browser
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        stopRaf();
        return;
      }
      const liveCur = cursorRef.current;
      syncReactCursor(liveCur);
      const audio = audioRef.current;
      if (audio) {
        lastProgressRef.current = { time: audio.currentTime || 0, at: Date.now() };
        const mode = activeModeRef.current;
        if (mode?.kind === 'chapter') {
          setDuration(Math.max(0.1, mode.trackEndSec - mode.trackStartSec));
          setCurrentTime(Math.max(0, audio.currentTime - mode.trackStartSec));
        } else {
          setCurrentTime(audio.currentTime || 0);
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setDuration(audio.duration);
          }
        }
        setIsPlaying(!audio.paused || shouldPlayRef.current);
        if (!audio.paused) {
          stopRaf();
          rafRef.current = requestAnimationFrame(updateTartilFrame);
          requestWakeLock();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [requestWakeLock, stopRaf, syncReactCursor, updateTartilFrame]);

  // Stable cached fetchers (UI text & continuous chapter stream metadata)
  const fetchSurah = useCallback(async (num: number): Promise<SurahDetail | null> => {
    const cached = surahCacheRef.current[num];
    if (cached) return cached;
    try {
      const res = await fetch(`${EQURAN_API}/surat/${num}`);
      const json = (await res.json()) as { data?: SurahDetail };
      if (json.data) {
        surahCacheRef.current[num] = json.data;
        return json.data;
      }
    } catch {
      // Ignore
    }
    return null;
  }, []);

  const fetchVerseWords = useCallback(
    async (
      surahNo: number,
      ayatNo: number
    ): Promise<{ words: WordData[]; juzNumber?: number; pageNumber?: number } | null> => {
      const key = `${surahNo}:${ayatNo}`;
      const cached = wordsCacheRef.current[key];
      if (cached) return cached;
      try {
        const res = await fetch(
          `${QURAN_COM_API}/verses/by_key/${key}?language=id&words=true&word_fields=text_uthmani,transliteration,translation`
        );
        const json = (await res.json()) as {
          verse?: {
            juz_number?: number;
            page_number?: number;
            words?: Array<{
              position: number;
              char_type_name?: string;
              text_uthmani?: string;
              transliteration?: { text?: string };
              translation?: { text?: string };
            }>;
          };
        };
        if (!json.verse) return null;
        const words: WordData[] = (json.verse.words || [])
          .filter((w) => w.char_type_name === 'word')
          .map((w) => ({
            pos: w.position,
            text: w.text_uthmani || '',
            latin: w.transliteration?.text || '',
            arti: w.translation?.text || '',
          }));
        const entry = {
          words,
          juzNumber: json.verse.juz_number,
          pageNumber: json.verse.page_number,
        };
        wordsCacheRef.current[key] = entry;
        return entry;
      } catch {
        return null;
      }
    },
    []
  );

  const fetchChapterStream = useCallback(
    async (surahNo: number, qariId: string): Promise<ChapterStreamCache | null> => {
      const qc = QC_QARI_MAP[qariId];
      if (!qc) return null;
      const cacheKey = `${qc.qcId}:${surahNo}`;
      const cached = chapterCacheRef.current[cacheKey];
      if (cached) return cached;
      try {
        const res = await fetch(
          `${QURAN_COM_API}/chapter_recitations/${qc.qcId}/${surahNo}?segments=true`
        );
        const json = (await res.json()) as {
          audio_file?: {
            audio_url?: string;
            timestamps?: Array<{
              verse_key: string;
              timestamp_from: number;
              timestamp_to: number;
              segments?: number[][];
            }>;
          };
        };
        const af = json.audio_file;
        if (!af?.audio_url) return null;
        const timings: Record<number, VerseTiming> = {};
        const orderedTimings: VerseTiming[] = [];
        for (const t of af.timestamps || []) {
          const ayatNo = Number(t.verse_key.split(':')[1]);
          const segments = (t.segments || [])
            .filter((s) => s.length >= 3)
            .map((s) => ({ pos: s[0], start: s[1], end: s[2] }));
          const vt: VerseTiming = {
            ayatNo,
            verseKey: t.verse_key,
            timestampFrom: t.timestamp_from,
            timestampTo: t.timestamp_to,
            segments,
          };
          timings[ayatNo] = vt;
          orderedTimings.push(vt);
        }
        const entry: ChapterStreamCache = {
          audioUrl: af.audio_url,
          timings,
          orderedTimings,
        };
        chapterCacheRef.current[cacheKey] = entry;
        return entry;
      } catch {
        return null;
      }
    },
    []
  );

  // SYNCHRONOUS ended handler
  const handleEnded = useCallback(() => {
    const audio = audioRef.current;
    if (audio && activeUrlRef.current && audio.currentSrc) {
      try {
        if (new URL(audio.currentSrc).href !== new URL(activeUrlRef.current).href) {
          return;
        }
      } catch {
        // Ignore URL parsing edge case
      }
    }

    const mode = activeModeRef.current;
    const next =
      mode?.kind === 'chapter'
        ? computeNextTrackCursor(cursorRef.current)
        : computeNextAyatCursor(cursorRef.current);

    if (!next) {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      clearTartilDomHighlights();
      stopSilenceAnchor();
      setIsPlaying(false);
      setIsBuffering(false);
      setHasActivatedAudio(false);
      setCurrentTime(0);
      setMediaPlaybackState('none');
      releaseWakeLock();
      return;
    }

    playCursorSync(next, qariRef.current, {
      resumeOffsetSec: 0,
      fromBackgroundAdvance: true,
    });
  }, [
    clearTartilDomHighlights,
    clearTimers,
    computeNextAyatCursor,
    computeNextTrackCursor,
    playCursorSync,
    releaseWakeLock,
    setMediaPlaybackState,
    stopRaf,
    stopSilenceAnchor,
  ]);

  const handleSkipNext = useCallback(() => {
    const next = computeNextAyatCursor(cursorRef.current);
    if (!next) {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      clearTartilDomHighlights();
      audioRef.current?.pause();
      stopSilenceAnchor();
      setIsPlaying(false);
      setIsBuffering(false);
      setMediaPlaybackState('none');
      releaseWakeLock();
      return;
    }
    if (shouldPlayRef.current || isPlaying) {
      playCursorSync(next, qariRef.current, { resumeOffsetSec: 0 });
    } else {
      cursorRef.current = next;
      syncReactCursor(next);
      activeUrlRef.current = '';
      activeModeRef.current = null;
      setCurrentTime(0);
      setDuration(0);
      updateMediaSessionMetadata(next, qariRef.current);
    }
  }, [
    clearTartilDomHighlights,
    clearTimers,
    computeNextAyatCursor,
    isPlaying,
    playCursorSync,
    releaseWakeLock,
    setMediaPlaybackState,
    stopRaf,
    stopSilenceAnchor,
    syncReactCursor,
    updateMediaSessionMetadata,
  ]);

  const handleSkipPrev = useCallback(() => {
    const cur = cursorRef.current;
    const keepPlaying = shouldPlayRef.current || isPlaying;
    let prev: PlaybackCursor | null = null;

    if (cur.ayatOffset > 0) {
      prev = { ...cur, ayatOffset: cur.ayatOffset - 1 };
    } else if (cur.trackIdx > 0) {
      const prevTrackIdx = cur.trackIdx - 1;
      const prevTrack = RUQYAH_CATALOG[cur.catKey].tracks[prevTrackIdx];
      const prevLastOffset = prevTrack ? Math.max(0, prevTrack.end - prevTrack.start) : 0;
      prev = { ...cur, trackIdx: prevTrackIdx, ayatOffset: prevLastOffset, repeatCount: 0 };
    } else if (audioRef.current) {
      const mode = activeModeRef.current;
      audioRef.current.currentTime = mode?.kind === 'chapter' ? mode.trackStartSec : 0;
      setCurrentTime(0);
      updateMediaPositionState(audioRef.current, true);
      return;
    }

    if (!prev) return;
    if (keepPlaying) {
      playCursorSync(prev, qariRef.current, { resumeOffsetSec: 0 });
    } else {
      cursorRef.current = prev;
      syncReactCursor(prev);
      activeUrlRef.current = '';
      activeModeRef.current = null;
      setCurrentTime(0);
      setDuration(0);
      updateMediaSessionMetadata(prev, qariRef.current);
    }
  }, [
    isPlaying,
    playCursorSync,
    syncReactCursor,
    updateMediaPositionState,
    updateMediaSessionMetadata,
  ]);

  const handleAudioError = useCallback(() => {
    if (!shouldPlayRef.current) return;
    const myGen = playGenRef.current;
    const modeNow = activeModeRef.current;

    if (modeNow?.kind === 'chapter') {
      playCursorSync(cursorRef.current, qariRef.current, {
        resumeOffsetSec: 0,
        forceAyatMode: true,
        skipReactSync: true,
      });
      return;
    }
    if (retryCountRef.current < MAX_RETRY_PER_URL) {
      retryCountRef.current += 1;
      setIsBuffering(true);
      retryTimerRef.current = window.setTimeout(() => {
        if (playGenRef.current === myGen && shouldPlayRef.current) {
          playCursorSync(cursorRef.current, qariRef.current, {
            resumeOffsetSec: 0,
            isRetry: true,
            skipReactSync: true,
          });
        }
      }, 450);
      return;
    }
    if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
      candidateIdxRef.current += 1;
      retryCountRef.current = 0;
      setIsBuffering(true);
      playCursorSync(cursorRef.current, qariRef.current, {
        resumeOffsetSec: 0,
        isRetry: true,
        skipReactSync: true,
      });
      return;
    }
    shouldPlayRef.current = false;
    setIsPlaying(false);
    setIsBuffering(false);
    stopSilenceAnchor();
    setMediaPlaybackState('paused');
    setAudioNotice('Gagal memuat audio. Periksa koneksi lalu tekan Putar.');
    releaseWakeLock();
  }, [playCursorSync, releaseWakeLock, setMediaPlaybackState, stopSilenceAnchor]);

  // DATA-ONLY loader for UI text, Surah banner, Tartil word-by-word data & chapter timings.
  // Never stops or disrupts active <audio> playback!
  useEffect(() => {
    if (!track) return;
    let cancelled = false;
    setActiveWordPopup(null);
    setActiveTajwidRule(null);
    clearTartilDomHighlights();

    if (!surahCacheRef.current[track.surah]) setLoading(true);

    Promise.all([
      fetchSurah(track.surah),
      fetchVerseWords(track.surah, targetAyatNo),
      fetchChapterStream(track.surah, qari),
    ]).then(([s, wordInfo, chStream]) => {
      if (cancelled) return;
      setLoading(false);
      if (!s) return;
      const found = s.ayat.find((a) => a.nomorAyat === targetAyatNo) || null;
      if (!found) return;

      setLoaded({
        trackKey: targetTrackKey,
        surah: s,
        ayat: found,
        words: wordInfo?.words || found.words || [],
        juzNumber: wordInfo?.juzNumber ?? found.juzNumber,
        pageNumber: wordInfo?.pageNumber ?? found.pageNumber,
      });
      setActiveTiming(chStream?.timings[found.nomorAyat] || null);
      updateMediaSessionMetadata(
        { catKey, trackIdx, ayatOffset, repeatCount },
        qari
      );

      // Pre-cache next track's chapter stream metadata even when minimized so background playback stays continuous
      const nextTrCur = computeNextTrackCursor({ catKey, trackIdx, ayatOffset, repeatCount });
      if (nextTrCur) {
        const { track: nTr } = getCursorTrackInfo(nextTrCur);
        if (nTr) {
          fetchSurah(nTr.surah);
          fetchChapterStream(nTr.surah, qari);
        }
      }
      if (!document.hidden) {
        const nextAyatCur = computeNextAyatCursor({ catKey, trackIdx, ayatOffset, repeatCount });
        if (nextAyatCur) {
          const { track: nTr, ayatNo: nNo } = getCursorTrackInfo(nextAyatCur);
          if (nTr) fetchVerseWords(nTr.surah, nNo);
        }
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetTrackKey, qari]);

  // Register full Media Session lock-screen transport controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported
      }
    };
    safeSet('play', () => {
      const audio = audioRef.current;
      const mode = activeModeRef.current;
      let resumeOffset = 0;
      if (audio && !audio.ended) {
        if (mode?.kind === 'chapter') {
          resumeOffset = Math.max(0, audio.currentTime - mode.trackStartSec);
        } else {
          resumeOffset = audio.currentTime || 0;
        }
      }
      playCursorSync(cursorRef.current, qariRef.current, { resumeOffsetSec: resumeOffset });
    });
    safeSet('pause', () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      audioRef.current?.pause();
      stopSilenceAnchor();
      setIsPlaying(false);
      setIsBuffering(false);
      setMediaPlaybackState('paused');
      releaseWakeLock();
    });
    safeSet('stop', () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      clearTartilDomHighlights();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      stopSilenceAnchor();
      setIsPlaying(false);
      setIsBuffering(false);
      setCurrentTime(0);
      setMediaPlaybackState('none');
      releaseWakeLock();
    });
    safeSet('nexttrack', handleSkipNext);
    safeSet('previoustrack', handleSkipPrev);
    safeSet('seekto', (details) => {
      const audio = audioRef.current;
      if (!audio || typeof details.seekTime !== 'number') return;
      const mode = activeModeRef.current;
      try {
        const target =
          mode?.kind === 'chapter'
            ? mode.trackStartSec + Math.max(0, details.seekTime)
            : Math.max(0, details.seekTime);
        audio.currentTime = target;
        setCurrentTime(Math.max(0, details.seekTime));
        updateMediaPositionState(audio, true);
      } catch {
        // Ignore
      }
    });
    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('stop', null);
      safeSet('nexttrack', null);
      safeSet('previoustrack', null);
      safeSet('seekto', null);
    };
  }, [
    clearTartilDomHighlights,
    clearTimers,
    handleSkipNext,
    handleSkipPrev,
    playCursorSync,
    releaseWakeLock,
    setMediaPlaybackState,
    stopRaf,
    stopSilenceAnchor,
    updateMediaPositionState,
  ]);

  useEffect(() => {
    if (!tartilSyncMode) clearTartilDomHighlights();
  }, [tartilSyncMode, clearTartilDomHighlights]);

  // Clean unmount when leaving Ruqyah page
  useEffect(() => {
    return () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      stopSilenceAnchor();
      setMediaPlaybackState('none');
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      releaseWakeLock();
    };
  }, [clearTimers, releaseWakeLock, setMediaPlaybackState, stopRaf, stopSilenceAnchor]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying || shouldPlayRef.current) {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      audio.pause();
      stopSilenceAnchor();
      setIsPlaying(false);
      setIsBuffering(false);
      setMediaPlaybackState('paused');
      releaseWakeLock();
      return;
    }

    const mode = activeModeRef.current;
    let resumeOffset = 0;
    if (!audio.ended && audio.currentTime > 0) {
      if (mode?.kind === 'chapter') {
        const rel = audio.currentTime - mode.trackStartSec;
        const span = mode.trackEndSec - mode.trackStartSec;
        resumeOffset = rel >= 0 && rel < span - 0.15 ? rel : 0;
      } else if (duration > 0 && audio.currentTime < duration - 0.15) {
        resumeOffset = audio.currentTime;
      }
    }
    playCursorSync(cursorRef.current, qariRef.current, { resumeOffsetSec: resumeOffset });
  };

  const handleSeek = (nextDispTime: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(nextDispTime)) return;
    const mode = activeModeRef.current;
    try {
      const clamped = Math.max(0, Math.min(duration || nextDispTime, nextDispTime));
      audio.currentTime = mode?.kind === 'chapter' ? mode.trackStartSec + clamped : clamped;
      setCurrentTime(clamped);
      updateMediaPositionState(audio, true);
    } catch {
      // Ignore
    }
  };

  const stopAndDismiss = useCallback(() => {
    flushStatTick();
    playGenRef.current += 1;
    shouldPlayRef.current = false;
    clearTimers();
    stopRaf();
    clearTartilDomHighlights();
    if (audioRef.current) {
      audioRef.current.pause();
      try {
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    stopSilenceAnchor();
    setIsPlaying(false);
    setIsBuffering(false);
    setHasActivatedAudio(false);
    setCurrentTime(0);
    setMediaPlaybackState('none');
    releaseWakeLock();
  }, [
    clearTartilDomHighlights,
    clearTimers,
    flushStatTick,
    releaseWakeLock,
    setMediaPlaybackState,
    stopRaf,
    stopSilenceAnchor,
  ]);

  // Stop & dismiss Ruqyah whenever any other audio source starts playing in the app
  useEffect(() => {
    return subscribeOtherAudioPlay('ruqyah', () => {
      stopAndDismiss();
    });
  }, [stopAndDismiss]);

  // Restart Tartil RAF cleanly when returning to the Ruqyah view while audio is playing
  useEffect(() => {
    if (visible && !document.hidden) {
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        stopRaf();
        rafRef.current = requestAnimationFrame(updateTartilFrame);
      }
    } else if (!visible) {
      stopRaf();
    }
  }, [visible, stopRaf, updateTartilFrame]);

  // Keep refs to latest handlers so external mini-player signals never use stale closures
  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;
  const handleSeekRef = useRef(handleSeek);
  handleSeekRef.current = handleSeek;
  const handleSkipPrevRef = useRef(handleSkipPrev);
  handleSkipPrevRef.current = handleSkipPrev;
  const handleSkipNextRef = useRef(handleSkipNext);
  handleSkipNextRef.current = handleSkipNext;
  const stopAndDismissRef = useRef(stopAndDismiss);
  stopAndDismissRef.current = stopAndDismiss;

  useEffect(() => {
    if (externalToggleSignal !== lastExtToggleRef.current) {
      lastExtToggleRef.current = externalToggleSignal;
      togglePlayRef.current();
    }
  }, [externalToggleSignal]);

  useEffect(() => {
    if (externalStopSignal !== lastExtStopRef.current) {
      lastExtStopRef.current = externalStopSignal;
      stopAndDismissRef.current();
    }
  }, [externalStopSignal]);

  useEffect(() => {
    if (externalPrevSignal !== lastExtPrevRef.current) {
      lastExtPrevRef.current = externalPrevSignal;
      handleSkipPrevRef.current();
    }
  }, [externalPrevSignal]);

  useEffect(() => {
    if (externalNextSignal !== lastExtNextRef.current) {
      lastExtNextRef.current = externalNextSignal;
      handleSkipNextRef.current();
    }
  }, [externalNextSignal]);

  useEffect(() => {
    if (externalSeekRequest && externalSeekRequest.id !== lastExtSeekIdRef.current) {
      lastExtSeekIdRef.current = externalSeekRequest.id;
      handleSeekRef.current(externalSeekRequest.time);
    }
  }, [externalSeekRequest]);

  // Publish live Ruqyah mini-player state to App shell
  const qariDisplayName = useMemo(
    () => RUQYAH_QARI_OPTIONS.find((opt) => opt.id === qari)?.name || 'Qari Ruqyah',
    [qari]
  );

  useEffect(() => {
    if (!onPlayerStateChangeRef.current) return;
    const shortQari = qariDisplayName.replace(/^Syaikh\s+/i, '');
    const surahNum = track?.surah || 1;
    onPlayerStateChangeRef.current({
      active: hasActivatedAudio || isPlaying || isBuffering,
      isPlaying,
      isBuffering,
      title: track?.label || 'Audio Ruqyah',
      subtitle: `${shortQari} • QS. ${surahNum}:${targetAyatNo}`,
      surahNumber: surahNum,
      ayatNumber: targetAyatNo,
      currentTime,
      duration,
    });
  }, [
    hasActivatedAudio,
    isPlaying,
    isBuffering,
    track,
    qariDisplayName,
    targetAyatNo,
    currentTime,
    duration,
  ]);

  // Prefetch real vocal frequency spectrum for the active ayat (isolated CORS fetch, never touches main <audio>)
  useEffect(() => {
    if (!track || (!hasActivatedAudio && !isPlaying)) return;
    ensureAyatSpectrum(qari, track.surah, targetAyatNo);
  }, [qari, track, targetAyatNo, hasActivatedAudio, isPlaying]);

  // Expose lightweight live clock to RuqyahMiniPlayer for 60fps audio-reactive equalizer bars
  useEffect(() => {
    const surahNum = track?.surah || 1;
    registerRuqyahLiveAudio({
      isPlaying,
      isBuffering,
      qari,
      surah: surahNum,
      ayat: targetAyatNo,
      volume: clampedVolume,
      getRelativeTimeSec: () => {
        const audio = audioRef.current;
        if (!audio) return 0;
        const mode = activeModeRef.current;
        const tm = timingRef.current;
        if (mode?.kind === 'chapter' && tm) {
          return Math.max(0, audio.currentTime - tm.timestampFrom / 1000);
        }
        return Math.max(0, audio.currentTime || 0);
      },
      getAyatDurationSec: () => {
        const audio = audioRef.current;
        const mode = activeModeRef.current;
        const tm = timingRef.current;
        if (mode?.kind === 'chapter' && tm) {
          return Math.max(0.1, (tm.timestampTo - tm.timestampFrom) / 1000);
        }
        return audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : 0.1;
      },
      getTiming: () => timingRef.current,
    });
    return () => {
      registerRuqyahLiveAudio(null);
    };
  }, [isPlaying, isBuffering, qari, track, targetAyatNo, clampedVolume]);

  const handleSelectCategory = (key: RuqyahCategoryKey) => {
    if (key === catKey) return;
    const next: PlaybackCursor = { catKey: key, trackIdx: 0, ayatOffset: 0, repeatCount: 0 };
    if (shouldPlayRef.current || isPlaying) {
      playCursorSync(next, qariRef.current, { resumeOffsetSec: 0 });
    } else {
      cursorRef.current = next;
      syncReactCursor(next);
      activeUrlRef.current = '';
      activeModeRef.current = null;
      setCurrentTime(0);
      setDuration(0);
      updateMediaSessionMetadata(next, qariRef.current);
    }
  };

  const handleSelectTrack = (idx: number) => {
    const next: PlaybackCursor = {
      catKey: cursorRef.current.catKey,
      trackIdx: idx,
      ayatOffset: 0,
      repeatCount: 0,
    };
    playCursorSync(next, qariRef.current, { resumeOffsetSec: 0 });
  };

  const handleChangeQariSafe = (nextQari: string) => {
    if (nextQari === qari) return;
    const wasPlaying = shouldPlayRef.current || isPlaying;
    qariRef.current = nextQari;
    onChangeQari(nextQari);
    if (wasPlaying) {
      playCursorSync(cursorRef.current, nextQari, { resumeOffsetSec: 0 });
    } else {
      activeUrlRef.current = '';
      activeModeRef.current = null;
      setCurrentTime(0);
      setDuration(0);
      updateMediaSessionMetadata(cursorRef.current, nextQari);
    }
  };

  const activeSurah = loaded?.trackKey === targetTrackKey ? loaded.surah : null;
  const activeAyat = loaded?.trackKey === targetTrackKey ? loaded.ayat : null;
  const activeWords = loaded?.trackKey === targetTrackKey ? loaded.words : [];
  const activeJuz = activeSurah
    ? loaded?.juzNumber || resolveJuzBySurahAyat(activeSurah.nomor, activeAyat?.nomorAyat || 1)
    : track
      ? resolveJuzBySurahAyat(track.surah, targetAyatNo)
      : 1;
  const activePage = loaded?.pageNumber;

  const progressPct = useMemo(
    () => (duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0),
    [currentTime, duration]
  );

  const renderArabicText = () => {
    if (!activeAyat) return null;
    const wrapChars = (str: string, keyPrefix: string) => {
      if (!tartilSyncMode) return str;
      return splitArabicClusters(str).map((ch, ci) =>
        /\S/.test(ch) ? (
          <span key={`${keyPrefix}-${ci}`} className="q-char">
            {ch}
          </span>
        ) : (
          ch
        )
      );
    };

    const renderClusters = (text: string) => {
      if (!tajwidOn) return wrapChars(text, 'p');
      const segs = parseTajwidSegments(text);
      return segs.map((seg, si) =>
        seg.rule ? (
          <span
            key={si}
            className={seg.rule}
            onClick={(e) => {
              e.stopPropagation();
              setActiveTajwidRule(seg.rule);
            }}
            title={TAJWID_RULES_DB[seg.rule]?.name || seg.rule}
          >
            {wrapChars(seg.text, `tj-${si}`)}
          </span>
        ) : (
          <span key={si}>{wrapChars(seg.text, `pl-${si}`)}</span>
        )
      );
    };

    if (activeWords.length > 0) {
      return activeWords.map((w, idx) => (
        <span key={w.pos}>
          <span
            className="q-word"
            data-pos={w.pos}
            onClick={(e) => {
              e.stopPropagation();
              setActiveWordPopup(w);
            }}
            title="Ketuk kata untuk melihat arti per-kata"
          >
            {renderClusters(w.text)}
          </span>
          {idx < activeWords.length - 1 ? ' ' : ''}
        </span>
      ));
    }

    const rawWords = (activeAyat.teksArab || '').trim().split(/\s+/).filter(Boolean);
    return rawWords.map((rw, idx) => (
      <span key={idx}>
        <span className="q-word" data-pos={idx + 1}>
          {renderClusters(rw)}
        </span>
        {idx < rawWords.length - 1 ? ' ' : ''}
      </span>
    ));
  };

  const renderLatinText = () => {
    if (!activeAyat) return null;
    const words =
      activeWords.length > 0 && activeWords[0].latin
        ? activeWords.map((w) => ({ pos: w.pos, text: w.latin }))
        : (activeAyat.teksLatin || '')
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((t, i) => ({ pos: i + 1, text: t }));

    return words.map((w, idx) => (
      <span key={idx}>
        <span className="latin-word" data-pos={w.pos}>
          {w.text}
        </span>{' '}
      </span>
    ));
  };

  const renderArtiText = () => {
    if (!activeAyat) return null;
    const words = (activeAyat.teksIndonesia || '').trim().split(/\s+/).filter(Boolean);
    return words.map((w, idx) => (
      <span key={idx}>
        <span className="arti-word">{w}</span>{' '}
      </span>
    ));
  };

  return (
    <div className={visible ? 'h-full overflow-y-auto' : 'hidden'} aria-hidden={!visible}>
      {/* Main recitation audio element — continuous stream, never calls .load() on swap */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onPlay={() => {
          announceAudioPlay('ruqyah');
          setHasActivatedAudio(true);
          setIsPlaying(true);
          setIsBuffering(false);
          setMediaPlaybackState('playing');
          startSilenceAnchor();
          if (lastStatTickRef.current === 0) lastStatTickRef.current = Date.now();
          if (!document.hidden && visibleRef.current) {
            stopRaf();
            rafRef.current = requestAnimationFrame(updateTartilFrame);
          }
        }}
        onPlaying={() => {
          setIsBuffering(false);
          setAudioNotice(null);
          setMediaPlaybackState('playing');
          if (lastStatTickRef.current === 0) lastStatTickRef.current = Date.now();
          lastProgressRef.current = {
            time: audioRef.current?.currentTime || 0,
            at: Date.now(),
          };
          if (!document.hidden && visibleRef.current) {
            stopRaf();
            rafRef.current = requestAnimationFrame(updateTartilFrame);
          }
        }}
        onWaiting={() => {
          flushStatTick();
          if (shouldPlayRef.current) setIsBuffering(true);
        }}
        onPause={() => {
          flushStatTick();
          stopRaf();
          if (!shouldPlayRef.current) {
            stopSilenceAnchor();
            setIsPlaying(false);
            setMediaPlaybackState('paused');
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          // Runs in background even when browser is minimized!
          syncChapterPlayback(el);

          if (!el.paused && !el.ended && el.readyState >= 2) {
            const now = Date.now();
            if (lastStatTickRef.current === 0) {
              lastStatTickRef.current = now;
            } else {
              const delta = (now - lastStatTickRef.current) / 1000;
              if (delta >= 2) {
                onMurottalTickRef.current(Math.min(delta, 15), { kind: 'ruqyah' });
                lastStatTickRef.current = now;
              }
            }
          }

          const mode = activeModeRef.current;
          if (!document.hidden) {
            if (mode?.kind === 'chapter') {
              setCurrentTime(Math.max(0, el.currentTime - mode.trackStartSec));
            } else {
              setCurrentTime(el.currentTime);
            }
          }
          if (Math.abs(el.currentTime - lastProgressRef.current.time) > 0.05) {
            lastProgressRef.current = { time: el.currentTime, at: Date.now() };
          }
          updateMediaPositionState(el);
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (pendingSeekSecRef.current !== null) {
            try {
              el.currentTime = pendingSeekSecRef.current;
              pendingSeekSecRef.current = null;
            } catch {
              // Ignore
            }
          }
          const mode = activeModeRef.current;
          if (mode?.kind === 'chapter') {
            setDuration(Math.max(0.1, mode.trackEndSec - mode.trackStartSec));
          } else if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
          updateMediaPositionState(el, true);
        }}
        onEnded={() => {
          flushStatTick();
          handleEnded();
        }}
        onError={() => {
          flushStatTick(true);
          handleAudioError();
        }}
      />

      {/* Pure digital-silence anchor (all 0x00 PCM bytes, zero noise/clicks) to preserve mobile background AudioFocus across swaps */}
      <audio
        ref={anchorRef}
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
        className="fixed bottom-0 right-0 w-px h-px opacity-0 pointer-events-none"
      />

      <div className="max-w-[960px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        {/* Page Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)] truncate">
                Audio Ruqyah Syar&apos;iyyah
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] truncate">
                {cat.title} &bull; {cat.tracks.length} rangkaian &bull; Tetap jalan saat diminimize
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] px-3 py-1.5 rounded-xl tabular-nums shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            {trackIdx + 1} / {cat.tracks.length}
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {RUQYAH_CATEGORY_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => handleSelectCategory(key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 transition ${
                catKey === key
                  ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                  : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
              }`}
            >
              {RUQYAH_CATALOG[key].shortLabel}
            </button>
          ))}
        </div>

        {/* Active Player Card */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {/* Emerald Top Strip */}
          <div className="hero-pattern px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)]">
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-goldLight tabular-nums">
                QS. {track?.surah} &bull; Ayat {targetAyatNo}
                {trackLen > 1 && track ? ` (dari ${track.start}–${track.end})` : ''}
                {tartilSyncMode
                  ? hasExactSegments
                    ? ' • Tartil Per-Kata'
                    : ' • Tartil Sinkron'
                  : ''}
              </p>
              <h2 className="text-sm sm:text-base font-extrabold truncate mt-0.5">
                {track?.label}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleTartilSync}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition cursor-pointer ${
                  tartilSyncMode
                    ? 'bg-goldAccent text-emeraldDark border-goldLight'
                    : 'bg-emeraldDark/75 text-emerald-50 border-goldAccent/45 hover:border-goldLight'
                }`}
                title="Sorot bacaan Tartil per kata"
              >
                Tartil
              </button>
              <button
                type="button"
                onClick={onToggleTajwid}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition cursor-pointer ${
                  tajwidOn
                    ? 'bg-emerald-500/25 text-emerald-100 border-emerald-300/60'
                    : 'bg-emeraldDark/75 text-emerald-50 border-goldAccent/45 hover:border-goldLight'
                }`}
                title="Warna hukum Tajwid"
              >
                Tajwid
              </button>
              <select
                aria-label="Pilih Qari Ruqyah"
                value={qari}
                onChange={(e) => handleChangeQariSafe(e.target.value)}
                className="rounded-xl border border-goldAccent/45 bg-emeraldDark/75 px-3 py-1.5 text-xs font-bold text-emerald-50 outline-none cursor-pointer"
              >
                {RUQYAH_QARI_OPTIONS.map((q) => (
                  <option key={q.id} value={q.id} className="bg-emeraldDark text-white">
                    {q.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Jumlah Pengulangan"
                value={repeatMax}
                onChange={(e) => {
                  const nextRep = Number(e.target.value);
                  setRepeatMax(nextRep);
                  setRepeatCount(0);
                  repeatMaxRef.current = nextRep;
                  cursorRef.current = { ...cursorRef.current, repeatCount: 0 };
                  const mode = activeModeRef.current;
                  if (audioRef.current && mode?.kind === 'ayat' && track) {
                    audioRef.current.loop = track.start === track.end && nextRep === 0;
                  }
                }}
                className="rounded-xl border border-goldAccent/45 bg-emeraldDark/75 px-3 py-1.5 text-xs font-bold text-emerald-50 outline-none cursor-pointer"
              >
                {REPEAT_OPTIONS.map((r) => (
                  <option key={r} value={r} className="bg-emeraldDark text-white">
                    Ulang: {r === 0 ? '∞' : `${r}x`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reading Body */}
          <div className="p-5 sm:p-6 space-y-4">
            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{cat.desc}</p>

            {/* Al-Quran Style Surah Header Banner */}
            {activeSurah && (
              <div
                className="hero-pattern rounded-2xl px-4 py-3 text-center text-white border border-[var(--border-subtle)]"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <p className="text-[10.5px] font-bold uppercase tracking-widest text-goldLight/90 tabular-nums">
                  Surat ke-{activeSurah.nomor} &bull; Juz {activeJuz}
                  {activePage ? ` • Hal ${activePage}` : ''}
                </p>
                <h3 className="font-amiri text-[22px] sm:text-[24px] font-bold leading-snug tracking-tight text-goldLight mt-0.5">
                  {activeSurah.nomor}. {activeSurah.nama} &bull; {activeSurah.namaLatin}
                </h3>
                <p className="text-[11px] font-semibold text-emerald-100/90 mt-0.5">
                  {activeSurah.arti} &bull; {activeSurah.tempatTurun} &bull; {activeSurah.jumlahAyat} Ayat
                </p>
              </div>
            )}

            {loading || !activeAyat ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-[var(--ink-muted)]">
                <div className="w-8 h-8 rounded-full border-3 border-[var(--primary-soft)] border-t-emeraldDeep animate-spin" />
                <p className="text-xs font-semibold">Memuat bacaan ayat...</p>
              </div>
            ) : (
              <div
                ref={readingCardRef}
                className={`rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-5 space-y-3 ${
                  tajwidOn ? 'tajwid-on' : ''
                } ${tartilSyncMode ? 'tartil-sync-on' : ''}`}
              >
                <div className="ayat-arab text-right">
                  <span className="ayat-arab-text">{renderArabicText()}</span>
                  <span
                    title={`QS. ${activeSurah?.nomor || track?.surah}:${activeAyat.nomorAyat}`}
                    className="inline-flex items-center justify-center relative align-middle mx-2 w-9 h-9 rounded-full border-[1.7px] border-[var(--primary)] bg-[var(--surface-strong)] text-[var(--primary-ink)] select-none"
                  >
                    <span className="font-amiri text-[20px] font-bold leading-none -mt-0.5">
                      {toArabicDigits(activeAyat.nomorAyat)}
                    </span>
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-[var(--primary)] text-white text-[9px] font-extrabold leading-tight font-sans tabular-nums">
                      {activeAyat.nomorAyat}
                    </span>
                  </span>
                </div>

                <div className="pt-2 border-t border-dashed border-[var(--border-subtle)] space-y-1.5">
                  <p className="text-xs sm:text-[13px] italic font-semibold leading-relaxed text-[var(--primary-ink)]">
                    {renderLatinText()}
                  </p>
                  <p className="text-xs sm:text-[13.5px] leading-relaxed text-[var(--arti-ink)]">
                    &ldquo;{renderArtiText()}&rdquo;
                  </p>
                </div>

                {activeWordPopup && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-strong)] px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span dir="rtl" className="font-arabic text-xl text-[var(--primary-ink)] shrink-0">
                        {activeWordPopup.text}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--ink)] truncate">
                          {activeWordPopup.latin || '—'}
                        </p>
                        <p className="text-[var(--ink-muted)] truncate">
                          {activeWordPopup.arti || 'Arti per-kata belum tersedia'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveWordPopup(null)}
                      className="p-1 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                      aria-label="Tutup arti kata"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {activeTajwidRule && TAJWID_RULES_DB[activeTajwidRule] && (
                  <div className="flex items-start justify-between gap-3 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-strong)] px-3.5 py-2.5 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-bold text-[var(--primary-ink)] flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: TAJWID_RULES_DB[activeTajwidRule].dotColor }}
                        />
                        {TAJWID_RULES_DB[activeTajwidRule].name}
                      </p>
                      <p className="text-[var(--ink-muted)] leading-relaxed">
                        {TAJWID_RULES_DB[activeTajwidRule].how}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTajwidRule(null)}
                      className="p-1 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                      aria-label="Tutup info tajwid"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="relative flex items-center">
                <input
                  type="range"
                  aria-label="Posisi audio Ruqyah"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  disabled={!duration}
                  className="lentera-range w-full h-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                <span>{fmtTime(currentTime)}</span>
                <span className="truncate px-2">
                  {audioNotice ? (
                    <span className="la-amber-text">{audioNotice}</span>
                  ) : isBuffering ? (
                    'Menyiapkan audio jernih...'
                  ) : (
                    `${Math.round(progressPct)}%`
                  )}
                </span>
                <span>{fmtTime(duration)}</span>
              </div>
            </div>

            {/* Playback Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                <Repeat className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                <span>
                  {repeatMax === 0
                    ? `Putaran ke-${repeatCount + 1} (∞)`
                    : `Putaran ${repeatCount + 1}/${repeatMax}`}
                </span>
              </div>

              <div className="flex items-center justify-center gap-3 mx-auto sm:mx-0">
                <button
                  type="button"
                  onClick={handleSkipPrev}
                  className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep flex items-center justify-center text-[var(--ink)] cursor-pointer transition"
                  aria-label="Ayat sebelumnya"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="inline-flex items-center gap-2 rounded-xl bg-emeraldDeep hover:bg-emeraldDark border border-[var(--border-strong)] text-white px-7 py-2.5 text-sm font-bold cursor-pointer shadow-sm transition"
                >
                  {isBuffering && !isPlaying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Memuat
                    </>
                  ) : isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" /> Jeda
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" /> Putar
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSkipNext}
                  className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep flex items-center justify-center text-[var(--ink)] cursor-pointer transition"
                  aria-label="Ayat berikutnya"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-center sm:justify-end w-full sm:w-auto">
                <VolumeControl
                  volume={volume}
                  onChangeVolume={(next) => {
                    onChangeVolume(next);
                    if (audioRef.current) {
                      try {
                        audioRef.current.volume = Math.max(0, Math.min(1, next));
                        audioRef.current.muted = next === 0;
                      } catch {
                        // Ignore iOS hardware volume
                      }
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Track List Grid */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-3"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--primary-ink)]">
              Daftar Rangkaian Bacaan
            </h3>
            <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
              {cat.tracks.length} rangkaian
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {cat.tracks.map((tr, i) => {
              const active = i === trackIdx;
              const ayatRange = tr.start === tr.end ? `Ayat ${tr.start}` : `Ayat ${tr.start}–${tr.end}`;
              return (
                <button
                  key={`${tr.surah}-${tr.start}-${tr.end}-${i}`}
                  type="button"
                  onClick={() => handleSelectTrack(i)}
                  className={`w-full text-left rounded-2xl border px-4 py-3 text-xs sm:text-[13px] cursor-pointer transition flex items-center gap-3 ${
                    active
                      ? 'bg-emeraldDeep text-white border-emeraldDeep font-bold shadow-sm'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60 font-semibold'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums border ${
                      active
                        ? 'bg-goldAccent text-emeraldDark border-goldLight'
                        : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--primary-ink)]'
                    }`}
                    title={`Surat ke-${tr.surah}`}
                  >
                    {tr.surah}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate">{tr.label}</span>
                    <span
                      className={`block text-[11px] font-medium mt-0.5 tabular-nums ${
                        active ? 'text-goldLight/90' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      QS. {tr.surah} &bull; {ayatRange} &bull; Urutan #{i + 1}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
