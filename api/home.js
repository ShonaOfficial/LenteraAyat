const VERIFY_CODE_RE = /^[a-zA-Z0-9_-]{8,120}$/;
const ADSENSE_ID_RE = /^ca-pub-\d{10,20}$/;
const SAFE_VERCEL_HOST_RE = /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.vercel\.app$/i;

function escapeAttr(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeCode(raw) {
  const s = String(raw || '').trim();
  return VERIFY_CODE_RE.test(s) ? s : '';
}

function resolveSafeHost(req) {
  const envProdHost = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  const envHost = String(process.env.VERCEL_URL || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  const rawHeader = Array.isArray(req.headers?.['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers?.['x-forwarded-host'] || req.headers?.host || '';
  const reqHost = String(rawHeader).split(',')[0].trim();

  if (reqHost && SAFE_VERCEL_HOST_RE.test(reqHost)) return reqHost;
  if (envProdHost && /^[a-zA-Z0-9.-]+$/.test(envProdHost)) return envProdHost;
  if (envHost && /^[a-zA-Z0-9.-]+$/.test(envHost)) return envHost;
  return 'lentera-ayat.vercel.app';
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const safeHost = resolveSafeHost(req);
  let html = '';

  try {
    const htmlRes = await fetchWithTimeout(
      `https://${safeHost}/index.html`,
      { headers: { Accept: 'text/html' }, cache: 'no-store' },
      3500
    );
    if (htmlRes.ok) {
      const text = await htmlRes.text();
      if (/<!doctype html/i.test(text) && /<\/head>/i.test(text)) {
        html = text;
      }
    }
  } catch {
    html = '';
  }

  if (!html) {
    res.status(302).setHeader('Location', '/index.html').end();
    return;
  }

  const apiBase = String(process.env.VITE_API_BASE || process.env.API_BASE || '')
    .trim()
    .replace(/\/+$/, '');

  let seo = null;
  if (apiBase) {
    try {
      const cfgRes = await fetchWithTimeout(
        `${apiBase}/api/config`,
        { headers: { Accept: 'application/json' }, cache: 'no-store' },
        2500
      );
      if (cfgRes.ok) {
        const data = await cfgRes.json();
        if (data?.seo && typeof data.seo === 'object') {
          seo = data.seo;
        }
      }
    } catch {
      seo = null;
    }
  }

  const googleCode = sanitizeCode(
    seo?.googleSiteVerification || process.env.GOOGLE_SITE_VERIFICATION
  );
  const bingCode = sanitizeCode(
    seo?.bingSiteVerification || process.env.BING_SITE_VERIFICATION
  );
  const yandexCode = sanitizeCode(
    seo?.yandexVerification || process.env.YANDEX_VERIFICATION
  );
  const adsenseClientId = String(seo?.adsenseClientId || '').trim();
  const hasAdsense = Boolean(seo?.adsenseEnabled && ADSENSE_ID_RE.test(adsenseClientId));

  const tags = [];
  if (googleCode) {
    tags.push(`<meta name="google-site-verification" content="${escapeAttr(googleCode)}" />`);
  }
  if (bingCode) {
    tags.push(`<meta name="msvalidate.01" content="${escapeAttr(bingCode)}" />`);
  }
  if (yandexCode) {
    tags.push(`<meta name="yandex-verification" content="${escapeAttr(yandexCode)}" />`);
  }
  if (hasAdsense) {
    tags.push(`<meta name="google-adsense-account" content="${escapeAttr(adsenseClientId)}" />`);
  }

  if (tags.length > 0) {
    html = html
      .replace(
        /<meta\s+name="(?:google-site-verification|msvalidate\.01|yandex-verification|google-adsense-account)"[^>]*>\s*/gi,
        ''
      )
      .replace(/<\/head>/i, `    ${tags.join('\n    ')}\n  </head>`);
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).send(html);
}
