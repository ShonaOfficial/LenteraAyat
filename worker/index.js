// Unified Cloudflare Worker for Lentera Ayat
// - Serves /api/* backed by Cloudflare D1 (binding: DB) + Google Cloud Console OAuth (GOOGLE_CLIENT_ID)
// - Serves static frontend assets from ./dist via env.ASSETS

const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const DEFAULT_GOOGLE_CLIENT_ID =
  '938183458027-m5ne4u5m711igcd791mukbbmgmg132ij.apps.googleusercontent.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value) {
  const data = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function missingDbResponse() {
  return jsonResponse(
    {
      ok: false,
      error: 'DB_NOT_BOUND',
      detail: 'Database Cloudflare D1 dengan binding DB belum dihubungkan.',
    },
    503
  );
}

async function verifyGoogleIdToken(idToken, expectedClientId) {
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

async function createSession(db, userId) {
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

async function requireSession(request, db) {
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

async function readGlobalStats(db) {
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

let schemaInitialized = false;

async function ensureColumn(db, tableName, columnName, columnDefSql) {
  const info = await db.prepare(`PRAGMA table_info(${tableName})`).all();
  const cols = new Set((info?.results || []).map((r) => String(r.name || '')));
  if (!cols.has(columnName)) {
    await db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefSql}`).run();
  }
}

async function ensureSchema(db) {
  if (schemaInitialized) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      google_sub TEXT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      picture TEXT DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)`,
    `CREATE TABLE IF NOT EXISTS user_progress (
      user_id TEXT PRIMARY KEY,
      bookmarks_json TEXT NOT NULL DEFAULT '[]',
      last_read_json TEXT,
      tasbih_json TEXT,
      murotal_json TEXT,
      prefs_json TEXT,
      murotal_seconds INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS custom_dzikir (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      arab TEXT NOT NULL,
      latin TEXT NOT NULL DEFAULT '',
      arti TEXT NOT NULL DEFAULT '',
      target INTEGER NOT NULL DEFAULT 33,
      created_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS global_stats (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_dzikir INTEGER NOT NULL DEFAULT 0,
      total_murotal_seconds INTEGER NOT NULL DEFAULT 0
    )`,
  ];
  await db.batch(statements.map((sql) => db.prepare(sql)));

  // Auto-migrate older D1 tables that may be missing newer columns
  await ensureColumn(db, 'users', 'google_sub', 'TEXT');
  await ensureColumn(db, 'users', 'picture', "TEXT DEFAULT ''");
  await ensureColumn(db, 'users', 'created_at', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'users', 'updated_at', 'INTEGER NOT NULL DEFAULT 0');

  await ensureColumn(db, 'user_progress', 'bookmarks_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'user_progress', 'last_read_json', 'TEXT');
  await ensureColumn(db, 'user_progress', 'tasbih_json', 'TEXT');
  await ensureColumn(db, 'user_progress', 'murotal_json', 'TEXT');
  await ensureColumn(db, 'user_progress', 'prefs_json', 'TEXT');
  await ensureColumn(db, 'user_progress', 'murotal_seconds', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'user_progress', 'updated_at', 'INTEGER NOT NULL DEFAULT 0');

  await ensureColumn(db, 'custom_dzikir', 'latin', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'custom_dzikir', 'arti', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'custom_dzikir', 'target', 'INTEGER NOT NULL DEFAULT 33');
  await ensureColumn(db, 'custom_dzikir', 'created_at', 'INTEGER NOT NULL DEFAULT 0');

  await ensureColumn(db, 'global_stats', 'total_dzikir', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'global_stats', 'total_murotal_seconds', 'INTEGER NOT NULL DEFAULT 0');

  await db
    .prepare(
      'INSERT OR IGNORE INTO global_stats (id, total_dzikir, total_murotal_seconds) VALUES (1, 0, 0)'
    )
    .run();

  schemaInitialized = true;
}

async function handleApi(request, env, path) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!env?.DB) return missingDbResponse();
  await ensureSchema(env.DB);

  if (path === '/api/stats' && request.method === 'GET') {
    const stats = await readGlobalStats(env.DB);
    return jsonResponse({ ok: true, ...stats });
  }

  if (path === '/api/auth/google' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const idToken = String(body.idToken || body.credential || '').trim();
    if (!idToken) {
      return jsonResponse({ ok: false, error: 'MISSING_ID_TOKEN' }, 400);
    }

    const googleUser = await verifyGoogleIdToken(idToken, env.GOOGLE_CLIENT_ID);
    if (!googleUser) {
      return jsonResponse({ ok: false, error: 'INVALID_GOOGLE_TOKEN' }, 401);
    }

    const now = Date.now();
    let user = await env.DB.prepare(
      'SELECT id, email, name, picture FROM users WHERE google_sub = ? OR email = ? LIMIT 1'
    )
      .bind(googleUser.sub, googleUser.email)
      .first();

    if (user) {
      await env.DB.prepare(
        'UPDATE users SET google_sub = ?, email = ?, name = ?, picture = ?, updated_at = ? WHERE id = ?'
      )
        .bind(
          googleUser.sub,
          googleUser.email,
          googleUser.name,
          googleUser.picture,
          now,
          user.id
        )
        .run();
      user = {
        id: user.id,
        email: googleUser.email,
        name: googleUser.name,
        picture: googleUser.picture,
      };
    } else {
      const newId = crypto.randomUUID();
      await env.DB.prepare(
        'INSERT INTO users (id, google_sub, email, name, picture, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
        .bind(
          newId,
          googleUser.sub,
          googleUser.email,
          googleUser.name,
          googleUser.picture,
          now,
          now
        )
        .run();
      user = {
        id: newId,
        email: googleUser.email,
        name: googleUser.name,
        picture: googleUser.picture,
      };
    }

    const { sessionToken, expiresAt } = await createSession(env.DB, user.id);
    return jsonResponse({ ok: true, sessionToken, expiresAt, user });
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (session) {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
        .bind(session.token_hash)
        .run();
    }
    return jsonResponse({ ok: true });
  }

  if (path === '/api/sync' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse({ ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const row = await env.DB.prepare(
      'SELECT bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds FROM user_progress WHERE user_id = ?'
    )
      .bind(session.user_id)
      .first();

    const dzikirRes = await env.DB.prepare(
      'SELECT id, title, arab, latin, arti, target, created_at FROM custom_dzikir WHERE user_id = ? ORDER BY created_at DESC'
    )
      .bind(session.user_id)
      .all();

    const globalStats = await readGlobalStats(env.DB);
    return jsonResponse({
      ok: true,
      progress: {
        bookmarks: safeJsonParse(row?.bookmarks_json, []),
        lastRead: safeJsonParse(row?.last_read_json, null),
        tasbih: safeJsonParse(row?.tasbih_json, null),
        murotal: safeJsonParse(row?.murotal_json, null),
        prefs: safeJsonParse(row?.prefs_json, {}),
        murotalSeconds: Number(row?.murotal_seconds || 0),
      },
      customDzikir: (dzikirRes.results || []).map((r) => ({
        id: r.id,
        title: r.title,
        arab: r.arab,
        latin: r.latin,
        arti: r.arti,
        target: Number(r.target || 33),
        isCustom: true,
        createdAt: Number(r.created_at || 0),
      })),
      globalStats,
    });
  }

  if (path === '/api/progress' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse({ ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const body = await request.json().catch(() => ({}));
    const now = Date.now();
    const murotalSec = Math.max(0, Math.floor(Number(body.murotalSeconds || 0)));
    const deltaDzikir = Math.min(50000, Math.max(0, Math.floor(Number(body.deltaDzikir || 0))));
    const deltaMurotal = Math.min(
      86400,
      Math.max(0, Math.floor(Number(body.deltaMurotalSeconds || 0)))
    );

    await env.DB.prepare(
      `INSERT INTO user_progress (user_id, bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         bookmarks_json = excluded.bookmarks_json,
         last_read_json = excluded.last_read_json,
         tasbih_json = excluded.tasbih_json,
         murotal_json = excluded.murotal_json,
         prefs_json = excluded.prefs_json,
         murotal_seconds = excluded.murotal_seconds,
         updated_at = excluded.updated_at`
    )
      .bind(
        session.user_id,
        JSON.stringify(Array.isArray(body.bookmarks) ? body.bookmarks : []),
        body.lastRead ? JSON.stringify(body.lastRead) : null,
        body.tasbih ? JSON.stringify(body.tasbih) : null,
        body.murotal ? JSON.stringify(body.murotal) : null,
        body.prefs ? JSON.stringify(body.prefs) : '{}',
        murotalSec,
        now
      )
      .run();

    if (deltaDzikir > 0 || deltaMurotal > 0) {
      await env.DB.prepare(
        'UPDATE global_stats SET total_dzikir = total_dzikir + ?, total_murotal_seconds = total_murotal_seconds + ? WHERE id = 1'
      )
        .bind(deltaDzikir, deltaMurotal)
        .run();
    }

    const globalStats = await readGlobalStats(env.DB);
    return jsonResponse({ ok: true, globalStats });
  }

  if (path === '/api/dzikir' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse({ ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const body = await request.json().catch(() => ({}));
    if (body.action === 'delete' && body.id) {
      await env.DB.prepare('DELETE FROM custom_dzikir WHERE user_id = ? AND id = ?')
        .bind(session.user_id, String(body.id))
        .run();
      return jsonResponse({ ok: true });
    }

    const item = body.item || body;
    if (!item || !item.id || !item.title || !item.arab) {
      return jsonResponse({ ok: false, error: 'INVALID_DZIKIR_ITEM' }, 400);
    }

    await env.DB.prepare(
      `INSERT INTO custom_dzikir (user_id, id, title, arab, latin, arti, target, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         title = excluded.title,
         arab = excluded.arab,
         latin = excluded.latin,
         arti = excluded.arti,
         target = excluded.target`
    )
      .bind(
        session.user_id,
        String(item.id).slice(0, 100),
        String(item.title).slice(0, 120),
        String(item.arab).slice(0, 1500),
        String(item.latin || '').slice(0, 1500),
        String(item.arti || '').slice(0, 1500),
        Math.max(1, Math.min(10000, Math.floor(Number(item.target || 33)))),
        Date.now()
      )
      .run();

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ ok: false, error: 'NOT_FOUND' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url.pathname);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        return jsonResponse(
          {
            ok: false,
            error: 'SERVER_ERROR',
            detail: msg ? msg.slice(0, 180) : 'Terjadi kesalahan pada server Cloudflare.',
          },
          500
        );
      }
    }

    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Assets binding not configured', { status: 500 });
  },
};
