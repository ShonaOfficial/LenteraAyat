import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Image as ImageIcon,
  Loader2,
  Palette,
  Pause,
  Play,
  Repeat,
  Shuffle,
  Sparkles,
  UserCircle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  QURAN_COM_API,
  RUQYAH_QARI_OPTIONS,
  TAJWID_RULES_DB,
} from '../data/constants';
import {
  DAILY_AYAT_LIST,
  DAILY_DOA_LIST,
  buildDailyAyatAudioCandidates,
  formatPassageRef,
  getDefaultDailyIndex,
  type DailyPassageItem,
} from '../data/dailyContent';
import type { SegmentTiming, ShareToProfilePayload, VerseTiming } from '../types';
import {
  fetchWithTimeout,
  fmtTime,
  parseTajwidSegments,
  splitArabicClusters,
} from '../utils/helpers';
import { QuoteShareModal, type QuoteCardData } from './modals/QuoteShareModal';
import { announceAudioPlay, subscribeOtherAudioPlay } from '../utils/audioHub';

interface DailyInspirationSectionProps {
  qari: string;
  onChangeQari: (qari: string) => void;
  volume: number;
  onChangeVolume: (volume: number) => void;
  tajwidOn: boolean;
  onToggleTajwid: () => void;
  tartilSyncMode: boolean;
  onToggleTartilSync: () => void;
  onOpenAyatInMushaf: (surahNo: number, ayatNo: number) => void;
  onOpenDoaDetail: (doaPresetId?: string) => void;
  onPauseMurottal?: () => void;
  onMurottalTick?: (deltaSec: number) => void;
  onShareToProfile?: (payload: ShareToProfilePayload) => void;
  onToast?: (msg: string) => void;
}

type PlayerChannel = 'ayat' | 'doa';

interface AudioPlaybackState {
  channel: PlayerChannel | null;
  itemId: string | null;
  currentAyat: number;
  playing: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
}

const INITIAL_AUDIO_STATE: AudioPlaybackState = {
  channel: null,
  itemId: null,
  currentAyat: 1,
  playing: false,
  buffering: false,
  currentTime: 0,
  duration: 0,
  error: null,
};

const QC_RECITER_BY_QARI: Record<string, string> = {
  '05': '7', // Misyari Al-Afasy
  '03': '3', // Abdurrahman as-Sudais
};

const TAJWID_LEGEND_KEYS = [
  'tj-mad',
  'tj-ghunnah',
  'tj-iqlab',
  'tj-idgham',
  'tj-ikhfa',
  'tj-qalqalah',
] as const;

function getNextRandomIndex(current: number, total: number): number {
  if (total <= 1) return 0;
  let next = Math.floor(Math.random() * total);
  if (next === current) next = (next + 1) % total;
  return next;
}

function splitVerses(text: string): string[] {
  return text
    .split(/\s*۝\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitWords(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function DailyInspirationSection({
  qari,
  onChangeQari,
  volume,
  onChangeVolume,
  tajwidOn,
  onToggleTajwid,
  tartilSyncMode,
  onToggleTartilSync,
  onOpenAyatInMushaf,
  onOpenDoaDetail,
  onPauseMurottal,
  onMurottalTick,
  onShareToProfile,
  onToast,
}: DailyInspirationSectionProps) {
  const defaultAyatIdx = useMemo(
    () => getDefaultDailyIndex(DAILY_AYAT_LIST.length, 0),
    []
  );
  const defaultDoaIdx = useMemo(
    () => getDefaultDailyIndex(DAILY_DOA_LIST.length, 3),
    []
  );

  const [ayatIdx, setAyatIdx] = useState(defaultAyatIdx);
  const [doaIdx, setDoaIdx] = useState(defaultDoaIdx);
  const [repeatAyat, setRepeatAyat] = useState(false);
  const [repeatDoa, setRepeatDoa] = useState(false);
  const [activeTajwidRule, setActiveTajwidRule] = useState<string | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<QuoteCardData | null>(null);
  const [audioState, setAudioState] = useState<AudioPlaybackState>(INITIAL_AUDIO_STATE);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ayatTextBoxRef = useRef<HTMLDivElement | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastStatTickRef = useRef<number>(0);
  const timingsCacheRef = useRef<Record<string, Record<number, VerseTiming>>>({});
  const lastVolRef = useRef<number>(volume > 0 ? volume : 1);
  const sessionRef = useRef(0);
  const candidateRef = useRef<{
    channel: PlayerChannel;
    item: DailyPassageItem;
    ayatNo: number;
    urls: string[];
    urlIdx: number;
    qariId: string;
  } | null>(null);

  const repeatRef = useRef({ ayat: repeatAyat, doa: repeatDoa });
  repeatRef.current = { ayat: repeatAyat, doa: repeatDoa };

  const tartilRef = useRef(tartilSyncMode);
  tartilRef.current = tartilSyncMode;

  const onMurottalTickRef = useRef(onMurottalTick);
  onMurottalTickRef.current = onMurottalTick;

  const onPauseMurottalRef = useRef(onPauseMurottal);
  onPauseMurottalRef.current = onPauseMurottal;

  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const activeAyat = DAILY_AYAT_LIST[ayatIdx] || DAILY_AYAT_LIST[0];
  const activeDoa = DAILY_DOA_LIST[doaIdx] || DAILY_DOA_LIST[0];
  const activeQari = RUQYAH_QARI_OPTIONS.some((q) => q.id === qari) ? qari : '05';

  const activeAyatVerses = useMemo(() => splitVerses(activeAyat.arab), [activeAyat.arab]);
  const activeAyatLatinWords = useMemo(() => splitWords(activeAyat.latin), [activeAyat.latin]);

  // Clear all Tartil word/char DOM highlights inside Ayat Harian
  const clearTartilHighlights = useCallback(() => {
    const root = ayatTextBoxRef.current;
    if (!root) return;
    root
      .querySelectorAll('.word-active, .word-passed, .char-active, .char-passed')
      .forEach((el) => {
        el.classList.remove('word-active', 'word-passed', 'char-active', 'char-passed');
      });
  }, []);

  // Stop RAF loop
  const stopTartilLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Wall-clock accurate murottal stat flushing (records even short doa clips cleanly!)
  const flushStatTick = useCallback((restartAfter = false) => {
    const now = Date.now();
    const prev = lastStatTickRef.current;
    if (prev > 0) {
      const delta = (now - prev) / 1000;
      if (delta > 0 && delta <= 15) {
        onMurottalTickRef.current?.(delta);
      }
    }
    lastStatTickRef.current = restartAfter ? now : 0;
  }, []);

  const stopTickTimer = useCallback(
    (flush = true) => {
      if (tickTimerRef.current !== null) {
        window.clearInterval(tickTimerRef.current);
        tickTimerRef.current = null;
      }
      if (flush) flushStatTick(false);
    },
    [flushStatTick]
  );

  const startTickTimer = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
    }
    if (lastStatTickRef.current === 0) {
      lastStatTickRef.current = Date.now();
    }
    tickTimerRef.current = window.setInterval(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused && !audio.ended) {
        flushStatTick(true);
      } else {
        stopTickTimer(true);
      }
    }, 1000);
  }, [flushStatTick, stopTickTimer]);

  // Fetch & cache Quran.com word-level timings for Ayat Harian Tartil sync
  const fetchVerseTimings = useCallback(async (surahNo: number, qariId: string) => {
    const qcId = QC_RECITER_BY_QARI[qariId];
    if (!qcId) return null;
    const cacheKey = `${qcId}:${surahNo}`;
    if (timingsCacheRef.current[cacheKey]) return timingsCacheRef.current[cacheKey];
    try {
      const res = await fetchWithTimeout(
        `${QURAN_COM_API}/chapter_recitations/${qcId}/${surahNo}?segments=true`,
        {},
        8000
      );
      if (!res.ok) return null;
      const json = (await res.json()) as {
        audio_file?: {
          timestamps?: Array<{
            verse_key?: string;
            timestamp_from?: number;
            timestamp_to?: number;
            segments?: number[][];
          }>;
        };
      };
      const map: Record<number, VerseTiming> = {};
      for (const t of json.audio_file?.timestamps || []) {
        const keyParts = String(t.verse_key || '').split(':');
        const ayatNo = Number(keyParts[1]);
        if (!Number.isFinite(ayatNo) || ayatNo <= 0) continue;
        const segments: SegmentTiming[] = (t.segments || [])
          .filter((s) => Array.isArray(s) && s.length >= 3)
          .map((s) => ({ pos: Number(s[0]), start: Number(s[1]), end: Number(s[2]) }))
          .filter((s) => Number.isFinite(s.pos) && Number.isFinite(s.start) && Number.isFinite(s.end));
        map[ayatNo] = {
          ayatNo,
          verseKey: `${surahNo}:${ayatNo}`,
          timestampFrom: Number(t.timestamp_from || 0),
          timestampTo: Number(t.timestamp_to || 0),
          segments,
        };
      }
      timingsCacheRef.current[cacheKey] = map;
      return map;
    } catch {
      return null;
    }
  }, []);

  // Preload timings for the active Ayat Harian when Tartil is on
  useEffect(() => {
    if (!tartilSyncMode) return;
    fetchVerseTimings(activeAyat.surah, activeQari).catch(() => {});
  }, [activeAyat.surah, activeQari, tartilSyncMode, fetchVerseTimings]);

  // Smooth RAF-driven Tartil word & letter highlighting for Ayat Harian
  const runTartilFrame = useCallback(() => {
    const audio = audioRef.current;
    const ctx = candidateRef.current;
    const root = ayatTextBoxRef.current;

    if (
      !audio ||
      audio.paused ||
      audio.ended ||
      !ctx ||
      ctx.channel !== 'ayat' ||
      !tartilRef.current ||
      !root
    ) {
      rafRef.current = null;
      return;
    }

    const verseOffset = Math.max(0, ctx.ayatNo - ctx.item.startAyat);
    const totalVerses = Math.max(1, ctx.item.endAyat - ctx.item.startAyat + 1);
    const allWordNodes = root.querySelectorAll<HTMLElement>('.q-word');
    const activeVerseWords = root.querySelectorAll<HTMLElement>(
      `.q-word[data-verse-idx="${verseOffset}"]`
    );

    const nowMs = (Number.isFinite(audio.currentTime) ? audio.currentTime : 0) * 1000;
    const audioDurMs =
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0;

    // Mark previous verses as passed and future verses as clean
    allWordNodes.forEach((wEl) => {
      const vIdx = Number(wEl.dataset.verseIdx || 0);
      if (vIdx < verseOffset) {
        wEl.classList.add('word-passed');
        wEl.classList.remove('word-active');
        wEl.querySelectorAll('.q-char').forEach((c) => {
          c.classList.add('char-passed');
          c.classList.remove('char-active');
        });
      } else if (vIdx > verseOffset) {
        wEl.classList.remove('word-active', 'word-passed');
        wEl.querySelectorAll('.q-char').forEach((c) => {
          c.classList.remove('char-active', 'char-passed');
        });
      }
    });

    if (activeVerseWords.length > 0) {
      const qcId = QC_RECITER_BY_QARI[ctx.qariId];
      const cacheKey = qcId ? `${qcId}:${ctx.item.surah}` : '';
      const tm = cacheKey ? timingsCacheRef.current[cacheKey]?.[ctx.ayatNo] : null;
      let activeLocalIdx = -1;
      let activeSegRatio = 0;

      // Use exact Quran.com segments when displayed word count matches the full verse
      if (
        tm?.segments?.length &&
        Math.abs(activeVerseWords.length - tm.segments.length) <= 1
      ) {
        const rawSpan = Math.max(1, tm.timestampTo - tm.timestampFrom);
        const scale = audioDurMs > 0 ? audioDurMs / rawSpan : 1;
        for (let i = 0; i < tm.segments.length; i++) {
          const seg = tm.segments[i];
          const relStart = Math.max(0, (seg.start - tm.timestampFrom) * scale);
          const relEnd = Math.max(relStart + 1, (seg.end - tm.timestampFrom) * scale);
          if (nowMs >= relStart && nowMs <= relEnd) {
            activeLocalIdx = Math.min(activeVerseWords.length - 1, Math.max(0, seg.pos - 1));
            activeSegRatio = Math.min(
              1,
              Math.max(0, (nowMs - relStart) / Math.max(1, relEnd - relStart))
            );
            break;
          } else if (nowMs > relEnd) {
            activeLocalIdx = Math.min(activeVerseWords.length - 1, Math.max(0, seg.pos - 1));
            activeSegRatio = 1;
          }
        }
      } else if (audioDurMs > 0) {
        // Smooth weighted fallback for Qaris without segments or partial-verse excerpts
        const leadMs = Math.min(240, audioDurMs * 0.03);
        const tailMs = Math.min(300, audioDurMs * 0.04);
        const usableMs = Math.max(1, audioDurMs - leadMs - tailMs);
        if (nowMs >= leadMs) {
          const weights: number[] = [];
          let totalW = 0;
          activeVerseWords.forEach((wEl) => {
            const len = Math.max(2, (wEl.textContent || '').trim().length);
            weights.push(len);
            totalW += len;
          });
          const elapsed = Math.min(usableMs, nowMs - leadMs);
          let acc = 0;
          for (let i = 0; i < weights.length; i++) {
            const segMs = (weights[i] / Math.max(1, totalW)) * usableMs;
            const start = acc;
            const end = acc + segMs;
            acc = end;
            if (elapsed >= start && elapsed <= end) {
              activeLocalIdx = i;
              activeSegRatio = Math.min(1, Math.max(0, (elapsed - start) / Math.max(1, segMs)));
              break;
            } else if (elapsed > end) {
              activeLocalIdx = i;
              activeSegRatio = 1;
            }
          }
        }
      }

      activeVerseWords.forEach((wEl, idx) => {
        const chars = wEl.querySelectorAll<HTMLElement>('.q-char');
        if (activeLocalIdx >= 0 && idx < activeLocalIdx) {
          wEl.classList.add('word-passed');
          wEl.classList.remove('word-active');
          chars.forEach((c) => {
            c.classList.add('char-passed');
            c.classList.remove('char-active');
          });
        } else if (activeLocalIdx >= 0 && idx === activeLocalIdx) {
          wEl.classList.add('word-active');
          wEl.classList.remove('word-passed');
          const cCount = chars.length;
          const activeCharIdx =
            cCount > 0 ? Math.min(cCount - 1, Math.floor(activeSegRatio * cCount)) : -1;
          chars.forEach((c, ci) => {
            if (ci < activeCharIdx) {
              c.classList.add('char-passed');
              c.classList.remove('char-active');
            } else if (ci === activeCharIdx) {
              c.classList.add('char-active');
              c.classList.remove('char-passed');
            } else {
              c.classList.remove('char-active', 'char-passed');
            }
          });
        } else {
          wEl.classList.remove('word-active', 'word-passed');
          chars.forEach((c) => {
            c.classList.remove('char-active', 'char-passed');
          });
        }
      });

      // Mirror word progress smoothly onto Latin transliteration words
      const latinNodes = root.querySelectorAll<HTMLElement>('.latin-word');
      if (latinNodes.length > 0 && activeLocalIdx >= 0) {
        const verseProgress =
          (activeLocalIdx + activeSegRatio) / Math.max(1, activeVerseWords.length);
        const globalProgress = (verseOffset + verseProgress) / totalVerses;
        const activeLatinIdx = Math.min(
          latinNodes.length - 1,
          Math.max(0, Math.floor(globalProgress * latinNodes.length))
        );
        latinNodes.forEach((lEl, li) => {
          if (li < activeLatinIdx) {
            lEl.classList.add('word-passed');
            lEl.classList.remove('word-active');
          } else if (li === activeLatinIdx) {
            lEl.classList.add('word-active');
            lEl.classList.remove('word-passed');
          } else {
            lEl.classList.remove('word-active', 'word-passed');
          }
        });
      }
    }

    rafRef.current = window.requestAnimationFrame(runTartilFrame);
  }, []);

  const startTartilLoop = useCallback(() => {
    stopTartilLoop();
    if (!tartilRef.current) return;
    const ctx = candidateRef.current;
    if (!ctx || ctx.channel !== 'ayat') return;
    rafRef.current = window.requestAnimationFrame(runTartilFrame);
  }, [runTartilFrame, stopTartilLoop]);

  const stopPlayback = useCallback(() => {
    sessionRef.current += 1;
    stopTartilLoop();
    stopTickTimer(true);
    clearTartilHighlights();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    candidateRef.current = null;
    setAudioState(INITIAL_AUDIO_STATE);
  }, [clearTartilHighlights, stopTartilLoop, stopTickTimer]);

  const playPassageAyat = useCallback(
    (channel: PlayerChannel, item: DailyPassageItem, ayatNo: number, qariId: string) => {
      const audio = audioRef.current;
      if (!audio) return;

      // Flush any previous active playback stats before switching verse/channel
      flushStatTick(false);
      stopTartilLoop();
      clearTartilHighlights();

      const mySession = ++sessionRef.current;
      const urls = buildDailyAyatAudioCandidates(item.surah, ayatNo, qariId);
      candidateRef.current = {
        channel,
        item,
        ayatNo,
        urls,
        urlIdx: 0,
        qariId,
      };

      onPauseMurottalRef.current?.();
      if (channel === 'ayat' && tartilRef.current) {
        fetchVerseTimings(item.surah, qariId).catch(() => {});
      }

      setAudioState({
        channel,
        itemId: item.id,
        currentAyat: ayatNo,
        playing: false,
        buffering: true,
        currentTime: 0,
        duration: 0,
        error: null,
      });

      audio.volume = Math.max(0, Math.min(1, volumeRef.current));
      audio.src = urls[0];
      audio.load();

      audio
        .play()
        .then(() => {
          if (sessionRef.current !== mySession) return;
          setAudioState((prev) => ({
            ...prev,
            playing: true,
            buffering: false,
            error: null,
          }));
          startTickTimer();
          if (channel === 'ayat') startTartilLoop();
        })
        .catch((err) => {
          if (sessionRef.current !== mySession) return;
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
          stopTickTimer(false);
          setAudioState((prev) => ({
            ...prev,
            playing: false,
            buffering: false,
            error: 'Audio belum dapat diputar. Coba tekan putar ulang.',
          }));
        });
    },
    [
      clearTartilHighlights,
      fetchVerseTimings,
      flushStatTick,
      startTartilLoop,
      startTickTimer,
      stopTartilLoop,
      stopTickTimer,
    ]
  );

  // Sync volume live without interrupting playback
  useEffect(() => {
    if (volume > 0) lastVolRef.current = volume;
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume]);

  // React to Tartil toggle live during playback
  useEffect(() => {
    if (!tartilSyncMode) {
      stopTartilLoop();
      clearTartilHighlights();
    } else if (audioState.channel === 'ayat' && audioState.playing) {
      fetchVerseTimings(activeAyat.surah, activeQari).catch(() => {});
      startTartilLoop();
    }
  }, [
    tartilSyncMode,
    audioState.channel,
    audioState.playing,
    activeAyat.surah,
    activeQari,
    clearTartilHighlights,
    fetchVerseTimings,
    startTartilLoop,
    stopTartilLoop,
  ]);

  // Attach single persistent audio element once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      setAudioState((prev) =>
        prev.channel
          ? {
              ...prev,
              currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : prev.duration,
            }
          : prev
      );
    };

    const handleLoadedMetadata = () => {
      setAudioState((prev) =>
        prev.channel
          ? {
              ...prev,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            }
          : prev
      );
    };

    const handlePlaying = () => {
      announceAudioPlay('daily');
      setAudioState((prev) =>
        prev.channel ? { ...prev, playing: true, buffering: false, error: null } : prev
      );
      startTickTimer();
      if (candidateRef.current?.channel === 'ayat') startTartilLoop();
    };

    const handlePause = () => {
      stopTartilLoop();
      stopTickTimer(true);
      setAudioState((prev) => (prev.channel ? { ...prev, playing: false } : prev));
    };

    const handleWaiting = () => {
      flushStatTick(false);
      setAudioState((prev) => (prev.channel ? { ...prev, buffering: true } : prev));
    };

    const handleEnded = () => {
      stopTartilLoop();
      stopTickTimer(true);
      const ctx = candidateRef.current;
      if (!ctx) {
        clearTartilHighlights();
        setAudioState(INITIAL_AUDIO_STATE);
        return;
      }
      if (ctx.ayatNo < ctx.item.endAyat) {
        playPassageAyat(ctx.channel, ctx.item, ctx.ayatNo + 1, ctx.qariId);
        return;
      }
      const shouldRepeat =
        ctx.channel === 'ayat' ? repeatRef.current.ayat : repeatRef.current.doa;
      if (shouldRepeat) {
        playPassageAyat(ctx.channel, ctx.item, ctx.item.startAyat, ctx.qariId);
        return;
      }
      if (ctx.channel === 'ayat') clearTartilHighlights();
      setAudioState((prev) => ({
        ...prev,
        playing: false,
        buffering: false,
        currentTime: 0,
        currentAyat: ctx.item.startAyat,
      }));
    };

    const handleError = () => {
      const ctx = candidateRef.current;
      if (!ctx) return;
      const nextIdx = ctx.urlIdx + 1;
      if (nextIdx < ctx.urls.length) {
        ctx.urlIdx = nextIdx;
        const mySession = sessionRef.current;
        audio.src = ctx.urls[nextIdx];
        audio.load();
        audio
          .play()
          .then(() => {
            if (sessionRef.current !== mySession) return;
            setAudioState((prev) => ({
              ...prev,
              playing: true,
              buffering: false,
              error: null,
            }));
            startTickTimer();
            if (ctx.channel === 'ayat') startTartilLoop();
          })
          .catch(() => {
            // Next error handler cycle will try remaining candidates
          });
        return;
      }
      stopTartilLoop();
      stopTickTimer(true);
      setAudioState((prev) => ({
        ...prev,
        playing: false,
        buffering: false,
        error: 'Gagal memuat murottal. Periksa koneksi internet Anda.',
      }));
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    const unsubOtherAudio = subscribeOtherAudioPlay('daily', () => {
      stopTartilLoop();
      stopTickTimer(true);
      audio.pause();
      setAudioState((prev) => (prev.channel ? { ...prev, playing: false, buffering: false } : prev));
    });

    return () => {
      unsubOtherAudio();
      stopTartilLoop();
      stopTickTimer(true);
      audio.pause();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audioRef.current = null;
    };
  }, [
    clearTartilHighlights,
    flushStatTick,
    playPassageAyat,
    startTartilLoop,
    startTickTimer,
    stopTartilLoop,
    stopTickTimer,
  ]);

  const handleTogglePlay = (channel: PlayerChannel, item: DailyPassageItem) => {
    const audio = audioRef.current;
    if (!audio) return;

    const isSameItem = audioState.channel === channel && audioState.itemId === item.id;
    if (isSameItem && audioState.playing) {
      audio.pause();
      return;
    }
    if (isSameItem && audio.src && !audioState.error && audio.currentTime > 0 && !audio.ended) {
      onPauseMurottalRef.current?.();
      audio
        .play()
        .then(() => {
          startTickTimer();
          if (channel === 'ayat') startTartilLoop();
        })
        .catch(() => playPassageAyat(channel, item, audioState.currentAyat, activeQari));
      return;
    }
    playPassageAyat(channel, item, item.startAyat, activeQari);
  };

  const handleSeek = (channel: PlayerChannel, item: DailyPassageItem, ratio: number) => {
    const audio = audioRef.current;
    if (
      !audio ||
      audioState.channel !== channel ||
      audioState.itemId !== item.id ||
      !Number.isFinite(audio.duration) ||
      audio.duration <= 0
    ) {
      return;
    }
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.duration * ratio));
    if (channel === 'ayat' && tartilRef.current && audio.paused) {
      runTartilFrame();
    }
  };

  const handleSelectQari = (nextQari: string) => {
    onChangeQari(nextQari);
    const ctx = candidateRef.current;
    if (ctx && (audioState.playing || audioState.buffering)) {
      playPassageAyat(ctx.channel, ctx.item, ctx.ayatNo, nextQari);
    }
  };

  const handleSwitchItem = (channel: PlayerChannel, nextIndex: number) => {
    if (audioState.channel === channel) {
      stopPlayback();
    } else if (channel === 'ayat') {
      clearTartilHighlights();
    }
    if (channel === 'ayat') setAyatIdx(nextIndex);
    else setDoaIdx(nextIndex);
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      lastVolRef.current = volume;
      onChangeVolume(0);
    } else {
      onChangeVolume(lastVolRef.current || 1);
    }
  };

  const handleCopyItem = async (item: DailyPassageItem) => {
    const refText = formatPassageRef(item);
    const cleanArab = item.arab.replace(/\s*۝\s*/g, ' ');
    const lines = [
      `${item.kind === 'ayat' ? 'Ayat Harian' : 'Doa Harian'} — ${item.title} (${refText})`,
      cleanArab,
      item.latin,
      `"${item.arti}"`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      onToast?.(`${item.kind === 'ayat' ? 'Ayat harian' : 'Doa harian'} disalin`);
    } catch {
      onToast?.('Gagal menyalin teks');
    }
  };

  const renderArabicWord = (word: string, wordKey: string) => {
    if (tajwidOn) {
      const segs = parseTajwidSegments(word);
      if (tartilSyncMode) {
        let charIdx = 0;
        return segs.map((seg, si) => {
          const clusters = splitArabicClusters(seg.text);
          const inner = clusters.map((ch) => {
            const ci = charIdx++;
            return (
              <span key={`${wordKey}-c${ci}`} className="q-char" data-cidx={ci}>
                {ch}
              </span>
            );
          });
          return seg.rule ? (
            <span
              key={`${wordKey}-s${si}`}
              className={seg.rule}
              onClick={(e) => {
                e.stopPropagation();
                setActiveTajwidRule((prev) => (prev === seg.rule ? null : seg.rule));
              }}
            >
              {inner}
            </span>
          ) : (
            <span key={`${wordKey}-s${si}`}>{inner}</span>
          );
        });
      }
      return segs.map((seg, si) =>
        seg.rule ? (
          <span
            key={`${wordKey}-s${si}`}
            className={seg.rule}
            onClick={(e) => {
              e.stopPropagation();
              setActiveTajwidRule((prev) => (prev === seg.rule ? null : seg.rule));
            }}
          >
            {seg.text}
          </span>
        ) : (
          <span key={`${wordKey}-s${si}`}>{seg.text}</span>
        )
      );
    }

    if (tartilSyncMode) {
      return splitArabicClusters(word).map((ch, ci) => (
        <span key={`${wordKey}-c${ci}`} className="q-char" data-cidx={ci}>
          {ch}
        </span>
      ));
    }

    return word;
  };

  const renderCard = (
    channel: PlayerChannel,
    item: DailyPassageItem,
    index: number,
    defaultIndex: number,
    total: number,
    repeatOn: boolean,
    onToggleRepeat: () => void
  ) => {
    const isAyat = channel === 'ayat';
    const isActive = audioState.channel === channel && audioState.itemId === item.id;
    const isPlaying = isActive && audioState.playing;
    const isBuffering = isActive && audioState.buffering;
    const progressPct =
      isActive && audioState.duration > 0
        ? Math.min(100, Math.max(0, (audioState.currentTime / audioState.duration) * 100))
        : 0;
    const isMultiAyat = item.endAyat > item.startAyat;
    const ayatCount = item.endAyat - item.startAyat + 1;
    const isToday = index === defaultIndex;
    const refLabel = formatPassageRef(item);

    return (
      <article
        key={channel}
        className="glass-panel rounded-[26px] p-5 flex flex-col justify-between gap-4 relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full blur-3xl ${
            isAyat ? 'bg-teal-400/15' : 'bg-amber-400/15'
          }`}
        />

        <div className="relative z-10 space-y-3.5">
          {/* Header & Day Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isAyat
                    ? 'icon-neu-box text-[var(--primary-ink)]'
                    : 'icon-neu-box la-icon-gold'
                }`}
              >
                {isAyat ? (
                  <BookOpen className="w-4 h-4" strokeWidth={2} />
                ) : (
                  <Heart className="w-4 h-4" strokeWidth={2} />
                )}
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[10.5px] font-extrabold uppercase tracking-[0.14em] ${
                    isAyat ? 'text-[var(--primary-ink)]' : 'la-amber-text'
                  }`}
                >
                  {isAyat ? 'Ayat Harian' : 'Doa Harian'}
                </div>
                <p className="text-[11px] font-semibold text-[var(--ink-muted)] truncate">
                  {item.theme} · {index + 1}/{total}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleSwitchItem(channel, (index - 1 + total) % total)}
                className="la-soft-btn h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                title="Sebelumnya"
                aria-label={`${isAyat ? 'Ayat' : 'Doa'} sebelumnya`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              {!isToday && (
                <button
                  type="button"
                  onClick={() => handleSwitchItem(channel, defaultIndex)}
                  className="la-soft-btn px-2 h-7 rounded-lg text-[10px] font-bold cursor-pointer"
                  title="Kembali ke pilihan hari ini"
                >
                  Hari Ini
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSwitchItem(channel, getNextRandomIndex(index, total))}
                className="la-soft-btn h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                title="Acak"
                aria-label={`Acak ${isAyat ? 'ayat' : 'doa'}`}
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSwitchItem(channel, (index + 1) % total)}
                className="la-soft-btn h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                title="Berikutnya"
                aria-label={`${isAyat ? 'Ayat' : 'Doa'} berikutnya`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Title, Reference & Ayat Harian Tajwid/Tartil Toggles */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[15px] sm:text-base font-extrabold text-[var(--ink)] leading-snug">
                {item.title}
              </h3>
              <p
                className={`text-[11px] font-bold ${
                  isAyat ? 'text-[var(--primary-ink)]' : 'la-amber-text'
                }`}
              >
                {refLabel}
              </p>
            </div>

            {isAyat && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (tajwidOn) setActiveTajwidRule(null);
                    onToggleTajwid();
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                    tajwidOn
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                  title="Aktifkan/nonaktifkan warna Tajwid"
                >
                  <Palette className="w-3 h-3" />
                  Tajwid
                </button>
                <button
                  type="button"
                  onClick={onToggleTartilSync}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                    tartilSyncMode
                      ? 'bg-amber-400 text-amber-950 border-amber-400'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                  title="Aktifkan/nonaktifkan sorotan Tartil per kata"
                >
                  <Sparkles className="w-3 h-3" />
                  Tartil
                </button>
              </div>
            )}
          </div>

          {/* Arabic / Latin / Arti Reading Box */}
          <div
            ref={isAyat ? ayatTextBoxRef : undefined}
            className={`neu-inset rounded-2xl px-4 py-3.5 space-y-2.5 ${
              isAyat && tajwidOn ? 'tajwid-on' : ''
            } ${isAyat && tartilSyncMode ? 'tartil-sync-on' : ''}`}
          >
            {isAyat ? (
              <p
                dir="rtl"
                className="font-arabic text-[22px] sm:text-[26px] leading-[2.1] text-[var(--arab-ink)] text-right"
              >
                {activeAyatVerses.map((verseText, vIdx) => {
                  const words = splitWords(verseText);
                  return (
                    <span key={`${item.id}-v${vIdx}`}>
                      {words.map((word, wIdx) => (
                        <span key={`${item.id}-v${vIdx}-w${wIdx}`}>
                          <span
                            className="q-word"
                            data-verse-idx={vIdx}
                            data-pos={wIdx + 1}
                          >
                            {renderArabicWord(word, `${item.id}-v${vIdx}-w${wIdx}`)}
                          </span>{' '}
                        </span>
                      ))}
                      {vIdx < activeAyatVerses.length - 1 && (
                        <span className="inline-block mx-1 text-[var(--primary-ink)] opacity-80">
                          ۝
                        </span>
                      )}
                    </span>
                  );
                })}
              </p>
            ) : (
              <p
                dir="rtl"
                className="font-arabic text-[22px] sm:text-[26px] leading-[2.05] text-[var(--arab-ink)] text-right"
              >
                {item.arab}
              </p>
            )}

            {isAyat && tartilSyncMode ? (
              <p className="text-[12px] sm:text-[12.5px] italic font-medium text-[var(--primary-ink)] leading-relaxed">
                {activeAyatLatinWords.map((lw, li) => (
                  <span key={`${item.id}-lw${li}`}>
                    <span className="latin-word">{lw}</span>{' '}
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-[12px] sm:text-[12.5px] italic font-medium text-[var(--primary-ink)] leading-relaxed">
                {item.latin}
              </p>
            )}

            <p className="text-[12.5px] sm:text-[13px] text-[var(--arti-ink)] leading-relaxed">
              &ldquo;{item.arti}&rdquo;
            </p>

            {/* Compact Tajwid Legend when active on Ayat Harian */}
            {isAyat && tajwidOn && (
              <div className="pt-2 border-t border-[var(--border-subtle)]/70 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {TAJWID_LEGEND_KEYS.map((rk) => {
                    const rule = TAJWID_RULES_DB[rk];
                    if (!rule) return null;
                    const shortName = rule.name.split(' ')[0];
                    const selected = activeTajwidRule === rk;
                    return (
                      <button
                        key={rk}
                        type="button"
                        onClick={() => setActiveTajwidRule((prev) => (prev === rk ? null : rk))}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                          selected
                            ? 'bg-[var(--surface-strong)] border-[var(--primary)] text-[var(--ink)]'
                            : 'bg-[var(--surface)]/70 border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: rule.dotColor }}
                        />
                        {shortName}
                      </button>
                    );
                  })}
                </div>
                {activeTajwidRule && TAJWID_RULES_DB[activeTajwidRule] && (
                  <p className="text-[11px] text-[var(--ink-muted)] leading-snug bg-[var(--surface-strong)] rounded-lg px-2.5 py-1.5 border border-[var(--border-subtle)]">
                    <strong className="text-[var(--ink)]">
                      {TAJWID_RULES_DB[activeTajwidRule].name}:
                    </strong>{' '}
                    {TAJWID_RULES_DB[activeTajwidRule].how}
                  </p>
                )}
              </div>
            )}
          </div>

          {item.note && (
            <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
              {item.note}
            </p>
          )}
        </div>

        {/* Murottal Player & Actions */}
        <div className="relative z-10 space-y-3 pt-1">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 space-y-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleTogglePlay(channel, item)}
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition ${
                  isAyat ? 'la-accent-btn' : 'btn-gold-neu'
                }`}
                aria-label={
                  isPlaying
                    ? `Jeda murottal ${isAyat ? 'ayat harian' : 'doa harian'}`
                    : `Putar murottal ${isAyat ? 'ayat harian' : 'doa harian'}`
                }
              >
                {isBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold">
                  <span className="text-[var(--ink)] truncate">
                    {isPlaying
                      ? isMultiAyat
                        ? `Memutar Ayat ${audioState.currentAyat} (${audioState.currentAyat - item.startAyat + 1}/${ayatCount})`
                        : isAyat && tartilSyncMode
                          ? 'Memutar · Tartil Aktif'
                          : 'Memutar Murottal'
                      : isBuffering
                        ? 'Memuat audio...'
                        : 'Murottal Harian'}
                  </span>
                  <span className="text-[var(--ink-muted)] tabular-nums shrink-0">
                    {fmtTime(isActive ? audioState.currentTime : 0)} /{' '}
                    {fmtTime(isActive ? audioState.duration : 0)}
                  </span>
                </div>

                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Progres audio murottal"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progressPct)}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0) return;
                    handleSeek(channel, item, (e.clientX - rect.left) / rect.width);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      handleSeek(channel, item, Math.min(1, progressPct / 100 + 0.1));
                    }
                    if (e.key === 'ArrowLeft') {
                      handleSeek(channel, item, Math.max(0, progressPct / 100 - 0.1));
                    }
                  }}
                  className="h-2 rounded-full la-progress-track overflow-hidden cursor-pointer"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      isAyat ? 'la-progress-fill' : 'bg-gradient-to-r from-amber-300 to-amber-500'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleMute}
                className="la-soft-btn h-8 w-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                title={volume > 0 ? 'Bisukan audio' : 'Aktifkan suara'}
                aria-label={volume > 0 ? 'Bisukan audio' : 'Aktifkan suara'}
              >
                {volume > 0 ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <select
                aria-label="Pilih Qari Murottal"
                value={activeQari}
                onChange={(e) => handleSelectQari(e.target.value)}
                className="flex-1 min-w-0 neu-inset rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] focus:outline-none cursor-pointer"
              >
                {RUQYAH_QARI_OPTIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    Qari: {q.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onToggleRepeat}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer shrink-0 ${
                  repeatOn
                    ? isAyat
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-amber-400 text-amber-950 border-amber-400'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
                title="Ulangi murottal otomatis"
              >
                <Repeat className="w-3 h-3" />
                Ulangi
              </button>
            </div>

            {isActive && audioState.error && (
              <p className="text-[11px] font-semibold text-rose-500 pt-0.5">
                {audioState.error}
              </p>
            )}
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopyItem(item)}
                className="la-soft-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Salin
              </button>
              <button
                type="button"
                onClick={() => {
                  const origin =
                    typeof window !== 'undefined' && window.location.origin
                      ? window.location.origin
                      : 'https://lentera-ayat.vercel.app';
                  const fullUrl =
                    !isAyat && item.doaPresetId
                      ? `${origin}/?tab=doa&item=${encodeURIComponent(item.doaPresetId)}`
                      : `${origin}/?tab=quran&surah=${item.surah}&ayat=${item.startAyat}`;
                  setQuoteTarget({
                    source: isAyat ? refLabel : `${item.title} · ${refLabel}`,
                    arabic: item.arab.replace(/\s*۝\s*/g, ' '),
                    latin: item.latin,
                    translation: item.arti,
                    kind: isAyat ? 'ayat' : 'doa',
                    surahNo: item.surah,
                    ayatNo: item.startAyat,
                    itemId: isAyat ? undefined : item.doaPresetId || undefined,
                    url: fullUrl,
                  });
                }}
                className="la-soft-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Gambar
              </button>
              {onShareToProfile && (
                <button
                  type="button"
                  onClick={() =>
                    onShareToProfile({
                      itemKind: isAyat ? 'ayat' : 'doa',
                      itemId: isAyat ? '' : item.doaPresetId || '',
                      title: isAyat ? refLabel : `${item.title} · ${refLabel}`,
                      arab: item.arab.replace(/\s*۝\s*/g, ' '),
                      latin: item.latin,
                      arti: item.arti,
                      surahNo: item.surah,
                      ayatNo: item.startAyat,
                    })
                  }
                  className="la-soft-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] cursor-pointer"
                >
                  <UserCircle className="w-3.5 h-3.5" />
                  Ke Profil
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!isAyat && (
                <button
                  type="button"
                  onClick={() => onOpenDoaDetail(item.doaPresetId)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-bold la-amber-text hover:underline cursor-pointer"
                >
                  Buka di Doa-Doa
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAyatInMushaf(item.surah, item.startAyat)}
                className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                title={`Buka ${refLabel} di Mushaf`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Buka Mushaf
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <>
      <section aria-label="Ayat dan Doa Harian" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderCard(
          'ayat',
          activeAyat,
          ayatIdx,
          defaultAyatIdx,
          DAILY_AYAT_LIST.length,
          repeatAyat,
          () => setRepeatAyat((v) => !v)
        )}
        {renderCard(
          'doa',
          activeDoa,
          doaIdx,
          defaultDoaIdx,
          DAILY_DOA_LIST.length,
          repeatDoa,
          () => setRepeatDoa((v) => !v)
        )}
      </section>

      <QuoteShareModal
        open={Boolean(quoteTarget)}
        quote={quoteTarget}
        onClose={() => setQuoteTarget(null)}
        onToast={onToast}
      />
    </>
  );
}
