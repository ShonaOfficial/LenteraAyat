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

interface RuqyahViewProps {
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

const REPEAT_OPTIONS = [1, 3, 5, 7, 10, 0] as const;

// Maps equran.id Ruqyah qari IDs to Quran.com recitation IDs (for CDN mirror + word segments)
const QC_QARI_MAP: Record<string, { qcId: string; versesFolder: string }> = {
  '05': { qcId: '7', versesFolder: 'Alafasy/mp3' },
  '03': { qcId: '3', versesFolder: 'Sudais/mp3' },
};

const MAX_RETRY_PER_URL = 1;
const AYAT_TRANSITION_GAP_MS = 220;
const TRACK_TRANSITION_GAP_MS = 380;
const WATCHDOG_STALL_MS = 8500;

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function buildAyatAudioCandidates(
  surahNo: number,
  ayatNo: number,
  qari: string,
  ayat: Ayat
): string[] {
  const urls: string[] = [];
  const fileKey = `${pad3(surahNo)}${pad3(ayatNo)}.mp3`;
  const qc = QC_QARI_MAP[qari];

  // Prefer BunnyCDN-backed verses.quran.com isolated per-ayat MP3 when available (fast & clean)
  if (qc) {
    urls.push(`https://verses.quran.com/${qc.versesFolder}/${fileKey}`);
  }

  const eqUrl = ayat.audio?.[qari];
  if (eqUrl && !urls.includes(eqUrl)) {
    urls.push(eqUrl);
  }

  // Note: intentionally never fall back to a different qari to prevent voice mismatch noise.
  return urls;
}

export function RuqyahView({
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
}: RuqyahViewProps) {
  const [catKey, setCatKey] = useState<RuqyahCategoryKey>('semua');
  const [trackIdx, setTrackIdx] = useState(0);
  const [ayatOffset, setAyatOffset] = useState(0);
  const [repeatMax, setRepeatMax] = useState(1);
  const [repeatCount, setRepeatCount] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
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
  const hasExactSegments = Boolean(
    QC_QARI_MAP[qari] && activeTiming?.segments?.length
  );

  // Refs for stable playback control & zero race conditions
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const readingCardRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const surahCacheRef = useRef<Record<number, SurahDetail>>({});
  const wordsCacheRef = useRef<
    Record<string, { words: WordData[]; juzNumber?: number; pageNumber?: number }>
  >({});
  const timingsCacheRef = useRef<Record<string, Record<number, VerseTiming>>>({});

  const shouldPlayRef = useRef(false);
  const playGenRef = useRef(0);
  const advancingRef = useRef(false);
  const activeUrlRef = useRef('');
  const candidatesRef = useRef<string[]>([]);
  const candidateIdxRef = useRef(0);
  const retryCountRef = useRef(0);
  const lastProgressRef = useRef<{ time: number; at: number }>({ time: 0, at: 0 });
  const gapTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Always-fresh mirrors for callbacks/rAF
  const cursorRef = useRef<PlaybackCursor>({ catKey, trackIdx, ayatOffset, repeatCount });
  cursorRef.current = { catKey, trackIdx, ayatOffset, repeatCount };
  const repeatMaxRef = useRef(repeatMax);
  repeatMaxRef.current = repeatMax;
  const volumeRef = useRef(clampedVolume);
  volumeRef.current = clampedVolume;
  const tartilRef = useRef(tartilSyncMode);
  tartilRef.current = tartilSyncMode;
  const timingRef = useRef<VerseTiming | null>(activeTiming);
  timingRef.current = activeTiming;
  const loadedRef = useRef<LoadedAyatState | null>(loaded);
  loadedRef.current = loaded;
  const qariRef = useRef(qari);
  qariRef.current = qari;

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: string) => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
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

  const clearTimers = useCallback(() => {
    if (gapTimerRef.current !== null) {
      window.clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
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

  const stopAudioElement = useCallback((unload = false) => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
      if (audio.currentTime !== 0) {
        audio.currentTime = 0;
      }
      if (unload) {
        audio.removeAttribute('src');
        audio.load();
        activeUrlRef.current = '';
      }
    } catch {
      // Ignore browser media errors
    }
  }, []);

  // Compute the next position strictly following track -> repeat -> next track rules
  const computeNextCursor = useCallback(
    (cur: PlaybackCursor): { next: PlaybackCursor | null; trackChanged: boolean } => {
      const c = RUQYAH_CATALOG[cur.catKey];
      const tr = c.tracks[cur.trackIdx];
      if (!tr) return { next: null, trackChanged: false };
      const len = tr.end - tr.start + 1;

      if (cur.ayatOffset + 1 < len) {
        return {
          next: { ...cur, ayatOffset: cur.ayatOffset + 1 },
          trackChanged: false,
        };
      }
      if (repeatMaxRef.current === 0 || cur.repeatCount + 1 < repeatMaxRef.current) {
        return {
          next: { ...cur, repeatCount: cur.repeatCount + 1, ayatOffset: 0 },
          trackChanged: false,
        };
      }
      if (cur.trackIdx + 1 < c.tracks.length) {
        return {
          next: {
            ...cur,
            trackIdx: cur.trackIdx + 1,
            ayatOffset: 0,
            repeatCount: 0,
          },
          trackChanged: true,
        };
      }
      return { next: null, trackChanged: false };
    },
    []
  );

  // Sync volume safely
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.volume = clampedVolume;
      audio.muted = clampedVolume === 0;
    } catch {
      // iOS Safari volume is hardware-controlled
    }
  }, [clampedVolume]);

  // Smooth rAF loop for Tartil word / char / latin / arti highlight sync
  const updateTartilFrame = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audio.paused) {
      rafRef.current = null;
      return;
    }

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
          // Exact Quran.com word segments mapped cleanly to the isolated per-ayat MP3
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
        } else if (audioDurMs > 0) {
          // Character-weighted proportional Tartil fallback for equran.id-only qaris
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
                activeSegRatio = Math.min(1, Math.max(0, (elapsed - start) / Math.max(1, segMs)));
                break;
              } else if (elapsed > end) {
                activePos = Number(wordNodes[i].dataset.pos || i + 1);
                activeSegRatio = 1;
              }
            }
          }
        }

        // Arabic words & character clusters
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
            const targetCharIdx = Math.floor(
              activeSegRatio * Math.max(0, chars.length - 1)
            );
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

        // Latin transliteration word highlight
        const latinNodes = root.querySelectorAll<HTMLElement>('.latin-word');
        latinNodes.forEach((lEl, idx) => {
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

        // Approximate Indonesian translation progress highlight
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
  }, []);

  // Stable cached fetchers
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
      // Ignore network failure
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

  const fetchSurahTimings = useCallback(
    async (surahNo: number, qariId: string): Promise<Record<number, VerseTiming> | null> => {
      const qc = QC_QARI_MAP[qariId];
      if (!qc) return null;
      const cacheKey = `${qc.qcId}:${surahNo}`;
      const cached = timingsCacheRef.current[cacheKey];
      if (cached) return cached;
      try {
        const res = await fetch(
          `${QURAN_COM_API}/chapter_recitations/${qc.qcId}/${surahNo}?segments=true`
        );
        const json = (await res.json()) as {
          audio_file?: {
            timestamps?: Array<{
              verse_key: string;
              timestamp_from: number;
              timestamp_to: number;
              segments?: number[][];
            }>;
          };
        };
        const map: Record<number, VerseTiming> = {};
        for (const t of json.audio_file?.timestamps || []) {
          const ayatNo = Number(t.verse_key.split(':')[1]);
          const segments = (t.segments || [])
            .filter((s) => s.length >= 3)
            .map((s) => ({ pos: s[0], start: s[1], end: s[2] }));
          map[ayatNo] = {
            ayatNo,
            verseKey: t.verse_key,
            timestampFrom: t.timestamp_from,
            timestampTo: t.timestamp_to,
            segments,
          };
        }
        timingsCacheRef.current[cacheKey] = map;
        return map;
      } catch {
        return null;
      }
    },
    []
  );

  // Core clean audio loader & player with generation guard and auto-recovery
  const startPlaybackForLoaded = useCallback(
    async (
      item: LoadedAyatState,
      qariId: string,
      resumeTime = 0,
      isRetryAttempt = false
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      const myGen = ++playGenRef.current;
      advancingRef.current = false;
      clearTimers();
      stopRaf();

      if (!isRetryAttempt) {
        const candidates = buildAyatAudioCandidates(
          item.surah.nomor,
          item.ayat.nomorAyat,
          qariId,
          item.ayat
        );
        candidatesRef.current = candidates;
        candidateIdxRef.current = 0;
        retryCountRef.current = 0;
        clearTartilDomHighlights();
      }

      const url = candidatesRef.current[candidateIdxRef.current];
      if (!url) {
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setIsBuffering(false);
        setAudioNotice('Audio ayat ini tidak tersedia untuk qari terpilih.');
        releaseWakeLock();
        return;
      }

      onPauseMurottal();
      setAudioNotice(null);
      setIsBuffering(true);
      shouldPlayRef.current = true;

      try {
        audio.pause();
        const needsReload = activeUrlRef.current !== url || isRetryAttempt;
        if (needsReload) {
          activeUrlRef.current = url;
          audio.src = url;
          audio.load();
          setCurrentTime(resumeTime);
          if (!isRetryAttempt) setDuration(0);
        }
        if (resumeTime > 0.25) {
          try {
            audio.currentTime = resumeTime;
          } catch {
            // Seek applied after metadata loads
          }
        }
        audio.volume = volumeRef.current;
        audio.muted = volumeRef.current === 0;
      } catch {
        // Ignore transient reset errors
      }

      try {
        await audio.play();
        if (playGenRef.current !== myGen) return;
        lastProgressRef.current = { time: audio.currentTime || 0, at: Date.now() };
        setIsPlaying(true);
        setIsBuffering(false);
        requestWakeLock();

        // Start stall watchdog while playing
        watchdogTimerRef.current = window.setInterval(() => {
          const el = audioRef.current;
          if (!el || !shouldPlayRef.current || advancingRef.current || el.ended) return;
          if (el.paused) return;
          const now = Date.now();
          if (Math.abs(el.currentTime - lastProgressRef.current.time) > 0.05) {
            lastProgressRef.current = { time: el.currentTime, at: now };
            return;
          }
          if (now - lastProgressRef.current.at >= WATCHDOG_STALL_MS) {
            lastProgressRef.current = { time: el.currentTime, at: now };
            // Recover stalled stream transparently
            const curLoaded = loadedRef.current;
            if (!curLoaded) return;
            if (retryCountRef.current < MAX_RETRY_PER_URL) {
              retryCountRef.current += 1;
              setAudioNotice('Koneksi melambat, memuat ulang audio...');
              startPlaybackForLoaded(curLoaded, qariRef.current, el.currentTime, true);
            } else if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
              candidateIdxRef.current += 1;
              retryCountRef.current = 0;
              setAudioNotice('Beralih ke server audio cadangan...');
              startPlaybackForLoaded(curLoaded, qariRef.current, el.currentTime, true);
            }
          }
        }, 2000);
      } catch (err) {
        if (playGenRef.current !== myGen) return;
        const name = err instanceof Error ? err.name : '';
        // AbortError happens naturally when switching tracks quickly — never treat as fatal stop
        if (name === 'AbortError') return;
        if (name === 'NotAllowedError') {
          shouldPlayRef.current = false;
          setIsPlaying(false);
          setIsBuffering(false);
          setAudioNotice('Ketuk tombol Putar untuk memulai audio Ruqyah.');
          return;
        }
        // Real playback/decode failure -> retry or switch to mirror CDN
        if (retryCountRef.current < MAX_RETRY_PER_URL) {
          retryCountRef.current += 1;
          gapTimerRef.current = window.setTimeout(() => {
            if (playGenRef.current === myGen && shouldPlayRef.current) {
              startPlaybackForLoaded(item, qariId, resumeTime, true);
            }
          }, 550);
        } else if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
          candidateIdxRef.current += 1;
          retryCountRef.current = 0;
          startPlaybackForLoaded(item, qariId, resumeTime, true);
        } else {
          shouldPlayRef.current = false;
          setIsPlaying(false);
          setIsBuffering(false);
          setAudioNotice('Gagal memuat audio. Periksa koneksi lalu tekan Putar.');
          releaseWakeLock();
        }
      }
    },
    [
      clearTimers,
      clearTartilDomHighlights,
      onPauseMurottal,
      releaseWakeLock,
      requestWakeLock,
      stopRaf,
    ]
  );

  // Advance cleanly with a short silent gap so zero sound bleeds into the next ayat/surah
  const advanceTo = useCallback(
    (next: PlaybackCursor | null, trackChanged: boolean, autoContinue: boolean) => {
      playGenRef.current += 1;
      clearTimers();
      stopRaf();
      clearTartilDomHighlights();
      stopAudioElement(false);
      setCurrentTime(0);

      if (!next) {
        shouldPlayRef.current = false;
        advancingRef.current = false;
        setIsPlaying(false);
        setIsBuffering(false);
        releaseWakeLock();
        return;
      }

      advancingRef.current = true;
      shouldPlayRef.current = autoContinue;
      setIsBuffering(autoContinue);

      const applyCursor = () => {
        setCatKey(next.catKey);
        setTrackIdx(next.trackIdx);
        setAyatOffset(next.ayatOffset);
        setRepeatCount(next.repeatCount);
        advancingRef.current = false;
      };

      if (autoContinue) {
        const gapMs = trackChanged ? TRACK_TRANSITION_GAP_MS : AYAT_TRANSITION_GAP_MS;
        gapTimerRef.current = window.setTimeout(applyCursor, gapMs);
      } else {
        applyCursor();
      }
    },
    [clearTimers, clearTartilDomHighlights, releaseWakeLock, stopAudioElement, stopRaf]
  );

  const handleEnded = useCallback(() => {
    if (advancingRef.current) return;
    // Ignore stale ended events from an old source
    const audio = audioRef.current;
    if (audio && activeUrlRef.current && audio.currentSrc && audio.currentSrc !== activeUrlRef.current) {
      return;
    }
    const { next, trackChanged } = computeNextCursor(cursorRef.current);
    advanceTo(next, trackChanged, Boolean(next));
  }, [advanceTo, computeNextCursor]);

  const handleSkipNext = useCallback(() => {
    const { next, trackChanged } = computeNextCursor(cursorRef.current);
    if (!next) {
      advanceTo(null, false, false);
      return;
    }
    advanceTo(next, trackChanged, shouldPlayRef.current || isPlaying);
  }, [advanceTo, computeNextCursor, isPlaying]);

  const handleSkipPrev = useCallback(() => {
    const cur = cursorRef.current;
    const autoContinue = shouldPlayRef.current || isPlaying;
    if (cur.ayatOffset > 0) {
      advanceTo({ ...cur, ayatOffset: cur.ayatOffset - 1 }, false, autoContinue);
      return;
    }
    if (cur.trackIdx > 0) {
      const prevTrackIdx = cur.trackIdx - 1;
      const prevTrack = RUQYAH_CATALOG[cur.catKey].tracks[prevTrackIdx];
      const prevLastOffset = prevTrack ? Math.max(0, prevTrack.end - prevTrack.start) : 0;
      advanceTo(
        { ...cur, trackIdx: prevTrackIdx, ayatOffset: prevLastOffset, repeatCount: 0 },
        true,
        autoContinue
      );
    } else if (audioRef.current) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
    }
  }, [advanceTo, isPlaying]);

  const handleAudioError = useCallback(() => {
    if (advancingRef.current || !shouldPlayRef.current) return;
    const curLoaded = loadedRef.current;
    if (!curLoaded) return;
    const myGen = playGenRef.current;

    if (retryCountRef.current < MAX_RETRY_PER_URL) {
      retryCountRef.current += 1;
      setIsBuffering(true);
      gapTimerRef.current = window.setTimeout(() => {
        if (playGenRef.current === myGen && shouldPlayRef.current) {
          startPlaybackForLoaded(curLoaded, qariRef.current, 0, true);
        }
      }, 600);
      return;
    }
    if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
      candidateIdxRef.current += 1;
      retryCountRef.current = 0;
      setIsBuffering(true);
      startPlaybackForLoaded(curLoaded, qariRef.current, 0, true);
      return;
    }
    shouldPlayRef.current = false;
    setIsPlaying(false);
    setIsBuffering(false);
    setAudioNotice('Gagal memuat audio. Periksa koneksi lalu tekan Putar.');
    releaseWakeLock();
  }, [releaseWakeLock, startPlaybackForLoaded]);

  // Load surah, ayat, word-by-word data, and Tartil segments whenever cursor/track changes
  useEffect(() => {
    if (!track) return;
    let cancelled = false;
    setActiveWordPopup(null);
    setActiveTajwidRule(null);
    clearTartilDomHighlights();

    // Stop previous audio immediately when switching trackKey so old voice never bleeds through
    if (loadedRef.current?.trackKey !== targetTrackKey) {
      stopAudioElement(false);
      setCurrentTime(0);
      setDuration(0);
    }

    const alreadyHasSurah = Boolean(surahCacheRef.current[track.surah]);
    if (!alreadyHasSurah) setLoading(true);

    const surahPromise = fetchSurah(track.surah);
    const wordsPromise = fetchVerseWords(track.surah, targetAyatNo);
    const timingPromise = fetchSurahTimings(track.surah, qari);

    Promise.all([surahPromise, wordsPromise, timingPromise]).then(
      ([s, wordInfo, timingsMap]) => {
        if (cancelled) return;
        setLoading(false);
        if (!s) {
          setAudioNotice('Gagal memuat teks ayat. Periksa koneksi internet.');
          return;
        }
        const found = s.ayat.find((a) => a.nomorAyat === targetAyatNo) || null;
        if (!found) return;

        const nextLoaded: LoadedAyatState = {
          trackKey: targetTrackKey,
          surah: s,
          ayat: found,
          words: wordInfo?.words || found.words || [],
          juzNumber: wordInfo?.juzNumber ?? found.juzNumber,
          pageNumber: wordInfo?.pageNumber ?? found.pageNumber,
        };
        setLoaded(nextLoaded);
        setActiveTiming(timingsMap?.[found.nomorAyat] || null);

        // Update Media Session metadata & controls
        if ('mediaSession' in navigator) {
          try {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: `QS. ${s.nomor}. ${s.namaLatin} · Ayat ${found.nomorAyat}`,
              artist: RUQYAH_QARI_OPTIONS.find((q) => q.id === qari)?.name || 'LenteraAyat',
              album: cat.title,
            });
          } catch {
            // Ignore unsupported MediaMetadata
          }
        }

        // Prefetch ONLY the genuine next ayat in the sequence (never past track.end blindly)
        const { next } = computeNextCursor({ catKey, trackIdx, ayatOffset, repeatCount });
        if (next) {
          const nextTr = RUQYAH_CATALOG[next.catKey].tracks[next.trackIdx];
          if (nextTr) {
            const nextNo = Math.min(nextTr.end, nextTr.start + next.ayatOffset);
            fetchVerseWords(nextTr.surah, nextNo);
            fetchSurahTimings(nextTr.surah, qari);
            fetchSurah(nextTr.surah).then((ns) => {
              if (cancelled || !ns || !preloadRef.current) return;
              const na = ns.ayat.find((a) => a.nomorAyat === nextNo);
              if (!na) return;
              const urls = buildAyatAudioCandidates(nextTr.surah, nextNo, qari, na);
              if (urls[0] && preloadRef.current.src !== urls[0]) {
                preloadRef.current.src = urls[0];
              }
            });
          }
        }

        // If user is actively playing, immediately start this exact loaded ayat cleanly
        if (shouldPlayRef.current) {
          startPlaybackForLoaded(nextLoaded, qari, 0, false);
        }
      }
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetTrackKey, qari]);

  // Register Media Session transport controls so lock-screen/background audio never dies
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action
      }
    };
    safeSet('play', () => {
      const cur = loadedRef.current;
      if (cur) startPlaybackForLoaded(cur, qariRef.current, audioRef.current?.currentTime || 0, false);
    });
    safeSet('pause', () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      audioRef.current?.pause();
      setIsPlaying(false);
      setIsBuffering(false);
      releaseWakeLock();
    });
    safeSet('stop', () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      clearTartilDomHighlights();
      stopAudioElement(false);
      setIsPlaying(false);
      setIsBuffering(false);
      setCurrentTime(0);
      releaseWakeLock();
    });
    safeSet('nexttrack', handleSkipNext);
    safeSet('previoustrack', handleSkipPrev);
    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('stop', null);
      safeSet('nexttrack', null);
      safeSet('previoustrack', null);
    };
  }, [
    clearTartilDomHighlights,
    clearTimers,
    handleSkipNext,
    handleSkipPrev,
    releaseWakeLock,
    startPlaybackForLoaded,
    stopAudioElement,
    stopRaf,
  ]);

  // Clear Tartil highlights instantly when user toggles Tartil off
  useEffect(() => {
    if (!tartilSyncMode) {
      clearTartilDomHighlights();
    }
  }, [tartilSyncMode, clearTartilDomHighlights]);

  // Full cleanup on unmount — zero lingering audio when leaving Ruqyah
  useEffect(() => {
    return () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      clearTimers();
      stopRaf();
      stopAudioElement(true);
      if (preloadRef.current) {
        preloadRef.current.pause();
        preloadRef.current.removeAttribute('src');
        preloadRef.current.load();
      }
      releaseWakeLock();
    };
  }, [clearTimers, releaseWakeLock, stopAudioElement, stopRaf]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying || shouldPlayRef.current) {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      advancingRef.current = false;
      clearTimers();
      stopRaf();
      audio.pause();
      setIsPlaying(false);
      setIsBuffering(false);
      releaseWakeLock();
      return;
    }
    if (loaded && loaded.trackKey === targetTrackKey) {
      const resumeAt =
        audio.ended || (duration > 0 && audio.currentTime >= duration - 0.15)
          ? 0
          : audio.currentTime;
      startPlaybackForLoaded(loaded, qari, resumeAt, false);
    } else {
      shouldPlayRef.current = true;
      setIsBuffering(true);
    }
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(nextTime)) return;
    try {
      audio.currentTime = Math.max(0, Math.min(duration || nextTime, nextTime));
      setCurrentTime(audio.currentTime);
    } catch {
      // Ignore seek error before ready
    }
  };

  const handleSelectCategory = (key: RuqyahCategoryKey) => {
    if (key === catKey) return;
    const keepPlaying = shouldPlayRef.current || isPlaying;
    advanceTo({ catKey: key, trackIdx: 0, ayatOffset: 0, repeatCount: 0 }, true, keepPlaying);
  };

  const handleSelectTrack = (idx: number) => {
    playGenRef.current += 1;
    clearTimers();
    stopRaf();
    clearTartilDomHighlights();
    stopAudioElement(false);
    setCurrentTime(0);
    setDuration(0);
    shouldPlayRef.current = true;
    advancingRef.current = false;
    setIsBuffering(true);
    setTrackIdx(idx);
    setAyatOffset(0);
    setRepeatCount(0);
  };

  const handleChangeQariSafe = (nextQari: string) => {
    if (nextQari === qari) return;
    playGenRef.current += 1;
    clearTimers();
    stopRaf();
    clearTartilDomHighlights();
    stopAudioElement(false);
    setCurrentTime(0);
    setDuration(0);
    onChangeQari(nextQari);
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

  // Render Arabic clusters with Tajwid coloring & Tartil word/char spans (identical to MushafView)
  const renderArabicText = () => {
    if (!activeAyat) return null;
    const renderClusters = (text: string) => {
      const clusters = splitArabicClusters(text);
      return clusters.map((cl, ci) => {
        const segs = tajwidOn ? parseTajwidSegments(cl) : [{ text: cl, rule: null }];
        return (
          <span key={ci} className="q-char">
            {segs.map((seg, si) =>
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
                  {seg.text}
                </span>
              ) : (
                <span key={si}>{seg.text}</span>
              )
            )}
          </span>
        );
      });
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
    <div className="h-full overflow-y-auto">
      {/* Single clean isolated per-ayat audio element — no silent WAV loop noise */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onPlay={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          stopRaf();
          rafRef.current = requestAnimationFrame(updateTartilFrame);
        }}
        onPlaying={() => {
          setIsBuffering(false);
          setAudioNotice(null);
          lastProgressRef.current = {
            time: audioRef.current?.currentTime || 0,
            at: Date.now(),
          };
          stopRaf();
          rafRef.current = requestAnimationFrame(updateTartilFrame);
        }}
        onWaiting={() => {
          if (shouldPlayRef.current) setIsBuffering(true);
        }}
        onPause={() => {
          stopRaf();
          if (!advancingRef.current && !shouldPlayRef.current) {
            setIsPlaying(false);
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setCurrentTime(el.currentTime);
          if (Math.abs(el.currentTime - lastProgressRef.current.time) > 0.05) {
            lastProgressRef.current = { time: el.currentTime, at: Date.now() };
          }
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        }}
        onEnded={handleEnded}
        onError={handleAudioError}
      />
      <audio ref={preloadRef} preload="auto" muted className="hidden" />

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
                {cat.title} &bull; {cat.tracks.length} rangkaian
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
                  setRepeatMax(Number(e.target.value));
                  setRepeatCount(0);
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
                  {/* Al-Quran Style Ayat Number Badge */}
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

                {/* Word-by-word Meaning Popup */}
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

                {/* Tajwid Rule Detail Popup */}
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

            {/* Clean Progress Bar */}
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
                    <span className="text-amber-400">{audioNotice}</span>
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
                  {/* Surah Number Badge matching Al-Quran style */}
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
