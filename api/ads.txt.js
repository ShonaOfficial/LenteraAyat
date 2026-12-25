const ADSENSE_ID_RE = /^ca-pub-\d{10,20}$/;

function buildAdsTxtFromSeo(seo) {
  const custom = String(seo?.adsTxtContent || '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const clientId = String(seo?.adsenseClientId || '').trim();
  const hasValidAdsense = Boolean(seo?.adsenseEnabled && ADSENSE_ID_RE.test(clientId));
  const pubId = hasValidAdsense ? clientId.replace(/^ca-/i, '') : '';

  const lines = [];
  if (custom) {
    lines.push(custom);
    if (pubId && !new RegExp(`\\b${pubId}\\b`, 'i').test(custom)) {
      lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
    }
  } else {
    lines.push('# Lentera Ayat ads.txt');
    if (pubId) {
      lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
    } else {
      lines.push('# Google AdSense belum diaktifkan di Admin Panel.');
    }
  }
  return `${lines.join('\n')}\n`;
}

export default async function handler(_req, res) {
  const apiBase = String(process.env.VITE_API_BASE || process.env.API_BASE || '')
    .trim()
    .replace(/\/+$/, '');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (apiBase) {
    try {
      const upstream = await fetch(`${apiBase}/ads.txt`, {
        headers: { Accept: 'text/plain' },
        cache: 'no-store',
      });
      if (upstream.ok) {
        const text = await upstream.text();
        if (text && !/<!doctype html|<html/i.test(text)) {
          res.status(200).send(text.endsWith('\n') ? text : `${text}\n`);
          return;
        }
      }
    } catch {
      // Fallback to /api/config below
    }

    try {
      const cfgRes = await fetch(`${apiBase}/api/config`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (cfgRes.ok) {
        const data = await cfgRes.json();
        if (data?.seo) {
          res.status(200).send(buildAdsTxtFromSeo(data.seo));
          return;
        }
      }
    } catch {
      // Fall through to env fallback
    }
  }

  const envAdsTxt = String(process.env.ADS_TXT_CONTENT || '').trim();
  if (envAdsTxt) {
    res.status(200).send(`${envAdsTxt}\n`);
    return;
  }

  res
    .status(200)
    .send(
      '# Lentera Ayat ads.txt\n# Atur VITE_API_BASE di Vercel (mengarah ke Cloudflare Worker) atau isi ADS_TXT_CONTENT.\n'
    );
}
