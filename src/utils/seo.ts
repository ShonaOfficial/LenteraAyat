import type { AppSeoConfig } from '../types';

export const ADSENSE_ID_RE = /^ca-pub-\d{10,20}$/;
export const GOOGLE_HTML_FILE_RE = /^google[a-zA-Z0-9_-]{4,64}\.html$/;
export const AD_MANAGER_NETWORK_RE = /^\d{4,16}(?:,\d{4,16})?$/;
export const AD_MANAGER_UNIT_RE = /^\/\d{4,16}(?:,\d{4,16})?\/[A-Za-z0-9_.\-/]{1,160}$/;

function extractAttrFromMetaTag(input: string, attrName: string): string {
  const doubleMatch = input.match(new RegExp(`${attrName}\\s*=\\s*"([^"]+)"`, 'i'));
  if (doubleMatch?.[1]) return doubleMatch[1].trim();
  const singleMatch = input.match(new RegExp(`${attrName}\\s*=\\s*'([^']+)'`, 'i'));
  if (singleMatch?.[1]) return singleMatch[1].trim();
  const unquotedMatch = input.match(new RegExp(`${attrName}\\s*=\\s*([^\\s/>"']+)`, 'i'));
  if (unquotedMatch?.[1]) return unquotedMatch[1].trim();
  return '';
}

export function extractGoogleVerification(raw: string): {
  code: string;
  htmlFile: string;
  extractedFrom?: 'meta' | 'dns' | 'html_file' | 'html_content';
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { code: '', htmlFile: '' };

  // Full HTML verification file content: "google-site-verification: googleXXXX.html"
  const htmlContentMatch = trimmed.match(
    /google-site-verification\s*:\s*(google[a-zA-Z0-9_-]{4,64}\.html)/i
  );
  if (htmlContentMatch?.[1]) {
    return {
      code: '',
      htmlFile: htmlContentMatch[1].toLowerCase(),
      extractedFrom: 'html_content',
    };
  }

  // Plain HTML verification filename: "googleXXXX.html"
  if (GOOGLE_HTML_FILE_RE.test(trimmed)) {
    return {
      code: '',
      htmlFile: trimmed.toLowerCase(),
      extractedFrom: 'html_file',
    };
  }

  // Full <meta> tag (any quote style or attribute order)
  if (/<meta\b/i.test(trimmed) || /\bcontent\s*=/i.test(trimmed)) {
    const contentVal = extractAttrFromMetaTag(trimmed, 'content');
    const clean = contentVal.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (clean) {
      return { code: clean, htmlFile: '', extractedFrom: 'meta' };
    }
  }

  // DNS TXT format: "google-site-verification=abc123..."
  const dnsMatch = trimmed.match(/google-site-verification\s*=\s*([a-zA-Z0-9_-]+)/i);
  if (dnsMatch?.[1]) {
    return {
      code: dnsMatch[1].slice(0, 120),
      htmlFile: '',
      extractedFrom: 'dns',
    };
  }

  return {
    code: trimmed.replace(/[<>"'\s]/g, '').slice(0, 120),
    htmlFile: '',
  };
}

export function extractMetaVerificationCode(raw: string): {
  code: string;
  extracted: boolean;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { code: '', extracted: false };

  if (/<meta\b/i.test(trimmed) || /\bcontent\s*=/i.test(trimmed)) {
    const contentVal = extractAttrFromMetaTag(trimmed, 'content');
    const clean = contentVal.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (clean) {
      return { code: clean, extracted: true };
    }
  }

  return {
    code: trimmed.replace(/[<>"'\s]/g, '').slice(0, 120),
    extracted: false,
  };
}

export function extractAdsenseClientId(raw: string): {
  clientId: string;
  extracted: boolean;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { clientId: '', extracted: false };

  if (ADSENSE_ID_RE.test(trimmed)) {
    return { clientId: trimmed, extracted: false };
  }

  const caPubMatch = trimmed.match(/ca-pub-(\d{10,20})/i);
  if (caPubMatch?.[1]) {
    return { clientId: `ca-pub-${caPubMatch[1]}`, extracted: true };
  }

  const pubMatch = trimmed.match(/\bpub-(\d{10,20})\b/i);
  if (pubMatch?.[1]) {
    return { clientId: `ca-pub-${pubMatch[1]}`, extracted: true };
  }

  return { clientId: trimmed, extracted: false };
}

export function extractPubIdFromAdsTxt(raw: string): string {
  const match = (raw || '').match(/google\.com\s*,\s*pub-(\d{10,20})\s*,/i);
  return match?.[1] ? `ca-pub-${match[1]}` : '';
}

export function extractAdManagerFromInput(raw: string): {
  networkCode: string;
  adUnitPath: string;
  extracted: boolean;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { networkCode: '', adUnitPath: '', extracted: false };

  // Full ad unit path or defineSlot('/12345678/unit_name', ...)
  const slotMatch = trimmed.match(/\/(\d{4,16}(?:,\d{4,16})?)\/([A-Za-z0-9_.\-/]{1,160})/);
  if (slotMatch?.[1] && slotMatch?.[2]) {
    const cleanUnit = slotMatch[2].replace(/\/+$/, '');
    return {
      networkCode: slotMatch[1],
      adUnitPath: `/${slotMatch[1]}/${cleanUnit}`,
      extracted: trimmed !== `/${slotMatch[1]}/${cleanUnit}`,
    };
  }

  // Plain network code (supports parent,child MCM format)
  if (AD_MANAGER_NETWORK_RE.test(trimmed)) {
    return { networkCode: trimmed, adUnitPath: '', extracted: false };
  }

  // Extract from labeled text/JSON/HTML snippet (e.g. networkCode: "12345678")
  const labeledMatch = trimmed.match(
    /(?:network[_-]?code|netcode|gam[_-]?id)\D{0,12}(\d{4,16}(?:,\d{4,16})?)/i
  );
  if (labeledMatch?.[1]) {
    return { networkCode: labeledMatch[1], adUnitPath: '', extracted: true };
  }

  // Fallback: first standalone 6–16 digit numeric ID inside pasted snippet
  const digitMatch = trimmed.match(/\b(\d{6,16}(?:,\d{4,16})?)\b/);
  if (digitMatch?.[1]) {
    return { networkCode: digitMatch[1], adUnitPath: '', extracted: true };
  }

  return { networkCode: trimmed.replace(/\s+/g, '').slice(0, 40), adUnitPath: '', extracted: false };
}

export function buildAdsTxtContent(
  seo: Pick<AppSeoConfig, 'adsenseEnabled' | 'adsenseClientId' | 'adsTxtContent'>
): string {
  const custom = (seo.adsTxtContent || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  const clientId = (seo.adsenseClientId || '').trim();
  const hasValidAdsense = Boolean(seo.adsenseEnabled && ADSENSE_ID_RE.test(clientId));
  const pubId = hasValidAdsense ? clientId.replace(/^ca-/i, '') : '';

  const lines: string[] = [];
  if (custom) {
    lines.push(custom);
    if (pubId && !new RegExp(`\\b${pubId}\\b`, 'i').test(custom)) {
      lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
    }
    return `${lines.join('\n')}\n`;
  }

  lines.push('# Lentera Ayat ads.txt');
  if (pubId) {
    lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
  } else {
    lines.push('# Google AdSense belum diaktifkan di Admin Panel.');
  }
  return `${lines.join('\n')}\n`;
}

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
export function applySeoToHead(
  seo: AppSeoConfig,
  options?: {
    allowAds?: boolean;
    publisherName?: string;
    publisherUrl?: string;
    contactEmail?: string;
  }
): void {
  if (typeof document === 'undefined' || !seo) return;
  const allowAds = options?.allowAds !== false;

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
    const pubEmail = (options?.contactEmail || '').trim();
    const validPubEmail = Boolean(pubEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(pubEmail));
    const pubUrl =
      options?.publisherUrl && isSafeHttpUrl(options.publisherUrl)
        ? options.publisherUrl.trim()
        : canonical;
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: seo.ogSiteName || title || 'Lentera Ayat',
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'All',
      inLanguage: lang || 'id',
      url: canonical,
      description: desc,
      ...(ogImg ? { image: ogImg } : {}),
      publisher: {
        '@type': 'Organization',
        name: (options?.publisherName || seo.ogSiteName || 'Lentera Ayat').trim(),
        url: pubUrl,
        ...(validPubEmail ? { email: pubEmail } : {}),
      },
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
  // Keep ownership meta tag present so AdSense verification succeeds;
  // only inject adsbygoogle.js on content-rich publisher screens.
  const clientId = (seo.adsenseClientId || '').trim();
  const validAdsense = Boolean(seo.adsenseEnabled && ADSENSE_ID_RE.test(clientId));
  setMetaTag('name', 'google-adsense-account', validAdsense ? clientId : '');

  const existingAdScript = document.head.querySelector('#la-adsense-script') as
    | HTMLScriptElement
    | null;
  if (validAdsense && allowAds) {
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
  } else if (existingAdScript && (!validAdsense || !allowAds)) {
    existingAdScript.remove();
  }

  // Google Ad Manager (GPT) script (strictly validated network code, safe DOM API)
  // Gated identically to AdSense: only load on content-rich publisher screens,
  // never on boot loader, Inbox, Settings, Profile, or Admin screens.
  const gamNetwork = (seo.adManagerNetworkCode || '').trim();
  const validGam = Boolean(seo.adManagerEnabled && AD_MANAGER_NETWORK_RE.test(gamNetwork));
  const existingGamScript = document.head.querySelector('#la-gam-gpt') as
    | HTMLScriptElement
    | null;
  const win = window as unknown as {
    googletag?: {
      cmd?: Array<() => void>;
      pubads?: () => {
        enableSingleRequest: () => void;
        collapseEmptyDivs: () => void;
      };
      enableServices?: () => void;
    };
    __laGamInitialized?: string;
  };

  if (validGam && allowAds) {
    const gptSrc = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
    const currentNet = existingGamScript?.getAttribute('data-la-network') || '';
    if (!existingGamScript) {
      const s = document.createElement('script');
      s.id = 'la-gam-gpt';
      s.async = true;
      s.src = gptSrc;
      s.crossOrigin = 'anonymous';
      s.setAttribute('data-la-network', gamNetwork);
      document.head.appendChild(s);
    } else if (currentNet !== gamNetwork) {
      existingGamScript.remove();
      delete win.__laGamInitialized;
      const s = document.createElement('script');
      s.id = 'la-gam-gpt';
      s.async = true;
      s.src = gptSrc;
      s.crossOrigin = 'anonymous';
      s.setAttribute('data-la-network', gamNetwork);
      document.head.appendChild(s);
    }

    const initKey = `${gamNetwork}|${seo.adManagerSingleRequest !== false ? 1 : 0}|${seo.adManagerCollapseEmptyDivs !== false ? 1 : 0}`;
    if (win.__laGamInitialized !== initKey) {
      win.googletag = win.googletag || { cmd: [] };
      win.googletag.cmd = win.googletag.cmd || [];
      const useSra = seo.adManagerSingleRequest !== false;
      const useCollapse = seo.adManagerCollapseEmptyDivs !== false;
      win.googletag.cmd.push(() => {
        const pubads = win.googletag?.pubads?.();
        if (pubads) {
          if (useSra) pubads.enableSingleRequest();
          if (useCollapse) pubads.collapseEmptyDivs();
        }
        win.googletag?.enableServices?.();
      });
      win.__laGamInitialized = initKey;
    }
  } else {
    if (existingGamScript) {
      existingGamScript.remove();
    }
    delete win.__laGamInitialized;
  }
}
