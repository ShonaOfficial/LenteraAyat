import { CLOUDFLARE_WORKER_URL } from '../data/constants';
import type { CloudUser, DzikirItem, GlobalStats } from '../types';
import { fetchWithTimeout } from './helpers';

export function isWorkerConfigured(): boolean {
  return (
    Boolean(CLOUDFLARE_WORKER_URL) &&
    !CLOUDFLARE_WORKER_URL.includes('akun-anda.workers.dev')
  );
}

export interface WorkerSyncPayload {
  dzikir?: DzikirItem[];
  tasbih?: {
    lifetimeTotal?: number;
    countsMap?: Record<string, number>;
    targetsMap?: Record<string, number>;
    updatedAt?: number;
  };
  murotal?: {
    totalSeconds?: number;
    dailySec?: Record<string, number>;
    updatedAt?: number;
  };
  globalStats?: Partial<GlobalStats>;
}

export async function authenticateWithWorker(
  idToken: string
): Promise<{ user: CloudUser; token: string } | null> {
  if (!isWorkerConfigured()) return null;
  const res = await fetchWithTimeout(`${CLOUDFLARE_WORKER_URL}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: idToken }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    user?: CloudUser;
    token?: string;
    sessionToken?: string;
  };
  if (data.user) {
    return {
      user: data.user,
      token: data.sessionToken || data.token || idToken,
    };
  }
  return null;
}

export async function fetchWorkerGlobalStats(): Promise<GlobalStats | null> {
  if (!isWorkerConfigured()) return null;
  try {
    const res = await fetchWithTimeout(`${CLOUDFLARE_WORKER_URL}/api/stats`, {}, 8000);
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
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
  try {
    const res = await fetchWithTimeout(`${CLOUDFLARE_WORKER_URL}/api/sync`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as WorkerSyncPayload;
  } catch {
    return null;
  }
}

export async function pushWorkerProgress(
  token: string,
  payload: {
    dzikirDelta?: number;
    murotalDeltaSeconds?: number;
    lifetimeTotal?: number;
    murotalTotalSeconds?: number;
    countsMap?: Record<string, number>;
    targetsMap?: Record<string, number>;
  }
): Promise<boolean> {
  if (!isWorkerConfigured() || !token) return false;
  try {
    const res = await fetchWithTimeout(`${CLOUDFLARE_WORKER_URL}/api/progress`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncWorkerCustomDzikir(
  token: string,
  item: DzikirItem,
  action: 'upsert' | 'delete'
): Promise<boolean> {
  if (!isWorkerConfigured() || !token) return false;
  try {
    const res = await fetchWithTimeout(`${CLOUDFLARE_WORKER_URL}/api/dzikir`, {
      method: action === 'delete' ? 'DELETE' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(action === 'delete' ? { id: item.id } : item),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function logoutWorker(token: string): Promise<void> {
  if (!isWorkerConfigured() || !token) return;
  try {
    await fetchWithTimeout(
      `${CLOUDFLARE_WORKER_URL}/api/auth/logout`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      },
      5000
    );
  } catch {
    // Ignore logout errors
  }
}
