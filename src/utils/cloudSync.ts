import { CLOUDFLARE_API_BASE, DEFAULT_SEO_CONFIG } from '../data/constants';
import type {
  AdminOverviewData,
  AppAnnouncement,
  AppChangelog,
  AppConfig,
  AppDoaItem,
  AppMemorialConfig,
  AppMenuItemConfig,
  AppSeoConfig,
  AppSupportConfig,
  BookmarkItem,
  CloudUser,
  CommentReport,
  DzikirItem,
  DzikirSubmission,
  GlobalStats,
  LastRead,
  MurottalStats,
  SocialComment,
  SocialItemStats,
  TasbihState,
} from '../types';
import { fetchWithTimeout } from './helpers';

export function isWorkerConfigured(): boolean {
  return true;
}

export interface WorkerSyncPayload {
  ok?: boolean;
  isAdmin?: boolean;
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
): Promise<boolean> {
  if (!isWorkerConfigured() || !token) return false;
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
  await parseJsonSafe(res);
  return true;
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
    return {
      announcement: data.announcement,
      changelog: data.changelog,
      doaList: Array.isArray(data.doaList) ? data.doaList : [],
      support: data.support as AppSupportConfig,
      memorial: data.memorial as AppMemorialConfig,
      menuOrder: Array.isArray(data.menuOrder) ? data.menuOrder : [],
      seo: { ...DEFAULT_SEO_CONFIG, ...(data.seo || {}) },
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
    submissions: Array.isArray(data.submissions) ? data.submissions : [],
    commentReports: Array.isArray(data.commentReports) ? data.commentReports : [],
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
  return {
    announcement: data.announcement,
    changelog: data.changelog,
    doaList: Array.isArray(data.doaList) ? data.doaList : [],
    support: data.support,
    memorial: data.memorial,
    menuOrder: Array.isArray(data.menuOrder) ? data.menuOrder : [],
    seo: { ...DEFAULT_SEO_CONFIG, ...(data.seo || {}) },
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
  const data = await parseJsonSafe<{ ok?: boolean; submission?: DzikirSubmission }>(res);
  if (!data?.submission) throw new Error('SUBMIT_FAILED');
  return data.submission;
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

export function buildSocialShareUrl(kind: 'doa' | 'dzikir', itemId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + '/');
  url.searchParams.set('tab', kind);
  url.searchParams.set('item', itemId);
  return url.toString();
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
): Promise<{ stats: SocialItemStats; comments: SocialComment[] }> {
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
  }>(res);
  return {
    stats: data?.stats || { ...EMPTY_SOCIAL_STATS },
    comments: Array.isArray(data?.comments) ? data.comments : [],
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
  return {
    liked: Boolean(data?.liked),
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
    return data?.stats || null;
  } catch {
    return null;
  }
}

export async function postSocialComment(
  token: string,
  payload: {
    itemId: string;
    itemKind: 'doa' | 'dzikir';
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

