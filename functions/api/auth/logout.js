import { jsonResponse, missingDbResponse, requireSession } from '../../_lib/shared.js';

export async function onRequestPost({ request, env }) {
  if (!env?.DB) return missingDbResponse();

  const session = await requireSession(request, env.DB);
  if (session) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(session.token_hash)
      .run();
  }
  return jsonResponse({ ok: true });
}
