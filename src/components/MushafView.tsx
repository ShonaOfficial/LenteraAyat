import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  BookOpenText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  HelpCircle,
  Maximize2,
  Mic,
  Minimize2,
  Moon,
  Pause,
  Play,
  Repeat,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  Sun,
  Sunset,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  QARI_OPTIONS,
  SPEED_RATES,
  TAJWID_RULES_DB,
} from '../data/constants';
import type {
  Ayat,
  BookmarkItem,
  ChapterAudioData,
  FontLevel,
  KhatamState,
  LastRead,
  LoopConfig,
  SurahDetail,
  SurahSummary,
  ThemeMode,
  TransMode,
  WordData,
} from '../types';
import {
  fmtTime,
  highlightQueryParts,
  parseTajwidSegments,
  resolveJuzBySurahAyat,
  splitArabicClusters,
  toArabicDigits,
} from '../utils/helpers';

interface MushafViewProps {
  surah: SurahDetail | null;
  surahList: SurahSummary[];
  chapterAudio: ChapterAudioData | null;
  loading: boolean;
  loadingText: string;
  targetAyatJump: number | null;
  onClearTargetJump: () => void;
  autoPlayOnLoad: boolean;
  onClearAutoPlay: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  // Prefs
  themeMode: ThemeMode;
  onCycleTheme: () => void;
  fontLevel: FontLevel;
  onCycleFont: () => void;
  transMode: TransMode;
  onCycleTrans: () => void;
  tajwidOn: boolean;
  onToggleTajwid: () => void;
  tartilSyncMode: boolean;
  onToggleTartilSync: () => void;
  autoNextSurah: boolean;
  onToggleAutoNext: () => void;
  qariId: string;
  onChangeQari: (qariId: string) => void;
  speedRate: number;
  onCycleSpeed: () => void;
  // Reading state
  bookmarks: BookmarkItem[];
  lastRead: LastRead | null;
  khatam: KhatamState;
  onToggleBookmark: (ayat: Ayat) => void;
  onSetLastRead: (ayat: Ayat) => void;
  onMarkAyatRead: (surahNo: number, ayatNo: number) => void;
  // Navigation & Modals
  onLoadSurah: (surahNo: number, ayatNo?: number, autoPlay?: boolean) => void;
  onOpenSurahModal: () => void;
  onOpenSearchModal: () => void;
  onOpenBookmarksModal: () => void;
  onOpenTafsir: (ayat: Ayat) => void;
  onOpenQuiz: () => void;
  onOpenRuqyah: () => void;
  // Listening stats
  onMurottalTick: (secondsDelta: number) => void;
  onToast: (msg: string) => void;
  pauseSignal: number;
}

const TRANS_LABELS: Record<TransMode, string> = {
  'trans-all': 'Arti+Latin',
  'trans-arti': 'Arti',
  'trans-latin': 'Latin',
  'trans-none': 'Arab',
};

const FONT_LABELS: Record<FontLevel, string> = {
  'font-sm': 'A-',
  'font-md': 'A',
  'font-lg': 'A+',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  default: 'Biru',
  'theme-sepia': 'Sepia',
  'theme-night': 'Malam',
};

export function MushafView({
  surah,
  chapterAudio,
  loading,
  loadingText,
  targetAyatJump,
  onClearTargetJump,
  autoPlayOnLoad,
  onClearAutoPlay,
  isFullscreen,
  onToggleFullscreen,
  themeMode,
  onCycleTheme,
  fontLevel,
  onCycleFont,
  transMode,
  onCycleTrans,
  tajwidOn,
  onToggleTajwid,
  tartilSyncMode,
  onToggleTartilSync,
  autoNextSurah,
  onToggleAutoNext,
  qariId,
  onChangeQari,
  speedRate,
  onCycleSpeed,
  bookmarks,
  lastRead,
  khatam,
  onToggleBookmark,
  onSetLastRead,
  onMarkAyatRead,
  onLoadSurah,
  onOpenSurahModal,
  onOpenSearchModal,
  onOpenBookmarksModal,
  onOpenTafsir,
  onOpenQuiz,
  onOpenRuqyah,
  onMurottalTick,
  onToast,
  pauseSignal,
}: MushafViewProps) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [jumpInput, setJumpInput] = useState('');
  const [hifzMode, setHifzMode] = useState(false);
  const [revealedAyat, setRevealedAyat] = useState<Record<number, boolean>>({});
  const [showInlineSearch, setShowInlineSearch] = useState(false);
  const [inlineQuery, setInlineQuery] = useState('');
  const [inlineMatchIdx, setInlineMatchIdx] = useState(0);
  const [showMurajaah, setShowMurajaah] = useState(false);
  const [activeTajwidRule, setActiveTajwidRule] = useState<string | null>(null);
  const [activeWordPopup, setActiveWordPopup] = useState<{
    ayatNo: number;
    word: WordData;
  } | null>(null);

  // Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [activeAyatNo, setActiveAyatNo] = useState<number | null>(null);
  const [singlePlayAyat, setSinglePlayAyat] = useState<{
    active: boolean;
    ayatNo: number | null;
    stopAtMs: number;
  }>({ active: false, ayatNo: null, stopAtMs: 0 });
  const [loopConfig, setLoopConfig] = useState<LoopConfig>({
    active: false,
    from: 1,
    to: 3,
    maxRepeats: 3,
    currentCount: 0,
  });

  // Self-recitation (MediaRecorder)
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recordingAyatNo, setRecordingAyatNo] = useState<number | null>(null);
  const [recordings, setRecordings] = useState<Record<number, string>>({});
  const myAudioRef = useRef<HTMLAudioElement | null>(null);

  // Refs for rAF sync (avoids per-frame React re-renders)
  const spreadContainerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastStatTickRef = useRef<number>(0);
  const wordStopMsRef = useRef<number | null>(null);
  const chapterAudioRef = useRef(chapterAudio);
  chapterAudioRef.current = chapterAudio;
  const tartilRef = useRef(tartilSyncMode);
  tartilRef.current = tartilSyncMode;
  const singlePlayRef = useRef(singlePlayAyat);
  singlePlayRef.current = singlePlayAyat;
  const loopConfigRef = useRef(loopConfig);
  loopConfigRef.current = loopConfig;
  const activeAyatNoRef = useRef(activeAyatNo);
  activeAyatNoRef.current = activeAyatNo;
  const pageIndexRef = useRef(pageIndex);
  pageIndexRef.current = pageIndex;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;
  const surahRef = useRef(surah);
  surahRef.current = surah;

  // Responsive listener
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Pause audio when requested by parent (e.g. opening Ruqyah or Quiz audio)
  useEffect(() => {
    if (pauseSignal > 0 && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [pauseSignal]);

  // Pagination calculation
  const ayatPerPage = isMobile ? 5 : 4;
  const pages = useMemo<Ayat[][]>(() => {
    if (!surah?.ayat?.length) return [];
    const out: Ayat[][] = [];
    for (let i = 0; i < surah.ayat.length; i += ayatPerPage) {
      out.push(surah.ayat.slice(i, i + ayatPerPage));
    }
    return out;
  }, [surah, ayatPerPage]);

  const totalPages = pages.length;
  const stepSize = isMobile ? 1 : 2;
  const clampedPageIndex = useMemo(() => {
    if (totalPages === 0) return 0;
    const maxStart = isMobile
      ? totalPages - 1
      : Math.max(0, totalPages - (totalPages % 2 === 0 ? 2 : 1));
    let idx = Math.min(pageIndex, maxStart);
    if (!isMobile && idx % 2 !== 0) idx = Math.max(0, idx - 1);
    return idx;
  }, [pageIndex, totalPages, isMobile]);

  useEffect(() => {
    if (clampedPageIndex !== pageIndex) {
      setPageIndex(clampedPageIndex);
    }
  }, [clampedPageIndex, pageIndex]);

  // Reset per-surah states on surah change
  useEffect(() => {
    if (!surah) return;
    setRevealedAyat({});
    setActiveWordPopup(null);
    setActiveTajwidRule(null);
    setLoopConfig((prev) => ({
      ...prev,
      active: false,
      from: 1,
      to: Math.min(3, surah.jumlahAyat),
      currentCount: 0,
    }));
    setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
    setActiveAyatNo(null);
    setInlineMatchIdx(0);
    // Clean up old blob URLs
    setRecordings((prev) => {
      Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
      return {};
    });
  }, [surah?.nomor]);

  // Handle target ayat jump
  const goToAyat = useCallback(
    (ayatNo: number) => {
      if (!surah || !surah.ayat.length) return;
      const clamped = Math.max(1, Math.min(surah.jumlahAyat, ayatNo));
      const pIdx = Math.floor((clamped - 1) / ayatPerPage);
      const aligned = isMobile ? pIdx : pIdx % 2 === 0 ? pIdx : Math.max(0, pIdx - 1);
      setPageIndex(aligned);
      window.setTimeout(() => {
        const el = document.getElementById(`ayat-card-${surah.nomor}-${clamped}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 90);
    },
    [surah, ayatPerPage, isMobile]
  );

  useEffect(() => {
    if (surah && targetAyatJump !== null) {
      goToAyat(targetAyatJump);
      onClearTargetJump();
    } else if (surah && targetAyatJump === null) {
      // Only reset page when surah changes and no jump target
    }
  }, [surah, targetAyatJump, goToAyat, onClearTargetJump]);

  // Inline search matches
  const inlineMatches = useMemo(() => {
    const q = inlineQuery.trim().toLowerCase();
    if (!surah || q.length < 2) return [];
    return surah.ayat
      .filter(
        (a) =>
          a.teksIndonesia.toLowerCase().includes(q) ||
          a.teksLatin.toLowerCase().includes(q) ||
          a.teksArab.includes(q) ||
          String(a.nomorAyat) === q
      )
      .map((a) => a.nomorAyat);
  }, [surah, inlineQuery]);

  const inlineMatchSet = useMemo(() => new Set(inlineMatches), [inlineMatches]);

  // Update audio source & playback rate
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speedRate;
  }, [speedRate]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const url = chapterAudio?.audioUrl || '';
    if (!url) return;
    if (audio.src !== url) {
      audio.src = url;
      audio.load();
      audio.playbackRate = speedRate;
      setCurrentTime(0);
    }
    if (autoPlayOnLoad) {
      onClearAutoPlay();
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [chapterAudio?.audioUrl, autoPlayOnLoad, onClearAutoPlay, speedRate]);

  // Clear Tartil DOM highlights helper
  const clearTartilDomHighlights = useCallback(() => {
    const root = spreadContainerRef.current;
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

  // rAF loop for buttery Tartil word/char/latin/arti highlight sync
  const updateTartilFrame = useCallback(() => {
    const audio = audioRef.current;
    const timingData = chapterAudioRef.current;
    if (!audio || audio.paused) return;

    const nowMs = audio.currentTime * 1000;

    // Word preview stop check
    if (wordStopMsRef.current !== null && nowMs >= wordStopMsRef.current) {
      wordStopMsRef.current = null;
      audio.pause();
      return;
    }

    // Single ayat stop check
    if (
      singlePlayRef.current.active &&
      singlePlayRef.current.stopAtMs > 0 &&
      nowMs >= singlePlayRef.current.stopAtMs
    ) {
      audio.pause();
      setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
      clearTartilDomHighlights();
      return;
    }

    // Muraja'ah range loop check
    const lp = loopConfigRef.current;
    if (lp.active && timingData?.timings) {
      const endTiming = timingData.timings[lp.to];
      const startTiming = timingData.timings[lp.from];
      if (endTiming && startTiming && nowMs >= endTiming.timestampTo - 80) {
        if (lp.maxRepeats === 0 || lp.currentCount + 1 < lp.maxRepeats) {
          setLoopConfig((prev) => ({ ...prev, currentCount: prev.currentCount + 1 }));
          audio.currentTime = Math.max(0, startTiming.timestampFrom / 1000);
          rafRef.current = requestAnimationFrame(updateTartilFrame);
          return;
        } else {
          setLoopConfig((prev) => ({ ...prev, active: false, currentCount: 0 }));
          audio.pause();
          onToast(`Muraja'ah selesai (${lp.maxRepeats}x putaran)`);
          return;
        }
      }
    }

    // Murottal listening time tracking (every ~5s)
    const nowWall = Date.now();
    if (lastStatTickRef.current === 0) {
      lastStatTickRef.current = nowWall;
    } else if (nowWall - lastStatTickRef.current >= 5000) {
      const deltaSec = Math.round((nowWall - lastStatTickRef.current) / 1000);
      lastStatTickRef.current = nowWall;
      if (deltaSec > 0 && deltaSec <= 15) {
        onMurottalTick(deltaSec);
      }
    }

    // Find current ayat timing
    if (timingData?.verseBounds?.length) {
      const found = timingData.verseBounds.find(
        (vb) => nowMs >= vb.timestampFrom && nowMs <= vb.timestampTo
      );
      if (found) {
        if (found.ayatNo !== activeAyatNoRef.current) {
          setActiveAyatNo(found.ayatNo);
          const curSurah = surahRef.current;
          if (curSurah) {
            // Auto turn page if needed
            const perPage = isMobileRef.current ? 5 : 4;
            const targetP = Math.floor((found.ayatNo - 1) / perPage);
            const curP = pageIndexRef.current;
            const visibleEnd = isMobileRef.current ? curP : curP + 1;
            if (targetP < curP || targetP > visibleEnd) {
              const aligned = isMobileRef.current
                ? targetP
                : targetP % 2 === 0
                  ? targetP
                  : Math.max(0, targetP - 1);
              setPageIndex(aligned);
            }
          }
        }

        // Apply fine-grained DOM highlight if Tartil sync is enabled
        if (tartilRef.current && spreadContainerRef.current) {
          const card = spreadContainerRef.current.querySelector(
            `[data-ayat-card="${found.ayatNo}"]`
          );
          if (card) {
            // Clear stale highlights on other cards
            spreadContainerRef.current
              .querySelectorAll('.word-active, .word-passed, .char-active, .char-passed')
              .forEach((n) => {
                if (!card.contains(n)) {
                  n.classList.remove(
                    'word-active',
                    'word-passed',
                    'char-active',
                    'char-passed'
                  );
                }
              });

            const segs = found.segments || [];
            let activePos: number | null = null;
            let activeSegRatio = 0;

            for (const seg of segs) {
              if (nowMs >= seg.start && nowMs <= seg.end) {
                activePos = seg.pos;
                const span = Math.max(1, seg.end - seg.start);
                activeSegRatio = Math.min(1, Math.max(0, (nowMs - seg.start) / span));
                break;
              } else if (nowMs > seg.end) {
                activePos = seg.pos;
                activeSegRatio = 1;
              }
            }

            // Word & char highlighting
            const wordNodes = card.querySelectorAll<HTMLElement>('.q-word');
            const totalWords = Math.max(1, wordNodes.length);
            wordNodes.forEach((wEl) => {
              const pos = Number(wEl.dataset.pos || 0);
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

            // Latin highlighting
            card.querySelectorAll<HTMLElement>('.latin-word').forEach((lEl) => {
              const pos = Number(lEl.dataset.pos || 0);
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

            // Approximate Arti highlighting proportional to verse progress
            const artiNodes = card.querySelectorAll<HTMLElement>('.arti-word');
            if (artiNodes.length > 0 && activePos !== null) {
              const verseProg = Math.min(
                1,
                Math.max(0, (activePos - 1 + activeSegRatio) / totalWords)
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
      }
    }

    rafRef.current = requestAnimationFrame(updateTartilFrame);
  }, [clearTartilDomHighlights, onMurottalTick, onToast]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (lastStatTickRef.current > 0) {
      const delta = Math.round((Date.now() - lastStatTickRef.current) / 1000);
      lastStatTickRef.current = 0;
      if (delta > 0 && delta <= 15) onMurottalTick(delta);
    }
  }, [onMurottalTick]);

  useEffect(() => {
    return () => {
      stopRaf();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, [stopRaf]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !chapterAudio?.audioUrl) {
      onToast('Audio murottal belum siap untuk surat ini');
      return;
    }
    wordStopMsRef.current = null;
    if (audio.paused) {
      setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => onToast('Gagal memutar audio murottal'));
    } else {
      audio.pause();
    }
  };

  const playSingleAyat = (ayat: Ayat) => {
    const audio = audioRef.current;
    const timing = chapterAudio?.timings?.[ayat.nomorAyat];
    if (!audio || !chapterAudio?.audioUrl || !timing) {
      // Fallback: try per-ayat MP3 from equran.id
      const fallbackUrl =
        ayat.audio?.['05'] ||
        ayat.audio?.['03'] ||
        ayat.audio?.['01'] ||
        Object.values(ayat.audio || {})[0];
      if (fallbackUrl) {
        const temp = new Audio(fallbackUrl);
        temp.play().catch(() => {});
        setActiveAyatNo(ayat.nomorAyat);
        onToast(`Memutar Ayat ${ayat.nomorAyat}`);
      } else {
        onToast('Timestamp audio ayat ini belum tersedia');
      }
      return;
    }
    wordStopMsRef.current = null;
    setActiveAyatNo(ayat.nomorAyat);
    setSinglePlayAyat({
      active: true,
      ayatNo: ayat.nomorAyat,
      stopAtMs: timing.timestampTo,
    });
    audio.currentTime = Math.max(0, timing.timestampFrom / 1000);
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {});
    onMarkAyatRead(surah!.nomor, ayat.nomorAyat);
  };

  const playWordClip = (ayatNo: number, pos: number) => {
    const audio = audioRef.current;
    const timing = chapterAudio?.timings?.[ayatNo];
    const seg = timing?.segments?.find((s) => s.pos === pos);
    if (!audio || !seg) {
      onToast('Potongan audio kata ini belum tersedia');
      return;
    }
    wordStopMsRef.current = seg.end + 40;
    audio.currentTime = Math.max(0, seg.start / 1000);
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {});
  };

  const stepAyatAudio = (dir: -1 | 1) => {
    if (!surah || !chapterAudio?.timings) return;
    const cur = activeAyatNo || 1;
    const next = Math.max(1, Math.min(surah.jumlahAyat, cur + dir));
    const timing = chapterAudio.timings[next];
    const audio = audioRef.current;
    if (audio && timing) {
      setActiveAyatNo(next);
      setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
      audio.currentTime = Math.max(0, timing.timestampFrom / 1000);
      goToAyat(next);
      if (audio.paused) {
        audio.play().catch(() => {});
      }
    }
  };

  const toggleLoopMurajaah = () => {
    if (!surah || !chapterAudio?.timings) return;
    if (loopConfig.active) {
      setLoopConfig((prev) => ({ ...prev, active: false, currentCount: 0 }));
      onToast("Muraja'ah dihentikan");
      return;
    }
    const from = Math.max(1, Math.min(surah.jumlahAyat, loopConfig.from));
    const to = Math.max(from, Math.min(surah.jumlahAyat, loopConfig.to));
    const startTiming = chapterAudio.timings[from];
    const audio = audioRef.current;
    if (!audio || !startTiming) {
      onToast("Audio belum siap untuk muraja'ah");
      return;
    }
    setLoopConfig((prev) => ({
      ...prev,
      active: true,
      from,
      to,
      currentCount: 0,
    }));
    setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
    audio.currentTime = Math.max(0, startTiming.timestampFrom / 1000);
    goToAyat(from);
    audio.play().catch(() => {});
    onToast(`Mengulang Ayat ${from}–${to}`);
  };

  // Self-recitation recorder
  const toggleRecordAyat = async (ayatNo: number) => {
    if (recordingAyatNo === ayatNo) {
      recorderRef.current?.stop();
      setRecordingAyatNo(null);
      return;
    }
    if (recordingAyatNo !== null) {
      recorderRef.current?.stop();
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast('Perangkat/browser belum mendukung perekaman suara');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordings((prev) => {
          if (prev[ayatNo]) URL.revokeObjectURL(prev[ayatNo]);
          return { ...prev, [ayatNo]: url };
        });
        onToast(`Rekaman Ayat ${ayatNo} siap dibandingkan`);
      };
      recorderRef.current = mr;
      mr.start();
      setRecordingAyatNo(ayatNo);
      onToast(`Merekam bacaan Ayat ${ayatNo}...`);
    } catch {
      onToast('Izin mikrofon diperlukan untuk merekam bacaan');
    }
  };

  const playMyRecording = (ayatNo: number) => {
    const url = recordings[ayatNo];
    if (!url) return;
    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
    if (!myAudioRef.current) myAudioRef.current = new Audio();
    myAudioRef.current.src = url;
    myAudioRef.current.play().catch(() => {});
  };

  const deleteMyRecording = (ayatNo: number) => {
    setRecordings((prev) => {
      const copy = { ...prev };
      if (copy[ayatNo]) URL.revokeObjectURL(copy[ayatNo]);
      delete copy[ayatNo];
      return copy;
    });
  };

  const copyAyat = async (ayat: Ayat) => {
    if (!surah) return;
    const text = `${ayat.teksArab}\n\n${ayat.teksLatin}\n"${ayat.teksIndonesia}"\n(QS. ${surah.namaLatin} : ${ayat.nomorAyat})`;
    try {
      await navigator.clipboard.writeText(text);
      onToast(`QS. ${surah.namaLatin}:${ayat.nomorAyat} disalin`);
    } catch {
      onToast('Gagal menyalin ayat');
    }
  };

  const isBookmarked = (ayatNo: number) =>
    surah
      ? bookmarks.some(
          (b) => b.surahNo === surah.nomor && b.ayatNo === ayatNo
        )
      : false;

  const isLastRead = (ayatNo: number) =>
    surah
      ? lastRead?.surahNo === surah.nomor && lastRead?.ayatNo === ayatNo
      : false;

  // Render an ayat's Arabic text cleanly with React nodes (no dangerouslySetInnerHTML)
  const renderArabicText = (ayat: Ayat) => {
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

    if (ayat.words && ayat.words.length > 0) {
      return ayat.words.map((w, idx) => (
        <span key={w.pos}>
          <span
            className="q-word"
            data-pos={w.pos}
            onClick={(e) => {
              e.stopPropagation();
              setActiveWordPopup({ ayatNo: ayat.nomorAyat, word: w });
            }}
            title="Ketuk kata untuk arti per-kata & audio"
          >
            {renderClusters(w.text)}
          </span>
          {idx < ayat.words!.length - 1 ? ' ' : ''}
        </span>
      ));
    }

    const rawWords = (ayat.teksArab || '').trim().split(/\s+/);
    return rawWords.map((rw, idx) => (
      <span key={idx}>
        <span className="q-word" data-pos={idx + 1}>
          {renderClusters(rw)}
        </span>
        {idx < rawWords.length - 1 ? ' ' : ''}
      </span>
    ));
  };

  const renderLatinText = (ayat: Ayat) => {
    const words =
      ayat.words && ayat.words.length > 0 && ayat.words[0].latin
        ? ayat.words.map((w) => ({ pos: w.pos, text: w.latin }))
        : (ayat.teksLatin || '')
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((t, i) => ({ pos: i + 1, text: t }));

    return words.map((w, idx) => (
      <span key={idx}>
        <span className="latin-word" data-pos={w.pos}>
          {highlightQueryParts(w.text, inlineQuery).map((p, pi) =>
            p.match ? (
              <mark key={pi} className="inline-hl">
                {p.text}
              </mark>
            ) : (
              p.text
            )
          )}
        </span>{' '}
      </span>
    ));
  };

  const renderArtiText = (ayat: Ayat) => {
    const words = (ayat.teksIndonesia || '').trim().split(/\s+/).filter(Boolean);
    return words.map((w, idx) => (
      <span key={idx}>
        <span className="arti-word">
          {highlightQueryParts(w, inlineQuery).map((p, pi) =>
            p.match ? (
              <mark key={pi} className="inline-hl">
                {p.text}
              </mark>
            ) : (
              p.text
            )
          )}
        </span>{' '}
      </span>
    ));
  };

  const renderPageContent = (pageAyat: Ayat[], pageNum: number) => {
    if (!surah) return null;
    const firstAyat = pageAyat[0];
    const juzNo =
      firstAyat?.juzNumber || resolveJuzBySurahAyat(surah.nomor, firstAyat?.nomorAyat || 1);
    const madinahPage = firstAyat?.pageNumber;

    return (
      <div className="flex flex-col h-full min-h-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--paper-frame)] p-3 sm:p-4 overflow-hidden">
        {/* Page Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[var(--border-subtle)] text-[11.5px] font-extrabold text-[var(--primary-ink)]">
          <span className="truncate">{surah.namaLatin}</span>
          <span className="shrink-0 font-extrabold text-[var(--primary-ink)]">
            Mushaf Liquid Glass
          </span>
        </div>

        {/* Page Body */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-2 min-h-0">
          {pageNum === 1 && (
            <>
              <div
                className="rounded-2xl px-4 py-4 text-center text-white mb-2 shadow-[0_8px_20px_rgba(14,165,233,0.22)]"
                style={{
                  background:
                    themeMode === 'theme-sepia'
                      ? 'linear-gradient(135deg, #d97706 0%, #92400e 100%)'
                      : 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)',
                }}
              >
                <h2 className="font-amiri text-[24px] font-bold leading-snug tracking-tight">
                  {surah.nama} • {surah.namaLatin}
                </h2>
                <p className="text-[11.5px] font-semibold text-white/95 mt-1">
                  {surah.arti} • {surah.tempatTurun} • {surah.jumlahAyat} Ayat
                </p>
              </div>
              {surah.nomor !== 1 && surah.nomor !== 9 && (
                <div className="font-arabic text-center text-[24px] leading-loose text-[var(--primary-ink)] py-1">
                  بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                </div>
              )}
            </>
          )}

          {pageAyat.map((ayat) => {
            const bm = isBookmarked(ayat.nomorAyat);
            const lr = isLastRead(ayat.nomorAyat);
            const isActive = activeAyatNo === ayat.nomorAyat;
            const isSingle =
              singlePlayAyat.active && singlePlayAyat.ayatNo === ayat.nomorAyat;
            const isMatched = inlineMatchSet.has(ayat.nomorAyat);
            const isBlurred = hifzMode && !revealedAyat[ayat.nomorAyat];
            const myRecUrl = recordings[ayat.nomorAyat];
            const isRecordingThis = recordingAyatNo === ayat.nomorAyat;

            return (
              <article
                key={ayat.nomorAyat}
                id={`ayat-card-${surah.nomor}-${ayat.nomorAyat}`}
                data-ayat-card={ayat.nomorAyat}
                className={`rounded-xl px-2.5 sm:px-3 py-2.5 border-b border-[var(--border-subtle)] transition-colors ${
                  isMatched
                    ? 'bg-amber-200/35 dark:bg-amber-500/15'
                    : isActive
                      ? 'bg-[var(--primary-soft)] ring-1 ring-[var(--border-strong)]'
                      : bm
                        ? 'bg-[var(--gold-soft)]'
                        : 'hover:bg-[var(--surface-soft)]'
                }`}
              >
                {isBlurred && (
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedAyat((prev) => ({
                        ...prev,
                        [ayat.nomorAyat]: true,
                      }))
                    }
                    className="w-full mb-1.5 py-1 rounded-lg bg-violet-500/12 text-violet-700 dark:text-violet-300 text-[11px] font-semibold cursor-pointer"
                  >
                    Mode Hafalan: ketuk untuk membuka Ayat {ayat.nomorAyat}
                  </button>
                )}

                {/* Arabic text */}
                <div
                  className={`ayat-arab rounded-lg px-1.5 py-1 cursor-pointer ${
                    isBlurred ? 'hifz-blur' : ''
                  } ${isSingle ? 'bg-[var(--primary-soft)]' : ''}`}
                  onClick={() => {
                    if (isBlurred) {
                      setRevealedAyat((prev) => ({
                        ...prev,
                        [ayat.nomorAyat]: true,
                      }));
                    } else {
                      playSingleAyat(ayat);
                    }
                  }}
                >
                  <span className="ayat-arab-text">{renderArabicText(ayat)}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playSingleAyat(ayat);
                    }}
                    title={`Putar Ayat ${ayat.nomorAyat}`}
                    className="inline-flex items-center justify-center relative align-middle mx-2 w-9 h-9 rounded-full border-[1.7px] border-[var(--primary)] bg-[var(--surface-strong)] text-[var(--primary-ink)] cursor-pointer hover:scale-105 transition-transform"
                  >
                    <span className="font-amiri text-[20px] font-bold leading-none -mt-0.5">
                      {toArabicDigits(ayat.nomorAyat)}
                    </span>
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-[var(--primary)] text-white text-[9px] font-extrabold leading-tight font-sans tabular-nums">
                      {ayat.nomorAyat}
                    </span>
                  </button>
                </div>

                {/* Latin & Translation */}
                {transMode !== 'trans-none' && (
                  <div className="mt-2 pt-2 border-t border-dashed border-[var(--border-subtle)] space-y-1">
                    {(transMode === 'trans-all' || transMode === 'trans-latin') && (
                      <p className="text-[12.5px] leading-relaxed italic font-medium text-[var(--primary-ink)]">
                        {renderLatinText(ayat)}
                      </p>
                    )}
                    {(transMode === 'trans-all' || transMode === 'trans-arti') && (
                      <p className="text-[13px] leading-relaxed text-[var(--arti-ink)]">
                        {renderArtiText(ayat)}
                      </p>
                    )}
                  </div>
                )}

                {/* Self-recitation comparison bar */}
                {myRecUrl && (
                  <div className="mt-2 flex items-center flex-wrap gap-1.5 rounded-lg bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-semibold">
                    <span className="text-[var(--ink-muted)] mr-1">Bandingkan:</span>
                    <button
                      type="button"
                      onClick={() => playMyRecording(ayat.nomorAyat)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--emerald)] text-white cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" /> Suara Saya
                    </button>
                    <button
                      type="button"
                      onClick={() => playSingleAyat(ayat)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--primary)] text-white cursor-pointer whitespace-nowrap"
                    >
                      <Volume2 className="w-3 h-3" /> Qari
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMyRecording(ayat.nomorAyat)}
                      className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 text-rose-600 dark:text-rose-400 cursor-pointer"
                      aria-label="Hapus rekaman"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Mini action row */}
                <div className="mt-2 flex items-center justify-end flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => playSingleAyat(ayat)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition-colors"
                    title="Putar ayat"
                  >
                    <Play className="w-3 h-3" /> Putar
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleRecordAyat(ayat.nomorAyat)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors ${
                      isRecordingThis
                        ? 'bg-rose-600 text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)]'
                    }`}
                    title="Rekam bacaan sendiri"
                  >
                    {isRecordingThis ? (
                      <>
                        <Square className="w-3 h-3 fill-current" /> Stop
                      </>
                    ) : (
                      <>
                        <Mic className="w-3 h-3" /> Rekam
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTafsir(ayat)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition-colors"
                  >
                    <BookOpenText className="w-3 h-3" /> Tafsir
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetLastRead(ayat)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors ${
                      lr
                        ? 'bg-[var(--emerald)] text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--emerald)] hover:bg-[var(--emerald-soft)]'
                    }`}
                    title="Tandai terakhir dibaca"
                  >
                    <Check className="w-3 h-3" /> {lr ? 'Terakhir' : 'Tandai'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(ayat)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors ${
                      bm
                        ? 'bg-[var(--gold-accent)] text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--gold)] hover:bg-[var(--gold-soft)]'
                    }`}
                    title="Simpan bookmark"
                  >
                    <Bookmark className={`w-3 h-3 ${bm ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => copyAyat(ayat)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition-colors"
                    title="Salin ayat"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* Page Footer */}
        <div className="shrink-0 pt-2 mt-1 border-t border-[var(--border-subtle)] text-center text-[11px] font-extrabold text-[var(--ink-muted)] tabular-nums">
          Hal {pageNum} / {totalPages}
        </div>
      </div>
    );
  };

  const rightPage = pages[clampedPageIndex] || [];
  const leftPage = !isMobile ? pages[clampedPageIndex + 1] || [] : [];
  const canPrevPage = clampedPageIndex > 0;
  const canNextPage = clampedPageIndex + stepSize < totalPages;
  const activeJuz = surah
    ? rightPage[0]?.juzNumber ||
      resolveJuzBySurahAyat(surah.nomor, rightPage[0]?.nomorAyat || 1)
    : 1;
  const activeMadinahPage = rightPage[0]?.pageNumber;

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput);
    if (!surah || !Number.isFinite(num) || num < 1) return;
    goToAyat(num);
    setJumpInput('');
  };

  const stepInlineMatch = (dir: -1 | 1) => {
    if (inlineMatches.length === 0) return;
    const nextIdx =
      (inlineMatchIdx + dir + inlineMatches.length) % inlineMatches.length;
    setInlineMatchIdx(nextIdx);
    goToAyat(inlineMatches[nextIdx]);
  };

  const ThemeIcon = themeMode === 'theme-night' ? Moon : themeMode === 'theme-sepia' ? Sunset : Sun;
  const activeThemeLabel =
    themeMode === 'theme-night' ? 'Malam' : themeMode === 'theme-sepia' ? 'Sepia' : 'Cerah';

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Hidden native audio element */}
      <audio
        ref={audioRef}
        preload="metadata"
        muted={isMuted}
        onPlay={() => {
          setIsPlaying(true);
          lastStatTickRef.current = Date.now();
          stopRaf();
          rafRef.current = requestAnimationFrame(updateTartilFrame);
        }}
        onPause={() => {
          setIsPlaying(false);
          stopRaf();
        }}
        onTimeUpdate={(e) => {
          setCurrentTime((e.target as HTMLAudioElement).currentTime);
        }}
        onLoadedMetadata={(e) => {
          setDuration((e.target as HTMLAudioElement).duration || 0);
        }}
        onEnded={() => {
          setIsPlaying(false);
          stopRaf();
          clearTartilDomHighlights();
          if (singlePlayAyat.active) {
            setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
            return;
          }
          if (autoNextSurah && surah && surah.nomor < 114) {
            onLoadSurah(surah.nomor + 1, 1, true);
          }
        }}
      />

      {/* Fullscreen Exit Button */}
      {isFullscreen && (
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="fixed top-3 right-3 z-50 inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 text-sky-300 border border-sky-400/40 px-3.5 py-2 text-xs font-bold shadow-lg cursor-pointer backdrop-blur-md"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          Keluar Fullscreen
        </button>
      )}

      {/* Top Liquid Glass Toolbar */}
      {!isFullscreen && (
        <header className="shrink-0 bg-[var(--surface-strong)] backdrop-blur-xl border-b border-[var(--border-subtle)] px-2.5 sm:px-4 pt-2 pb-2 z-30 shadow-[0_4px_18px_rgba(3,105,161,0.05)]">
          <div className="max-w-[1280px] mx-auto space-y-1.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-2">
            {/* Row 1: Surah Dropdown + Quick Jump */}
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={onOpenSurahModal}
                className="flex-1 lg:flex-initial inline-flex items-center justify-between gap-2 rounded-full bg-[var(--primary-soft)] border border-[var(--border-strong)] px-3.5 py-1.5 text-[13px] font-extrabold text-[var(--primary-ink)] hover:bg-[var(--primary)] hover:text-white transition-colors cursor-pointer min-w-0 lg:max-w-[230px]"
              >
                <span className="inline-flex items-center gap-2 min-w-0 truncate">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {surah ? `${surah.nomor}. ${surah.namaLatin}` : '1. Al-Fatihah'}
                  </span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
              </button>

              {surah && (
                <form
                  onSubmit={handleJumpSubmit}
                  className="shrink-0 inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] pl-3 pr-1 py-0.5 gap-1"
                >
                  <input
                    type="number"
                    min={1}
                    max={surah.jumlahAyat}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder="Ayat..."
                    className="w-[46px] bg-transparent text-[12px] font-bold text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)] tabular-nums"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white px-2.5 py-1 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    Go
                  </button>
                </form>
              )}
            </div>

            {/* Tool Pill Grid (4 / 4 / 3 on mobile, compact wrapping row on desktop) */}
            <div className="space-y-1.5 lg:space-y-0 lg:flex lg:items-center lg:gap-1 lg:flex-wrap lg:justify-end">
              {/* Row 2: Cari | Kuis ABCD | Ruqyah | Penanda */}
              <div className="grid grid-cols-4 gap-1.5 lg:contents">
                <button
                  type="button"
                  onClick={onOpenSearchModal}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span>Cari</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenQuiz}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Kuis ABCD</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenRuqyah}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Ruqyah</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenBookmarksModal}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  <Bookmark className="w-3.5 h-3.5 shrink-0" />
                  <span>Penanda</span>
                  <span className="inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#f59e0b] text-white text-[9.5px] font-extrabold tabular-nums">
                    {bookmarks.length}
                  </span>
                </button>
              </div>

              {/* Row 3: Tartil | Hafalan | Tajwid | Arti+Latin */}
              <div className="grid grid-cols-4 gap-1.5 lg:contents">
                <button
                  type="button"
                  onClick={onToggleTartilSync}
                  className={`inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-[11px] font-extrabold border cursor-pointer whitespace-nowrap transition-colors ${
                    tartilSyncMode
                      ? 'bg-gradient-to-br from-[#0284c7] to-[#0369a1] text-white border-transparent shadow-sm'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Tartil
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHifzMode((v) => !v);
                    setRevealedAyat({});
                  }}
                  className={`inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-[11px] font-extrabold border cursor-pointer whitespace-nowrap transition-colors ${
                    hifzMode
                      ? 'bg-violet-600 text-white border-transparent shadow-sm'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Hafalan
                </button>
                <button
                  type="button"
                  onClick={onToggleTajwid}
                  className={`inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-[11px] font-extrabold border cursor-pointer whitespace-nowrap transition-colors ${
                    tajwidOn
                      ? 'bg-gradient-to-br from-[#0284c7] to-[#0369a1] text-white border-transparent shadow-sm'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Tajwid
                </button>
                <button
                  type="button"
                  onClick={onCycleTrans}
                  className={`inline-flex items-center justify-center rounded-full px-2 py-1.5 text-[11px] font-extrabold border cursor-pointer whitespace-nowrap transition-colors ${
                    transMode !== 'trans-none'
                      ? 'bg-gradient-to-br from-[#0284c7] to-[#0369a1] text-white border-transparent shadow-sm'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  {TRANS_LABELS[transMode]}
                </button>
              </div>

              {/* Row 4: Cerah | A+ | Fullscreen */}
              <div className="grid grid-cols-3 gap-1.5 lg:contents">
                <button
                  type="button"
                  onClick={onCycleTheme}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  <ThemeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeThemeLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={onCycleFont}
                  className="inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-[11px] font-extrabold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  {FONT_LABELS[fontLevel]}
                </button>
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Fullscreen</span>
                </button>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Tajwid Dots + Juz/Streak Pills + Muraja'ah Strip */}
      {!isFullscreen && (
        <div className="shrink-0 bg-[var(--surface)] backdrop-blur-md border-b border-[var(--border-subtle)] px-2.5 sm:px-4 py-1.5 space-y-1.5 z-20">
          <div className="max-w-[1280px] mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5">
            {/* Tajwid Legend Dots */}
            {tajwidOn && (
              <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[10.5px] font-bold text-[var(--ink)]">
                {[
                  { key: 'tj-ghunnah', label: 'Ghunnah', color: '#16a34a' },
                  { key: 'tj-ikhfa', label: 'Ikhfa', color: '#ea580c' },
                  { key: 'tj-iqlab', label: 'Iqlab', color: '#2563eb' },
                  { key: 'tj-qalqalah', label: 'Qalqalah', color: '#dc2626' },
                  { key: 'tj-mad', label: 'Mad', color: '#9333ea' },
                  { key: 'tj-idgham', label: 'Idgham', color: '#94a3b8' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTajwidRule(item.key)}
                    className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Juz/Page + Streak Pills & Muraja'ah Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-[var(--primary-soft)] border border-[var(--border-strong)] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[var(--primary-ink)] tabular-nums">
                Juz {activeJuz} • Hal Mushaf {activeMadinahPage || clampedPageIndex + 1}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] border border-[var(--border-strong)] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[var(--primary-ink)] tabular-nums">
                <span aria-hidden="true">🔥</span>
                {khatam.streak || 1} Hari • {khatam.todayCount}/{khatam.dailyTarget} Ayat
              </span>

              {surah && (
                <div className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] border border-[var(--border-strong)] pl-2.5 pr-1 py-0.5 text-[10.5px] font-bold">
                  <Repeat className="w-3 h-3 text-[var(--ink)] shrink-0" />
                  <span className="text-[var(--ink)]">Muraja&apos;ah:</span>
                  <input
                    type="number"
                    min={1}
                    max={surah.jumlahAyat}
                    value={loopConfig.from}
                    onChange={(e) =>
                      setLoopConfig((p) => ({
                        ...p,
                        from: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-9 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-0.5 text-center font-extrabold text-[var(--ink)] tabular-nums outline-none"
                  />
                  <span className="text-[var(--ink-muted)]">-</span>
                  <input
                    type="number"
                    min={1}
                    max={surah.jumlahAyat}
                    value={loopConfig.to}
                    onChange={(e) =>
                      setLoopConfig((p) => ({
                        ...p,
                        to: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-9 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-0.5 text-center font-extrabold text-[var(--ink)] tabular-nums outline-none"
                  />
                  <select
                    value={loopConfig.maxRepeats}
                    onChange={(e) =>
                      setLoopConfig((p) => ({
                        ...p,
                        maxRepeats: Number(e.target.value),
                      }))
                    }
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-1 py-0.5 font-extrabold text-[var(--ink)] outline-none cursor-pointer"
                  >
                    <option value={3}>3x</option>
                    <option value={5}>5x</option>
                    <option value={10}>10x</option>
                    <option value={0}>∞</option>
                  </select>
                  <button
                    type="button"
                    onClick={toggleLoopMurajaah}
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white cursor-pointer whitespace-nowrap ${
                      loopConfig.active ? 'bg-rose-600' : 'bg-[#0d9488]'
                    }`}
                  >
                    {loopConfig.active ? 'Stop' : 'Mulai'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Always-Visible Inline Search Bar */}
      {!isFullscreen && (
        <div className="shrink-0 bg-[var(--surface)] border-b border-[var(--border-subtle)] px-2.5 sm:px-4 py-1.5 z-20">
          <div className="max-w-[1280px] mx-auto flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-strong)] px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
              <input
                type="text"
                value={inlineQuery}
                onChange={(e) => {
                  setInlineQuery(e.target.value);
                  setInlineMatchIdx(0);
                }}
                placeholder="Cari arti terjemahan / latin di dalam surat ini (misal: rahmat, ...)"
                className="flex-1 min-w-0 bg-transparent text-[12px] font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
              />
              {inlineQuery && (
                <button
                  type="button"
                  onClick={() => setInlineQuery('')}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {inlineQuery.trim().length >= 2 && (
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[11px] font-bold text-[var(--primary-ink)] tabular-nums whitespace-nowrap">
                  {inlineMatches.length > 0
                    ? `${inlineMatchIdx + 1}/${inlineMatches.length}`
                    : '0'}
                </span>
                {inlineMatches.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepInlineMatch(-1)}
                      className="rounded-md bg-[var(--primary)] text-white p-1 cursor-pointer"
                      aria-label="Hasil sebelumnya"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepInlineMatch(1)}
                      className="rounded-md bg-[var(--primary)] text-white p-1 cursor-pointer"
                      aria-label="Hasil berikutnya"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Open Mushaf Stage */}
      <div
        ref={spreadContainerRef}
        className={`flex-1 min-h-0 flex items-center justify-center p-2 sm:p-3 overflow-hidden relative ${
          tajwidOn ? 'tajwid-on' : ''
        } ${tartilSyncMode ? 'tartil-sync-on' : ''}`}
      >
        <div
          className="w-full max-w-[1280px] h-full rounded-[22px] p-2 sm:p-2.5 border border-white/90 dark:border-slate-700/60 bg-[var(--surface)] relative overflow-hidden"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-[var(--ink-muted)]">
              <div className="w-9 h-9 rounded-full border-3 border-[var(--primary-soft)] border-t-[var(--primary)] animate-spin" />
              <p className="text-[13px] font-semibold">{loadingText || 'Memuat surat...'}</p>
            </div>
          ) : (
            <div
              className={`h-full grid gap-2 sm:gap-3 rounded-2xl bg-[var(--paper-bg)] p-1.5 sm:p-2 relative overflow-hidden ${
                isMobile ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {!isMobile && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-6 z-10"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(15,23,42,0.06) 50%, transparent 100%)',
                  }}
                />
              )}
              {isMobile ? (
                renderPageContent(rightPage, clampedPageIndex + 1)
              ) : (
                <>
                  {leftPage.length > 0 ? (
                    renderPageContent(leftPage, clampedPageIndex + 2)
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full rounded-2xl border border-dashed border-[var(--border-subtle)] text-center p-6">
                      <p className="font-arabic text-[26px] text-[var(--primary-ink)] mb-2">
                        صَدَقَ اللّٰهُ الْعَظِيْمُ
                      </p>
                      <p className="text-[12.5px] text-[var(--ink-muted)] max-w-[260px] mb-4">
                        Akhir Surat {surah?.namaLatin}. Lanjutkan ke surat berikutnya atau ulangi muraja&apos;ah.
                      </p>
                      {surah && surah.nomor < 114 && (
                        <button
                          type="button"
                          onClick={() => onLoadSurah(surah.nomor + 1, 1, false)}
                          className="rounded-full bg-[var(--primary)] text-white px-5 py-2 text-xs font-bold cursor-pointer"
                        >
                          Surat Berikutnya ({surah.nomor + 1})
                        </button>
                      )}
                    </div>
                  )}
                  {renderPageContent(rightPage, clampedPageIndex + 1)}
                </>
              )}
            </div>
          )}

          {/* Word-by-word Popover */}
          {activeWordPopup && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[360px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] backdrop-blur-xl p-4 shadow-xl animate-modal-rise">
              <button
                type="button"
                onClick={() => setActiveWordPopup(null)}
                className="absolute top-3 right-3 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                aria-label="Tutup popup kata"
              >
                <X className="w-4 h-4" />
              </button>
              <p className="font-arabic text-[32px] leading-relaxed text-center text-[var(--arab-ink)]">
                {activeWordPopup.word.text}
              </p>
              <p className="text-[13px] font-bold text-center text-[var(--primary-ink)]">
                {activeWordPopup.word.latin || '-'}
              </p>
              <p className="text-[12.5px] text-center text-[var(--arti-ink)] mt-0.5 mb-3">
                {activeWordPopup.word.arti || 'Terjemahan kata tidak tersedia'}
              </p>
              <button
                type="button"
                onClick={() =>
                  playWordClip(activeWordPopup.ayatNo, activeWordPopup.word.pos)
                }
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] text-white py-2 text-xs font-bold cursor-pointer hover:opacity-95"
              >
                <Volume2 className="w-3.5 h-3.5" /> Putar Kata Ini
              </button>
            </div>
          )}

          {/* Tajwid Rule Explanation Popover */}
          {activeTajwidRule && TAJWID_RULES_DB[activeTajwidRule] && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[400px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] backdrop-blur-xl p-4 shadow-xl animate-modal-rise">
              <button
                type="button"
                onClick={() => setActiveTajwidRule(null)}
                className="absolute top-3 right-3 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                aria-label="Tutup penjelasan tajwid"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 mb-1.5 pr-6">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{
                    backgroundColor: TAJWID_RULES_DB[activeTajwidRule].dotColor,
                  }}
                />
                <h4 className="text-[13.5px] font-bold text-[var(--ink)]">
                  {TAJWID_RULES_DB[activeTajwidRule].name}
                </h4>
              </div>
              <p className="text-[12px] leading-relaxed text-[var(--arti-ink)] mb-1.5">
                <span className="font-bold text-[var(--ink)]">Sebab: </span>
                {TAJWID_RULES_DB[activeTajwidRule].reason}
              </p>
              <p className="text-[12px] leading-relaxed text-[var(--arti-ink)]">
                <span className="font-bold text-[var(--ink)]">Cara Baca: </span>
                {TAJWID_RULES_DB[activeTajwidRule].how}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Stacked Audio Player + Pagination Bar (matches screenshot on mobile, inline on desktop) */}
      <div className="shrink-0 bg-[var(--surface-strong)] backdrop-blur-xl border-t border-[var(--border-subtle)] px-2.5 sm:px-4 py-2 z-30">
        <div className="max-w-[1280px] mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          {/* Desktop Prev */}
          <button
            type="button"
            disabled={!canPrevPage}
            onClick={() => setPageIndex((p) => Math.max(0, p - stepSize))}
            className="hidden lg:inline-flex items-center gap-1 rounded-full bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white px-4 py-2 text-[12px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            Sebelumnya
          </button>

          {/* Liquid Glass Audio Card */}
          <div className="flex-1 min-w-0 lg:max-w-[760px] rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-strong)] p-2.5 lg:py-1.5 lg:px-3 flex flex-col lg:flex-row lg:items-center gap-2">
            {/* Qari Dropdown (full width on mobile) */}
            <select
              value={qariId}
              onChange={(e) => onChangeQari(e.target.value)}
              aria-label="Pilih Qari"
              className="w-full lg:w-auto lg:max-w-[142px] rounded-full bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] px-3 py-1.5 lg:py-1 text-[12px] lg:text-[11px] font-extrabold outline-none cursor-pointer shrink-0"
            >
              {QARI_OPTIONS.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </select>

            {/* Seek Bar Row */}
            <div className="flex items-center gap-2 lg:flex-1 lg:order-2 min-w-0">
              <span className="text-[11px] font-bold text-[var(--ink-muted)] tabular-nums shrink-0">
                {fmtTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCurrentTime(val);
                  if (audioRef.current) audioRef.current.currentTime = val;
                }}
                className="lentera-range flex-1 min-w-[48px] h-1.5 cursor-pointer"
                aria-label="Posisi audio murottal"
              />
              <span className="text-[11px] font-bold text-[var(--ink-muted)] tabular-nums shrink-0">
                {fmtTime(duration)}
              </span>
            </div>

            {/* Transport + Extras Row */}
            <div className="flex items-center justify-between gap-2 lg:contents">
              <div className="flex items-center gap-1.5 shrink-0 lg:order-1">
                <button
                  type="button"
                  onClick={() => stepAyatAudio(-1)}
                  className="w-8 h-8 lg:w-7 lg:h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                  title="Ayat sebelumnya"
                >
                  <SkipBack className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-10 h-10 lg:w-8 lg:h-8 rounded-full bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white flex items-center justify-center shadow-md cursor-pointer active:scale-95 transition-transform"
                  title={isPlaying ? 'Jeda murottal' : 'Putar murottal'}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => stepAyatAudio(1)}
                  className="w-8 h-8 lg:w-7 lg:h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                  title="Ayat berikutnya"
                >
                  <SkipForward className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 lg:order-3">
                <button
                  type="button"
                  onClick={onToggleAutoNext}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 lg:py-1 text-[11px] font-extrabold border cursor-pointer whitespace-nowrap transition-colors ${
                    autoNextSurah
                      ? 'bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] border-transparent text-white shadow-sm'
                      : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                  title="Putar surat berikutnya otomatis"
                >
                  <SkipForward className="w-3 h-3" />
                  {autoNextSurah ? 'Lanjut' : '1 Surat'}
                </button>
                <button
                  type="button"
                  onClick={onCycleSpeed}
                  className="rounded-full px-2.5 py-1.5 lg:py-1 text-[11px] font-extrabold border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--primary-ink)] cursor-pointer tabular-nums"
                  title={`Kecepatan (${SPEED_RATES.join('x / ')}x)`}
                >
                  {speedRate}x
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="w-8 h-8 lg:w-7 lg:h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
                  title={isMuted ? 'Nyalakan suara' : 'Bisukan'}
                >
                  {isMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Prev / Hal X/Y / Next Row */}
          <div className="flex lg:hidden items-center justify-between gap-2">
            <button
              type="button"
              disabled={!canPrevPage}
              onClick={() => setPageIndex((p) => Math.max(0, p - stepSize))}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white py-2 text-[12px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              Sebelumnya
            </button>
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-extrabold text-[var(--ink)] tabular-nums">
              Hal {clampedPageIndex + 1} / {Math.max(1, totalPages)}
            </span>
            <button
              type="button"
              disabled={!canNextPage}
              onClick={() => setPageIndex((p) => p + stepSize)}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white py-2 text-[12px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Berikutnya
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Desktop Next */}
          <button
            type="button"
            disabled={!canNextPage}
            onClick={() => setPageIndex((p) => p + stepSize)}
            className="hidden lg:inline-flex items-center gap-1 rounded-full bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white px-4 py-2 text-[12px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            Berikutnya
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
