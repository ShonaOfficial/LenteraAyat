// Unified Backend Worker for Lentera Ayat
// - Serves /api/* backed by D1 database (binding: DB) + Google OAuth (GOOGLE_CLIENT_ID)
// - Enforces server-side session and admin email verification on /api/admin/*
// - Serves static frontend assets from ./dist via env.ASSETS

const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const DEFAULT_GOOGLE_CLIENT_ID =
  '938183458027-m5ne4u5m711igcd791mukbbmgmg132ij.apps.googleusercontent.com';
const DEFAULT_ADMIN_EMAIL = 'shonatujuhbelasofficial@gmail.com';

const DEFAULT_ANNOUNCEMENT = {
  enabled: true,
  title: "Belajar Iqra' lebih interaktif cobain deh!",
  message: 'Klik menu Iqra & tajwid -> Latihan Baca Iqra Jilid 1-6...',
};

const DEFAULT_CHANGELOG = {
  version: '0.0.1',
  autoTrack: true,
  items: [
    {
      title: 'Statistik Murottal untuk Semua Audio',
      desc: 'Durasi mendengarkan audio Ruqyah, Kisah Nabi, Kisah Sahabat, dan Kuis Ayat kini ikut tercatat dalam statistik murottal harian dan total.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Menu Ramadhan: Kalkulator Zakat & Lainnya',
      desc: 'Menu Ramadhan kini dilengkapi Kalkulator Zakat Fitrah, Maal, Profesi & Fidyah, pencatat Hutang Puasa (Qadha), kumpulan Doa & Niat Puasa, serta checklist Amalan Harian.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: "Mode Fokus pada Mushaf Al-Qur'an",
      desc: "Tambah tombol sakelar Mode Fokus di header Mushaf dan panel Opsi untuk menyembunyikan sidebar, dock audio, serta tombol aksi ayat agar teks Al-Qur'an tampil maksimal.",
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Peta Arah Kiblat Interaktif 360°',
      desc: 'Peta Leaflet kini mendukung gestur dua jari untuk mencubit (zoom) dan memutar arah peta secara langsung, tombol reset kompas, serta tampilan Peta dan Satelit yang lebih bersih.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Kompas Kiblat Otomatis & Mode 3D Layar Penuh',
      desc: 'Sensor kompas aktif otomatis saat tab Kompas dibuka tanpa tombol manual, desain piringan 3D diperbarui lebih presisi, dan tersedia mode layar penuh untuk tampilan 3D.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Riwayat Apa yang Baru di Admin Panel',
      desc: 'Catatan pembaruan kini dapat dilihat, ditambah, diurutkan, dan diedit langsung dari Admin Panel.',
      date: '2026-12-25',
      source: 'auto',
    },
  ],
};

function sanitizeChangelog(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_CHANGELOG,
      items: DEFAULT_CHANGELOG.items.map((item) => ({ ...item })),
    };
  }
  const version = String(raw.version || DEFAULT_CHANGELOG.version).trim().slice(0, 24) || DEFAULT_CHANGELOG.version;
  const autoTrack = raw.autoTrack !== false;
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems
    .slice(0, 30)
    .map((it) => {
      const entry = it && typeof it === 'object' ? it : {};
      const title = String(entry.title || '').trim().slice(0, 120);
      if (!title) return null;
      const desc = String(entry.desc || '').trim().slice(0, 320);
      const date = String(entry.date || '').trim().slice(0, 24);
      const source = entry.source === 'auto' || entry.source === 'manual' ? entry.source : undefined;
      return {
        title,
        desc,
        ...(date ? { date } : {}),
        ...(source ? { source } : {}),
      };
    })
    .filter(Boolean);
  return { version, autoTrack, items };
}

const DEFAULT_SUPPORT = {
  enabled: true,
  title: 'Dukung LenteraAyat',
  description:
    'LenteraAyat berkomitmen selalu gratis, bersih tanpa iklan, dan tanpa langganan agar dapat terus menemani ibadah harian dengan nyaman.',
  closingNote:
    'Doa tulus dan berbagi manfaat aplikasi ini kepada keluarga serta sahabat sudah menjadi dukungan terbaik bagi kami.',
  donationEnabled: false,
  donationTitle: 'Kotak Donasi & Sedekah Jariyah',
  donationNote:
    'Salurkan infak terbaik Anda untuk membantu biaya operasional server dan pengembangan fitur ibadah LenteraAyat.',
  bankName: '',
  accountNumber: '',
  accountName: '',
  ewalletName: '',
  ewalletNumber: '',
  donationLinkLabel: '',
  donationLinkUrl: '',
  qrisImageUrl: '',
};

const DEFAULT_MEMORIAL = {
  badge: 'Dedikasi & Amal Jariyah untuk Ayah Tercinta',
  arabicFull: 'اَللّٰهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ وَعَافِهِ وَاعْفُ عَنْهُ',
  heading: 'Mengenang Ayahanda Tercinta',
  name: 'Alm. Kamri bin Jawani',
  birth: 'Sambas, 11 April 1965',
  death: 'Singkawang, 16 Agustus 2026',
  prayer:
    "Ayah, terima kasih atas setiap peluh, doa, dan kasih sayang yang tak pernah putus. Semoga Allah SWT melapangkan kuburmu, mengampuni segala khilafmu, dan menjadikan setiap ayat Al-Qur'an, doa, serta dzikir yang terucap di LenteraAyat ini sebagai cahaya penerang dan amal jariyah yang terus mengalir untukmu.",
  fatihah: "Aamiin Ya Rabbal 'Alamin · Al-Fatihah untuk Ayah",
  loaderSeconds: 4.5,
};

const DEFAULT_SEO = {
  siteTitle: "Lentera Ayat — Mushaf Al-Qur'an Digital",
  metaDescription:
    "Mushaf Al-Qur'an digital dengan Tajwid interaktif, sinkronisasi bacaan Tartil per kata, Tasbih digital, Jadwal Sholat, Dzikir & Doa, Kuis Al-Qur'an, Kisah Nabi, dan Audio Ruqyah.",
  metaKeywords:
    "Al-Qur'an digital, Mushaf Indonesia, Tajwid interaktif, Tartil per kata, Jadwal Sholat, Arah Kiblat, Dzikir dan Doa, Tasbih digital, Kisah Nabi, Ruqyah",
  author: 'Lentera Ayat',
  canonicalUrl: '',
  robots: 'index, follow',
  themeColor: '#06211f',
  language: 'id',
  ogType: 'website',
  ogSiteName: 'Lentera Ayat',
  ogLocale: 'id_ID',
  ogTitle: "Lentera Ayat — Mushaf Al-Qur'an Digital",
  ogDescription:
    "Mushaf Al-Qur'an digital dengan Tajwid interaktif, sinkronisasi bacaan Tartil per kata, Tasbih digital, Jadwal Sholat, Dzikir & Doa, Kuis Al-Qur'an, Kisah Nabi, dan Audio Ruqyah.",
  ogImageUrl: '',
  twitterCard: 'summary_large_image',
  twitterSite: '',
  twitterTitle: "Lentera Ayat — Mushaf Al-Qur'an Digital",
  twitterDescription:
    "Mushaf Al-Qur'an digital dengan Tajwid interaktif, sinkronisasi bacaan Tartil per kata, Tasbih digital, Jadwal Sholat, Dzikir & Doa, Kuis Al-Qur'an, Kisah Nabi, dan Audio Ruqyah.",
  twitterImageUrl: '',
  googleSiteVerification: '',
  googleHtmlVerificationFile: '',
  bingSiteVerification: '',
  yandexVerification: '',
  enableJsonLd: true,
  adsenseEnabled: false,
  adsenseClientId: '',
  adsTxtContent: '',
  adManagerEnabled: false,
  adManagerNetworkCode: '',
  adManagerAdUnitPath: '',
  adManagerSingleRequest: true,
  adManagerCollapseEmptyDivs: true,
};

function sanitizeSafeUrl(raw) {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return '';
  } catch {
    return '';
  }
}

const SAFE_QRIS_DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_QRIS_DATA_URL_LEN = 650000;

function sanitizeSafeImageUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('data:')) {
    if (s.length <= MAX_QRIS_DATA_URL_LEN && SAFE_QRIS_DATA_URL_RE.test(s)) {
      return s;
    }
    return '';
  }
  return sanitizeSafeUrl(s);
}

function sanitizeDoaList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 250)
    .map((it, idx) => {
      const title = String(it?.title || '').trim().slice(0, 120);
      if (!title) return null;
      const rawKind = String(it?.kind || '').trim();
      const rawSource = String(it?.source || '').trim();
      const item = {
        id: String(it?.id || `admin_doa_${Date.now()}_${idx}`).trim().slice(0, 100),
        title,
        category: String(it?.category || (rawKind === 'dzikir' ? 'Dzikir & Wirid' : 'Doa Harian'))
          .trim()
          .slice(0, 60),
        arab: String(it?.arab || '').trim().slice(0, 2000),
        latin: String(it?.latin || '').trim().slice(0, 2000),
        arti: String(it?.arti || '').trim().slice(0, 2000),
        target: Math.max(1, Math.min(10000, Math.floor(Number(it?.target || 33)))),
        createdAt: Number(it?.createdAt || Date.now()),
      };
      if (rawKind === 'doa' || rawKind === 'dzikir') item.kind = rawKind;
      if (it?.hidden === true) item.hidden = true;
      if (rawSource === 'builtin' || rawSource === 'admin' || rawSource === 'community') {
        item.source = rawSource;
      }
      if (it?.authorId) item.authorId = String(it.authorId).trim().slice(0, 100);
      if (it?.authorName) item.authorName = String(it.authorName).trim().slice(0, 120);
      if (it?.authorEmail) item.authorEmail = String(it.authorEmail).trim().slice(0, 160);
      if (it?.submissionId) item.submissionId = String(it.submissionId).trim().slice(0, 100);
      return item;
    })
    .filter(Boolean);
}

function mapSubmissionRow(r) {
  return {
    id: String(r.id),
    sourceItemId: String(r.source_item_id || ''),
    kind: r.kind === 'dzikir' ? 'dzikir' : 'doa',
    category: String(r.category || 'Doa Harian'),
    title: String(r.title || ''),
    arab: String(r.arab || ''),
    latin: String(r.latin || ''),
    arti: String(r.arti || ''),
    target: Number(r.target || 33),
    authorId: String(r.author_id || ''),
    authorName: String(r.author_name || ''),
    authorEmail: String(r.author_email || ''),
    status: String(r.status || 'pending'),
    adminNote: String(r.admin_note || ''),
    deleteReason: String(r.delete_reason || ''),
    approvedDoaId: String(r.approved_doa_id || ''),
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || 0),
  };
}

async function listSubmissionsFromDb(db, authorId = '') {
  const priority = {
    pending: 0,
    delete_requested: 1,
    approved: 2,
    rejected: 3,
    deleted: 4,
  };
  const res = authorId
    ? await db
        .prepare('SELECT * FROM la_dzikir_submissions WHERE author_id = ? ORDER BY updated_at DESC LIMIT 200')
        .bind(authorId)
        .all()
    : await db
        .prepare('SELECT * FROM la_dzikir_submissions ORDER BY updated_at DESC LIMIT 300')
        .all();
  const rows = (res.results || []).map(mapSubmissionRow);
  if (!authorId) {
    rows.sort((a, b) => {
      const pa = priority[a.status] ?? 9;
      const pb = priority[b.status] ?? 9;
      if (pa !== pb) return pa - pb;
      return b.updatedAt - a.updatedAt;
    });
  }
  return rows;
}

function sanitizeSupportConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: obj.enabled !== false,
    title: String(obj.title || DEFAULT_SUPPORT.title).trim().slice(0, 120),
    description: String(obj.description || DEFAULT_SUPPORT.description).trim().slice(0, 500),
    closingNote: String(obj.closingNote || DEFAULT_SUPPORT.closingNote).trim().slice(0, 320),
    donationEnabled: Boolean(obj.donationEnabled),
    donationTitle: String(obj.donationTitle || DEFAULT_SUPPORT.donationTitle).trim().slice(0, 120),
    donationNote: String(obj.donationNote || DEFAULT_SUPPORT.donationNote).trim().slice(0, 400),
    bankName: String(obj.bankName || '').trim().slice(0, 80),
    accountNumber: String(obj.accountNumber || '').trim().slice(0, 60),
    accountName: String(obj.accountName || '').trim().slice(0, 120),
    ewalletName: String(obj.ewalletName || '').trim().slice(0, 60),
    ewalletNumber: String(obj.ewalletNumber || '').trim().slice(0, 60),
    donationLinkLabel: String(obj.donationLinkLabel || '').trim().slice(0, 80),
    donationLinkUrl: sanitizeSafeUrl(obj.donationLinkUrl),
    qrisImageUrl: sanitizeSafeImageUrl(obj.qrisImageUrl),
  };
}

function sanitizeMemorialConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawSec = Number(obj.loaderSeconds);
  const loaderSeconds = Number.isFinite(rawSec)
    ? Math.round(Math.max(0, Math.min(20, rawSec)) * 2) / 2
    : DEFAULT_MEMORIAL.loaderSeconds;
  return {
    badge: String(obj.badge || DEFAULT_MEMORIAL.badge).trim().slice(0, 120),
    arabicFull: String(obj.arabicFull || DEFAULT_MEMORIAL.arabicFull).trim().slice(0, 240),
    heading: String(obj.heading || DEFAULT_MEMORIAL.heading).trim().slice(0, 120),
    name: String(obj.name || DEFAULT_MEMORIAL.name).trim().slice(0, 120),
    birth: String(obj.birth || DEFAULT_MEMORIAL.birth).trim().slice(0, 120),
    death: String(obj.death || DEFAULT_MEMORIAL.death).trim().slice(0, 120),
    prayer: String(obj.prayer || DEFAULT_MEMORIAL.prayer).trim().slice(0, 600),
    fatihah: String(obj.fatihah || DEFAULT_MEMORIAL.fatihah).trim().slice(0, 160),
    loaderSeconds,
  };
}

const ALLOWED_ROBOTS = new Set([
  'index, follow',
  'index, nofollow',
  'noindex, follow',
  'noindex, nofollow',
]);
const ADSENSE_ID_RE = /^ca-pub-\d{10,20}$/;
const AD_MANAGER_NETWORK_RE = /^\d{4,16}(?:,\d{4,16})?$/;
const AD_MANAGER_UNIT_RE = /^\/\d{4,16}(?:,\d{4,16})?\/[A-Za-z0-9_.\-/]{1,160}$/;
const GOOGLE_HTML_FILE_RE = /^google[a-zA-Z0-9_-]{4,64}\.html$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function extractAttrFromMetaTag(input, attrName) {
  const doubleMatch = input.match(new RegExp(`${attrName}\\s*=\\s*"([^"]+)"`, 'i'));
  if (doubleMatch?.[1]) return doubleMatch[1].trim();
  const singleMatch = input.match(new RegExp(`${attrName}\\s*=\\s*'([^']+)'`, 'i'));
  if (singleMatch?.[1]) return singleMatch[1].trim();
  const unquotedMatch = input.match(new RegExp(`${attrName}\\s*=\\s*([^\\s/>"']+)`, 'i'));
  if (unquotedMatch?.[1]) return unquotedMatch[1].trim();
  return '';
}

function sanitizeVerificationCode(raw, allowDnsPrefix = false) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/<meta\b/i.test(trimmed) || /\bcontent\s*=/i.test(trimmed)) {
    const contentVal = extractAttrFromMetaTag(trimmed, 'content');
    if (contentVal) return contentVal.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  }
  if (allowDnsPrefix) {
    const dnsMatch = trimmed.match(/google-site-verification\s*=\s*([a-zA-Z0-9_-]+)/i);
    if (dnsMatch?.[1]) return dnsMatch[1].slice(0, 120);
  }
  return trimmed.replace(/[<>"'\s]/g, '').slice(0, 120);
}

function sanitizeGoogleHtmlFile(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const contentMatch = trimmed.match(
    /google-site-verification\s*:\s*(google[a-zA-Z0-9_-]{4,64}\.html)/i
  );
  if (contentMatch?.[1]) return contentMatch[1].toLowerCase();
  if (GOOGLE_HTML_FILE_RE.test(trimmed)) return trimmed.toLowerCase();
  return '';
}

function extractAdsenseClientIdWorker(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const caPubMatch = trimmed.match(/ca-pub-(\d{10,20})/i);
  if (caPubMatch?.[1]) return `ca-pub-${caPubMatch[1]}`;
  const pubMatch = trimmed.match(/\bpub-(\d{10,20})\b/i);
  if (pubMatch?.[1]) return `ca-pub-${pubMatch[1]}`;
  return ADSENSE_ID_RE.test(trimmed) ? trimmed : '';
}

function sanitizeAdsTxtContent(raw) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 20000);
}

function extractAdManagerNetworkWorker(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const slotMatch = trimmed.match(/\/(\d{4,16}(?:,\d{4,16})?)\/[A-Za-z0-9_.\-/]{1,160}/);
  if (slotMatch?.[1]) return slotMatch[1];
  if (AD_MANAGER_NETWORK_RE.test(trimmed)) return trimmed;
  const labeledMatch = trimmed.match(
    /(?:network[_-]?code|netcode|gam[_-]?id)\D{0,12}(\d{4,16}(?:,\d{4,16})?)/i
  );
  if (labeledMatch?.[1]) return labeledMatch[1];
  const digitMatch = trimmed.match(/\b(\d{6,16}(?:,\d{4,16})?)\b/);
  return digitMatch?.[1] && AD_MANAGER_NETWORK_RE.test(digitMatch[1]) ? digitMatch[1] : '';
}

function extractAdManagerUnitWorker(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const slotMatch = trimmed.match(/\/(\d{4,16}(?:,\d{4,16})?)\/([A-Za-z0-9_.\-/]{1,160})/);
  if (slotMatch?.[1] && slotMatch?.[2]) {
    const candidate = `/${slotMatch[1]}/${slotMatch[2].replace(/\/+$/, '')}`;
    return AD_MANAGER_UNIT_RE.test(candidate) ? candidate : '';
  }
  return AD_MANAGER_UNIT_RE.test(trimmed) ? trimmed : '';
}

function sanitizeSeoConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawRobots = String(obj.robots || DEFAULT_SEO.robots).trim();
  const rawTheme = String(obj.themeColor || DEFAULT_SEO.themeColor).trim();
  const cleanClientId = extractAdsenseClientIdWorker(obj.adsenseClientId);
  const rawGoogleInput = String(obj.googleSiteVerification || '').trim();
  const extractedHtmlFromMain = sanitizeGoogleHtmlFile(rawGoogleInput);
  const cleanHtmlFile =
    sanitizeGoogleHtmlFile(obj.googleHtmlVerificationFile) || extractedHtmlFromMain;
  const cleanGoogleCode = extractedHtmlFromMain
    ? ''
    : sanitizeVerificationCode(rawGoogleInput, true);
  const cleanGamUnit =
    extractAdManagerUnitWorker(obj.adManagerAdUnitPath) ||
    extractAdManagerUnitWorker(obj.adManagerNetworkCode);
  const cleanGamNetwork =
    extractAdManagerNetworkWorker(obj.adManagerNetworkCode) ||
    (cleanGamUnit ? cleanGamUnit.split('/')[1] || '' : '');

  return {
    siteTitle: String(obj.siteTitle ?? DEFAULT_SEO.siteTitle).trim().slice(0, 100) || DEFAULT_SEO.siteTitle,
    metaDescription: String(obj.metaDescription ?? DEFAULT_SEO.metaDescription).trim().slice(0, 320),
    metaKeywords: String(obj.metaKeywords ?? DEFAULT_SEO.metaKeywords).trim().slice(0, 400),
    author: String(obj.author ?? DEFAULT_SEO.author).trim().slice(0, 100),
    canonicalUrl: sanitizeSafeUrl(obj.canonicalUrl),
    robots: ALLOWED_ROBOTS.has(rawRobots) ? rawRobots : 'index, follow',
    themeColor: HEX_COLOR_RE.test(rawTheme) ? rawTheme : DEFAULT_SEO.themeColor,
    language: String(obj.language || DEFAULT_SEO.language).trim().replace(/[^a-zA-Z-]/g, '').slice(0, 12) || 'id',
    ogType: obj.ogType === 'article' ? 'article' : 'website',
    ogSiteName: String(obj.ogSiteName ?? DEFAULT_SEO.ogSiteName).trim().slice(0, 100),
    ogLocale: String(obj.ogLocale || DEFAULT_SEO.ogLocale).trim().replace(/[^a-zA-Z_]/g, '').slice(0, 16) || 'id_ID',
    ogTitle: String(obj.ogTitle ?? '').trim().slice(0, 120),
    ogDescription: String(obj.ogDescription ?? '').trim().slice(0, 320),
    ogImageUrl: sanitizeSafeUrl(obj.ogImageUrl),
    twitterCard: obj.twitterCard === 'summary' ? 'summary' : 'summary_large_image',
    twitterSite: String(obj.twitterSite || '').trim().slice(0, 60),
    twitterTitle: String(obj.twitterTitle ?? '').trim().slice(0, 120),
    twitterDescription: String(obj.twitterDescription ?? '').trim().slice(0, 320),
    twitterImageUrl: sanitizeSafeUrl(obj.twitterImageUrl),
    googleSiteVerification: cleanGoogleCode,
    googleHtmlVerificationFile: cleanHtmlFile,
    bingSiteVerification: sanitizeVerificationCode(obj.bingSiteVerification),
    yandexVerification: sanitizeVerificationCode(obj.yandexVerification),
    enableJsonLd: obj.enableJsonLd !== false,
    adsenseEnabled: Boolean(obj.adsenseEnabled && cleanClientId),
    adsenseClientId: cleanClientId,
    adsTxtContent: sanitizeAdsTxtContent(obj.adsTxtContent),
    adManagerEnabled: Boolean(obj.adManagerEnabled && cleanGamNetwork),
    adManagerNetworkCode: cleanGamNetwork,
    adManagerAdUnitPath: cleanGamUnit,
    adManagerSingleRequest: obj.adManagerSingleRequest !== false,
    adManagerCollapseEmptyDivs: obj.adManagerCollapseEmptyDivs !== false,
  };
}

const DEFAULT_MENU_IDS = [
  'susun_ayat',
  'quran',
  'iqra',
  'doa',
  'dzikir',
  'kuis_ayat',
  'ruqyah',
  'kuis_hadits',
  'ramadhan',
  'kiblat',
  'umroh',
  'sholat',
  'jenazah',
  'support',
  'kisah_nabi',
  'kisah_sahabat',
];

const DEFAULT_MENU_BADGES = {
  kuis_hadits: 'new',
  ramadhan: 'new',
  kiblat: 'new',
  umroh: 'new',
  sholat: 'new',
  jenazah: 'new',
  kisah_nabi: 'new',
  kisah_sahabat: 'new',
};

const ALLOWED_MENU_BADGES = new Set(['none', 'new', 'coming_soon']);

function sanitizeMenuOrder(raw) {
  const allowed = new Set(DEFAULT_MENU_IDS);
  const seen = new Set();
  const result = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const id = String(entry?.id || '').trim();
      if (!allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      const rawBadge = typeof entry?.badge === 'string' ? entry.badge.trim() : '';
      const badge = ALLOWED_MENU_BADGES.has(rawBadge)
        ? rawBadge
        : DEFAULT_MENU_BADGES[id] || 'none';
      result.push({ id, enabled: entry?.enabled !== false, badge });
    }
  }
  for (const id of DEFAULT_MENU_IDS) {
    if (!seen.has(id)) {
      result.push({ id, enabled: true, badge: DEFAULT_MENU_BADGES[id] || 'none' });
    }
  }
  return result;
}

function isOriginAllowed(origin, reqHost, env) {
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.host === reqHost) return true;
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;

  const rawAllowed = String(env?.ALLOWED_ORIGINS || '').trim();
  if (!rawAllowed) return false;

  const rules = rawAllowed
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const normalizedOrigin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
  const originHost = parsed.host.toLowerCase();

  for (const rule of rules) {
    const lowerRule = rule.toLowerCase();
    if (lowerRule === normalizedOrigin) return true;
    // Support explicit wildcard subdomain entries like "https://*.vercel.app"
    if (lowerRule.startsWith('https://*.') && parsed.protocol === 'https:') {
      const suffix = lowerRule.slice('https://*'.length); // ".vercel.app"
      if (originHost.endsWith(suffix) && originHost.length > suffix.length) {
        return true;
      }
    }
  }
  return false;
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const reqUrl = new URL(request.url);
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept',
    Vary: 'Origin',
  };
  if (origin && isOriginAllowed(origin, reqUrl.host, env)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function applyCorsHeaders(response, request, env) {
  const cors = getCorsHeaders(request, env);
  const merged = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) {
    merged.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: merged,
  });
}

function jsonResponse(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...getCorsHeaders(request),
    },
  });
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value) {
  const data = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function getAdminEmail(env) {
  return String(env?.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

function isAdminEmail(email, env) {
  return Boolean(email) && String(email).trim().toLowerCase() === getAdminEmail(env);
}

function missingDbResponse(request) {
  return jsonResponse(
    request,
    {
      ok: false,
      error: 'DB_NOT_BOUND',
      detail: 'Layanan database cloud belum terhubung.',
    },
    503
  );
}

let schemaInitialized = false;

async function ensureSchema(db) {
  if (schemaInitialized) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS la_users (
      id TEXT PRIMARY KEY,
      google_sub TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      picture TEXT DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS la_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_sessions_user ON la_sessions(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_la_sessions_expires ON la_sessions(expires_at)`,
    `CREATE TABLE IF NOT EXISTS la_user_progress (
      user_id TEXT PRIMARY KEY,
      bookmarks_json TEXT NOT NULL DEFAULT '[]',
      last_read_json TEXT,
      tasbih_json TEXT,
      murotal_json TEXT,
      prefs_json TEXT,
      murotal_seconds INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS la_custom_dzikir (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      arab TEXT NOT NULL,
      latin TEXT NOT NULL DEFAULT '',
      arti TEXT NOT NULL DEFAULT '',
      target INTEGER NOT NULL DEFAULT 33,
      created_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, id),
      FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS la_global_stats (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_dzikir INTEGER NOT NULL DEFAULT 0,
      total_murotal_seconds INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS la_app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `INSERT OR IGNORE INTO la_global_stats (id, total_dzikir, total_murotal_seconds) VALUES (1, 0, 0)`,
    `CREATE TABLE IF NOT EXISTS la_dzikir_submissions (
      id TEXT PRIMARY KEY,
      source_item_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'doa',
      category TEXT NOT NULL DEFAULT 'Doa Harian',
      title TEXT NOT NULL,
      arab TEXT NOT NULL DEFAULT '',
      latin TEXT NOT NULL DEFAULT '',
      arti TEXT NOT NULL DEFAULT '',
      target INTEGER NOT NULL DEFAULT 33,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL DEFAULT '',
      author_email TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT NOT NULL DEFAULT '',
      delete_reason TEXT NOT NULL DEFAULT '',
      approved_doa_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (author_id) REFERENCES la_users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_submissions_author ON la_dzikir_submissions(author_id)`,
    `CREATE INDEX IF NOT EXISTS idx_la_submissions_status ON la_dzikir_submissions(status)`,
  ];
  await db.batch(statements.map((sql) => db.prepare(sql)));
  schemaInitialized = true;
}

async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (!idToken || typeof idToken !== 'string' || idToken.split('.').length !== 3) {
    return null;
  }
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const info = await res.json();
  if (!info || !info.sub || !info.email) return null;

  const clientId = String(expectedClientId || DEFAULT_GOOGLE_CLIENT_ID).trim();
  if (clientId && info.aud !== clientId) return null;

  const iss = String(info.iss || '');
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    return null;
  }

  const verified = info.email_verified === true || info.email_verified === 'true';
  if (!verified) return null;

  const exp = Number(info.exp || 0);
  if (!exp || exp * 1000 < Date.now()) return null;

  return {
    sub: String(info.sub),
    email: String(info.email).toLowerCase(),
    name: String(info.name || info.email).slice(0, 120),
    picture: String(info.picture || '').slice(0, 500),
  };
}

async function createSession(db, userId) {
  const rawBytes = new Uint8Array(32);
  crypto.getRandomValues(rawBytes);
  const sessionToken = bytesToHex(rawBytes);
  const tokenHash = await sha256Hex(sessionToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  await db
    .prepare(
      'INSERT INTO la_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
    )
    .bind(tokenHash, userId, expiresAt, now)
    .run();

  return { sessionToken, expiresAt };
}

async function requireSession(request, db) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token || token.length < 16) return null;

  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.token_hash, s.user_id, s.expires_at, u.email, u.name, u.picture
       FROM la_sessions s
       JOIN la_users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();

  if (!row || Number(row.expires_at) < Date.now()) {
    return null;
  }
  return row;
}

async function readGlobalStats(db) {
  const stats = await db
    .prepare('SELECT total_dzikir, total_murotal_seconds FROM la_global_stats WHERE id = 1')
    .first();
  const usersRow = await db.prepare('SELECT COUNT(*) AS cnt FROM la_users').first();
  return {
    totalDzikir: Number(stats?.total_dzikir || 0),
    totalMurotalSeconds: Number(stats?.total_murotal_seconds || 0),
    totalUsers: Number(usersRow?.cnt || 0),
  };
}

async function readAppConfig(db) {
  const rows = await db
    .prepare('SELECT key, value_json FROM la_app_settings WHERE key IN (?, ?, ?, ?, ?, ?, ?)')
    .bind('announcement', 'changelog', 'doaList', 'support', 'memorial', 'menuOrder', 'seo')
    .all();

  const map = new Map();
  for (const r of rows.results || []) {
    map.set(r.key, safeJsonParse(r.value_json, null));
  }

  const rawAnn = map.get('announcement');
  const announcement =
    rawAnn && typeof rawAnn === 'object'
      ? {
          enabled: rawAnn.enabled !== false,
          title: String(rawAnn.title || DEFAULT_ANNOUNCEMENT.title).slice(0, 140),
          message: String(rawAnn.message || DEFAULT_ANNOUNCEMENT.message).slice(0, 280),
        }
      : { ...DEFAULT_ANNOUNCEMENT };

  const changelog = sanitizeChangelog(map.get('changelog'));

  return {
    announcement,
    changelog,
    doaList: sanitizeDoaList(map.get('doaList')),
    support: sanitizeSupportConfig(map.get('support')),
    memorial: sanitizeMemorialConfig(map.get('memorial')),
    menuOrder: sanitizeMenuOrder(map.get('menuOrder')),
    seo: sanitizeSeoConfig(map.get('seo')),
  };
}

async function handleApi(request, env, path) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: getCorsHeaders(request) });
  }

  if (!env?.DB) return missingDbResponse(request);
  await ensureSchema(env.DB);

  if (path === '/api/stats' && request.method === 'GET') {
    const stats = await readGlobalStats(env.DB);
    return jsonResponse(request, { ok: true, ...stats });
  }

  if (path === '/api/config' && request.method === 'GET') {
    const config = await readAppConfig(env.DB);
    return jsonResponse(request, { ok: true, ...config });
  }

  if (path === '/api/google-verify' && request.method === 'GET') {
    const url = new URL(request.url);
    const requestedFile = String(url.searchParams.get('file') || '').trim().toLowerCase();
    const seo = await readSeoSafe(env.DB);
    const configuredFile = String(seo.googleHtmlVerificationFile || '').trim().toLowerCase();
    if (
      GOOGLE_HTML_FILE_RE.test(requestedFile) &&
      configuredFile &&
      requestedFile === configuredFile
    ) {
      return new Response(`google-site-verification: ${configuredFile}`, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      });
    }
    return new Response('Not Found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (path === '/api/auth/google' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const idToken = String(body.idToken || body.credential || '').trim();
    if (!idToken) {
      return jsonResponse(request, { ok: false, error: 'MISSING_ID_TOKEN' }, 400);
    }

    const googleUser = await verifyGoogleIdToken(idToken, env.GOOGLE_CLIENT_ID);
    if (!googleUser) {
      return jsonResponse(request, { ok: false, error: 'INVALID_GOOGLE_TOKEN' }, 401);
    }

    const now = Date.now();
    let user = await env.DB.prepare(
      'SELECT id, email, name, picture FROM la_users WHERE google_sub = ? OR email = ? LIMIT 1'
    )
      .bind(googleUser.sub, googleUser.email)
      .first();

    if (user) {
      await env.DB.prepare(
        'UPDATE la_users SET google_sub = ?, email = ?, name = ?, picture = ?, updated_at = ? WHERE id = ?'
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
        isAdmin: isAdminEmail(googleUser.email, env),
      };
    } else {
      const newId = crypto.randomUUID();
      await env.DB.prepare(
        'INSERT INTO la_users (id, google_sub, email, name, picture, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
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
        isAdmin: isAdminEmail(googleUser.email, env),
      };
    }

    const { sessionToken, expiresAt } = await createSession(env.DB, user.id);
    return jsonResponse(request, { ok: true, sessionToken, expiresAt, user });
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (session) {
      await env.DB.prepare('DELETE FROM la_sessions WHERE token_hash = ?')
        .bind(session.token_hash)
        .run();
    }
    return jsonResponse(request, { ok: true });
  }

  if (path === '/api/sync' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const row = await env.DB.prepare(
      'SELECT bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds FROM la_user_progress WHERE user_id = ?'
    )
      .bind(session.user_id)
      .first();

    const dzikirRes = await env.DB.prepare(
      'SELECT id, title, arab, latin, arti, target, created_at FROM la_custom_dzikir WHERE user_id = ? ORDER BY created_at DESC'
    )
      .bind(session.user_id)
      .all();

    const globalStats = await readGlobalStats(env.DB);
    return jsonResponse(request, {
      ok: true,
      isAdmin: isAdminEmail(session.email, env),
      progress: {
        bookmarks: safeJsonParse(row?.bookmarks_json, []),
        lastRead: safeJsonParse(row?.last_read_json, null),
        tasbih: safeJsonParse(row?.tasbih_json, null),
        murotal: safeJsonParse(row?.murotal_json, null),
        prefs: safeJsonParse(row?.prefs_json, {}),
        murotalSeconds: Number(row?.murotal_seconds || 0),
      },
      customDzikir: (dzikirRes.results || []).map((r) => ({
        id: r.id,
        title: r.title,
        arab: r.arab,
        latin: r.latin,
        arti: r.arti,
        target: Number(r.target || 33),
        isCustom: true,
        createdAt: Number(r.created_at || 0),
      })),
      globalStats,
    });
  }

  if (path === '/api/progress' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const body = await request.json().catch(() => ({}));
    const now = Date.now();
    const murotalSec = Math.max(0, Math.floor(Number(body.murotalSeconds || 0)));
    const deltaDzikir = Math.min(50000, Math.max(0, Math.floor(Number(body.deltaDzikir || 0))));
    const deltaMurotal = Math.min(
      86400,
      Math.max(0, Math.floor(Number(body.deltaMurotalSeconds || 0)))
    );

    await env.DB.prepare(
      `INSERT INTO la_user_progress (user_id, bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         bookmarks_json = excluded.bookmarks_json,
         last_read_json = excluded.last_read_json,
         tasbih_json = excluded.tasbih_json,
         murotal_json = excluded.murotal_json,
         prefs_json = excluded.prefs_json,
         murotal_seconds = excluded.murotal_seconds,
         updated_at = excluded.updated_at`
    )
      .bind(
        session.user_id,
        JSON.stringify(Array.isArray(body.bookmarks) ? body.bookmarks : []),
        body.lastRead ? JSON.stringify(body.lastRead) : null,
        body.tasbih ? JSON.stringify(body.tasbih) : null,
        body.murotal ? JSON.stringify(body.murotal) : null,
        body.prefs ? JSON.stringify(body.prefs) : '{}',
        murotalSec,
        now
      )
      .run();

    if (deltaDzikir > 0 || deltaMurotal > 0) {
      await env.DB.prepare(
        'UPDATE la_global_stats SET total_dzikir = total_dzikir + ?, total_murotal_seconds = total_murotal_seconds + ? WHERE id = 1'
      )
        .bind(deltaDzikir, deltaMurotal)
        .run();
    }

    const globalStats = await readGlobalStats(env.DB);
    return jsonResponse(request, { ok: true, globalStats });
  }

  if (path === '/api/dzikir' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const body = await request.json().catch(() => ({}));
    if (body.action === 'delete' && body.id) {
      const targetId = String(body.id);
      const linked = await env.DB.prepare(
        `SELECT id, status FROM la_dzikir_submissions WHERE author_id = ? AND source_item_id = ?`
      )
        .bind(session.user_id, targetId)
        .all();
      for (const s of linked.results || []) {
        if (s.status === 'approved' || s.status === 'delete_requested') {
          return jsonResponse(request, { ok: false, error: 'APPROVED_CANNOT_DELETE' }, 403);
        }
        if (s.status === 'pending' || s.status === 'rejected') {
          await env.DB.prepare('DELETE FROM la_dzikir_submissions WHERE id = ? AND author_id = ?')
            .bind(s.id, session.user_id)
            .run();
        }
      }
      await env.DB.prepare('DELETE FROM la_custom_dzikir WHERE user_id = ? AND id = ?')
        .bind(session.user_id, targetId)
        .run();
      return jsonResponse(request, { ok: true });
    }

    const item = body.item || body;
    if (!item || !item.id || !item.title || !item.arab) {
      return jsonResponse(request, { ok: false, error: 'INVALID_DZIKIR_ITEM' }, 400);
    }

    await env.DB.prepare(
      `INSERT INTO la_custom_dzikir (user_id, id, title, arab, latin, arti, target, created_at)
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

    return jsonResponse(request, { ok: true });
  }

  // User Community Submissions Endpoints
  if (path === '/api/submissions/mine' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const submissions = await listSubmissionsFromDb(env.DB, session.user_id);
    return jsonResponse(request, { ok: true, submissions });
  }

  if (path === '/api/submissions' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) return jsonResponse(request, { ok: false, error: 'TITLE_REQUIRED' }, 400);

    const kind = body.kind === 'dzikir' ? 'dzikir' : 'doa';
    const sourceItemId = String(body.sourceItemId || `custom_${kind}_${Date.now()}`).trim().slice(0, 100);
    const category = String(body.category || (kind === 'dzikir' ? 'Dzikir & Wirid' : 'Doa Harian'))
      .trim()
      .slice(0, 60);
    const arab = String(body.arab || '').trim().slice(0, 2000);
    const latin = String(body.latin || '').trim().slice(0, 2000);
    const arti = String(body.arti || '').trim().slice(0, 2000);
    const target = kind === 'doa' ? 1 : Math.max(1, Math.min(10000, Math.floor(Number(body.target || 33))));
    const now = Date.now();

    const existing = await env.DB.prepare(
      `SELECT * FROM la_dzikir_submissions WHERE author_id = ? AND source_item_id = ? AND status != 'deleted' LIMIT 1`
    )
      .bind(session.user_id, sourceItemId)
      .first();

    if (existing && (existing.status === 'approved' || existing.status === 'delete_requested')) {
      return jsonResponse(request, { ok: false, error: 'ALREADY_APPROVED' }, 409);
    }

    if (existing) {
      await env.DB.prepare(
        `UPDATE la_dzikir_submissions
         SET kind = ?, category = ?, title = ?, arab = ?, latin = ?, arti = ?, target = ?,
             author_name = ?, author_email = ?, status = 'pending', admin_note = '', delete_reason = '', updated_at = ?
         WHERE id = ?`
      )
        .bind(kind, category, title, arab, latin, arti, target, session.name, session.email, now, existing.id)
        .run();
      const updatedRow = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ?').bind(existing.id).first();
      return jsonResponse(request, { ok: true, submission: mapSubmissionRow(updatedRow) });
    }

    const id = `sub_${crypto.randomUUID()}`;
    await env.DB.prepare(
      `INSERT INTO la_dzikir_submissions
       (id, source_item_id, kind, category, title, arab, latin, arti, target, author_id, author_name, author_email, status, admin_note, delete_reason, approved_doa_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', '', ?, ?)`
    )
      .bind(id, sourceItemId, kind, category, title, arab, latin, arti, target, session.user_id, session.name, session.email, now, now)
      .run();
    const createdRow = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ?').bind(id).first();
    return jsonResponse(request, { ok: true, submission: mapSubmissionRow(createdRow) });
  }

  if (path === '/api/submissions/delete' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    const existing = await env.DB.prepare(
      'SELECT * FROM la_dzikir_submissions WHERE id = ? AND author_id = ? LIMIT 1'
    )
      .bind(id, session.user_id)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (existing.status === 'approved' || existing.status === 'delete_requested') {
      return jsonResponse(request, { ok: false, error: 'APPROVED_CANNOT_DELETE' }, 403);
    }
    await env.DB.prepare('DELETE FROM la_dzikir_submissions WHERE id = ? AND author_id = ?')
      .bind(id, session.user_id)
      .run();
    return jsonResponse(request, { ok: true });
  }

  if (path === '/api/submissions/request-delete' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 300);
    const existing = await env.DB.prepare(
      'SELECT * FROM la_dzikir_submissions WHERE id = ? AND author_id = ? LIMIT 1'
    )
      .bind(id, session.user_id)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (existing.status !== 'approved' && existing.status !== 'delete_requested') {
      return jsonResponse(request, { ok: false, error: 'NOT_APPROVED' }, 400);
    }
    const now = Date.now();
    await env.DB.prepare(
      `UPDATE la_dzikir_submissions SET status = 'delete_requested', delete_reason = ?, updated_at = ? WHERE id = ?`
    )
      .bind(reason, now, id)
      .run();
    const updatedRow = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ?').bind(id).first();
    return jsonResponse(request, { ok: true, submission: mapSubmissionRow(updatedRow) });
  }

  if (path === '/api/submissions/cancel-delete' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    const existing = await env.DB.prepare(
      'SELECT * FROM la_dzikir_submissions WHERE id = ? AND author_id = ? LIMIT 1'
    )
      .bind(id, session.user_id)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (existing.status !== 'delete_requested') {
      return jsonResponse(request, { ok: false, error: 'INVALID_STATUS' }, 400);
    }
    const now = Date.now();
    await env.DB.prepare(
      `UPDATE la_dzikir_submissions SET status = 'approved', delete_reason = '', updated_at = ? WHERE id = ?`
    )
      .bind(now, id)
      .run();
    const updatedRow = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ?').bind(id).first();
    return jsonResponse(request, { ok: true, submission: mapSubmissionRow(updatedRow) });
  }

  // Protected Admin Endpoints
  if (path.startsWith('/api/admin/')) {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    if (!isAdminEmail(session.email, env)) {
      return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
    }

    if (path === '/api/admin/submissions/review' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const id = String(body.id || '').trim();
      const action = String(body.action || '').trim();
      const adminNote = String(body.adminNote || '').trim().slice(0, 300);
      const row = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ? LIMIT 1')
        .bind(id)
        .first();
      if (!row) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);

      const sub = mapSubmissionRow(row);
      const now = Date.now();
      const currentConfig = await readAppConfig(env.DB);
      const currentDoaList = Array.isArray(currentConfig.doaList) ? [...currentConfig.doaList] : [];

      if (action === 'approve') {
        const ov = body.override && typeof body.override === 'object' ? body.override : {};
        const finalKind = ov.kind === 'dzikir' || ov.kind === 'doa' ? ov.kind : sub.kind;
        const finalTitle = String(ov.title ?? sub.title).trim().slice(0, 120) || sub.title;
        const finalCategory =
          String(ov.category ?? sub.category).trim().slice(0, 60) ||
          (finalKind === 'dzikir' ? 'Dzikir & Wirid' : 'Doa Harian');
        const finalArab = String(ov.arab ?? sub.arab).trim().slice(0, 2000);
        const finalLatin = String(ov.latin ?? sub.latin).trim().slice(0, 2000);
        const finalArti = String(ov.arti ?? sub.arti).trim().slice(0, 2000);
        const finalTarget =
          finalKind === 'doa'
            ? 1
            : Math.max(1, Math.min(10000, Math.floor(Number(ov.target ?? sub.target ?? 33))));
        const doaId = sub.approvedDoaId || `community_${finalKind}_${sub.id.slice(4, 16)}`;

        const entry = {
          id: doaId,
          title: finalTitle,
          category: finalCategory,
          kind: finalKind,
          arab: finalArab,
          latin: finalLatin,
          arti: finalArti,
          target: finalTarget,
          createdAt: sub.createdAt,
          source: 'community',
          authorId: sub.authorId,
          authorName: sub.authorName,
          authorEmail: sub.authorEmail,
          submissionId: sub.id,
        };
        const existingIdx = currentDoaList.findIndex(
          (d) => d.id === doaId || d.submissionId === sub.id
        );
        if (existingIdx >= 0) currentDoaList[existingIdx] = entry;
        else currentDoaList.unshift(entry);

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at) VALUES ('doaList', ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind(JSON.stringify(currentDoaList.slice(0, 250)), now),
          env.DB.prepare(
            `UPDATE la_dzikir_submissions
             SET kind = ?, category = ?, title = ?, arab = ?, latin = ?, arti = ?, target = ?,
                 status = 'approved', approved_doa_id = ?, admin_note = ?, delete_reason = '', updated_at = ?
             WHERE id = ?`
          ).bind(finalKind, finalCategory, finalTitle, finalArab, finalLatin, finalArti, finalTarget, doaId, adminNote, now, sub.id),
        ]);
      } else if (action === 'reject') {
        await env.DB.prepare(
          `UPDATE la_dzikir_submissions SET status = 'rejected', admin_note = ?, updated_at = ? WHERE id = ?`
        )
          .bind(adminNote, now, sub.id)
          .run();
      } else if (action === 'approve_delete') {
        const nextList = currentDoaList.filter(
          (d) => d.id !== sub.approvedDoaId && d.submissionId !== sub.id
        );
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at) VALUES ('doaList', ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind(JSON.stringify(nextList), now),
          env.DB.prepare(
            `UPDATE la_dzikir_submissions SET status = 'deleted', admin_note = ?, updated_at = ? WHERE id = ?`
          ).bind(adminNote, now, sub.id),
        ]);
      } else if (action === 'reject_delete') {
        await env.DB.prepare(
          `UPDATE la_dzikir_submissions SET status = 'approved', delete_reason = '', admin_note = ?, updated_at = ? WHERE id = ?`
        )
          .bind(adminNote, now, sub.id)
          .run();
      } else {
        return jsonResponse(request, { ok: false, error: 'INVALID_ACTION' }, 400);
      }

      const [nextConfig, nextSubs] = await Promise.all([
        readAppConfig(env.DB),
        listSubmissionsFromDb(env.DB),
      ]);
      return jsonResponse(request, { ok: true, submissions: nextSubs, ...nextConfig });
    }

    if (path === '/api/admin/overview' && request.method === 'GET') {
      const globalStats = await readGlobalStats(env.DB);
      const dzikirRow = await env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM la_custom_dzikir'
      ).first();
      const usersRes = await env.DB.prepare(
        `SELECT u.id, u.email, u.name, u.picture, u.created_at, u.updated_at,
                p.bookmarks_json, p.tasbih_json, p.murotal_seconds, p.updated_at AS progress_updated_at
         FROM la_users u
         LEFT JOIN la_user_progress p ON p.user_id = u.id
         ORDER BY COALESCE(p.updated_at, u.updated_at) DESC
         LIMIT 200`
      ).all();

      const users = (usersRes.results || []).map((r) => {
        const bookmarks = safeJsonParse(r.bookmarks_json, []);
        const tasbih = safeJsonParse(r.tasbih_json, null);
        return {
          id: String(r.id),
          email: String(r.email || ''),
          name: String(r.name || ''),
          picture: String(r.picture || ''),
          createdAt: Number(r.created_at || 0),
          lastActiveAt: Number(r.progress_updated_at || r.updated_at || 0),
          bookmarkCount: Array.isArray(bookmarks) ? bookmarks.length : 0,
          totalDzikir: Number(tasbih?.lifetimeTotal || 0),
          murotalSeconds: Number(r.murotal_seconds || 0),
        };
      });

      const [config, submissions] = await Promise.all([
        readAppConfig(env.DB),
        listSubmissionsFromDb(env.DB),
      ]);
      return jsonResponse(request, {
        ok: true,
        globalStats,
        totalCustomDzikir: Number(dzikirRow?.cnt || 0),
        users,
        submissions,
        ...config,
      });
    }

    if (path === '/api/admin/settings' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const now = Date.now();
      const statements = [];
      let changelogExplicitlySaved = false;
      const autoNotes = [];

      if (body.announcement && typeof body.announcement === 'object') {
        const cleanAnn = {
          enabled: Boolean(body.announcement.enabled),
          title: String(body.announcement.title || '').trim().slice(0, 140),
          message: String(body.announcement.message || '').trim().slice(0, 280),
        };
        if (cleanAnn.enabled && !cleanAnn.title) {
          return jsonResponse(request, { ok: false, error: 'INVALID_ANNOUNCEMENT' }, 400);
        }
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('announcement', JSON.stringify(cleanAnn), now)
        );
        autoNotes.push({
          title: 'Pengumuman Beranda Diperbarui',
          desc: cleanAnn.enabled
            ? `Banner aktif: ${cleanAnn.title}`
            : 'Banner pengumuman beranda dinonaktifkan.',
        });
      }

      if (body.changelog && typeof body.changelog === 'object') {
        const cleanLog = sanitizeChangelog(body.changelog);
        changelogExplicitlySaved = true;
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('changelog', JSON.stringify(cleanLog), now)
        );
      }

      if (Array.isArray(body.doaList)) {
        const cleanDoa = sanitizeDoaList(body.doaList);
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('doaList', JSON.stringify(cleanDoa), now)
        );
        autoNotes.push({
          title: 'Daftar Doa & Dzikir Diperbarui',
          desc: `Tersedia ${cleanDoa.length} doa pilihan pada menu Dzikir & Doa.`,
        });
      }

      if (body.support && typeof body.support === 'object') {
        const cleanSupport = sanitizeSupportConfig(body.support);
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('support', JSON.stringify(cleanSupport), now)
        );
        autoNotes.push({
          title: 'Informasi Support & Donasi Diperbarui',
          desc: cleanSupport.donationEnabled
            ? 'Teks dukungan dan kotak donasi telah diperbarui.'
            : 'Teks informasi dukungan LenteraAyat telah diperbarui.',
        });
      }

      if (body.memorial && typeof body.memorial === 'object') {
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('memorial', JSON.stringify(sanitizeMemorialConfig(body.memorial)), now)
        );
        autoNotes.push({
          title: 'Halaman Dedikasi & Sampul Diperbarui',
          desc: 'Teks dedikasi amal jariyah atau durasi tampilan sampul telah diperbarui.',
        });
      }

      if (Array.isArray(body.menuOrder)) {
        const cleanMenu = sanitizeMenuOrder(body.menuOrder);
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('menuOrder', JSON.stringify(cleanMenu), now)
        );
        const visibleCount = cleanMenu.filter((m) => m.enabled).length;
        autoNotes.push({
          title: 'Susunan Menu Ibadah & Belajar Diperbarui',
          desc: `Urutan dan label ${visibleCount} menu aktif telah disesuaikan.`,
        });
      }

      if (body.seo && typeof body.seo === 'object') {
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('seo', JSON.stringify(sanitizeSeoConfig(body.seo)), now)
        );
        autoNotes.push({
          title: 'Pengaturan SEO & Metadata Diperbarui',
          desc: 'Judul, deskripsi meta, atau konfigurasi situs telah diperbarui.',
        });
      }

      if (statements.length === 0) {
        return jsonResponse(request, { ok: false, error: 'NOTHING_TO_UPDATE' }, 400);
      }

      if (!changelogExplicitlySaved && autoNotes.length > 0) {
        const currentConfig = await readAppConfig(env.DB);
        const currentLog = sanitizeChangelog(currentConfig.changelog);
        if (currentLog.autoTrack !== false) {
          const today = new Date().toISOString().slice(0, 10);
          const nextItems = [...currentLog.items];
          for (const note of autoNotes) {
            const existingIdx = nextItems.findIndex(
              (it) => it.source === 'auto' && it.date === today && it.title === note.title
            );
            if (existingIdx >= 0) nextItems.splice(existingIdx, 1);
            nextItems.unshift({
              title: note.title.slice(0, 120),
              desc: note.desc.slice(0, 320),
              date: today,
              source: 'auto',
            });
          }
          statements.push(
            env.DB.prepare(
              `INSERT INTO la_app_settings (key, value_json, updated_at)
               VALUES (?, ?, ?)
               ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
            ).bind(
              'changelog',
              JSON.stringify({
                version: currentLog.version,
                autoTrack: true,
                items: nextItems.slice(0, 30),
              }),
              now
            )
          );
        }
      }

      await env.DB.batch(statements);
      const config = await readAppConfig(env.DB);
      return jsonResponse(request, { ok: true, ...config });
    }

    return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
  }

  return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectSeoIntoHtml(html, seo) {
  const tags = [];
  const addMeta = (attr, key, value) => {
    const v = String(value || '').trim();
    if (v) tags.push(`<meta ${attr}="${key}" content="${escapeHtmlAttr(v)}" />`);
  };
  const ogTitle = seo.ogTitle || seo.siteTitle;
  const ogDesc = seo.ogDescription || seo.metaDescription;
  const twTitle = seo.twitterTitle || ogTitle;
  const twDesc = seo.twitterDescription || ogDesc;
  const twImg = seo.twitterImageUrl || seo.ogImageUrl;

  addMeta('name', 'description', seo.metaDescription);
  addMeta('name', 'keywords', seo.metaKeywords);
  addMeta('name', 'author', seo.author);
  addMeta('name', 'robots', seo.robots);
  addMeta('name', 'theme-color', seo.themeColor);
  if (seo.canonicalUrl) tags.push(`<link rel="canonical" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`);
  addMeta('property', 'og:type', seo.ogType);
  addMeta('property', 'og:site_name', seo.ogSiteName);
  addMeta('property', 'og:locale', seo.ogLocale);
  if (seo.canonicalUrl) addMeta('property', 'og:url', seo.canonicalUrl);
  addMeta('property', 'og:title', ogTitle);
  addMeta('property', 'og:description', ogDesc);
  addMeta('property', 'og:image', seo.ogImageUrl);
  addMeta('name', 'twitter:card', seo.twitterCard);
  addMeta('name', 'twitter:site', seo.twitterSite);
  addMeta('name', 'twitter:title', twTitle);
  addMeta('name', 'twitter:description', twDesc);
  addMeta('name', 'twitter:image', twImg);
  addMeta('name', 'google-site-verification', seo.googleSiteVerification);
  addMeta('name', 'msvalidate.01', seo.bingSiteVerification);
  addMeta('name', 'yandex-verification', seo.yandexVerification);
  if (seo.adsenseEnabled && ADSENSE_ID_RE.test(seo.adsenseClientId)) {
    addMeta('name', 'google-adsense-account', seo.adsenseClientId);
    tags.push(
      `<script id="la-adsense-script" async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(seo.adsenseClientId)}" crossorigin="anonymous"></script>`
    );
  }
  if (seo.adManagerEnabled && AD_MANAGER_NETWORK_RE.test(seo.adManagerNetworkCode)) {
    const sraLine = seo.adManagerSingleRequest ? 'googletag.pubads().enableSingleRequest();' : '';
    const collapseLine = seo.adManagerCollapseEmptyDivs ? 'googletag.pubads().collapseEmptyDivs();' : '';
    tags.push(
      `<script id="la-gam-gpt" async src="https://securepubads.g.doubleclick.net/tag/js/gpt.js" crossorigin="anonymous"></script>`,
      `<script id="la-gam-init">window.googletag=window.googletag||{cmd:[]};googletag.cmd.push(function(){${sraLine}${collapseLine}googletag.enableServices();});</script>`
    );
  }
  if (seo.enableJsonLd) {
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: seo.ogSiteName || seo.siteTitle,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'All',
      inLanguage: seo.language || 'id',
      ...(seo.canonicalUrl ? { url: seo.canonicalUrl } : {}),
      description: seo.metaDescription,
      ...(seo.ogImageUrl ? { image: seo.ogImageUrl } : {}),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'IDR' },
    };
    const safeJson = JSON.stringify(schema).replace(/</g, '\\u003c');
    tags.push(`<script id="la-jsonld" type="application/ld+json">${safeJson}</script>`);
  }

  const out = html
    .replace(/<html lang="[^"]*">/i, `<html lang="${escapeHtmlAttr(seo.language || 'id')}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(seo.siteTitle)}</title>`)
    .replace(/<meta\s+(?:name|property)="(?:description|keywords|author|robots|theme-color|og:[^"]+|twitter:[^"]+|google-site-verification|msvalidate\.01|yandex-verification|google-adsense-account)"[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<script\s+id="la-jsonld"[^>]*>[\s\S]*?<\/script>\s*/gi, '')
    .replace(/<script\s+id="la-adsense-script"[^>]*><\/script>\s*/gi, '')
    .replace(/<script\s+id="la-gam-gpt"[^>]*><\/script>\s*/gi, '')
    .replace(/<script\s+id="la-gam-init"[^>]*>[\s\S]*?<\/script>\s*/gi, '');
  return out.replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
}

async function readSeoSafe(db) {
  try {
    const config = await readAppConfig(db);
    return config.seo || sanitizeSeoConfig(null);
  } catch {
    return sanitizeSeoConfig(null);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        const res = await handleApi(request, env, url.pathname);
        return applyCorsHeaders(res, request, env);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const errRes = jsonResponse(
          request,
          {
            ok: false,
            error: 'SERVER_ERROR',
            detail: msg ? msg.slice(0, 180) : 'Terjadi gangguan pada server.',
          },
          500
        );
        return applyCorsHeaders(errRes, request, env);
      }
    }

    if (url.pathname === '/robots.txt' && request.method === 'GET') {
      const seo = await readSeoSafe(env.DB);
      const base = (seo.canonicalUrl || url.origin).replace(/\/+$/, '');
      return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    if (url.pathname === '/sitemap.xml' && request.method === 'GET') {
      const seo = await readSeoSafe(env.DB);
      const base = (seo.canonicalUrl || url.origin).replace(/\/+$/, '');
      const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${escapeHtmlAttr(`${base}/`)}</loc>\n` +
        `    <changefreq>daily</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`;
      return new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    if (url.pathname === '/ads.txt' && request.method === 'GET') {
      const seo = await readSeoSafe(env.DB);
      const custom = sanitizeAdsTxtContent(seo.adsTxtContent);
      const hasValidAdsense = Boolean(seo.adsenseEnabled && ADSENSE_ID_RE.test(seo.adsenseClientId));
      const pubId = hasValidAdsense ? seo.adsenseClientId.replace(/^ca-/i, '') : '';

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
      return new Response(`${lines.join('\n')}\n`, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      });
    }

    if (request.method === 'GET') {
      const gMatch = url.pathname.match(/^\/(google[a-zA-Z0-9_-]{4,64}\.html)$/i);
      if (gMatch?.[1]) {
        const seo = await readSeoSafe(env.DB);
        const requestedFile = gMatch[1].toLowerCase();
        const configuredFile = (seo.googleHtmlVerificationFile || '').toLowerCase();
        if (configuredFile && requestedFile === configuredFile) {
          return new Response(`google-site-verification: ${configuredFile}`, {
            status: 200,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          });
        }
      }
    }

    if (env?.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      const contentType = assetRes.headers.get('content-type') || '';
      if (
        request.method === 'GET' &&
        assetRes.status === 200 &&
        contentType.includes('text/html')
      ) {
        try {
          const rawHtml = await assetRes.text();
          const seo = await readSeoSafe(env.DB);
          const injected = injectSeoIntoHtml(rawHtml, seo);
          const headers = new Headers(assetRes.headers);
          headers.set('Content-Type', 'text/html; charset=utf-8');
          headers.set('Cache-Control', 'no-cache');
          return new Response(injected, {
            status: assetRes.status,
            headers,
          });
        } catch {
          return assetRes;
        }
      }
      return assetRes;
    }
    return new Response('Assets binding not configured', { status: 500 });
  },
};
