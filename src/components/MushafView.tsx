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
  Eye,
  EyeOff,
  Mic,
  Moon,
  Pause,
  Play,
  Repeat,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Sun,
  Sunset,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { VolumeControl } from './VolumeControl';
import {
  announceAudioPlay,
  subscribeOtherAudioPlay,
  type RuqyahMiniPlayerState,
} from '../utils/audioHub';
import {
  ensureAyatSpectrum,
  registerMushafLiveAudio,
} from '../utils/audioSpectrum';
import { appendShareAttribution } from '../utils/cloudSync';
import { QuoteShareModal, type QuoteCardData } from './modals/QuoteShareModal';
import { ShareChoiceModal } from './modals/ShareChoiceModal';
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
  ShareToProfilePayload,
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
import { MAX_QUEST_PLAYBACK_RATE } from '../utils/quests';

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
  volume: number;
  onChangeVolume: (volume: number) => void;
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
  // Listening stats
  onMurottalTick: (
    secondsDelta: number,
    meta?: { kind?: 'surah' | 'ruqyah'; surahNo?: number; ayatNo?: number }
  ) => void;
  onAyatVerified?: (surahNo: number, ayatNo: number) => void;
  onCheatDetected?: (reason: 'seek' | 'speed' | 'muted', surahNo?: number) => void;
  verifiedAyatNumbers?: number[];
  onShareToProfile?: (payload: ShareToProfilePayload) => void;
  onToast: (msg: string) => void;
  pauseSignal: number;
  visible?: boolean;
  externalToggleSignal?: number;
  externalStopSignal?: number;
  externalPrevSignal?: number;
  externalNextSignal?: number;
  externalSeekRequest?: { id: number; time: number } | null;
  onPlayerStateChange?: (state: RuqyahMiniPlayerState) => void;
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
  volume,
  onChangeVolume,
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
  onMurottalTick,
  onAyatVerified,
  onCheatDetected,
  verifiedAyatNumbers,
  onShareToProfile,
  onToast,
  pauseSignal,
  visible = true,
  externalToggleSignal = 0,
  externalStopSignal = 0,
  externalPrevSignal = 0,
  externalNextSignal = 0,
  externalSeekRequest = null,
  onPlayerStateChange,
}: MushafViewProps) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [jumpInput, setJumpInput] = useState('');
  const [hifzMode, setHifzMode] = useState(false);
  const [revealedAyat, setRevealedAyat] = useState<Record<number, boolean>>({});
  const [showToolsDrawer, setShowToolsDrawer] = useState(false);
  const [activeTajwidRule, setActiveTajwidRule] = useState<string | null>(null);
  const [inlineQuery, setInlineQuery] = useState('');
  const [inlineMatchIdx, setInlineMatchIdx] = useState(0);
  const [activeWordPopup, setActiveWordPopup] = useState<{
    ayatNo: number;
    word: WordData;
  } | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<QuoteCardData | null>(null);
  const [shareAyatTarget, setShareAyatTarget] = useState<Ayat | null>(null);

  // Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasActivatedAudio, setHasActivatedAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const clampedVolume = Math.max(0, Math.min(1, volume));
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
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);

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
  const lastAutoScrollKeyRef = useRef<string>('');
  const lastAutoScrollAtRef = useRef<number>(0);
  const userScrollPauseUntilRef = useRef<number>(0);
  const autoScrollTimerRef = useRef<number | null>(null);

  // Anti-cheat refs for honest full-surah & murottal tracking
  const [acNotice, setAcNotice] = useState<'muted' | 'speed' | 'seek' | null>(null);
  const acNoticeRef = useRef<'muted' | 'speed' | 'seek' | null>(null);
  const acLastAudioSecRef = useRef<number>(-1);
  const acLastWallMsRef = useRef<number>(0);
  const acTickAudioStartRef = useRef<number>(-1);
  const acCurrentAyatRef = useRef<number | null>(null);
  const acAyatHeardMsRef = useRef<number>(0);
  const acSessionVerifiedRef = useRef<Set<number>>(new Set());
  const acLastWarnMsRef = useRef<Record<string, number>>({});
  const acLastCheatEmitMsRef = useRef<Record<string, number>>({});
  const acSeekBlockUntilRef = useRef<number>(0);
  const acSeekNoticeUntilRef = useRef<number>(0);
  const acPenaltyUntilRef = useRef<number>(0);
  const acSeekDriftRef = useRef<{ windowStartMs: number; totalForwardSec: number }>({
    windowStartMs: 0,
    totalForwardSec: 0,
  });
  const acExpectedJumpRef = useRef<boolean>(false);
  const onMurottalTickRef = useRef(onMurottalTick);
  onMurottalTickRef.current = onMurottalTick;
  const onAyatVerifiedRef = useRef(onAyatVerified);
  onAyatVerifiedRef.current = onAyatVerified;
  const onCheatDetectedRef = useRef(onCheatDetected);
  onCheatDetectedRef.current = onCheatDetected;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const clampedVolumeRef = useRef(clampedVolume);
  clampedVolumeRef.current = clampedVolume;

  const setAcNoticeSafe = useCallback((next: 'muted' | 'speed' | 'seek' | null) => {
    if (acNoticeRef.current === next) return;
    acNoticeRef.current = next;
    setAcNotice(next);
  }, []);

  const reportCheat = useCallback(
    (reason: 'seek' | 'speed' | 'muted', toastMsg: string, warnCooldownMs = 10000) => {
      const now = Date.now();
      setAcNoticeSafe(reason);
      if (reason === 'seek') {
        acSeekNoticeUntilRef.current = now + 4500;
      } else {
        acPenaltyUntilRef.current = now + 2500;
      }
      if (now - (acLastCheatEmitMsRef.current[reason] || 0) >= 6000) {
        acLastCheatEmitMsRef.current[reason] = now;
        onCheatDetectedRef.current?.(reason, surahRef.current?.nomor);
      }
      if (now - (acLastWarnMsRef.current[reason] || 0) >= warnCooldownMs) {
        acLastWarnMsRef.current[reason] = now;
        onToastRef.current(toastMsg);
      }
    },
    [setAcNoticeSafe]
  );

  const registerForwardSeek = useCallback(
    (deltaSec: number) => {
      const now = Date.now();
      const d = Math.max(0, deltaSec);
      const drift = acSeekDriftRef.current;
      if (now - drift.windowStartMs > 12000) {
        drift.windowStartMs = now;
        drift.totalForwardSec = d;
      } else {
        drift.totalForwardSec += d;
      }
      if (d > 2.2 || drift.totalForwardSec >= 2.8) {
        drift.windowStartMs = now;
        drift.totalForwardSec = 0;
        acAyatHeardMsRef.current = 0;
        acCurrentAyatRef.current = null;
        acSeekBlockUntilRef.current = now + 1500;
        reportCheat(
          'seek',
          'Loncatan audio terdeteksi — ayat yang dilewati tidak dihitung untuk quest',
          8000
        );
        return true;
      }
      return false;
    },
    [reportCheat]
  );

  // Reset per-surah anti-cheat tracking when changing surah
  useEffect(() => {
    acSessionVerifiedRef.current = new Set();
    acCurrentAyatRef.current = null;
    acAyatHeardMsRef.current = 0;
    acLastAudioSecRef.current = -1;
    acLastWallMsRef.current = 0;
    acTickAudioStartRef.current = -1;
    acSeekBlockUntilRef.current = 0;
    acSeekNoticeUntilRef.current = 0;
    acPenaltyUntilRef.current = 0;
    acSeekDriftRef.current = { windowStartMs: 0, totalForwardSec: 0 };
    setAcNoticeSafe(null);
  }, [surah?.nomor, setAcNoticeSafe]);

  const sampleAudioAntiCheat = useCallback(
    (audio: HTMLAudioElement, isEnding = false) => {
      const nowWall = Date.now();
      const curAudioSec = Number.isFinite(audio.currentTime) ? Math.max(0, audio.currentTime) : 0;
      const rate = Math.max(0.25, Number(audio.playbackRate) || 1);

      // First sample initializes baselines without crediting time
      if (acLastWallMsRef.current === 0 || acLastAudioSecRef.current < 0) {
        acLastWallMsRef.current = nowWall;
        acLastAudioSecRef.current = curAudioSec;
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        return;
      }

      const deltaWallMs = Math.max(0, nowWall - acLastWallMsRef.current);
      const deltaAudioSec = curAudioSec - acLastAudioSecRef.current;
      acLastWallMsRef.current = nowWall;
      acLastAudioSecRef.current = curAudioSec;

      if (!isEnding && (audio.paused || audio.readyState < 2)) {
        return;
      }

      // 1) Block muted or zero-volume playback
      if (audio.muted || audio.volume <= 0.05 || clampedVolumeRef.current <= 0.05) {
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        reportCheat(
          'muted',
          'Audio dibisukan — progres quest dijeda agar tetap jujur',
          12000
        );
        return;
      }

      // 2) Block playback speed faster than MAX_QUEST_PLAYBACK_RATE (1.25x)
      if (rate > MAX_QUEST_PLAYBACK_RATE + 0.01) {
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        reportCheat(
          'speed',
          'Kecepatan di atas 1.25x terdeteksi — tidak dihitung untuk quest',
          12000
        );
        return;
      }

      // 3) Detect backward seek / loop wrap (allowed, resets current ayat accumulator)
      if (deltaAudioSec < -0.25) {
        acAyatHeardMsRef.current = 0;
        acCurrentAyatRef.current = null;
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        if (!acExpectedJumpRef.current) {
          acSeekBlockUntilRef.current = nowWall + 500;
        }
        acExpectedJumpRef.current = false;
        return;
      }

      // 4) Detect forward skip / seek jump / clock manipulation
      const maxAllowedAudioDelta = Math.max(2.2, (deltaWallMs / 1000) * rate * 1.45 + 1.5);
      if (deltaAudioSec > maxAllowedAudioDelta) {
        acAyatHeardMsRef.current = 0;
        acCurrentAyatRef.current = null;
        acSeekBlockUntilRef.current = nowWall + 1500;
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        acExpectedJumpRef.current = false;
        reportCheat(
          'seek',
          'Loncatan audio terdeteksi — ayat yang dilewati tidak dihitung untuk quest',
          8000
        );
        return;
      }

      if (nowWall < acSeekBlockUntilRef.current || nowWall < acPenaltyUntilRef.current) {
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        return;
      }

      // 5) Ignore stalled / frozen buffering time
      if (!isEnding && deltaWallMs >= 1600 && deltaAudioSec <= 0.02) {
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        return;
      }

      // Clear active warning when honest playback resumes
      if (acNoticeRef.current === 'muted' || acNoticeRef.current === 'speed') {
        setAcNoticeSafe(null);
      } else if (acNoticeRef.current === 'seek' && nowWall >= acSeekNoticeUntilRef.current) {
        setAcNoticeSafe(null);
      }

      // 6) Verify continuous honest listening per ayat
      const timingData = chapterAudioRef.current;
      const curSurahNo = surahRef.current?.nomor;
      if (curSurahNo && timingData?.verseBounds?.length) {
        const nowMs = curAudioSec * 1000;
        let found = timingData.verseBounds.find(
          (vb) => nowMs >= vb.timestampFrom && nowMs <= vb.timestampTo
        );
        if (!found && isEnding) {
          const targetAyat =
            singlePlayRef.current.active && singlePlayRef.current.ayatNo
              ? singlePlayRef.current.ayatNo
              : acCurrentAyatRef.current || activeAyatNoRef.current;
          if (targetAyat) {
            found = timingData.verseBounds.find((vb) => vb.ayatNo === targetAyat);
          } else {
            found = timingData.verseBounds[timingData.verseBounds.length - 1];
          }
        }
        if (found) {
          if (acCurrentAyatRef.current !== found.ayatNo) {
            acCurrentAyatRef.current = found.ayatNo;
            acAyatHeardMsRef.current = 0;
          }
          const audioCreditMs = Math.max(0, (deltaAudioSec / Math.max(0.75, rate)) * 1000);
          const honestMs = Math.min(deltaWallMs, audioCreditMs + 140);
          if (honestMs > 0 && honestMs <= 4500) {
            acAyatHeardMsRef.current += honestMs;
          }
          const ayatDurMs = Math.max(900, found.timestampTo - found.timestampFrom);
          const ratio = isEnding ? 0.6 : 0.7;
          const neededMs = Math.min(Math.max(700, ayatDurMs * ratio), Math.max(700, ayatDurMs - 150));
          if (
            acAyatHeardMsRef.current >= neededMs &&
            !acSessionVerifiedRef.current.has(found.ayatNo)
          ) {
            acSessionVerifiedRef.current.add(found.ayatNo);
            onAyatVerifiedRef.current?.(curSurahNo, found.ayatNo);
          }
        }
      }

      // 7) Credit murottal duration only up to honest elapsed wall & audio delta
      if (lastStatTickRef.current === 0) {
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
      } else if (nowWall - lastStatTickRef.current >= 5000 || isEnding) {
        const wallDeltaSec = (nowWall - lastStatTickRef.current) / 1000;
        const audioDeltaWindow = Math.max(0, curAudioSec - Math.max(0, acTickAudioStartRef.current));
        const cappedDelta = Math.floor(
          Math.min(wallDeltaSec, audioDeltaWindow / Math.max(0.75, rate) + 0.8, 12)
        );
        lastStatTickRef.current = nowWall;
        acTickAudioStartRef.current = curAudioSec;
        if (cappedDelta > 0) {
          onMurottalTickRef.current(cappedDelta, {
            kind: 'surah',
            surahNo: curSurahNo,
            ayatNo: acCurrentAyatRef.current || activeAyatNoRef.current || undefined,
          });
        }
      }
    },
    [reportCheat, setAcNoticeSafe]
  );

  // Background interval fallback so mobile screen-lock listening still verifies ayat honestly
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        sampleAudioAntiCheat(audio, false);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, sampleAudioAntiCheat]);

  // Responsive listener
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const toggleFocusMode = useCallback(() => {
    if (!isFullscreen) {
      setShowToolsDrawer(false);
      setActiveWordPopup(null);
      setActiveTajwidRule(null);
    }
    onToggleFullscreen();
  }, [isFullscreen, onToggleFullscreen]);

  // Allow exiting Mode Fokus with Escape
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !quoteTarget) {
        onToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, onToggleFullscreen, quoteTarget]);

  // Pause audio when requested by parent (e.g. opening Ruqyah or Quiz audio)
  useEffect(() => {
    if (pauseSignal > 0) {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
        fallbackAudioRef.current.pause();
      }
      if (myAudioRef.current && !myAudioRef.current.paused) {
        myAudioRef.current.pause();
      }
    }
  }, [pauseSignal]);

  // Pause Mushaf audio whenever another audio source starts playing
  useEffect(() => {
    return subscribeOtherAudioPlay('mushaf', () => {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
        fallbackAudioRef.current.pause();
      }
      if (myAudioRef.current && !myAudioRef.current.paused) {
        myAudioRef.current.pause();
      }
    });
  }, []);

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
    lastAutoScrollKeyRef.current = '';
    if (targetAyatJump === null) {
      setPageIndex(0);
      window.requestAnimationFrame(() => {
        spreadContainerRef.current
          ?.querySelectorAll<HTMLElement>('[data-mushaf-page-scroll="true"]')
          .forEach((sc) => sc.scrollTo({ top: 0, behavior: 'smooth' }));
      });
    }
    // Clean up old blob URLs
    setRecordings((prev) => {
      Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
      return {};
    });
  }, [surah?.nomor]);

  // Smoothly scroll page container to top whenever page turns (unless a specific ayat jump handles it)
  useEffect(() => {
    if (targetAyatJump !== null) return;
    lastAutoScrollKeyRef.current = '';
    const raf = window.requestAnimationFrame(() => {
      spreadContainerRef.current
        ?.querySelectorAll<HTMLElement>('[data-mushaf-page-scroll="true"]')
        .forEach((sc) => {
          if (sc.scrollTop > 4) {
            sc.scrollTo({ top: 0, behavior: 'smooth' });
          }
        });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [clampedPageIndex, targetAyatJump]);

  useEffect(() => {
    return () => {
      if (autoScrollTimerRef.current !== null) {
        window.clearTimeout(autoScrollTimerRef.current);
        autoScrollTimerRef.current = null;
      }
    };
  }, []);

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
  const scrollRecitedTargetIntoView = useCallback(
    (targetEl: HTMLElement | null, key: string, force = false) => {
      if (!targetEl) return;
      const nowWall = performance.now();
      if (!force) {
        if (nowWall < userScrollPauseUntilRef.current) return;
        if (lastAutoScrollKeyRef.current === key) return;
        if (nowWall - lastAutoScrollAtRef.current < 180) return;
      }
      const scroller = targetEl.closest('[data-mushaf-page-scroll="true"]') as HTMLElement | null;
      if (!scroller || scroller.scrollHeight <= scroller.clientHeight + 4) {
        lastAutoScrollKeyRef.current = key;
        return;
      }

      const scrollerRect = scroller.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const relTop = targetRect.top - scrollerRect.top;
      const relBottom = targetRect.bottom - scrollerRect.top;
      const viewH = scroller.clientHeight;

      // Comfortable reading band: keep the active word/letter in upper-middle area
      // so upcoming Arabic lines below stay clearly visible.
      const padTop = Math.min(84, viewH * 0.2);
      const padBottom = Math.min(130, viewH * 0.34);
      const isOutOfComfortZone = relTop < padTop || relBottom > viewH - padBottom;

      if (force || isOutOfComfortZone) {
        const anchorY = Math.min(120, viewH * 0.32);
        const maxScroll = Math.max(0, scroller.scrollHeight - viewH);
        const desiredTop = Math.max(0, Math.min(maxScroll, scroller.scrollTop + relTop - anchorY));
        if (Math.abs(desiredTop - scroller.scrollTop) > 10) {
          scroller.scrollTo({ top: desiredTop, behavior: 'smooth' });
        }
      }
      lastAutoScrollKeyRef.current = key;
      lastAutoScrollAtRef.current = nowWall;
    },
    []
  );

  const scheduleScrollToAyat = useCallback(
    (ayatNo: number, delayMs = 95) => {
      if (autoScrollTimerRef.current !== null) {
        window.clearTimeout(autoScrollTimerRef.current);
      }
      autoScrollTimerRef.current = window.setTimeout(() => {
        autoScrollTimerRef.current = null;
        if (performance.now() < userScrollPauseUntilRef.current) return;
        const root = spreadContainerRef.current;
        if (!root) return;
        const card = root.querySelector<HTMLElement>(`[data-ayat-card="${ayatNo}"]`);
        if (!card) return;
        const activeTarget =
          card.querySelector<HTMLElement>('.q-char.char-active') ||
          card.querySelector<HTMLElement>('.q-word.word-active') ||
          card;
        scrollRecitedTargetIntoView(activeTarget, `ayat-${ayatNo}`, true);
      }, delayMs);
    },
    [scrollRecitedTargetIntoView]
  );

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
      sampleAudioAntiCheat(audio, true);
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
        sampleAudioAntiCheat(audio, true);
        if (lp.maxRepeats === 0 || lp.currentCount + 1 < lp.maxRepeats) {
          setLoopConfig((prev) => ({ ...prev, currentCount: prev.currentCount + 1 }));
          acExpectedJumpRef.current = true;
          lastAutoScrollKeyRef.current = '';
          userScrollPauseUntilRef.current = 0;
          audio.currentTime = Math.max(0, startTiming.timestampFrom / 1000);
          scheduleScrollToAyat(lp.from, 110);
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

    // Anti-cheat verified listening & murottal tracking
    sampleAudioAntiCheat(audio, false);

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
              lastAutoScrollKeyRef.current = '';
              scheduleScrollToAyat(found.ayatNo, 140);
            } else {
              scheduleScrollToAyat(found.ayatNo, 40);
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
            // Smoothly auto-scroll to keep the currently recited letter/word visible
            const activeFollowEl =
              card.querySelector<HTMLElement>('.q-char.char-active') ||
              card.querySelector<HTMLElement>('.q-word.word-active');
            if (activeFollowEl && activePos !== null) {
              const rect = activeFollowEl.getBoundingClientRect();
              const lineBucket = Math.round(rect.top / 16);
              scrollRecitedTargetIntoView(
                activeFollowEl,
                `w-${found.ayatNo}-${activePos}-${lineBucket}`,
                false
              );
            }
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(updateTartilFrame);
  }, [clearTartilDomHighlights, onToast, sampleAudioAntiCheat, scheduleScrollToAyat, scrollRecitedTargetIntoView]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const audio = audioRef.current;
    if (audio && acLastWallMsRef.current > 0) {
      sampleAudioAntiCheat(audio, false);
    }
    acLastWallMsRef.current = 0;
    acLastAudioSecRef.current = -1;
    lastStatTickRef.current = 0;
  }, [sampleAudioAntiCheat]);

  useEffect(() => {
    return () => {
      stopRaf();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      if (fallbackAudioRef.current) {
        fallbackAudioRef.current.pause();
        fallbackAudioRef.current.removeAttribute('src');
        fallbackAudioRef.current.load();
      }
      registerMushafLiveAudio(null);
    };
  }, [stopRaf]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !chapterAudio?.audioUrl) {
      onToast('Audio murottal belum siap untuk surat ini');
      return;
    }
    wordStopMsRef.current = null;
    if (fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
      fallbackAudioRef.current.pause();
    }
    if (audio.paused) {
      setHasActivatedAudio(true);
      setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => onToast('Gagal memutar audio murottal'));
    } else {
      audio.pause();
    }
  };

  const stopAndDismiss = () => {
    wordStopMsRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.pause();
      fallbackAudioRef.current.currentTime = 0;
    }
    if (myAudioRef.current) {
      myAudioRef.current.pause();
      myAudioRef.current.currentTime = 0;
    }
    stopRaf();
    clearTartilDomHighlights();
    setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
    setLoopConfig((prev) => ({ ...prev, active: false, currentCount: 0 }));
    setIsPlaying(false);
    setIsBuffering(false);
    setHasActivatedAudio(false);
    setCurrentTime(0);
  };

  const handleExternalSeek = (timeSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const clamped = dur > 0 ? Math.max(0, Math.min(dur, timeSec)) : Math.max(0, timeSec);
    if (!audio.paused && clamped > audio.currentTime + 0.5) {
      registerForwardSeek(clamped - audio.currentTime);
    } else {
      acExpectedJumpRef.current = true;
    }
    audio.currentTime = clamped;
    acLastAudioSecRef.current = clamped;
    acTickAudioStartRef.current = clamped;
    setCurrentTime(clamped);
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
        if (!fallbackAudioRef.current) fallbackAudioRef.current = new Audio();
        fallbackAudioRef.current.pause();
        fallbackAudioRef.current.src = fallbackUrl;
        fallbackAudioRef.current.volume = clampedVolume;
        announceAudioPlay('mushaf');
        fallbackAudioRef.current.play().catch(() => {});
        setActiveAyatNo(ayat.nomorAyat);
        onToast(`Memutar Ayat ${ayat.nomorAyat}`);
      } else {
        onToast('Timestamp audio ayat ini belum tersedia');
      }
      return;
    }
    wordStopMsRef.current = null;
    if (fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
      fallbackAudioRef.current.pause();
    }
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
    const targetSec = Math.max(0, seg.start / 1000);
    if (!audio.paused && targetSec > audio.currentTime + 0.5) {
      registerForwardSeek(targetSec - audio.currentTime);
    }
    acAyatHeardMsRef.current = 0;
    acCurrentAyatRef.current = null;
    wordStopMsRef.current = seg.end + 40;
    audio.currentTime = targetSec;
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
      acAyatHeardMsRef.current = 0;
      acCurrentAyatRef.current = null;
      if (dir === 1 && !audio.paused) {
        acSeekBlockUntilRef.current = Date.now() + 1200;
        reportCheat(
          'seek',
          'Loncat ayat terdeteksi — ayat yang dilewati tidak dihitung untuk quest',
          8000
        );
      } else {
        acExpectedJumpRef.current = true;
      }
      audio.currentTime = Math.max(0, timing.timestampFrom / 1000);
      acLastAudioSecRef.current = audio.currentTime;
      acTickAudioStartRef.current = audio.currentTime;
      goToAyat(next);
      if (audio.paused) {
        audio.play().catch(() => {});
      }
    }
  };

  // External mini-player transport signal refs & handlers
  const lastExtToggleRef = useRef(externalToggleSignal);
  const lastExtStopRef = useRef(externalStopSignal);
  const lastExtPrevRef = useRef(externalPrevSignal);
  const lastExtNextRef = useRef(externalNextSignal);
  const lastExtSeekIdRef = useRef(externalSeekRequest?.id ?? 0);
  const onPlayerStateChangeRef = useRef(onPlayerStateChange);
  onPlayerStateChangeRef.current = onPlayerStateChange;

  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;
  const stopAndDismissRef = useRef(stopAndDismiss);
  stopAndDismissRef.current = stopAndDismiss;
  const stepAyatAudioRef = useRef(stepAyatAudio);
  stepAyatAudioRef.current = stepAyatAudio;
  const handleExternalSeekRef = useRef(handleExternalSeek);
  handleExternalSeekRef.current = handleExternalSeek;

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
      stepAyatAudioRef.current(-1);
    }
  }, [externalPrevSignal]);

  useEffect(() => {
    if (externalNextSignal !== lastExtNextRef.current) {
      lastExtNextRef.current = externalNextSignal;
      stepAyatAudioRef.current(1);
    }
  }, [externalNextSignal]);

  useEffect(() => {
    if (externalSeekRequest && externalSeekRequest.id !== lastExtSeekIdRef.current) {
      lastExtSeekIdRef.current = externalSeekRequest.id;
      handleExternalSeekRef.current(externalSeekRequest.time);
    }
  }, [externalSeekRequest]);

  const spectrumQariId = qariId === '7' ? '05' : qariId === '3' ? '03' : '';
  const qariDisplayName = useMemo(
    () => QARI_OPTIONS.find((opt) => opt.id === qariId)?.name || 'Qari Murottal',
    [qariId]
  );

  // Publish live Murottal mini-player state to App shell
  useEffect(() => {
    if (!onPlayerStateChangeRef.current) return;
    const surahNum = surah?.nomor || 1;
    const ayatNum = activeAyatNo || 1;
    onPlayerStateChangeRef.current({
      active: hasActivatedAudio || isPlaying || isBuffering,
      isPlaying,
      isBuffering,
      title: surah?.namaLatin || 'Murottal Al-Qur\'an',
      subtitle: `${qariDisplayName} • Ayat ${ayatNum}`,
      surahNumber: surahNum,
      ayatNumber: ayatNum,
      currentTime,
      duration,
    });
  }, [
    hasActivatedAudio,
    isPlaying,
    isBuffering,
    surah,
    activeAyatNo,
    qariDisplayName,
    currentTime,
    duration,
  ]);

  // Prefetch decoded spectrum for Al-Afasy/As-Sudais while playing Murottal
  useEffect(() => {
    if (!spectrumQariId || !surah || (!hasActivatedAudio && !isPlaying)) return;
    ensureAyatSpectrum(spectrumQariId, surah.nomor, activeAyatNo || 1);
  }, [spectrumQariId, surah, activeAyatNo, hasActivatedAudio, isPlaying]);

  // Register live audio snapshot for the Murottal mini-player equalizer
  useEffect(() => {
    registerMushafLiveAudio({
      isPlaying,
      isBuffering,
      qari: spectrumQariId,
      surah: surah?.nomor || 1,
      ayat: activeAyatNo || 1,
      volume: clampedVolume,
      getRelativeTimeSec: () => {
        const audio = audioRef.current;
        if (!audio) return 0;
        const ayatNum = activeAyatNoRef.current || 1;
        const timing = chapterAudioRef.current?.timings?.[ayatNum];
        if (timing) {
          return Math.max(0, audio.currentTime - timing.timestampFrom / 1000);
        }
        return audio.currentTime;
      },
      getAyatDurationSec: () => {
        const ayatNum = activeAyatNoRef.current || 1;
        const timing = chapterAudioRef.current?.timings?.[ayatNum];
        if (timing && timing.timestampTo > timing.timestampFrom) {
          return Math.max(0.2, (timing.timestampTo - timing.timestampFrom) / 1000);
        }
        return Math.max(0.2, audioRef.current?.duration || 1);
      },
      getTiming: () => {
        const ayatNum = activeAyatNoRef.current || 1;
        return chapterAudioRef.current?.timings?.[ayatNum] || null;
      },
    });
  }, [isPlaying, isBuffering, spectrumQariId, surah?.nomor, activeAyatNo, clampedVolume]);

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
    myAudioRef.current.volume = clampedVolume;
    myAudioRef.current.src = url;
    announceAudioPlay('mushaf');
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
    // Run Tajwid matching across the intact word so multi-letter rules
    // (Ikhfa, Idgham, Iqlab, etc.) match accurately and Arabic cursive ligatures never break.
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
      <div
        className={`flex flex-col h-full min-h-0 overflow-hidden bg-[var(--paper-frame)] ${
          isFullscreen
            ? 'rounded-xl border border-[var(--border-subtle)]/70 p-2.5 sm:p-4'
            : 'rounded-2xl border border-[var(--border-subtle)] p-3 sm:p-4'
        }`}
      >
        {/* Page Header */}
        <div
          className={`shrink-0 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] text-[11px] font-bold text-[var(--primary-ink)] ${
            isFullscreen ? 'pb-1.5 mb-1.5' : 'pb-2 mb-2'
          }`}
        >
          <span className="truncate">{surah.namaLatin}</span>
          <span className="shrink-0 text-[var(--ink-muted)] tabular-nums">
            Juz {juzNo} &bull; Hal {madinahPage || pageNum}
          </span>
        </div>

        {/* Page Body */}
        <div
          data-mushaf-page-scroll="true"
          onWheel={() => {
            userScrollPauseUntilRef.current = performance.now() + 2600;
          }}
          onTouchMove={() => {
            userScrollPauseUntilRef.current = performance.now() + 2600;
          }}
          className="flex-1 overflow-y-auto pr-1 space-y-2 min-h-0"
        >
          {pageNum === 1 && (
            <>
              <div
                className="hero-pattern rounded-2xl px-4 py-3.5 text-center text-white mb-2 border border-[#1d5e4c]"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <h2 className="font-amiri text-[22px] sm:text-[24px] font-bold leading-snug tracking-tight text-goldLight">
                  {surah.nama} &bull; {surah.namaLatin}
                </h2>
                <p className="text-[11px] font-semibold text-emerald-100/90 mt-0.5">
                  {surah.arti} &bull; {surah.tempatTurun} &bull; {surah.jumlahAyat} Ayat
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
                {!isFullscreen && myRecUrl && (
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
                {!isFullscreen && (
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
                  <button
                    type="button"
                    onClick={() => setShareAyatTarget(ayat)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--gold)] hover:bg-[var(--gold-soft)] cursor-pointer transition-colors"
                    title="Bagikan ayat"
                    aria-label={`Bagikan ayat ${ayat.nomorAyat}`}
                  >
                    <Share2 className="w-3 h-3" />
                  </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {/* Page Footer */}
        {!isFullscreen && (
          <div className="shrink-0 pt-2 mt-1 border-t border-[var(--border-subtle)] text-center text-[11px] font-extrabold text-[var(--ink-muted)] tabular-nums">
            Hal {pageNum} / {totalPages}
          </div>
        )}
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

  const ThemeIcon =
    themeMode === 'theme-night'
      ? Moon
      : themeMode === 'theme-sepia'
        ? Sunset
        : Sun;
  const activeThemeLabel =
    themeMode === 'theme-night'
      ? 'Malam'
      : themeMode === 'theme-sepia'
        ? 'Sepia'
        : themeMode === 'theme-liquid'
          ? 'Ocean'
          : themeMode === 'theme-blush'
            ? 'Blush'
            : themeMode === 'theme-sage'
              ? 'Sage'
              : 'Glass';

  return (
    <div className={visible ? 'flex flex-col h-full min-h-0 overflow-hidden' : 'hidden'}>
      {/* Hidden native audio element */}
      <audio
        ref={audioRef}
        preload="metadata"
        muted={clampedVolume === 0}
        onPlay={() => {
          announceAudioPlay('mushaf');
          if (audioRef.current) {
            audioRef.current.volume = clampedVolume;
            acLastAudioSecRef.current = audioRef.current.currentTime;
            acTickAudioStartRef.current = audioRef.current.currentTime;
          }
          acLastWallMsRef.current = Date.now();
          lastStatTickRef.current = Date.now();
          setHasActivatedAudio(true);
          setIsPlaying(true);
          stopRaf();
          acLastWallMsRef.current = Date.now();
          if (audioRef.current) {
            acLastAudioSecRef.current = audioRef.current.currentTime;
            acTickAudioStartRef.current = audioRef.current.currentTime;
          }
          rafRef.current = requestAnimationFrame(updateTartilFrame);
        }}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
          setHasActivatedAudio(true);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onError={() => {
          setIsBuffering(false);
          setIsPlaying(false);
        }}
        onPause={() => {
          setIsBuffering(false);
          setIsPlaying(false);
          stopRaf();
        }}
        onSeeking={(e) => {
          const el = e.currentTarget;
          const prevSec = acLastAudioSecRef.current;
          const nextSec = el.currentTime;
          if (prevSec >= 0 && nextSec > prevSec + 0.4 && !acExpectedJumpRef.current) {
            const flagged = registerForwardSeek(nextSec - prevSec);
            if (!flagged) {
              acAyatHeardMsRef.current = 0;
              acCurrentAyatRef.current = null;
            }
          } else {
            acAyatHeardMsRef.current = 0;
            acCurrentAyatRef.current = null;
          }
          acLastAudioSecRef.current = nextSec;
          acTickAudioStartRef.current = nextSec;
          acLastWallMsRef.current = Date.now();
          lastStatTickRef.current = Date.now();
          acExpectedJumpRef.current = false;
        }}
        onRateChange={(e) => {
          const rate = e.currentTarget.playbackRate || 1;
          if (rate > MAX_QUEST_PLAYBACK_RATE + 0.01 && !e.currentTarget.paused) {
            reportCheat(
              'speed',
              'Kecepatan di atas 1.25x terdeteksi — tidak dihitung untuk quest',
              12000
            );
          } else if (rate <= MAX_QUEST_PLAYBACK_RATE + 0.01 && acNoticeRef.current === 'speed') {
            setAcNoticeSafe(null);
          }
        }}
        onVolumeChange={(e) => {
          const el = e.currentTarget;
          if ((el.muted || el.volume <= 0.05) && !el.paused) {
            reportCheat(
              'muted',
              'Audio dibisukan — progres quest dijeda agar tetap jujur',
              12000
            );
          } else if (!el.muted && el.volume > 0.05 && acNoticeRef.current === 'muted') {
            setAcNoticeSafe(null);
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.target as HTMLAudioElement;
          setCurrentTime(el.currentTime);
        }}
        onLoadedMetadata={(e) => {
          setDuration((e.target as HTMLAudioElement).duration || 0);
        }}
        onEnded={() => {
          if (audioRef.current) {
            sampleAudioAntiCheat(audioRef.current, true);
          }
          setIsBuffering(false);
          setIsPlaying(false);
          stopRaf();
          clearTartilDomHighlights();
          if (singlePlayAyat.active) {
            setSinglePlayAyat({ active: false, ayatNo: null, stopAtMs: 0 });
            return;
          }
          if (autoNextSurah && surah && surah.nomor < 114) {
            onLoadSurah(surah.nomor + 1, 1, true);
          } else {
            // Finished at the bottom of the surah — smoothly return to page 1 & top
            lastAutoScrollKeyRef.current = '';
            userScrollPauseUntilRef.current = 0;
            setActiveAyatNo(null);
            setPageIndex(0);
            window.setTimeout(() => {
              spreadContainerRef.current
                ?.querySelectorAll<HTMLElement>('[data-mushaf-page-scroll="true"]')
                .forEach((sc) => sc.scrollTo({ top: 0, behavior: 'smooth' }));
            }, 90);
          }
        }}
      />

      {/* Slim Floating Mode Fokus Toolbar */}
      {isFullscreen && (
        <>
          {acNotice && (
            <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-1.5 rounded-full bg-amber-950/90 border border-amber-400/50 px-3 py-1 text-[10.5px] font-bold text-amber-200 shadow-xl backdrop-blur-md max-w-[92vw]">
              <Shield className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {acNotice === 'muted'
                  ? 'Audio dibisukan — progres quest dijeda'
                  : acNotice === 'speed'
                    ? 'Kecepatan > 1.25x tidak dihitung untuk quest'
                    : 'Loncatan audio terdeteksi — ayat dilewati tidak dihitung'}
              </span>
            </div>
          )}
          <div
            role="toolbar"
            aria-label="Kontrol Mode Fokus"
            className="fixed top-2.5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-1 rounded-full bg-[#06211f]/90 border border-goldAccent/40 px-2 py-1 text-white shadow-2xl backdrop-blur-md max-w-[96vw]"
          >
          <span className="text-[11px] font-bold text-goldLight truncate max-w-[95px] sm:max-w-[170px] pl-1.5 pr-0.5">
            {surah ? `${surah.nomor}. ${surah.namaLatin}` : "Al-Qur'an"}
          </span>
          <span className="w-px h-4 bg-white/15 shrink-0" />
          <button
            type="button"
            disabled={!canPrevPage}
            onClick={() => setPageIndex((p) => Math.max(0, p - stepSize))}
            aria-label="Halaman sebelumnya"
            title="Halaman sebelumnya"
            className="w-7 h-7 rounded-full hover:bg-white/15 text-white flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0 transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10.5px] font-bold text-emerald-100/90 tabular-nums px-0.5 shrink-0">
            {clampedPageIndex + 1}/{Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            disabled={!canNextPage}
            onClick={() => setPageIndex((p) => p + stepSize)}
            aria-label="Halaman berikutnya"
            title="Halaman berikutnya"
            className="w-7 h-7 rounded-full hover:bg-white/15 text-white flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0 transition"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-white/15 shrink-0" />
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Jeda murottal' : 'Putar murottal'}
            className="w-7 h-7 rounded-full bg-teal-500/25 hover:bg-teal-500/40 text-teal-200 flex items-center justify-center cursor-pointer shrink-0 transition"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onCycleFont}
            title="Ubah ukuran font Arab"
            className="px-2 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white cursor-pointer shrink-0 transition"
          >
            {FONT_LABELS[fontLevel]}
          </button>
          <button
            type="button"
            onClick={toggleFocusMode}
            aria-pressed={isFullscreen}
            title="Keluar Mode Fokus (Esc)"
            className="inline-flex items-center gap-1 rounded-full bg-goldAccent/25 hover:bg-goldAccent/40 border border-goldAccent/45 px-2.5 h-7 text-[11px] font-bold text-goldLight cursor-pointer shrink-0 transition whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Keluar Fokus</span>
          </button>
        </div>
        </>
      )}

      {/* Compact Single Top Header Bar */}
      {!isFullscreen && (
        <header className="shrink-0 bg-[var(--surface-strong)] border-b border-[var(--border-subtle)] px-3 sm:px-4 py-2 z-30">
          <div className="max-w-[1280px] mx-auto flex items-center justify-between gap-2">
            {/* Surah Selector */}
            <button
              type="button"
              onClick={onOpenSurahModal}
              className="flex-1 sm:flex-initial min-w-0 inline-flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--primary)] px-3 py-1.5 text-left transition cursor-pointer sm:min-w-[210px]"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-emeraldDeep text-goldLight flex items-center justify-center shrink-0">
                  <BookOpen className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-extrabold text-[var(--primary-ink)] truncate leading-tight">
                    {surah ? `${surah.nomor}. ${surah.namaLatin}` : '1. Al-Fatihah'}
                  </span>
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] truncate tabular-nums">
                    Juz {activeJuz} &bull; Hal {activeMadinahPage || clampedPageIndex + 1}
                    {surah ? ` • ${surah.jumlahAyat} Ayat` : ''}
                  </span>
                </span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)]" />
            </button>

            {/* Right Action Icons */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Desktop quick toggles */}
              <div className="hidden lg:flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={onToggleTajwid}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition cursor-pointer ${
                    tajwidOn
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Tajwid
                </button>
                <button
                  type="button"
                  onClick={onToggleTartilSync}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition cursor-pointer ${
                    tartilSyncMode
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Tartil
                </button>
                <button
                  type="button"
                  onClick={onCycleTrans}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition cursor-pointer ${
                    transMode !== 'trans-none'
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  {TRANS_LABELS[transMode]}
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenSearchModal}
                className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)] flex items-center justify-center cursor-pointer transition"
                aria-label="Cari di Al-Qur'an"
                title="Cari di Al-Qur'an"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenBookmarksModal}
                className="relative w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)] flex items-center justify-center cursor-pointer transition"
                aria-label="Penanda Ayat"
                title="Penanda & Target Khatam"
              >
                <Bookmark className="w-4 h-4" />
                {bookmarks.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-goldAccent text-emeraldDark text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                    {bookmarks.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={toggleFocusMode}
                aria-pressed={isFullscreen}
                aria-label="Aktifkan Mode Fokus"
                title="Mode Fokus — sembunyikan navigasi & tombol samping"
                className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border text-[11.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                  isFullscreen
                    ? 'bg-emeraldDeep text-goldLight border-emeraldDeep'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)]'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Mode Fokus</span>
              </button>

              <button
                type="button"
                onClick={() => setShowToolsDrawer((v) => !v)}
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border text-[11.5px] font-bold transition cursor-pointer ${
                  showToolsDrawer
                    ? 'bg-emeraldDeep text-white border-emeraldDeep'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)]'
                }`}
                aria-expanded={showToolsDrawer}
                aria-label="Opsi Bacaan"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Opsi</span>
              </button>
            </div>
          </div>

          {/* Active loop or inline search indicator (only when active and drawer closed) */}
          {!showToolsDrawer && (loopConfig.active || inlineQuery.trim().length >= 2) && (
            <div className="max-w-[1280px] mx-auto mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              {loopConfig.active && (
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/12 border border-emerald-600/30 px-2.5 py-1 font-bold text-[var(--primary-ink)]">
                  <Repeat className="w-3 h-3" />
                  <span>
                    Muraja&apos;ah {loopConfig.from}–{loopConfig.to} (
                    {loopConfig.maxRepeats === 0
                      ? '∞'
                      : `${loopConfig.currentCount + 1}/${loopConfig.maxRepeats}x`}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={toggleLoopMurajaah}
                    className="ml-1 rounded bg-rose-600 text-white px-1.5 py-0.5 text-[10px] cursor-pointer"
                  >
                    Stop
                  </button>
                </div>
              )}
              {inlineQuery.trim().length >= 2 && (
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 font-bold text-[var(--ink)]">
                  <span>
                    &ldquo;{inlineQuery}&rdquo;: {inlineMatches.length} hasil
                  </span>
                  {inlineMatches.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => stepInlineMatch(-1)}
                        className="p-0.5 rounded bg-emeraldDeep text-white cursor-pointer"
                        aria-label="Sebelumnya"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepInlineMatch(1)}
                        className="p-0.5 rounded bg-emeraldDeep text-white cursor-pointer"
                        aria-label="Berikutnya"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setInlineQuery('')}
                    className="ml-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label="Hapus pencarian"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Collapsible Opsi & Fitur Drawer */}
          {showToolsDrawer && (
            <div className="max-w-[1280px] mx-auto mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5 animate-modal-rise">
              {/* Row A: Jump Ayat + Inline Search */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5">
                  <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                  <input
                    type="text"
                    value={inlineQuery}
                    onChange={(e) => {
                      setInlineQuery(e.target.value);
                      setInlineMatchIdx(0);
                    }}
                    placeholder="Cari arti / latin dalam surat ini..."
                    className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                  />
                  {inlineQuery && (
                    <button
                      type="button"
                      onClick={() => setInlineQuery('')}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      aria-label="Hapus"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {inlineQuery.trim().length >= 2 && inlineMatches.length > 0 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10.5px] font-bold text-[var(--primary-ink)] tabular-nums">
                        {inlineMatchIdx + 1}/{inlineMatches.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepInlineMatch(-1)}
                        className="p-0.5 rounded bg-emeraldDeep text-white cursor-pointer"
                        aria-label="Sebelumnya"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepInlineMatch(1)}
                        className="p-0.5 rounded bg-emeraldDeep text-white cursor-pointer"
                        aria-label="Berikutnya"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                {surah && (
                  <form
                    onSubmit={handleJumpSubmit}
                    className="shrink-0 inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] pl-3 pr-1 py-1 gap-1.5"
                  >
                    <input
                      type="number"
                      min={1}
                      max={surah.jumlahAyat}
                      value={jumpInput}
                      onChange={(e) => setJumpInput(e.target.value)}
                      placeholder="Lompat ayat..."
                      className="w-[92px] bg-transparent text-xs font-bold text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)] tabular-nums"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-emeraldDeep hover:bg-emeraldDark text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      Go
                    </button>
                  </form>
                )}
              </div>

              {/* Row B: Reading Toggles */}
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleTartilSync}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                    tartilSyncMode
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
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
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                    hifzMode
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Hafalan
                </button>
                <button
                  type="button"
                  onClick={onToggleTajwid}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                    tajwidOn
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  Tajwid
                </button>
                <button
                  type="button"
                  onClick={onCycleTrans}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                    transMode !== 'trans-none'
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  {TRANS_LABELS[transMode]}
                </button>
                <button
                  type="button"
                  onClick={onCycleTheme}
                  className="inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] cursor-pointer"
                >
                  <ThemeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeThemeLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={onCycleFont}
                  className="rounded-lg px-2 py-1.5 text-[11px] font-extrabold border bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] cursor-pointer"
                >
                  Huruf {FONT_LABELS[fontLevel]}
                </button>
                <button
                  type="button"
                  onClick={toggleFocusMode}
                  aria-pressed={isFullscreen}
                  className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                    isFullscreen
                      ? 'bg-emeraldDeep text-goldLight border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
                  }`}
                >
                  <EyeOff className="w-3 h-3 shrink-0" />
                  <span>Mode Fokus</span>
                </button>
              </div>

              {/* Row C: Streak + Muraja'ah */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-soft)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--primary-ink)] tabular-nums">
                  Streak {khatam.streak || 1} Hari &bull; {khatam.todayCount}/{khatam.dailyTarget}
                </span>

                {surah && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] pl-2.5 pr-1 py-1 text-[10.5px] font-bold">
                    <Repeat className="w-3 h-3 text-[var(--primary-ink)] shrink-0" />
                    <span className="text-[var(--ink-muted)]">Ulang:</span>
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
                      className="w-9 rounded border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-0.5 text-center text-[var(--ink)] tabular-nums outline-none"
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
                      className="w-9 rounded border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-0.5 text-center text-[var(--ink)] tabular-nums outline-none"
                    />
                    <select
                      value={loopConfig.maxRepeats}
                      onChange={(e) =>
                        setLoopConfig((p) => ({
                          ...p,
                          maxRepeats: Number(e.target.value),
                        }))
                      }
                      className="rounded border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-1 py-0.5 text-[var(--ink)] outline-none cursor-pointer"
                    >
                      <option value={3}>3x</option>
                      <option value={5}>5x</option>
                      <option value={10}>10x</option>
                      <option value={0}>∞</option>
                    </select>
                    <button
                      type="button"
                      onClick={toggleLoopMurajaah}
                      className={`rounded-md px-2.5 py-0.5 text-white cursor-pointer ${
                        loopConfig.active ? 'bg-rose-600' : 'bg-[#0d7c49]'
                      }`}
                    >
                      {loopConfig.active ? 'Stop' : 'Mulai'}
                    </button>
                  </div>
                )}
              </div>

              {/* Row D: Tajwid Color Legend */}
              {tajwidOn && (
                <div className="flex items-center flex-wrap gap-x-3 gap-y-1 pt-1 text-[10.5px] font-bold text-[var(--ink-muted)]">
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
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--ink)]"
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
            </div>
          )}
        </header>
      )}

      {/* Lanjut Baca Terakhir Resume Banner */}
      {!isFullscreen && lastRead && surah && lastRead.surahNo !== surah.nomor && (
        <div className="shrink-0 px-3 sm:px-4 pt-2 z-20">
          <div className="la-resume-bar max-w-[1280px] mx-auto rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2.5 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-amber-400/20 la-amber-text flex items-center justify-center shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
              </span>
              <p className="text-[11.5px] sm:text-xs font-semibold text-[var(--ink)] truncate">
                Terakhir dibaca:{' '}
                <strong className="la-amber-text">
                  {lastRead.surahName} : Ayat {lastRead.ayatNo}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLoadSurah(lastRead.surahNo, lastRead.ayatNo, false)}
              className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-amber-950 px-3 py-1 text-[11px] font-extrabold cursor-pointer transition"
            >
              Lanjutkan
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Main Open Mushaf Stage */}
      <div
        ref={spreadContainerRef}
        className={`flex-1 min-h-0 flex items-center justify-center overflow-hidden relative ${
          isFullscreen ? 'pt-12 pb-1.5 px-1 sm:px-3' : 'p-2 sm:p-3'
        } ${
          tajwidOn ? 'tajwid-on' : ''
        } ${tartilSyncMode ? 'tartil-sync-on' : ''}`}
      >
        <div
          className={`w-full h-full border border-white/90 dark:border-slate-700/60 bg-[var(--surface)] relative overflow-hidden ${
            isFullscreen
              ? 'max-w-[1520px] rounded-xl sm:rounded-2xl p-1 sm:p-1.5'
              : 'max-w-[1280px] rounded-[22px] p-2 sm:p-2.5'
          }`}
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-[var(--ink-muted)]">
              <div className="w-9 h-9 rounded-full border-3 border-[var(--primary-soft)] border-t-[var(--primary)] animate-spin" />
              <p className="text-[13px] font-semibold">{loadingText || 'Memuat surat...'}</p>
            </div>
          ) : (
            <div
              className={`h-full grid bg-[var(--paper-bg)] relative overflow-hidden ${
                isFullscreen
                  ? 'gap-1.5 sm:gap-2 rounded-xl p-1 sm:p-1.5'
                  : 'gap-2 sm:gap-3 rounded-2xl p-1.5 sm:p-2'
              } ${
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

      {/* Slim Bottom Audio Player + Pagination Dock */}
      {!isFullscreen && (
        <div className="shrink-0 bg-[var(--surface-strong)] border-t border-[var(--border-subtle)] px-3 sm:px-4 pt-1.5 pb-2 z-30 space-y-1.5">
        <div className="max-w-[1280px] mx-auto flex flex-col gap-1.5">
          {acNotice && (
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-500/12 border border-amber-500/30 px-2.5 py-1 text-[10.5px] font-bold text-amber-800 dark:text-amber-200">
              <Shield className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {acNotice === 'muted'
                  ? 'Audio dibisukan — progres quest dijeda'
                  : acNotice === 'speed'
                    ? 'Kecepatan > 1.25x tidak dihitung untuk quest'
                    : 'Loncatan audio terdeteksi — ayat dilewati tidak dihitung'}
              </span>
            </div>
          )}
          {/* Thin Seek Bar Row */}
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] font-bold text-[var(--ink-muted)] tabular-nums shrink-0">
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
                const prev = audioRef.current?.currentTime ?? currentTime;
                setCurrentTime(val);
                if (audioRef.current) {
                  if (val > prev + 0.4) {
                    const flagged = registerForwardSeek(val - prev);
                    if (!flagged) {
                      acAyatHeardMsRef.current = 0;
                      acCurrentAyatRef.current = null;
                      acExpectedJumpRef.current = true;
                    }
                  } else {
                    acExpectedJumpRef.current = true;
                  }
                  audioRef.current.currentTime = val;
                }
              }}
              className="lentera-range flex-1 min-w-[48px] h-1 cursor-pointer"
              aria-label="Posisi audio murottal"
            />
            <span className="text-[10.5px] font-bold text-[var(--ink-muted)] tabular-nums shrink-0">
              {fmtTime(duration)}
            </span>
            {surah && ((verifiedAyatNumbers?.length || 0) > 0 || isPlaying) && (
              <span
                title="Jumlah ayat yang selesai disimak hari ini"
                className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-bold tabular-nums shrink-0 px-1.5 py-0.5 rounded-md border ${
                  (verifiedAyatNumbers?.length || 0) >= surah.jumlahAyat
                    ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                <ShieldCheck className="w-3 h-3 shrink-0" />
                {verifiedAyatNumbers?.length || 0}/{surah.jumlahAyat}
              </span>
            )}
          </div>

          {/* Controls Row */}
          <div className="flex items-center justify-between gap-2">
            {/* Desktop Prev */}
            <button
              type="button"
              disabled={!canPrevPage}
              onClick={() => setPageIndex((p) => Math.max(0, p - stepSize))}
              className="hidden lg:inline-flex items-center gap-1 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-2 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 transition"
            >
              <ChevronLeft className="w-4 h-4" />
              Sebelumnya
            </button>

            {/* Center Audio Transport */}
            <div className="flex-1 min-w-0 flex items-center justify-between lg:justify-center gap-2">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepAyatAudio(-1)}
                  className="w-8 h-8 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] flex items-center justify-center text-[var(--primary-ink)] hover:border-[var(--primary)] cursor-pointer"
                  title="Ayat sebelumnya"
                >
                  <SkipBack className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-9 h-9 rounded-full bg-emeraldDeep hover:bg-emeraldDark text-goldLight flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition"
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
                  className="w-8 h-8 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] flex items-center justify-center text-[var(--primary-ink)] hover:border-[var(--primary)] cursor-pointer"
                  title="Ayat berikutnya"
                >
                  <SkipForward className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>

              <select
                value={qariId}
                onChange={(e) => onChangeQari(e.target.value)}
                aria-label="Pilih Qari"
                className="flex-1 lg:flex-initial min-w-0 max-w-[165px] rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] px-2.5 py-1.5 text-[11px] font-bold outline-none cursor-pointer truncate"
              >
                {QARI_OPTIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleAutoNext}
                  className={`hidden sm:inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold border cursor-pointer whitespace-nowrap transition ${
                    autoNextSurah
                      ? 'bg-[#0d7c49] border-[#0d7c49] text-white'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                  title="Putar surat berikutnya otomatis"
                >
                  <SkipForward className="w-3 h-3" />
                  {autoNextSurah ? 'Lanjut' : '1 Surat'}
                </button>
                <button
                  type="button"
                  onClick={onCycleSpeed}
                  className="rounded-xl px-2 py-1.5 text-[11px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--primary-ink)] cursor-pointer tabular-nums"
                  title={`Kecepatan (${SPEED_RATES.join('x / ')}x)`}
                >
                  {speedRate}x
                </button>
                <VolumeControl
                  volume={clampedVolume}
                  onChangeVolume={(next) => {
                    onChangeVolume(next);
                    if (audioRef.current) audioRef.current.volume = next;
                    if (myAudioRef.current) myAudioRef.current.volume = next;
                  }}
                  compactOnMobile
                />
              </div>
            </div>

            {/* Desktop Next */}
            <button
              type="button"
              disabled={!canNextPage}
              onClick={() => setPageIndex((p) => p + stepSize)}
              className="hidden lg:inline-flex items-center gap-1 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-2 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 transition"
            >
              Berikutnya
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Slim Mobile Prev / Hal / Next Row */}
          <div className="flex lg:hidden items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              disabled={!canPrevPage}
              onClick={() => setPageIndex((p) => Math.max(0, p - stepSize))}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emeraldDeep text-white py-1.5 text-[11.5px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Sebelumnya
            </button>
            <span className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] tabular-nums">
              Hal {clampedPageIndex + 1}/{Math.max(1, totalPages)}
            </span>
            <button
              type="button"
              disabled={!canNextPage}
              onClick={() => setPageIndex((p) => p + stepSize)}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emeraldDeep text-white py-1.5 text-[11.5px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Berikutnya
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        </div>
      )}

      <ShareChoiceModal
        open={Boolean(shareAyatTarget && surah)}
        title={
          shareAyatTarget && surah
            ? `QS. ${surah.namaLatin} : ${shareAyatTarget.nomorAyat}`
            : ''
        }
        url={
          shareAyatTarget && surah && typeof window !== 'undefined'
            ? `${window.location.origin}/?tab=quran&surah=${surah.nomor}&ayat=${shareAyatTarget.nomorAyat}`
            : ''
        }
        onClose={() => setShareAyatTarget(null)}
        onChooseProfile={
          onShareToProfile && shareAyatTarget && surah
            ? () =>
                onShareToProfile({
                  itemKind: 'ayat',
                  title: `QS. ${surah.namaLatin} : ${shareAyatTarget.nomorAyat}`,
                  arab: shareAyatTarget.teksArab,
                  latin: shareAyatTarget.teksLatin,
                  arti: shareAyatTarget.teksIndonesia,
                  surahNo: surah.nomor,
                  ayatNo: shareAyatTarget.nomorAyat,
                })
            : undefined
        }
        onChooseImage={() => {
          if (!shareAyatTarget || !surah) return;
          const shareUrl =
            typeof window !== 'undefined'
              ? appendShareAttribution(
                  `${window.location.origin}/?tab=quran&surah=${surah.nomor}&ayat=${shareAyatTarget.nomorAyat}`
                )
              : '';
          setQuoteTarget({
            source: `QS. ${surah.namaLatin} : ${shareAyatTarget.nomorAyat}`,
            arabic: shareAyatTarget.teksArab,
            latin: shareAyatTarget.teksLatin,
            translation: shareAyatTarget.teksIndonesia,
            kind: 'ayat',
            surahNo: surah.nomor,
            ayatNo: shareAyatTarget.nomorAyat,
            url: shareUrl,
          });
        }}
        onChooseLink={async () => {
          if (!shareAyatTarget || !surah) return;
          const shareUrl =
            typeof window !== 'undefined'
              ? appendShareAttribution(
                  `${window.location.origin}/?tab=quran&surah=${surah.nomor}&ayat=${shareAyatTarget.nomorAyat}`
                )
              : '';
          try {
            await navigator.clipboard.writeText(shareUrl);
            onToast(`Tautan QS. ${surah.namaLatin}:${shareAyatTarget.nomorAyat} disalin`);
          } catch {
            onToast('Gagal menyalin tautan ayat');
          }
        }}
      />

      <QuoteShareModal
        open={Boolean(quoteTarget)}
        quote={quoteTarget}
        onClose={() => setQuoteTarget(null)}
        onToast={onToast}
      />
    </div>
  );
}
