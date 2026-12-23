import { CORS_HEADERS, jsonResponse } from '../_lib/shared.js';

export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const response = await context.next();
    const headers = new Headers(response.headers);
    Object.entries(CORS_HEADERS).forEach(([k, v]) => {
      if (!headers.has(k)) headers.set(k, v);
    });
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return jsonResponse({ ok: false, error: 'SERVER_ERROR' }, 500);
  }
}
