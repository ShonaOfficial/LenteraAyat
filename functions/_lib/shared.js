export const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
export const DEFAULT_GOOGLE_CLIENT_ID =
  '938183458027-m5ne4u5m711igcd791mukbbmgmg132ij.apps.googleusercontent.com';

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept',
};

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(value) {
  const data = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (!idToken || typeof idToken !== 'string' || idToken.split('.').length !== 3) {
    return null;
  }
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const info = await res.json();
  if (!info || !info.sub || !info.email) return null;

  const clientId = String(expectedClientId || DEFAULT_GOOGLE_CLIENT_ID).trim();
  if (clientId && info.aud !== clientId) return null;

  const iss = String(info.iss || '');
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    return null;
  }

  const verified = info.email_verified === true || info.email_verified === 'true';
  if (!verified) return null;

  const exp = Number(info.exp || 0);
  if (!exp || exp * 1000 < Date.now()) return null;

  return {
    sub: String(info.sub),
    email: String(info.email).toLowerCase(),
    name: String(info.name || info.email).slice(0, 120),
    picture: String(info.picture || '').slice(0, 500),
  };
}

export async function createSession(db, userId) {
  const rawBytes = new Uint8Array(32);
  crypto.getRandomValues(rawBytes);
  const sessionToken = bytesToHex(rawBytes);
  const tokenHash = await sha256Hex(sessionToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  await db
    .prepare(
      'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
    )
    .bind(tokenHash, userId, expiresAt, now)
    .run();

  return { sessionToken, expiresAt };
}

export async function requireSession(request, db) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token || token.length < 16) return null;

  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.token_hash, s.user_id, s.expires_at, u.email, u.name, u.picture
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();

  if (!row || Number(row.expires_at) < Date.now()) {
    return null;
  }
  return row;
}

export async function readGlobalStats(db) {
  const stats = await db
    .prepare('SELECT total_dzikir, total_murotal_seconds FROM global_stats WHERE id = 1')
    .first();
  const usersRow = await db.prepare('SELECT COUNT(*) AS cnt FROM users').first();
  return {
    totalDzikir: Number(stats?.total_dzikir || 0),
    totalMurotalSeconds: Number(stats?.total_murotal_seconds || 0),
    totalUsers: Number(usersRow?.cnt || 0),
  };
}

export function missingDbResponse() {
  return jsonResponse(
    {
      ok: false,
      error: 'DB_NOT_BOUND',
      detail: 'D1 binding DB belum dihubungkan di Cloudflare Pages.',
    },
    503
  );
}
