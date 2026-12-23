import {
  jsonResponse,
  missingDbResponse,
  readGlobalStats,
  requireSession,
} from '../_lib/shared.js';

export async function onRequestPost({ request, env }) {
  if (!env?.DB) return missingDbResponse();

  const session = await requireSession(request, env.DB);
  if (!session) {
    return jsonResponse({ ok: false, error: 'TOKEN_EXPIRED' }, 401);
  }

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
