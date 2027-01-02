import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Sparkles, User, X } from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { AdzanAlertManager } from './components/AdzanAlertManager';
import { BekamView } from './components/BekamView';
import {
  readAdzanSettings,
  writeAdzanSettings,
  type AdzanSettings,
} from './utils/adzan';
import {
  cleanSunClock,
  DEFAULT_SUN_TIMES,
  getThemeColorMeta,
  readCachedSunTimes,
  resolveEffectiveTheme,
  writeCachedSunTimes,
  type SunTimesInfo,
} from './utils/sunTheme';
import { INDONESIAN_CITIES } from './data/learningContent';
import { DashboardHomeView } from './components/DashboardHomeView';
import { DzikirView } from './components/DzikirView';
import { GuideView, RamadhanView } from './components/GuideView';
import { HadithQuizView } from './components/HadithQuizView';
import { InboxView } from './components/InboxView';
import { IqraView } from './components/IqraView';
import { JadwalView } from './components/JadwalView';
import { BookmarksModal } from './components/modals/BookmarksModal';
import { IOSInstallModal } from './components/modals/IOSInstallModal';
import { LoginModal } from './components/modals/LoginModal';
import { NotificationsModal } from './components/modals/NotificationsModal';
import { PublisherPageModal } from './components/modals/PublisherPageModal';
import { GlobalLiveSearchModal } from './components/modals/GlobalLiveSearchModal';
import { SearchModal } from './components/modals/SearchModal';
import { ShareToProfileModal } from './components/modals/ShareToProfileModal';
import { SurahModal } from './components/modals/SurahModal';
import { TafsirModal } from './components/modals/TafsirModal';
import { MushafView } from './components/MushafView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QiblaView } from './components/QiblaView';
import { QuestView } from './components/QuestView';
import { QuranQuizView } from './components/QuranQuizView';
import { RuqyahMiniPlayer } from './components/RuqyahMiniPlayer';
import { RuqyahView } from './components/RuqyahView';
import {
  INITIAL_MUROTTAL_MINI_PLAYER_STATE,
  INITIAL_RUQYAH_MINI_PLAYER_STATE,
  type RuqyahMiniPlayerState,
} from './utils/audioHub';
import { sampleMushafAudioBands } from './utils/audioSpectrum';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SplashCover } from './components/SplashCover';
import { StatistikView } from './components/StatistikView';
import { StoriesView } from './components/StoriesView';
import { SupportModal, type InfoModalMode } from './components/SupportModal';
import { TasbihView } from './components/TasbihView';
import { UserProfileView } from './components/UserProfileView';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  AL_FATIHAH_FALLBACK,
  DEFAULT_CHANGELOG,
  DEFAULT_COMMUNITY_CONFIG,
  DEFAULT_MENU_BADGES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_MENU_ORDER,
  DEFAULT_PUBLISHER_CONFIG,
  DEFAULT_QR_CONFIG,
  DEFAULT_SEO_CONFIG,
  DEFAULT_SUPPORT_CONFIG,
  DOA_PRESETS,
  DZIKIR_PRESETS,
  EQURAN_API,
  MEMORIAL_INFO,
  QURAN_COM_API,
  SPEED_RATES,
  STORAGE_KEYS,
} from './data/constants';
import type {
  AppConfig,
  AppNotification,
  Ayat,
  BookmarkItem,
  ChapterAudioData,
  CloudAuth,
  CloudUser,
  DirectMessage,
  DzikirItem,
  DzikirVisibility,
  FontLevel,
  GlobalStats,
  KhatamState,
  LastRead,
  MenuBadge,
  MurottalStats,
  PublicUserProfile,
  PublisherPageId,
  QuizMode,
  ShareToProfilePayload,
  SurahDetail,
  SurahSummary,
  DzikirSubmission,
  TabId,
  TasbihState,
  ThemeMode,
  TransMode,
  UserPrefs,
  VerseTiming,
  WordData,
} from './types';
import {
  autoCollectExpiredQuests,
  computeLevelProgress,
  computeQuestMetrics,
  countClaimableQuests,
  DEFAULT_LEVELING_CONFIG,
  formatQuestStartTimeLabel,
  getActiveQuests,
  getCurrentWeekDateKeys,
  getQuestCurrentValue,
  isQuestClaimed,
  isQuestTimeLocked,
  mergeQuestStates,
  sanitizeLevelingConfig,
  sanitizeQuestState,
} from './utils/quests';
import {
  authenticateWithWorker,
  cancelDeleteRequestSubmission,
  claimAllQuestsOnWorker,
  claimQuestOnWorker,
  deleteMySubmission,
  fetchAppConfig,
  fetchMyProfile,
  fetchMySubmissions,
  fetchPublicSharedDzikir,
  fetchUserProfileDetail,
  fetchWorkerGlobalStats,
  fetchWorkerSync,
  logoutWorker,
  pushWorkerProgress,
  requestDeleteSubmission,
  setActiveShareAttribution,
  submitCommunityDzikir,
  subscribeUserStream,
  syncWorkerCustomDzikir,
} from './utils/cloudSync';
import { useQuestActivity } from './hooks/useQuestActivity';
import { isSafeAvatarUrl } from './utils/avatar';
import { applySeoToHead } from './utils/seo';
import {
  getTodayDateKey,
  getYesterdayDateKey,
  parseJwtPayload,
  readJsonStorage,
  resolveJuzBySurahAyat,
  writeJsonStorage,
} from './utils/helpers';

const DEFAULT_PREFS: UserPrefs = {
  themeMode: 'default',
  themeAutoMode: 'manual',
  fontLevel: 'font-md',
  transMode: 'trans-all',
  tajwidOn: true,
  tartilSyncMode: true,
  autoNextSurah: true,
  qariId: '7',
  speedRate: 1,
  ruqyahQari: '05',
  volume: 1,
};

const DEFAULT_TASBIH: TasbihState = {
  presetId: 'preset_1',
  count: 0,
  target: 33,
  countsMap: {},
  targetsMap: {},
  dailyCounts: {},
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

const THEME_ORDER: ThemeMode[] = [
  'default',
  'theme-liquid',
  'theme-blush',
  'theme-sage',
  'theme-sepia',
  'theme-night',
];
const FONT_ORDER: FontLevel[] = ['font-sm', 'font-md', 'font-lg'];
const TRANS_ORDER: TransMode[] = ['trans-all', 'trans-arti', 'trans-latin', 'trans-none'];

export default function App() {
  const initialDeepLink = useMemo(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const tabParam = (sp.get('tab') || '').trim();
      const itemParam = (sp.get('item') || '').trim();
      const doaParam = (sp.get('doa') || '').trim();
      const dzikirParam = (sp.get('dzikir') || '').trim();
      const userParam = (sp.get('user') || '').trim();
      const postParam = (sp.get('post') || '').trim();
      const surahParam = parseInt(sp.get('surah') || '', 10);
      const ayatParam = parseInt(sp.get('ayat') || '', 10);
      if (tabParam === 'profile' && userParam) {
        return {
          tab: 'profile' as TabId,
          itemId: null as string | null,
          profileUserId: userParam,
          profilePostId: postParam,
          surahNo: 0,
          ayatNo: 0,
        };
      }
      if (tabParam === 'quran' && Number.isFinite(surahParam) && surahParam >= 1 && surahParam <= 114) {
        return {
          tab: 'quran' as TabId,
          itemId: null as string | null,
          profileUserId: '',
          profilePostId: '',
          surahNo: surahParam,
          ayatNo: Number.isFinite(ayatParam) && ayatParam >= 1 ? ayatParam : 1,
        };
      }
      if (doaParam) {
        return { tab: 'doa' as TabId, itemId: doaParam, profileUserId: '', profilePostId: '', surahNo: 0, ayatNo: 0 };
      }
      if (dzikirParam) {
        return { tab: 'dzikir' as TabId, itemId: dzikirParam, profileUserId: '', profilePostId: '', surahNo: 0, ayatNo: 0 };
      }
      if ((tabParam === 'doa' || tabParam === 'dzikir') && itemParam) {
        return { tab: tabParam as TabId, itemId: itemParam, profileUserId: '', profilePostId: '', surahNo: 0, ayatNo: 0 };
      }
      if (tabParam === 'doa' || tabParam === 'dzikir') {
        return { tab: tabParam as TabId, itemId: null as string | null, profileUserId: '', profilePostId: '', surahNo: 0, ayatNo: 0 };
      }
    } catch {
      // Ignore URL parse issues
    }
    return null;
  }, []);

  // Do not block initial landing with a full-screen splash overlay so real publisher
  // content is immediately visible to visitors and search/AdSense crawlers.
  // Users can still reopen the memorial cover from Settings or Apa yang Baru.
  const [showCover, setShowCover] = useState(false);
  const [coverDataReady, setCoverDataReady] = useState(false);
  const [coverReopened, setCoverReopened] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>(() => initialDeepLink?.tab || 'home');
  const [selectedSocialItemId, setSelectedSocialItemId] = useState<string | null>(
    () => initialDeepLink?.itemId || null
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<string>(() => {
    try {
      return window.localStorage.getItem('lentera_city') || 'jakarta';
    } catch {
      return 'jakarta';
    }
  });
  const pwaInstall = usePWAInstall();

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

  // Persistent background Ruqyah player & floating mini media player
  const [ruqyahMounted, setRuqyahMounted] = useState(false);
  const [ruqyahPlayer, setRuqyahPlayer] = useState<RuqyahMiniPlayerState>(
    INITIAL_RUQYAH_MINI_PLAYER_STATE
  );
  const [ruqyahToggleSig, setRuqyahToggleSig] = useState(0);
  const [ruqyahStopSig, setRuqyahStopSig] = useState(0);
  const [ruqyahPrevSig, setRuqyahPrevSig] = useState(0);
  const [ruqyahNextSig, setRuqyahNextSig] = useState(0);
  const [ruqyahSeekReq, setRuqyahSeekReq] = useState<{ id: number; time: number } | null>(null);
  const ruqyahSeekSeqRef = useRef(0);

  // Persistent background Murottal Al-Qur'an player & floating mini media player
  const [mushafMounted, setMushafMounted] = useState(false);
  const [murottalPlayer, setMurottalPlayer] = useState<RuqyahMiniPlayerState>(
    INITIAL_MUROTTAL_MINI_PLAYER_STATE
  );
  const [murottalToggleSig, setMurottalToggleSig] = useState(0);
  const [murottalStopSig, setMurottalStopSig] = useState(0);
  const [murottalPrevSig, setMurottalPrevSig] = useState(0);
  const [murottalNextSig, setMurottalNextSig] = useState(0);
  const [murottalSeekReq, setMurottalSeekReq] = useState<{ id: number; time: number } | null>(null);
  const murottalSeekSeqRef = useRef(0);
  const [lastMiniPlayerSource, setLastMiniPlayerSource] = useState<'ruqyah' | 'mushaf' | null>(
    null
  );

  useEffect(() => {
    if (activeTab === 'ruqyah') {
      setRuqyahMounted(true);
    }
    if (activeTab === 'quran') {
      setMushafMounted(true);
    }
  }, [activeTab]);

  useEffect(() => {
    if (ruqyahPlayer.isPlaying) {
      setLastMiniPlayerSource('ruqyah');
    }
  }, [ruqyahPlayer.isPlaying]);

  useEffect(() => {
    if (murottalPlayer.isPlaying) {
      setLastMiniPlayerSource('mushaf');
    }
  }, [murottalPlayer.isPlaying]);

  const canShowRuqyahMini =
    ruqyahPlayer.active && activeTab !== 'ruqyah' && !showCover;
  const canShowMurottalMini =
    murottalPlayer.active && activeTab !== 'quran' && !showCover;

  const showRuqyahMiniPlayer =
    canShowRuqyahMini &&
    (!canShowMurottalMini ||
      ruqyahPlayer.isPlaying ||
      (!murottalPlayer.isPlaying && lastMiniPlayerSource !== 'mushaf'));

  const showMurottalMiniPlayer = canShowMurottalMini && !showRuqyahMiniPlayer;

  const handleRuqyahSeek = useCallback((time: number) => {
    ruqyahSeekSeqRef.current += 1;
    setRuqyahSeekReq({ id: ruqyahSeekSeqRef.current, time });
  }, []);

  const handleMurottalSeek = useCallback((time: number) => {
    murottalSeekSeqRef.current += 1;
    setMurottalSeekReq({ id: murottalSeekSeqRef.current, time });
  }, []);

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
  const [sharedPublicDzikir, setSharedPublicDzikir] = useState<DzikirItem[]>([]);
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
  const [appConfig, setAppConfig] = useState<AppConfig>({
    announcement: {
      enabled: true,
      title: "Belajar Iqra' lebih interaktif cobain deh!",
      message: 'Klik menu Iqra & tajwid -> Latihan Baca Iqra Jilid 1-6...',
    },
    changelog: {
      ...DEFAULT_CHANGELOG,
      items: DEFAULT_CHANGELOG.items.map((item) => ({ ...item })),
    },
    doaList: [],
    support: { ...DEFAULT_SUPPORT_CONFIG },
    memorial: {
      badge: MEMORIAL_INFO.badge,
      headerSubtitle: MEMORIAL_INFO.headerSubtitle,
      arabicFull: MEMORIAL_INFO.arabicFull,
      heading: MEMORIAL_INFO.heading,
      name: MEMORIAL_INFO.name,
      birth: MEMORIAL_INFO.birth,
      death: MEMORIAL_INFO.death,
      prayer: MEMORIAL_INFO.prayer,
      fatihah: MEMORIAL_INFO.fatihah,
      loaderSeconds: MEMORIAL_INFO.loaderSeconds,
    },
    menuOrder: DEFAULT_MENU_ORDER.map((item) => ({ ...item })),
    seo: { ...DEFAULT_SEO_CONFIG },
    community: { ...DEFAULT_COMMUNITY_CONFIG },
    leveling: { ...DEFAULT_LEVELING_CONFIG },
    publisher: { ...DEFAULT_PUBLISHER_CONFIG },
    qr: { ...DEFAULT_QR_CONFIG },
  });
  const [publisherModalPage, setPublisherModalPage] = useState<PublisherPageId | null>(null);
  const isAdmin = Boolean(cloudAuth.user?.isAdmin);
  const [mySubmissions, setMySubmissions] = useState<DzikirSubmission[]>([]);
  const [unreadDm, setUnreadDm] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifRefreshKey, setNotifRefreshKey] = useState(0);
  const [inboxPeerId, setInboxPeerId] = useState<string | null>(null);
  const [activeProfileTarget, setActiveProfileTarget] = useState<PublicUserProfile | null>(() =>
    initialDeepLink?.profileUserId
      ? { id: initialDeepLink.profileUserId, name: 'Pengguna', picture: '' }
      : null
  );
  const [activeProfilePostId, setActiveProfilePostId] = useState<string | null>(
    () => initialDeepLink?.profilePostId || null
  );
  const [profileReturnTab, setProfileReturnTab] = useState<TabId>('home');
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);
  const [shareToProfilePayload, setShareToProfilePayload] =
    useState<ShareToProfilePayload | null>(null);
  const [socialRefreshKey, setSocialRefreshKey] = useState(0);
  const [socialInitialSubTab, setSocialInitialSubTab] = useState<'stats' | 'friends' | 'blocked'>('stats');
  const [adminFocus, setAdminFocus] = useState<{
    section: 'overview' | 'doa';
    doaSubTab: 'catalog' | 'submissions';
    key: number;
  } | null>(null);
  const [liveDmCounter, setLiveDmCounter] = useState(0);
  const [dmClearedCounter, setDmClearedCounter] = useState(0);
  const [lastIncomingDm, setLastIncomingDm] = useState<DirectMessage | null>(null);
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const showToastRef = useRef<(msg: string) => void>(() => {});
  const {
    questState,
    setQuestState,
    questDayKey,
    recordMurottalQuestTick,
    handleAyatVerified,
    handleCheatDetected,
  } = useQuestActivity({ surahList, showToastRef });

  const handleUnreadChange = useCallback((counts: { unreadDm: number; unreadNotif: number }) => {
    setUnreadDm(counts.unreadDm);
    setUnreadNotif(counts.unreadNotif);
  }, []);

  // Sharer attribution when opening a shared link (?ref=<userId>&by=<name>)
  const [sharedByBanner, setSharedByBanner] = useState<PublicUserProfile | null>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const refId = (sp.get('ref') || '').trim().slice(0, 80);
      const byName = (sp.get('by') || '').trim().slice(0, 60);
      if (!refId && !byName) return null;
      return {
        id: refId,
        name: byName || 'Pengguna LenteraAyat',
        picture: '',
      };
    } catch {
      return null;
    }
  });

  useEffect(() => {
    setActiveShareAttribution(cloudAuth.user || null);
  }, [cloudAuth.user]);

  useEffect(() => {
    const refId = sharedByBanner?.id;
    const token = cloudAuth.token;
    if (!refId || !token) return;
    let cancelled = false;
    fetchUserProfileDetail(token, refId)
      .then((res) => {
        if (cancelled || !res?.profile) return;
        setSharedByBanner((prev) =>
          prev && prev.id === refId
            ? {
                id: res.profile.id,
                name: res.profile.name || prev.name,
                picture: res.profile.picture || '',
                isAdmin: res.profile.isAdmin,
              }
            : prev
        );
      })
      .catch(() => {
        // Keep fallback name from ?by= param when guest/offline
      });
    return () => {
      cancelled = true;
    };
  }, [sharedByBanner?.id, cloudAuth.token]);

  const handleProfileUpdated = useCallback((updatedUser: CloudUser) => {
    setCloudAuth((prev) => ({
      ...prev,
      user: prev.user ? { ...prev.user, ...updatedUser } : updatedUser,
    }));
  }, []);

  const refreshMySubmissions = useCallback(async (token: string) => {
    if (!token) {
      setMySubmissions([]);
      return;
    }
    const list = await fetchMySubmissions(token);
    setMySubmissions(list);
  }, []);

  useEffect(() => {
    if (cloudAuth.token) {
      refreshMySubmissions(cloudAuth.token);
      fetchMyProfile(cloudAuth.token)
        .then((res) => {
          if (!res) return;
          handleProfileUpdated(res.user);
          setUnreadDm(res.unread.unreadDm);
          setUnreadNotif(res.unread.unreadNotif);
        })
        .catch(() => {});
      const unsubscribe = subscribeUserStream(cloudAuth.token, {
        onUnread: (counts) => {
          setUnreadDm(counts.unreadDm);
          setUnreadNotif(counts.unreadNotif);
        },
        onNotification: (payload) => {
          setUnreadDm(payload.unreadDm);
          setUnreadNotif(payload.unreadNotif);
          setNotifRefreshKey((k) => k + 1);
          if (payload.notification.title) {
            showToastRef.current(payload.notification.title);
          }
        },
        onDirectMessage: (payload) => {
          setUnreadDm(payload.unreadDm);
          setUnreadNotif(payload.unreadNotif);
          setLastIncomingDm(payload.message);
          setLiveDmCounter((c) => c + 1);
          if (activeTabRef.current !== 'inbox' && payload.message.senderId !== cloudAuth.user?.id) {
            showToastRef.current(`Pesan baru dari ${payload.message.senderName}`);
          }
        },
        onDmCleared: (counts) => {
          setUnreadDm(counts.unreadDm);
          setUnreadNotif(counts.unreadNotif);
          setDmClearedCounter((c) => c + 1);
          if (activeTabRef.current === 'inbox') {
            showToastRef.current('Riwayat chat telah dibersihkan oleh Admin.');
          }
        },
      });
      return unsubscribe;
    } else {
      setMySubmissions([]);
      setUnreadDm(0);
      setUnreadNotif(0);
    }
  }, [cloudAuth.token, cloudAuth.user?.id, handleProfileUpdated, refreshMySubmissions]);

  // Modals
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [surahModalOpen, setSurahModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [liveSearchOpen, setLiveSearchOpen] = useState(false);
  const [bookmarksModalOpen, setBookmarksModalOpen] = useState(false);
  const [adzanSettings, setAdzanSettings] = useState<AdzanSettings>(() => readAdzanSettings());
  const [adzanTestSignal, setAdzanTestSignal] = useState(0);
  const [adzanStopSignal] = useState(0);

  useEffect(() => {
    writeAdzanSettings(adzanSettings);
  }, [adzanSettings]);
  const [quizInitialMode, setQuizInitialMode] = useState<QuizMode>('mix');
  const [infoModal, setInfoModal] = useState<{
    open: boolean;
    mode: InfoModalMode;
    comingSoonTitle?: string;
  }>({ open: false, mode: 'support' });

  // Global Ctrl+K / Cmd+K shortcut for live search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showCover) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setLiveSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCover]);

  useEffect(() => {
    if (!appConfig.seo) return;
    const adSafeTabs = new Set<TabId>([
      'home',
      'quran',
      'iqra',
      'doa',
      'dzikir',
      'ruqyah',
      'umroh',
      'sholat',
      'jenazah',
      'kisah_nabi',
      'kisah_sahabat',
      'hadits',
      'kuis',
      'ramadhan',
    ]);
    const allowAds =
      !showCover &&
      !loginModalOpen &&
      !notificationsOpen &&
      !infoModal.open &&
      adSafeTabs.has(activeTab);
    applySeoToHead(appConfig.seo, {
      allowAds,
      publisherName: appConfig.publisher?.siteName,
      publisherUrl: appConfig.publisher?.siteUrl,
      contactEmail: appConfig.publisher?.contactEmail,
    });
  }, [
    appConfig.seo,
    appConfig.publisher?.siteName,
    appConfig.publisher?.siteUrl,
    appConfig.publisher?.contactEmail,
    activeTab,
    showCover,
    loginModalOpen,
    notificationsOpen,
    infoModal.open,
  ]);

  const [tafsirModal, setTafsirModal] = useState<{
    open: boolean;
    ayat: Ayat | null;
    text: string;
    loading: boolean;
  }>({ open: false, ayat: null, text: '', loading: false });
  const tafsirCacheRef = useRef<Record<number, Record<number, string>>>({});

  // Top Notification Toast (all notifications including Dzikir target tercapai)
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const isMilestone = /tercapai|masyaallah|alhamdulillah|khatam|selesai|selamat/i.test(msg);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), isMilestone ? 4200 : 3000);
  }, []);
  showToastRef.current = showToast;

  // Combined Doa & Dzikir items (presets overridden by admin + admin/community + user custom)
  const adminDoaMeta = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of appConfig.doaList || []) {
      if (d.hidden) continue;
      map[d.id] = d.category || (d.kind === 'dzikir' ? 'Dzikir & Wirid' : 'Doa Harian');
    }
    return map;
  }, [appConfig.doaList]);

  const { doaItems, dzikirItems } = useMemo(() => {
    const overrideMap = new Map<string, (typeof appConfig.doaList)[number]>();
    const builtinIds = new Set<string>([
      ...DOA_PRESETS.map((p) => p.id),
      ...DZIKIR_PRESETS.map((p) => p.id),
    ]);
    for (const d of appConfig.doaList || []) {
      overrideMap.set(d.id, d);
    }

    const resolvedBuiltinDoa: DzikirItem[] = [];
    for (const preset of DOA_PRESETS) {
      const ov = overrideMap.get(preset.id);
      if (ov?.hidden) continue;
      resolvedBuiltinDoa.push(
        ov
          ? {
              ...preset,
              title: ov.title || preset.title,
              arab: ov.arab,
              latin: ov.latin,
              arti: ov.arti,
              target: ov.target || preset.target,
              category: ov.category,
              source: 'builtin',
              kind: 'doa',
              isCustom: false,
            }
          : { ...preset, source: 'builtin', kind: 'doa', isCustom: false }
      );
    }

    const resolvedBuiltinDzikir: DzikirItem[] = [];
    for (const preset of DZIKIR_PRESETS) {
      const ov = overrideMap.get(preset.id);
      if (ov?.hidden) continue;
      resolvedBuiltinDzikir.push(
        ov
          ? {
              ...preset,
              title: ov.title || preset.title,
              arab: ov.arab,
              latin: ov.latin,
              arti: ov.arti,
              target: ov.target || preset.target,
              category: ov.category,
              source: 'builtin',
              kind: 'dzikir',
              isCustom: false,
            }
          : { ...preset, source: 'builtin', kind: 'dzikir', isCustom: false }
      );
    }

    const adminDoa: DzikirItem[] = [];
    const adminDzikir: DzikirItem[] = [];
    for (const d of appConfig.doaList || []) {
      if (builtinIds.has(d.id) || d.hidden) continue;
      const catText = (d.category || '').toLowerCase();
      const isDzikirCat =
        d.kind === 'dzikir' ||
        (d.kind !== 'doa' && (catText.includes('dzikir') || catText.includes('wirid')));
      const item: DzikirItem = {
        id: d.id,
        title: d.title,
        arab: d.arab,
        latin: d.latin,
        arti: d.arti,
        target: d.target,
        isCustom: false,
        kind: isDzikirCat ? 'dzikir' : 'doa',
        category: d.category,
        source: d.source || 'admin',
        authorId: d.authorId,
        authorName: d.authorName,
        authorEmail: d.authorEmail,
        submissionId: d.submissionId,
      };
      if (isDzikirCat) adminDzikir.push(item);
      else adminDoa.push(item);
    }

    // Hide duplicate private custom copy when its submission is already approved & visible publicly
    const publishedSourceIds = new Set<string>();
    for (const sub of mySubmissions) {
      if (sub.status === 'approved' || sub.status === 'delete_requested') {
        publishedSourceIds.add(sub.sourceItemId);
      }
    }

    const visibleCustom = customDzikir.filter((item) => !publishedSourceIds.has(item.id));
    const customDoa = visibleCustom
      .filter((item) => item.kind === 'doa' || item.id.startsWith('custom_doa_'))
      .map((item) => ({ ...item, kind: 'doa' as const, isCustom: true, source: 'custom' as const }));
    const customDzk = visibleCustom
      .filter((item) => !(item.kind === 'doa' || item.id.startsWith('custom_doa_')))
      .map((item) => ({ ...item, kind: 'dzikir' as const, isCustom: true, source: 'custom' as const }));

    const myCustomIds = new Set(customDzikir.map((i) => i.id));
    const sharedDoa = sharedPublicDzikir.filter(
      (item) =>
        item.kind === 'doa' &&
        !(cloudAuth.user?.id && item.authorId === cloudAuth.user.id && myCustomIds.has(item.id))
    );
    const sharedDzk = sharedPublicDzikir.filter(
      (item) =>
        item.kind !== 'doa' &&
        !(cloudAuth.user?.id && item.authorId === cloudAuth.user.id && myCustomIds.has(item.id))
    );

    return {
      doaItems: [...resolvedBuiltinDoa, ...adminDoa, ...customDoa, ...sharedDoa],
      dzikirItems: [...resolvedBuiltinDzikir, ...adminDzikir, ...customDzk, ...sharedDzk],
    };
  }, [appConfig.doaList, customDzikir, mySubmissions, sharedPublicDzikir, cloudAuth.user?.id]);

  const themeAutoMode = prefs.themeAutoMode ?? 'manual';

  // Track OS prefers-color-scheme: dark
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  // Track today's city sunrise/sunset times for automatic sunset theme sync
  const [sunTimes, setSunTimes] = useState<SunTimesInfo | null>(() =>
    readCachedSunTimes(selectedCityId)
  );
  const [sunClockTick, setSunClockTick] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    const cached = readCachedSunTimes(selectedCityId);
    if (cached) setSunTimes(cached);

    const city = INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0];
    fetch(
      `https://api.aladhan.com/v1/timings?latitude=${city.lat}&longitude=${city.lng}&method=20`
    )
      .then((r) => r.json())
      .then((json: { data?: { timings?: { Sunrise?: string; Sunset?: string; Maghrib?: string } } }) => {
        if (!active || !json.data?.timings) return;
        const sunrise = cleanSunClock(json.data.timings.Sunrise) || DEFAULT_SUN_TIMES.sunrise;
        const sunset =
          cleanSunClock(json.data.timings.Sunset || json.data.timings.Maghrib) ||
          DEFAULT_SUN_TIMES.sunset;
        const info: SunTimesInfo = {
          dateKey: getTodayDateKey(),
          cityId: selectedCityId,
          sunrise,
          sunset,
        };
        setSunTimes(info);
        writeCachedSunTimes(info);
      })
      .catch(() => {
        // Keep cached or default sunrise/sunset times when offline
      });

    return () => {
      active = false;
    };
  }, [selectedCityId]);

  // Re-evaluate sunrise/sunset window every minute and when tab wakes up
  useEffect(() => {
    if (themeAutoMode !== 'sunset') return;
    const id = window.setInterval(() => setSunClockTick(Date.now()), 60000);
    const onWake = () => {
      if (document.visibilityState === 'visible') setSunClockTick(Date.now());
    };
    window.addEventListener('visibilitychange', onWake);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('visibilitychange', onWake);
    };
  }, [themeAutoMode]);

  const effectiveThemeMode = useMemo(
    () =>
      resolveEffectiveTheme({
        manualTheme: prefs.themeMode,
        autoMode: themeAutoMode,
        sunTimes,
        systemDark: systemPrefersDark,
        now: new Date(sunClockTick),
      }),
    [prefs.themeMode, themeAutoMode, sunTimes, systemPrefersDark, sunClockTick]
  );

  // Apply effective theme & font level classes on <html> + theme-color meta
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove(
      'theme-sepia',
      'theme-night',
      'theme-liquid',
      'theme-blush',
      'theme-sage',
      'dark'
    );
    if (effectiveThemeMode === 'theme-sepia') {
      html.classList.add('theme-sepia');
    } else if (
      effectiveThemeMode === 'theme-liquid' ||
      effectiveThemeMode === 'theme-blush' ||
      effectiveThemeMode === 'theme-sage'
    ) {
      html.classList.add(effectiveThemeMode);
    } else if (effectiveThemeMode === 'theme-night') {
      html.classList.add('theme-night', 'dark');
    }
    // Default 'Langit & Taman' pastoral poster theme stays bright (no .dark class)

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', getThemeColorMeta(effectiveThemeMode));
    }

    html.classList.remove('font-sm', 'font-md', 'font-lg');
    html.classList.add(prefs.fontLevel);
  }, [effectiveThemeMode, prefs.fontLevel]);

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
  useEffect(() => {
    try {
      window.localStorage.setItem('lentera_city', selectedCityId);
    } catch {
      // Ignore storage failure
    }
  }, [selectedCityId]);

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
    async (surahNo: number, ayatNo?: number, autoPlay = false, switchToQuran = true) => {
      setSurahLoading(true);
      setSurahLoadingText(`Memuat Surat ke-${surahNo}...`);
      if (switchToQuran) setActiveTab('quran');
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
        setCoverDataReady(true);
      } catch {
        if (surahNo === 1) {
          setCurrentSurah(AL_FATIHAH_FALLBACK);
          setCoverDataReady(true);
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
    fetch(`${EQURAN_API}/surat`)
      .then((r) => r.json())
      .then((res: { data?: SurahSummary[] }) => {
        if (res.data) setSurahList(res.data);
      })
      .catch(() => {});

    const startSurah = initialDeepLink?.surahNo || lastRead?.surahNo || 1;
    const startAyat = initialDeepLink?.surahNo
      ? initialDeepLink.ayatNo || 1
      : lastRead?.ayatNo || 1;
    loadSurah(startSurah, startAyat, false, false);

    fetchWorkerGlobalStats().then((stats) => {
      if (stats) setGlobalStats(stats);
    });
    fetchAppConfig().then((cfg) => {
      if (cfg) setAppConfig(cfg);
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

  // Exact midnight (00:00) daily rollover check + fallback interval
  useEffect(() => {
    const applyMidnightRollover = () => {
      const today = getTodayDateKey();
      setTasbih((prev) =>
        prev.lastResetDate !== today
          ? { ...prev, count: 0, countsMap: {}, lastResetDate: today }
          : prev
      );
      setKhatam((prev) =>
        prev.todayDate !== today ? { ...prev, todayDate: today, todayCount: 0 } : prev
      );
    };

    applyMidnightRollover();

    let midnightTimer: number | null = null;
    const scheduleNextMidnight = () => {
      const now = new Date();
      const next = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        250
      );
      const delayMs = Math.max(1000, next.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        applyMidnightRollover();
        scheduleNextMidnight();
      }, delayMs);
    };
    scheduleNextMidnight();

    const intervalId = window.setInterval(applyMidnightRollover, 30000);
    return () => {
      if (midnightTimer) window.clearTimeout(midnightTimer);
      window.clearInterval(intervalId);
    };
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

  const handleMurottalTick = useCallback(
    (
      deltaSec: number,
      meta?: { kind?: 'surah' | 'ruqyah'; surahNo?: number; ayatNo?: number }
    ) => {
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
      recordMurottalQuestTick(deltaSec, meta);
    },
    [recordMurottalQuestTick]
  );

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
    questState,
  });
  syncStateRef.current = {
    token: cloudAuth.token,
    bookmarks,
    lastRead,
    tasbih,
    murottalStats,
    khatam,
    prefs,
    questState,
  };
  const isPullingRef = useRef(false);
  const autoPushTimerRef = useRef<number | null>(null);
  const hasBootPulledRef = useRef(false);
  const hasDirtyCloudRef = useRef(false);
  const [cloudPullVersion, setCloudPullVersion] = useState(0);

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
      const pushRes = await pushWorkerProgress(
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
            volume: snap.prefs.volume ?? 1,
            murotalSeconds: snap.murottalStats.totalSec,
            khatam: snap.khatam,
            questState: snap.questState,
          },
        },
        useKeepalive
      );
      if (pushRes.questState) {
        const authQs = sanitizeQuestState(pushRes.questState);
        setQuestState((prev) => ({
          ...mergeQuestStates(prev, authQs),
          totalXp: authQs.totalXp,
          claimedDaily: authQs.claimedDaily,
          claimedWeekly: authQs.claimedWeekly,
        }));
      }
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
    [setQuestState]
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
              const mergedDailyCounts: Record<string, number> = {
                ...(prev.dailyCounts || {}),
              };
              const cloudDaily = (p.tasbih as TasbihState & { dailyCounts?: Record<string, number> }).dailyCounts;
              if (cloudDaily && typeof cloudDaily === 'object') {
                Object.entries(cloudDaily).forEach(([dayKey, val]) => {
                  const cv = Number(val) || 0;
                  const lv = Number(mergedDailyCounts[dayKey]) || 0;
                  mergedDailyCounts[dayKey] = Math.max(cv, lv);
                });
              }
              return {
                ...prev,
                presetId: nextPresetId,
                count: nextCount,
                target: nextTargets[nextPresetId] || prev.target,
                countsMap: nextCounts,
                targetsMap: nextTargets,
                dailyCounts: mergedDailyCounts,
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

          if (remotePrefs.questState && typeof remotePrefs.questState === 'object') {
            const rq = sanitizeQuestState(remotePrefs.questState);
            // Server is authoritative for XP and claimed quests when signed in
            setQuestState((prev) => ({
              ...mergeQuestStates(prev, rq),
              totalXp: rq.totalXp,
              claimedDaily: rq.claimedDaily,
              claimedWeekly: rq.claimedWeekly,
            }));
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
                remotePrefs.themeMode === 'theme-night' ||
                remotePrefs.themeMode === 'theme-liquid' ||
                remotePrefs.themeMode === 'theme-blush' ||
                remotePrefs.themeMode === 'theme-sage'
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
              volume:
                typeof remotePrefs.volume === 'number' &&
                remotePrefs.volume >= 0 &&
                remotePrefs.volume <= 1
                  ? remotePrefs.volume
                  : prev.volume ?? 1,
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

          if (typeof remote.isAdmin === 'boolean') {
            setCloudAuth((prev) =>
              prev.user && prev.user.isAdmin !== remote.isAdmin
                ? { ...prev, user: { ...prev.user, isAdmin: remote.isAdmin } }
                : prev
            );
          }

          const timeStr = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setSyncStatus(`Tersinkron ke server cloud • ${timeStr}`);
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
            setSyncStatus('Tersimpan lokal • Server cloud belum merespons');
          }
          return false;
        })
        .finally(() => {
          window.setTimeout(() => {
            isPullingRef.current = false;
            setCloudPullVersion((v) => v + 1);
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
          setSyncStatus(`Tersinkron ke server cloud • ${timeStr}`);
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
  }, [cloudAuth.token, bookmarks, lastRead, tasbih, murottalStats, khatam, prefs, questState, pushAllToCloud]);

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
    setSyncStatus('Menyinkronkan semua data ke server cloud...');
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
      showToast('Semua data tersinkron ke server cloud');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TOKEN_EXPIRED') {
        setCloudAuth({ token: '', user: null });
        setSyncStatus('Sesi Google habis, silakan masuk ulang');
        showToast('Sesi Google habis, silakan login ulang');
      } else if (msg.includes('DB_NOT_BOUND') || msg.includes('HTTP_503')) {
        const text = 'Layanan database cloud belum terhubung pada server.';
        setSyncStatus(text);
        showToast('Database cloud belum tersedia');
      } else if (msg.includes('HTTP_404')) {
        const text = 'Layanan sinkronisasi belum aktif pada domain ini.';
        setSyncStatus(text);
        showToast('Layanan sinkronisasi tidak ditemukan');
      } else if (msg) {
        setSyncStatus(`Sinkronisasi gagal (${msg}) • Data tetap tersimpan lokal`);
        showToast('Sinkronisasi cloud gagal');
      } else {
        setSyncStatus('Sinkronisasi gagal • Data tetap tersimpan lokal');
        showToast('Sinkronisasi cloud gagal');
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

      setSyncStatus('Menyiapkan sesi akun...');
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
          setSyncStatus('Sesi cloud aktif (180 hari)');
          showToast(`Masuk sebagai ${nextUser.name} · Sinkron Cloud`);
          await applyRemoteSync(res.token, true, true);
          return;
        }
      } catch (err) {
        authErrMsg = err instanceof Error ? err.message : '';
      }

      setCloudAuth({ token: credential, user: fallbackUser });
      if (authErrMsg.includes('DB_NOT_BOUND') || authErrMsg.includes('HTTP_503')) {
        setSyncStatus(
          'Masuk Google lokal • Layanan database cloud belum tersedia.'
        );
      } else if (authErrMsg) {
        setSyncStatus(`Masuk Google lokal • Gagal membuat sesi cloud (${authErrMsg})`);
      } else {
        setSyncStatus('Masuk Google • Menyinkronkan ke server cloud...');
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

  // Tasbih handlers (Dzikir only)
  const handleSelectTasbihPreset = useCallback(
    (id: string) => {
      const found = dzikirItems.find((i) => i.id === id);
      if (!found) return;
      setTasbih((prev) => ({
        ...prev,
        presetId: id,
        count: prev.countsMap[id] || 0,
        target: prev.targetsMap[id] || found.target || 33,
      }));
    },
    [dzikirItems]
  );

  const handleTasbihIncrement = useCallback(() => {
    const today = getTodayDateKey();
    const activePresetId = tasbih.presetId;
    setTasbih((prev) => {
      const isNewDay = prev.lastResetDate !== today;
      const baseMap = isNewDay ? {} : prev.countsMap || {};
      const baseCount = isNewDay ? 0 : prev.count;
      const nextCount = baseCount + 1;
      const nextMap = { ...baseMap, [prev.presetId]: nextCount };
      const nextDaily = { ...(prev.dailyCounts || {}) };
      const existingToday = Number(nextDaily[today]) || 0;
      const countsSum = Object.values(nextMap).reduce((sum, v) => sum + (Number(v) || 0), 0);
      nextDaily[today] = Math.max(existingToday + 1, countsSum);
      return {
        ...prev,
        count: nextCount,
        countsMap: nextMap,
        dailyCounts: nextDaily,
        lastResetDate: today,
        lifetimeTotal: prev.lifetimeTotal + 1,
        updatedAt: Date.now(),
      };
    });
    if (activePresetId) {
      setQuestState((prev) => {
        const dayMap = { ...(prev.dailyDzikirById?.[today] || {}) };
        dayMap[activePresetId] = Number(dayMap[activePresetId] || 0) + 1;
        return sanitizeQuestState({
          ...prev,
          dailyDzikirById: {
            ...(prev.dailyDzikirById || {}),
            [today]: dayMap,
          },
          updatedAt: Date.now(),
        });
      });
    }
  }, [tasbih.presetId]);

  const handleTasbihDecrement = useCallback(() => {
    const today = getTodayDateKey();
    setTasbih((prev) => {
      if (prev.lastResetDate !== today) {
        return { ...prev, count: 0, countsMap: {}, lastResetDate: today };
      }
      if (prev.count <= 0) return prev;
      const nextCount = prev.count - 1;
      const nextDaily = { ...(prev.dailyCounts || {}) };
      if (typeof nextDaily[today] === 'number') {
        nextDaily[today] = Math.max(0, nextDaily[today] - 1);
      }
      return {
        ...prev,
        count: nextCount,
        countsMap: { ...prev.countsMap, [prev.presetId]: nextCount },
        dailyCounts: nextDaily,
        lastResetDate: today,
        lifetimeTotal: Math.max(0, prev.lifetimeTotal - 1),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const refreshSharedPublicDzikir = useCallback(async () => {
    const items = await fetchPublicSharedDzikir(undefined, cloudAuth.token);
    setSharedPublicDzikir(items);
  }, [cloudAuth.token]);

  useEffect(() => {
    refreshSharedPublicDzikir();
  }, [refreshSharedPublicDzikir]);

  const handleAddCustomDzikir = useCallback(
    (data: Omit<DzikirItem, 'id' | 'isCustom'>) => {
      const kind = data.kind === 'doa' ? 'doa' : 'dzikir';
      const visibility: DzikirVisibility = data.visibility || 'private';
      const item: DzikirItem = {
        ...data,
        kind,
        visibility,
        id: `custom_${kind}_${Date.now()}`,
        isCustom: true,
        createdAt: Date.now(),
      };
      setCustomDzikir((prev) => [item, ...prev]);
      if (cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, item, 'upsert').then((ok) => {
          if (ok && visibility === 'public') refreshSharedPublicDzikir();
        });
      }
      const visNote =
        visibility === 'public'
          ? ' (dibagikan ke publik & profil)'
          : visibility === 'profile'
            ? ' (dibagikan di profil)'
            : '';
      showToast(
        `"${item.title}" ditambahkan ke ${kind === 'doa' ? 'Doa-Doa' : 'Dzikir & Wirid'}${visNote}`
      );
    },
    [cloudAuth.token, refreshSharedPublicDzikir, showToast]
  );

  const handleUpdateCustomDzikir = useCallback(
    (id: string, data: Omit<DzikirItem, 'id' | 'isCustom'>) => {
      const existing = customDzikir.find((i) => i.id === id);
      const kind =
        data.kind === 'doa' || existing?.kind === 'doa' || id.startsWith('custom_doa_')
          ? 'doa'
          : 'dzikir';
      const visibility: DzikirVisibility = data.visibility || existing?.visibility || 'private';
      const updatedItem: DzikirItem = {
        ...existing,
        ...data,
        id,
        kind,
        visibility,
        target: kind === 'doa' ? 1 : Math.max(1, Math.min(10000, Number(data.target) || 33)),
        isCustom: true,
      };
      setCustomDzikir((prev) => prev.map((i) => (i.id === id ? updatedItem : i)));
      if (kind === 'dzikir') {
        setTasbih((prev) => {
          const nextTargetsMap = { ...prev.targetsMap, [id]: updatedItem.target };
          return {
            ...prev,
            target: prev.presetId === id ? updatedItem.target : prev.target,
            targetsMap: nextTargetsMap,
          };
        });
      }
      if (cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, updatedItem, 'upsert').then((ok) => {
          if (ok) refreshSharedPublicDzikir();
        });
      }
      showToast(
        `"${updatedItem.title}" diperbarui di ${kind === 'doa' ? 'Doa-Doa' : 'Dzikir & Wirid'}`
      );
    },
    [customDzikir, cloudAuth.token, refreshSharedPublicDzikir, showToast]
  );

  const handleChangeCustomVisibility = useCallback(
    (id: string, visibility: DzikirVisibility) => {
      const existing = customDzikir.find((i) => i.id === id);
      if (!existing) return;
      const updatedItem: DzikirItem = {
        ...existing,
        visibility,
        isCustom: true,
      };
      setCustomDzikir((prev) => prev.map((i) => (i.id === id ? updatedItem : i)));
      if (cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, updatedItem, 'upsert').then((ok) => {
          if (ok) refreshSharedPublicDzikir();
        });
      }
      showToast(
        visibility === 'public'
          ? `"${existing.title}" kini tampil publik & di profilmu`
          : visibility === 'profile'
            ? `"${existing.title}" kini dibagikan di profilmu`
            : `"${existing.title}" diubah menjadi Hanya Saya`
      );
    },
    [customDzikir, cloudAuth.token, refreshSharedPublicDzikir, showToast]
  );

  const handleAdoptSharedItem = useCallback(
    (source: DzikirItem) => {
      const kind: 'doa' | 'dzikir' = source.kind === 'doa' ? 'doa' : 'dzikir';
      const duplicate = customDzikir.find(
        (c) =>
          (c.kind === kind || (kind === 'doa' && c.id.startsWith('custom_doa_'))) &&
          c.title.trim().toLowerCase() === source.title.trim().toLowerCase() &&
          (c.arab || '').trim() === (source.arab || '').trim()
      );
      if (duplicate) {
        showToast(`"${source.title}" sudah ada di ${kind === 'doa' ? 'Doa' : 'Dzikir'} kustommu`);
        return;
      }
      const newItem: DzikirItem = {
        id: `custom_${kind}_${Date.now()}`,
        title: source.title,
        arab: source.arab || '',
        latin: source.latin || '',
        arti: source.arti || '',
        target: kind === 'doa' ? 1 : Math.max(1, Number(source.target) || 33),
        kind,
        visibility: 'private',
        isCustom: true,
        createdAt: Date.now(),
      };
      setCustomDzikir((prev) => [newItem, ...prev]);
      if (cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, newItem, 'upsert');
      }
      showToast(
        `"${source.title}" disimpan ke ${kind === 'doa' ? 'Doa' : 'Dzikir'} kustom milikmu`
      );
    },
    [customDzikir, cloudAuth.token, showToast]
  );

  const handleDeleteCustomDzikir = useCallback(
    async (id: string) => {
      const linkedSub = mySubmissions.find(
        (s) => s.sourceItemId === id && s.status !== 'deleted'
      );
      if (
        linkedSub &&
        (linkedSub.status === 'approved' || linkedSub.status === 'delete_requested')
      ) {
        showToast('Item sudah disetujui permanen. Gunakan tombol Ajukan Hapus.');
        return;
      }

      if (linkedSub && cloudAuth.token) {
        try {
          await deleteMySubmission(cloudAuth.token, linkedSub.id);
          setMySubmissions((prev) => prev.filter((s) => s.id !== linkedSub.id));
        } catch (err) {
          if (err instanceof Error && err.message.includes('403')) {
            showToast('Item sudah disetujui permanen. Gunakan tombol Ajukan Hapus.');
            return;
          }
        }
      }

      const found = customDzikir.find((i) => i.id === id);
      setCustomDzikir((prev) => prev.filter((i) => i.id !== id));
      if (found && cloudAuth.token) {
        syncWorkerCustomDzikir(cloudAuth.token, found, 'delete').then((ok) => {
          if (ok && found.visibility === 'public') refreshSharedPublicDzikir();
        });
      }
      showToast(
        found?.kind === 'doa' || id.startsWith('custom_doa_')
          ? 'Doa kustom dihapus'
          : 'Dzikir kustom dihapus'
      );
    },
    [customDzikir, mySubmissions, cloudAuth.token, refreshSharedPublicDzikir, showToast]
  );

  const handleShareSubmission = useCallback(
    async (item: DzikirItem) => {
      if (!cloudAuth.token) {
        showToast('Masuk dengan Google terlebih dahulu untuk mengajukan ke Admin');
        setLoginModalOpen(true);
        return;
      }
      const isPeerRequest = Boolean(
        item.isSharedCustom && item.authorId && item.authorId !== cloudAuth.user?.id
      );
      try {
        const sub = await submitCommunityDzikir(cloudAuth.token, {
          sourceItemId: item.id,
          ...(isPeerRequest ? { sourceOwnerId: item.authorId } : {}),
          kind: item.kind === 'dzikir' ? 'dzikir' : 'doa',
          category: item.category || (item.kind === 'dzikir' ? 'Dzikir & Wirid' : 'Doa Harian'),
          title: item.title,
          arab: item.arab,
          latin: item.latin,
          arti: item.arti,
          target: item.target,
        });
        if (!isPeerRequest) {
          setMySubmissions((prev) => {
            const rest = prev.filter((s) => s.id !== sub.id && s.sourceItemId !== sub.sourceItemId);
            return [sub, ...rest];
          });
        }
        showToast(
          isPeerRequest
            ? `"${item.title}" diusulkan ke Admin untuk dijadikan permanen`
            : `"${item.title}" diajukan untuk ditinjau & disetujui Admin`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('ALREADY_PENDING')) {
          showToast('Bacaan ini sudah sedang menunggu tinjauan Admin');
        } else if (msg.includes('ALREADY_APPROVED') || msg.includes('409')) {
          showToast('Item ini sudah disetujui dan tampil publik permanen');
        } else if (msg.includes('ITEM_PRIVATE')) {
          showToast('Bacaan ini tidak lagi dibagikan oleh pemiliknya');
        } else {
          showToast('Gagal mengajukan doa/dzikir ke server');
        }
      }
    },
    [cloudAuth.token, cloudAuth.user?.id, showToast]
  );

  const handleRequestDeleteSubmission = useCallback(
    async (submissionId: string, reason: string) => {
      if (!cloudAuth.token) {
        showToast('Silakan masuk dengan Google terlebih dahulu');
        setLoginModalOpen(true);
        return;
      }
      try {
        const updated = await requestDeleteSubmission(cloudAuth.token, submissionId, reason);
        setMySubmissions((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s))
        );
        showToast('Permintaan hapus dikirim ke Admin');
      } catch {
        showToast('Gagal mengirim permintaan hapus');
      }
    },
    [cloudAuth.token, showToast]
  );

  const handleCancelDeleteRequest = useCallback(
    async (submissionId: string) => {
      if (!cloudAuth.token) return;
      try {
        const updated = await cancelDeleteRequestSubmission(cloudAuth.token, submissionId);
        setMySubmissions((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s))
        );
        showToast('Permintaan hapus dibatalkan');
      } catch {
        showToast('Gagal membatalkan permintaan hapus');
      }
    },
    [cloudAuth.token, showToast]
  );

  const handleInstallApp = useCallback(async () => {
    const outcome = await pwaInstall.triggerInstall();
    if (outcome === 'accepted') {
      showToast('LenteraAyat berhasil dipasang di perangkat Anda');
    } else if (outcome === 'manual') {
      showToast('Buka menu browser lalu pilih "Tambahkan ke layar utama"');
    }
  }, [pwaInstall, showToast]);

  const handleOpenComingSoon = useCallback((title: string) => {
    setInfoModal({ open: true, mode: 'coming_soon', comingSoonTitle: title });
  }, []);

  const menuBadgeMap = useMemo(() => {
    const map = new Map<string, MenuBadge>();
    for (const item of appConfig.menuOrder || []) {
      if (item.badge === 'none' || item.badge === 'new' || item.badge === 'coming_soon') {
        map.set(item.id, item.badge);
      }
    }
    return map;
  }, [appConfig.menuOrder]);

  const getMenuBadge = useCallback(
    (menuId: string): MenuBadge =>
      menuBadgeMap.get(menuId) ?? DEFAULT_MENU_BADGES[menuId] ?? 'none',
    [menuBadgeMap]
  );

  const menuLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of DEFAULT_MENU_ITEMS) {
      map.set(item.id, item.label);
    }
    return map;
  }, []);

  const guardMenuAccess = useCallback(
    (menuId: string, action: () => void, fallbackTitle?: string) => {
      if (getMenuBadge(menuId) === 'coming_soon') {
        if (!isAdmin) {
          handleOpenComingSoon(fallbackTitle || menuLabelMap.get(menuId) || 'ini');
          return;
        }
        showToast('Mode pratinjau admin: menu ini berlabel Coming Soon');
      }
      action();
    },
    [getMenuBadge, isAdmin, handleOpenComingSoon, menuLabelMap, showToast]
  );

  const handleSelectTab = useCallback(
    (tab: TabId) => {
      const tabToMenuId: Partial<Record<TabId, string>> = {
        quran: 'quran',
        iqra: 'iqra',
        doa: 'doa',
        dzikir: 'dzikir',
        ruqyah: 'ruqyah',
        hadits: 'kuis_hadits',
        ramadhan: 'ramadhan',
        kiblat: 'kiblat',
        umroh: 'umroh',
        sholat: 'sholat',
        jenazah: 'jenazah',
        kisah_nabi: 'kisah_nabi',
        kisah_sahabat: 'kisah_sahabat',
      };
      const menuId =
        tab === 'kuis'
          ? quizInitialMode === 'puzzle'
            ? 'susun_ayat'
            : 'kuis_ayat'
          : tabToMenuId[tab];
      if (!menuId) {
        setActiveTab(tab);
        return;
      }
      guardMenuAccess(menuId, () => setActiveTab(tab));
    },
    [guardMenuAccess, quizInitialMode]
  );

  const openUserProfile = useCallback((profile: PublicUserProfile, postId?: string) => {
    setProfileReturnTab((prev) =>
      activeTabRef.current !== 'profile' ? activeTabRef.current : prev
    );
    setActiveProfileTarget(profile);
    setActiveProfilePostId(postId || null);
    setActiveTab('profile');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'profile');
      url.searchParams.set('user', profile.id);
      if (postId) url.searchParams.set('post', postId);
      else url.searchParams.delete('post');
      url.searchParams.delete('item');
      url.searchParams.delete('doa');
      url.searchParams.delete('dzikir');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
  }, []);

  const openOwnProfile = useCallback(() => {
    if (!cloudAuth.user || !cloudAuth.user.id) {
      setLoginModalOpen(true);
      return;
    }
    openUserProfile({
      id: cloudAuth.user.id,
      name: cloudAuth.user.name,
      picture: cloudAuth.user.picture || '',
      isAdmin: cloudAuth.user.isAdmin,
    });
  }, [cloudAuth.user, openUserProfile]);

  useEffect(() => {
    if (isAdmin) return;
    if (activeTab === 'home' || activeTab === 'statistik' || activeTab === 'quest' || activeTab === 'admin' || activeTab === 'settings' || activeTab === 'inbox' || activeTab === 'profile') return;
    const tabToMenuId: Partial<Record<TabId, string>> = {
      quran: 'quran',
      iqra: 'iqra',
      doa: 'doa',
      dzikir: 'dzikir',
      ruqyah: 'ruqyah',
      hadits: 'kuis_hadits',
      ramadhan: 'ramadhan',
      kiblat: 'kiblat',
      umroh: 'umroh',
      sholat: 'sholat',
      jenazah: 'jenazah',
      kisah_nabi: 'kisah_nabi',
      kisah_sahabat: 'kisah_sahabat',
      kuis: quizInitialMode === 'puzzle' ? 'susun_ayat' : 'kuis_ayat',
    };
    const menuId = tabToMenuId[activeTab];
    if (menuId && getMenuBadge(menuId) === 'coming_soon') {
      setActiveTab('home');
    }
  }, [activeTab, getMenuBadge, isAdmin, quizInitialMode]);

  const handleOpenSusunAyat = useCallback(() => {
    guardMenuAccess('susun_ayat', () => {
      setQuizInitialMode('puzzle');
      setActiveTab('kuis');
    });
  }, [guardMenuAccess]);

  const handleOpenQuiz = useCallback(() => {
    guardMenuAccess('kuis_ayat', () => {
      setQuizInitialMode('mix');
      setActiveTab('kuis');
    });
  }, [guardMenuAccess]);

  const handleOpenRuqyah = useCallback(() => {
    guardMenuAccess('ruqyah', () => {
      setActiveTab('ruqyah');
    });
  }, [guardMenuAccess]);

  const handleOpenSupport = useCallback(() => {
    guardMenuAccess('support', () => {
      setInfoModal({ open: true, mode: 'support' });
    });
  }, [guardMenuAccess]);

  const levelingConfig = useMemo(
    () => sanitizeLevelingConfig(appConfig.leveling),
    [appConfig.leveling]
  );

  // Auto-collect completed quests from previous days/weeks after reset (even if never clicked manually).
  // When signed in, waits until the initial cloud pull finishes to avoid double-granting across devices.
  useEffect(() => {
    if (!levelingConfig.enabled) return;
    // Signed-in accounts validate and grant XP exclusively via the server claim endpoints.
    if (cloudAuth.token) return;
    const now = new Date();
    const result = autoCollectExpiredQuests(
      questState,
      tasbih,
      murottalStats,
      levelingConfig,
      now
    );
    if (result.collectedCount === 0) return;

    const prevLv = computeLevelProgress(questState.totalXp, levelingConfig).level;
    const nextLv = computeLevelProgress(result.nextState.totalXp, levelingConfig).level;
    setQuestState(result.nextState);

    if (nextLv > prevLv) {
      showToast(
        `${result.collectedCount} quest selesai otomatis diklaim (+${result.gainedXp} XP) · Naik ke Level ${nextLv}!`
      );
    } else {
      showToast(
        `${result.collectedCount} quest selesai sebelumnya otomatis diklaim (+${result.gainedXp} XP)`
      );
    }
  }, [
    questDayKey,
    cloudAuth.token,
    cloudPullVersion,
    levelingConfig,
    questState,
    tasbih,
    murottalStats,
    showToast,
  ]);

  const claimableQuestsCount = useMemo(
    () =>
      levelingConfig.enabled
        ? countClaimableQuests(questState, tasbih, murottalStats, new Date(), levelingConfig)
        : 0,
    [levelingConfig, questState, tasbih, murottalStats, questDayKey]
  );

  const navStats = useMemo(() => {
    const now = new Date();
    const weekKeys = getCurrentWeekDateKeys(now);
    const shortDays = ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'];
    const fullDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
    const jsDay = now.getDay();
    const todayIndex = jsDay === 0 ? 6 : jsDay - 1;

    const dzikirVals = weekKeys.map((k) =>
      Math.max(0, Math.floor(Number(tasbih.dailyCounts?.[k] || 0)))
    );
    const murottalVals = weekKeys.map((k) =>
      Math.max(0, Math.round(Number(murottalStats.dailySec?.[k] || 0) / 60))
    );
    const useMurottal =
      dzikirVals.every((v) => v === 0) && murottalVals.some((v) => v > 0);
    const vals = useMurottal ? murottalVals : dzikirVals;

    const todayVal = vals[todayIndex] || 0;
    const prevVal = todayIndex > 0 ? vals[todayIndex - 1] || 0 : 0;
    const deltaPct =
      prevVal > 0 ? Math.round(((todayVal - prevVal) / prevVal) * 100) : null;

    const activeDefs = levelingConfig.enabled ? getActiveQuests(levelingConfig, now) : [];
    const dailyDefs = activeDefs.filter((q) => q.period === 'daily');
    const metrics = computeQuestMetrics(questState, tasbih, murottalStats, now);
    let missionDone = 0;
    for (const def of dailyDefs) {
      if (isQuestClaimed(def, questState, metrics) || getQuestCurrentValue(def, metrics) >= def.target) {
        missionDone += 1;
      }
    }

    const currentJuz = lastRead?.surahNo
      ? resolveJuzBySurahAyat(lastRead.surahNo, lastRead.ayatNo || 1)
      : 1;
    const userLevel = computeLevelProgress(questState.totalXp, levelingConfig).level;

    return {
      weeklySeries: weekKeys.map((_, idx) => ({
        short: shortDays[idx],
        full: fullDays[idx],
        val: vals[idx],
      })),
      metricLabel: useMurottal ? 'Murottal' : 'Dzikir',
      metricUnit: useMurottal ? 'mnt' : 'kali',
      todayIndex,
      deltaPct,
      missionDone,
      missionTotal: dailyDefs.length,
      streak: Math.max(0, Math.floor(Number(khatam.streak || 0))),
      currentJuz,
      userLevel,
    };
  }, [khatam.streak, lastRead, levelingConfig, murottalStats, questDayKey, questState, tasbih]);

  const handleClaimQuest = useCallback(
    async (questId: string) => {
      if (!levelingConfig.enabled) {
        showToast('Sistem Quest sedang dinonaktifkan sementara oleh Admin.');
        return;
      }
      const now = new Date();
      const activeDefs = getActiveQuests(levelingConfig, now);
      const def = activeDefs.find((q) => q.id === questId);
      if (!def) return;
      if (isQuestTimeLocked(def, now)) {
        showToast(`Quest ini baru tersedia pukul ${formatQuestStartTimeLabel(def.startTime)}.`);
        return;
      }
      const metrics = computeQuestMetrics(questState, tasbih, murottalStats, now);
      if (isQuestClaimed(def, questState, metrics)) return;
      if (getQuestCurrentValue(def, metrics) < def.target) return;

      if (cloudAuth.token) {
        try {
          await pushAllToCloud(cloudAuth.token);
          const result = await claimQuestOnWorker(cloudAuth.token, questId);
          setQuestState(sanitizeQuestState(result.questState));
          if (result.level > result.prevLevel) {
            try {
              navigator.vibrate?.([120, 60, 180]);
            } catch {
              // Ignore unsupported vibrate
            }
            showToast(`Selamat! Naik ke Level ${result.level} (+${result.gainedXp} XP)`);
          } else {
            showToast(`Quest terverifikasi server! +${result.gainedXp} XP ditambahkan`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('ALREADY_CLAIMED')) showToast('Quest ini sudah diklaim sebelumnya.');
          else if (msg.includes('QUEST_INCOMPLETE')) showToast('Progres quest belum terverifikasi penuh di server.');
          else if (msg.includes('QUEST_LOCKED')) showToast('Quest belum dibuka untuk jam ini.');
          else if (msg.includes('LEVELING_DISABLED')) showToast('Sistem Quest sedang dinonaktifkan sementara oleh Admin.');
          else showToast('Gagal memvalidasi klaim quest ke server. Coba lagi.');
        }
        return;
      }

      const prevLv = computeLevelProgress(questState.totalXp, levelingConfig).level;
      const nextXp = questState.totalXp + def.rewardXp;
      const nextLv = computeLevelProgress(nextXp, levelingConfig).level;

      setQuestState((prev) =>
        sanitizeQuestState({
          ...prev,
          totalXp: prev.totalXp + def.rewardXp,
          claimedDaily:
            def.period === 'daily'
              ? {
                  ...prev.claimedDaily,
                  [metrics.todayKey]: [...(prev.claimedDaily[metrics.todayKey] || []), def.id],
                }
              : prev.claimedDaily,
          claimedWeekly:
            def.period === 'weekly'
              ? {
                  ...prev.claimedWeekly,
                  [metrics.weekKey]: [...(prev.claimedWeekly[metrics.weekKey] || []), def.id],
                }
              : prev.claimedWeekly,
          updatedAt: Date.now(),
        })
      );

      if (nextLv > prevLv) {
        try {
          navigator.vibrate?.([120, 60, 180]);
        } catch {
          // Ignore unsupported vibrate
        }
        showToast(`Selamat! Naik ke Level ${nextLv} (+${def.rewardXp} XP)`);
      } else {
        showToast(`Quest selesai! +${def.rewardXp} XP ditambahkan`);
      }
    },
    [cloudAuth.token, levelingConfig, pushAllToCloud, questState, setQuestState, tasbih, murottalStats, showToast]
  );

  const handleClaimAllQuests = useCallback(async () => {
    if (!levelingConfig.enabled) {
      showToast('Sistem Quest sedang dinonaktifkan sementara oleh Admin.');
      return;
    }
    const now = new Date();
    const activeDefs = getActiveQuests(levelingConfig, now);
    const metrics = computeQuestMetrics(questState, tasbih, murottalStats, now);
    const ready = activeDefs.filter(
      (def) =>
        !isQuestTimeLocked(def, now) &&
        !isQuestClaimed(def, questState, metrics) &&
        getQuestCurrentValue(def, metrics) >= def.target
    );
    if (ready.length === 0) return;

    if (cloudAuth.token) {
      try {
        await pushAllToCloud(cloudAuth.token);
        const result = await claimAllQuestsOnWorker(cloudAuth.token);
        setQuestState(sanitizeQuestState(result.questState));
        if (result.level > result.prevLevel) {
          try {
            navigator.vibrate?.([120, 60, 180]);
          } catch {
            // Ignore unsupported vibrate
          }
          showToast(
            `Selamat! Naik ke Level ${result.level} (${result.claimedIds.length} quest · +${result.gainedXp} XP)`
          );
        } else {
          showToast(
            `Alhamdulillah! ${result.claimedIds.length} quest diklaim (+${result.gainedXp} XP)`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('NOTHING_TO_CLAIM')) showToast('Belum ada quest yang siap diklaim di server.');
        else if (msg.includes('LEVELING_DISABLED')) showToast('Sistem Quest sedang dinonaktifkan sementara oleh Admin.');
        else showToast('Gagal memvalidasi klaim quest ke server. Coba lagi.');
      }
      return;
    }

    const gainedXp = ready.reduce((sum, q) => sum + q.rewardXp, 0);
    const prevLv = computeLevelProgress(questState.totalXp, levelingConfig).level;
    const nextLv = computeLevelProgress(questState.totalXp + gainedXp, levelingConfig).level;
    const dailyIds = ready.filter((q) => q.period === 'daily').map((q) => q.id);
    const weeklyIds = ready.filter((q) => q.period === 'weekly').map((q) => q.id);

    setQuestState((prev) =>
      sanitizeQuestState({
        ...prev,
        totalXp: prev.totalXp + gainedXp,
        claimedDaily:
          dailyIds.length > 0
            ? {
                ...prev.claimedDaily,
                [metrics.todayKey]: [...(prev.claimedDaily[metrics.todayKey] || []), ...dailyIds],
              }
            : prev.claimedDaily,
        claimedWeekly:
          weeklyIds.length > 0
            ? {
                ...prev.claimedWeekly,
                [metrics.weekKey]: [...(prev.claimedWeekly[metrics.weekKey] || []), ...weeklyIds],
              }
            : prev.claimedWeekly,
        updatedAt: Date.now(),
      })
    );

    if (nextLv > prevLv) {
      try {
        navigator.vibrate?.([120, 60, 180]);
      } catch {
        // Ignore unsupported vibrate
      }
      showToast(`Selamat! Naik ke Level ${nextLv} (${ready.length} quest · +${gainedXp} XP)`);
    } else {
      showToast(`Alhamdulillah! ${ready.length} quest diklaim (+${gainedXp} XP)`);
    }
  }, [cloudAuth.token, levelingConfig, pushAllToCloud, questState, setQuestState, tasbih, murottalStats, showToast]);

  const handleOpenChangelog = useCallback(() => {
    setInfoModal({ open: true, mode: 'changelog' });
  }, []);

  return (
    <div
      className={`h-[100dvh] w-full flex flex-col lg:flex-row overflow-hidden relative ${
        !isFullscreen && !showCover ? 'lg:p-4 lg:gap-4' : ''
      }`}
    >
      {/* Glass Neu Ambient Background Layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{ background: 'var(--bg-grad)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-islamic-pattern opacity-80"
      />
      {(effectiveThemeMode === 'theme-liquid' ||
        effectiveThemeMode === 'theme-blush' ||
        effectiveThemeMode === 'theme-sage') && (
        <div aria-hidden="true" className="ambient-bg">
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
        </div>
      )}
      {effectiveThemeMode === 'default' && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-[38rem] rounded-full bg-[#fff8dc]/55 blur-[95px]" />
          <svg
            className="cloud-slow absolute top-10 left-[6%] w-40 sm:w-56 text-white/65"
            viewBox="0 0 220 72"
            fill="currentColor"
          >
            <path d="M36 62h148c16 0 28-11 28-25 0-13-10-23-23-24-5-10-16-16-29-16-14 0-26 8-31 19-4-2-9-3-14-3-13 0-24 9-27 21-3-1-6-2-9-2-12 0-22 9-23 20-9 1-16 8-16 17 0 1 0 2 0 3h16z" />
          </svg>
          <svg
            className="cloud-slower absolute top-28 right-[4%] w-32 sm:w-44 text-white/55"
            viewBox="0 0 220 72"
            fill="currentColor"
          >
            <path d="M36 62h148c16 0 28-11 28-25 0-13-10-23-23-24-5-10-16-16-29-16-14 0-26 8-31 19-4-2-9-3-14-3-13 0-24 9-27 21-3-1-6-2-9-2-12 0-22 9-23 20-9 1-16 8-16 17 0 1 0 2 0 3h16z" />
          </svg>
          <svg
            className="cloud-slow absolute top-[44%] left-[-3%] w-28 sm:w-40 text-white/40 hidden md:block"
            viewBox="0 0 220 72"
            fill="currentColor"
          >
            <path d="M36 62h148c16 0 28-11 28-25 0-13-10-23-23-24-5-10-16-16-29-16-14 0-26 8-31 19-4-2-9-3-14-3-13 0-24 9-27 21-3-1-6-2-9-2-12 0-22 9-23 20-9 1-16 8-16 17 0 1 0 2 0 3h16z" />
          </svg>
          <div className="absolute -bottom-28 right-0 h-80 w-[34rem] rounded-full bg-[#b7d98c]/30 blur-[110px]" />
          <div className="absolute -bottom-24 -left-16 h-72 w-80 rounded-full bg-[#9ec8a8]/28 blur-[100px]" />
        </div>
      )}
      {effectiveThemeMode === 'theme-night' && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -top-28 -left-24 z-0 h-96 w-96 rounded-full bg-teal-400/18 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-16 right-10 z-0 h-[28rem] w-[28rem] rounded-full bg-emerald-400/14 blur-[125px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -bottom-32 left-1/3 z-0 h-96 w-96 rounded-full bg-amber-400/10 blur-[130px]"
          />
        </>
      )}

      {/* Splash Cover */}
      <SplashCover
        visible={showCover}
        dataReady={coverDataReady}
        skipAnimation={coverReopened}
        themeMode={effectiveThemeMode}
        memorialConfig={appConfig.memorial}
        onEnter={() => setShowCover(false)}
      />

      {/* Left Sidebar + Mobile Top Bar — hidden until SplashCover closes */}
      {!isFullscreen && !showCover && (
        <Sidebar
          activeTab={activeTab}
          quizInitialMode={quizInitialMode}
          mobileOpen={mobileSidebarOpen}
          onToggleMobile={() => setMobileSidebarOpen((v) => !v)}
          onSelectTab={handleSelectTab}
          onOpenSusunAyat={handleOpenSusunAyat}
          onOpenQuiz={handleOpenQuiz}
          onOpenRuqyah={handleOpenRuqyah}
          onOpenSupport={handleOpenSupport}
          onOpenChangelog={handleOpenChangelog}
          onInstallApp={handleInstallApp}
          isInstalled={pwaInstall.isStandalone}
          isDarkTheme={effectiveThemeMode === 'theme-night'}
          onToggleTheme={() => {
            const isDark = effectiveThemeMode === 'theme-night';
            setPrefs((p) => ({
              ...p,
              themeMode: isDark ? 'default' : 'theme-night',
              themeAutoMode: 'manual',
            }));
            showToast(isDark ? 'Mode terang aktif' : 'Mode Obsidian aktif');
          }}
          cloudAuth={cloudAuth}
          isAdmin={isAdmin}
          appVersion={appConfig.changelog.version}
          headerSubtitle={appConfig.memorial.headerSubtitle}
          menuOrder={appConfig.menuOrder}
          navStats={navStats}
          onOpenAccount={() => setActiveTab('settings')}
          onOpenProfile={openOwnProfile}
          onOpenLogin={() => setLoginModalOpen(true)}
          unreadDm={unreadDm}
          unreadNotif={unreadNotif}
          claimableQuests={claimableQuestsCount}
          onOpenInbox={() => {
            if (!cloudAuth.token) {
              setLoginModalOpen(true);
              return;
            }
            setActiveTab('inbox');
          }}
          onOpenNotifications={() => {
            if (!cloudAuth.token) {
              setLoginModalOpen(true);
              return;
            }
            setNotificationsOpen(true);
          }}
          onOpenSearch={() => setLiveSearchOpen(true)}
        />
      )}

      {/* Main Active View */}
      {!showCover && (
      <main
        className={`flex-1 min-w-0 min-h-0 overflow-hidden relative z-10 ${
          !isFullscreen ? 'la-main-with-mobile-nav' : ''
        } ${showRuqyahMiniPlayer || showMurottalMiniPlayer ? 'la-has-mini-player' : ''}`}
      >
        {activeTab === 'home' && (
          <DashboardHomeView
            selectedCityId={selectedCityId}
            onChangeCity={setSelectedCityId}
            cloudAuth={cloudAuth}
            isAdmin={isAdmin}
            lastRead={lastRead}
            khatam={khatam}
            announcement={appConfig.announcement}
            menuOrder={appConfig.menuOrder}
            onSelectTab={handleSelectTab}
            onOpenSusunAyat={handleOpenSusunAyat}
            onOpenQuiz={handleOpenQuiz}
            onOpenRuqyah={handleOpenRuqyah}
            onOpenSupport={handleOpenSupport}
            onOpenComingSoon={handleOpenComingSoon}
            onOpenAccount={() => setActiveTab('settings')}
            onOpenLogin={() => setLoginModalOpen(true)}
            onResumeLastRead={(surahNo, ayatNo) =>
              guardMenuAccess('quran', () => {
                setActiveTab('quran');
                loadSurah(surahNo, ayatNo, false);
              })
            }
            qari={prefs.ruqyahQari}
            onChangeQari={(ruqyahQari) => setPrefs((p) => ({ ...p, ruqyahQari }))}
            volume={prefs.volume ?? 1}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
            onOpenDoaDetail={(doaPresetId) => {
              guardMenuAccess('doa', () => {
                setActiveTab('doa');
                setSelectedSocialItemId(doaPresetId || null);
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', 'doa');
                  if (doaPresetId) url.searchParams.set('item', doaPresetId);
                  else url.searchParams.delete('item');
                  window.history.replaceState({}, '', url.toString());
                } catch {
                  // Ignore history errors
                }
              });
            }}
            onPauseMurottal={() => setPauseMurottalSignal((n) => n + 1)}
            onMurottalTick={handleMurottalTick}
            tajwidOn={prefs.tajwidOn}
            onToggleTajwid={() => setPrefs((p) => ({ ...p, tajwidOn: !p.tajwidOn }))}
            tartilSyncMode={prefs.tartilSyncMode}
            onToggleTartilSync={() =>
              setPrefs((p) => ({ ...p, tartilSyncMode: !p.tartilSyncMode }))
            }
            onShareToProfile={(payload) => setShareToProfilePayload(payload)}
            publisher={appConfig.publisher}
            onOpenPublisherPage={(page) => setPublisherModalPage(page)}
            onToast={showToast}
            adzanEnabled={adzanSettings.enabled}
            onTestAdzan={() => setAdzanTestSignal((n) => n + 1)}
            claimableQuestsCount={claimableQuestsCount}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPanelView
            cloudAuth={cloudAuth}
            isAdmin={isAdmin}
            surahList={surahList}
            onConfigUpdated={setAppConfig}
            onBack={() => setActiveTab('quran')}
            onOpenAccount={() =>
              cloudAuth.user ? setActiveTab('settings') : setLoginModalOpen(true)
            }
            onOpenSocialItem={(kind, itemId) => {
              setActiveTab(kind);
              setSelectedSocialItemId(itemId);
              try {
                const url = new URL(window.location.href);
                url.searchParams.set('tab', kind);
                url.searchParams.set('item', itemId);
                window.history.replaceState({}, '', url.toString());
              } catch {
                // Ignore history errors
              }
            }}
            initialSection={adminFocus?.section}
            initialDoaSubTab={adminFocus?.doaSubTab}
            focusKey={adminFocus?.key}
            onToast={showToast}
          />
        )}

        {activeTab === 'iqra' && <IqraView onBack={() => setActiveTab('home')} />}

        {(ruqyahMounted || activeTab === 'ruqyah') && (
          <RuqyahView
            visible={activeTab === 'ruqyah'}
            qari={prefs.ruqyahQari}
            onChangeQari={(ruqyahQari) => setPrefs((p) => ({ ...p, ruqyahQari }))}
            volume={prefs.volume ?? 1}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
            tajwidOn={prefs.tajwidOn}
            onToggleTajwid={() => setPrefs((p) => ({ ...p, tajwidOn: !p.tajwidOn }))}
            tartilSyncMode={prefs.tartilSyncMode}
            onToggleTartilSync={() =>
              setPrefs((p) => ({ ...p, tartilSyncMode: !p.tartilSyncMode }))
            }
            onBack={() => setActiveTab('home')}
            onPauseMurottal={() => setPauseMurottalSignal((n) => n + 1)}
            onMurottalTick={handleMurottalTick}
            externalToggleSignal={ruqyahToggleSig}
            externalStopSignal={ruqyahStopSig}
            externalPrevSignal={ruqyahPrevSig}
            externalNextSignal={ruqyahNextSig}
            externalSeekRequest={ruqyahSeekReq}
            onPlayerStateChange={setRuqyahPlayer}
          />
        )}

        {activeTab === 'kuis' && (
          <QuranQuizView
            currentSurah={currentSurah}
            initialMode={quizInitialMode}
            volume={prefs.volume ?? 1}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
            onBack={() => setActiveTab('home')}
            onJumpToAyat={(sNo, aNo) => loadSurah(sNo, aNo, false)}
            onPauseMurottal={() => setPauseMurottalSignal((n) => n + 1)}
            onMurottalTick={handleMurottalTick}
          />
        )}

        {activeTab === 'hadits' && <HadithQuizView onBack={() => setActiveTab('home')} />}

        {activeTab === 'kiblat' && (
          <QiblaView
            selectedCityId={selectedCityId}
            onChangeCity={setSelectedCityId}
            onBack={() => setActiveTab('home')}
            onToast={showToast}
          />
        )}

        {activeTab === 'ramadhan' && (
          <RamadhanView
            selectedCityId={selectedCityId}
            khatam={khatam}
            onToggleJuz={(juz) =>
              setKhatam((p) => ({
                ...p,
                completedJuz: { ...p.completedJuz, [juz]: !p.completedJuz[juz] },
              }))
            }
            onChangeDailyTarget={(dailyTarget) =>
              setKhatam((p) => ({ ...p, dailyTarget }))
            }
            onSelectTab={handleSelectTab}
            onBack={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'bekam' && (
          <BekamView onBack={() => setActiveTab('home')} onToast={showToast} />
        )}

        {(activeTab === 'umroh' || activeTab === 'sholat' || activeTab === 'jenazah') && (
          <GuideView guideId={activeTab} onBack={() => setActiveTab('home')} />
        )}

        {(activeTab === 'kisah_nabi' || activeTab === 'kisah_sahabat') && (
          <StoriesView
            mode={activeTab === 'kisah_nabi' ? 'nabi' : 'sahabat'}
            qari={prefs.ruqyahQari}
            onChangeQari={(ruqyahQari) => setPrefs((p) => ({ ...p, ruqyahQari }))}
            volume={prefs.volume ?? 1}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
            tajwidOn={prefs.tajwidOn}
            onToggleTajwid={() => setPrefs((p) => ({ ...p, tajwidOn: !p.tajwidOn }))}
            onJumpToAyat={(sNo, aNo) => loadSurah(sNo, aNo, false)}
            onPauseMurottal={() => setPauseMurottalSignal((n) => n + 1)}
            onMurottalTick={handleMurottalTick}
            onBack={() => setActiveTab('home')}
          />
        )}

        {(mushafMounted || activeTab === 'quran') && (
          <MushafView
            visible={activeTab === 'quran'}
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
            themeMode={effectiveThemeMode}
            onCycleTheme={() =>
              setPrefs((p) => ({
                ...p,
                themeAutoMode: 'manual',
                themeMode:
                  THEME_ORDER[(THEME_ORDER.indexOf(effectiveThemeMode) + 1) % THEME_ORDER.length],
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
            volume={prefs.volume ?? 1}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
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
            onMurottalTick={handleMurottalTick}
            onAyatVerified={handleAyatVerified}
            onCheatDetected={handleCheatDetected}
            verifiedAyatNumbers={
              currentSurah
                ? questState.dailySurahVerifiedAyat?.[getTodayDateKey()]?.[
                    String(currentSurah.nomor)
                  ] || []
                : []
            }
            onShareToProfile={(payload) => setShareToProfilePayload(payload)}
            onToast={showToast}
            pauseSignal={pauseMurottalSignal}
            externalToggleSignal={murottalToggleSig}
            externalStopSignal={murottalStopSig}
            externalPrevSignal={murottalPrevSig}
            externalNextSignal={murottalNextSig}
            externalSeekRequest={murottalSeekReq}
            onPlayerStateChange={setMurottalPlayer}
          />
        )}

        {activeTab === 'jadwal' && (
          <JadwalView
            onToast={showToast}
            adzanSettings={adzanSettings}
            onChangeAdzanSettings={setAdzanSettings}
            onTestAdzan={() => setAdzanTestSignal((n) => n + 1)}
          />
        )}

        {activeTab === 'tasbih' && (
          <TasbihView
            items={dzikirItems}
            tasbih={tasbih}
            themeMode={effectiveThemeMode}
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

        {(activeTab === 'doa' || activeTab === 'dzikir') && (
          <DzikirView
            key={activeTab}
            mode={activeTab}
            items={activeTab === 'doa' ? doaItems : dzikirItems}
            adminDoaMeta={adminDoaMeta}
            mySubmissions={mySubmissions}
            token={cloudAuth.token}
            currentUserId={cloudAuth.user?.id}
            currentUserName={cloudAuth.user?.name}
            currentUserPicture={cloudAuth.user?.picture}
            isAdmin={isAdmin}
            isLoggedIn={Boolean(cloudAuth.token)}
            selectedItemId={selectedSocialItemId}
            onSelectItem={(id) => {
              setSelectedSocialItemId(id);
              try {
                const url = new URL(window.location.href);
                if (id) {
                  url.searchParams.set('tab', activeTab);
                  url.searchParams.set('item', id);
                } else {
                  url.searchParams.delete('item');
                  url.searchParams.delete('doa');
                  url.searchParams.delete('dzikir');
                }
                window.history.replaceState({}, '', url.toString());
              } catch {
                // Ignore history errors
              }
            }}
            onRequireLogin={() => setLoginModalOpen(true)}
            onAddCustom={handleAddCustomDzikir}
            onUpdateCustom={handleUpdateCustomDzikir}
            onDeleteCustom={handleDeleteCustomDzikir}
            onShareSubmission={handleShareSubmission}
            onAdoptSharedItem={handleAdoptSharedItem}
            onChangeCustomVisibility={handleChangeCustomVisibility}
            onRequestDeleteSubmission={handleRequestDeleteSubmission}
            onCancelDeleteRequest={handleCancelDeleteRequest}
            onOpenInTasbih={
              activeTab === 'dzikir'
                ? (id) => {
                    handleSelectTasbihPreset(id);
                    setActiveTab('tasbih');
                  }
                : undefined
            }
            onOpenTasbihPage={
              activeTab === 'dzikir' ? () => setActiveTab('tasbih') : undefined
            }
            onSwitchMode={(nextMode) => {
              setSelectedSocialItemId(null);
              setActiveTab(nextMode);
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('item');
                url.searchParams.delete('doa');
                url.searchParams.delete('dzikir');
                url.searchParams.set('tab', nextMode);
                window.history.replaceState({}, '', url.toString());
              } catch {
                // Ignore history errors
              }
            }}
            commentsEnabled={appConfig.community?.commentsEnabled !== false}
            commentInitialCount={appConfig.community?.commentsInitialCount}
            replyInitialCount={appConfig.community?.repliesInitialCount}
            commentLoadMoreStep={appConfig.community?.commentsLoadMoreStep}
            commentBanUntil={cloudAuth.user?.moderation?.commentBanUntil || 0}
            commentBanReason={cloudAuth.user?.moderation?.banReason || ''}
            onOpenUserProfile={openUserProfile}
            onShareToProfile={(payload) => setShareToProfilePayload(payload)}
            onToast={showToast}
          />
        )}

        {activeTab === 'inbox' && (
          <InboxView
            cloudAuth={cloudAuth}
            initialPeerId={inboxPeerId}
            dmEnabled={appConfig.community?.dmEnabled !== false}
            liveDmCounter={liveDmCounter}
            dmClearedCounter={dmClearedCounter}
            lastIncomingDm={lastIncomingDm}
            onClearInitialPeer={() => setInboxPeerId(null)}
            onUnreadChange={handleUnreadChange}
            onOpenUserProfile={openUserProfile}
            onRequireLogin={() => setLoginModalOpen(true)}
            onToast={showToast}
          />
        )}

        {activeTab === 'profile' && (
          <UserProfileView
            key={`${activeProfileTarget?.id || 'self'}-${profileRefreshKey}`}
            targetProfile={activeProfileTarget}
            cloudAuth={cloudAuth}
            dmEnabled={appConfig.community?.dmEnabled !== false}
            commentsEnabled={appConfig.community?.commentsEnabled !== false}
            commentInitialCount={appConfig.community?.commentsInitialCount}
            replyInitialCount={appConfig.community?.repliesInitialCount}
            commentLoadMoreStep={appConfig.community?.commentsLoadMoreStep}
            focusPostId={activeProfilePostId}
            levelingConfig={levelingConfig}
            selfTotalXp={questState.totalXp}
            onOpenQuest={() => setActiveTab('quest')}
            onBack={() => {
              const target = profileReturnTab === 'profile' ? 'home' : profileReturnTab;
              setActiveProfilePostId(null);
              setActiveTab(target);
              try {
                const url = new URL(window.location.href);
                if (url.searchParams.get('tab') === 'profile') {
                  url.searchParams.delete('tab');
                  url.searchParams.delete('user');
                  url.searchParams.delete('post');
                  window.history.replaceState({}, '', url.toString());
                }
              } catch {
                // Ignore history errors
              }
            }}
            onOpenUserProfile={openUserProfile}
            onStartMessage={(profile) => {
              setInboxPeerId(profile.id);
              setActiveTab('inbox');
            }}
            onOpenSettings={(subTab) => {
              if (subTab) setSocialInitialSubTab(subTab);
              setSocialRefreshKey((k) => k + 1);
              setActiveTab('settings');
            }}
            onOpenAyatInMushaf={(surahNo, ayatNo) =>
              guardMenuAccess('quran', () => {
                setActiveTab('quran');
                loadSurah(surahNo, ayatNo, false);
              })
            }
            onOpenSocialItem={(kind, itemId) =>
              guardMenuAccess(kind, () => {
                setActiveTab(kind);
                setSelectedSocialItemId(itemId);
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', kind);
                  url.searchParams.set('item', itemId);
                  url.searchParams.delete('user');
                  window.history.replaceState({}, '', url.toString());
                } catch {
                  // Ignore history errors
                }
              })
            }
            onAdoptSharedItem={handleAdoptSharedItem}
            onRequestPermanentItem={handleShareSubmission}
            onChangeCustomVisibility={handleChangeCustomVisibility}
            onRequireLogin={() => setLoginModalOpen(true)}
            onProfileUpdated={handleProfileUpdated}
            onSocialMutated={() => setSocialRefreshKey((k) => k + 1)}
            onToast={showToast}
          />
        )}

        {activeTab === 'statistik' && (
          <StatistikView
            themeMode={effectiveThemeMode}
            murottalStats={murottalStats}
            tasbih={tasbih}
            khatam={khatam}
            customDzikirCount={customDzikir.length}
            globalStats={globalStats}
            onRefreshGlobalStats={handleRefreshGlobalStats}
            onUpdateDailyTarget={(dailyTarget) =>
              setKhatam((p) => ({ ...p, dailyTarget }))
            }
            onToggleJuzComplete={(juz) =>
              setKhatam((p) => ({
                ...p,
                completedJuz: { ...p.completedJuz, [juz]: !p.completedJuz[juz] },
              }))
            }
            onOpenQuran={() => handleSelectTab('quran')}
          />
        )}

        {activeTab === 'quest' && (
          <QuestView
            questState={questState}
            levelingConfig={levelingConfig}
            tasbih={tasbih}
            murottalStats={murottalStats}
            surahList={surahList}
            isLoggedIn={Boolean(cloudAuth.user)}
            onClaimQuest={handleClaimQuest}
            onClaimAll={handleClaimAllQuests}
            onNavigateTab={(tab) => handleSelectTab(tab)}
            onOpenSurah={(surahNo, ayatNo) =>
              guardMenuAccess('quran', () => {
                setActiveTab('quran');
                loadSurah(surahNo, ayatNo || 1, false);
              })
            }
            onOpenDzikirPreset={(presetId) => {
              handleSelectTasbihPreset(presetId);
              setActiveTab('tasbih');
            }}
            onOpenDoa={(doaId) => {
              guardMenuAccess('doa', () => {
                setActiveTab('doa');
                setSelectedSocialItemId(doaId || null);
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', 'doa');
                  if (doaId) url.searchParams.set('item', doaId);
                  else url.searchParams.delete('item');
                  window.history.replaceState({}, '', url.toString());
                } catch {
                  // Ignore history errors
                }
              });
            }}
            onOpenDzikirItem={(dzikirId) => {
              guardMenuAccess('dzikir', () => {
                setActiveTab('dzikir');
                setSelectedSocialItemId(dzikirId || null);
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', 'dzikir');
                  if (dzikirId) url.searchParams.set('item', dzikirId);
                  else url.searchParams.delete('item');
                  window.history.replaceState({}, '', url.toString());
                } catch {
                  // Ignore history errors
                }
              });
            }}
            onOpenProfile={openOwnProfile}
            onRequireLogin={() => setLoginModalOpen(true)}
            onBack={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            themeMode={effectiveThemeMode}
            themeAutoMode={themeAutoMode}
            sunTimes={sunTimes}
            onSetTheme={(themeMode) =>
              setPrefs((p) => ({ ...p, themeMode, themeAutoMode: 'manual' }))
            }
            onSetThemeAutoMode={(mode) => {
              setPrefs((p) => ({ ...p, themeAutoMode: mode }));
              if (mode === 'sunset') {
                const st = sunTimes || DEFAULT_SUN_TIMES;
                showToast(
                  `Tema otomatis mengikuti Terbit (${st.sunrise}) & Terbenam (${st.sunset})`
                );
              } else if (mode === 'system') {
                showToast('Tema otomatis mengikuti pengaturan Sistem perangkat');
              } else {
                showToast('Mode tema manual aktif');
              }
            }}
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
            isAdmin={isAdmin}
            onOpenAdmin={() => setActiveTab('admin')}
            onOpenStats={() => setActiveTab('statistik')}
            memorialConfig={appConfig.memorial}
            onRefreshGlobalStats={handleRefreshGlobalStats}
            onReopenCover={() => {
              setCoverReopened(true);
              setShowCover(true);
            }}
            communityConfig={appConfig.community}
            onProfileUpdated={handleProfileUpdated}
            onOpenUserProfile={openUserProfile}
            socialRefreshKey={socialRefreshKey}
            socialInitialSubTab={socialInitialSubTab}
            onToast={showToast}
            adzanSettings={adzanSettings}
            onChangeAdzanSettings={setAdzanSettings}
            onTestAdzan={() => setAdzanTestSignal((n) => n + 1)}
          />
        )}
      </main>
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

      <GlobalLiveSearchModal
        open={liveSearchOpen}
        surahList={surahList}
        currentSurah={currentSurah}
        doaItems={doaItems}
        dzikirItems={dzikirItems}
        onClose={() => setLiveSearchOpen(false)}
        onJumpToAyat={(sNo, aNo) =>
          guardMenuAccess('quran', () => {
            loadSurah(sNo, aNo, false);
          })
        }
        onOpenDoaOrDzikir={(kind, itemId) =>
          guardMenuAccess(kind, () => {
            setActiveTab(kind);
            setSelectedSocialItemId(itemId || null);
            try {
              const url = new URL(window.location.href);
              url.searchParams.set('tab', kind);
              if (itemId) url.searchParams.set('item', itemId);
              else url.searchParams.delete('item');
              window.history.replaceState({}, '', url.toString());
            } catch {
              // Ignore history errors
            }
          })
        }
        onSelectTab={handleSelectTab}
        onOpenSusunAyat={handleOpenSusunAyat}
        onOpenQuiz={handleOpenQuiz}
        onOpenRuqyah={handleOpenRuqyah}
        onOpenSupport={handleOpenSupport}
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

      {showRuqyahMiniPlayer && (
        <RuqyahMiniPlayer
          state={ruqyahPlayer}
          withSidebar={!isFullscreen}
          onOpenRuqyah={handleOpenRuqyah}
          onTogglePlay={() => setRuqyahToggleSig((n) => n + 1)}
          onPrev={() => setRuqyahPrevSig((n) => n + 1)}
          onNext={() => setRuqyahNextSig((n) => n + 1)}
          onSeek={handleRuqyahSeek}
          onClose={() => setRuqyahStopSig((n) => n + 1)}
        />
      )}

      {showMurottalMiniPlayer && (
        <RuqyahMiniPlayer
          state={murottalPlayer}
          withSidebar={!isFullscreen}
          sampler={sampleMushafAudioBands}
          ariaLabel="Pemutar mini Murottal Al-Qur'an"
          openTitle="Buka halaman Al-Qur'an"
          bufferingText="Memuat murottal..."
          fallbackSubtitle="Murottal Al-Qur'an"
          prevAriaLabel="Ayat sebelumnya"
          nextAriaLabel="Ayat berikutnya"
          playAriaLabel="Putar Murottal Al-Qur'an"
          pauseAriaLabel="Jeda Murottal Al-Qur'an"
          seekAriaLabel="Geser posisi audio murottal"
          closeAriaLabel="Hentikan & tutup pemutar murottal"
          onOpenRuqyah={() => setActiveTab('quran')}
          onTogglePlay={() => setMurottalToggleSig((n) => n + 1)}
          onPrev={() => setMurottalPrevSig((n) => n + 1)}
          onNext={() => setMurottalNextSig((n) => n + 1)}
          onSeek={handleMurottalSeek}
          onClose={() => setMurottalStopSig((n) => n + 1)}
        />
      )}

      <TafsirModal
        open={tafsirModal.open}
        surahName={currentSurah?.namaLatin || ''}
        ayat={tafsirModal.ayat}
        tafsirText={tafsirModal.text}
        loading={tafsirModal.loading}
        onClose={() => setTafsirModal((p) => ({ ...p, open: false }))}
      />

      <SupportModal
        open={infoModal.open}
        mode={infoModal.mode}
        comingSoonTitle={infoModal.comingSoonTitle}
        changelog={appConfig.changelog}
        support={appConfig.support}
        memorialConfig={appConfig.memorial}
        onClose={() => setInfoModal((p) => ({ ...p, open: false }))}
        onReopenCover={() => {
          setCoverReopened(true);
          setShowCover(true);
        }}
        onToast={showToast}
      />

      <LoginModal
        open={loginModalOpen}
        themeMode={effectiveThemeMode}
        cloudAuth={cloudAuth}
        syncing={syncing}
        syncStatus={syncStatus}
        onGoogleCredential={handleGoogleCredential}
        onClose={() => setLoginModalOpen(false)}
      />

      <IOSInstallModal
        open={pwaInstall.showIOSGuide}
        onClose={() => pwaInstall.setShowIOSGuide(false)}
      />

      <PublisherPageModal
        open={publisherModalPage !== null}
        pageId={publisherModalPage || 'tentang'}
        publisher={appConfig.publisher}
        onSelectPage={(page) => setPublisherModalPage(page)}
        onClose={() => setPublisherModalPage(null)}
      />

      <NotificationsModal
        open={notificationsOpen}
        cloudAuth={cloudAuth}
        isAdmin={isAdmin}
        refreshKey={notifRefreshKey}
        onClose={() => setNotificationsOpen(false)}
        onUnreadChange={handleUnreadChange}
        onConfigUpdated={setAppConfig}
        onSelectNotification={(notif: AppNotification) => {
          if (
            (notif.targetKind === 'admin_submission' || notif.targetKind === 'admin_delete') &&
            isAdmin
          ) {
            setAdminFocus({
              section: 'doa',
              doaSubTab: 'submissions',
              key: Date.now(),
            });
            setActiveTab('admin');
            return;
          }
          if (notif.targetKind === 'dm' && notif.targetPeerId) {
            setInboxPeerId(notif.targetPeerId);
            setActiveTab('inbox');
            return;
          }
          if ((notif.targetKind === 'doa' || notif.targetKind === 'dzikir') && notif.targetItemId) {
            setActiveTab(notif.targetKind);
            setSelectedSocialItemId(notif.targetItemId);
            try {
              const url = new URL(window.location.href);
              url.searchParams.set('tab', notif.targetKind);
              url.searchParams.set('item', notif.targetItemId);
              window.history.replaceState({}, '', url.toString());
            } catch {
              // Ignore history errors
            }
            return;
          }
          if (notif.targetKind === 'settings') {
            setActiveTab('settings');
            return;
          }
          if (notif.targetKind === 'friends') {
            setSocialInitialSubTab('friends');
            setSocialRefreshKey((k) => k + 1);
            setActiveTab('settings');
            return;
          }
          if (notif.targetKind === 'profile' && notif.targetPeerId) {
            openUserProfile(
              {
                id: notif.targetPeerId,
                name: notif.actorName || 'Pengguna',
                picture: notif.actorPicture || '',
              },
              notif.targetItemId || undefined
            );
          }
        }}
        onToast={showToast}
      />

      <ShareToProfileModal
        open={Boolean(shareToProfilePayload)}
        payload={shareToProfilePayload}
        cloudAuth={cloudAuth}
        onClose={() => setShareToProfilePayload(null)}
        onRequireLogin={() => setLoginModalOpen(true)}
        onShared={() => {
          if (
            activeTabRef.current === 'profile' &&
            activeProfileTarget?.id === cloudAuth.user?.id
          ) {
            setProfileRefreshKey((k) => k + 1);
          }
        }}
        onToast={showToast}
      />

      {/* Unified Top Notification Stack (prevents overlapping between offline, adzan, shared-by, and toast banners) */}
      <div
        className={`fixed ${
          showCover
            ? 'top-[max(0.75rem,env(safe-area-inset-top))]'
            : 'top-[max(4.75rem,calc(env(safe-area-inset-top)+4.15rem))]'
        } lg:top-4 left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:right-5 z-[115] w-[calc(100%-1.5rem)] max-w-[460px] flex flex-col items-center lg:items-end gap-2 pointer-events-none`}
      >
        <OfflineIndicator />

        <AdzanAlertManager
          selectedCityId={selectedCityId}
          settings={adzanSettings}
          testSignal={adzanTestSignal}
          stopSignal={adzanStopSignal}
          onToast={showToast}
        />

        {/* Shared-by Attribution Banner (when opened via shared link with ?ref=/?by=) */}
        {sharedByBanner && !showCover && activeTab !== 'profile' && (
          <div
            role="region"
            aria-label="Dibagikan oleh pengguna"
            className="animate-notif-slide-in pointer-events-auto w-full max-w-md"
          >
            <div className="glass-panel rounded-2xl border border-[var(--border-strong)] px-3.5 py-2.5 shadow-2xl flex items-center gap-2.5 backdrop-blur-xl">
              <span className="w-8 h-8 rounded-full overflow-hidden bg-teal-600/20 border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                {isSafeAvatarUrl(sharedByBanner.picture) ? (
                  <img
                    src={sharedByBanner.picture}
                    alt={sharedByBanner.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-[var(--primary-ink)]" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] leading-none">
                  Dibagikan oleh
                </p>
                <p className="text-xs font-extrabold text-[var(--ink)] truncate mt-0.5">
                  {sharedByBanner.name}
                </p>
              </div>
              {sharedByBanner.id && (
                <button
                  type="button"
                  onClick={() => {
                    const target = sharedByBanner;
                    setSharedByBanner(null);
                    openUserProfile(target);
                  }}
                  className="rounded-xl bg-[var(--primary)] hover:opacity-95 text-white px-2.5 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer transition"
                >
                  Profil
                </button>
              )}
              <button
                type="button"
                onClick={() => setSharedByBanner(null)}
                aria-label="Tutup info pembagi"
                className="p-1 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Top Notification Toast (all notifications & Dzikir target achieved) */}
        {toastMsg && (
          <div
            role="status"
            aria-live="polite"
            onClick={() => setToastMsg(null)}
            className="animate-notif-slide-in pointer-events-auto w-full max-w-sm lg:w-auto lg:min-w-[260px] cursor-pointer"
          >
            <div className="flex items-center gap-2.5 rounded-2xl bg-[#073026] text-white border border-amber-300/55 px-4 py-2.5 text-xs font-semibold shadow-2xl">
              {/tercapai|masyaallah|alhamdulillah|khatam|selesai|selamat/i.test(toastMsg) ? (
                <span className="w-6 h-6 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
              ) : (
                <span className="w-6 h-6 rounded-xl bg-teal-400/20 text-teal-300 flex items-center justify-center shrink-0">
                  <Bell className="w-3.5 h-3.5" />
                </span>
              )}
              <span className="flex-1 min-w-0 leading-snug break-words">{toastMsg}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setToastMsg(null);
                }}
                aria-label="Tutup notifikasi"
                className="ml-1 p-0.5 rounded-md text-white/70 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
