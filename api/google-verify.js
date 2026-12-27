const GOOGLE_HTML_FILE_RE = /^google[a-zA-Z0-9_-]{4,64}\.html$/i;

export default async function handler(req, res) {
  const rawFile = Array.isArray(req.query?.file) ? req.query.file[0] : req.query?.file;
  const requestedFile = String(rawFile || '').trim().toLowerCase();

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (!GOOGLE_HTML_FILE_RE.test(requestedFile)) {
    res.status(404).send('Not Found');
    return;
  }

  const apiBase = String(process.env.VITE_API_BASE || process.env.API_BASE || '')
    .trim()
    .replace(/\/+$/, '');

  if (apiBase) {
    try {
      const upstream = await fetch(
        `${apiBase}/api/google-verify?file=${encodeURIComponent(requestedFile)}`,
        {
          headers: { Accept: 'text/plain' },
          cache: 'no-store',
        }
      );
      if (upstream.ok) {
        const text = await upstream.text();
        res.status(200).send(text);
        return;
      }
    } catch {
      // Fall through to /api/config check
    }

    try {
      const cfgRes = await fetch(`${apiBase}/api/config`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (cfgRes.ok) {
        const data = await cfgRes.json();
        const configuredFile = String(data?.seo?.googleHtmlVerificationFile || '')
          .trim()
          .toLowerCase();
        if (configuredFile && configuredFile === requestedFile) {
          res.status(200).send(`google-site-verification: ${configuredFile}`);
          return;
        }
      }
    } catch {
      // Fall through to 404
    }
  }

  const envHtmlFile = String(process.env.GOOGLE_HTML_VERIFICATION_FILE || '')
    .trim()
    .toLowerCase();
  if (envHtmlFile && envHtmlFile === requestedFile) {
    res.status(200).send(`google-site-verification: ${envHtmlFile}`);
    return;
  }

  res.status(404).send('Not Found');
}
