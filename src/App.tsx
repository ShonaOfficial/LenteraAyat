import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CircleDot,
  NotebookPen,
  Settings,
} from 'lucide-react';
import { DzikirView } from './components/DzikirView';
import { JadwalView } from './components/JadwalView';
import { BookmarksModal } from './components/modals/BookmarksModal';
import { QuizModal } from './components/modals/QuizModal';
import { RuqyahModal } from './components/modals/RuqyahModal';
import { SearchModal } from './components/modals/SearchModal';
import { SurahModal } from './components/modals/SurahModal';
import { TafsirModal } from './components/modals/TafsirModal';
import { MushafView } from './components/MushafView';
import { SettingsView } from './components/SettingsView';
import { SplashCover } from './components/SplashCover';
import { TasbihView } from './components/TasbihView';
import {
  AL_FATIHAH_FALLBACK,
  EQURAN_API,
  QURAN_COM_API,
  SPEED_RATES,
  STORAGE_KEYS,
  TASBIH_PRESETS,
} from './data/constants';
import type {
  Ayat,
  BookmarkItem,
  ChapterAudioData,
  CloudAuth,
  DzikirItem,
  FontLevel,
  GlobalStats,
  KhatamState,
  LastRead,
  MurottalStats,
  SurahDetail,
  SurahSummary,
  TabId,
  TasbihState,
  ThemeMode,
  TransMode,
  UserPrefs,
  VerseTiming,
  WordData,
} from './types';
import {
  authenticateWithWorker,
  fetchWorkerGlobalStats,
  fetchWorkerSync,
  logoutWorker,
  pushWorkerProgress,
  syncWorkerCustomDzikir,
} from './utils/cloudSync';
import {
  getTodayDateKey,
  getYesterdayDateKey,
  parseJwtPayload,
  readJsonStorage,
  writeJsonStorage,
} from './utils/helpers';

const DEFAULT_PREFS: UserPrefs = {
  themeMode: 'default',
  fontLevel: 'font-md',
  transMode: 'trans-all',
  tajwidOn: true,
  tartilSyncMode: true,
  autoNextSurah: true,
  qariId: '7',
  speedRate: 1,
  ruqyahQari: '05',
};

const DEFAULT_TASBIH: TasbihState = {
  presetId: 'preset_0',
  count: 0,
  target: 100,
  countsMap: {},
  targetsMap: {},
  lifetimeTotal: 0,
  lastSyncedLifetime: 0,
  lastResetDate: getTodayDateKey(),
  updatedAt: 0,
  sound: true,
  vibe: true,
};

const DEFAULT_MUROTTAL: MurottalStats = {
  dailySec: {},
  totalSec: 0,
  lastSyncedSec: 0,
  updatedAt: 0,
};

const DEFAULT_KHATAM: KhatamState = {
  dailyTarget: 20,
  todayDate: getTodayDateKey(),
  todayCount: 0,
  streak: 0,
  lastActiveDate: '',
  readAyatKeys: {},
  completedJuz: {},
};

const THEME_ORDER: ThemeMode[] = ['default', 'theme-sepia', 'theme-night'];
const FONT_ORDER: FontLevel[] = ['font-sm', 'font-md', 'font-lg'];
const TRANS_ORDER: TransMode[] = ['trans-all', 'trans-arti', 'trans-latin', 'trans-none'];

export default function App() {
  const [showCover, setShowCover] = useState(true);
  const [coverProgress, setCoverProgress] = useState(30);
  const [coverStatus, setCoverStatus] = useState('Menyiapkan mushaf...');

  const [activeTab, setActiveTab] = useState<TabId>('quran');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Preferences
  const [prefs, setPrefs] = useState<UserPrefs>(() => ({
    ...DEFAULT_PREFS,
    ...readJsonStorage<Partial<UserPrefs>>(STORAGE_KEYS.PREFS, {}),
  }));

  // Quran data
  const [surahList, setSurahList] = useState<SurahSummary[]>([]);
  const [currentSurah, setCurrentSurah] = useState<SurahDetail | null>(null);
  const [chapterAudio, setChapterAudio] = useState<ChapterAudioData | null>(null);
  const [surahLoading, setSurahLoading] = useState(true);
  const [surahLoadingText, setSurahLoadingText] = useState('Memuat Al-Fatihah...');
  const [targetAyatJump, setTargetAyatJump] = useState<number | null>(null);
  const [autoPlayOnLoad, setAutoPlayOnLoad] = useState(false);
  const [pauseMurottalSignal, setPauseMurottalSignal] = useState(0);

  // Bookmarks, Last Read, Khatam
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readJsonStorage<BookmarkItem[]>(STORAGE_KEYS.BOOKMARKS, [])
  );
  const [lastRead, setLastRead] = useState<LastRead | null>(() =>
    readJsonStorage<LastRead | null>(STORAGE_KEYS.LAST_READ, null)
  );
  const [khatam, setKhatam] = useState<KhatamState>(() => {
    const saved = readJsonStorage<Partial<KhatamState>>(STORAGE_KEYS.KHATAM, {});
    const today = getTodayDateKey();
    const base: KhatamState = { ...DEFAULT_KHATAM, ...saved };
    if (base.todayDate !== today) {
      base.todayDate = today;
      base.todayCount = 0;
    }
    return base;
  });

  // Tasbih & Custom Dzikir
  const [customDzikir, setCustomDzikir] = useState<DzikirItem[]>(() =>
    readJsonStorage<DzikirItem[]>(STORAGE_KEYS.CUSTOM_DZIKIR, [])
  );
  const [tasbih, setTasbih] = useState<TasbihState>(() => {
    const saved = readJsonStorage<Partial<TasbihState>>(STORAGE_KEYS.TASBIH, {});
    const today = getTodayDateKey();
    const base: TasbihState = { ...DEFAULT_TASBIH, ...saved };
    if (base.lastResetDate && base.lastResetDate !== today) {
      base.count = 0;
      base.countsMap = {};
      base.lastResetDate = today;
    }
    return base;
  });

  // Murottal stats
  const [murottalStats, setMurottalStats] = useState<MurottalStats>(() => ({
    ...DEFAULT_MUROTTAL,
    ...readJsonStorage<Partial<MurottalStats>>(STORAGE_KEYS.MUROTTAL_STATS, {}),
  }));

  // Cloud auth & global stats
  const [cloudAuth, setCloudAuth] = useState<CloudAuth>(() =>
    readJsonStorage<CloudAuth>(STORAGE_KEYS.CLOUD_AUTH, { token: '', user: null })
  );
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState('');
  const [globalStats, setGlobalStats] = useState<GlobalStats>(() =>
    readJsonStorage<GlobalStats>(STORAGE_KEYS.GLOBAL_CACHE, {
      totalDzikir: 0,
      totalMurotalSeconds: 0,
      totalUsers: 0,
    })
  );

  // Modals
  const [surahModalOpen, setSurahModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [bookmarksModalOpen, setBookmarksModalOpen] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [ruqyahModalOpen, setRuqyahModalOpen] = useState(false);
  const [tafsirModal, setTafsirModal] = useState<{
    open: boolean;
    ayat: Ayat | null;
    text: string;
    loading: boolean;
  }>({ open: false, ayat: null, text: '', loading: false });
  const tafsirCacheRef = useRef<Record<number, Record<number, string>>>({});

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Combined Dzikir items
  const allDzikirItems = useMemo(
    () => [...TASBIH_PRESETS, ...customDzikir],
    [customDzikir]
  );

  // Apply theme & font level classes on <html>
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('theme-sepia', 'dark');
    if (prefs.themeMode === 'theme-sepia') html.classList.add('theme-sepia');
    if (prefs.themeMode === 'theme-night') html.classList.add('dark');

    html.classList.remove('font-sm', 'font-md', 'font-lg');
    html.classList.add(prefs.fontLevel);
  }, [prefs.themeMode, prefs.fontLevel]);

  // Persist state to localStorage
  useEffect(() => writeJsonStorage(STORAGE_KEYS.PREFS, prefs), [prefs]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.BOOKMARKS, bookmarks), [bookmarks]);
  useEffect(() => {
    if (lastRead) writeJsonStorage(STORAGE_KEYS.LAST_READ, lastRead);
  }, [lastRead]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.KHATAM, khatam), [khatam]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.CUSTOM_DZIKIR, customDzikir), [customDzikir]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.TASBIH, tasbih), [tasbih]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.MUROTTAL_STATS, murottalStats), [murottalStats]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.CLOUD_AUTH, cloudAuth), [cloudAuth]);
  useEffect(() => writeJsonStorage(STORAGE_KEYS.GLOBAL_CACHE, globalStats), [globalStats]);

  // Fetch chapter recitation audio & word-level timestamps
  const fetchChapterAudio = useCallback(async (surahNo: number, qariId: string) => {
    try {
      const res = await fetch(
        `${QURAN_COM_API}/chapter_recitations/${qariId}/${surahNo}?segments=true`
      );
      const data = (await res.json()) as {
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
      const af = data.audio_file;
      if (!af?.audio_url) {
        setChapterAudio(null);
        return;
      }
      const timings: Record<number, VerseTiming> = {};
      const verseBounds: VerseTiming[] = [];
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
        verseBounds.push(vt);
      }
      setChapterAudio({
        audioUrl: af.audio_url,
        timings,
        verseBounds,
      });
    } catch {
      setChapterAudio(null);
    }
  }, []);

  // Load full surah with word-by-word data + audio timings
  const loadSurah = useCallback(
    async (surahNo: number, ayatNo?: number, autoPlay = false) => {
      setSurahLoading(true);
      setSurahLoadingText(`Memuat Surat ke-${surahNo}...`);
      setActiveTab('quran');
      setTargetAyatJump(ayatNo ?? 1);
      setAutoPlayOnLoad(autoPlay);

      const eqPromise = fetch(`${EQURAN_API}/surat/${surahNo}`).then((r) => r.json());
      const qcWordsPromise = fetch(
        `${QURAN_COM_API}/verses/by_chapter/${surahNo}?language=id&words=true&word_fields=text_uthmani,transliteration,translation&per_page=300`
      )
        .then((r) => r.json())
        .catch(() => null);

      fetchChapterAudio(surahNo, prefs.qariId);

      try {
        const [eqRes, qcRes] = await Promise.all([eqPromise, qcWordsPromise]);
        const sData = (eqRes as { data?: SurahDetail }).data;
        if (!sData) throw new Error('Data surat kosong');

        const qcVerses = (
          qcRes as {
            verses?: Array<{
              verse_number: number;
              juz_number?: number;
              page_number?: number;
              words?: Array<{
                position: number;
                char_type_name?: string;
                text_uthmani?: string;
                transliteration?: { text?: string };
                translation?: { text?: string };
              }>;
            }>;
          } | null
        )?.verses;

        if (qcVerses?.length) {
          const mapByNo = new Map(qcVerses.map((v) => [v.verse_number, v]));
          sData.ayat = sData.ayat.map((a) => {
            const qv = mapByNo.get(a.nomorAyat);
            if (!qv) return a;
            const words: WordData[] = (qv.words || [])
              .filter((w) => w.char_type_name === 'word')
              .map((w) => ({
                pos: w.position,
                text: w.text_uthmani || '',
                latin: w.transliteration?.text || '',
                arti: w.translation?.text || '',
              }));
            return {
              ...a,
              juzNumber: qv.juz_number,
              pageNumber: qv.page_number,
              words,
            };
          });
        }

        setCurrentSurah(sData);
        setCoverProgress(100);
        setCoverStatus('Mushaf siap dibuka');
      } catch {
        if (surahNo === 1) {
          setCurrentSurah(AL_FATIHAH_FALLBACK);
          setCoverProgress(100);
          setCoverStatus('Siap (mode offline Al-Fatihah)');
        } else {
          showToast('Gagal memuat surat. Periksa koneksi internet.');
        }
      } finally {
        setSurahLoading(false);
      }
    },
    [fetchChapterAudio, prefs.qariId, showToast]
  );

  // Initial boot: surah list + initial surah (lastRead or Al-Fatihah) + global stats
  useEffect(() => {
    setCoverProgress(55);
    setCoverStatus('Memuat daftar 114 surat...');
    fetch(`${EQURAN_API}/surat`)
      .then((r) => r.json())
      .then((res: { data?: SurahSummary[] }) => {
        if (res.data) setSurahList(res.data);
      })
      .catch(() => {});

    const startSurah = lastRead?.surahNo || 1;
    const startAyat = lastRead?.ayatNo || 1;
    loadSurah(startSurah, startAyat, false);

    fetchWorkerGlobalStats().then((stats) => {
      if (stats) setGlobalStats(stats);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch recitation audio whenever qari changes
  const prevQariRef = useRef(prefs.qariId);
  useEffect(() => {
    if (prevQariRef.current !== prefs.qariId && currentSurah) {
      prevQariRef.current = prefs.qariId;
      fetchChapterAudio(currentSurah.nomor, prefs.qariId);
    }
  }, [prefs.qariId, currentSurah, fetchChapterAudio]);

  // Daily midnight rollover check every minute
  useEffect(() => {
    const id = window.setInterval(() => {
      const today = getTodayDateKey();
      setTasbih((prev) =>
        prev.lastResetDate !== today
          ? { ...prev, count: 0, countsMap: {}, lastResetDate: today }
          : prev
      );
      setKhatam((prev) =>
        prev.todayDate !== today ? { ...prev, todayDate: today, todayCount: 0 } : prev
      );
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  // Handlers
  const handleMarkAyatRead = useCallback((surahNo: number, ayatNo: number) => {
    const today = getTodayDateKey();
    const yesterday = getYesterdayDateKey();
    const key = `${surahNo}:${ayatNo}`;
    setKhatam((prev) => {
      const already = Boolean(prev.readAyatKeys[key]);
      const nextStreak =
        prev.lastActiveDate === today
          ? prev.streak
          : prev.lastActiveDate === yesterday
            ? prev.streak + 1
            : 1;
      return {
        ...prev,
        todayDate: today,
        todayCount: prev.todayDate === today ? prev.todayCount + (already ? 0 : 1) : 1,
        streak: Math.max(1, nextStreak),
        lastActiveDate: today,
        readAyatKeys: already ? prev.readAyatKeys : { ...prev.readAyatKeys, [key]: true },
      };
    });
  }, []);

  const handleToggleBookmark = useCallback(
    (ayat: Ayat) => {
      if (!currentSurah) return;
      const id = `${currentSurah.nomor}:${ayat.nomorAyat}`;
      setBookmarks((prev) => {
        const exists = prev.some((b) => b.id === id);
        if (exists) {
          showToast(`Bookmark QS. ${currentSurah.namaLatin}:${ayat.nomorAyat} dihapus`);
          return prev.filter((b) => b.id !== id);
        }
        showToast(`QS. ${currentSurah.namaLatin}:${ayat.nomorAyat} disimpan`);
        return [
          {
            id,
            surahNo: currentSurah.nomor,
            surahName: currentSurah.namaLatin,
            ayatNo: ayat.nomorAyat,
            arab: ayat.teksArab,
            arti: ayat.teksIndonesia,
            savedAt: Date.now(),
          },
          ...prev,
        ];
      });
    },
    [currentSurah, showToast]
  );

  const handleSetLastRead = useCallback(
    (ayat: Ayat) => {
      if (!currentSurah) return;
      setLastRead({
        surahNo: currentSurah.nomor,
        surahName: currentSurah.namaLatin,
        ayatNo: ayat.nomorAyat,
        savedAt: Date.now(),
      });
      handleMarkAyatRead(currentSurah.nomor, ayat.nomorAyat);
      showToast(`Terakhir dibaca: QS. ${currentSurah.namaLatin}:${ayat.nomorAyat}`);
    },
    [currentSurah, handleMarkAyatRead, showToast]
  );

  const handleOpenTafsir = useCallback(
    async (ayat: Ayat) => {
      if (!currentSurah) return;
      const sNo = currentSurah.nomor;
      if (tafsirCacheRef.current[sNo]) {
        setTafsirModal({
          open: true,
          ayat,
          text: tafsirCacheRef.current[sNo][ayat.nomorAyat] || '',
          loading: false,
        });
        return;
      }
      setTafsirModal({ open: true, ayat, text: '', loading: true });
      try {
        const res = await fetch(`${EQURAN_API}/tafsir/${sNo}`);
        const json = (await res.json()) as {
          data?: { tafsir?: Array<{ ayat: number; teks: string }> };
        };
        const map: Record<number, string> = {};
        for (const item of json.data?.tafsir || []) {
          map[item.ayat] = item.teks;
        }
        tafsirCacheRef.current[sNo] = map;
        setTafsirModal({
          open: true,
          ayat,
          text: map[ayat.nomorAyat] || '',
          loading: false,
        });
      } catch {
        setTafsirModal({ open: true, ayat, text: '', loading: false });
      }
    },
    [currentSurah]
  );

  const handleMurottalTick = useCallback((deltaSec: number) => {
    if (deltaSec <= 0) return;
    const today = getTodayDateKey();
    setMurottalStats((prev) => ({
      ...prev,
      totalSec: prev.totalSec + deltaSec,
      dailySec: {
        ...prev.dailySec,
        [today]: (prev.dailySec[today] || 0) + deltaSec,
      },
      updatedAt: Date.now(),
    }));
  }, []);

  // Cloud Sync
  const handleRefreshGlobalStats = useCallback(async () => {
    const stats = await fetchWorkerGlobalStats();
    if (stats) {
      setGlobalStats(stats);
      showToast('Statistik global diperbarui');
    } else {
      showToast('Gagal mengambil statistik global');
    }
  }, [showToast]);

  const syncStateRef = useRef({
    token: cloudAuth.token,
    bookmarks,
    lastRead,
    tasbih,
    murottalStats,
    khatam,
    prefs,
  });
  syncStateRef.current = {
    token: cloudAuth.token,
    bookmarks,
    lastRead,
    tasbih,
    murottalStats,
    khatam,
    prefs,
  };
  const isPullingRef = useRef(false);
  const autoPushTimerRef = useRef<number | null>(null);
  const hasBootPulledRef = useRef(false);
  const hasDirtyCloudRef = useRef(false);

  const pushAllToCloud = useCallback(
    async (tokenOverride?: string, useKeepalive = false) => {
      const snap = syncStateRef.current;
      const token = tokenOverride || snap.token;
      if (!token) return false;
      const dzDelta = Math.max(
        0,
        snap.tasbih.lifetimeTotal - snap.tasbih.lastSyncedLifetime
      );
      const mrDelta = Math.max(
        0,
        snap.murottalStats.totalSec - snap.murottalStats.lastSyncedSec
      );
      await pushWorkerProgress(
        token,
        {
          bookmarks: snap.bookmarks,
          lastRead: snap.lastRead,
          tasbih: snap.tasbih,
          deltaDzikir: dzDelta,
          murotal: snap.murottalStats,
          murotalSeconds: snap.murottalStats.totalSec,
          deltaMurotalSeconds: mrDelta,
          prefs: {
            themeMode: snap.prefs.themeMode,
            fontLevel: snap.prefs.fontLevel,
            transMode: snap.prefs.transMode,
            tajwidOn: snap.prefs.tajwidOn,
            tartilSyncMode: snap.prefs.tartilSyncMode,
            autoNextSurah: snap.prefs.autoNextSurah,
            qariId: snap.prefs.qariId,
            speedRate: snap.prefs.speedRate,
            ruqyahQari: snap.prefs.ruqyahQari,
            murotalSeconds: snap.murottalStats.totalSec,
            khatam: snap.khatam,
          },
        },
        useKeepalive
      );
      hasDirtyCloudRef.current = false;
      setTasbih((p) => ({
        ...p,
        lastSyncedLifetime: Math.max(p.lastSyncedLifetime, snap.tasbih.lifetimeTotal),
      }));
      setMurottalStats((p) => ({
        ...p,
        lastSyncedSec: Math.max(p.lastSyncedSec, snap.murottalStats.totalSec),
      }));
      return true;
    },
    []
  );

  const applyRemoteSync = useCallback(
    (token: string, silent = false, pushAfterMerge = false) => {
      isPullingRef.current = true;
      return fetchWorkerSync(token)
        .then((remote) => {
          if (!remote) return false;
          const p = remote.progress || {};
          let shouldPushLocal = pushAfterMerge;

          if (Array.isArray(p.bookmarks) && p.bookmarks.length > 0) {
            const normalizedRemote: BookmarkItem[] = p.bookmarks
              .map((b) => {
                const surahNo = Number(b.surahNo ?? b.surah ?? 0);
                const ayatNo = Number(b.ayatNo ?? b.ayat ?? 0);
                if (!surahNo || !ayatNo) return null;
                return {
                  id: String(b.id || `${surahNo}:${ayatNo}`),
                  surahNo,
                  surahName: String(b.surahName || `Surat ${surahNo}`),
                  ayatNo,
                  arab: String(b.arab || ''),
                  arti: String(b.arti || ''),
                  savedAt: Number(b.savedAt || Date.now()),
                };
              })
              .filter((x): x is BookmarkItem => x !== null);

            if (normalizedRemote.length > 0) {
              setBookmarks((prev) => {
                const merged = [...normalizedRemote];
                prev.forEach((lb) => {
                  if (
                    !merged.some(
                      (cb) => cb.surahNo === lb.surahNo && cb.ayatNo === lb.ayatNo
                    )
                  ) {
                    merged.push(lb);
                    shouldPushLocal = true;
                  }
                });
                return merged;
              });
            }
          } else if (syncStateRef.current.bookmarks.length > 0) {
            shouldPushLocal = true;
          }

          if (p.lastRead && typeof p.lastRead === 'object') {
            const lrSurah = Number(p.lastRead.surahNo ?? p.lastRead.surah ?? 0);
            const lrAyat = Number(p.lastRead.ayatNo ?? p.lastRead.ayat ?? 0);
            if (lrSurah && lrAyat) {
              const remoteLastRead: LastRead = {
                surahNo: lrSurah,
                surahName: String(p.lastRead.surahName || `Surat ${lrSurah}`),
                ayatNo: lrAyat,
                savedAt: Number(p.lastRead.savedAt || 0),
              };
              setLastRead((prev) => {
                if (!prev || (remoteLastRead.savedAt || 0) >= (prev.savedAt || 0)) {
                  return remoteLastRead;
                }
                shouldPushLocal = true;
                return prev;
              });
            }
          }

          if (p.tasbih && typeof p.tasbih === 'object') {
            const todayStr = getTodayDateKey();
            const cloudLifetime = Number(p.tasbih.lifetimeTotal) || 0;
            const cloudIsToday = String(p.tasbih.lastResetDate || '') === todayStr;
            if (syncStateRef.current.tasbih.lifetimeTotal > cloudLifetime) {
              shouldPushLocal = true;
            }
            setTasbih((prev) => {
              const cloudNewer =
                (Number(p.tasbih?.updatedAt) || 0) >= (Number(prev.updatedAt) || 0);
              const nextTargets = { ...prev.targetsMap };
              if (p.tasbih?.targetsMap && typeof p.tasbih.targetsMap === 'object') {
                Object.entries(p.tasbih.targetsMap).forEach(([k, v]) => {
                  if (cloudNewer || typeof nextTargets[k] !== 'number') {
                    nextTargets[k] = Number(v) || 33;
                  }
                });
              }
              const nextCounts = cloudIsToday ? { ...prev.countsMap } : {};
              if (
                cloudIsToday &&
                p.tasbih?.countsMap &&
                typeof p.tasbih.countsMap === 'object'
              ) {
                Object.entries(p.tasbih.countsMap).forEach(([k, v]) => {
                  const cv = Number(v) || 0;
                  const lv = Number(nextCounts[k]) || 0;
                  nextCounts[k] = cloudNewer ? cv : Math.max(cv, lv);
                });
              }
              const nextPresetId =
                cloudIsToday && cloudNewer && p.tasbih?.presetId
                  ? String(p.tasbih.presetId)
                  : prev.presetId;
              const nextCount = cloudIsToday
                ? nextCounts[nextPresetId] ?? prev.count
                : 0;
              return {
                ...prev,
                presetId: nextPresetId,
                count: nextCount,
                target: nextTargets[nextPresetId] || prev.target,
                countsMap: nextCounts,
                targetsMap: nextTargets,
                lifetimeTotal: Math.max(cloudLifetime, prev.lifetimeTotal),
                lastSyncedLifetime: cloudLifetime,
                lastResetDate: todayStr,
              };
            });
          }

          const remotePrefs = (p.prefs || {}) as Record<string, unknown>;
          const cloudMurotalObj = p.murotal || {};
          const cloudMurotalSec = Math.max(
            Number(cloudMurotalObj.totalSeconds) || 0,
            Number(cloudMurotalObj.totalSec) || 0,
            Number(p.murotalSeconds) || 0,
            Number(remotePrefs.murotalSeconds) || 0
          );
          if (syncStateRef.current.murottalStats.totalSec > cloudMurotalSec) {
            shouldPushLocal = true;
          }
          if (cloudMurotalSec > 0 || cloudMurotalObj.dailySec) {
            setMurottalStats((prev) => {
              const dailySec = { ...prev.dailySec };
              if (cloudMurotalObj.dailySec) {
                Object.entries(cloudMurotalObj.dailySec).forEach(([day, val]) => {
                  dailySec[day] = Math.max(dailySec[day] || 0, Number(val) || 0);
                });
              }
              const sumDaily = Object.values(dailySec).reduce((a, b) => a + b, 0);
              return {
                ...prev,
                dailySec,
                totalSec: Math.max(cloudMurotalSec, prev.totalSec, sumDaily),
                lastSyncedSec: cloudMurotalSec,
              };
            });
          }

          if (remotePrefs.khatam && typeof remotePrefs.khatam === 'object') {
            const rk = remotePrefs.khatam as Partial<KhatamState>;
            setKhatam((prev) => {
              const todayStr = getTodayDateKey();
              const readAyatKeys = {
                ...(rk.readAyatKeys || {}),
                ...prev.readAyatKeys,
              };
              const completedJuz = {
                ...(rk.completedJuz || {}),
                ...prev.completedJuz,
              };
              const remoteToday = rk.todayDate === todayStr ? Number(rk.todayCount || 0) : 0;
              const localToday = prev.todayDate === todayStr ? prev.todayCount : 0;
              return {
                dailyTarget: Number(rk.dailyTarget || prev.dailyTarget || 20),
                todayDate: todayStr,
                todayCount: Math.max(remoteToday, localToday),
                streak: Math.max(Number(rk.streak || 0), prev.streak || 0),
                lastActiveDate:
                  (rk.lastActiveDate || '') > (prev.lastActiveDate || '')
                    ? String(rk.lastActiveDate)
                    : prev.lastActiveDate,
                readAyatKeys,
                completedJuz,
              };
            });
          }

          if (Object.keys(remotePrefs).length > 0) {
            setPrefs((prev) => ({
              themeMode:
                remotePrefs.themeMode === 'default' ||
                remotePrefs.themeMode === 'theme-sepia' ||
                remotePrefs.themeMode === 'theme-night'
                  ? remotePrefs.themeMode
                  : prev.themeMode,
              fontLevel:
                remotePrefs.fontLevel === 'font-sm' ||
                remotePrefs.fontLevel === 'font-md' ||
                remotePrefs.fontLevel === 'font-lg'
                  ? remotePrefs.fontLevel
                  : prev.fontLevel,
              transMode:
                remotePrefs.transMode === 'trans-all' ||
                remotePrefs.transMode === 'trans-arti' ||
                remotePrefs.transMode === 'trans-latin' ||
                remotePrefs.transMode === 'trans-none'
                  ? remotePrefs.transMode
                  : prev.transMode,
              tajwidOn:
                typeof remotePrefs.tajwidOn === 'boolean'
                  ? remotePrefs.tajwidOn
                  : prev.tajwidOn,
              tartilSyncMode:
                typeof remotePrefs.tartilSyncMode === 'boolean'
                  ? remotePrefs.tartilSyncMode
                  : prev.tartilSyncMode,
              autoNextSurah:
                typeof remotePrefs.autoNextSurah === 'boolean'
                  ? remotePrefs.autoNextSurah
                  : prev.autoNextSurah,
              qariId:
                typeof remotePrefs.qariId === 'string' && remotePrefs.qariId
                  ? remotePrefs.qariId
                  : prev.qariId,
              speedRate:
                typeof remotePrefs.speedRate === 'number' && remotePrefs.speedRate > 0
                  ? remotePrefs.speedRate
                  : prev.speedRate,
              ruqyahQari:
                typeof remotePrefs.ruqyahQari === 'string' && remotePrefs.ruqyahQari
                  ? remotePrefs.ruqyahQari
                  : prev.ruqyahQari,
            }));
          }

          const remoteDzikir = remote.customDzikir || remote.dzikir;
          if (Array.isArray(remoteDzikir)) {
            setCustomDzikir((prev) => {
              const map = new Map<string, DzikirItem>();
              remoteDzikir.forEach((item) => map.set(item.id, { ...item, isCustom: true }));
              prev.forEach((item) => {
                if (!map.has(item.id)) {
                  const localItem = { ...item, isCustom: true };
                  map.set(item.id, localItem);
                  syncWorkerCustomDzikir(token, localItem, 'upsert');
                }
              });
              return Array.from(map.values());
            });
          }

          if (remote.globalStats) {
            setGlobalStats((g) => ({
              totalDzikir: Number(remote.globalStats?.totalDzikir ?? g.totalDzikir),
              totalMurotalSeconds: Number(
                remote.globalStats?.totalMurotalSeconds ?? g.totalMurotalSeconds
              ),
              totalUsers: Number(remote.globalStats?.totalUsers ?? g.totalUsers),
            }));
          }

          const timeStr = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setSyncStatus(`Tersinkron ke Cloudflare • ${timeStr}`);
          if (shouldPushLocal) {
            window.setTimeout(() => {
              pushAllToCloud(token, false).catch(() => {});
            }, 350);
          }
          return true;
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'TOKEN_EXPIRED') {
            setCloudAuth({ token: '', user: null });
            setSyncStatus('Sesi Google habis, silakan masuk ulang');
            if (!silent) showToast('Sesi Google habis, silakan login ulang');
          } else {
            setSyncStatus('Tersimpan lokal • Server Cloudflare belum merespons');
          }
          return false;
        })
        .finally(() => {
          window.setTimeout(() => {
            isPullingRef.current = false;
          }, 150);
        });
    },
    [pushAllToCloud, showToast]
  );

  // Auto-pull from Cloudflare on boot when already logged in
  useEffect(() => {
    if (hasBootPulledRef.current || !cloudAuth.token) return;
    hasBootPulledRef.current = true;
    applyRemoteSync(cloudAuth.token, true, false);
  }, [cloudAuth.token, applyRemoteSync]);

  // Debounced auto-push whenever ANY user data changes while signed in
  useEffect(() => {
    if (!cloudAuth.token || isPullingRef.current || !hasBootPulledRef.current) return;
    hasDirtyCloudRef.current = true;
    if (autoPushTimerRef.current !== null) {
      window.clearTimeout(autoPushTimerRef.current);
    }
    autoPushTimerRef.current = window.setTimeout(() => {
      pushAllToCloud(cloudAuth.token, false)
        .then(() => {
          const timeStr = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setSyncStatus(`Tersinkron ke Cloudflare • ${timeStr}`);
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'TOKEN_EXPIRED') {
            setCloudAuth({ token: '', user: null });
            setSyncStatus('Sesi Google habis, silakan masuk ulang');
          }
        });
    }, 1200);
    return () => {
      if (autoPushTimerRef.current !== null) {
        window.clearTimeout(autoPushTimerRef.current);
      }
    };
  }, [cloudAuth.token, bookmarks, lastRead, tasbih, murottalStats, khatam, prefs, pushAllToCloud]);

  // Flush unsynced data to Cloudflare when user leaves or hides tab
  useEffect(() => {
    const flush = () => {
      if (hasDirtyCloudRef.current && syncStateRef.current.token) {
        pushAllToCloud(syncStateRef.current.token, true).catch(() => {});
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pushAllToCloud]);

  const handleSyncNow = useCallback(async () => {
    if (!cloudAuth.token) return;
    setSyncing(true);
    setSyncStatus('Menyinkronkan semua data ke Cloudflare...');
    try {
      let activeToken = cloudAuth.token;
      if (activeToken.split('.').length === 3) {
        const exchanged = await authenticateWithWorker(activeToken);
        if (exchanged?.token) {
          activeToken = exchanged.token;
          setCloudAuth((prev) => ({
            token: exchanged.token,
            user: exchanged.user || prev.user,
            expiresAt: exchanged.expiresAt,
          }));
        }
      }
      await pushAllToCloud(activeToken, false);
      await applyRemoteSync(activeToken, false, false);
      showToast('Semua data tersinkron ke Cloudflare');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TOKEN_EXPIRED') {
        setCloudAuth({ token: '', user: null });
        setSyncStatus('Sesi Google habis, silakan masuk ulang');
        showToast('Sesi Google habis, silakan login ulang');
      } else if (msg.includes('DB_NOT_BOUND') || msg.includes('HTTP_503')) {
        const text =
          'Database D1 (binding DB) belum dihubungkan di Cloudflare Workers → Settings → Bindings.';
        setSyncStatus(text);
        showToast('Binding D1 "DB" belum dipasang di Cloudflare');
      } else if (msg.includes('HTTP_404')) {
        const text =
          'Endpoint /api belum aktif di domain ini (pastikan membuka domain Cloudflare Worker Anda).';
        setSyncStatus(text);
        showToast('Endpoint /api tidak ditemukan di domain ini');
      } else if (msg) {
        setSyncStatus(`Sinkronisasi gagal (${msg}) • Data tetap tersimpan lokal`);
        showToast('Sinkronisasi Cloudflare gagal');
      } else {
        setSyncStatus('Sinkronisasi gagal • Data tetap tersimpan lokal');
        showToast('Sinkronisasi Cloudflare gagal');
      }
    } finally {
      setSyncing(false);
    }
  }, [cloudAuth.token, pushAllToCloud, applyRemoteSync, showToast]);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      const payload = parseJwtPayload(credential);
      const fallbackUser = payload
        ? {
            email: String(payload.email || ''),
            name: String(payload.name || payload.email || 'Pengguna Google'),
            picture: payload.picture ? String(payload.picture) : undefined,
          }
        : { email: '', name: 'Pengguna Google' };

      setSyncStatus('Membuat sesi Cloudflare 180 hari...');
      hasBootPulledRef.current = true;
      let authErrMsg = '';
      try {
        const res = await authenticateWithWorker(credential);
        if (res) {
          const nextUser = res.user || fallbackUser;
          setCloudAuth({
            token: res.token,
            user: nextUser,
            expiresAt: res.expiresAt,
          });
          setSyncStatus('Sesi Cloudflare 180 hari aktif');
          showToast(`Masuk sebagai ${nextUser.name} · Sinkron Cloudflare`);
          await applyRemoteSync(res.token, true, true);
          return;
        }
      } catch (err) {
        authErrMsg = err instanceof Error ? err.message : '';
      }

      setCloudAuth({ token: credential, user: fallbackUser });
      if (authErrMsg.includes('DB_NOT_BOUND') || authErrMsg.includes('HTTP_503')) {
        setSyncStatus(
          'Masuk Google lokal • Hubungkan D1 binding "DB" di Cloudflare untuk sinkron cloud.'
        );
      } else if (authErrMsg) {
        setSyncStatus(`Masuk Google lokal • Gagal membuat sesi cloud (${authErrMsg})`);
      } else {
        setSyncStatus('Masuk Google • Menyinkronkan ke Cloudflare...');
      }
      showToast(`Masuk sebagai ${fallbackUser.name}`);
      await applyRemoteSync(credential, true, true);
    },
    [applyRemoteSync, showToast]
  );

  const handleLogout = useCallback(async () => {
    if (cloudAuth.token) {
      await logoutWorker(cloudAuth.token);
    }
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Ignore
    }
    hasBootPulledRef.current = false;
    hasDirtyCloudRef.current = false;
    setCloudAuth({ token: '', user: null });
    setSyncStatus('');
    showToast('Keluar dari akun Google');
  }, [cloudAuth.token, showToast]);

  // Tasbih handlers
  const handleSelectTasbihPreset = useCallback(
    (id: string) => {
      const found = allDzikirItems.find((i) => i.id === id);
      setTasbih((prev) => ({
        ...prev,
        presetId: id,
        count: prev.countsMap[id] || 0,
        target: prev.targetsMap[id] || found?.target || 33,
      }));
    },
    [allDzikirItems]
  );

  const handleTasbihIncrement = useCallback(() => {
    setTasbih((prev) => {
      const nextCount = prev.count + 1;
      return {
        ...prev,
        count: nextCount,
        countsMap: { ...prev.countsMap, [prev.presetId]: nextCount },
        lifetimeTotal: prev.lifetimeTotal + 1,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleTasbihDecrement = useCallback(() => {
    setTasbih((prev) => {
      if (prev.count <= 0) return prev;
      const nextCount = prev.count - 1;
      return {
        ...prev,
        count: nextCount,
        countsMap: { ...prev.countsMap, [prev.presetId]: nextCount },
        lifetimeTotal: Math.max(0, prev.lifetimeTotal - 1),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleAddCustomDzikir = useCallback(
    (data: Omit<DzikirItem, 'id' | 'isCustom'>) => {
      const item: DzikirItem = {
        ...data,
        id: `custom_${Date.now()}`,
        isCustom: true,
      };
      setCustomDzikir((prev) => [item, ...prev]);
      if (cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, item, 'upsert');
      }
      showToast(`"${item.title}" ditambahkan`);
    },
    [cloudAuth.token, showToast]
  );

  const handleDeleteCustomDzikir = useCallback(
    (id: string) => {
      const found = customDzikir.find((i) => i.id === id);
      setCustomDzikir((prev) => prev.filter((i) => i.id !== id));
      if (found && cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, found, 'delete');
      }
      showToast('Dzikir kustom dihapus');
    },
    [customDzikir, cloudAuth.token, showToast]
  );

  const navItems: Array<{ id: TabId; label: string; Icon: typeof BookOpen; center?: boolean }> = [
    { id: 'quran', label: "Al-Qur'an", Icon: BookOpen },
    { id: 'jadwal', label: 'Jadwal', Icon: CalendarClock },
    { id: 'tasbih', label: 'Tasbih', Icon: CircleDot, center: true },
    { id: 'dzikir', label: 'Dzikir & Doa', Icon: NotebookPen },
    { id: 'settings', label: 'Pengaturan', Icon: Settings },
  ];

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden relative">
      {/* Splash Cover */}
      <SplashCover
        visible={showCover}
        progress={coverProgress}
        statusText={coverStatus}
        onEnter={() => setShowCover(false)}
      />

      {/* Main Active View */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        {activeTab === 'quran' && (
          <MushafView
            surah={currentSurah}
            surahList={surahList}
            chapterAudio={chapterAudio}
            loading={surahLoading}
            loadingText={surahLoadingText}
            targetAyatJump={targetAyatJump}
            onClearTargetJump={() => setTargetAyatJump(null)}
            autoPlayOnLoad={autoPlayOnLoad}
            onClearAutoPlay={() => setAutoPlayOnLoad(false)}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((v) => !v)}
            themeMode={prefs.themeMode}
            onCycleTheme={() =>
              setPrefs((p) => ({
                ...p,
                themeMode:
                  THEME_ORDER[(THEME_ORDER.indexOf(p.themeMode) + 1) % THEME_ORDER.length],
              }))
            }
            fontLevel={prefs.fontLevel}
            onCycleFont={() =>
              setPrefs((p) => ({
                ...p,
                fontLevel:
                  FONT_ORDER[(FONT_ORDER.indexOf(p.fontLevel) + 1) % FONT_ORDER.length],
              }))
            }
            transMode={prefs.transMode}
            onCycleTrans={() =>
              setPrefs((p) => ({
                ...p,
                transMode:
                  TRANS_ORDER[(TRANS_ORDER.indexOf(p.transMode) + 1) % TRANS_ORDER.length],
              }))
            }
            tajwidOn={prefs.tajwidOn}
            onToggleTajwid={() => setPrefs((p) => ({ ...p, tajwidOn: !p.tajwidOn }))}
            tartilSyncMode={prefs.tartilSyncMode}
            onToggleTartilSync={() =>
              setPrefs((p) => ({ ...p, tartilSyncMode: !p.tartilSyncMode }))
            }
            autoNextSurah={prefs.autoNextSurah}
            onToggleAutoNext={() =>
              setPrefs((p) => ({ ...p, autoNextSurah: !p.autoNextSurah }))
            }
            qariId={prefs.qariId}
            onChangeQari={(qariId) => setPrefs((p) => ({ ...p, qariId }))}
            speedRate={prefs.speedRate}
            onCycleSpeed={() =>
              setPrefs((p) => {
                const idx = SPEED_RATES.indexOf(p.speedRate as (typeof SPEED_RATES)[number]);
                return { ...p, speedRate: SPEED_RATES[(idx + 1) % SPEED_RATES.length] };
              })
            }
            bookmarks={bookmarks}
            lastRead={lastRead}
            khatam={khatam}
            onToggleBookmark={handleToggleBookmark}
            onSetLastRead={handleSetLastRead}
            onMarkAyatRead={handleMarkAyatRead}
            onLoadSurah={loadSurah}
            onOpenSurahModal={() => setSurahModalOpen(true)}
            onOpenSearchModal={() => setSearchModalOpen(true)}
            onOpenBookmarksModal={() => setBookmarksModalOpen(true)}
            onOpenTafsir={handleOpenTafsir}
            onOpenQuiz={() => setQuizModalOpen(true)}
            onOpenRuqyah={() => setRuqyahModalOpen(true)}
            onMurottalTick={handleMurottalTick}
            onToast={showToast}
            pauseSignal={pauseMurottalSignal}
          />
        )}

        {activeTab === 'jadwal' && <JadwalView onToast={showToast} />}

        {activeTab === 'tasbih' && (
          <TasbihView
            items={allDzikirItems}
            tasbih={tasbih}
            themeMode={prefs.themeMode}
            active={activeTab === 'tasbih'}
            onSelectPreset={handleSelectTasbihPreset}
            onChangeTarget={(target) =>
              setTasbih((prev) => ({
                ...prev,
                target,
                targetsMap: { ...prev.targetsMap, [prev.presetId]: target },
              }))
            }
            onIncrement={handleTasbihIncrement}
            onDecrement={handleTasbihDecrement}
            onResetCurrent={() =>
              setTasbih((prev) => ({
                ...prev,
                count: 0,
                countsMap: { ...prev.countsMap, [prev.presetId]: 0 },
              }))
            }
            onToggleSound={() => setTasbih((p) => ({ ...p, sound: !p.sound }))}
            onToggleVibe={() => setTasbih((p) => ({ ...p, vibe: !p.vibe }))}
            onToast={showToast}
          />
        )}

        {activeTab === 'dzikir' && (
          <DzikirView
            items={allDzikirItems}
            onAddCustom={handleAddCustomDzikir}
            onDeleteCustom={handleDeleteCustomDzikir}
            onOpenInTasbih={(id) => {
              handleSelectTasbihPreset(id);
              setActiveTab('tasbih');
            }}
            onToast={showToast}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            themeMode={prefs.themeMode}
            onSetTheme={(themeMode) => setPrefs((p) => ({ ...p, themeMode }))}
            autoNextSurah={prefs.autoNextSurah}
            onToggleAutoNext={() =>
              setPrefs((p) => ({ ...p, autoNextSurah: !p.autoNextSurah }))
            }
            cloudAuth={cloudAuth}
            syncing={syncing}
            syncStatus={syncStatus}
            onGoogleCredential={handleGoogleCredential}
            onSyncNow={handleSyncNow}
            onLogout={handleLogout}
            murottalStats={murottalStats}
            tasbih={tasbih}
            customDzikirCount={customDzikir.length}
            globalStats={globalStats}
            onRefreshGlobalStats={handleRefreshGlobalStats}
            onReopenCover={() => setShowCover(true)}
          />
        )}
      </main>

      {/* Bottom 5-Slot Navigation Dock */}
      {!isFullscreen && (
        <nav
          aria-label="Navigasi utama"
          className="shrink-0 bg-[var(--surface-strong)] backdrop-blur-xl border-t border-[var(--border-subtle)] px-2 pt-1.5 pb-safe z-40 shadow-[0_-4px_20px_rgba(3,105,161,0.06)]"
        >
          <div className="max-w-[680px] mx-auto grid grid-cols-5 items-end gap-0.5">
            {navItems.map(({ id, label, Icon, center }) => {
              const active = activeTab === id;
              if (center) {
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className="flex flex-col items-center justify-center -mt-6 pb-1 cursor-pointer group"
                    aria-current={active ? 'page' : undefined}
                  >
                    <span
                      className={`w-[50px] h-[50px] rounded-[16px] flex items-center justify-center text-white border-[3px] border-white dark:border-slate-900 shadow-[0_8px_20px_rgba(2,132,199,0.34)] transition-transform active:scale-95 ${
                        active ? 'ring-2 ring-[var(--primary)]/35' : ''
                      }`}
                      style={{
                        background:
                          prefs.themeMode === 'theme-sepia'
                            ? 'linear-gradient(135deg, #d97706 0%, #92400e 100%)'
                            : 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #0369a1 100%)',
                      }}
                    >
                      {/* Tasbih Bead Ring Icon */}
                      <svg
                        viewBox="0 0 24 24"
                        className="w-6 h-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="5" r="1.5" />
                        <circle cx="16.9" cy="7.1" r="1.5" />
                        <circle cx="19" cy="12" r="1.5" />
                        <circle cx="16.9" cy="16.9" r="1.5" />
                        <circle cx="12" cy="19" r="1.5" />
                        <circle cx="7.1" cy="16.9" r="1.5" />
                        <circle cx="5" cy="12" r="1.5" />
                        <circle cx="7.1" cy="7.1" r="1.5" />
                      </svg>
                    </span>
                    <span
                      className={`mt-1 text-[10.5px] font-bold tracking-tight whitespace-nowrap ${
                        active ? 'text-[var(--primary-ink)]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                );
              }
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex flex-col items-center justify-center min-h-[44px] py-1 rounded-xl cursor-pointer transition-colors ${
                    active
                      ? 'text-[var(--primary-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.3 : 1.9} />
                  <span className="mt-1 text-[10.5px] font-bold tracking-tight whitespace-nowrap">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Modals */}
      <SurahModal
        open={surahModalOpen}
        surahList={surahList}
        currentSurahNo={currentSurah?.nomor ?? null}
        khatam={khatam}
        onClose={() => setSurahModalOpen(false)}
        onSelectSurah={(surahNo, ayatNo) => loadSurah(surahNo, ayatNo, false)}
      />

      <SearchModal
        open={searchModalOpen}
        currentSurah={currentSurah}
        onClose={() => setSearchModalOpen(false)}
        onJumpToAyat={(sNo, aNo) => loadSurah(sNo, aNo, false)}
      />

      <BookmarksModal
        open={bookmarksModalOpen}
        bookmarks={bookmarks}
        lastRead={lastRead}
        khatam={khatam}
        onClose={() => setBookmarksModalOpen(false)}
        onJumpToAyat={(sNo, aNo) => loadSurah(sNo, aNo, false)}
        onDeleteBookmark={(id) =>
          setBookmarks((prev) => prev.filter((b) => b.id !== id))
        }
        onChangeDailyTarget={(dailyTarget) =>
          setKhatam((p) => ({ ...p, dailyTarget }))
        }
        onToggleJuzComplete={(juz) =>
          setKhatam((p) => ({
            ...p,
            completedJuz: { ...p.completedJuz, [juz]: !p.completedJuz[juz] },
          }))
        }
      />

      <TafsirModal
        open={tafsirModal.open}
        surahName={currentSurah?.namaLatin || ''}
        ayat={tafsirModal.ayat}
        tafsirText={tafsirModal.text}
        loading={tafsirModal.loading}
        onClose={() => setTafsirModal((p) => ({ ...p, open: false }))}
      />

      <QuizModal
        open={quizModalOpen}
        currentSurah={currentSurah}
        onClose={() => setQuizModalOpen(false)}
        onJumpToAyat={(sNo, aNo) => loadSurah(sNo, aNo, false)}
        onPauseMurottal={() => setPauseMurottalSignal((n) => n + 1)}
      />

      <RuqyahModal
        open={ruqyahModalOpen}
        qari={prefs.ruqyahQari}
        onChangeQari={(ruqyahQari) => setPrefs((p) => ({ ...p, ruqyahQari }))}
        onClose={() => setRuqyahModalOpen(false)}
        onPauseMurottal={() => setPauseMurottalSignal((n) => n + 1)}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[60] rounded-full bg-slate-900/92 text-white border border-white/15 px-4 py-2 text-[12px] font-semibold shadow-xl backdrop-blur-md whitespace-nowrap max-w-[90vw] truncate pointer-events-none"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
