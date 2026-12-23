import { jsonResponse, missingDbResponse, readGlobalStats } from '../_lib/shared.js';

export async function onRequestGet({ env }) {
  if (!env?.DB) return missingDbResponse();
  const stats = await readGlobalStats(env.DB);
  return jsonResponse({ ok: true, ...stats });
}
