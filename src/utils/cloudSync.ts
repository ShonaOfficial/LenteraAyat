import {
  CLOUDFLARE_API_BASE,
  DEFAULT_COMMUNITY_CONFIG,
  DEFAULT_PUBLISHER_CONFIG,
  DEFAULT_QR_CONFIG,
  DEFAULT_SEO_CONFIG,
} from '../data/constants';
import { emitQuestActivity, sanitizeLevelingConfig } from './quests';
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
  AppNotification,
  AppPublisherConfig,
  AppQrConfig,
  AppQrConfigInput,
  AppSeoConfig,
  AppSupportConfig,
  BlockedUserItem,
  BookmarkItem,
  ChatAutoDeleteOption,
  CloudUser,
  CommentReport,
  ConversationSummary,
  DirectMessage,
  DzikirItem,
  DzikirSubmission,
  FriendStatus,
  FriendsOverview,
  GlobalStats,
  LastRead,
  MurottalStats,
  ProfileReport,
  PublicUserProfile,
  SocialComment,
  SocialItemStats,
  TasbihState,
  UserProfileDetail,
} from '../types';
import { fetchWithTimeout } from './helpers';

export function isWorkerConfigured(): boolean {
  return true;
}

export interface WorkerSyncPayload {
  ok?: boolean;
  isAdmin?: boolean;
  user?: CloudUser;
  progress?: {
    bookmarks?: Array<Partial<BookmarkItem> & { surah?: number; ayat?: number }>;
    lastRead?: (Partial<LastRead> & { surah?: number; ayat?: number }) | null;
    tasbih?: Partial<TasbihState> & { presetIdx?: number };
    murotal?: {
      totalSeconds?: number;
      totalSec?: number;
      dailySec?: Record<string, number>;
      updatedAt?: number;
    };
    murotalSeconds?: number;
    prefs?: Record<string, unknown>;
  };
  customDzikir?: DzikirItem[];
  dzikir?: DzikirItem[];
  globalStats?: Partial<GlobalStats>;
}

async function parseJsonSafe<T = Record<string, unknown>>(
  response: Response
): Promise<T | null> {
  const txt = await response.text();
  let parsed: unknown = null;
  try {
    parsed = txt ? JSON.parse(txt) : null;
  } catch {
    parsed = null;
  }
  if (response.status === 401) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (!response.ok) {
    const obj = parsed as { detail?: string; error?: string } | null;
    const detail = obj?.detail || obj?.error ? `: ${obj.detail || obj.error}` : '';
    throw new Error(`HTTP_${response.status}${detail}`);
  }
  return parsed as T | null;
}

export async function authenticateWithWorker(
  idToken: string
): Promise<{ user?: CloudUser; token: string; expiresAt: number } | null> {
  if (!isWorkerConfigured()) return null;
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/auth/google`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ idToken }),
    },
    9000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    sessionToken?: string;
    token?: string;
    expiresAt?: number;
    user?: CloudUser;
  }>(res);
  if (data && data.ok && (data.sessionToken || data.token)) {
    return {
      user: data.user,
      token: data.sessionToken || data.token || idToken,
      expiresAt: data.expiresAt || Date.now() + 180 * 24 * 60 * 60 * 1000,
    };
  }
  return null;
}

export async function fetchWorkerGlobalStats(): Promise<GlobalStats | null> {
  if (!isWorkerConfigured()) return null;
  try {
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/stats`,
      { headers: { Accept: 'application/json' } },
      7000
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    if (data.ok === false) return null;
    return {
      totalDzikir: Number(data.totalDzikir ?? data.total_dzikir ?? 0),
      totalMurotalSeconds: Number(
        data.totalMurotalSeconds ?? data.total_murotal_seconds ?? 0
      ),
      totalUsers: Number(data.totalUsers ?? data.total_users ?? 0),
    };
  } catch {
    return null;
  }
}

export async function fetchWorkerSync(
  token: string
): Promise<WorkerSyncPayload | null> {
  if (!isWorkerConfigured() || !token) return null;
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/sync`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    8000
  );
  const data = await parseJsonSafe<WorkerSyncPayload>(res);
  if (!data || data.ok === false) return null;
  return data;
}

export interface QuestClaimResult {
  ok: true;
  claimedIds: string[];
  gainedXp: number;
  totalXp: number;
  prevLevel: number;
  level: number;
  questState: Record<string, unknown>;
}

export async function pushWorkerProgress(
  token: string,
  payload: {
    bookmarks: BookmarkItem[];
    lastRead: LastRead | null;
    tasbih: TasbihState;
    deltaDzikir: number;
    murotal: MurottalStats;
    murotalSeconds: number;
    deltaMurotalSeconds: number;
    prefs?: Record<string, unknown>;
  },
  useKeepalive = false
): Promise<{ ok: boolean; questState?: Record<string, unknown> }> {
  if (!isWorkerConfigured() || !token) return { ok: false };
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/progress`,
    {
      method: 'POST',
      keepalive: useKeepalive,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        bookmarks: payload.bookmarks,
        lastRead: payload.lastRead,
        tasbih: {
          presetId: String(payload.tasbih.presetId || 'preset_0'),
          count: Number(payload.tasbih.count) || 0,
          target: Number(payload.tasbih.target) || 100,
          countsMap: payload.tasbih.countsMap || {},
          targetsMap: payload.tasbih.targetsMap || {},
          dailyCounts: payload.tasbih.dailyCounts || {},
          lifetimeTotal: Number(payload.tasbih.lifetimeTotal) || 0,
          lastResetDate: String(payload.tasbih.lastResetDate || ''),
          updatedAt: Number(payload.tasbih.updatedAt) || Date.now(),
          sound: Boolean(payload.tasbih.sound),
          vibe: Boolean(payload.tasbih.vibe),
        },
        deltaDzikir: Math.max(0, Math.floor(payload.deltaDzikir)),
        murotal: {
          totalSeconds: Math.max(0, Math.floor(payload.murotalSeconds)),
          totalSec: Math.max(0, Math.floor(payload.murotalSeconds)),
          dailySec: payload.murotal.dailySec || {},
          updatedAt: Number(payload.murotal.updatedAt) || Date.now(),
        },
        murotalSeconds: Math.max(0, Math.floor(payload.murotalSeconds)),
        deltaMurotalSeconds: Math.max(0, Math.floor(payload.deltaMurotalSeconds)),
        prefs: payload.prefs || {},
      }),
    },
    8000
  );
  const data = await parseJsonSafe<{ questState?: Record<string, unknown> }>(res);
  return {
    ok: true,
    questState:
      data?.questState && typeof data.questState === 'object' ? data.questState : undefined,
  };
}

export async function claimQuestOnWorker(
  token: string,
  questId: string
): Promise<QuestClaimResult> {
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/quests/claim`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        questId,
        tzOffsetMin: new Date().getTimezoneOffset(),
      }),
    },
    8000
  );
  const data = await parseJsonSafe<QuestClaimResult>(res);
  if (!data || !data.questState) {
    throw new Error('INVALID_CLAIM_RESPONSE');
  }
  return data;
}

export async function claimAllQuestsOnWorker(
  token: string
): Promise<QuestClaimResult> {
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/quests/claim-all`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        tzOffsetMin: new Date().getTimezoneOffset(),
      }),
    },
    8000
  );
  const data = await parseJsonSafe<QuestClaimResult>(res);
  if (!data || !data.questState) {
    throw new Error('INVALID_CLAIM_RESPONSE');
  }
  return data;
}

export async function syncWorkerCustomDzikir(
  token: string,
  item: DzikirItem,
  action: 'upsert' | 'delete'
): Promise<boolean> {
  if (!isWorkerConfigured() || !token) return false;
  try {
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/dzikir`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          action === 'delete'
            ? { action: 'delete', id: item.id }
            : { action: 'upsert', item }
        ),
      },
      8000
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function logoutWorker(token: string): Promise<void> {
  if (!isWorkerConfigured() || !token) return;
  try {
    await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/auth/logout`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
      5000
    );
  } catch {
    // Ignore logout errors
  }
}

function mergePublisherConfig(raw?: Partial<AppPublisherConfig>): AppPublisherConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pickBody = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val : fallback;
  return {
    siteName:
      typeof src.siteName === 'string' && src.siteName.trim()
        ? src.siteName
        : DEFAULT_PUBLISHER_CONFIG.siteName,
    siteUrl:
      typeof src.siteUrl === 'string' && src.siteUrl.trim()
        ? src.siteUrl
        : DEFAULT_PUBLISHER_CONFIG.siteUrl,
    contactEmail: typeof src.contactEmail === 'string' ? src.contactEmail.trim() : '',
    contactNote:
      typeof src.contactNote === 'string'
        ? src.contactNote
        : DEFAULT_PUBLISHER_CONFIG.contactNote,
    footerText:
      typeof src.footerText === 'string' && src.footerText.trim()
        ? src.footerText
        : DEFAULT_PUBLISHER_CONFIG.footerText,
    supportBannerTitle:
      typeof src.supportBannerTitle === 'string' && src.supportBannerTitle.trim()
        ? src.supportBannerTitle
        : DEFAULT_PUBLISHER_CONFIG.supportBannerTitle,
    supportBannerBody:
      typeof src.supportBannerBody === 'string' && src.supportBannerBody.trim()
        ? src.supportBannerBody
        : DEFAULT_PUBLISHER_CONFIG.supportBannerBody,
    showGuidesSection: src.showGuidesSection !== false,
    showPolicyFooter: src.showPolicyFooter !== false,
    aboutTitle: pickBody(src.aboutTitle, DEFAULT_PUBLISHER_CONFIG.aboutTitle),
    aboutBody: pickBody(src.aboutBody, DEFAULT_PUBLISHER_CONFIG.aboutBody),
    privacyTitle: pickBody(src.privacyTitle, DEFAULT_PUBLISHER_CONFIG.privacyTitle),
    privacyBody: pickBody(src.privacyBody, DEFAULT_PUBLISHER_CONFIG.privacyBody),
    termsTitle: pickBody(src.termsTitle, DEFAULT_PUBLISHER_CONFIG.termsTitle),
    termsBody: pickBody(src.termsBody, DEFAULT_PUBLISHER_CONFIG.termsBody),
    tajwidTitle: pickBody(src.tajwidTitle, DEFAULT_PUBLISHER_CONFIG.tajwidTitle),
    tajwidBody: pickBody(src.tajwidBody, DEFAULT_PUBLISHER_CONFIG.tajwidBody),
    sholatTitle: pickBody(src.sholatTitle, DEFAULT_PUBLISHER_CONFIG.sholatTitle),
    sholatBody: pickBody(src.sholatBody, DEFAULT_PUBLISHER_CONFIG.sholatBody),
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : '',
  };
}

let cachedQrConfig: AppQrConfig = { ...DEFAULT_QR_CONFIG };

export function getCachedQrConfig(): AppQrConfig {
  return cachedQrConfig;
}

export function setCachedQrConfig(qr?: Partial<AppQrConfig> | null): void {
  if (!qr || typeof qr !== 'object') return;
  cachedQrConfig = {
    ...DEFAULT_QR_CONFIG,
    ...qr,
  };
}

export async function fetchAppConfig(): Promise<AppConfig | null> {
  try {
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/config`,
      { headers: { Accept: 'application/json' } },
      6000
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AppConfig> & { ok?: boolean };
    if (!data || data.ok === false || !data.announcement || !data.changelog) return null;
    const qr: AppQrConfig = { ...DEFAULT_QR_CONFIG, ...(data.qr || {}) };
    setCachedQrConfig(qr);
    return {
      announcement: data.announcement,
      changelog: data.changelog,
      doaList: Array.isArray(data.doaList) ? data.doaList : [],
      support: data.support as AppSupportConfig,
      memorial: data.memorial as AppMemorialConfig,
      menuOrder: Array.isArray(data.menuOrder) ? data.menuOrder : [],
      seo: { ...DEFAULT_SEO_CONFIG, ...(data.seo || {}) },
      community: { ...DEFAULT_COMMUNITY_CONFIG, ...(data.community || {}) },
      leveling: sanitizeLevelingConfig(data.leveling),
      publisher: mergePublisherConfig(data.publisher),
      qr,
    };
  } catch {
    return null;
  }
}

export async function fetchAdminOverview(token: string): Promise<AdminOverviewData> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/overview`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    10000
  );
  if (res.status === 403) {
    throw new Error('FORBIDDEN');
  }
  const data = await parseJsonSafe<AdminOverviewData & { ok?: boolean }>(res);
  if (!data || data.ok === false) {
    throw new Error('ADMIN_LOAD_FAILED');
  }
  return {
    globalStats: data.globalStats,
    totalCustomDzikir: Number(data.totalCustomDzikir || 0),
    users: Array.isArray(data.users) ? data.users : [],
    announcement: data.announcement,
    changelog: data.changelog,
    doaList: Array.isArray(data.doaList) ? data.doaList : [],
    support: data.support,
    memorial: data.memorial,
    menuOrder: Array.isArray(data.menuOrder) ? data.menuOrder : [],
    seo: { ...DEFAULT_SEO_CONFIG, ...(data.seo || {}) },
    community: { ...DEFAULT_COMMUNITY_CONFIG, ...(data.community || {}) },
    leveling: sanitizeLevelingConfig(data.leveling),
    publisher: mergePublisherConfig(data.publisher),
    qr: { ...DEFAULT_QR_CONFIG, ...(data.qr || {}) },
    submissions: Array.isArray(data.submissions) ? data.submissions : [],
    commentReports: Array.isArray(data.commentReports) ? data.commentReports : [],
    profileReports: Array.isArray(data.profileReports) ? data.profileReports : [],
  };
}

export async function saveAdminSettings(
  token: string,
  payload: {
    announcement?: AppAnnouncement;
    changelog?: AppChangelog;
    doaList?: AppDoaItem[];
    support?: AppSupportConfig;
    memorial?: AppMemorialConfig;
    menuOrder?: AppMenuItemConfig[];
    seo?: AppSeoConfig;
    community?: AppCommunityConfig;
    leveling?: AppLevelingConfig;
    publisher?: AppPublisherConfig;
    qr?: AppQrConfigInput;
  }
): Promise<AppConfig> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/settings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    10000
  );
  if (res.status === 403) {
    throw new Error('FORBIDDEN');
  }
  const data = await parseJsonSafe<AppConfig & { ok?: boolean }>(res);
  if (!data || data.ok === false) {
    throw new Error('ADMIN_SAVE_FAILED');
  }
  const qr: AppQrConfig = { ...DEFAULT_QR_CONFIG, ...(data.qr || {}) };
  setCachedQrConfig(qr);
  return {
    announcement: data.announcement,
    changelog: data.changelog,
    doaList: Array.isArray(data.doaList) ? data.doaList : [],
    support: data.support,
    memorial: data.memorial,
    menuOrder: Array.isArray(data.menuOrder) ? data.menuOrder : [],
    seo: { ...DEFAULT_SEO_CONFIG, ...(data.seo || {}) },
    community: { ...DEFAULT_COMMUNITY_CONFIG, ...(data.community || {}) },
    leveling: sanitizeLevelingConfig(data.leveling),
    publisher: mergePublisherConfig(data.publisher),
    qr,
  };
}

export async function fetchMySubmissions(token: string): Promise<DzikirSubmission[]> {
  if (!token) return [];
  try {
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/submissions/mine`,
      {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
      8000
    );
    const data = await parseJsonSafe<{ ok?: boolean; submissions?: DzikirSubmission[] }>(res);
    return Array.isArray(data?.submissions) ? data.submissions : [];
  } catch {
    return [];
  }
}

export async function submitCommunityDzikir(
  token: string,
  item: {
    sourceItemId: string;
    sourceOwnerId?: string;
    kind: 'doa' | 'dzikir';
    category?: string;
    title: string;
    arab: string;
    latin: string;
    arti: string;
    target: number;
  }
): Promise<DzikirSubmission> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/submissions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(item),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean; error?: string; submission?: DzikirSubmission }>(res);
  if (!res.ok || data?.ok === false || !data?.submission) {
    throw new Error(data?.error || `HTTP_${res.status}`);
  }
  return data.submission;
}

export async function fetchPublicSharedDzikir(
  kind?: 'doa' | 'dzikir',
  token?: string | null
): Promise<DzikirItem[]> {
  try {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/dzikir/shared${qs}`,
      { headers },
      8000
    );
    if (!res.ok) return [];
    const data = await parseJsonSafe<{ ok?: boolean; items?: DzikirItem[] }>(res);
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchUserSharedDzikir(
  token: string,
  userId: string
): Promise<{ items: DzikirItem[]; hiddenByPrivacy: boolean }> {
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/dzikir/shared?userId=${encodeURIComponent(userId)}`,
      { headers },
      8000
    );
    if (!res.ok) return { items: [], hiddenByPrivacy: false };
    const data = await parseJsonSafe<{
      ok?: boolean;
      items?: DzikirItem[];
      hiddenByPrivacy?: boolean;
    }>(res);
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      hiddenByPrivacy: Boolean(data?.hiddenByPrivacy),
    };
  } catch {
    return { items: [], hiddenByPrivacy: false };
  }
}

export async function deleteMySubmission(token: string, submissionId: string): Promise<boolean> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/submissions/delete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: submissionId }),
    },
    10000
  );
  await parseJsonSafe(res);
  return true;
}

export async function requestDeleteSubmission(
  token: string,
  submissionId: string,
  reason: string
): Promise<DzikirSubmission> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/submissions/request-delete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: submissionId, reason }),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean; submission?: DzikirSubmission }>(res);
  if (!data?.submission) throw new Error('REQUEST_DELETE_FAILED');
  return data.submission;
}

export async function cancelDeleteRequestSubmission(
  token: string,
  submissionId: string
): Promise<DzikirSubmission> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/submissions/cancel-delete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: submissionId }),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean; submission?: DzikirSubmission }>(res);
  if (!data?.submission) throw new Error('CANCEL_DELETE_FAILED');
  return data.submission;
}

export async function reviewAdminSubmission(
  token: string,
  payload: {
    id: string;
    action: 'approve' | 'reject' | 'approve_delete' | 'reject_delete';
    adminNote?: string;
    override?: {
      title?: string;
      category?: string;
      kind?: 'doa' | 'dzikir';
      arab?: string;
      latin?: string;
      arti?: string;
      target?: number;
    };
  }
): Promise<{ submissions: DzikirSubmission[]; config: AppConfig }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/submissions/review`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    10000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{
    ok?: boolean;
    submissions?: DzikirSubmission[];
    announcement?: AppAnnouncement;
    changelog?: AppChangelog;
    doaList?: AppDoaItem[];
    support?: AppSupportConfig;
    memorial?: AppMemorialConfig;
    menuOrder?: AppMenuItemConfig[];
    seo?: AppSeoConfig;
  }>(res);
  if (!data || data.ok === false) throw new Error('REVIEW_FAILED');
  return {
    submissions: Array.isArray(data.submissions) ? data.submissions : [],
    config: {
      announcement: data.announcement as AppAnnouncement,
      changelog: data.changelog as AppChangelog,
      doaList: Array.isArray(data.doaList) ? data.doaList : [],
      support: data.support as AppSupportConfig,
      memorial: data.memorial as AppMemorialConfig,
      menuOrder: Array.isArray(data.menuOrder) ? data.menuOrder : [],
      seo: { ...DEFAULT_SEO_CONFIG, ...(data.seo || {}) },
    },
  };
}

export const EMPTY_SOCIAL_STATS: SocialItemStats = {
  likeCount: 0,
  commentCount: 0,
  shareCount: 0,
  likedByMe: false,
};

let activeShareAttribution: { id: string; name: string } | null = null;

export function setActiveShareAttribution(user: { id?: string; name?: string } | null): void {
  const id = String(user?.id || '').trim();
  const name = String(user?.name || '').trim().slice(0, 60);
  activeShareAttribution = id && name ? { id, name } : null;
}

export function getActiveShareAttribution(): { id: string; name: string } | null {
  return activeShareAttribution;
}

export function appendShareAttribution(urlStr: string, options?: { skipIfUserParamMatches?: boolean }): string {
  const raw = String(urlStr || '').trim();
  if (!raw || !activeShareAttribution) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return raw;
    if (options?.skipIfUserParamMatches && parsed.searchParams.get('user') === activeShareAttribution.id) {
      return parsed.toString();
    }
    if (!parsed.searchParams.get('ref')) {
      parsed.searchParams.set('ref', activeShareAttribution.id);
    }
    if (!parsed.searchParams.get('by') && activeShareAttribution.name) {
      parsed.searchParams.set('by', activeShareAttribution.name);
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}

export function buildSocialShareUrl(kind: 'doa' | 'dzikir', itemId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + '/');
  url.searchParams.set('tab', kind);
  url.searchParams.set('item', itemId);
  return appendShareAttribution(url.toString());
}

export async function fetchSocialSummary(
  token?: string | null
): Promise<Record<string, SocialItemStats>> {
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/social/summary`,
      { headers },
      8000
    );
    if (!res.ok) return {};
    const data = (await res.json()) as {
      ok?: boolean;
      stats?: Record<string, SocialItemStats>;
    };
    return data?.stats && typeof data.stats === 'object' ? data.stats : {};
  } catch {
    return {};
  }
}

export async function fetchSocialItem(
  itemId: string,
  token?: string | null
): Promise<{ stats: SocialItemStats; comments: SocialComment[]; commentsEnabled: boolean }> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/social/item?itemId=${encodeURIComponent(itemId)}`,
    { headers },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    stats?: SocialItemStats;
    comments?: SocialComment[];
    commentsEnabled?: boolean;
  }>(res);
  return {
    stats: data?.stats || { ...EMPTY_SOCIAL_STATS },
    comments: Array.isArray(data?.comments) ? data.comments : [],
    commentsEnabled: data?.commentsEnabled !== false,
  };
}

export async function toggleCommentLike(
  token: string,
  commentId: string
): Promise<{ commentId: string; liked: boolean; likeCount: number }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/social/comments/like`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ commentId }),
    },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    commentId?: string;
    liked?: boolean;
    likeCount?: number;
  }>(res);
  const liked = Boolean(data?.liked);
  if (liked) emitQuestActivity('like', 1);
  return {
    commentId: String(data?.commentId || commentId),
    liked,
    likeCount: Number(data?.likeCount || 0),
  };
}

export async function toggleSocialLike(
  token: string,
  itemId: string
): Promise<{ liked: boolean; stats: SocialItemStats }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/social/like`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ itemId }),
    },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    liked?: boolean;
    stats?: SocialItemStats;
  }>(res);
  const liked = Boolean(data?.liked);
  if (liked) emitQuestActivity('like', 1);
  return {
    liked,
    stats: data?.stats || { ...EMPTY_SOCIAL_STATS },
  };
}

export async function incrementSocialShare(
  itemId: string,
  token?: string | null
): Promise<SocialItemStats | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchWithTimeout(
      `${CLOUDFLARE_API_BASE}/api/social/share`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ itemId }),
      },
      6000
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; stats?: SocialItemStats };
    emitQuestActivity('share', 1, { itemId });
    return data?.stats || null;
  } catch {
    return null;
  }
}

export async function postSocialComment(
  token: string,
  payload: {
    itemId: string;
    itemKind: 'doa' | 'dzikir' | 'post';
    content: string;
    parentId?: string;
  }
): Promise<{ comment: SocialComment; stats: SocialItemStats }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/social/comments`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    comment?: SocialComment;
    stats?: SocialItemStats;
  }>(res);
  if (!data?.comment) throw new Error('COMMENT_FAILED');
  emitQuestActivity('comment', 1);
  return {
    comment: data.comment,
    stats: data.stats || { ...EMPTY_SOCIAL_STATS },
  };
}

export async function deleteSocialComment(
  token: string,
  commentId: string
): Promise<{ deletedIds: string[]; stats: SocialItemStats }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/social/comments/delete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ commentId }),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    deletedIds?: string[];
    stats?: SocialItemStats;
  }>(res);
  return {
    deletedIds: Array.isArray(data?.deletedIds) ? data.deletedIds : [commentId],
    stats: data?.stats || { ...EMPTY_SOCIAL_STATS },
  };
}

export async function reportSocialComment(
  token: string,
  commentId: string,
  reason: string
): Promise<boolean> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/social/comments/report`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ commentId, reason }),
    },
    10000
  );
  await parseJsonSafe(res);
  return true;
}

export async function fetchAdminCommentReports(token: string): Promise<CommentReport[]> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/comment-reports`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    10000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{ ok?: boolean; reports?: CommentReport[] }>(res);
  return Array.isArray(data?.reports) ? data.reports : [];
}

export async function resolveAdminCommentReport(
  token: string,
  reportId: string,
  action: 'delete_comment' | 'dismiss' | 'resolve'
): Promise<CommentReport[]> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/comment-reports/resolve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reportId, action }),
    },
    10000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{ ok?: boolean; reports?: CommentReport[] }>(res);
  return Array.isArray(data?.reports) ? data.reports : [];
}

export interface SocialStreamHandlers {
  onStatus?: (connected: boolean) => void;
  onCommentCreated?: (payload: {
    itemId: string;
    comment: SocialComment;
    stats: SocialItemStats;
  }) => void;
  onCommentDeleted?: (payload: {
    itemId: string;
    deletedIds: string[];
    stats: SocialItemStats;
  }) => void;
  onCommentLiked?: (payload: {
    itemId: string;
    commentId: string;
    likeCount: number;
  }) => void;
  onStatsUpdated?: (payload: { itemId: string; stats: SocialItemStats }) => void;
  onSyncItem?: (payload: {
    itemId: string;
    stats: SocialItemStats;
    comments: SocialComment[];
  }) => void;
  onSyncSummary?: (payload: { stats: Record<string, SocialItemStats> }) => void;
}

export function subscribeSocialStream(
  itemId: string,
  handlers: SocialStreamHandlers
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }
  const url = `${CLOUDFLARE_API_BASE}/api/social/stream?itemId=${encodeURIComponent(itemId || '*')}`;
  const es = new EventSource(url);

  const safeParse = <T,>(ev: Event): T | null => {
    try {
      const msg = ev as MessageEvent<string>;
      return msg.data ? (JSON.parse(msg.data) as T) : null;
    } catch {
      return null;
    }
  };

  es.addEventListener('ready', () => handlers.onStatus?.(true));
  es.onopen = () => handlers.onStatus?.(true);
  es.onerror = () => handlers.onStatus?.(false);

  es.addEventListener('comment:created', (ev) => {
    const data = safeParse<{ itemId: string; comment: SocialComment; stats: SocialItemStats }>(ev);
    if (data?.comment) handlers.onCommentCreated?.(data);
  });
  es.addEventListener('comment:deleted', (ev) => {
    const data = safeParse<{ itemId: string; deletedIds: string[]; stats: SocialItemStats }>(ev);
    if (data?.deletedIds) handlers.onCommentDeleted?.(data);
  });
  es.addEventListener('comment:liked', (ev) => {
    const data = safeParse<{ itemId: string; commentId: string; likeCount: number }>(ev);
    if (data?.commentId) handlers.onCommentLiked?.(data);
  });
  es.addEventListener('stats:updated', (ev) => {
    const data = safeParse<{ itemId: string; stats: SocialItemStats }>(ev);
    if (data?.itemId && data?.stats) handlers.onStatsUpdated?.(data);
  });
  es.addEventListener('sync:item', (ev) => {
    const data = safeParse<{
      itemId: string;
      stats: SocialItemStats;
      comments: SocialComment[];
    }>(ev);
    if (data?.itemId && data?.stats) handlers.onSyncItem?.(data);
  });
  es.addEventListener('sync:summary', (ev) => {
    const data = safeParse<{ stats: Record<string, SocialItemStats> }>(ev);
    if (data?.stats) handlers.onSyncSummary?.(data);
  });

  return () => {
    handlers.onStatus?.(false);
    es.close();
  };
}

// Profile, Directory & Reporting
export async function fetchMyProfile(
  token: string
): Promise<{ user: CloudUser; unread: { unreadDm: number; unreadNotif: number } } | null> {
  if (!token) return null;
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/profile/me`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    user?: CloudUser;
    unread?: { unreadDm: number; unreadNotif: number };
  }>(res);
  if (!data?.user) return null;
  return {
    user: data.user,
    unread: data.unread || { unreadDm: 0, unreadNotif: 0 },
  };
}

export async function updateMyProfile(
  token: string,
  payload: { name?: string; picture?: string; coverPicture?: string }
): Promise<CloudUser> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/profile/update`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    12000
  );
  const data = await parseJsonSafe<{ ok?: boolean; user?: CloudUser }>(res);
  if (!data?.user) throw new Error('PROFILE_UPDATE_FAILED');
  return data.user;
}

export async function searchUsersDirectory(
  token: string,
  query: string
): Promise<PublicUserProfile[]> {
  if (!token) return [];
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/search?q=${encodeURIComponent(query.trim())}`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{ ok?: boolean; users?: PublicUserProfile[] }>(res);
  return Array.isArray(data?.users) ? data.users : [];
}

export async function reportUserProfile(
  token: string,
  userId: string,
  reason: string
): Promise<boolean> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/report`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId, reason }),
    },
    10000
  );
  await parseJsonSafe(res);
  return true;
}

// Visited Profile Stats, User Blocks & Friendships
export function buildUserProfileUrl(userId: string, postId?: string): string {
  const base =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://lentera-ayat.vercel.app/';
  try {
    const url = new URL(base);
    url.searchParams.set('tab', 'profile');
    url.searchParams.set('user', userId);
    if (postId) url.searchParams.set('post', postId);
    return appendShareAttribution(url.toString(), { skipIfUserParamMatches: true });
  } catch {
    const postQs = postId ? `&post=${encodeURIComponent(postId)}` : '';
    return appendShareAttribution(
      `${base}?tab=profile&user=${encodeURIComponent(userId)}${postQs}`,
      { skipIfUserParamMatches: true }
    );
  }
}

export async function fetchUserProfilePosts(
  token: string,
  userId?: string
): Promise<{ posts: import('../types').ProfilePost[]; hiddenByPrivacy: boolean }> {
  if (!token) return { posts: [], hiddenByPrivacy: false };
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/posts${qs}`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    posts?: import('../types').ProfilePost[];
    hiddenByPrivacy?: boolean;
  }>(res);
  return {
    posts: Array.isArray(data?.posts) ? data.posts : [],
    hiddenByPrivacy: Boolean(data?.hiddenByPrivacy),
  };
}

export async function createProfilePost(
  token: string,
  payload: import('../types').ShareToProfilePayload & { caption?: string }
): Promise<import('../types').ProfilePost> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/posts`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    detail?: string;
    post?: import('../types').ProfilePost;
  }>(res);
  if (!res.ok || data?.ok === false || !data?.post) {
    throw new Error(data?.detail || data?.error || 'POST_CREATE_FAILED');
  }
  emitQuestActivity('share', 1, {
    kind: payload.itemKind,
    itemId: payload.itemId || undefined,
    surahNo: payload.surahNo || undefined,
    ayatNo: payload.ayatNo || undefined,
  });
  return data.post;
}

export async function deleteProfilePost(token: string, postId: string): Promise<boolean> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/posts/delete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: postId }),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean }>(res);
  if (!res.ok || data?.ok === false) throw new Error('POST_DELETE_FAILED');
  return true;
}

export async function fetchUserProfileDetail(
  token: string,
  userId?: string
): Promise<UserProfileDetail> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/profile${qs}`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    10000
  );
  const data = await parseJsonSafe<UserProfileDetail & { ok?: boolean }>(res);
  if (!data?.profile || !data?.relationship) {
    throw new Error('PROFILE_LOAD_FAILED');
  }
  return {
    profile: data.profile,
    stats: data.stats ?? null,
    relationship: data.relationship,
  };
}

export async function fetchBlockedUsers(token: string): Promise<BlockedUserItem[]> {
  if (!token) return [];
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/blocked`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{ ok?: boolean; blocked?: BlockedUserItem[] }>(res);
  return Array.isArray(data?.blocked) ? data.blocked : [];
}

export async function setUserBlockStatus(
  token: string,
  userId: string,
  action: 'block' | 'unblock'
): Promise<{ blockedByMe: boolean }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/block`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId, action }),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean; blockedByMe?: boolean }>(res);
  return { blockedByMe: Boolean(data?.blockedByMe) };
}

export async function fetchFriendsOverview(token: string): Promise<FriendsOverview> {
  if (!token) {
    return {
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      counts: { friends: 0, incoming: 0, outgoing: 0 },
    };
  }
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/friends`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<Partial<FriendsOverview> & { ok?: boolean }>(res);
  const friends = Array.isArray(data?.friends) ? data.friends : [];
  const incomingRequests = Array.isArray(data?.incomingRequests) ? data.incomingRequests : [];
  const outgoingRequests = Array.isArray(data?.outgoingRequests) ? data.outgoingRequests : [];
  return {
    friends,
    incomingRequests,
    outgoingRequests,
    counts: data?.counts || {
      friends: friends.length,
      incoming: incomingRequests.length,
      outgoing: outgoingRequests.length,
    },
    settings: data?.settings || {
      allowFriendRequests: true,
      statsVisibility: 'public',
    },
  };
}

export async function updateFriendsSettings(
  token: string,
  settings: Partial<import('../types').UserSocialSettings>
): Promise<import('../types').UserSocialSettings> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/friends/settings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(settings),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    detail?: string;
    settings?: import('../types').UserSocialSettings;
  }>(res);
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.detail || data?.error || 'SETTINGS_UPDATE_FAILED');
  }
  return (
    data?.settings || {
      allowFriendRequests: settings.allowFriendRequests ?? true,
      statsVisibility: settings.statsVisibility ?? 'public',
      avatarVisibility: settings.avatarVisibility ?? 'public',
      coverVisibility: settings.coverVisibility ?? 'public',
      albumVisibility: settings.albumVisibility ?? 'public',
    }
  );
}

export async function fetchUserPhotos(
  token: string,
  userId?: string
): Promise<{
  photos: import('../types').ProfilePhoto[];
  hiddenByPrivacy: boolean;
  albumVisibility?: import('../types').MediaVisibility;
}> {
  if (!token) return { photos: [], hiddenByPrivacy: false };
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/photos${qs}`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    photos?: import('../types').ProfilePhoto[];
    hiddenByPrivacy?: boolean;
    albumVisibility?: import('../types').MediaVisibility;
  }>(res);
  return {
    photos: Array.isArray(data?.photos) ? data.photos : [],
    hiddenByPrivacy: Boolean(data?.hiddenByPrivacy),
    albumVisibility: data?.albumVisibility,
  };
}

export async function addUserPhoto(
  token: string,
  payload: {
    kind: import('../types').ProfilePhotoKind;
    url: string;
    visibility: import('../types').MediaVisibility;
    setActive?: boolean;
  }
): Promise<import('../types').ProfilePhoto> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/photos`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    12000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    detail?: string;
    photo?: import('../types').ProfilePhoto;
  }>(res);
  if (!res.ok || data?.ok === false || !data?.photo) {
    throw new Error(data?.detail || data?.error || 'PHOTO_UPLOAD_FAILED');
  }
  return data.photo;
}

export async function updateUserPhotoPrivacy(
  token: string,
  id: string,
  visibility: import('../types').MediaVisibility
): Promise<import('../types').ProfilePhoto> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/photos/privacy`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, visibility }),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    photo?: import('../types').ProfilePhoto;
  }>(res);
  if (!res.ok || data?.ok === false || !data?.photo) {
    throw new Error(data?.error || 'PHOTO_PRIVACY_FAILED');
  }
  return data.photo;
}

export async function deleteUserPhoto(
  token: string,
  id: string
): Promise<{ clearedActive: 'avatar' | 'cover' | null }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/users/photos/delete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    clearedActive?: 'avatar' | 'cover' | null;
  }>(res);
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'PHOTO_DELETE_FAILED');
  }
  return { clearedActive: data?.clearedActive ?? null };
}

export async function sendFriendRequest(
  token: string,
  userId: string
): Promise<{ friendStatus: FriendStatus }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/friends/request`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId }),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    detail?: string;
    friendStatus?: FriendStatus;
  }>(res);
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.detail || data?.error || 'FRIEND_REQUEST_FAILED');
  }
  return { friendStatus: data?.friendStatus || 'outgoing_pending' };
}

export async function respondFriendRequest(
  token: string,
  userId: string,
  action: 'accept' | 'decline' | 'cancel' | 'remove'
): Promise<{ friendStatus: FriendStatus }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/friends/respond`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId, action }),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean; friendStatus?: FriendStatus }>(res);
  return { friendStatus: data?.friendStatus || 'none' };
}

// Direct Messages
export async function fetchConversations(token: string): Promise<{
  conversations: ConversationSummary[];
  dmEnabled: boolean;
  chatAutoDeleteDefault: ChatAutoDeleteOption;
  unreadDm: number;
  unreadNotif: number;
}> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/dm/conversations`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    conversations?: ConversationSummary[];
    dmEnabled?: boolean;
    chatAutoDeleteDefault?: ChatAutoDeleteOption;
    unreadDm?: number;
    unreadNotif?: number;
  }>(res);
  return {
    conversations: Array.isArray(data?.conversations) ? data.conversations : [],
    dmEnabled: data?.dmEnabled !== false,
    chatAutoDeleteDefault: data?.chatAutoDeleteDefault || 'off',
    unreadDm: Number(data?.unreadDm || 0),
    unreadNotif: Number(data?.unreadNotif || 0),
  };
}

export async function fetchDirectMessages(
  token: string,
  peerId: string
): Promise<{
  peer: PublicUserProfile | null;
  messages: DirectMessage[];
  dmEnabled: boolean;
  autoDelete: 'default' | ChatAutoDeleteOption;
  chatAutoDeleteDefault: ChatAutoDeleteOption;
  unreadDm: number;
  unreadNotif: number;
}> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/dm/messages?peerId=${encodeURIComponent(peerId)}`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    peer?: PublicUserProfile | null;
    messages?: DirectMessage[];
    dmEnabled?: boolean;
    autoDelete?: 'default' | ChatAutoDeleteOption;
    chatAutoDeleteDefault?: ChatAutoDeleteOption;
    unreadDm?: number;
    unreadNotif?: number;
  }>(res);
  return {
    peer: data?.peer || null,
    messages: Array.isArray(data?.messages) ? data.messages : [],
    dmEnabled: data?.dmEnabled !== false,
    autoDelete: data?.autoDelete || 'default',
    chatAutoDeleteDefault: data?.chatAutoDeleteDefault || 'off',
    unreadDm: Number(data?.unreadDm || 0),
    unreadNotif: Number(data?.unreadNotif || 0),
  };
}

export async function updateConversationAutoDelete(
  token: string,
  peerId: string,
  autoDelete: 'default' | ChatAutoDeleteOption
): Promise<{
  autoDelete: 'default' | ChatAutoDeleteOption;
  effective: ChatAutoDeleteOption;
  chatAutoDeleteDefault: ChatAutoDeleteOption;
}> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/dm/settings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ peerId, autoDelete }),
    },
    10000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    autoDelete?: 'default' | ChatAutoDeleteOption;
    effective?: ChatAutoDeleteOption;
    chatAutoDeleteDefault?: ChatAutoDeleteOption;
  }>(res);
  return {
    autoDelete: data?.autoDelete || autoDelete,
    effective: data?.effective || 'off',
    chatAutoDeleteDefault: data?.chatAutoDeleteDefault || 'off',
  };
}

export async function clearAllAdminChats(token: string): Promise<{ deletedCount: number }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/dm/clear-all`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    },
    15000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{ ok?: boolean; deletedCount?: number }>(res);
  return { deletedCount: Number(data?.deletedCount || 0) };
}

export async function sendDirectMessage(
  token: string,
  recipientId: string,
  content: string
): Promise<DirectMessage> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/dm/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ recipientId, content }),
    },
    10000
  );
  const data = await parseJsonSafe<{ ok?: boolean; message?: DirectMessage }>(res);
  if (!data?.message) throw new Error('SEND_DM_FAILED');
  return data.message;
}

// Notifications
export async function fetchNotifications(token: string): Promise<{
  notifications: AppNotification[];
  unreadDm: number;
  unreadNotif: number;
}> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/notifications`,
    { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
    8000
  );
  const data = await parseJsonSafe<{
    ok?: boolean;
    notifications?: AppNotification[];
    unreadDm?: number;
    unreadNotif?: number;
  }>(res);
  return {
    notifications: Array.isArray(data?.notifications) ? data.notifications : [],
    unreadDm: Number(data?.unreadDm || 0),
    unreadNotif: Number(data?.unreadNotif || 0),
  };
}

export async function markNotificationsRead(
  token: string,
  id: string | 'all' = 'all'
): Promise<{ unreadDm: number; unreadNotif: number }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/notifications/read`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    },
    8000
  );
  const data = await parseJsonSafe<{ unreadDm?: number; unreadNotif?: number }>(res);
  return {
    unreadDm: Number(data?.unreadDm || 0),
    unreadNotif: Number(data?.unreadNotif || 0),
  };
}

// Admin Moderation & User Management
export async function renameAdminUser(
  token: string,
  payload: { userId: string; name?: string; resetPicture?: boolean }
): Promise<{ id: string; name: string; picture: string }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/users/rename`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    10000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{ ok?: boolean; user?: { id: string; name: string; picture: string } }>(res);
  if (!data?.user) throw new Error('RENAME_FAILED');
  return data.user;
}

export async function moderateAdminUser(
  token: string,
  payload: {
    userId: string;
    target: 'comment' | 'dm' | 'both';
    duration: 'unblock' | '1h' | '1d' | '7d' | '30d' | 'permanent';
    reason?: string;
  }
): Promise<{ userId: string; commentBanUntil: number; dmBanUntil: number; banReason: string }> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/users/moderate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    10000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{
    ok?: boolean;
    moderation?: { userId: string; commentBanUntil: number; dmBanUntil: number; banReason: string };
  }>(res);
  if (!data?.moderation) throw new Error('MODERATE_FAILED');
  return data.moderation;
}

export async function resolveAdminProfileReport(
  token: string,
  reportId: string,
  action: 'resolve' | 'dismiss'
): Promise<ProfileReport[]> {
  if (!token) throw new Error('TOKEN_EXPIRED');
  const res = await fetchWithTimeout(
    `${CLOUDFLARE_API_BASE}/api/admin/profile-reports/resolve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reportId, action }),
    },
    10000
  );
  if (res.status === 403) throw new Error('FORBIDDEN');
  const data = await parseJsonSafe<{ ok?: boolean; reports?: ProfileReport[] }>(res);
  return Array.isArray(data?.reports) ? data.reports : [];
}

export interface UserStreamHandlers {
  onUnread?: (counts: { unreadDm: number; unreadNotif: number }) => void;
  onNotification?: (payload: {
    notification: AppNotification;
    unreadDm: number;
    unreadNotif: number;
  }) => void;
  onDirectMessage?: (payload: {
    message: DirectMessage;
    peerId: string;
    unreadDm: number;
    unreadNotif: number;
  }) => void;
  onDmCleared?: (counts: { unreadDm: number; unreadNotif: number }) => void;
  onDmSettings?: (payload: {
    peerId: string;
    autoDelete: 'default' | ChatAutoDeleteOption;
    effective: ChatAutoDeleteOption;
  }) => void;
}

/**
 * Opens a private real-time stream using a short-lived opaque ticket (Express preview),
 * with automatic fallback polling (for stateless Cloudflare Workers).
 */
export function subscribeUserStream(
  token: string,
  handlers: UserStreamHandlers
): () => void {
  if (typeof window === 'undefined' || !token) return () => {};
  let disposed = false;
  let es: EventSource | null = null;
  let pollTimer: number | null = null;

  const startPollingFallback = () => {
    if (disposed || pollTimer !== null) return;
    pollTimer = window.setInterval(() => {
      if (disposed) return;
      fetchNotifications(token)
        .then((res) => {
          handlers.onUnread?.({ unreadDm: res.unreadDm, unreadNotif: res.unreadNotif });
        })
        .catch(() => {});
    }, 6000);
  };

  const connectSse = async () => {
    if (disposed || typeof EventSource === 'undefined') {
      startPollingFallback();
      return;
    }
    try {
      const res = await fetchWithTimeout(
        `${CLOUDFLARE_API_BASE}/api/user/stream-ticket`,
        {
          method: 'POST',
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        },
        6000
      );
      if (!res.ok || disposed) {
        startPollingFallback();
        return;
      }
      const data = (await res.json()) as { ticket?: string };
      if (!data?.ticket || disposed) {
        startPollingFallback();
        return;
      }
      es = new EventSource(
        `${CLOUDFLARE_API_BASE}/api/user/stream?ticket=${encodeURIComponent(data.ticket)}`
      );
      const safeParse = <T,>(ev: Event): T | null => {
        try {
          const msg = ev as MessageEvent<string>;
          return msg.data ? (JSON.parse(msg.data) as T) : null;
        } catch {
          return null;
        }
      };
      es.addEventListener('ready', (ev) => {
        const d = safeParse<{ unreadDm?: number; unreadNotif?: number }>(ev);
        if (d) handlers.onUnread?.({ unreadDm: Number(d.unreadDm || 0), unreadNotif: Number(d.unreadNotif || 0) });
      });
      es.addEventListener('unread:updated', (ev) => {
        const d = safeParse<{ unreadDm?: number; unreadNotif?: number }>(ev);
        if (d) handlers.onUnread?.({ unreadDm: Number(d.unreadDm || 0), unreadNotif: Number(d.unreadNotif || 0) });
      });
      es.addEventListener('notification:new', (ev) => {
        const d = safeParse<{
          notification: AppNotification;
          unreadDm: number;
          unreadNotif: number;
        }>(ev);
        if (d?.notification) handlers.onNotification?.(d);
      });
      es.addEventListener('dm:new', (ev) => {
        const d = safeParse<{
          message: DirectMessage;
          peerId: string;
          unreadDm: number;
          unreadNotif: number;
        }>(ev);
        if (d?.message) handlers.onDirectMessage?.(d);
      });
      es.addEventListener('dm:cleared', (ev) => {
        const d = safeParse<{ unreadDm?: number; unreadNotif?: number }>(ev);
        handlers.onDmCleared?.({
          unreadDm: Number(d?.unreadDm || 0),
          unreadNotif: Number(d?.unreadNotif || 0),
        });
      });
      es.addEventListener('dm:settings', (ev) => {
        const d = safeParse<{
          peerId: string;
          autoDelete: 'default' | ChatAutoDeleteOption;
          effective: ChatAutoDeleteOption;
        }>(ev);
        if (d?.peerId) handlers.onDmSettings?.(d);
      });
      es.onerror = () => {
        es?.close();
        es = null;
        startPollingFallback();
      };
    } catch {
      startPollingFallback();
    }
  };

  connectSse();

  return () => {
    disposed = true;
    es?.close();
    if (pollTimer !== null) window.clearInterval(pollTimer);
  };
}


