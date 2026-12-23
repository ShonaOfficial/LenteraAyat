import { jsonResponse, missingDbResponse, requireSession } from '../_lib/shared.js';

export async function onRequestPost({ request, env }) {
  if (!env?.DB) return missingDbResponse();

  const session = await requireSession(request, env.DB);
  if (!session) {
    return jsonResponse({ ok: false, error: 'TOKEN_EXPIRED' }, 401);
  }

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
