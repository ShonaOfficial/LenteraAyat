import {
  jsonResponse,
  missingDbResponse,
  readGlobalStats,
  requireSession,
  safeJsonParse,
} from '../_lib/shared.js';

export async function onRequestGet({ request, env }) {
  if (!env?.DB) return missingDbResponse();

  const session = await requireSession(request, env.DB);
  if (!session) {
    return jsonResponse({ ok: false, error: 'TOKEN_EXPIRED' }, 401);
  }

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
