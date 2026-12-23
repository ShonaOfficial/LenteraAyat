import {
  createSession,
  jsonResponse,
  missingDbResponse,
  verifyGoogleIdToken,
} from '../../_lib/shared.js';

export async function onRequestPost({ request, env }) {
  if (!env?.DB) return missingDbResponse();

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

  return jsonResponse({
    ok: true,
    sessionToken,
    expiresAt,
    user,
  });
}
