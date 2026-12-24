import type { AppSeoConfig } from '../types';

const ADSENSE_ID_RE = /^ca-pub-\d{10,20}$/;

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function setMetaTag(
  attr: 'name' | 'property',
  key: string,
  content: string
): void {
  const head = document.head;
  if (!head) return;
  const selector = `meta[${attr}="${key}"]`;
  const existing = head.querySelector(selector);
  const trimmed = (content || '').trim();
  if (!trimmed) {
    if (existing) existing.remove();
    return;
  }
  const el = existing || document.createElement('meta');
  el.setAttribute(attr, key);
  el.setAttribute('content', trimmed);
  if (!existing) head.appendChild(el);
}

function setCanonicalLink(url: string): void {
  const head = document.head;
  if (!head) return;
  let link = head.querySelector('link[rel="canonical"]');
  if (!url) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    head.appendChild(link);
  }
  link.setAttribute('href', url);
}

/**
 * Safely applies Admin Panel SEO, verification, Schema.org JSON-LD,
 * and Google AdSense settings directly into document.head using safe DOM APIs.
 */
export function applySeoToHead(seo: AppSeoConfig): void {
  if (typeof document === 'undefined' || !seo) return;

  const title = (seo.siteTitle || '').trim();
  if (title) {
    document.title = title;
  }

  const lang = (seo.language || 'id').trim().slice(0, 12);
  if (lang) {
    document.documentElement.lang = lang;
  }

  const canonical =
    seo.canonicalUrl && isSafeHttpUrl(seo.canonicalUrl)
      ? seo.canonicalUrl.trim()
      : `${window.location.origin}${window.location.pathname}`;

  const desc = (seo.metaDescription || '').trim();
  const ogTitle = (seo.ogTitle || title).trim();
  const ogDesc = (seo.ogDescription || desc).trim();
  const ogImg = seo.ogImageUrl && isSafeHttpUrl(seo.ogImageUrl) ? seo.ogImageUrl.trim() : '';
  const twTitle = (seo.twitterTitle || ogTitle || title).trim();
  const twDesc = (seo.twitterDescription || ogDesc || desc).trim();
  const twImg =
    seo.twitterImageUrl && isSafeHttpUrl(seo.twitterImageUrl)
      ? seo.twitterImageUrl.trim()
      : ogImg;

  // Standard search engine meta tags
  setMetaTag('name', 'description', desc);
  setMetaTag('name', 'keywords', seo.metaKeywords || '');
  setMetaTag('name', 'author', seo.author || '');
  setMetaTag('name', 'robots', seo.robots || 'index, follow');
  setMetaTag('name', 'theme-color', seo.themeColor || '#06211f');
  setCanonicalLink(canonical);

  // OpenGraph tags
  setMetaTag('property', 'og:type', seo.ogType || 'website');
  setMetaTag('property', 'og:site_name', seo.ogSiteName || 'Lentera Ayat');
  setMetaTag('property', 'og:locale', seo.ogLocale || 'id_ID');
  setMetaTag('property', 'og:url', canonical);
  setMetaTag('property', 'og:title', ogTitle);
  setMetaTag('property', 'og:description', ogDesc);
  setMetaTag('property', 'og:image', ogImg);

  // Twitter / X Card tags
  setMetaTag('name', 'twitter:card', seo.twitterCard || 'summary_large_image');
  setMetaTag('name', 'twitter:site', seo.twitterSite || '');
  setMetaTag('name', 'twitter:title', twTitle);
  setMetaTag('name', 'twitter:description', twDesc);
  setMetaTag('name', 'twitter:image', twImg);

  // Webmaster verification codes
  setMetaTag('name', 'google-site-verification', seo.googleSiteVerification || '');
  setMetaTag('name', 'msvalidate.01', seo.bingSiteVerification || '');
  setMetaTag('name', 'yandex-verification', seo.yandexVerification || '');

  // Schema.org JSON-LD (safe textContent serialization)
  const existingJsonLd = document.head.querySelector('#la-jsonld');
  if (seo.enableJsonLd !== false) {
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: seo.ogSiteName || title || 'Lentera Ayat',
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'All',
      inLanguage: lang || 'id',
      url: canonical,
      description: desc,
      ...(ogImg ? { image: ogImg } : {}),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'IDR',
      },
    };
    const scriptEl =
      existingJsonLd ||
      (() => {
        const s = document.createElement('script');
        s.id = 'la-jsonld';
        s.type = 'application/ld+json';
        document.head.appendChild(s);
        return s;
      })();
    scriptEl.textContent = JSON.stringify(schema);
  } else if (existingJsonLd) {
    existingJsonLd.remove();
  }

  // Google AdSense meta + script (strictly validated Publisher ID)
  const clientId = (seo.adsenseClientId || '').trim();
  const validAdsense = Boolean(seo.adsenseEnabled && ADSENSE_ID_RE.test(clientId));
  setMetaTag('name', 'google-adsense-account', validAdsense ? clientId : '');

  const existingAdScript = document.head.querySelector('#la-adsense-script') as
    | HTMLScriptElement
    | null;
  if (validAdsense) {
    const expectedSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    if (!existingAdScript) {
      const s = document.createElement('script');
      s.id = 'la-adsense-script';
      s.async = true;
      s.src = expectedSrc;
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
    } else if (existingAdScript.src !== expectedSrc) {
      existingAdScript.remove();
      const s = document.createElement('script');
      s.id = 'la-adsense-script';
      s.async = true;
      s.src = expectedSrc;
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
    }
  } else if (existingAdScript) {
    existingAdScript.remove();
  }
}
