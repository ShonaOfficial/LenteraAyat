import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ban,
  Bookmark,
  BookOpenText,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Globe,
  GripVertical,
  Heart,
  ImageUp,
  KeyRound,
  LayoutList,
  Lock,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  UserCog,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  CHAT_AUTO_DELETE_OPTIONS,
  CLOUDFLARE_API_BASE,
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
  MEMORIAL_INFO,
} from '../data/constants';
import { hasEmbeddedCenterLogo } from '../utils/qrVisual';
import {
  DAY_OF_WEEK_OPTIONS,
  DEFAULT_LEVELING_CONFIG,
  formatQuestScheduleLabel,
  formatQuestStartTimeLabel,
  formatQuestUnitValue,
  getEffectiveBuiltinQuest,
  getQuestDedupeKey,
  QUEST_DEFINITIONS,
  sanitizeLevelingConfig,
  sanitizeQuestDefinition,
  totalXpForLevel,
  xpRequiredForLevel,
} from '../utils/quests';
import { getSurahAyatCount } from '../utils/surahAyatCounts';
import type {
  AdminOverviewData,
  AppAnnouncement,
  AppChangelog,
  AppCommunityConfig,
  AppConfig,
  AppDoaItem,
  AppLevelingConfig,
  AppMemorialConfig,
  AppMenuItemConfig,
  AppPublisherConfig,
  AppQrConfig,
  AppSeoConfig,
  AppSupportConfig,
  ChatAutoDeleteOption,
  CloudAuth,
  CommentReport,
  DzikirSubmission,
  MenuBadge,
  ProfileReport,
  QuestCategory,
  QuestDefinition,
  QuestPeriod,
  SubmissionStatus,
  SurahSummary,
  UsernameChangePeriod,
} from '../types';
import {
  extractApiErrorMessage,
  formatBanExpiryId,
  isSafeAvatarUrl,
} from '../utils/avatar';
import {
  clearAllAdminChats,
  fetchAdminOverview,
  moderateAdminUser,
  renameAdminUser,
  resolveAdminCommentReport,
  resolveAdminProfileReport,
  reviewAdminSubmission,
  saveAdminSettings,
} from '../utils/cloudSync';
import { formatDurationCompact } from '../utils/helpers';
import {
  ADSENSE_ID_RE,
  AD_MANAGER_NETWORK_RE,
  AD_MANAGER_UNIT_RE,
  GOOGLE_HTML_FILE_RE,
  buildAdsTxtContent,
  extractAdManagerFromInput,
  extractAdsenseClientId,
  extractGoogleVerification,
  extractMetaVerificationCode,
  extractPubIdFromAdsTxt,
} from '../utils/seo';

interface AdminPanelViewProps {
  cloudAuth: CloudAuth;
  isAdmin: boolean;
  surahList?: SurahSummary[];
  onConfigUpdated: (config: AppConfig) => void;
  onBack: () => void;
  onOpenAccount: () => void;
  onOpenSocialItem?: (kind: 'doa' | 'dzikir', itemId: string) => void;
  initialSection?: AdminSection;
  initialDoaSubTab?: 'catalog' | 'submissions';
  focusKey?: number;
  onToast: (msg: string) => void;
}

type AdminSection =
  | 'overview'
  | 'community'
  | 'leveling'
  | 'menu'
  | 'announcement'
  | 'doa'
  | 'reports'
  | 'support'
  | 'memorial'
  | 'publisher'
  | 'seo'
  | 'changelog';

const MENU_LABEL_MAP = new Map<string, { label: string; subtitle: string }>(
  DEFAULT_MENU_ITEMS.map((item) => [item.id, { label: item.label, subtitle: item.subtitle }])
);

function normalizeBadge(raw: unknown, id: string): MenuBadge {
  if (raw === 'none' || raw === 'new' || raw === 'coming_soon') return raw;
  return DEFAULT_MENU_BADGES[id] || 'none';
}

function normalizeMenuOrder(raw?: AppMenuItemConfig[]): AppMenuItemConfig[] {
  const seen = new Set<string>();
  const out: AppMenuItemConfig[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!MENU_LABEL_MAP.has(entry.id) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push({
        id: entry.id,
        enabled: entry.enabled !== false,
        badge: normalizeBadge(entry.badge, entry.id),
      });
    }
  }
  for (const def of DEFAULT_MENU_ORDER) {
    if (!seen.has(def.id)) {
      out.push({
        id: def.id,
        enabled: true,
        badge: DEFAULT_MENU_BADGES[def.id] || 'none',
      });
    }
  }
  return out;
}

const DEFAULT_MEMORIAL_STATE: AppMemorialConfig = {
  badge: MEMORIAL_INFO.badge,
  arabicFull: MEMORIAL_INFO.arabicFull,
  heading: MEMORIAL_INFO.heading,
  name: MEMORIAL_INFO.name,
  birth: MEMORIAL_INFO.birth,
  death: MEMORIAL_INFO.death,
  prayer: MEMORIAL_INFO.prayer,
  fatihah: MEMORIAL_INFO.fatihah,
  loaderSeconds: MEMORIAL_INFO.loaderSeconds,
};

function formatDateShort(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function AdminPanelView({
  cloudAuth,
  isAdmin,
  surahList = [],
  onConfigUpdated,
  onBack,
  onOpenAccount,
  onOpenSocialItem,
  initialSection,
  initialDoaSubTab,
  focusKey,
  onToast,
}: AdminPanelViewProps) {
  const [section, setSection] = useState<AdminSection>(initialSection || 'overview');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [userQuery, setUserQuery] = useState('');
  const [commentReports, setCommentReports] = useState<CommentReport[]>([]);
  const [profileReports, setProfileReports] = useState<ProfileReport[]>([]);
  const [reportSubTab, setReportSubTab] = useState<'comments' | 'profiles'>('comments');
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'resolved' | 'dismissed'>('all');
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);

  // Community lock & username quota state
  const [community, setCommunity] = useState<AppCommunityConfig>({
    ...DEFAULT_COMMUNITY_CONFIG,
  });

  // Leveling & Quest config state
  const [leveling, setLeveling] = useState<AppLevelingConfig>({
    ...DEFAULT_LEVELING_CONFIG,
  });
  const [questEditorOpen, setQuestEditorOpen] = useState(false);
  const [editingQuestId, setEditingQuestId] = useState<string | null>(null);
  const [editingQuestIsBuiltin, setEditingQuestIsBuiltin] = useState(false);
  const questEditorRef = useRef<HTMLDivElement | null>(null);
  const [qTitle, setQTitle] = useState('');
  const [qDesc, setQDesc] = useState('');
  const [qPeriod, setQPeriod] = useState<QuestPeriod>('daily');
  const [qCategory, setQCategory] = useState<QuestCategory>('surah');
  const [qTargetSurah, setQTargetSurah] = useState<number>(18);
  const [qAyatFrom, setQAyatFrom] = useState<string>('');
  const [qAyatTo, setQAyatTo] = useState<string>('');
  const [qRequireFullSurah, setQRequireFullSurah] = useState<boolean>(false);
  const [qTargetDzikirId, setQTargetDzikirId] = useState<string>(DZIKIR_PRESETS[0]?.id || '');
  const [qShareKind, setQShareKind] = useState<'any' | 'surah' | 'doa' | 'dzikir'>('any');
  const [qShareItemId, setQShareItemId] = useState<string>('');
  const [qSurahSearch, setQSurahSearch] = useState<string>('');
  const [qShareItemSearch, setQShareItemSearch] = useState<string>('');
  const [qTargetValue, setQTargetValue] = useState<number>(5);
  const [qRewardXp, setQRewardXp] = useState<number>(80);
  const [qAutoSchedule, setQAutoSchedule] = useState<boolean>(true);
  const [qScheduleDays, setQScheduleDays] = useState<number[]>([5]);
  const [qStartTime, setQStartTime] = useState<string>('');
  const [qEnabled, setQEnabled] = useState<boolean>(true);

  // User rename / reset-avatar modal state
  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    name: string;
    email: string;
    picture: string;
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [resetPicDraft, setResetPicDraft] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);

  // User block / moderate modal state
  const [banTarget, setBanTarget] = useState<{
    id: string;
    name: string;
    email: string;
    commentBanUntil?: number;
    dmBanUntil?: number;
    banReason?: string;
  } | null>(null);
  const [banScope, setBanScope] = useState<'comment' | 'dm' | 'both'>('both');
  const [banDuration, setBanDuration] = useState<'1h' | '1d' | '7d' | '30d' | 'permanent' | 'unblock'>('1d');
  const [banReasonDraft, setBanReasonDraft] = useState('');
  const [banBusy, setBanBusy] = useState(false);

  // Admin 1-click clear all chats state
  const [clearChatConfirm, setClearChatConfirm] = useState(false);
  const [clearChatBusy, setClearChatBusy] = useState(false);

  // Editable Announcement state
  const [announcement, setAnnouncement] = useState<AppAnnouncement>({
    enabled: true,
    title: '',
    message: '',
  });

  // Editable Changelog state
  const [changelog, setChangelog] = useState<AppChangelog>({
    ...DEFAULT_CHANGELOG,
    items: DEFAULT_CHANGELOG.items.map((item) => ({ ...item })),
  });
  const [newLogTitle, setNewLogTitle] = useState('');
  const [newLogDesc, setNewLogDesc] = useState('');
  const [newLogDate, setNewLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [editingLogIdx, setEditingLogIdx] = useState<number | null>(null);
  const [editLogTitle, setEditLogTitle] = useState('');
  const [editLogDesc, setEditLogDesc] = useState('');
  const [editLogDate, setEditLogDate] = useState('');

  // Editable Doa & Dzikir List + Community Submissions state
  const [doaList, setDoaList] = useState<AppDoaItem[]>([]);
  const [doaDirty, setDoaDirty] = useState(false);
  const [submissions, setSubmissions] = useState<DzikirSubmission[]>([]);
  const [doaSubTab, setDoaSubTab] = useState<'catalog' | 'submissions'>(
    initialDoaSubTab || 'catalog'
  );
  const [catalogFilter, setCatalogFilter] = useState<
    'all' | 'doa' | 'dzikir' | 'builtin' | 'admin' | 'community' | 'hidden'
  >('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [newDoaKind, setNewDoaKind] = useState<'doa' | 'dzikir'>('doa');
  const [newDoaTitle, setNewDoaTitle] = useState('');
  const [newDoaCategory, setNewDoaCategory] = useState('Doa Harian');
  const [newDoaTarget, setNewDoaTarget] = useState(33);
  const [newDoaArab, setNewDoaArab] = useState('');
  const [newDoaLatin, setNewDoaLatin] = useState('');
  const [newDoaArti, setNewDoaArti] = useState('');
  const [editingDoaId, setEditingDoaId] = useState<string | null>(null);
  const [editDoaDraft, setEditDoaDraft] = useState<{
    title: string;
    kind: 'doa' | 'dzikir';
    category: string;
    target: number;
    arab: string;
    latin: string;
    arti: string;
  }>({
    title: '',
    kind: 'doa',
    category: 'Doa Harian',
    target: 33,
    arab: '',
    latin: '',
    arti: '',
  });
  const [reviewFilter, setReviewFilter] = useState<
    'all' | 'pending' | 'delete_requested' | 'approved' | 'rejected'
  >('all');
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubDraft, setEditSubDraft] = useState<{
    title: string;
    kind: 'doa' | 'dzikir';
    category: string;
    target: number;
    arab: string;
    latin: string;
    arti: string;
  }>({
    title: '',
    kind: 'doa',
    category: '',
    target: 33,
    arab: '',
    latin: '',
    arti: '',
  });

  // Editable Support & Donation Box state
  const [support, setSupport] = useState<AppSupportConfig>({ ...DEFAULT_SUPPORT_CONFIG });

  // Editable Memorial state
  const [memorial, setMemorial] = useState<AppMemorialConfig>({ ...DEFAULT_MEMORIAL_STATE });

  // Editable SEO, Google AdSense & Google Ad Manager state
  const [seo, setSeo] = useState<AppSeoConfig>({ ...DEFAULT_SEO_CONFIG });
  const [publisher, setPublisher] = useState<AppPublisherConfig>({
    ...DEFAULT_PUBLISHER_CONFIG,
  });
  const [qrConfig, setQrConfig] = useState<AppQrConfig>({
    ...DEFAULT_QR_CONFIG,
  });
  const [qrApiKeyDraft, setQrApiKeyDraft] = useState('');
  const [qrClearKey, setQrClearKey] = useState(false);
  const [showQrApiKey, setShowQrApiKey] = useState(false);
  const [qrPreviewTick, setQrPreviewTick] = useState(0);
  const [qrPreviewError, setQrPreviewError] = useState(false);
  const [qrPreviewObjectUrl, setQrPreviewObjectUrl] = useState('');
  const [qrPreviewNativeLogo, setQrPreviewNativeLogo] = useState(false);
  const [qrLogoUploading, setQrLogoUploading] = useState(false);
  const qrLogoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [publisherPageTab, setPublisherPageTab] = useState<
    'about' | 'privacy' | 'terms' | 'tajwid' | 'sholat'
  >('about');
  const [seoExtractNote, setSeoExtractNote] = useState<{
    google?: string;
    bing?: string;
    yandex?: string;
    adsense?: string;
    adsTxt?: string;
    adManager?: string;
    adManagerUnit?: string;
  }>({});
  const [verifyChecking, setVerifyChecking] = useState(false);
  const [verifyCheckResult, setVerifyCheckResult] = useState<{
    metaOk?: boolean;
    metaFound?: string;
    fileOk?: boolean;
    fileUrl?: string;
    error?: string;
  } | null>(null);

  // Editable Menu Order state
  const [menuOrder, setMenuOrder] = useState<AppMenuItemConfig[]>(() =>
    normalizeMenuOrder(DEFAULT_MENU_ORDER)
  );
  const [dragMenuIdx, setDragMenuIdx] = useState<number | null>(null);
  const [qrisUploading, setQrisUploading] = useState(false);
  const qrisFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = useCallback(async () => {
    if (!cloudAuth.token || !isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchAdminOverview(cloudAuth.token);
      setData(res);
      setAnnouncement(res.announcement);
      setChangelog({
        ...res.changelog,
        autoTrack: res.changelog.autoTrack !== false,
        items: Array.isArray(res.changelog.items) ? res.changelog.items : [],
      });
      setEditingLogIdx(null);
      setDoaList(Array.isArray(res.doaList) ? res.doaList : []);
      setSubmissions(Array.isArray(res.submissions) ? res.submissions : []);
      setCommentReports(Array.isArray(res.commentReports) ? res.commentReports : []);
      setProfileReports(Array.isArray(res.profileReports) ? res.profileReports : []);
      setDoaDirty(false);
      setEditingDoaId(null);
      setEditingSubId(null);
      if (res.community) setCommunity({ ...DEFAULT_COMMUNITY_CONFIG, ...res.community });
      if (res.leveling) setLeveling(sanitizeLevelingConfig(res.leveling));
      if (res.support) setSupport({ ...DEFAULT_SUPPORT_CONFIG, ...res.support });
      if (res.memorial) setMemorial({ ...DEFAULT_MEMORIAL_STATE, ...res.memorial });
      if (res.seo) setSeo({ ...DEFAULT_SEO_CONFIG, ...res.seo });
      if (res.publisher) setPublisher({ ...DEFAULT_PUBLISHER_CONFIG, ...res.publisher });
      if (res.qr) {
        setQrConfig({ ...DEFAULT_QR_CONFIG, ...res.qr });
        setQrApiKeyDraft('');
        setQrClearKey(false);
        setQrPreviewError(false);
      }
      setMenuOrder(normalizeMenuOrder(res.menuOrder));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'FORBIDDEN') {
        setErrorMsg('Akun ini tidak memiliki izin akses Admin.');
      } else if (msg === 'TOKEN_EXPIRED') {
        setErrorMsg('Sesi login telah berakhir. Silakan masuk ulang melalui menu Pengaturan.');
      } else {
        setErrorMsg('Data admin belum dapat dimuat dari server. Periksa koneksi lalu coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  }, [cloudAuth.token, isAdmin]);

  useEffect(() => {
    if (cloudAuth.token && isAdmin) {
      loadOverview();
    }
  }, [cloudAuth.token, isAdmin, loadOverview]);

  useEffect(() => {
    if (!focusKey) return;
    if (initialSection) setSection(initialSection);
    if (initialDoaSubTab) setDoaSubTab(initialDoaSubTab);
  }, [focusKey, initialSection, initialDoaSubTab]);

  useEffect(() => {
    if (section !== 'publisher' || !qrConfig.enabled) return;
    let active = true;
    let createdUrl = '';
    const previewDataUrl =
      (publisher.siteUrl || 'https://lentera-ayat.vercel.app').trim() ||
      'https://lentera-ayat.vercel.app';
    const endpoint = `${CLOUDFLARE_API_BASE}/api/qr?data=${encodeURIComponent(previewDataUrl)}&v=${qrPreviewTick}`;
    fetch(endpoint, { cache: 'no-cache' })
      .then(async (resp) => {
        if (!resp.ok) throw new Error('QR_FAIL');
        const ct = resp.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) throw new Error('QR_NOT_IMAGE');
        const nativeLogo = resp.headers.get('X-QR-Logo-Applied') === '1';
        const blob = await resp.blob();
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setQrPreviewNativeLogo(nativeLogo);
        setQrPreviewObjectUrl(createdUrl);
        setQrPreviewError(false);
      })
      .catch(() => {
        if (!active) return;
        setQrPreviewNativeLogo(false);
        setQrPreviewError(true);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [section, qrConfig.enabled, qrPreviewTick, publisher.siteUrl]);

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = userQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [data?.users, userQuery]);

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    if (announcement.enabled && !announcement.title.trim()) {
      onToast('Judul pengumuman wajib diisi jika banner aktif');
      return;
    }
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { announcement });
      setAnnouncement(updated.announcement);
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Pengumuman beranda berhasil diperbarui');
    } catch {
      onToast('Gagal menyimpan pengumuman ke server');
    } finally {
      setSaving(false);
    }
  };

  type MergedCatalogItem = AppDoaItem & {
    isBuiltin: boolean;
    isModified: boolean;
    isHidden: boolean;
    resolvedKind: 'doa' | 'dzikir';
    resolvedSource: 'builtin' | 'admin' | 'community';
  };

  const builtinPresetsMap = useMemo(() => {
    const map = new Map<string, { item: (typeof DOA_PRESETS)[number]; kind: 'doa' | 'dzikir' }>();
    DOA_PRESETS.forEach((p) => map.set(p.id, { item: p, kind: 'doa' }));
    DZIKIR_PRESETS.forEach((p) => map.set(p.id, { item: p, kind: 'dzikir' }));
    return map;
  }, []);

  const mergedCatalog = useMemo<MergedCatalogItem[]>(() => {
    const overrideMap = new Map<string, AppDoaItem>();
    const customItems: MergedCatalogItem[] = [];

    for (const d of doaList) {
      if (builtinPresetsMap.has(d.id)) {
        overrideMap.set(d.id, d);
      } else {
        const resolvedKind: 'doa' | 'dzikir' = d.kind === 'dzikir' ? 'dzikir' : 'doa';
        const resolvedSource: 'admin' | 'community' =
          d.source === 'community' ? 'community' : 'admin';
        customItems.push({
          ...d,
          kind: resolvedKind,
          source: resolvedSource,
          category: d.category || (resolvedKind === 'dzikir' ? 'Dzikir Pilihan' : 'Doa Harian'),
          isBuiltin: false,
          isModified: false,
          isHidden: Boolean(d.hidden),
          resolvedKind,
          resolvedSource,
        });
      }
    }

    const builtinRows: MergedCatalogItem[] = [];
    for (const [id, { item: preset, kind }] of builtinPresetsMap.entries()) {
      const ov = overrideMap.get(id);
      if (ov) {
        const resolvedKind: 'doa' | 'dzikir' =
          ov.kind === 'dzikir' || ov.kind === 'doa' ? ov.kind : kind;
        builtinRows.push({
          id,
          title: ov.title || preset.title,
          category: ov.category || preset.category || (kind === 'dzikir' ? 'Dzikir Bawaan' : 'Doa Bawaan'),
          kind: resolvedKind,
          arab: ov.arab !== undefined ? ov.arab : preset.arab,
          latin: ov.latin !== undefined ? ov.latin : preset.latin,
          arti: ov.arti !== undefined ? ov.arti : preset.arti,
          target: ov.target || preset.target || 33,
          createdAt: ov.createdAt,
          hidden: Boolean(ov.hidden),
          source: 'builtin',
          isBuiltin: true,
          isModified: true,
          isHidden: Boolean(ov.hidden),
          resolvedKind,
          resolvedSource: 'builtin',
        });
      } else {
        builtinRows.push({
          id,
          title: preset.title,
          category: preset.category || (kind === 'dzikir' ? 'Dzikir Bawaan' : 'Doa Bawaan'),
          kind,
          arab: preset.arab,
          latin: preset.latin,
          arti: preset.arti,
          target: preset.target || 33,
          hidden: false,
          source: 'builtin',
          isBuiltin: true,
          isModified: false,
          isHidden: false,
          resolvedKind: kind,
          resolvedSource: 'builtin',
        });
      }
    }

    return [...customItems, ...builtinRows];
  }, [doaList, builtinPresetsMap]);

  const activeCatalogCount = useMemo(
    () => mergedCatalog.filter((item) => !item.isHidden).length,
    [mergedCatalog]
  );

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return mergedCatalog.filter((item) => {
      if (catalogFilter === 'doa' && item.resolvedKind !== 'doa') return false;
      if (catalogFilter === 'dzikir' && item.resolvedKind !== 'dzikir') return false;
      if (catalogFilter === 'builtin' && !item.isBuiltin) return false;
      if (catalogFilter === 'admin' && item.resolvedSource !== 'admin') return false;
      if (catalogFilter === 'community' && item.resolvedSource !== 'community') return false;
      if (catalogFilter === 'hidden' && !item.isHidden) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.latin || '').toLowerCase().includes(q) ||
        (item.arti || '').toLowerCase().includes(q) ||
        (item.authorName || '').toLowerCase().includes(q)
      );
    });
  }, [mergedCatalog, catalogFilter, catalogSearch]);

  const pendingApprovalCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions]
  );
  const deleteRequestCount = useMemo(
    () => submissions.filter((s) => s.status === 'delete_requested').length,
    [submissions]
  );
  const pendingSubCount = pendingApprovalCount + deleteRequestCount;

  const filteredSubmissions = useMemo(() => {
    if (reviewFilter === 'all') return submissions;
    return submissions.filter((s) => s.status === reviewFilter);
  }, [submissions, reviewFilter]);

  const handleAddDoaItem = () => {
    const t = newDoaTitle.trim();
    if (!t) {
      onToast('Judul doa/dzikir wajib diisi');
      return;
    }
    const newItem: AppDoaItem = {
      id: `admin_${newDoaKind}_${Date.now()}`,
      title: t,
      kind: newDoaKind,
      source: 'admin',
      category:
        newDoaCategory.trim() ||
        (newDoaKind === 'dzikir' ? 'Dzikir Pilihan' : 'Doa Harian'),
      arab: newDoaArab.trim(),
      latin: newDoaLatin.trim(),
      arti: newDoaArti.trim(),
      target: Math.max(1, Math.min(10000, Number(newDoaTarget) || 33)),
      createdAt: Date.now(),
    };
    setDoaList((prev) => [newItem, ...prev].slice(0, 250));
    setDoaDirty(true);
    setNewDoaTitle('');
    setNewDoaArab('');
    setNewDoaLatin('');
    setNewDoaArti('');
    setNewDoaTarget(33);
    onToast(
      `${newDoaKind === 'dzikir' ? 'Dzikir' : 'Doa'} ditambahkan — klik Simpan Semua Perubahan untuk menerbitkan`
    );
  };

  const handleStartEditCatalog = (item: MergedCatalogItem) => {
    setEditingDoaId(item.id);
    setEditDoaDraft({
      title: item.title,
      kind: item.resolvedKind,
      category:
        item.category ||
        (item.resolvedKind === 'dzikir' ? 'Dzikir Pilihan' : 'Doa Harian'),
      target: item.target || 33,
      arab: item.arab || '',
      latin: item.latin || '',
      arti: item.arti || '',
    });
  };

  const handleApplyEditCatalog = (item: MergedCatalogItem) => {
    const title = editDoaDraft.title.trim();
    if (!title) {
      onToast('Judul tidak boleh kosong');
      return;
    }
    const updatedEntry: AppDoaItem = {
      id: item.id,
      title,
      kind: editDoaDraft.kind,
      category:
        editDoaDraft.category.trim() ||
        (editDoaDraft.kind === 'dzikir' ? 'Dzikir Pilihan' : 'Doa Harian'),
      arab: editDoaDraft.arab.trim(),
      latin: editDoaDraft.latin.trim(),
      arti: editDoaDraft.arti.trim(),
      target: Math.max(1, Math.min(10000, Number(editDoaDraft.target) || 33)),
      hidden: item.isHidden,
      source: item.resolvedSource,
      createdAt: item.createdAt || Date.now(),
      ...(item.authorId ? { authorId: item.authorId } : {}),
      ...(item.authorName ? { authorName: item.authorName } : {}),
      ...(item.authorEmail ? { authorEmail: item.authorEmail } : {}),
      ...(item.submissionId ? { submissionId: item.submissionId } : {}),
    };
    setDoaList((prev) => {
      const idx = prev.findIndex((d) => d.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = updatedEntry;
        return next;
      }
      return [updatedEntry, ...prev].slice(0, 250);
    });
    setEditingDoaId(null);
    setDoaDirty(true);
    onToast('Perubahan diterapkan sementara — klik Simpan Semua Perubahan untuk menerbitkan');
  };

  const handleToggleHideBuiltin = (item: MergedCatalogItem) => {
    const nextHidden = !item.isHidden;
    setDoaList((prev) => {
      const idx = prev.findIndex((d) => d.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], source: 'builtin', hidden: nextHidden };
        return next;
      }
      const entry: AppDoaItem = {
        id: item.id,
        title: item.title,
        kind: item.resolvedKind,
        category: item.category,
        arab: item.arab,
        latin: item.latin,
        arti: item.arti,
        target: item.target || 33,
        source: 'builtin',
        hidden: nextHidden,
        createdAt: Date.now(),
      };
      return [entry, ...prev].slice(0, 250);
    });
    setDoaDirty(true);
    onToast(
      nextHidden
        ? `"${item.title}" disembunyikan — klik Simpan Semua Perubahan`
        : `"${item.title}" ditampilkan kembali — klik Simpan Semua Perubahan`
    );
  };

  const handleResetBuiltin = (id: string, title: string) => {
    setDoaList((prev) => prev.filter((d) => d.id !== id));
    if (editingDoaId === id) setEditingDoaId(null);
    setDoaDirty(true);
    onToast(`"${title}" dikembalikan ke bawaan — klik Simpan Semua Perubahan`);
  };

  const handleRemoveCatalogItem = (id: string) => {
    setDoaList((prev) => prev.filter((d) => d.id !== id));
    if (editingDoaId === id) setEditingDoaId(null);
    setDoaDirty(true);
    onToast('Item dihapus dari daftar — klik Simpan Semua Perubahan untuk menerapkan');
  };

  const handleSaveDoaList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { doaList });
      setDoaList(updated.doaList);
      setChangelog(updated.changelog);
      setDoaDirty(false);
      setEditingDoaId(null);
      onConfigUpdated(updated);
      onToast('Seluruh perubahan Doa & Dzikir berhasil diterbitkan');
    } catch {
      onToast('Gagal menyimpan daftar Doa & Dzikir ke server');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEditSubmission = (sub: DzikirSubmission) => {
    setEditingSubId(sub.id);
    setEditSubDraft({
      title: sub.title,
      kind: sub.kind === 'dzikir' ? 'dzikir' : 'doa',
      category: sub.category || (sub.kind === 'dzikir' ? 'Dzikir Pilihan' : 'Doa Harian'),
      target: sub.target || 33,
      arab: sub.arab || '',
      latin: sub.latin || '',
      arti: sub.arti || '',
    });
  };

  const handleReviewSubmission = async (
    sub: DzikirSubmission,
    action: 'approve' | 'reject' | 'approve_delete' | 'reject_delete',
    withOverride = false
  ) => {
    if (!cloudAuth.token) return;
    if (withOverride && !editSubDraft.title.trim()) {
      onToast('Judul tidak boleh kosong');
      return;
    }
    setReviewBusyId(sub.id);
    try {
      const adminNote = (reviewNoteMap[sub.id] || '').trim();
      const res = await reviewAdminSubmission(cloudAuth.token, {
        id: sub.id,
        action,
        adminNote: adminNote || undefined,
        override: withOverride
          ? {
              title: editSubDraft.title.trim(),
              kind: editSubDraft.kind,
              category: editSubDraft.category.trim(),
              arab: editSubDraft.arab.trim(),
              latin: editSubDraft.latin.trim(),
              arti: editSubDraft.arti.trim(),
              target: Math.max(1, Math.min(10000, Number(editSubDraft.target) || 33)),
            }
          : undefined,
      });
      setSubmissions(res.submissions);
      setDoaList(res.config.doaList);
      setChangelog(res.config.changelog);
      setDoaDirty(false);
      setEditingSubId(null);
      setReviewNoteMap((prev) => {
        const next = { ...prev };
        delete next[sub.id];
        return next;
      });
      onConfigUpdated(res.config);
      const toastMap: Record<typeof action, string> = {
        approve: 'Pengajuan disetujui & kini tampil permanen untuk semua pengguna',
        reject: 'Pengajuan ditolak',
        approve_delete: 'Permintaan hapus disetujui & item dihapus permanen',
        reject_delete: 'Permintaan hapus ditolak — item tetap dipertahankan',
      };
      onToast(toastMap[action]);
    } catch {
      onToast('Gagal memproses pengajuan pengguna');
    } finally {
      setReviewBusyId(null);
    }
  };

  const getStatusMeta = (status: SubmissionStatus) => {
    switch (status) {
      case 'pending':
        return {
          label: 'Menunggu Persetujuan',
          cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
        };
      case 'delete_requested':
        return {
          label: 'Permintaan Hapus',
          cls: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30',
        };
      case 'approved':
        return {
          label: 'Disetujui & Permanen',
          cls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
        };
      case 'rejected':
        return {
          label: 'Ditolak',
          cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
        };
      case 'deleted':
        return {
          label: 'Dihapus',
          cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20',
        };
    }
  };

  const handleSaveSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { support });
      setSupport({ ...DEFAULT_SUPPORT_CONFIG, ...updated.support });
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Pengaturan Support & Kotak Donasi berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan pengaturan Support & Donasi');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveMenuItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= menuOrder.length || fromIdx === toIdx) return;
    setMenuOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleSaveMenuOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { menuOrder });
      setMenuOrder(normalizeMenuOrder(updated.menuOrder));
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Urutan & label menu berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan pengaturan menu ke server');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMemorial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { memorial });
      setMemorial({ ...DEFAULT_MEMORIAL_STATE, ...updated.memorial });
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Dedikasi Ayah & durasi loader berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan dedikasi & amal jariyah');
    } finally {
      setSaving(false);
    }
  };

  const handleGoogleVerificationInput = (raw: string) => {
    const parsed = extractGoogleVerification(raw);
    if (parsed.extractedFrom === 'html_content' || parsed.extractedFrom === 'html_file') {
      setSeo((p) => ({
        ...p,
        googleHtmlVerificationFile: parsed.htmlFile,
      }));
      setSeoExtractNote((p) => ({
        ...p,
        google: `File verifikasi HTML otomatis terdeteksi: /${parsed.htmlFile}`,
      }));
      return;
    }
    setSeo((p) => ({ ...p, googleSiteVerification: parsed.code }));
    if (parsed.extractedFrom === 'meta') {
      setSeoExtractNote((p) => ({
        ...p,
        google: 'Kode verifikasi otomatis diekstrak dari tag <meta>.',
      }));
    } else if (parsed.extractedFrom === 'dns') {
      setSeoExtractNote((p) => ({
        ...p,
        google:
          'Token diekstrak dari format DNS TXT. Catatan: metode "Penyedia nama domain" (DNS TXT) tidak bisa diverifikasi lewat Admin Panel — gunakan properti "Awalan URL" lalu pilih Tag HTML atau File HTML.',
      }));
    } else {
      setSeoExtractNote((p) => ({ ...p, google: undefined }));
    }
  };

  const handleCheckLiveVerification = async () => {
    const cleanGoogle = extractGoogleVerification(seo.googleSiteVerification);
    const cleanHtmlFile =
      extractGoogleVerification(seo.googleHtmlVerificationFile || '').htmlFile ||
      cleanGoogle.htmlFile;
    if (!cleanGoogle.code && !cleanHtmlFile) {
      onToast('Isi kode Tag HTML atau nama file googleXXXX.html terlebih dahulu.');
      return;
    }
    setVerifyChecking(true);
    setVerifyCheckResult(null);
    const next: {
      metaOk?: boolean;
      metaFound?: string;
      fileOk?: boolean;
      fileUrl?: string;
      error?: string;
    } = {};
    try {
      if (cleanGoogle.code) {
        const res = await fetch(`/?_vcheck=${Date.now()}`, { cache: 'no-store' });
        const rawHtml = await res.text();
        const match = rawHtml.match(
          /<meta[^>]*name=["']google-site-verification["'][^>]*content=["']([^"']+)["'][^>]*>/i
        ) || rawHtml.match(
          /<meta[^>]*content=["']([^"']+)["'][^>]*name=["']google-site-verification["'][^>]*>/i
        );
        const found = (match?.[1] || '').trim();
        next.metaFound = found;
        next.metaOk = Boolean(found && found === cleanGoogle.code);
      }
      if (cleanHtmlFile && GOOGLE_HTML_FILE_RE.test(cleanHtmlFile)) {
        next.fileUrl = `/${cleanHtmlFile}`;
        const fRes = await fetch(`/${cleanHtmlFile}?_vcheck=${Date.now()}`, {
          cache: 'no-store',
        });
        const fText = fRes.ok ? (await fRes.text()).trim().toLowerCase() : '';
        next.fileOk = fRes.ok && fText.includes(`google-site-verification: ${cleanHtmlFile.toLowerCase()}`);
      }
      setVerifyCheckResult(next);
    } catch {
      setVerifyCheckResult({ error: 'Tidak dapat mengecek status live dari browser.' });
    } finally {
      setVerifyChecking(false);
    }
  };

  const handleBingVerificationInput = (raw: string) => {
    const parsed = extractMetaVerificationCode(raw);
    setSeo((p) => ({ ...p, bingSiteVerification: parsed.code }));
    setSeoExtractNote((p) => ({
      ...p,
      bing: parsed.extracted ? 'Kode otomatis diekstrak dari tag <meta>.' : undefined,
    }));
  };

  const handleYandexVerificationInput = (raw: string) => {
    const parsed = extractMetaVerificationCode(raw);
    setSeo((p) => ({ ...p, yandexVerification: parsed.code }));
    setSeoExtractNote((p) => ({
      ...p,
      yandex: parsed.extracted ? 'Kode otomatis diekstrak dari tag <meta>.' : undefined,
    }));
  };

  const handleAdsenseIdInput = (raw: string) => {
    const parsed = extractAdsenseClientId(raw);
    setSeo((p) => ({ ...p, adsenseClientId: parsed.clientId }));
    setSeoExtractNote((p) => ({
      ...p,
      adsense: parsed.extracted
        ? `Publisher ID otomatis diekstrak: ${parsed.clientId}`
        : undefined,
    }));
  };

  const handleAdsTxtInput = (raw: string) => {
    const detectedCaPub = extractPubIdFromAdsTxt(raw);
    if (detectedCaPub && !seo.adsenseClientId.trim()) {
      setSeo((p) => ({
        ...p,
        adsTxtContent: raw,
        adsenseClientId: detectedCaPub,
      }));
      setSeoExtractNote((p) => ({
        ...p,
        adsTxt: `Publisher ID otomatis terdeteksi dari ads.txt: ${detectedCaPub}`,
      }));
      return;
    }
    setSeo((p) => ({ ...p, adsTxtContent: raw }));
    setSeoExtractNote((p) => ({ ...p, adsTxt: undefined }));
  };

  const handleAutofillAdsTxt = () => {
    const extracted = extractAdsenseClientId(seo.adsenseClientId).clientId;
    if (!ADSENSE_ID_RE.test(extracted)) {
      onToast('Isi Publisher ID AdSense (ca-pub-...) terlebih dahulu');
      return;
    }
    const pubId = extracted.replace(/^ca-/i, '');
    const adsLine = `google.com, ${pubId}, DIRECT, f08c47fec0942fa0`;
    setSeo((p) => {
      const current = (p.adsTxtContent || '').trim();
      if (new RegExp(`\\b${pubId}\\b`, 'i').test(current)) {
        return { ...p, adsenseClientId: extracted };
      }
      return {
        ...p,
        adsenseClientId: extracted,
        adsTxtContent: current ? `${current}\n${adsLine}` : adsLine,
      };
    });
    onToast('Baris Google AdSense ditambahkan ke ads.txt');
  };

  const effectiveAdsTxt = useMemo(
    () =>
      buildAdsTxtContent({
        adsenseEnabled: seo.adsenseEnabled,
        adsenseClientId: seo.adsenseClientId,
        adsTxtContent: seo.adsTxtContent,
      }),
    [seo.adsenseEnabled, seo.adsenseClientId, seo.adsTxtContent]
  );

  const handleCopyAdsTxt = async () => {
    try {
      await navigator.clipboard.writeText(effectiveAdsTxt);
      onToast('Isi ads.txt berhasil disalin');
    } catch {
      onToast('Gagal menyalin isi ads.txt');
    }
  };

  const handleDownloadAdsTxt = () => {
    const blob = new Blob([effectiveAdsTxt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ads.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('File ads.txt berhasil diunduh');
  };

  const handleAdManagerNetworkInput = (raw: string) => {
    const parsed = extractAdManagerFromInput(raw);
    setSeo((p) => ({
      ...p,
      adManagerNetworkCode: parsed.networkCode,
      ...(parsed.adUnitPath && !p.adManagerAdUnitPath?.trim()
        ? { adManagerAdUnitPath: parsed.adUnitPath }
        : {}),
    }));
    setSeoExtractNote((p) => ({
      ...p,
      adManager: parsed.extracted
        ? `Network Code otomatis diekstrak: ${parsed.networkCode}${
            parsed.adUnitPath ? ` (Ad Unit: ${parsed.adUnitPath})` : ''
          }`
        : undefined,
    }));
  };

  const handleAdManagerUnitInput = (raw: string) => {
    const parsed = extractAdManagerFromInput(raw);
    const nextUnit = parsed.adUnitPath || raw.trim();
    setSeo((p) => ({
      ...p,
      adManagerAdUnitPath: nextUnit,
      ...(parsed.networkCode && !p.adManagerNetworkCode?.trim()
        ? { adManagerNetworkCode: parsed.networkCode }
        : {}),
    }));
    setSeoExtractNote((p) => ({
      ...p,
      adManagerUnit:
        parsed.adUnitPath && parsed.extracted
          ? `Ad Unit Path otomatis diekstrak: ${parsed.adUnitPath}`
          : undefined,
    }));
  };

  const handleSaveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    const trimmedAdId = extractAdsenseClientId(seo.adsenseClientId).clientId.trim();
    const cleanGoogle = extractGoogleVerification(seo.googleSiteVerification);
    const cleanHtmlFile =
      extractGoogleVerification(seo.googleHtmlVerificationFile || '').htmlFile ||
      cleanGoogle.htmlFile;
    const cleanBing = extractMetaVerificationCode(seo.bingSiteVerification).code;
    const cleanYandex = extractMetaVerificationCode(seo.yandexVerification).code;
    const parsedGam = extractAdManagerFromInput(seo.adManagerNetworkCode || '');
    const parsedGamUnit = extractAdManagerFromInput(seo.adManagerAdUnitPath || '');
    const cleanGamNetwork = (parsedGam.networkCode || parsedGamUnit.networkCode || '').trim();
    const cleanGamUnit = (parsedGamUnit.adUnitPath || parsedGam.adUnitPath || '').trim();

    if (seo.adsenseEnabled && !ADSENSE_ID_RE.test(trimmedAdId)) {
      onToast('Format Publisher ID AdSense harus seperti ca-pub-1234567890123456');
      return;
    }
    if (seo.adManagerEnabled && !AD_MANAGER_NETWORK_RE.test(cleanGamNetwork)) {
      onToast('Isi Network Code Google Ad Manager yang valid (angka, contoh: 21775744923)');
      return;
    }
    if (cleanGamUnit && !AD_MANAGER_UNIT_RE.test(cleanGamUnit)) {
      onToast('Format Ad Unit Path harus seperti /21775744923/nama_unit');
      return;
    }
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, {
        seo: {
          ...seo,
          googleSiteVerification: cleanGoogle.code,
          googleHtmlVerificationFile: cleanHtmlFile,
          bingSiteVerification: cleanBing,
          yandexVerification: cleanYandex,
          adsenseClientId: trimmedAdId,
          adsTxtContent: (seo.adsTxtContent || '').trim(),
          adManagerEnabled: Boolean(seo.adManagerEnabled),
          adManagerNetworkCode: cleanGamNetwork,
          adManagerAdUnitPath: cleanGamUnit,
          adManagerSingleRequest: seo.adManagerSingleRequest !== false,
          adManagerCollapseEmptyDivs: seo.adManagerCollapseEmptyDivs !== false,
        },
      });
      setSeo({ ...DEFAULT_SEO_CONFIG, ...updated.seo });
      setSeoExtractNote({});
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Meta SEO, ads.txt, AdSense & Google Ad Manager berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan pengaturan SEO, AdSense & Ad Manager');
    } finally {
      setSaving(false);
    }
  };

  const handleAddChangelogItem = () => {
    const t = newLogTitle.trim();
    if (!t) {
      onToast('Isi judul catatan pembaruan terlebih dahulu');
      return;
    }
    setChangelog((prev) => ({
      ...prev,
      items: [
        {
          title: t,
          desc: newLogDesc.trim(),
          date: newLogDate.trim() || new Date().toISOString().slice(0, 10),
          source: 'manual' as const,
        },
        ...prev.items,
      ].slice(0, 30),
    }));
    setNewLogTitle('');
    setNewLogDesc('');
  };

  const handleLoadAutoChangelog = () => {
    setChangelog((prev) => {
      const existingTitles = new Set(prev.items.map((it) => it.title.trim().toLowerCase()));
      const additions = DEFAULT_CHANGELOG.items
        .filter((it) => !existingTitles.has(it.title.trim().toLowerCase()))
        .map((it) => ({ ...it }));
      if (additions.length === 0) {
        onToast('Semua pembaruan otomatis sudah ada dalam daftar');
        return prev;
      }
      onToast(`${additions.length} pembaruan otomatis dimuat — klik Simpan Apa yang Baru untuk menerbitkan`);
      return {
        ...prev,
        version: !prev.version || prev.version === '1.0.0' ? DEFAULT_CHANGELOG.version : prev.version,
        items: [...additions, ...prev.items].slice(0, 30),
      };
    });
  };

  const handleStartEditLog = (idx: number) => {
    const item = changelog.items[idx];
    if (!item) return;
    setEditingLogIdx(idx);
    setEditLogTitle(item.title);
    setEditLogDesc(item.desc || '');
    setEditLogDate(item.date || new Date().toISOString().slice(0, 10));
  };

  const handleApplyEditLog = () => {
    if (editingLogIdx === null) return;
    const t = editLogTitle.trim();
    if (!t) {
      onToast('Judul catatan tidak boleh kosong');
      return;
    }
    setChangelog((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === editingLogIdx
          ? {
              ...item,
              title: t,
              desc: editLogDesc.trim(),
              date: editLogDate.trim() || undefined,
            }
          : item
      ),
    }));
    setEditingLogIdx(null);
    onToast('Perubahan diterapkan — klik Simpan Apa yang Baru untuk menyimpan ke server');
  };

  const handleMoveLogItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= changelog.items.length || fromIdx === toIdx) return;
    setEditingLogIdx(null);
    setChangelog((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, items: next };
    });
  };

  const handleSaveChangelog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    if (editingLogIdx !== null) {
      onToast('Selesaikan atau batalkan edit catatan terlebih dahulu');
      return;
    }
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { changelog });
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Catatan Apa yang Baru berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan catatan pembaruan');
    } finally {
      setSaving(false);
    }
  };

  if (!cloudAuth.user || !isAdmin) {
    return (
      <div className="h-full overflow-y-auto flex items-center justify-center p-5">
        <div
          className="max-w-[460px] w-full rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-7 text-center space-y-4"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="w-14 h-14 rounded-2xl bg-emeraldDeep text-goldLight flex items-center justify-center mx-auto shadow-sm">
            <Shield className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-[var(--primary-ink)]">
              Akses Terbatas
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
              Halaman Admin Panel hanya dapat diakses menggunakan akun Google pengelola yang terdaftar.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenAccount}
              className="rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer transition"
            >
              {cloudAuth.user ? 'Buka Pengaturan Akun' : 'Login Akun Admin'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2.5 text-xs font-bold text-[var(--ink)] cursor-pointer hover:border-emeraldDeep transition"
            >
              Kembali
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1040px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-emeraldDeep cursor-pointer shrink-0"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)] truncate">
                  Admin Panel
                </h1>
                <span className="rounded-lg bg-emeraldDeep text-goldLight text-[10px] font-extrabold px-2 py-0.5 uppercase tracking-wider shrink-0">
                  Pengelola
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] truncate">
                Kelola doa harian, support &amp; kotak donasi, dedikasi ayah, pengumuman, dan pembaruan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'overview' as AdminSection, label: 'Ringkasan & Pengguna', Icon: Users },
            { id: 'leveling' as AdminSection, label: 'Level & Quest', Icon: Trophy },
            { id: 'community' as AdminSection, label: 'Moderasi & Batas', Icon: ShieldAlert },
            { id: 'menu' as AdminSection, label: 'Menu & Label', Icon: LayoutList },
            { id: 'doa' as AdminSection, label: 'Doa & Dzikir', Icon: BookOpenText },
            { id: 'reports' as AdminSection, label: 'Laporan', Icon: Flag },
            { id: 'support' as AdminSection, label: 'Support & Donasi', Icon: Wallet },
            { id: 'memorial' as AdminSection, label: 'Dedikasi Ayah', Icon: Heart },
            { id: 'publisher' as AdminSection, label: 'Halaman & Kontak', Icon: FileText },
            { id: 'seo' as AdminSection, label: 'SEO & AdSense', Icon: Globe },
            { id: 'announcement' as AdminSection, label: 'Pengumuman', Icon: Megaphone },
            { id: 'changelog' as AdminSection, label: 'Apa yang Baru', Icon: Sparkles },
          ].map(({ id, label, Icon }) => {
            const active = section === id;
            const openReportCount =
              commentReports.filter((r) => r.status === 'open').length +
              profileReports.filter((r) => r.status === 'open').length;
            const badgeCount =
              id === 'doa' ? pendingSubCount : id === 'reports' ? openReportCount : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {badgeCount > 0 && (
                  <span
                    className={`ml-0.5 inline-flex items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                      active
                        ? 'bg-amber-400 text-emeraldDark'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: 'Total Pengguna',
              value: data ? data.globalStats.totalUsers.toLocaleString('id-ID') : '—',
              Icon: Users,
            },
            {
              label: 'Total Dzikir Global',
              value: data ? data.globalStats.totalDzikir.toLocaleString('id-ID') : '—',
              Icon: Sparkles,
            },
            {
              label: 'Total Murottal',
              value: data ? formatDurationCompact(data.globalStats.totalMurotalSeconds) : '—',
              Icon: Clock,
            },
            {
              label:
                pendingSubCount > 0
                  ? `Doa & Dzikir (${pendingSubCount} antrian)`
                  : 'Doa & Dzikir Aktif',
              value: data ? activeCatalogCount.toLocaleString('id-ID') : '—',
              Icon: Bookmark,
            },
          ].map(({ label, value, Icon }) => (
            <div
              key={label}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-4 flex items-start justify-between gap-2"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div>
                <p className="text-[11px] font-semibold text-[var(--ink-muted)]">{label}</p>
                <p className="text-2xl font-extrabold text-[var(--primary-ink)] tabular-nums mt-1">
                  {value}
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </span>
            </div>
          ))}
        </div>

        {/* OVERVIEW & USERS */}
        {section === 'overview' && (
          <section
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Pengguna Terdaftar
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Menampilkan hingga 200 pengguna paling aktif berdasarkan waktu sinkronisasi terakhir.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 sm:w-[240px]">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                <input
                  type="text"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Cari nama atau email..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>

            {loading && !data ? (
              <div className="py-10 text-center text-xs font-semibold text-[var(--ink-muted)]">
                Memuat daftar pengguna...
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ink-muted)] rounded-2xl border border-dashed border-[var(--border-subtle)]">
                {userQuery ? 'Tidak ada pengguna yang cocok dengan pencarian.' : 'Belum ada pengguna terdaftar.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                      <th className="py-2.5 pr-3 font-bold">Pengguna</th>
                      <th className="py-2.5 px-3 font-bold">Dzikir</th>
                      <th className="py-2.5 px-3 font-bold">Murottal</th>
                      <th className="py-2.5 px-3 font-bold">Bookmark</th>
                      <th className="py-2.5 px-3 font-bold">Aktif Terakhir</th>
                      <th className="py-2.5 pl-3 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredUsers.map((u) => {
                      const commentBanActive = Number(u.commentBanUntil || 0) > Date.now();
                      const dmBanActive = Number(u.dmBanUntil || 0) > Date.now();
                      return (
                        <tr key={u.id} className="hover:bg-[var(--surface)]/60 transition">
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5 min-w-[200px]">
                              {isSafeAvatarUrl(u.picture) ? (
                                <img
                                  src={u.picture}
                                  alt={u.name}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                                />
                              ) : (
                                <span className="w-8 h-8 rounded-full bg-emeraldDeep text-goldLight text-xs font-bold flex items-center justify-center shrink-0">
                                  {(u.name || u.email).slice(0, 1).toUpperCase()}
                                </span>
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-[var(--ink)] truncate">{u.name}</p>
                                <p className="text-[11px] text-[var(--ink-muted)] truncate">{u.email}</p>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-800 dark:text-amber-200 border border-amber-400/40 tabular-nums">
                                      <Trophy className="w-2.5 h-2.5" />
                                      Lv. {u.level || 1} · {(u.xp || 0).toLocaleString('id-ID')} XP
                                    </span>
                                    {commentBanActive && (
                                      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                        <Ban className="w-2.5 h-2.5" />
                                        Komentar: {formatBanExpiryId(u.commentBanUntil)}
                                      </span>
                                    )}
                                    {dmBanActive && (
                                      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                        <Lock className="w-2.5 h-2.5" />
                                        Inbox: {formatBanExpiryId(u.dmBanUntil)}
                                      </span>
                                    )}
                                  </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums">
                            {u.totalDzikir.toLocaleString('id-ID')}
                          </td>
                          <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums whitespace-nowrap">
                            {formatDurationCompact(u.murotalSeconds)}
                          </td>
                          <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums">
                            {u.bookmarkCount}
                          </td>
                          <td className="py-3 px-3 text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                            {formatDateShort(u.lastActiveAt)}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenameTarget({
                                    id: u.id,
                                    name: u.name,
                                    email: u.email,
                                    picture: u.picture || '',
                                  });
                                  setRenameDraft(u.name);
                                  setResetPicDraft(false);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--ink)] cursor-pointer transition"
                                title="Ubah nama atau reset foto profil"
                              >
                                <UserCog className="w-3 h-3 text-[var(--primary-ink)]" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBanTarget({
                                    id: u.id,
                                    name: u.name,
                                    email: u.email,
                                    commentBanUntil: u.commentBanUntil,
                                    dmBanUntil: u.dmBanUntil,
                                    banReason: u.banReason,
                                  });
                                  setBanScope('both');
                                  setBanDuration(commentBanActive || dmBanActive ? 'unblock' : '1d');
                                  setBanReasonDraft(u.banReason || '');
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer transition ${
                                  commentBanActive || dmBanActive
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                                }`}
                                title="Atur blokir komentar / inbox"
                              >
                                <Ban className="w-3 h-3" />
                                {commentBanActive || dmBanActive ? 'Kelola Blokir' : 'Blokir'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* LEVELING & QUEST CONFIG */}
        {section === 'leveling' && (() => {
          const POPULAR_SURAH_OPTIONS = [
            { nomor: 1, namaLatin: 'Al-Fatihah' },
            { nomor: 2, namaLatin: 'Al-Baqarah (Ayat Kursi: 255)' },
            { nomor: 18, namaLatin: 'Al-Kahf' },
            { nomor: 36, namaLatin: 'Yasin' },
            { nomor: 55, namaLatin: 'Ar-Rahman' },
            { nomor: 56, namaLatin: "Al-Waqi'ah" },
            { nomor: 67, namaLatin: 'Al-Mulk' },
            { nomor: 78, namaLatin: "An-Naba'" },
            { nomor: 112, namaLatin: 'Al-Ikhlas' },
            { nomor: 113, namaLatin: 'Al-Falaq' },
            { nomor: 114, namaLatin: 'An-Nas' },
          ];
          const surahOptions =
            surahList.length > 0
              ? surahList.map((s) => ({ nomor: s.nomor, namaLatin: s.namaLatin }))
              : POPULAR_SURAH_OPTIONS;

          const getSurahName = (num?: number) => {
            if (!num) return '';
            return (
              surahOptions.find((s) => s.nomor === num)?.namaLatin || `Surah ${num}`
            );
          };

          const surahSearchTerm = qSurahSearch.trim().toLowerCase();
          const filteredSurahOptions = surahSearchTerm
            ? surahOptions.filter(
                (s) =>
                  String(s.nomor) === surahSearchTerm ||
                  String(s.nomor).includes(surahSearchTerm) ||
                  s.namaLatin.toLowerCase().includes(surahSearchTerm)
              )
            : surahOptions;

          const shareCatalogPool =
            qShareKind === 'doa' || qShareKind === 'dzikir'
              ? mergedCatalog.filter((item) => !item.isHidden && item.resolvedKind === qShareKind)
              : [];
          const shareSearchTerm = qShareItemSearch.trim().toLowerCase();
          const filteredShareCatalog = shareSearchTerm
            ? shareCatalogPool.filter(
                (item) =>
                  item.title.toLowerCase().includes(shareSearchTerm) ||
                  (item.category || '').toLowerCase().includes(shareSearchTerm) ||
                  (item.latin || '').toLowerCase().includes(shareSearchTerm) ||
                  (item.arti || '').toLowerCase().includes(shareSearchTerm)
              )
            : shareCatalogPool;
          const selectedShareItem =
            (qShareKind === 'doa' || qShareKind === 'dzikir') && qShareItemId
              ? mergedCatalog.find((item) => item.id === qShareItemId)
              : undefined;

          const isTimeCategory = (cat: QuestCategory) =>
            cat === 'murottal' || cat === 'surah' || cat === 'ruqyah';

          const persistLeveling = async (nextRaw: AppLevelingConfig, toastMsg: string) => {
            if (!cloudAuth.token) return;
            setSaving(true);
            try {
              const clean = sanitizeLevelingConfig(nextRaw);
              const updated = await saveAdminSettings(cloudAuth.token, { leveling: clean });
              const sentCustomCount = (clean.customQuests || []).length;
              const serverSupportsCustom = Array.isArray(updated.leveling?.customQuests);
              const serverCustomCount = serverSupportsCustom
                ? updated.leveling!.customQuests!.length
                : 0;

              if (sentCustomCount > 0 && (!serverSupportsCustom || serverCustomCount === 0)) {
                setLeveling(clean);
                onConfigUpdated({ ...updated, leveling: clean });
                onToast('Backend server perlu diperbarui agar Quest Kustom tersimpan permanen');
                return;
              }
              const sentOverrideCount = Object.keys(clean.builtinQuestOverrides || {}).length;
              const serverOverrides = updated.leveling?.builtinQuestOverrides;
              const serverSupportsOverrides =
                serverOverrides !== undefined &&
                serverOverrides !== null &&
                typeof serverOverrides === 'object';
              const serverOverrideCount = serverSupportsOverrides
                ? Object.keys(serverOverrides).length
                : 0;
              if (sentOverrideCount > 0 && (!serverSupportsOverrides || serverOverrideCount === 0)) {
                setLeveling(clean);
                onConfigUpdated({ ...updated, leveling: clean });
                onToast('Backend server perlu diperbarui agar edit Quest Bawaan tersimpan permanen');
                return;
              }

              onConfigUpdated(updated);
              if (updated.leveling) setLeveling(sanitizeLevelingConfig(updated.leveling));
              else setLeveling(clean);
              onToast(toastMsg);
            } catch (err) {
              onToast(extractApiErrorMessage(err, 'Gagal menyimpan pengaturan quest'));
            } finally {
              setSaving(false);
            }
          };

          const resetQuestDraft = () => {
            setEditingQuestId(null);
            setEditingQuestIsBuiltin(false);
            setQTitle('');
            setQDesc('');
            setQPeriod('daily');
            setQCategory('surah');
            setQTargetSurah(18);
            setQAyatFrom('');
            setQAyatTo('');
            setQRequireFullSurah(false);
            setQTargetDzikirId(DZIKIR_PRESETS[0]?.id || '');
            setQShareKind('any');
            setQShareItemId('');
            setQSurahSearch('');
            setQShareItemSearch('');
            setQTargetValue(5);
            setQRewardXp(80);
            setQAutoSchedule(true);
            setQScheduleDays([5]);
            setQStartTime('');
            setQEnabled(true);
          };

          const openNewQuestEditor = () => {
            resetQuestDraft();
            setQuestEditorOpen(true);
          };

          const openEditQuestEditor = (q: QuestDefinition, isBuiltin = false, isEnabledOverride?: boolean) => {
            setEditingQuestId(q.id);
            setEditingQuestIsBuiltin(isBuiltin);
            setQTitle(q.title);
            setQDesc(q.desc);
            setQPeriod(q.period);
            setQCategory(q.category);
            setQTargetSurah(q.targetSurah || 18);
            setQAyatFrom(q.targetAyatFrom ? String(q.targetAyatFrom) : '');
            setQAyatTo(q.targetAyatTo ? String(q.targetAyatTo) : '');
            setQRequireFullSurah(Boolean(q.requireFullSurah));
            setQTargetDzikirId(q.targetDzikirId || DZIKIR_PRESETS[0]?.id || '');
            setQShareKind(q.targetShareKind || 'any');
            setQShareItemId(q.targetItemId || '');
            setQSurahSearch('');
            setQShareItemSearch('');
            setQTargetValue(
              q.requireFullSurah
                ? q.target
                : isTimeCategory(q.category)
                  ? Math.max(1, Math.round(q.target / 60))
                  : q.target
            );
            setQRewardXp(q.rewardXp);
            setQAutoSchedule(Boolean(q.autoSchedule));
            setQScheduleDays(
              Array.isArray(q.scheduleDays) && q.scheduleDays.length > 0 ? q.scheduleDays : [5]
            );
            setQStartTime(q.startTime || '');
            setQEnabled(isEnabledOverride !== undefined ? isEnabledOverride : q.enabled !== false);
            setQuestEditorOpen(true);
            if (isBuiltin) {
              window.setTimeout(() => {
                questEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 60);
            }
          };

          const toggleDraftDay = (day: number) => {
            setQScheduleDays((prev) =>
              prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
            );
          };

          const handleSaveCustomQuest = async () => {
            const cleanTitle = qTitle.trim();
            if (!cleanTitle) {
              onToast('Judul quest wajib diisi');
              return;
            }
            if (qAutoSchedule && qScheduleDays.length === 0) {
              onToast('Pilih minimal 1 hari untuk jadwal otomatis');
              return;
            }
            const isShareSurah = qCategory === 'share' && qShareKind === 'surah';
            const isShareItem =
              qCategory === 'share' && (qShareKind === 'doa' || qShareKind === 'dzikir');
            if (isShareItem && !qShareItemId) {
              onToast(
                qShareKind === 'doa'
                  ? 'Pilih doa yang harus dibagikan terlebih dahulu'
                  : 'Pilih dzikir yang harus dibagikan terlebih dahulu'
              );
              return;
            }
            const parsedFrom = Number(qAyatFrom) > 0 ? Math.floor(Number(qAyatFrom)) : undefined;
            const parsedTo =
              parsedFrom && Number(qAyatTo) >= parsedFrom ? Math.floor(Number(qAyatTo)) : parsedFrom;
            const usesSurahTarget = qCategory === 'surah' || isShareSurah;
            const surahLabel = usesSurahTarget
              ? `QS. ${getSurahName(qTargetSurah)}${
                  parsedFrom ? (parsedTo && parsedTo > parsedFrom ? ` : ${parsedFrom}-${parsedTo}` : ` : ${parsedFrom}`) : ''
                }`
              : '';
            const dzikirObj =
              qCategory === 'dzikir_item'
                ? DZIKIR_PRESETS.find((d) => d.id === qTargetDzikirId)
                : undefined;
            const shareItemObj = isShareItem
              ? mergedCatalog.find((item) => item.id === qShareItemId)
              : undefined;
            const targetLabel = usesSurahTarget
              ? surahLabel
              : isShareItem
                ? shareItemObj?.title || (qShareKind === 'doa' ? 'Doa Pilihan' : 'Dzikir Pilihan')
                : qCategory === 'dzikir_item'
                  ? dzikirObj?.title || 'Dzikir Pilihan'
                  : qCategory === 'ruqyah'
                    ? 'Audio Ruqyah'
                    : qCategory === 'share'
                      ? 'Bebas'
                      : undefined;
            const isFullSurahMode = qCategory === 'surah' && qRequireFullSurah;
            const fullSurahAyatCount = isFullSurahMode
              ? parsedFrom
                ? Math.max(1, (parsedTo || parsedFrom) - parsedFrom + 1)
                : Math.max(1, getSurahAyatCount(qTargetSurah))
              : 0;
            const numericTarget = isFullSurahMode
              ? fullSurahAyatCount
              : isTimeCategory(qCategory)
                ? Math.max(1, Math.floor(Number(qTargetValue) || 1)) * 60
                : Math.max(1, Math.floor(Number(qTargetValue) || 1));

            const built = sanitizeQuestDefinition({
              id: editingQuestId || `custom_q_${Date.now()}`,
              period: qPeriod,
              category: qCategory,
              title: cleanTitle,
              desc:
                qDesc.trim() ||
                (isFullSurahMode
                  ? `Dengarkan seluruh ${surahLabel} (${fullSurahAyatCount} ayat) tanpa loncat, bisu, atau kecepatan > 1.25x.`
                  : qCategory === 'surah'
                    ? `Dengarkan ${surahLabel} selama ${qTargetValue} menit`
                    : isShareSurah
                      ? `Bagikan ${surahLabel} sebanyak ${qTargetValue}x`
                      : isShareItem
                        ? `Bagikan "${shareItemObj?.title || (qShareKind === 'doa' ? 'doa pilihan' : 'dzikir pilihan')}" sebanyak ${qTargetValue}x`
                        : qCategory === 'ruqyah'
                          ? `Dengarkan audio Ruqyah selama ${qTargetValue} menit`
                          : qCategory === 'dzikir_item'
                            ? `Baca ${dzikirObj?.title || 'dzikir ini'} sebanyak ${qTargetValue}x`
                            : qCategory === 'share'
                              ? `Bagikan kebaikan sebanyak ${qTargetValue}x`
                              : cleanTitle),
              target: numericTarget,
              rewardXp: Math.max(5, Math.floor(Number(qRewardXp) || 50)),
              targetShareKind: qCategory === 'share' ? qShareKind : undefined,
              targetSurah: usesSurahTarget ? qTargetSurah : undefined,
              targetAyatFrom: usesSurahTarget ? parsedFrom : undefined,
              targetAyatTo: usesSurahTarget ? parsedTo : undefined,
              requireFullSurah: isFullSurahMode || undefined,
              targetItemId: isShareItem ? qShareItemId : undefined,
              targetDzikirId: qCategory === 'dzikir_item' ? qTargetDzikirId : undefined,
              targetLabel,
              autoSchedule: qAutoSchedule && qScheduleDays.length > 0 && qScheduleDays.length < 7,
              scheduleDays: qAutoSchedule ? qScheduleDays : [],
              startTime: qStartTime || undefined,
              enabled: qEnabled,
              isCustom: !editingQuestIsBuiltin,
              createdAt: editingQuestId && !editingQuestIsBuiltin
                ? (leveling.customQuests || []).find((x) => x.id === editingQuestId)?.createdAt || Date.now()
                : Date.now(),
            });
            if (!built) return;

            if (editingQuestIsBuiltin && editingQuestId) {
              const prevDisabled = new Set(leveling.disabledBuiltinQuestIds || []);
              if (qEnabled) prevDisabled.delete(editingQuestId);
              else prevDisabled.add(editingQuestId);
              const nextOverrides = {
                ...(leveling.builtinQuestOverrides || {}),
                [editingQuestId]: {
                  ...built,
                  id: editingQuestId,
                  enabled: true,
                  isCustom: false,
                },
              };
              const nextCfg: AppLevelingConfig = {
                ...leveling,
                builtinQuestOverrides: nextOverrides,
                disabledBuiltinQuestIds: Array.from(prevDisabled),
              };
              setLeveling(nextCfg);
              setQuestEditorOpen(false);
              resetQuestDraft();
              await persistLeveling(nextCfg, `Quest bawaan "${built.title}" diperbarui`);
              return;
            }

            const prevList = leveling.customQuests || [];
            const builtKey = getQuestDedupeKey(built);
            const hasDuplicate = prevList.some(
              (item) => item.id !== editingQuestId && getQuestDedupeKey(item) === builtKey
            );
            if (hasDuplicate) {
              onToast(`Quest "${built.title}" dengan pengaturan yang sama sudah ada`);
              return;
            }
            const nextList = editingQuestId
              ? prevList.map((item) => (item.id === editingQuestId ? built : item))
              : [built, ...prevList];

            const nextCfg: AppLevelingConfig = { ...leveling, customQuests: nextList };
            setLeveling(nextCfg);
            setQuestEditorOpen(false);
            resetQuestDraft();
            await persistLeveling(
              nextCfg,
              editingQuestId ? `Quest "${built.title}" diperbarui` : `Quest "${built.title}" ditambahkan`
            );
          };

          const handleQuickTemplate = async (tpl: Partial<QuestDefinition>) => {
            const built = sanitizeQuestDefinition({
              ...tpl,
              id: `custom_q_${Date.now()}`,
              enabled: true,
              isCustom: true,
              createdAt: Date.now(),
            });
            if (!built) return;
            const prevList = leveling.customQuests || [];
            const builtKey = getQuestDedupeKey(built);
            if (prevList.some((item) => getQuestDedupeKey(item) === builtKey)) {
              onToast(`Quest "${built.title}" sudah ada di daftar`);
              return;
            }
            const nextCfg: AppLevelingConfig = {
              ...leveling,
              customQuests: [built, ...prevList],
            };
            setLeveling(nextCfg);
            await persistLeveling(nextCfg, `Template quest "${built.title}" ditambahkan`);
          };

          const handleToggleCustomQuest = async (id: string) => {
            const nextList = (leveling.customQuests || []).map((q) =>
              q.id === id ? { ...q, enabled: q.enabled === false ? true : false } : q
            );
            const nextCfg = { ...leveling, customQuests: nextList };
            setLeveling(nextCfg);
            await persistLeveling(nextCfg, 'Status quest diperbarui');
          };

          const handleDeleteCustomQuest = async (id: string) => {
            const nextList = (leveling.customQuests || []).filter((q) => q.id !== id);
            const nextCfg = { ...leveling, customQuests: nextList };
            setLeveling(nextCfg);
            await persistLeveling(nextCfg, 'Quest kustom dihapus');
          };

          const handleToggleBuiltinQuest = async (id: string) => {
            const prevDisabled = new Set(leveling.disabledBuiltinQuestIds || []);
            if (prevDisabled.has(id)) prevDisabled.delete(id);
            else prevDisabled.add(id);
            const nextCfg = {
              ...leveling,
              disabledBuiltinQuestIds: Array.from(prevDisabled),
            };
            setLeveling(nextCfg);
            await persistLeveling(nextCfg, 'Daftar quest bawaan diperbarui');
          };

          const handleResetBuiltinQuest = async (id: string) => {
            const nextOverrides = { ...(leveling.builtinQuestOverrides || {}) };
            delete nextOverrides[id];
            const nextCfg = {
              ...leveling,
              builtinQuestOverrides: nextOverrides,
            };
            setLeveling(nextCfg);
            if (editingQuestIsBuiltin && editingQuestId === id) {
              setQuestEditorOpen(false);
              resetQuestDraft();
            }
            await persistLeveling(nextCfg, 'Quest bawaan dikembalikan ke setelan awal');
          };

          const customQuestsList = leveling.customQuests || [];
          const disabledBuiltins = new Set(leveling.disabledBuiltinQuestIds || []);
          const builtinOverrides = leveling.builtinQuestOverrides || {};

          return (
            <div className="space-y-4">
              {/* Custom Quest Creator & Scheduler */}
              <div
                className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-4 sm:p-6 space-y-4"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--primary-ink)] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Quest Kustom &amp; Jadwal Otomatis
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5 max-w-2xl">
                      Buat quest khusus seperti mendengarkan Surah/Ayat tertentu, Audio Ruqyah, atau Dzikir pilihan — dan atur agar otomatis aktif pada hari-hari tertentu (mis. setiap Jumat atau Senin &amp; Kamis).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={questEditorOpen ? () => setQuestEditorOpen(false) : openNewQuestEditor}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer transition shrink-0"
                  >
                    {questEditorOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {questEditorOpen ? 'Tutup Form' : 'Buat Quest Baru'}
                  </button>
                </div>

                {/* Quick Templates */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--ink-muted)]">
                    Template cepat sekali klik:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      {
                        label: 'Al-Kahf (Otomatis Jumat)',
                        tpl: {
                          title: 'Murottal Surah Al-Kahf',
                          desc: 'Dengarkan QS. Al-Kahf selama 10 menit di hari Jumat penuh berkah.',
                          period: 'daily' as QuestPeriod,
                          category: 'surah' as QuestCategory,
                          targetSurah: 18,
                          targetLabel: 'QS. Al-Kahf',
                          target: 600,
                          rewardXp: 150,
                          autoSchedule: true,
                          scheduleDays: [5],
                        },
                      },
                      {
                        label: 'Ayat Kursi Harian',
                        tpl: {
                          title: 'Simak Ayat Kursi',
                          desc: 'Dengarkan QS. Al-Baqarah ayat 255 setiap hari.',
                          period: 'daily' as QuestPeriod,
                          category: 'surah' as QuestCategory,
                          targetSurah: 2,
                          targetAyatFrom: 255,
                          targetAyatTo: 255,
                          targetLabel: 'QS. Al-Baqarah : 255',
                          target: 60,
                          rewardXp: 60,
                          autoSchedule: false,
                          scheduleDays: [],
                        },
                      },
                      {
                        label: 'Al-Mulk (Mulai 18.00)',
                        tpl: {
                          title: 'Murottal Al-Mulk',
                          desc: 'Dengarkan QS. Al-Mulk selama 5 menit mulai pukul 18.00 sebagai pelindung malam.',
                          period: 'daily' as QuestPeriod,
                          category: 'surah' as QuestCategory,
                          targetSurah: 67,
                          targetLabel: 'QS. Al-Mulk',
                          target: 300,
                          rewardXp: 90,
                          autoSchedule: false,
                          scheduleDays: [],
                          startTime: '18:00',
                        },
                      },
                      {
                        label: 'Full Al-Mulk (Anti-Curang)',
                        tpl: {
                          title: 'Khatam Al-Mulk Utuh',
                          desc: 'Dengarkan seluruh QS. Al-Mulk (30 ayat) tanpa loncat, bisu, atau kecepatan > 1.25x.',
                          period: 'daily' as QuestPeriod,
                          category: 'surah' as QuestCategory,
                          targetSurah: 67,
                          requireFullSurah: true,
                          targetLabel: 'QS. Al-Mulk',
                          target: 30,
                          rewardXp: 160,
                          autoSchedule: false,
                          scheduleDays: [],
                          startTime: '18:00',
                        },
                      },
                      {
                        label: 'Ruqyah (Senin & Kamis)',
                        tpl: {
                          title: 'Audio Ruqyah Syar’iyyah',
                          desc: 'Dengarkan audio Ruqyah selama 5 menit di hari Senin & Kamis.',
                          period: 'daily' as QuestPeriod,
                          category: 'ruqyah' as QuestCategory,
                          targetLabel: 'Audio Ruqyah',
                          target: 300,
                          rewardXp: 100,
                          autoSchedule: true,
                          scheduleDays: [1, 4],
                        },
                      },
                      {
                        label: 'Dzikir Spesial (Akhir Pekan)',
                        tpl: {
                          title: 'Istighfar Akhir Pekan',
                          desc: 'Perbanyak bacaan dzikir sebanyak 100x setiap Sabtu & Minggu.',
                          period: 'daily' as QuestPeriod,
                          category: 'dzikir' as QuestCategory,
                          target: 100,
                          rewardXp: 110,
                          autoSchedule: true,
                          scheduleDays: [0, 6],
                        },
                      },
                    ].map((item) => {
                      const alreadyExists = customQuestsList.some(
                        (existing) => getQuestDedupeKey(existing) === getQuestDedupeKey(item.tpl)
                      );
                      return (
                        <button
                          key={item.label}
                          type="button"
                          disabled={saving || alreadyExists}
                          onClick={() => handleQuickTemplate(item.tpl)}
                          title={alreadyExists ? 'Template ini sudah ditambahkan' : `Tambahkan ${item.label}`}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                            alreadyExists
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 cursor-not-allowed opacity-80'
                              : 'bg-[var(--surface)] hover:bg-[var(--primary-soft)] text-[var(--ink)] hover:text-[var(--primary-ink)] border-[var(--border-subtle)] cursor-pointer disabled:opacity-50'
                          }`}
                        >
                          {alreadyExists ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editor Form */}
                {questEditorOpen && (
                  <div
                    ref={questEditorRef}
                    className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-4 scroll-mt-20"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-[var(--ink)]">
                        {editingQuestIsBuiltin
                          ? 'Edit Quest Bawaan'
                          : editingQuestId
                            ? 'Edit Quest Kustom'
                            : 'Tambah Quest Kustom Baru'}
                      </p>
                      <div className="flex items-center gap-1.5">
                        {editingQuestIsBuiltin && editingQuestId && builtinOverrides[editingQuestId] && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleResetBuiltinQuest(editingQuestId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reset Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setQEnabled((v) => !v)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            qEnabled
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35'
                          }`}
                        >
                          {qEnabled ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink)]">Judul Quest</span>
                        <input
                          type="text"
                          value={qTitle}
                          onChange={(e) => setQTitle(e.target.value)}
                          placeholder="Contoh: Dengarkan Surah Al-Kahf"
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink)]">Periode Reset</span>
                        <select
                          value={qPeriod}
                          onChange={(e) => setQPeriod(e.target.value as QuestPeriod)}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                        >
                          <option value="daily">Harian (Reset 00:00)</option>
                          <option value="weekly">Mingguan (Reset Senin)</option>
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[var(--ink)]">Deskripsi Singkat</span>
                      <input
                        type="text"
                        value={qDesc}
                        onChange={(e) => setQDesc(e.target.value)}
                        placeholder="Petunjuk untuk pengguna..."
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink)]">Jenis Aktivitas</span>
                        <select
                          value={qCategory}
                          onChange={(e) => {
                            const next = e.target.value as QuestCategory;
                            setQCategory(next);
                            if (next === 'login' || next === 'share') setQTargetValue(1);
                            else if (next === 'comment') setQTargetValue(2);
                            else if (next === 'like') setQTargetValue(3);
                            else if (next === 'dzikir' || next === 'dzikir_item') setQTargetValue(33);
                            else setQTargetValue(5);
                          }}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                        >
                          <option value="surah">Dengarkan Surah / Ayat</option>
                          <option value="ruqyah">Dengarkan Audio Ruqyah</option>
                          <option value="dzikir_item">Dzikir Pilihan Tertentu</option>
                          <option value="murottal">Murottal Umum</option>
                          <option value="dzikir">Dzikir Umum (Tasbih)</option>
                          <option value="like">Berikan Like</option>
                          <option value="comment">Tulis Komentar / Balasan</option>
                          <option value="share">Bagikan Kebaikan (Share)</option>
                          <option value="login">Absen Login</option>
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink)]">
                          Target (
                          {qCategory === 'surah' && qRequireFullSurah
                            ? 'Ayat Utuh'
                            : isTimeCategory(qCategory)
                              ? 'Menit'
                              : qCategory === 'login'
                                ? 'Hari'
                                : 'Kali'}
                          )
                        </span>
                        {qCategory === 'surah' && qRequireFullSurah ? (
                          <div className="w-full rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                            {(() => {
                              const f = Number(qAyatFrom) > 0 ? Math.floor(Number(qAyatFrom)) : 0;
                              const t = f && Number(qAyatTo) >= f ? Math.floor(Number(qAyatTo)) : f;
                              const cnt = f
                                ? Math.max(1, t - f + 1)
                                : Math.max(1, getSurahAyatCount(qTargetSurah));
                              return `${cnt} ayat (otomatis)`;
                            })()}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min={1}
                            max={isTimeCategory(qCategory) ? 720 : qCategory === 'login' ? 7 : 10000}
                            value={qTargetValue}
                            onChange={(e) =>
                              setQTargetValue(Math.max(1, Math.floor(Number(e.target.value) || 1)))
                            }
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                          />
                        )}
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink)]">Hadiah XP</span>
                        <input
                          type="number"
                          min={5}
                          max={10000}
                          value={qRewardXp}
                          onChange={(e) =>
                            setQRewardXp(Math.max(5, Math.floor(Number(e.target.value) || 50)))
                          }
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                        />
                      </label>
                    </div>

                    {qCategory === 'share' && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-2.5">
                        <div>
                          <p className="text-[11px] font-bold text-[var(--ink)]">
                            Target Konten yang Dibagikan
                          </p>
                          <p className="text-[10.5px] text-[var(--ink-muted)]">
                            Pilih apakah quest menghitung semua share atau khusus Surah/Ayat, Doa, atau Dzikir tertentu.
                          </p>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'any', label: 'Bebas' },
                              { id: 'surah', label: 'Surah / Ayat' },
                              { id: 'doa', label: 'Doa' },
                              { id: 'dzikir', label: 'Dzikir' },
                            ] as const
                          ).map((opt) => {
                            const active = qShareKind === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setQShareKind(opt.id);
                                  if (opt.id !== qShareKind) {
                                    setQShareItemId('');
                                    setQShareItemSearch('');
                                  }
                                }}
                                className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                                  active
                                    ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                                    : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--border-subtle)] hover:border-[var(--primary)]/50'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {(qCategory === 'surah' || (qCategory === 'share' && qShareKind === 'surah')) && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-3">
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-bold text-[var(--ink)] block">
                            {qCategory === 'share' ? 'Cari & Pilih Surah yang Dibagikan' : 'Cari & Pilih Surah'}
                          </span>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={qSurahSearch}
                              onChange={(e) => setQSurahSearch(e.target.value)}
                              placeholder="Cari nama atau nomor surah (mis. Al-Mulk atau 67)..."
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] pl-8 pr-8 py-2 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                            />
                            {qSurahSearch && (
                              <button
                                type="button"
                                onClick={() => setQSurahSearch('')}
                                aria-label="Hapus pencarian surah"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          {surahSearchTerm && (
                            <div className="max-h-36 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)]">
                              {filteredSurahOptions.length === 0 ? (
                                <p className="px-3 py-2 text-[11px] text-[var(--ink-muted)]">
                                  Surah tidak ditemukan.
                                </p>
                              ) : (
                                filteredSurahOptions.slice(0, 20).map((s) => {
                                  const selected = s.nomor === qTargetSurah;
                                  return (
                                    <button
                                      key={s.nomor}
                                      type="button"
                                      onClick={() => {
                                        setQTargetSurah(s.nomor);
                                        setQSurahSearch('');
                                      }}
                                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between cursor-pointer transition ${
                                        selected
                                          ? 'bg-[var(--primary)]/12 text-[var(--primary-ink)] font-bold'
                                          : 'text-[var(--ink)] hover:bg-[var(--surface-strong)]'
                                      }`}
                                    >
                                      <span>
                                        {s.nomor}. {s.namaLatin}
                                      </span>
                                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="block space-y-1 sm:col-span-1">
                            <span className="text-[11px] font-bold text-[var(--ink)]">Surah Terpilih</span>
                            <select
                              value={qTargetSurah}
                              onChange={(e) => setQTargetSurah(Number(e.target.value))}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)]"
                            >
                              {surahOptions.map((s) => (
                                <option key={s.nomor} value={s.nomor}>
                                  {s.nomor}. {s.namaLatin}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] font-bold text-[var(--ink)]">
                              Ayat Mulai (opsional)
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={286}
                              value={qAyatFrom}
                              onChange={(e) => setQAyatFrom(e.target.value)}
                              placeholder="Kosong = seluruh surah"
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] font-bold text-[var(--ink)]">
                              Ayat Selesai (opsional)
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={286}
                              value={qAyatTo}
                              onChange={(e) => setQAyatTo(e.target.value)}
                              placeholder="Mis. 10 atau 255"
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                            />
                          </label>
                        </div>

                        {qCategory === 'surah' && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-2.5">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-[11.5px] font-extrabold text-[var(--ink)] flex items-center gap-1.5">
                                <Shield className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
                                Wajib Dengarkan Seluruh Ayat (Anti-Curang)
                              </p>
                              <p className="text-[10.5px] text-[var(--ink-muted)] leading-snug">
                                Setiap ayat wajib didengarkan utuh tanpa loncat, audio bisu (mute), atau kecepatan &gt; 1.25x.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setQRequireFullSurah((v) => !v)}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition shrink-0 ${
                                qRequireFullSurah
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
                              }`}
                            >
                              {qRequireFullSurah ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {qCategory === 'share' && (qShareKind === 'doa' || qShareKind === 'dzikir') && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--ink)]">
                            {qShareKind === 'doa' ? 'Cari & Pilih Doa' : 'Cari & Pilih Dzikir'}
                          </span>
                          <span className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                            {filteredShareCatalog.length} ditemukan
                          </span>
                        </div>

                        {selectedShareItem && (
                          <div className="rounded-xl border border-[var(--primary)]/35 bg-[var(--primary)]/8 px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[var(--primary-ink)] truncate">
                                Terpilih: {selectedShareItem.title}
                              </p>
                              {selectedShareItem.category && (
                                <p className="text-[10.5px] text-[var(--ink-muted)] truncate">
                                  {selectedShareItem.category}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setQShareItemId('')}
                              className="text-[10.5px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] shrink-0 cursor-pointer"
                            >
                              Ganti
                            </button>
                          </div>
                        )}

                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={qShareItemSearch}
                            onChange={(e) => setQShareItemSearch(e.target.value)}
                            placeholder={
                              qShareKind === 'doa'
                                ? 'Cari judul doa, latin, atau arti...'
                                : 'Cari judul dzikir, latin, atau arti...'
                            }
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] pl-8 pr-8 py-2 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                          />
                          {qShareItemSearch && (
                            <button
                              type="button"
                              onClick={() => setQShareItemSearch('')}
                              aria-label="Hapus pencarian"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="max-h-52 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)]">
                          {filteredShareCatalog.length === 0 ? (
                            <p className="px-3 py-3 text-[11px] text-[var(--ink-muted)] text-center">
                              Tidak ada {qShareKind === 'doa' ? 'doa' : 'dzikir'} yang cocok.
                            </p>
                          ) : (
                            filteredShareCatalog.slice(0, 40).map((item) => {
                              const selected = item.id === qShareItemId;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setQShareItemId(item.id)}
                                  className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 cursor-pointer transition ${
                                    selected
                                      ? 'bg-[var(--primary)]/12 text-[var(--primary-ink)]'
                                      : 'text-[var(--ink)] hover:bg-[var(--surface-strong)]'
                                  }`}
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <p className={`text-xs truncate ${selected ? 'font-extrabold' : 'font-bold'}`}>
                                      {item.title}
                                    </p>
                                    <p className="text-[10.5px] text-[var(--ink-muted)] line-clamp-1">
                                      {item.category ? `${item.category} · ` : ''}
                                      {item.arti || item.latin || ''}
                                    </p>
                                  </div>
                                  {selected && (
                                    <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--primary-ink)]" />
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}

                    {qCategory === 'dzikir_item' && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-bold text-[var(--ink)]">
                            Pilih Bacaan Dzikir (di Tasbih)
                          </span>
                          <select
                            value={qTargetDzikirId}
                            onChange={(e) => setQTargetDzikirId(e.target.value)}
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)]"
                          >
                            {DZIKIR_PRESETS.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.title} (target default {d.target}x)
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    )}

                    {/* Auto Day Scheduling */}
                    <div className="rounded-xl border border-amber-400/35 bg-[var(--surface-strong)] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[var(--ink)]">
                            Jadwal Otomatis Hari Tertentu
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            Jika aktif, quest akan muncul otomatis hanya pada hari yang dipilih.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQAutoSchedule((v) => !v)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                            qAutoSchedule
                              ? 'bg-amber-400/20 text-amber-800 dark:text-amber-200 border-amber-400/45'
                              : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {qAutoSchedule ? 'Hari Tertentu' : 'Setiap Hari'}
                        </button>
                      </div>

                      {qAutoSchedule && (
                        <>
                          <div className="grid grid-cols-7 gap-1.5">
                            {DAY_OF_WEEK_OPTIONS.map((d) => {
                              const selected = qScheduleDays.includes(d.day);
                              return (
                                <button
                                  key={d.day}
                                  type="button"
                                  onClick={() => toggleDraftDay(d.day)}
                                  className={`py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer transition ${
                                    selected
                                      ? 'bg-[var(--primary)] text-white border-[var(--primary)] shadow-sm'
                                      : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                                  }`}
                                >
                                  {d.short}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQScheduleDays([5])}
                              className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              Jumat saja
                            </button>
                            <button
                              type="button"
                              onClick={() => setQScheduleDays([1, 4])}
                              className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              Senin &amp; Kamis
                            </button>
                            <button
                              type="button"
                              onClick={() => setQScheduleDays([0, 6])}
                              className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              Akhir Pekan
                            </button>
                            <button
                              type="button"
                              onClick={() => setQScheduleDays([1, 2, 3, 4, 5])}
                              className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              Hari Kerja
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Start Time / Unlock Schedule */}
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[var(--ink)] flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-500" />
                            Jam Mulai Quest (Opsional)
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            Jika diatur (mis. 18.00), quest tampil terkunci dengan ikon gembok hingga waktu tiba.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            value={qStartTime}
                            onChange={(e) => setQStartTime(e.target.value)}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                          />
                          {qStartTime && (
                            <button
                              type="button"
                              onClick={() => setQStartTime('')}
                              className="px-2 py-1.5 rounded-lg text-[10.5px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              Bebas
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Bebas', value: '' },
                          { label: '04.30 (Subuh)', value: '04:30' },
                          { label: '06.00 (Pagi)', value: '06:00' },
                          { label: '12.00 (Dzuhur)', value: '12:00' },
                          { label: '15.30 (Ashar)', value: '15:30' },
                          { label: '18.00 (Maghrib)', value: '18:00' },
                          { label: '19.30 (Isya)', value: '19:30' },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setQStartTime(preset.value)}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer transition ${
                              qStartTime === preset.value
                                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setQuestEditorOpen(false);
                          resetQuestDraft();
                        }}
                        className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveCustomQuest}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {saving ? 'Menyimpan...' : editingQuestId ? 'Simpan Perubahan' : 'Tambahkan Quest'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Existing Custom Quests List */}
                {customQuestsList.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface)] p-5 text-center text-xs text-[var(--ink-muted)]">
                    Belum ada quest kustom. Klik <strong>Buat Quest Baru</strong> atau pilih salah satu template di atas.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {customQuestsList.map((q) => (
                      <div
                        key={q.id}
                        className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 bg-[var(--surface)] ${
                          q.enabled === false
                            ? 'border-[var(--border-subtle)] opacity-65'
                            : 'border-amber-400/35'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[var(--ink)] leading-snug">
                              {q.title}
                            </p>
                            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                              {q.period === 'daily' ? 'Harian' : 'Mingguan'} · {formatQuestScheduleLabel(q)}
                              {q.startTime ? ` · Mulai ${formatQuestStartTimeLabel(q.startTime)}` : ''}
                              {q.targetLabel ? ` · ${q.targetLabel}` : ''}
                            </p>
                            <p className="text-[10.5px] font-semibold text-[var(--primary-ink)] mt-0.5 tabular-nums flex items-center gap-1.5 flex-wrap">
                              <span>
                                Target: {formatQuestUnitValue(q.target, q.unit)}
                                {q.requireFullSurah ? (q.targetSurah ? ' ayat' : ' surah') : ''} · +{q.rewardXp} XP
                              </span>
                              {q.requireFullSurah && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                                  <Shield className="w-3 h-3" />
                                  Anti-Curang
                                </span>
                              )}
                              {q.startTime && (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                  <Lock className="w-3 h-3" />
                                  Terkunci s.d. {formatQuestStartTimeLabel(q.startTime)}
                                </span>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleToggleCustomQuest(q.id)}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer shrink-0 ${
                              q.enabled !== false
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35'
                            }`}
                          >
                            {q.enabled !== false ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </div>

                        <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
                          <button
                            type="button"
                            onClick={() => openEditQuestEditor(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] hover:text-[var(--primary-ink)] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteCustomQuest(q.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-rose-400/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Level System & Builtin Quests Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await persistLeveling(
                    leveling,
                    `Pengaturan Level disimpan (Maks. Level ${leveling.maxLevel})`
                  );
                }}
                className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-4 sm:p-6 space-y-5"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--primary-ink)] flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      Pengaturan Level &amp; XP
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Atur batas level maksimal (bawaan Level 1–100, hingga Level 1.000) serta kebutuhan XP tiap level.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </div>

                {/* Enable Toggle */}
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--ink)]">Aktifkan Sistem Quest &amp; Level</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Tampilkan quest harian/mingguan dan progres level XP untuk semua pengguna.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLeveling((p) => ({ ...p, enabled: !p.enabled }))}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition border shrink-0 ${
                      leveling.enabled
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35'
                    }`}
                  >
                    {leveling.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                {/* Max Level & Quick Add */}
                <div className="rounded-2xl border border-amber-400/35 bg-[var(--surface)] p-4 space-y-3">
                  <div className="grid sm:grid-cols-3 gap-3">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-bold text-[var(--ink)]">Level Maksimal</span>
                      <input
                        type="number"
                        min={10}
                        max={1000}
                        value={leveling.maxLevel}
                        onChange={(e) =>
                          setLeveling((p) => ({
                            ...p,
                            maxLevel: Math.max(10, Math.min(1000, Math.floor(Number(e.target.value) || 100))),
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-sm font-bold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-bold text-[var(--ink)]">XP Dasar (Lv 1 → 2)</span>
                      <input
                        type="number"
                        min={20}
                        max={5000}
                        value={leveling.baseXp}
                        onChange={(e) =>
                          setLeveling((p) => ({
                            ...p,
                            baseXp: Math.max(20, Math.min(5000, Math.floor(Number(e.target.value) || 100))),
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-sm font-bold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-bold text-[var(--ink)]">Kenaikan XP / Level</span>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={leveling.stepXp}
                        onChange={(e) =>
                          setLeveling((p) => ({
                            ...p,
                            stepXp: Math.max(0, Math.min(1000, Math.floor(Number(e.target.value) || 0))),
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-sm font-bold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-bold text-[var(--ink-muted)] mr-1">
                      Tambah cepat:
                    </span>
                    {[10, 25, 50].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() =>
                          setLeveling((p) => ({
                            ...p,
                            maxLevel: Math.min(1000, p.maxLevel + inc),
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-amber-400/20 hover:bg-amber-400/30 text-amber-800 dark:text-amber-200 border border-amber-400/40 cursor-pointer transition"
                      >
                        +{inc} Level
                      </button>
                    ))}
                    {[100, 150, 200, 500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setLeveling((p) => ({ ...p, maxLevel: preset }))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                          leveling.maxLevel === preset
                            ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                            : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live XP Curve Preview */}
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
                  <p className="text-xs font-extrabold text-[var(--ink)]">
                    Simulasi Kebutuhan XP
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                    {Array.from(
                      new Set([1, 10, 25, 50, 100, leveling.maxLevel].filter((lv) => lv <= leveling.maxLevel))
                    )
                      .sort((a, b) => a - b)
                      .map((lv) => (
                        <div
                          key={lv}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-2 text-center"
                        >
                          <p className="text-[10px] font-bold text-[var(--ink-muted)]">Lv. {lv}</p>
                          <p className="text-xs font-extrabold text-[var(--primary-ink)] tabular-nums mt-0.5">
                            {totalXpForLevel(lv, leveling).toLocaleString('id-ID')} XP
                          </p>
                          <p className="text-[9.5px] text-[var(--ink-muted)] tabular-nums">
                            +{xpRequiredForLevel(lv, leveling).toLocaleString('id-ID')}/lv
                          </p>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Built-in Quests with Edit, Reset & Enable/Disable toggles */}
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[var(--ink)]">
                      Quest Bawaan ({QUEST_DEFINITIONS.length - disabledBuiltins.size}/{QUEST_DEFINITIONS.length} aktif)
                    </p>
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      Bisa diedit judul, target, XP, jadwal hari, jam mulai, &amp; anti-curang
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {QUEST_DEFINITIONS.map((baseQ) => {
                      const q = getEffectiveBuiltinQuest(baseQ, leveling);
                      const isOverridden = Boolean(builtinOverrides[baseQ.id]);
                      const active = !disabledBuiltins.has(baseQ.id);
                      return (
                        <div
                          key={baseQ.id}
                          className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2.5 flex items-start justify-between gap-2 ${
                            active ? '' : 'opacity-65'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs font-bold text-[var(--ink)] truncate">
                              {q.title}
                              {isOverridden && (
                                <span className="ml-1.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  · Diubah
                                </span>
                              )}
                            </p>
                            <p className="text-[10.5px] text-[var(--ink-muted)] leading-snug tabular-nums">
                              {q.period === 'daily' ? 'Harian' : 'Mingguan'} · Target:{' '}
                              {formatQuestUnitValue(q.target, q.unit)}
                              {q.requireFullSurah ? (q.targetSurah ? ' ayat' : ' surah') : ''} · +{q.rewardXp} XP
                              {q.autoSchedule ? ` · ${formatQuestScheduleLabel(q)}` : ''}
                              {q.startTime ? ` · Mulai ${formatQuestStartTimeLabel(q.startTime)}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => openEditQuestEditor(q, true, active)}
                              title={`Edit ${q.title}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink)] hover:text-[var(--primary-ink)] cursor-pointer disabled:opacity-50"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            {isOverridden && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleResetBuiltinQuest(baseQ.id)}
                                title="Kembalikan ke bawaan awal"
                                className="inline-flex items-center justify-center p-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleBuiltinQuest(baseQ.id)}
                              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer shrink-0 ${
                                active
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                  : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35'
                              }`}
                            >
                              {active ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </form>
            </div>
          );
        })()}

        {/* COMMUNITY LOCK & USERNAME LIMITS */}
        {section === 'community' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cloudAuth.token) return;
              setSaving(true);
              try {
                const updated = await saveAdminSettings(cloudAuth.token, { community });
                onConfigUpdated(updated);
                if (updated.community) setCommunity(updated.community);
                onToast('Pengaturan moderasi & komunitas disimpan');
              } catch (err) {
                onToast(extractApiErrorMessage(err, 'Gagal menyimpan pengaturan komunitas'));
              } finally {
                setSaving(false);
              }
            }}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Moderasi Komunitas &amp; Batas Ganti Nama
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Kunci atau aktifkan komentar &amp; pesan langsung secara global, serta atur berapa kali pengguna boleh mengganti nama. Admin tetap dapat mengakses semua fitur saat dikunci.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Toggle Comments */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    {community.commentsEnabled ? (
                      <Unlock className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Lock className="w-4 h-4 text-rose-500" />
                    )}
                    Komentar Doa &amp; Dzikir
                  </div>
                  <p className="text-[11.5px] text-[var(--ink-muted)]">
                    {community.commentsEnabled
                      ? 'Aktif — pengguna dapat menulis komentar & balasan.'
                      : 'Dikunci — hanya Admin yang dapat menulis komentar.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCommunity((p) => ({ ...p, commentsEnabled: !p.commentsEnabled }))
                  }
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    community.commentsEnabled ? 'bg-emeraldDeep' : 'bg-slate-400 dark:bg-slate-700'
                  }`}
                  role="switch"
                  aria-checked={community.commentsEnabled}
                  aria-label="Aktifkan komentar"
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      community.commentsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Toggle DM */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <MessageSquare
                      className={`w-4 h-4 ${
                        community.dmEnabled ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    />
                    Pesan Langsung (Inbox)
                  </div>
                  <p className="text-[11.5px] text-[var(--ink-muted)]">
                    {community.dmEnabled
                      ? 'Aktif — pengguna dapat berkirim pesan pribadi.'
                      : 'Dikunci — pengguna tidak dapat mengirim pesan baru.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCommunity((p) => ({ ...p, dmEnabled: !p.dmEnabled }))}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    community.dmEnabled ? 'bg-emeraldDeep' : 'bg-slate-400 dark:bg-slate-700'
                  }`}
                  role="switch"
                  aria-checked={community.dmEnabled}
                  aria-label="Aktifkan pesan langsung"
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      community.dmEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Username Change Quota */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[var(--ink)]">
                    Izinkan Pengguna Mengganti Nama
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-muted)]">
                    Jika dimatikan, hanya Admin yang dapat mengubah nama pengguna.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCommunity((p) => ({
                      ...p,
                      allowUsernameChange: !p.allowUsernameChange,
                    }))
                  }
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    community.allowUsernameChange
                      ? 'bg-emeraldDeep'
                      : 'bg-slate-400 dark:bg-slate-700'
                  }`}
                  role="switch"
                  aria-checked={community.allowUsernameChange}
                  aria-label="Izinkan ganti nama"
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      community.allowUsernameChange ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Batas Maksimal Ganti Nama
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={community.usernameChangeLimit}
                    onChange={(e) =>
                      setCommunity((p) => ({
                        ...p,
                        usernameChangeLimit: Math.max(
                          0,
                          Math.min(100, Number(e.target.value || 0))
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Periode Hitung</span>
                  <select
                    value={community.usernameChangePeriod}
                    onChange={(e) =>
                      setCommunity((p) => ({
                        ...p,
                        usernameChangePeriod: e.target.value as UsernameChangePeriod,
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  >
                    <option value="day">Per Hari</option>
                    <option value="month">Per Bulan</option>
                    <option value="year">Per Tahun</option>
                  </select>
                </label>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Contoh: nilai <strong>{community.usernameChangeLimit}</strong> dengan periode{' '}
                <strong>
                  {community.usernameChangePeriod === 'day'
                    ? 'Per Hari'
                    : community.usernameChangePeriod === 'year'
                      ? 'Per Tahun'
                      : 'Per Bulan'}
                </strong>{' '}
                berarti setiap pengguna dapat mengganti nama hingga {community.usernameChangeLimit}× dalam 1{' '}
                {community.usernameChangePeriod === 'day'
                  ? 'hari'
                  : community.usernameChangePeriod === 'year'
                    ? 'tahun'
                    : 'bulan'}
                .
              </p>
            </div>

            {/* Chat Auto-Delete Default Setting */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <Clock className="w-4 h-4 text-[var(--primary-ink)]" />
                    Hapus Otomatis Chat (Default)
                  </div>
                  <p className="text-[11.5px] text-[var(--ink-muted)]">
                    Berlaku otomatis untuk seluruh percakapan baru &amp; lama yang memakai pengaturan Default.
                  </p>
                </div>
                <select
                  value={community.chatAutoDelete || 'off'}
                  onChange={(e) =>
                    setCommunity((p) => ({
                      ...p,
                      chatAutoDelete: e.target.value as ChatAutoDeleteOption,
                    }))
                  }
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep sm:min-w-[200px]"
                >
                  {CHAT_AUTO_DELETE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Status saat ini:{' '}
                <strong>
                  {CHAT_AUTO_DELETE_OPTIONS.find(
                    (o) => o.value === (community.chatAutoDelete || 'off')
                  )?.label || 'Nonaktif'}
                </strong>
                . Pesan yang melewati batas waktu akan otomatis dihapus saat dibuka atau saat pengaturan disimpan.
              </p>
            </div>

            {/* Comment Pagination / Progressive Display Settings */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[var(--ink)]">
                  Tampilan &amp; Muat Bertahap Komentar
                </p>
                <p className="text-[11.5px] text-[var(--ink-muted)]">
                  Atur berapa banyak komentar dan balasan yang tampil di awal agar utas tetap ringkas di layar HP maupun desktop.
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Komentar Awal
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={community.commentsInitialCount ?? 5}
                    onChange={(e) =>
                      setCommunity((p) => ({
                        ...p,
                        commentsInitialCount: Math.max(
                          1,
                          Math.min(50, Math.floor(Number(e.target.value) || 1))
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Balasan Awal / Utas
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={community.repliesInitialCount ?? 2}
                    onChange={(e) =>
                      setCommunity((p) => ({
                        ...p,
                        repliesInitialCount: Math.max(
                          0,
                          Math.min(20, Math.floor(Number(e.target.value) || 0))
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Tambah Tiap Muat Ulang
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={community.commentsLoadMoreStep ?? 5}
                    onChange={(e) =>
                      setCommunity((p) => ({
                        ...p,
                        commentsLoadMoreStep: Math.max(
                          1,
                          Math.min(50, Math.floor(Number(e.target.value) || 1))
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Saat dibuka tampil <strong>{community.commentsInitialCount ?? 5}</strong> komentar utama dengan{' '}
                <strong>{community.repliesInitialCount ?? 2}</strong> balasan per utas (isi <strong>0</strong> jika balasan ingin tersembunyi dulu), lalu bertambah{' '}
                <strong>+{community.commentsLoadMoreStep ?? 5}</strong> tiap kali menekan <em>Muat lebih banyak</em>.
              </p>
            </div>

            {/* 1-Click Clear All Chats */}
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4" />
                  Bersihkan Semua Isi Chat Pengguna
                </p>
                <p className="text-[11.5px] text-rose-700/90 dark:text-rose-200/85">
                  Menghapus permanen seluruh pesan langsung milik semua pengguna sekaligus (notifikasi pesan ikut direset).
                </p>
              </div>
              {clearChatConfirm ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={clearChatBusy}
                    onClick={() => setClearChatConfirm(false)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer disabled:opacity-60"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={clearChatBusy}
                    onClick={async () => {
                      if (!cloudAuth.token) return;
                      setClearChatBusy(true);
                      try {
                        const res = await clearAllAdminChats(cloudAuth.token);
                        setClearChatConfirm(false);
                        onToast(`Berhasil membersihkan ${res.deletedCount} pesan dari semua pengguna.`);
                      } catch (err) {
                        onToast(extractApiErrorMessage(err, 'Gagal membersihkan isi chat.'));
                      } finally {
                        setClearChatBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {clearChatBusy ? 'Membersihkan...' : 'Ya, Hapus Semua'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setClearChatConfirm(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold cursor-pointer transition shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Bersihkan Semua Chat
                </button>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan Moderasi'}
              </button>
            </div>
          </form>
        )}

        {/* MENU ORDER MANAGER */}
        {section === 'menu' && (
          <form
            onSubmit={handleSaveMenuOrder}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Atur Urutan &amp; Label Menu Ibadah &amp; Belajar
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Seret kartu atau gunakan panah untuk mengatur posisi, pilih label <strong>Baru</strong> / <strong>Coming Soon</strong> / <strong>Tanpa Label</strong> lewat dropdown, lalu klik ikon mata untuk menampilkan atau menyembunyikan menu. Menu berlabel <strong>Coming Soon</strong> terkunci bagi pengguna biasa, namun tetap dapat dibuka oleh admin untuk pratinjau.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMenuOrder((prev) => prev.map((m) => ({ ...m, badge: 'none' })))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400/40 transition cursor-pointer"
                >
                  Hilangkan Semua Label
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOrder(normalizeMenuOrder(DEFAULT_MENU_ORDER))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink)] hover:border-teal-300/50 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Bawaan
                </button>
              </div>
            </div>

            <ul className="space-y-2.5">
              {menuOrder.map((entry, idx) => {
                const meta = MENU_LABEL_MAP.get(entry.id);
                if (!meta) return null;
                return (
                  <li
                    key={entry.id}
                    draggable
                    onDragStart={() => setDragMenuIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragMenuIdx !== null && dragMenuIdx !== idx) {
                        handleMoveMenuItem(dragMenuIdx, idx);
                      }
                      setDragMenuIdx(null);
                    }}
                    onDragEnd={() => setDragMenuIdx(null)}
                    className={`rounded-2xl border p-3 sm:px-3.5 sm:py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 transition select-none ${
                      dragMenuIdx === idx
                        ? 'border-teal-300/70 bg-teal-400/15 scale-[1.01]'
                        : entry.enabled
                          ? 'border-[var(--border-subtle)] bg-[var(--surface)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface)]/45 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="text-[var(--ink-muted)] cursor-grab active:cursor-grabbing shrink-0"
                        title="Seret untuk mengurutkan"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <span className="w-6 h-6 rounded-lg neu-inset text-[11px] font-extrabold text-[var(--primary-ink)] flex items-center justify-center tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-[13px] sm:text-sm font-bold text-[var(--ink)] truncate">
                            {meta.label}
                          </p>
                          {(entry.badge || 'none') === 'new' && (
                            <span className="text-[9px] font-extrabold tracking-wider uppercase px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 text-amber-950 shrink-0 whitespace-nowrap">
                              Baru
                            </span>
                          )}
                          {(entry.badge || 'none') === 'coming_soon' && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-200/90 text-amber-950 shrink-0 whitespace-nowrap">
                              Coming Soon
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                          {meta.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 border-t border-[var(--border-subtle)] sm:pt-0 sm:border-t-0 shrink-0">
                      <select
                        aria-label={`Label untuk ${meta.label}`}
                        value={entry.badge || 'none'}
                        onChange={(e) => {
                          const nextBadge = e.target.value as MenuBadge;
                          setMenuOrder((prev) =>
                            prev.map((m) =>
                              m.id === entry.id ? { ...m, badge: nextBadge } : m
                            )
                          );
                        }}
                        className="flex-1 sm:flex-none sm:w-[136px] min-w-0 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 text-[11.5px] font-semibold text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                      >
                        <option value="none">Tanpa Label</option>
                        <option value="new">Baru</option>
                        <option value="coming_soon">Coming Soon</option>
                      </select>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveMenuItem(idx, idx - 1)}
                          disabled={idx === 0}
                          aria-label={`Geser ${meta.label} ke atas`}
                          className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] hover:border-teal-300/60 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveMenuItem(idx, idx + 1)}
                          disabled={idx === menuOrder.length - 1}
                          aria-label={`Geser ${meta.label} ke bawah`}
                          className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] hover:border-teal-300/60 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMenuOrder((prev) =>
                              prev.map((m) =>
                                m.id === entry.id ? { ...m, enabled: !m.enabled } : m
                              )
                            )
                          }
                          aria-label={entry.enabled ? `Sembunyikan ${meta.label}` : `Tampilkan ${meta.label}`}
                          title={entry.enabled ? 'Tampil di Beranda' : 'Disembunyikan'}
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition ${
                            entry.enabled
                              ? 'border-teal-400/40 bg-teal-400/15 text-[var(--primary-ink)]'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {entry.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Menu & Label'}
              </button>
            </div>
          </form>
        )}

        {/* DOA & DZIKIR MANAGER */}
        {section === 'doa' && (
          <div
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Kelola Semua Doa &amp; Dzikir
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Edit semua doa dan dzikir (bawaan aplikasi, pilihan admin, dan kiriman pengguna yang sudah disetujui) serta tinjau pengajuan baru maupun permintaan hapus.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setDoaSubTab('catalog')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                    doaSubTab === 'catalog'
                      ? 'bg-emeraldDeep text-white shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Katalog ({mergedCatalog.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDoaSubTab('submissions')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                    doaSubTab === 'submissions'
                      ? 'bg-emeraldDeep text-white shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Antrian Pengguna
                  {pendingSubCount > 0 && (
                    <span
                      className={`inline-flex items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                        doaSubTab === 'submissions'
                          ? 'bg-amber-400 text-emeraldDark'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {pendingSubCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {doaSubTab === 'catalog' ? (
              <form onSubmit={handleSaveDoaList} className="space-y-4">
                {doaDirty && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5">
                    <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                      Ada perubahan Doa &amp; Dzikir yang belum diterbitkan ke server.
                    </p>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'Menyimpan...' : 'Simpan Sekarang'}
                    </button>
                  </div>
                )}

                {/* Add New Admin Doa / Dzikir */}
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[var(--primary-ink)]">
                      Tambah Doa atau Dzikir Baru (Admin)
                    </p>
                    <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-0.5">
                      {(['doa', 'dzikir'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            setNewDoaKind(k);
                            if (newDoaCategory === 'Doa Harian' && k === 'dzikir') {
                              setNewDoaCategory('Dzikir Pilihan');
                            } else if (newDoaCategory === 'Dzikir Pilihan' && k === 'doa') {
                              setNewDoaCategory('Doa Harian');
                            }
                          }}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                            newDoaKind === k
                              ? 'bg-emeraldDeep text-white'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {k === 'doa' ? 'Doa' : 'Dzikir'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-[1fr_170px_110px] gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[var(--ink-muted)]">Judul *</span>
                      <input
                        type="text"
                        maxLength={120}
                        value={newDoaTitle}
                        onChange={(e) => setNewDoaTitle(e.target.value)}
                        placeholder={
                          newDoaKind === 'dzikir'
                            ? 'Contoh: Shalawat Ibrahimiyah'
                            : 'Contoh: Doa untuk Kedua Orang Tua'
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[var(--ink-muted)]">Kategori</span>
                      <input
                        type="text"
                        maxLength={60}
                        value={newDoaCategory}
                        onChange={(e) => setNewDoaCategory(e.target.value)}
                        placeholder={newDoaKind === 'dzikir' ? 'Dzikir Pilihan' : 'Doa Harian'}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[var(--ink-muted)]">Target Hitung</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={newDoaTarget}
                        onChange={(e) => setNewDoaTarget(Number(e.target.value))}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[var(--ink-muted)]">Teks Arab</span>
                    <textarea
                      rows={2}
                      dir="rtl"
                      maxLength={2000}
                      value={newDoaArab}
                      onChange={(e) => setNewDoaArab(e.target.value)}
                      placeholder="رَبِّ اغْفِرْ لِيْ وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِيْ صَغِيْرَا"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 font-arabic text-[20px] leading-relaxed text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[var(--ink-muted)]">Transliterasi Latin</span>
                    <input
                      type="text"
                      maxLength={2000}
                      value={newDoaLatin}
                      onChange={(e) => setNewDoaLatin(e.target.value)}
                      placeholder="Rabbighfir lii waliwaalidayya warhamhumaa kamaa rabbayaanii shaghiiraa"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[var(--ink-muted)]">Arti / Terjemahan</span>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={newDoaArti}
                      onChange={(e) => setNewDoaArti(e.target.value)}
                      placeholder="Ya Tuhanku, ampunilah dosaku dan dosa kedua orang tuaku, sayangilah mereka sebagaimana mereka menyayangiku di waktu kecil."
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddDoaItem}
                    className="la-accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambahkan {newDoaKind === 'dzikir' ? 'Dzikir' : 'Doa'} ke Daftar
                  </button>
                </div>

                {/* Search & Filter */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'doa', label: 'Doa' },
                        { id: 'dzikir', label: 'Dzikir' },
                        { id: 'builtin', label: 'Bawaan' },
                        { id: 'admin', label: 'Admin' },
                        { id: 'community', label: 'Komunitas' },
                        { id: 'hidden', label: 'Disembunyikan' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCatalogFilter(f.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border whitespace-nowrap cursor-pointer transition ${
                          catalogFilter === f.id
                            ? 'bg-emeraldDeep text-white border-emeraldDeep'
                            : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 md:w-[220px]">
                    <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Cari judul, arti, penulis..."
                      className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                    />
                  </div>
                </div>

                {/* Full Catalog List */}
                {filteredCatalog.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] text-center py-6 rounded-2xl border border-dashed border-[var(--border-subtle)]">
                    Tidak ada doa atau dzikir yang sesuai filter.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {filteredCatalog.map((item) => {
                      const isEditing = editingDoaId === item.id;
                      return (
                        <li
                          key={item.id}
                          className={`rounded-2xl border px-4 py-3 space-y-2.5 transition ${
                            item.isHidden
                              ? 'border-dashed border-[var(--border-subtle)] bg-[var(--surface)]/60 opacity-75'
                              : 'border-[var(--border-subtle)] bg-[var(--surface)]'
                          }`}
                        >
                          {isEditing ? (
                            <div className="space-y-2.5">
                              <div className="grid sm:grid-cols-[1fr_110px_150px_90px] gap-2">
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={editDoaDraft.title}
                                  onChange={(e) =>
                                    setEditDoaDraft((d) => ({ ...d, title: e.target.value }))
                                  }
                                  placeholder="Judul"
                                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                                />
                                <select
                                  value={editDoaDraft.kind}
                                  onChange={(e) =>
                                    setEditDoaDraft((d) => ({
                                      ...d,
                                      kind: e.target.value === 'dzikir' ? 'dzikir' : 'doa',
                                    }))
                                  }
                                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                                >
                                  <option value="doa">Doa</option>
                                  <option value="dzikir">Dzikir</option>
                                </select>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={editDoaDraft.category}
                                  onChange={(e) =>
                                    setEditDoaDraft((d) => ({ ...d, category: e.target.value }))
                                  }
                                  placeholder="Kategori"
                                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={10000}
                                  value={editDoaDraft.target}
                                  onChange={(e) =>
                                    setEditDoaDraft((d) => ({
                                      ...d,
                                      target: Number(e.target.value),
                                    }))
                                  }
                                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                                />
                              </div>
                              <textarea
                                rows={2}
                                dir="rtl"
                                maxLength={2000}
                                value={editDoaDraft.arab}
                                onChange={(e) =>
                                  setEditDoaDraft((d) => ({ ...d, arab: e.target.value }))
                                }
                                placeholder="Teks Arab"
                                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 font-arabic text-[20px] leading-relaxed text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                              />
                              <input
                                type="text"
                                maxLength={2000}
                                value={editDoaDraft.latin}
                                onChange={(e) =>
                                  setEditDoaDraft((d) => ({ ...d, latin: e.target.value }))
                                }
                                placeholder="Transliterasi Latin"
                                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                              />
                              <textarea
                                rows={2}
                                maxLength={2000}
                                value={editDoaDraft.arti}
                                onChange={(e) =>
                                  setEditDoaDraft((d) => ({ ...d, arti: e.target.value }))
                                }
                                placeholder="Arti / Terjemahan"
                                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                              />
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingDoaId(null)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApplyEditCatalog(item)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emeraldDeep hover:bg-emeraldDark text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Terapkan Edit
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-xs sm:text-sm font-bold text-[var(--primary-ink)]">
                                    {item.title}
                                  </p>
                                  <span
                                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                                      item.resolvedKind === 'dzikir'
                                        ? 'bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/30'
                                        : 'bg-amber-400/15 la-amber-text border-amber-400/25'
                                    }`}
                                  >
                                    {item.resolvedKind === 'dzikir' ? 'Dzikir' : 'Doa'} ·{' '}
                                    {item.target}x
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                      item.resolvedSource === 'builtin'
                                        ? 'bg-slate-500/10 text-[var(--ink-muted)] border-[var(--border-subtle)]'
                                        : item.resolvedSource === 'community'
                                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                                          : 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/30'
                                    }`}
                                  >
                                    {item.resolvedSource === 'builtin'
                                      ? 'Bawaan'
                                      : item.resolvedSource === 'community'
                                        ? 'Komunitas (Permanen)'
                                        : 'Pilihan Admin'}
                                  </span>
                                  {item.category && (
                                    <span className="text-[10px] font-semibold text-[var(--ink-muted)]">
                                      {item.category}
                                    </span>
                                  )}
                                  {item.isBuiltin && item.isModified && !item.isHidden && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-800 dark:text-sky-300">
                                      Diedit
                                    </span>
                                  )}
                                  {item.isHidden && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                      Disembunyikan
                                    </span>
                                  )}
                                </div>
                                {item.resolvedSource === 'community' && item.authorName && (
                                  <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                                    Dibagikan oleh <strong className="text-[var(--ink)]">{item.authorName}</strong>
                                    {item.authorEmail ? ` (${item.authorEmail})` : ''}
                                  </p>
                                )}
                                {item.arab && (
                                  <p
                                    dir="rtl"
                                    className="font-arabic text-[19px] text-[var(--arab-ink)] text-right leading-relaxed"
                                  >
                                    {item.arab}
                                  </p>
                                )}
                                {item.latin && (
                                  <p className="text-[11.5px] italic text-[var(--primary-ink)]">
                                    {item.latin}
                                  </p>
                                )}
                                {item.arti && (
                                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                                    {item.arti}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditCatalog(item)}
                                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-emeraldDeep hover:bg-[var(--surface-strong)] cursor-pointer"
                                  title="Edit"
                                  aria-label={`Edit ${item.title}`}
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                {item.isBuiltin ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleHideBuiltin(item)}
                                      className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-amber-600 hover:bg-[var(--surface-strong)] cursor-pointer"
                                      title={item.isHidden ? 'Tampilkan kembali' : 'Sembunyikan'}
                                      aria-label={
                                        item.isHidden
                                          ? `Tampilkan ${item.title}`
                                          : `Sembunyikan ${item.title}`
                                      }
                                    >
                                      {item.isHidden ? (
                                        <Eye className="w-4 h-4" />
                                      ) : (
                                        <EyeOff className="w-4 h-4" />
                                      )}
                                    </button>
                                    {item.isModified && (
                                      <button
                                        type="button"
                                        onClick={() => handleResetBuiltin(item.id, item.title)}
                                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-sky-600 hover:bg-[var(--surface-strong)] cursor-pointer"
                                        title="Reset ke bawaan aplikasi"
                                        aria-label={`Reset ${item.title}`}
                                      >
                                        <RotateCcw className="w-4 h-4" />
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveCatalogItem(item.id)}
                                    className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 hover:bg-[var(--surface-strong)] cursor-pointer"
                                    title="Hapus permanen dari daftar"
                                    aria-label={`Hapus ${item.title}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Total aktif: <strong>{activeCatalogCount}</strong> item · Perubahan edit/sembunyi/hapus tersimpan ke semua pengguna setelah klik Simpan.
                  </p>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan Semua Perubahan'}
                  </button>
                </div>
              </form>
            ) : (
              /* COMMUNITY SUBMISSIONS & DELETE REQUESTS QUEUE */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `Semua (${submissions.length})` },
                      { id: 'pending', label: `Menunggu (${pendingApprovalCount})` },
                      { id: 'delete_requested', label: `Minta Hapus (${deleteRequestCount})` },
                      {
                        id: 'approved',
                        label: `Disetujui (${submissions.filter((s) => s.status === 'approved').length})`,
                      },
                      {
                        id: 'rejected',
                        label: `Ditolak (${submissions.filter((s) => s.status === 'rejected').length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id)}
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                        reviewFilter === f.id
                          ? 'bg-emeraldDeep text-white border-emeraldDeep'
                          : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredSubmissions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 px-4 text-center space-y-1">
                    <Send className="w-6 h-6 text-[var(--ink-muted)] mx-auto opacity-60" />
                    <p className="text-xs font-bold text-[var(--ink)]">
                      Belum ada pengajuan pada kategori ini.
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Saat pengguna membagikan doa/dzikir atau mengajukan penghapusan item yang sudah disetujui, daftarnya akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {filteredSubmissions.map((sub) => {
                      const badge = getStatusMeta(sub.status);
                      const isBusy = reviewBusyId === sub.id;
                      const isEditingSub = editingSubId === sub.id;
                      const canReviewPending = sub.status === 'pending';
                      const canReviewDelete = sub.status === 'delete_requested';
                      return (
                        <li
                          key={sub.id}
                          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.cls}`}>
                                  {badge.label}
                                </span>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--ink-muted)]">
                                  {sub.kind === 'dzikir' ? 'Dzikir' : 'Doa'} · {sub.category} · {sub.target}x
                                </span>
                              </div>
                              <p className="text-sm font-bold text-[var(--primary-ink)] pt-0.5">
                                {sub.title}
                              </p>
                              <p className="text-[11px] text-[var(--ink-muted)]">
                                Oleh <strong className="text-[var(--ink)]">{sub.authorName || 'Pengguna'}</strong>
                                {sub.authorEmail ? ` (${sub.authorEmail})` : ''} ·{' '}
                                {new Date(sub.updatedAt || sub.createdAt).toLocaleString('id-ID', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </p>
                            </div>
                          </div>

                          {sub.status === 'delete_requested' && (
                            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-900 dark:text-rose-200">
                              <strong className="font-bold">Alasan permintaan hapus:</strong>{' '}
                              {sub.deleteReason || 'Tidak ada alasan yang ditulis oleh pengirim.'}
                            </div>
                          )}

                          {isEditingSub ? (
                            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-2">
                              <p className="text-[11px] font-bold text-[var(--primary-ink)]">
                                Edit sebelum menyetujui &amp; menjadikan permanen
                              </p>
                              <div className="grid sm:grid-cols-[1fr_100px_140px_90px] gap-2">
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={editSubDraft.title}
                                  onChange={(e) =>
                                    setEditSubDraft((d) => ({ ...d, title: e.target.value }))
                                  }
                                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                                />
                                <select
                                  value={editSubDraft.kind}
                                  onChange={(e) =>
                                    setEditSubDraft((d) => ({
                                      ...d,
                                      kind: e.target.value === 'dzikir' ? 'dzikir' : 'doa',
                                    }))
                                  }
                                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                                >
                                  <option value="doa">Doa</option>
                                  <option value="dzikir">Dzikir</option>
                                </select>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={editSubDraft.category}
                                  onChange={(e) =>
                                    setEditSubDraft((d) => ({ ...d, category: e.target.value }))
                                  }
                                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={10000}
                                  value={editSubDraft.target}
                                  onChange={(e) =>
                                    setEditSubDraft((d) => ({
                                      ...d,
                                      target: Number(e.target.value),
                                    }))
                                  }
                                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                                />
                              </div>
                              <textarea
                                rows={2}
                                dir="rtl"
                                maxLength={2000}
                                value={editSubDraft.arab}
                                onChange={(e) =>
                                  setEditSubDraft((d) => ({ ...d, arab: e.target.value }))
                                }
                                placeholder="Teks Arab"
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 font-arabic text-[19px] leading-relaxed text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                              />
                              <input
                                type="text"
                                maxLength={2000}
                                value={editSubDraft.latin}
                                onChange={(e) =>
                                  setEditSubDraft((d) => ({ ...d, latin: e.target.value }))
                                }
                                placeholder="Transliterasi Latin"
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                              />
                              <textarea
                                rows={2}
                                maxLength={2000}
                                value={editSubDraft.arti}
                                onChange={(e) =>
                                  setEditSubDraft((d) => ({ ...d, arti: e.target.value }))
                                }
                                placeholder="Arti / Terjemahan"
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                              />
                            </div>
                          ) : (
                            <div className="space-y-1">
                              {sub.arab && (
                                <p
                                  dir="rtl"
                                  className="font-arabic text-[19px] text-[var(--arab-ink)] text-right leading-relaxed"
                                >
                                  {sub.arab}
                                </p>
                              )}
                              {sub.latin && (
                                <p className="text-[11.5px] italic text-[var(--primary-ink)]">
                                  {sub.latin}
                                </p>
                              )}
                              {sub.arti && (
                                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                                  {sub.arti}
                                </p>
                              )}
                            </div>
                          )}

                          {sub.adminNote && !canReviewPending && !canReviewDelete && (
                            <p className="text-[11px] text-[var(--ink-muted)] rounded-lg bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3 py-1.5">
                              <strong>Catatan Admin:</strong> {sub.adminNote}
                            </p>
                          )}

                          {(canReviewPending || canReviewDelete) && (
                            <div className="space-y-2.5 pt-1 border-t border-[var(--border-subtle)]">
                              <input
                                type="text"
                                maxLength={240}
                                value={reviewNoteMap[sub.id] ?? ''}
                                onChange={(e) =>
                                  setReviewNoteMap((prev) => ({
                                    ...prev,
                                    [sub.id]: e.target.value,
                                  }))
                                }
                                placeholder="Catatan admin untuk pengguna (opsional)"
                                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                              />

                              {canReviewPending && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleReviewSubmission(sub, 'approve', isEditingSub)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {isBusy
                                      ? 'Memproses...'
                                      : isEditingSub
                                        ? 'Simpan Edit & Setujui Permanen'
                                        : 'Setujui & Jadikan Permanen'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      isEditingSub
                                        ? setEditingSubId(null)
                                        : handleStartEditSubmission(sub)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep text-[var(--ink)] px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    {isEditingSub ? 'Batal Edit' : 'Edit Sebelum Setujui'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleReviewSubmission(sub, 'reject')}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    Tolak
                                  </button>
                                </div>
                              )}

                              {canReviewDelete && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleReviewSubmission(sub, 'approve_delete')
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    {isBusy ? 'Memproses...' : 'Setujui Hapus Permanen'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleReviewSubmission(sub, 'reject_delete')
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep text-[var(--ink)] px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Tolak Hapus (Pertahankan)
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* REPORTS MODERATION (COMMENTS & PROFILES) */}
        {section === 'reports' && (() => {
          const openCommentCount = commentReports.filter((r) => r.status === 'open').length;
          const resolvedCommentCount = commentReports.filter((r) => r.status === 'resolved').length;
          const dismissedCommentCount = commentReports.filter((r) => r.status === 'dismissed').length;
          const visibleCommentReports =
            reportFilter === 'all'
              ? commentReports
              : commentReports.filter((r) => r.status === reportFilter);

          const openProfileCount = profileReports.filter((r) => r.status === 'open').length;
          const resolvedProfileCount = profileReports.filter((r) => r.status === 'resolved').length;
          const dismissedProfileCount = profileReports.filter((r) => r.status === 'dismissed').length;
          const visibleProfileReports =
            reportFilter === 'all'
              ? profileReports
              : profileReports.filter((r) => r.status === reportFilter);

          const handleResolveReport = async (
            reportId: string,
            action: 'delete_comment' | 'dismiss' | 'resolve'
          ) => {
            if (!cloudAuth.token) return;
            setReportBusyId(reportId);
            try {
              const nextReports = await resolveAdminCommentReport(cloudAuth.token, reportId, action);
              setCommentReports(nextReports);
              const msgMap = {
                delete_comment: 'Komentar dihapus & laporan diselesaikan',
                dismiss: 'Laporan diabaikan',
                resolve: 'Laporan ditandai selesai',
              };
              onToast(msgMap[action]);
            } catch {
              onToast('Gagal memproses laporan komentar');
            } finally {
              setReportBusyId(null);
            }
          };

          const handleResolveProfileReport = async (
            reportId: string,
            action: 'resolve' | 'dismiss'
          ) => {
            if (!cloudAuth.token) return;
            setReportBusyId(reportId);
            try {
              const nextReports = await resolveAdminProfileReport(cloudAuth.token, reportId, action);
              setProfileReports(nextReports);
              onToast(action === 'resolve' ? 'Laporan profil diselesaikan' : 'Laporan profil diabaikan');
            } catch {
              onToast('Gagal memproses laporan profil');
            } finally {
              setReportBusyId(null);
            }
          };

          return (
            <section
              className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                    Pusat Laporan Pengguna
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Tinjau laporan komentar maupun profil pengguna yang melanggar aturan komunitas.
                  </p>
                </div>
                <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setReportSubTab('comments');
                      setReportFilter('all');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                      reportSubTab === 'comments'
                        ? 'bg-emeraldDeep text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Laporan Komentar ({openCommentCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportSubTab('profiles');
                      setReportFilter('all');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                      reportSubTab === 'profiles'
                        ? 'bg-emeraldDeep text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Laporan Profil ({openProfileCount})
                  </button>
                </div>
              </div>

              {reportSubTab === 'comments' ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: `Semua (${commentReports.length})` },
                        { id: 'open', label: `Terbuka (${openCommentCount})` },
                        { id: 'resolved', label: `Selesai (${resolvedCommentCount})` },
                        { id: 'dismissed', label: `Diabaikan (${dismissedCommentCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setReportFilter(f.id)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                          reportFilter === f.id
                            ? 'bg-emeraldDeep text-white border-emeraldDeep'
                            : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {visibleCommentReports.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 px-4 text-center space-y-1">
                      <Flag className="w-6 h-6 text-[var(--ink-muted)] mx-auto opacity-60" />
                      <p className="text-xs font-bold text-[var(--ink)]">
                        Belum ada laporan komentar pada kategori ini.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {visibleCommentReports.map((rpt) => {
                        const isBusy = reportBusyId === rpt.id;
                        const statusStyle =
                          rpt.status === 'open'
                            ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
                            : rpt.status === 'resolved'
                              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
                        const statusText =
                          rpt.status === 'open'
                            ? 'Perlu Ditinjau'
                            : rpt.status === 'resolved'
                              ? 'Selesai'
                              : 'Diabaikan';
                        return (
                          <li
                            key={rpt.id}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusStyle}`}>
                                    {statusText}
                                  </span>
                                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--ink-muted)]">
                                    {rpt.itemKind === 'dzikir' ? 'Dzikir' : 'Doa'} · {rpt.itemId}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[var(--ink-muted)]">
                                  Dilaporkan oleh <strong className="text-[var(--ink)]">{rpt.reporterName || 'Pengguna'}</strong> ·{' '}
                                  {new Date(rpt.createdAt).toLocaleString('id-ID', {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                  })}
                                </p>
                              </div>

                              {onOpenSocialItem && (
                                <button
                                  type="button"
                                  onClick={() => onOpenSocialItem(rpt.itemKind, rpt.itemId)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep px-2.5 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] cursor-pointer transition shrink-0"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Buka Halaman
                                </button>
                              )}
                            </div>

                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                              <strong>Alasan laporan:</strong> {rpt.reason}
                            </div>

                            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2.5 space-y-1">
                              <p className="text-[11px] font-bold text-[var(--ink-muted)]">
                                Komentar oleh <span className="text-[var(--ink)]">{rpt.commentAuthorName || 'Pengguna'}</span>:
                              </p>
                              <p className="text-xs text-[var(--ink)] whitespace-pre-wrap break-words leading-relaxed">
                                &ldquo;{rpt.commentContent}&rdquo;
                              </p>
                            </div>

                            {rpt.status === 'open' && (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleResolveReport(rpt.id, 'delete_comment')}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {isBusy ? 'Memproses...' : 'Hapus Komentar & Selesaikan'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleResolveReport(rpt.id, 'resolve')}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-emeraldDeep/40 bg-emeraldDeep/10 hover:bg-emeraldDeep/20 text-[var(--primary-ink)] px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Tandai Selesai
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleResolveReport(rpt.id, 'dismiss')}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Abaikan
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: `Semua (${profileReports.length})` },
                        { id: 'open', label: `Terbuka (${openProfileCount})` },
                        { id: 'resolved', label: `Selesai (${resolvedProfileCount})` },
                        { id: 'dismissed', label: `Diabaikan (${dismissedProfileCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setReportFilter(f.id)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-bold border cursor-pointer transition ${
                          reportFilter === f.id
                            ? 'bg-emeraldDeep text-white border-emeraldDeep'
                            : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {visibleProfileReports.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 px-4 text-center space-y-1">
                      <Users className="w-6 h-6 text-[var(--ink-muted)] mx-auto opacity-60" />
                      <p className="text-xs font-bold text-[var(--ink)]">
                        Belum ada laporan profil pada kategori ini.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {visibleProfileReports.map((rpt) => {
                        const isBusy = reportBusyId === rpt.id;
                        const statusStyle =
                          rpt.status === 'open'
                            ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
                            : rpt.status === 'resolved'
                              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
                        const statusText =
                          rpt.status === 'open'
                            ? 'Perlu Ditinjau'
                            : rpt.status === 'resolved'
                              ? 'Selesai'
                              : 'Diabaikan';
                        return (
                          <li
                            key={rpt.id}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                {isSafeAvatarUrl(rpt.reportedUserPicture) ? (
                                  <img
                                    src={rpt.reportedUserPicture}
                                    alt={rpt.reportedUserName}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-10 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                                  />
                                ) : (
                                  <span className="w-10 h-10 rounded-full bg-emeraldDeep text-goldLight text-sm font-bold flex items-center justify-center shrink-0">
                                    {(rpt.reportedUserName || 'P').slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusStyle}`}>
                                      {statusText}
                                    </span>
                                    <p className="text-xs font-extrabold text-[var(--ink)] truncate">
                                      {rpt.reportedUserName}
                                    </p>
                                  </div>
                                  <p className="text-[11px] text-[var(--ink-muted)] truncate">
                                    {rpt.reportedUserEmail} · Dilaporkan oleh <strong className="text-[var(--ink)]">{rpt.reporterName}</strong>
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10.5px] text-[var(--ink-muted)] shrink-0">
                                {new Date(rpt.createdAt).toLocaleString('id-ID', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </span>
                            </div>

                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                              <strong>Alasan laporan:</strong> {rpt.reason}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenameTarget({
                                    id: rpt.reportedUserId,
                                    name: rpt.reportedUserName,
                                    email: rpt.reportedUserEmail,
                                    picture: rpt.reportedUserPicture || '',
                                  });
                                  setRenameDraft(rpt.reportedUserName);
                                  setResetPicDraft(false);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep px-3 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer"
                              >
                                <UserCog className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                                Edit Nama / Foto
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBanTarget({
                                    id: rpt.reportedUserId,
                                    name: rpt.reportedUserName,
                                    email: rpt.reportedUserEmail,
                                  });
                                  setBanScope('both');
                                  setBanDuration('7d');
                                  setBanReasonDraft(rpt.reason);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 px-3 py-2 text-xs font-bold cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Blokir Pengguna
                              </button>
                              {rpt.status === 'open' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleResolveProfileReport(rpt.id, 'resolve')}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Tandai Selesai
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleResolveProfileReport(rpt.id, 'dismiss')}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Abaikan
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </section>
          );
        })()}

        {/* SUPPORT & DONATION BOX */}
        {section === 'support' && (
          <form
            onSubmit={handleSaveSupport}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Pengaturan Support &amp; Kotak Donasi
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Atur teks pada dialog Dukung LenteraAyat serta informasi rekening, e-wallet, QRIS, dan tautan donasi.
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary-ink)]">
                Teks Utama Dialog Dukungan
              </p>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Judul Dialog</span>
                <input
                  type="text"
                  maxLength={120}
                  value={support.title}
                  onChange={(e) => setSupport((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Dukung LenteraAyat"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Deskripsi Pembuka</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={support.description}
                  onChange={(e) => setSupport((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Catatan Penutup</span>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={support.closingNote}
                  onChange={(e) => setSupport((p) => ({ ...p, closingNote: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary-ink)]">
                    Kotak Donasi &amp; Sedekah Jariyah
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Aktifkan untuk menampilkan kotak rekening, e-wallet, QRIS, atau link donasi di dalam modal Dukungan.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={support.donationEnabled}
                  onClick={() => setSupport((p) => ({ ...p, donationEnabled: !p.donationEnabled }))}
                  className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${
                    support.donationEnabled ? 'bg-emeraldDeep' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      support.donationEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Judul Kotak Donasi</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={support.donationTitle}
                    onChange={(e) => setSupport((p) => ({ ...p, donationTitle: e.target.value }))}
                    placeholder="Kotak Donasi & Sedekah Jariyah"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Catatan Donasi</span>
                  <input
                    type="text"
                    maxLength={400}
                    value={support.donationNote}
                    onChange={(e) => setSupport((p) => ({ ...p, donationNote: e.target.value }))}
                    placeholder="Bantu operasional server & pengembangan..."
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--primary-ink)]">Transfer Bank</p>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={support.bankName}
                    onChange={(e) => setSupport((p) => ({ ...p, bankName: e.target.value }))}
                    placeholder="Nama Bank (misal: BSI)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={support.accountNumber}
                    onChange={(e) => setSupport((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder="Nomor Rekening"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold tabular-nums text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={support.accountName}
                    onChange={(e) => setSupport((p) => ({ ...p, accountName: e.target.value }))}
                    placeholder="Atas Nama"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--primary-ink)]">E-Wallet</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={60}
                    value={support.ewalletName}
                    onChange={(e) => setSupport((p) => ({ ...p, ewalletName: e.target.value }))}
                    placeholder="Nama E-Wallet (misal: GoPay / DANA / ShopeePay)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={support.ewalletNumber}
                    onChange={(e) => setSupport((p) => ({ ...p, ewalletNumber: e.target.value }))}
                    placeholder="Nomor E-Wallet"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold tabular-nums text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--primary-ink)]">Tautan Donasi &amp; Gambar QRIS (Opsional)</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={support.donationLinkLabel}
                    onChange={(e) => setSupport((p) => ({ ...p, donationLinkLabel: e.target.value }))}
                    placeholder="Label Tombol (misal: Donasi via Saweria)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="url"
                    maxLength={500}
                    value={support.donationLinkUrl}
                    onChange={(e) => setSupport((p) => ({ ...p, donationLinkUrl: e.target.value }))}
                    placeholder="https://..."
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </div>

                {/* Upload / Preview Gambar QRIS */}
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-strong)] p-3.5 space-y-3">
                  <input
                    ref={qrisFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
                        onToast('Pilih file gambar berformat PNG, JPG, atau WebP.');
                        return;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        onToast('Ukuran gambar maksimal 5 MB.');
                        return;
                      }
                      setQrisUploading(true);
                      try {
                        const dataUrl = await new Promise<string>((resolve, reject) => {
                          const reader = new FileReader();
                          reader.onerror = () => reject(new Error('Gagal membaca file'));
                          reader.onload = () => {
                            const img = new Image();
                            img.onerror = () => reject(new Error('Gambar tidak valid'));
                            img.onload = () => {
                              const maxSide = 900;
                              const scale = Math.min(
                                1,
                                maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
                              );
                              const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
                              const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
                              const canvas = document.createElement('canvas');
                              canvas.width = width;
                              canvas.height = height;
                              const ctx = canvas.getContext('2d');
                              if (!ctx) {
                                reject(new Error('Canvas tidak tersedia'));
                                return;
                              }
                              // Crisp white backdrop so phone scanners always read QR cleanly
                              ctx.fillStyle = '#ffffff';
                              ctx.fillRect(0, 0, width, height);
                              ctx.drawImage(img, 0, 0, width, height);

                              const maxLen = 600_000;
                              let out = canvas.toDataURL('image/png');
                              if (out.length > maxLen) {
                                out = canvas.toDataURL('image/webp', 0.88);
                              }
                              if (out.length > maxLen) {
                                out = canvas.toDataURL('image/jpeg', 0.85);
                              }
                              if (out.length > maxLen) {
                                out = canvas.toDataURL('image/jpeg', 0.72);
                              }
                              if (out.length > 650_000) {
                                reject(new Error('Ukuran gambar QRIS masih terlalu besar setelah dikompres.'));
                                return;
                              }
                              resolve(out);
                            };
                            img.src = String(reader.result || '');
                          };
                          reader.readAsDataURL(file);
                        });
                        setSupport((p) => ({ ...p, qrisImageUrl: dataUrl }));
                        onToast('Gambar QRIS dimuat. Klik Simpan Support & Donasi untuk menyimpan.');
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
                      } finally {
                        setQrisUploading(false);
                      }
                    }}
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--ink)]">Gambar QRIS Donasi</p>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                        Unggah gambar PNG/JPG/WebP (maks. 5 MB, otomatis dioptimalkan agar tetap tajam saat dipindai) atau tempel URL gambar di bawah.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={qrisUploading}
                        onClick={() => qrisFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                      >
                        <ImageUp className="w-3.5 h-3.5" />
                        {qrisUploading
                          ? 'Memproses...'
                          : support.qrisImageUrl
                            ? 'Ganti Gambar'
                            : 'Upload Gambar'}
                      </button>
                      {support.qrisImageUrl && (
                        <button
                          type="button"
                          onClick={() => setSupport((p) => ({ ...p, qrisImageUrl: '' }))}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 [html.theme-sepia_&]:text-rose-700 [html.theme-liquid_&]:text-rose-700 [html.theme-blush_&]:text-rose-700 [html.theme-sage_&]:text-rose-700 px-3 py-2 text-xs font-bold cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  {support.qrisImageUrl && (
                    <div className="rounded-xl bg-white p-3 border border-[var(--border-subtle)] flex flex-col items-center gap-2">
                      <img
                        src={support.qrisImageUrl}
                        alt="Pratinjau QRIS Donasi"
                        className="max-h-52 w-auto max-w-full rounded-lg object-contain"
                      />
                      <span className="text-[10.5px] font-semibold text-emerald-800">
                        {support.qrisImageUrl.startsWith('data:')
                          ? 'Sumber: Gambar unggahan (klik Simpan Support & Donasi)'
                          : 'Sumber: URL gambar'}
                      </span>
                    </div>
                  )}

                  {support.qrisImageUrl.startsWith('data:') ? (
                    <p className="text-[11px] text-[var(--ink-muted)] italic">
                      Saat ini memakai gambar QRIS unggahan. Klik <strong>Hapus</strong> di atas jika ingin mengganti dengan tautan URL.
                    </p>
                  ) : (
                    <input
                      type="url"
                      maxLength={500}
                      value={support.qrisImageUrl}
                      onChange={(e) => setSupport((p) => ({ ...p, qrisImageUrl: e.target.value }))}
                      placeholder="Atau tempel URL Gambar QRIS (https://...)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Support & Donasi'}
              </button>
            </div>
          </form>
        )}

        {/* MEMORIAL DEDICATION FOR FATHER */}
        {section === 'memorial' && (
          <form
            onSubmit={handleSaveMemorial}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Dedikasi &amp; Amal Jariyah untuk Ayah
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Teks ini tampil di Sampul Mushaf, halaman Pengaturan, dan dialog Dukung LenteraAyat.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Label Atas</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.badge}
                  onChange={(e) => setMemorial((p) => ({ ...p, badge: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Judul Mengenang</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.heading}
                  onChange={(e) => setMemorial((p) => ({ ...p, heading: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Doa Arab</span>
              <input
                type="text"
                dir="rtl"
                maxLength={240}
                value={memorial.arabicFull}
                onChange={(e) => setMemorial((p) => ({ ...p, arabicFull: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 font-arabic text-[20px] text-[var(--ink)] outline-none focus:border-emeraldDeep"
              />
            </label>

            <div className="grid sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Nama Almarhum Ayah</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.name}
                  onChange={(e) => setMemorial((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Tempat, Tanggal Lahir</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.birth}
                  onChange={(e) => setMemorial((p) => ({ ...p, birth: e.target.value }))}
                  placeholder="Kota, DD Bulan YYYY"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Tempat, Tanggal Wafat</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.death}
                  onChange={(e) => setMemorial((p) => ({ ...p, death: e.target.value }))}
                  placeholder="Kota, DD Bulan YYYY"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Untaian Doa &amp; Kata Kenangan</span>
              <textarea
                rows={4}
                maxLength={600}
                value={memorial.prayer}
                onChange={(e) => setMemorial((p) => ({ ...p, prayer: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Penutup / Al-Fatihah</span>
              <input
                type="text"
                maxLength={160}
                value={memorial.fatihah}
                onChange={(e) => setMemorial((p) => ({ ...p, fatihah: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
              />
            </label>

            {/* Durasi Loader Mengenang */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--primary-ink)]">
                    Durasi Loader Mengenang (Detik)
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Atur berapa detik bilah pemuatan berjalan di sampul mengenang sebelum tombol Buka aktif (0–20 detik). Isi 0 untuk langsung aktif.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    aria-label="Durasi loader mengenang dalam detik"
                    value={memorial.loaderSeconds ?? 4.5}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setMemorial((p) => ({
                        ...p,
                        loaderSeconds: Number.isFinite(val)
                          ? Math.max(0, Math.min(20, val))
                          : 4.5,
                      }));
                    }}
                    className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-sm font-extrabold text-center text-[var(--ink)] tabular-nums outline-none focus:border-teal-300/60"
                  />
                  <span className="text-xs font-semibold text-[var(--ink-muted)]">detik</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[0, 2, 3, 4.5, 6, 8, 10].map((sec) => {
                  const selected = Number(memorial.loaderSeconds ?? 4.5) === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setMemorial((p) => ({ ...p, loaderSeconds: sec }))}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer tabular-nums transition ${
                        selected
                          ? 'bg-teal-600 text-white border-teal-500'
                          : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)] hover:border-teal-300/50'
                      }`}
                    >
                      {sec === 0 ? 'Instan (0s)' : `${sec} dtk`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMemorial({ ...DEFAULT_MEMORIAL_STATE })}
                className="text-xs font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
              >
                Gunakan Teks Bawaan untuk Ayah
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Dedikasi'}
              </button>
            </div>
          </form>
        )}

        {/* META SEO & GOOGLE ADSENSE */}
        {section === 'seo' && (
          <form
            onSubmit={handleSaveSeo}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Meta SEO, AdSense &amp; Google Ad Manager
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Semua tag mesin pencari, OpenGraph, Twitter Card, verifikasi webmaster, Schema.org JSON-LD, Google AdSense, dan Google Ad Manager (GPT) langsung disuntikkan ke bagian <strong>&lt;head&gt;</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeo({ ...DEFAULT_SEO_CONFIG })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink)] hover:border-teal-300/50 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>

            {/* Live Search Result Preview */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 space-y-1 text-left">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Pratinjau Hasil Pencarian Google
              </p>
              <p className="text-[11px] text-emerald-700 truncate">
                {seo.canonicalUrl || (typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://lenteraayat.id/')}
              </p>
              <p className="text-[16px] font-semibold text-[#1a0dab] leading-snug line-clamp-1">
                {seo.siteTitle || "Lentera Ayat — Mushaf Al-Qur'an Digital"}
              </p>
              <p className="text-[12px] text-[#4d5156] leading-relaxed line-clamp-2">
                {seo.metaDescription || 'Deskripsi singkat situs akan tampil di sini.'}
              </p>
            </div>

            {/* Search Engine Utama */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <p className="text-xs font-bold text-[var(--primary-ink)]">1. Mesin Pencari Utama (Google / Bing / Yandex)</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">Judul Situs (&lt;title&gt;)</span>
                    <span className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                      {seo.siteTitle.length}/60 ideal
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    value={seo.siteTitle}
                    onChange={(e) => setSeo((p) => ({ ...p, siteTitle: e.target.value }))}
                    placeholder="Lentera Ayat — Mushaf Al-Qur'an Digital"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Author / Penerbit</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={seo.author}
                    onChange={(e) => setSeo((p) => ({ ...p, author: e.target.value }))}
                    placeholder="Lentera Ayat"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink)]">Meta Description</span>
                  <span className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                    {seo.metaDescription.length}/160 ideal
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={320}
                  value={seo.metaDescription}
                  onChange={(e) => setSeo((p) => ({ ...p, metaDescription: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 resize-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Meta Keywords (pisahkan dengan koma)</span>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={seo.metaKeywords}
                  onChange={(e) => setSeo((p) => ({ ...p, metaKeywords: e.target.value }))}
                  placeholder="Al-Qur'an digital, Tajwid interaktif, Jadwal Sholat, Dzikir, Doa"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 resize-none"
                />
              </label>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-bold text-[var(--ink)]">Canonical URL (Opsional)</span>
                  <input
                    type="url"
                    maxLength={500}
                    value={seo.canonicalUrl}
                    onChange={(e) => setSeo((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder="https://domainanda.com/"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Robots</span>
                  <select
                    value={seo.robots}
                    onChange={(e) =>
                      setSeo((p) => ({ ...p, robots: e.target.value as AppSeoConfig['robots'] }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                  >
                    <option value="index, follow">index, follow</option>
                    <option value="index, nofollow">index, nofollow</option>
                    <option value="noindex, follow">noindex, follow</option>
                    <option value="noindex, nofollow">noindex, nofollow</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Theme Color &amp; Bahasa</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Theme color browser"
                      value={seo.themeColor}
                      onChange={(e) => setSeo((p) => ({ ...p, themeColor: e.target.value }))}
                      className="w-10 h-8 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      maxLength={12}
                      value={seo.language}
                      onChange={(e) => setSeo((p) => ({ ...p, language: e.target.value }))}
                      placeholder="id"
                      aria-label="Kode bahasa HTML"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                    />
                  </div>
                </label>
              </div>
            </div>

            {/* OpenGraph & Twitter Card */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <p className="text-xs font-bold text-[var(--primary-ink)]">2. OpenGraph (WhatsApp / Facebook / Telegram) &amp; Twitter Card</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:site_name</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={seo.ogSiteName}
                    onChange={(e) => setSeo((p) => ({ ...p, ogSiteName: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:type</span>
                  <select
                    value={seo.ogType}
                    onChange={(e) =>
                      setSeo((p) => ({ ...p, ogType: e.target.value as AppSeoConfig['ogType'] }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                  >
                    <option value="website">website</option>
                    <option value="article">article</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:locale</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={seo.ogLocale}
                    onChange={(e) => setSeo((p) => ({ ...p, ogLocale: e.target.value }))}
                    placeholder="id_ID"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:title (kosong = ikuti Judul Situs)</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={seo.ogTitle}
                    onChange={(e) => setSeo((p) => ({ ...p, ogTitle: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:image URL (1200×630 ideal)</span>
                  <input
                    type="url"
                    maxLength={500}
                    value={seo.ogImageUrl}
                    onChange={(e) => setSeo((p) => ({ ...p, ogImageUrl: e.target.value }))}
                    placeholder="https://domainanda.com/og-cover.png"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">og:description (kosong = ikuti Meta Description)</span>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={seo.ogDescription}
                  onChange={(e) => setSeo((p) => ({ ...p, ogDescription: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 resize-none"
                />
              </label>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">twitter:card</span>
                  <select
                    value={seo.twitterCard}
                    onChange={(e) =>
                      setSeo((p) => ({
                        ...p,
                        twitterCard: e.target.value as AppSeoConfig['twitterCard'],
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                  >
                    <option value="summary_large_image">summary_large_image</option>
                    <option value="summary">summary</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">twitter:site (@akun)</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={seo.twitterSite}
                    onChange={(e) => setSeo((p) => ({ ...p, twitterSite: e.target.value }))}
                    placeholder="@lenteraayat"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">twitter:image URL (Opsional)</span>
                  <input
                    type="url"
                    maxLength={500}
                    value={seo.twitterImageUrl}
                    onChange={(e) => setSeo((p) => ({ ...p, twitterImageUrl: e.target.value }))}
                    placeholder="Kosong = ikuti og:image"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>
            </div>

            {/* Webmaster Verification & JSON-LD */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--primary-ink)]">3. Verifikasi Webmaster &amp; Schema.org (JSON-LD)</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Tempel <strong>kode saja</strong> atau tag HTML utuh (<code>&lt;meta name=&quot;google-site-verification&quot; content=&quot;...&quot; /&gt;</code>) atau nama file <code>googleXXXX.html</code> — sistem otomatis mengekstrak kodenya.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={verifyChecking}
                  onClick={handleCheckLiveVerification}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-teal-300/60 px-3 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer disabled:opacity-60 transition shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${verifyChecking ? 'animate-spin' : ''}`} />
                  {verifyChecking ? 'Mengecek...' : 'Cek Status Live'}
                </button>
              </div>

              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100 [html.theme-sepia_&]:text-amber-950 [html.theme-liquid_&]:text-amber-950 [html.theme-blush_&]:text-amber-950 [html.theme-sage_&]:text-amber-950 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  Penting: Metode &ldquo;Penyedia nama domain&rdquo; (DNS TXT) tidak bisa lewat Admin Panel
                </p>
                <p className="opacity-95">
                  DNS TXT hanya bisa dipasang langsung di panel DNS penyedia domain milik sendiri (subdomain <code>*.vercel.app</code> tidak mendukung DNS TXT). Di Google Search Console, pilih properti <strong>Awalan URL</strong> (mis. <code>https://lentera-ayat.vercel.app/</code>), lalu verifikasi memakai metode <strong>Tag HTML</strong> atau <strong>File HTML</strong> di bawah ini, kemudian klik <strong>Simpan SEO</strong>.
                </p>
              </div>

              {verifyCheckResult && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-1.5 text-[11px]">
                  {verifyCheckResult.error && (
                    <p className="font-semibold text-rose-500">{verifyCheckResult.error}</p>
                  )}
                  {verifyCheckResult.metaOk !== undefined && (
                    <p
                      className={`font-semibold flex items-center gap-1.5 ${
                        verifyCheckResult.metaOk
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {verifyCheckResult.metaOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {verifyCheckResult.metaOk
                        ? 'Tag HTML <meta name="google-site-verification"> aktif di HTML mentah beranda!'
                        : verifyCheckResult.metaFound
                          ? `Tag HTML terdeteksi dengan kode berbeda (${verifyCheckResult.metaFound}). Klik Simpan SEO lalu deploy ulang.`
                          : 'Tag HTML belum muncul di HTML mentah beranda. Pastikan sudah klik Simpan SEO, deploy ulang Vercel, dan env VITE_API_BASE di Vercel terisi.'}
                    </p>
                  )}
                  {verifyCheckResult.fileOk !== undefined && (
                    <p
                      className={`font-semibold flex items-center gap-1.5 ${
                        verifyCheckResult.fileOk
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {verifyCheckResult.fileOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {verifyCheckResult.fileOk
                        ? `File ${verifyCheckResult.fileUrl} aktif dan siap diverifikasi Google!`
                        : `File ${verifyCheckResult.fileUrl} belum mengembalikan isi verifikasi. Pastikan sudah Simpan SEO dan deploy ulang.`}
                    </p>
                  )}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Google Search Console</span>
                  <input
                    type="text"
                    value={seo.googleSiteVerification}
                    onChange={(e) => handleGoogleVerificationInput(e.target.value)}
                    placeholder='Tempel kode atau <meta name="google-site-verification" ...>'
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.google && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.google}
                    </p>
                  )}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Bing Webmaster (msvalidate.01)</span>
                  <input
                    type="text"
                    value={seo.bingSiteVerification}
                    onChange={(e) => handleBingVerificationInput(e.target.value)}
                    placeholder='Tempel kode atau <meta name="msvalidate.01" ...>'
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.bing && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.bing}
                    </p>
                  )}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Yandex Verification</span>
                  <input
                    type="text"
                    value={seo.yandexVerification}
                    onChange={(e) => handleYandexVerificationInput(e.target.value)}
                    placeholder='Tempel kode atau <meta name="yandex-verification" ...>'
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.yandex && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.yandex}
                    </p>
                  )}
                </label>
              </div>

              {/* Optional Google HTML File Verification */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                    <span className="text-xs font-bold text-[var(--ink)]">
                      File Verifikasi HTML Google (Opsional)
                    </span>
                  </div>
                  {seo.googleHtmlVerificationFile &&
                    GOOGLE_HTML_FILE_RE.test(seo.googleHtmlVerificationFile) && (
                      <a
                        href={`/${seo.googleHtmlVerificationFile}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        Buka /{seo.googleHtmlVerificationFile}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={seo.googleHtmlVerificationFile || ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      const parsed = extractGoogleVerification(val);
                      setSeo((p) => ({
                        ...p,
                        googleHtmlVerificationFile: parsed.htmlFile || val,
                      }));
                    }}
                    placeholder="google1234567890abcdef.html"
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seo.googleHtmlVerificationFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setSeo((p) => ({ ...p, googleHtmlVerificationFile: '' }))
                      }
                      className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-[var(--ink-muted)] hover:text-rose-500 cursor-pointer"
                      aria-label="Hapus file verifikasi HTML Google"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Tempel nama file (contoh: <code>googleabc123.html</code>) atau isi filenya — server akan otomatis melayani URL tersebut untuk verifikasi Search Console.
                </p>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3.5 py-2.5 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-[var(--ink)]">Aktifkan Data Terstruktur Schema.org (JSON-LD)</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Membantu Google memahami LenteraAyat sebagai aplikasi web resmi untuk rich snippet.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={seo.enableJsonLd}
                  onChange={(e) => setSeo((p) => ({ ...p, enableJsonLd: e.target.checked }))}
                  className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                />
              </label>
            </div>

            {/* Google AdSense & ads.txt */}
            <div className="rounded-2xl border border-amber-400/30 bg-[var(--surface)] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[var(--primary-ink)]">4. Google AdSense &amp; File ads.txt</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Menyuntikkan meta <code>google-adsense-account</code>, skrip <code>adsbygoogle.js</code>, dan melayani file <code>/ads.txt</code> secara otomatis.
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Aktifkan Google AdSense"
                  checked={seo.adsenseEnabled}
                  onChange={(e) => setSeo((p) => ({ ...p, adsenseEnabled: e.target.checked }))}
                  className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                />
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Publisher ID Google AdSense</span>
                <input
                  type="text"
                  value={seo.adsenseClientId}
                  onChange={(e) => handleAdsenseIdInput(e.target.value)}
                  placeholder="ca-pub-XXXX atau tempel kode <script> AdSense / baris ads.txt utuh"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                />
                {seoExtractNote.adsense && (
                  <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                    <Check className="w-3 h-3 shrink-0" />
                    {seoExtractNote.adsense}
                  </p>
                )}
                {seo.adsenseClientId && !ADSENSE_ID_RE.test(seo.adsenseClientId) && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    Format harus dimulai dengan <strong>ca-pub-</strong> diikuti 10–20 digit angka (bisa tempel tag script utuh).
                  </p>
                )}
              </label>

              {/* Custom ads.txt Editor */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-500" />
                      Pengelolaan File ads.txt
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Tempel seluruh baris <code>ads.txt</code> dari Google AdSense atau jaringan iklan resmi lainnya.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleAutofillAdsTxt}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 px-2.5 py-1.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 cursor-pointer transition"
                    >
                      <Sparkles className="w-3 h-3" />
                      Isi Otomatis
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyAdsTxt}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
                    >
                      <Copy className="w-3 h-3" />
                      Salin
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAdsTxt}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
                    >
                      <Download className="w-3 h-3" />
                      Unduh
                    </button>
                    <a
                      href="/ads.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] transition"
                    >
                      Buka /ads.txt
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={seo.adsTxtContent || ''}
                  onChange={(e) => handleAdsTxtInput(e.target.value)}
                  placeholder="google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                />
                {seoExtractNote.adsTxt && (
                  <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                    <Check className="w-3 h-3 shrink-0" />
                    {seoExtractNote.adsTxt}
                  </p>
                )}

                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Pratinjau Output /ads.txt
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        /google\.com\s*,\s*pub-\d{10,20}\s*,/i.test(effectiveAdsTxt)
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {/google\.com\s*,\s*pub-\d{10,20}\s*,/i.test(effectiveAdsTxt)
                        ? 'AdSense valid'
                        : 'Belum ada baris pub-ID'}
                    </span>
                  </div>
                  <pre className="text-[11px] font-mono text-[var(--ink)] whitespace-pre-wrap break-all leading-relaxed">
                    {effectiveAdsTxt.trim()}
                  </pre>
                </div>
              </div>

              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Catatan: Setelah menekan <strong>Simpan SEO, AdSense &amp; GAM</strong>, endpoint <code>/ads.txt</code> langsung diperbarui otomatis (dan baris Publisher ID AdSense aktif otomatis ditambahkan bila belum tercantum).
              </p>
            </div>

            {/* Google Ad Manager (GPT) */}
            <div className="rounded-2xl border border-emerald-500/30 bg-[var(--surface)] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-[var(--primary-ink)]">
                      5. Google Ad Manager (GPT)
                    </p>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        seo.adManagerEnabled &&
                        AD_MANAGER_NETWORK_RE.test((seo.adManagerNetworkCode || '').trim())
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-500/10 text-[var(--ink-muted)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {seo.adManagerEnabled &&
                      AD_MANAGER_NETWORK_RE.test((seo.adManagerNetworkCode || '').trim())
                        ? 'Aktif'
                        : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Menyuntikkan skrip resmi Google Publisher Tag (<code>securepubads.g.doubleclick.net/tag/js/gpt.js</code>) secara aman <strong>hanya pada halaman berkonten edukasi</strong> (sama seperti AdSense—tidak pernah dimuat pada layar awal memuat, Inbox, Pengaturan, Profil, atau Admin Panel).
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Aktifkan Google Ad Manager"
                  checked={Boolean(seo.adManagerEnabled)}
                  onChange={(e) =>
                    setSeo((p) => ({ ...p, adManagerEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Network Code Google Ad Manager
                  </span>
                  <input
                    type="text"
                    value={seo.adManagerNetworkCode || ''}
                    onChange={(e) => handleAdManagerNetworkInput(e.target.value)}
                    placeholder="21775744923 atau tempel kode GPT utuh"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.adManager && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.adManager}
                    </p>
                  )}
                  {seo.adManagerNetworkCode &&
                    !AD_MANAGER_NETWORK_RE.test(seo.adManagerNetworkCode.trim()) && (
                      <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Format Network Code harus angka 4–16 digit (contoh: <strong>21775744923</strong> atau format MCM <code>parent,child</code>).
                      </p>
                    )}
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Ad Unit Path Default (opsional)
                  </span>
                  <input
                    type="text"
                    value={seo.adManagerAdUnitPath || ''}
                    onChange={(e) => handleAdManagerUnitInput(e.target.value)}
                    placeholder="/21775744923/lenteraayat_banner"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.adManagerUnit && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.adManagerUnit}
                    </p>
                  )}
                  {seo.adManagerAdUnitPath &&
                    !AD_MANAGER_UNIT_RE.test(seo.adManagerAdUnitPath.trim()) && (
                      <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Format harus seperti <strong>/21775744923/nama_unit</strong>.
                      </p>
                    )}
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--ink)]">Single Request (SRA)</p>
                    <p className="text-[10.5px] text-[var(--ink-muted)]">
                      Memuat slot iklan dalam 1 request (<code>enableSingleRequest</code>).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={seo.adManagerSingleRequest !== false}
                    onChange={(e) =>
                      setSeo((p) => ({ ...p, adManagerSingleRequest: e.target.checked }))
                    }
                    className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--ink)]">Collapse Empty Divs</p>
                    <p className="text-[10.5px] text-[var(--ink-muted)]">
                      Sembunyikan ruang slot kosong (<code>collapseEmptyDivs</code>).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={seo.adManagerCollapseEmptyDivs !== false}
                    onChange={(e) =>
                      setSeo((p) => ({ ...p, adManagerCollapseEmptyDivs: e.target.checked }))
                    }
                    className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3.5 py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Ringkasan Injeksi GPT di &lt;head&gt;
                  </span>
                  <span className="text-[10px] font-semibold text-[var(--ink-muted)]">
                    {seo.adManagerNetworkCode
                      ? `Network: ${seo.adManagerNetworkCode}`
                      : 'Menunggu Network Code'}
                  </span>
                </div>
                <pre className="text-[11px] font-mono text-[var(--ink)] whitespace-pre-wrap break-all leading-relaxed">
{`gpt.js -> https://securepubads.g.doubleclick.net/tag/js/gpt.js
enableSingleRequest: ${seo.adManagerSingleRequest !== false ? 'true' : 'false'}
collapseEmptyDivs: ${seo.adManagerCollapseEmptyDivs !== false ? 'true' : 'false'}${
  seo.adManagerAdUnitPath ? `\ndefaultAdUnit: ${seo.adManagerAdUnitPath}` : ''
}`}
                </pre>
              </div>

              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Tips: Anda dapat menempel kode <code>googletag.defineSlot(&apos;/NETWORK/UNIT&apos;, ...)</code> secara utuh ke kolom Network Code atau Ad Unit Path — sistem otomatis mengekstrak Network Code dan path unitnya. Untuk <code>ads.txt</code> Ad Manager/Ad Exchange, tambahkan baris resminya di editor <strong>Pengelolaan File ads.txt</strong> di atas.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan SEO, AdSense & GAM'}
              </button>
            </div>
          </form>
        )}

        {/* ANNOUNCEMENT */}
        {section === 'announcement' && (
          <form
            onSubmit={handleSaveAnnouncement}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Banner Pengumuman Beranda
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Ditampilkan di bagian paling atas halaman Beranda untuk seluruh pengguna.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={announcement.enabled}
                onClick={() => setAnnouncement((p) => ({ ...p, enabled: !p.enabled }))}
                className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${
                  announcement.enabled ? 'bg-emeraldDeep' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    announcement.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Judul Pengumuman</span>
                <input
                  type="text"
                  maxLength={140}
                  value={announcement.title}
                  onChange={(e) => setAnnouncement((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Contoh: Belajar Iqra' lebih interaktif cobain deh!"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Pesan Singkat</span>
                <textarea
                  rows={3}
                  maxLength={280}
                  value={announcement.message}
                  onChange={(e) => setAnnouncement((p) => ({ ...p, message: e.target.value }))}
                  placeholder="Contoh: Klik menu Iqra & Tajwid untuk mencoba latihan baca jilid 1-6."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Pengumuman'}
              </button>
            </div>
          </form>
        )}

        {/* PUBLISHER: HALAMAN, KONTAK, BANNER & FOOTER */}
        {section === 'publisher' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cloudAuth.token) return;
              const trimmedEmail = (publisher.contactEmail || '').trim();
              if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
                onToast('Format email pengelola resmi tidak valid.');
                return;
              }
              const trimmedQrUrl = (qrConfig.apiBaseUrl || '').trim() || DEFAULT_QR_CONFIG.apiBaseUrl;
              try {
                const parsedQr = new URL(trimmedQrUrl);
                if (parsedQr.protocol !== 'https:' && parsedQr.protocol !== 'http:') {
                  onToast('URL endpoint API QR harus diawali https:// atau http://.');
                  return;
                }
              } catch {
                onToast('Format URL endpoint API QR tidak valid.');
                return;
              }
              const trimmedQrLogo = (qrConfig.logoUrl || '').trim();
              if (trimmedQrLogo && !trimmedQrLogo.startsWith('data:')) {
                try {
                  const parsedLogo = new URL(trimmedQrLogo);
                  if (parsedLogo.protocol !== 'https:') {
                    onToast('URL logo QR harus diawali https://.');
                    return;
                  }
                } catch {
                  onToast('Format URL logo QR tidak valid.');
                  return;
                }
              }
              const cleanFg = qrConfig.fg.replace(/^#/, '').trim().toUpperCase();
              const cleanBg = qrConfig.bg.replace(/^#/, '').trim().toUpperCase();
              const cleanSize = Math.min(500, Math.max(120, Math.round(Number(qrConfig.size) || DEFAULT_QR_CONFIG.size)));
              setSaving(true);
              try {
                const updated = await saveAdminSettings(cloudAuth.token, {
                  publisher: { ...publisher, contactEmail: trimmedEmail },
                  qr: {
                    enabled: qrConfig.enabled,
                    apiBaseUrl: trimmedQrUrl,
                    showLogo: qrConfig.showLogo,
                    logoUrl: trimmedQrLogo,
                    logoPreset: (qrConfig.logoPreset || '').trim(),
                    logoSize: (qrConfig.logoSize || '').trim(),
                    logoShape: qrConfig.logoShape || 'rounded',
                    size: cleanSize,
                    fg: /^[0-9A-F]{6}$/.test(cleanFg) ? cleanFg : DEFAULT_QR_CONFIG.fg,
                    bg: /^[0-9A-F]{6}$/.test(cleanBg) ? cleanBg : DEFAULT_QR_CONFIG.bg,
                    ecc: qrConfig.showLogo ? 'H' : qrConfig.ecc,
                    ...(qrApiKeyDraft.trim() ? { apiKey: qrApiKeyDraft.trim() } : {}),
                    ...(qrClearKey && !qrApiKeyDraft.trim() ? { clearApiKey: true } : {}),
                  },
                });
                if (updated.publisher) setPublisher({ ...DEFAULT_PUBLISHER_CONFIG, ...updated.publisher });
                if (updated.qr) {
                  setQrConfig({ ...DEFAULT_QR_CONFIG, ...updated.qr });
                  setQrApiKeyDraft('');
                  setQrClearKey(false);
                  setQrPreviewError(false);
                  setQrPreviewTick((t) => t + 1);
                }
                onConfigUpdated(updated);
                onToast('Pengaturan Halaman, Kontak & QR Code berhasil disimpan!');
              } catch {
                onToast('Gagal menyimpan pengaturan Halaman, Kontak & QR Code.');
              } finally {
                setSaving(false);
              }
            }}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--ink)] flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[var(--primary-ink)]" />
                  Halaman, Kontak &amp; Identitas Situs
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Atur email pengelola resmi, teks banner support, footer beranda, tampilan panduan, serta isi seluruh halaman edukasi dan kebijakan langsung dari sini.
                </p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Semua'}
              </button>
            </div>

            {/* Identitas & Kontak Resmi */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3.5">
              <h3 className="text-sm font-bold text-[var(--ink)]">Identitas &amp; Kontak Resmi</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-muted)]">Nama Situs / Pengelola</span>
                  <input
                    type="text"
                    value={publisher.siteName}
                    onChange={(e) => setPublisher((p) => ({ ...p, siteName: e.target.value }))}
                    maxLength={80}
                    placeholder="Lentera Ayat"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--ink-muted)]">URL Situs Resmi</span>
                  <input
                    type="url"
                    value={publisher.siteUrl}
                    onChange={(e) => setPublisher((p) => ({ ...p, siteUrl: e.target.value }))}
                    maxLength={240}
                    placeholder="https://lentera-ayat.vercel.app"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="la-admin-contact-email" className="font-bold text-[var(--ink-muted)]">
                    Email Pengelola Resmi
                  </label>
                  {publisher.contactEmail && (
                    <button
                      type="button"
                      onClick={() => setPublisher((p) => ({ ...p, contactEmail: '' }))}
                      className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
                <input
                  id="la-admin-contact-email"
                  type="email"
                  value={publisher.contactEmail}
                  onChange={(e) => setPublisher((p) => ({ ...p, contactEmail: e.target.value }))}
                  maxLength={160}
                  placeholder="Kosongkan jika belum ingin ditampilkan"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Saat dikosongkan, halaman Kontak menampilkan status &ldquo;Belum diatur oleh pengelola&rdquo; tanpa alamat email pribadi.
                </p>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-bold text-[var(--ink-muted)]">Catatan Waktu Balasan Kontak</span>
                <input
                  type="text"
                  value={publisher.contactNote}
                  onChange={(e) => setPublisher((p) => ({ ...p, contactNote: e.target.value }))}
                  maxLength={280}
                  placeholder="Kami berupaya membalas pesan yang masuk dalam waktu 1–3 hari kerja."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
            </div>

            {/* Banner Support & Footer */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3.5">
              <h3 className="text-sm font-bold text-[var(--ink)]">Banner Support &amp; Footer Beranda</h3>
              <label className="block space-y-1 text-xs">
                <span className="font-bold text-[var(--ink-muted)]">Judul Banner Support</span>
                <input
                  type="text"
                  value={publisher.supportBannerTitle}
                  onChange={(e) => setPublisher((p) => ({ ...p, supportBannerTitle: e.target.value }))}
                  maxLength={100}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-bold text-[var(--ink-muted)]">Deskripsi Banner Support</span>
                <textarea
                  rows={2}
                  value={publisher.supportBannerBody}
                  onChange={(e) => setPublisher((p) => ({ ...p, supportBannerBody: e.target.value }))}
                  maxLength={360}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep resize-y"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-bold text-[var(--ink-muted)]">Teks Footer Hak Cipta</span>
                <input
                  type="text"
                  value={publisher.footerText}
                  onChange={(e) => setPublisher((p) => ({ ...p, footerText: e.target.value }))}
                  maxLength={240}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setPublisher((p) => ({ ...p, showGuidesSection: !p.showGuidesSection }))
                  }
                  role="switch"
                  aria-checked={publisher.showGuidesSection}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3.5 py-2.5 text-left cursor-pointer"
                >
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Tampilkan Bagian Panduan &amp; Artikel
                  </span>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                      publisher.showGuidesSection ? 'bg-emeraldDeep' : 'bg-slate-400 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        publisher.showGuidesSection ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPublisher((p) => ({ ...p, showPolicyFooter: !p.showPolicyFooter }))
                  }
                  role="switch"
                  aria-checked={publisher.showPolicyFooter}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3.5 py-2.5 text-left cursor-pointer"
                >
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Tampilkan Tautan Kebijakan di Footer
                  </span>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                      publisher.showPolicyFooter ? 'bg-emeraldDeep' : 'bg-slate-400 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        publisher.showPolicyFooter ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>

            {/* Editor Konten Halaman */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--ink)]">Editor Konten Halaman</h3>
                <button
                  type="button"
                  onClick={() => {
                    const keyMap = {
                      about: ['aboutTitle', 'aboutBody'],
                      privacy: ['privacyTitle', 'privacyBody'],
                      terms: ['termsTitle', 'termsBody'],
                      tajwid: ['tajwidTitle', 'tajwidBody'],
                      sholat: ['sholatTitle', 'sholatBody'],
                    } as const;
                    const [tKey, bKey] = keyMap[publisherPageTab];
                    setPublisher((p) => ({
                      ...p,
                      [tKey]: DEFAULT_PUBLISHER_CONFIG[tKey],
                      [bKey]: DEFAULT_PUBLISHER_CONFIG[bKey],
                    }));
                    onToast('Isi halaman dikembalikan ke teks default. Klik Simpan Semua untuk menerapkan.');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Kembalikan Default
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {[
                  { id: 'about' as const, label: 'Tentang Kami' },
                  { id: 'privacy' as const, label: 'Kebijakan Privasi' },
                  { id: 'terms' as const, label: 'Syarat & Ketentuan' },
                  { id: 'tajwid' as const, label: 'Panduan Tajwid' },
                  { id: 'sholat' as const, label: 'Panduan Sholat' },
                ].map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setPublisherPageTab(pt.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold whitespace-nowrap shrink-0 border cursor-pointer transition ${
                      publisherPageTab === pt.id
                        ? 'bg-emeraldDeep text-white border-emeraldDeep'
                        : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {pt.label}
                  </button>
                ))}
              </div>

              {(() => {
                const map = {
                  about: { t: 'aboutTitle', b: 'aboutBody', hint: 'Profil Lentera Ayat, visi & misi, dan sumber referensi.' },
                  privacy: { t: 'privacyTitle', b: 'privacyBody', hint: 'Penjelasan pengelolaan data, cookie, dan iklan Google AdSense.' },
                  terms: { t: 'termsTitle', b: 'termsBody', hint: 'Aturan penggunaan, pedoman komunitas, dan disclaimer.' },
                  tajwid: { t: 'tajwidTitle', b: 'tajwidBody', hint: 'Artikel edukasi hukum bacaan tajwid dasar.' },
                  sholat: { t: 'sholatTitle', b: 'sholatBody', hint: 'Artikel panduan wudhu, sholat fardhu, dan dzikir sesudah sholat.' },
                } as const;
                const active = map[publisherPageTab];
                return (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-[var(--ink-muted)]">{active.hint} Pisahkan paragraf dengan baris kosong; awali baris dengan &ldquo;• &rdquo; untuk daftar poin.</p>
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-[var(--ink-muted)]">Judul Halaman</span>
                      <input
                        type="text"
                        value={publisher[active.t]}
                        onChange={(e) =>
                          setPublisher((p) => ({ ...p, [active.t]: e.target.value }))
                        }
                        maxLength={140}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-[var(--ink-muted)]">Isi Konten Halaman</span>
                      <textarea
                        rows={10}
                        value={publisher[active.b]}
                        onChange={(e) =>
                          setPublisher((p) => ({ ...p, [active.b]: e.target.value }))
                        }
                        maxLength={12000}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2.5 text-xs leading-relaxed text-[var(--ink)] outline-none focus:border-emeraldDeep resize-y"
                      />
                    </label>
                  </div>
                );
              })()}
            </div>

            {/* QR Code API Settings for Shared Quote Cards */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-soft)]/50 p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--ink)] flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-[var(--primary-ink)]" />
                    QR Code Kartu Bagikan
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                    Gambar bagikan Ayat, Doa, dan Dzikir menampilkan URL beranda singkat sebagai teks, sementara QR Code menyimpan tautan lengkapnya langsung ke ayat/doa tersebut. API Key disimpan aman di sisi server (tidak pernah terlihat oleh pengunjung).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQrConfig((prev) => ({
                      ...DEFAULT_QR_CONFIG,
                      hasApiKey: prev.hasApiKey,
                      apiKeyPreview: prev.apiKeyPreview,
                    }));
                    setQrClearKey(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Default
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setQrConfig((p) => ({ ...p, enabled: !p.enabled }))}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    qrConfig.enabled
                      ? 'border-emeraldDeep/40 bg-emeraldDeep/10 text-[var(--ink)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)]'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold">Aktifkan QR Code di Gambar</p>
                    <p className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                      {qrConfig.enabled
                        ? 'QR kecil tampil di footer gambar bagikan'
                        : 'Hanya menampilkan teks URL beranda'}
                    </p>
                  </div>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition flex items-center ${
                      qrConfig.enabled ? 'bg-emeraldDeep justify-end' : 'bg-[var(--border-subtle)] justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setQrConfig((p) => ({
                      ...p,
                      showLogo: !p.showLogo,
                      ecc: !p.showLogo ? 'H' : p.ecc,
                    }))
                  }
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    qrConfig.showLogo
                      ? 'border-emeraldDeep/40 bg-emeraldDeep/10 text-[var(--ink)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)]'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold">Logo LenteraAyat di Tengah</p>
                    <p className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                      {qrConfig.showLogo
                        ? 'Aktif (otomatis ECC H 30% agar mudah dipindai)'
                        : 'QR polos tanpa logo di tengah'}
                    </p>
                  </div>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition flex items-center ${
                      qrConfig.showLogo ? 'bg-emeraldDeep justify-end' : 'bg-[var(--border-subtle)] justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
              </div>

              {/* Upload Logo Tengah QR Code */}
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-strong)] p-3.5 space-y-3">
                <input
                  ref={qrLogoFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
                      onToast('Pilih file logo berformat PNG, JPG, atau WebP.');
                      return;
                    }
                    if (file.size > 3 * 1024 * 1024) {
                      onToast('Ukuran file logo maksimal 3 MB.');
                      return;
                    }
                    setQrLogoUploading(true);
                    try {
                      const dataUrl = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onerror = () => reject(new Error('Gagal membaca file logo'));
                        reader.onload = () => {
                          const img = new Image();
                          img.onerror = () => reject(new Error('File gambar tidak valid'));
                          img.onload = () => {
                            const maxSide = 256;
                            const scale = Math.min(
                              1,
                              maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
                            );
                            const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
                            const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
                            const canvas = document.createElement('canvas');
                            canvas.width = width;
                            canvas.height = height;
                            const ctx = canvas.getContext('2d');
                            if (!ctx) {
                              reject(new Error('Canvas tidak tersedia'));
                              return;
                            }
                            ctx.clearRect(0, 0, width, height);
                            ctx.drawImage(img, 0, 0, width, height);

                            const maxLen = 220_000;
                            let out = canvas.toDataURL('image/png');
                            if (out.length > maxLen) {
                              out = canvas.toDataURL('image/webp', 0.9);
                            }
                            if (out.length > maxLen) {
                              out = canvas.toDataURL('image/webp', 0.78);
                            }
                            if (out.length > 240_000) {
                              reject(new Error('Ukuran logo masih terlalu besar setelah dikompres.'));
                              return;
                            }
                            resolve(out);
                          };
                          img.src = String(reader.result || '');
                        };
                        reader.readAsDataURL(file);
                      });
                      setQrConfig((p) => ({
                        ...p,
                        logoUrl: dataUrl,
                        showLogo: true,
                        ecc: 'H',
                      }));
                      onToast('Logo QR berhasil dimuat. Klik Simpan Semua untuk menyimpan.');
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Gagal memproses logo QR.');
                    } finally {
                      setQrLogoUploading(false);
                    }
                  }}
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-white border border-[var(--border-subtle)] p-1 shrink-0 flex items-center justify-center overflow-hidden shadow-xs">
                      <img
                        src={(qrConfig.logoUrl || '').trim() || '/pwa-192x192.png'}
                        alt="Pratinjau logo tengah QR"
                        className={`w-full h-full rounded-lg ${
                          (qrConfig.logoUrl || '').trim()
                            ? 'object-contain'
                            : 'object-cover scale-[1.18]'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--ink)]">Logo Tengah QR Code</p>
                      <p className="text-[10.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                        {(qrConfig.logoUrl || '').trim()
                          ? (qrConfig.logoUrl || '').startsWith('data:')
                            ? 'Menggunakan logo unggahan (PNG/JPG/WebP, klik Simpan Semua).'
                            : 'Menggunakan URL logo kustom.'
                          : 'Menggunakan logo default LenteraAyat. Unggah PNG/JPG/WebP (maks. 3 MB) untuk mengganti.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={qrLogoUploading}
                      onClick={() => qrLogoFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                    >
                      <ImageUp className="w-3.5 h-3.5" />
                      {qrLogoUploading
                        ? 'Memproses...'
                        : (qrConfig.logoUrl || '').trim()
                          ? 'Ganti Logo'
                          : 'Upload Logo'}
                    </button>
                    {(qrConfig.logoUrl || '').trim() && (
                      <button
                        type="button"
                        onClick={() => setQrConfig((p) => ({ ...p, logoUrl: '' }))}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)] hover:bg-[var(--surface-muted)] px-3 py-2 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Default
                      </button>
                    )}
                  </div>
                </div>

                {!(qrConfig.logoUrl || '').startsWith('data:') && (
                  <label className="block space-y-1 text-[11px]">
                    <span className="font-semibold text-[var(--ink-muted)]">
                      Atau tempel URL logo (<span className="font-mono">https://</span>, opsional)
                    </span>
                    <input
                      type="url"
                      value={qrConfig.logoUrl || ''}
                      onChange={(e) => setQrConfig((p) => ({ ...p, logoUrl: e.target.value }))}
                      placeholder="https://contoh.com/logo.png (kosongkan untuk logo default)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)]/50 px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep font-mono"
                    />
                  </label>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-0.5">
                  <label className="block space-y-1 text-[11px]">
                    <span className="font-semibold text-[var(--ink-muted)]">
                      Bentuk Logo (<span className="font-mono">logoShape</span>)
                    </span>
                    <select
                      value={qrConfig.logoShape || 'rounded'}
                      onChange={(e) =>
                        setQrConfig((p) => ({
                          ...p,
                          logoShape: e.target.value as 'rounded' | 'circle' | 'square',
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)]/50 px-2.5 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                    >
                      <option value="rounded">Rounded (Membulat)</option>
                      <option value="circle">Circle (Bulat)</option>
                      <option value="square">Square (Kotak)</option>
                    </select>
                  </label>

                  <label className="block space-y-1 text-[11px]">
                    <span className="font-semibold text-[var(--ink-muted)]">
                      Logo Preset (<span className="font-mono">logoPreset</span>, opsional)
                    </span>
                    <input
                      type="text"
                      value={qrConfig.logoPreset || ''}
                      maxLength={40}
                      onChange={(e) =>
                        setQrConfig((p) => ({
                          ...p,
                          logoPreset: e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''),
                        }))
                      }
                      placeholder="Kosong = logo default/upload"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)]/50 px-2.5 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep font-mono"
                    />
                  </label>

                  <label className="block space-y-1 text-[11px]">
                    <span className="font-semibold text-[var(--ink-muted)]">
                      Ukuran Logo (<span className="font-mono">logoSize</span> %, 12–22)
                    </span>
                    <input
                      type="text"
                      value={qrConfig.logoSize || ''}
                      maxLength={4}
                      onChange={(e) =>
                        setQrConfig((p) => ({
                          ...p,
                          logoSize: e.target.value.replace(/[^0-9]/g, ''),
                        }))
                      }
                      placeholder="Otomatis (18 = 18%, maks 22)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-soft)]/50 px-2.5 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep font-mono"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 space-y-3">
                  <label className="block space-y-1 text-xs">
                    <span className="font-bold text-[var(--ink-muted)]">URL Endpoint API QR</span>
                    <input
                      type="url"
                      value={qrConfig.apiBaseUrl}
                      onChange={(e) => setQrConfig((p) => ({ ...p, apiBaseUrl: e.target.value }))}
                      placeholder="https://gariskode.my.id/api/qr"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep font-mono"
                    />
                  </label>

                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[var(--ink-muted)] flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5" />
                        API Key (<span className="font-mono">X-API-Key</span>, Opsional)
                      </span>
                      <div className="flex items-center gap-2">
                        {qrClearKey && !qrApiKeyDraft.trim() ? (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            Key akan dihapus saat disimpan
                          </span>
                        ) : qrConfig.hasApiKey ? (
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            Tersimpan ({qrConfig.apiKeyPreview || 'aktif'})
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-[var(--ink-muted)]">
                            Mode Publik (Tanpa Key)
                          </span>
                        )}
                        {qrConfig.hasApiKey && !qrClearKey && (
                          <button
                            type="button"
                            onClick={() => {
                              setQrClearKey(true);
                              setQrApiKeyDraft('');
                            }}
                            className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Hapus Key
                          </button>
                        )}
                        {qrClearKey && (
                          <button
                            type="button"
                            onClick={() => setQrClearKey(false)}
                            className="text-[10px] font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                          >
                            Batalkan
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type={showQrApiKey ? 'text' : 'password'}
                        value={qrApiKeyDraft}
                        autoComplete="new-password"
                        onChange={(e) => {
                          setQrApiKeyDraft(e.target.value);
                          if (e.target.value.trim()) setQrClearKey(false);
                        }}
                        placeholder="Kosongkan untuk mode publik / biarkan key yang tersimpan"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] pl-3 pr-9 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowQrApiKey((s) => !s)}
                        aria-label={showQrApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        {showQrApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-[var(--ink-muted)]">Warna QR</span>
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2 py-1.5">
                        <input
                          type="color"
                          value={/^[0-9A-Fa-f]{6}$/.test(qrConfig.fg) ? `#${qrConfig.fg}` : '#06211F'}
                          onChange={(e) =>
                            setQrConfig((p) => ({ ...p, fg: e.target.value.replace(/^#/, '').toUpperCase() }))
                          }
                          className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                        <input
                          type="text"
                          value={qrConfig.fg}
                          maxLength={6}
                          onChange={(e) =>
                            setQrConfig((p) => ({
                              ...p,
                              fg: e.target.value.replace(/[^0-9A-Fa-f]/g, '').toUpperCase().slice(0, 6),
                            }))
                          }
                          className="w-full bg-transparent text-[11px] font-mono text-[var(--ink)] outline-none"
                        />
                      </div>
                    </label>

                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-[var(--ink-muted)]">Warna Latar</span>
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2 py-1.5">
                        <input
                          type="color"
                          value={/^[0-9A-Fa-f]{6}$/.test(qrConfig.bg) ? `#${qrConfig.bg}` : '#FFFFFF'}
                          onChange={(e) =>
                            setQrConfig((p) => ({ ...p, bg: e.target.value.replace(/^#/, '').toUpperCase() }))
                          }
                          className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                        <input
                          type="text"
                          value={qrConfig.bg}
                          maxLength={6}
                          onChange={(e) =>
                            setQrConfig((p) => ({
                              ...p,
                              bg: e.target.value.replace(/[^0-9A-Fa-f]/g, '').toUpperCase().slice(0, 6),
                            }))
                          }
                          className="w-full bg-transparent text-[11px] font-mono text-[var(--ink)] outline-none"
                        />
                      </div>
                    </label>

                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-[var(--ink-muted)]">Ukuran (px)</span>
                      <input
                        type="number"
                        min={240}
                        max={500}
                        value={qrConfig.size}
                        onChange={(e) =>
                          setQrConfig((p) => ({
                            ...p,
                            size: Number(e.target.value) || 480,
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
                      />
                    </label>

                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-[var(--ink-muted)]">Level ECC</span>
                      <select
                        value={qrConfig.showLogo ? 'H' : qrConfig.ecc}
                        disabled={qrConfig.showLogo}
                        onChange={(e) =>
                          setQrConfig((p) => ({
                            ...p,
                            ecc: e.target.value as 'L' | 'M' | 'Q' | 'H',
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep disabled:opacity-60"
                      >
                        <option value="L">L (7%)</option>
                        <option value="M">M (15%)</option>
                        <option value="Q">Q (25%)</option>
                        <option value="H">H (30%)</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* Live QR Preview */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 flex flex-col items-center justify-center gap-2 text-center">
                  <span className="text-[11px] font-bold text-[var(--ink-muted)]">
                    Pratinjau QR Tersimpan
                  </span>
                  <div className="relative w-36 h-36 rounded-xl bg-white border border-[var(--border-subtle)] p-1.5 flex items-center justify-center overflow-hidden">
                    {!qrPreviewError && qrPreviewObjectUrl ? (
                      <>
                        <img
                          src={qrPreviewObjectUrl}
                          alt="Pratinjau QR Code LenteraAyat"
                          onLoad={(e) => {
                            if (
                              !qrPreviewNativeLogo &&
                              hasEmbeddedCenterLogo(e.currentTarget, qrConfig.fg, qrConfig.bg)
                            ) {
                              setQrPreviewNativeLogo(true);
                            }
                          }}
                          className="w-full h-full object-contain"
                        />
                        {qrConfig.showLogo && !qrPreviewNativeLogo && (
                          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span
                              className={`w-6 h-6 bg-white p-0.5 shadow-sm flex items-center justify-center overflow-hidden ${
                                (qrConfig.logoShape || 'rounded') === 'circle'
                                  ? 'rounded-full'
                                  : (qrConfig.logoShape || 'rounded') === 'square'
                                    ? 'rounded-none'
                                    : 'rounded-md'
                              }`}
                            >
                              <img
                                src={(qrConfig.logoUrl || '').trim() || '/pwa-192x192.png'}
                                alt=""
                                className={`w-full h-full ${
                                  (qrConfig.logoShape || 'rounded') === 'circle'
                                    ? 'rounded-full'
                                    : (qrConfig.logoShape || 'rounded') === 'square'
                                      ? 'rounded-none'
                                      : 'rounded'
                                } ${
                                  (qrConfig.logoUrl || '').trim()
                                    ? 'object-contain'
                                    : 'object-cover scale-[1.18]'
                                }`}
                              />
                            </span>
                          </span>
                        )}
                      </>
                    ) : !qrPreviewError ? (
                      <span className="text-[10px] text-[var(--ink-muted)]">Memuat...</span>
                    ) : (
                      <span className="text-[10px] leading-snug text-[var(--ink-muted)] px-1">
                        QR belum dapat dimuat dari server proxy.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQrPreviewError(false);
                      setQrPreviewTick((t) => t + 1);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Muat Ulang
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Semua'}
              </button>
            </div>
          </form>
        )}

        {/* CHANGELOG */}
        {section === 'changelog' && (
          <form
            onSubmit={handleSaveChangelog}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Kelola Apa yang Baru
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Catatan pembaruan terisi otomatis dan setiap perubahan pengaturan di Admin Panel dapat tercatat otomatis. Anda tetap bebas mengedit, mengurutkan, menambah, atau menghapus setiap item kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadAutoChangelog}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-3.5 py-2 text-xs font-bold text-[var(--primary-ink)] cursor-pointer transition shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Muat Pembaruan Otomatis
              </button>
            </div>

            <div className="grid sm:grid-cols-[200px_1fr] gap-3 items-center">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Nomor Versi</span>
                <input
                  type="text"
                  maxLength={24}
                  value={changelog.version}
                  onChange={(e) => setChangelog((p) => ({ ...p, version: e.target.value }))}
                  placeholder="0.0.1"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                />
              </label>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--ink)]">
                    Catat Otomatis Perubahan Admin
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                    Tambahkan catatan otomatis saat Anda menyimpan Menu, Doa, Donasi, Dedikasi, Pengumuman, atau SEO.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={changelog.autoTrack !== false}
                  onClick={() =>
                    setChangelog((p) => ({ ...p, autoTrack: p.autoTrack === false ? true : false }))
                  }
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    changelog.autoTrack !== false ? 'bg-emeraldDeep' : 'bg-slate-400/50'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      changelog.autoTrack !== false ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Add New Entry */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
              <p className="text-xs font-bold text-[var(--primary-ink)]">Tambah Catatan Manual</p>
              <div className="grid sm:grid-cols-[1fr_160px] gap-2.5">
                <input
                  type="text"
                  maxLength={120}
                  value={newLogTitle}
                  onChange={(e) => setNewLogTitle(e.target.value)}
                  placeholder="Judul pembaruan (misal: Kontrol Volume Audio)"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
                <input
                  type="date"
                  value={newLogDate}
                  onChange={(e) => setNewLogDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                />
              </div>
              <textarea
                rows={2}
                maxLength={320}
                value={newLogDesc}
                onChange={(e) => setNewLogDesc(e.target.value)}
                placeholder="Deskripsi singkat pembaruan..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
              />
              <button
                type="button"
                onClick={handleAddChangelogItem}
                className="la-accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambahkan ke Daftar
              </button>
            </div>

            {/* Entry List */}
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--ink-muted)] px-1">
              <span>Daftar Catatan ({changelog.items.length}/30)</span>
              <span>Klik ikon pensil untuk mengedit catatan</span>
            </div>

            {changelog.items.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] text-center py-5 rounded-2xl border border-dashed border-[var(--border-subtle)]">
                Belum ada catatan pembaruan. Klik <strong>Muat Pembaruan Otomatis</strong> di atas atau tambahkan catatan manual.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {changelog.items.map((item, idx) => {
                  const isEditing = editingLogIdx === idx;
                  return (
                    <li
                      key={`${item.title}-${idx}`}
                      className={`rounded-2xl border px-4 py-3 transition ${
                        isEditing
                          ? 'border-emeraldDeep bg-[var(--surface)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface)]'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="grid sm:grid-cols-[1fr_160px] gap-2">
                            <input
                              type="text"
                              maxLength={120}
                              value={editLogTitle}
                              onChange={(e) => setEditLogTitle(e.target.value)}
                              placeholder="Judul pembaruan"
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                            />
                            <input
                              type="date"
                              value={editLogDate}
                              onChange={(e) => setEditLogDate(e.target.value)}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                            />
                          </div>
                          <textarea
                            rows={2}
                            maxLength={320}
                            value={editLogDesc}
                            onChange={(e) => setEditLogDesc(e.target.value)}
                            placeholder="Deskripsi singkat pembaruan..."
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingLogIdx(null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={handleApplyEditLog}
                              className="inline-flex items-center gap-1 rounded-lg bg-emeraldDeep hover:bg-emeraldDark text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Terapkan Edit
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs sm:text-sm font-bold text-[var(--primary-ink)]">
                                {item.title}
                              </p>
                              {item.date && (
                                <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums">
                                  {item.date}
                                </span>
                              )}
                            </div>
                            {item.desc && (
                              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                                {item.desc}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveLogItem(idx, idx - 1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              aria-label="Geser ke atas"
                              title="Geser ke atas"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLogItem(idx, idx + 1)}
                              disabled={idx === changelog.items.length - 1}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              aria-label="Geser ke bawah"
                              title="Geser ke bawah"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEditLog(idx)}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer"
                              aria-label="Edit catatan"
                              title="Edit catatan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingLogIdx === idx) setEditingLogIdx(null);
                                setChangelog((p) => ({
                                  ...p,
                                  items: p.items.filter((_, i) => i !== idx),
                                }));
                              }}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                              aria-label="Hapus catatan"
                              title="Hapus catatan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingLogIdx(null);
                  setChangelog((p) => ({ ...p, items: [] }));
                }}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Kosongkan Semua Catatan
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Apa yang Baru'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Rename User & Reset Avatar Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setRenameTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cloudAuth.token) return;
              const trimmed = renameDraft.trim();
              if (trimmed.length < 2) {
                onToast('Nama minimal 2 karakter');
                return;
              }
              setRenameBusy(true);
              try {
                const updated = await renameAdminUser(cloudAuth.token, {
                  userId: renameTarget.id,
                  name: trimmed,
                  resetPicture: resetPicDraft,
                });
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        users: prev.users.map((u) =>
                          u.id === updated.id
                            ? { ...u, name: updated.name, picture: updated.picture }
                            : u
                        ),
                      }
                    : prev
                );
                setProfileReports((prev) =>
                  prev.map((r) =>
                    r.reportedUserId === updated.id
                      ? { ...r, reportedUserName: updated.name, reportedUserPicture: updated.picture }
                      : r
                  )
                );
                onToast('Profil pengguna berhasil diperbarui');
                setRenameTarget(null);
              } catch (err) {
                onToast(extractApiErrorMessage(err, 'Gagal memperbarui pengguna'));
              } finally {
                setRenameBusy(false);
              }
            }}
            className="glass-panel rounded-3xl w-full max-w-sm p-5 border border-[var(--border-subtle)] shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">
                  Edit Nama / Foto Pengguna
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] truncate">
                  {renameTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Nama Baru</span>
              <input
                type="text"
                maxLength={40}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={resetPicDraft}
                onChange={(e) => setResetPicDraft(e.target.checked)}
                className="accent-rose-500"
              />
              <span>Hapus / reset foto profil pengguna ini</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--ink-muted)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={renameBusy}
                className="rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {renameBusy ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Moderate / Block User Modal */}
      {banTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setBanTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cloudAuth.token) return;
              setBanBusy(true);
              try {
                const mod = await moderateAdminUser(cloudAuth.token, {
                  userId: banTarget.id,
                  target: banScope,
                  duration: banDuration,
                  reason: banReasonDraft.trim(),
                });
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        users: prev.users.map((u) =>
                          u.id === mod.userId
                            ? {
                                ...u,
                                commentBanUntil: mod.commentBanUntil,
                                dmBanUntil: mod.dmBanUntil,
                                banReason: mod.banReason,
                              }
                            : u
                        ),
                      }
                    : prev
                );
                onToast(
                  banDuration === 'unblock'
                    ? 'Blokir pengguna dibuka'
                    : banDuration === 'permanent'
                      ? 'Pengguna diblokir permanen'
                      : 'Pengguna berhasil dibatasi'
                );
                setBanTarget(null);
              } catch (err) {
                onToast(extractApiErrorMessage(err, 'Gagal memperbarui status blokir'));
              } finally {
                setBanBusy(false);
              }
            }}
            className="glass-panel rounded-3xl w-full max-w-sm p-5 border border-[var(--border-subtle)] shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">
                  Blokir / Batasi Pengguna
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] truncate">
                  {banTarget.name} · {banTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Cakupan Blokir</span>
              <select
                value={banScope}
                onChange={(e) => setBanScope(e.target.value as 'comment' | 'dm' | 'both')}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
              >
                <option value="both">Komentar &amp; Pesan Langsung (Inbox)</option>
                <option value="comment">Hanya Komentar</option>
                <option value="dm">Hanya Pesan Langsung (Inbox)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Durasi</span>
              <select
                value={banDuration}
                onChange={(e) =>
                  setBanDuration(
                    e.target.value as '1h' | '1d' | '7d' | '30d' | 'permanent' | 'unblock'
                  )
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep"
              >
                <option value="1h">1 Jam</option>
                <option value="1d">1 Hari</option>
                <option value="7d">7 Hari</option>
                <option value="30d">30 Hari</option>
                <option value="permanent">Permanen</option>
                <option value="unblock">Buka Blokir</option>
              </select>
            </label>

            {banDuration !== 'unblock' && (
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Alasan (opsional)</span>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={banReasonDraft}
                  onChange={(e) => setBanReasonDraft(e.target.value)}
                  placeholder="Contoh: Spam berulang di komentar atau pesan..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--ink-muted)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={banBusy}
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                  banDuration === 'unblock'
                    ? 'bg-emeraldDeep hover:bg-emeraldDark'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {banBusy
                  ? 'Memproses...'
                  : banDuration === 'unblock'
                    ? 'Buka Blokir'
                    : 'Terapkan Blokir'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
