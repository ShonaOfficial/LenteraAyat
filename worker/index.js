// Unified Backend Worker for Lentera Ayat
// - Serves /api/* backed by D1 database (binding: DB) + Google OAuth (GOOGLE_CLIENT_ID)
// - Enforces server-side session and admin email verification on /api/admin/*
// - Serves static frontend assets from ./dist via env.ASSETS

import {
  computeWorkerLevel,
  executeWorkerClaimAllQuests,
  executeWorkerClaimQuest,
  mergeAuthoritativeQuestState,
} from './questValidation.js';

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
  version: '0.0.5',
  autoTrack: true,
  items: [
    {
      title: 'Album Foto, Hapus & Privasi Foto Profil / Sampul',
      desc: 'Tersedia tab Album Foto di halaman Profil untuk menyimpan riwayat foto profil dan sampul (dengan filter Semua, Foto Profil, Sampul), pratinjau penuh, jadikan aktif, hapus foto, serta pengaturan privasi Publik atau Hanya Saya untuk foto profil, sampul, album, dan masing-masing foto.',
      date: '2026-12-31',
      source: 'auto',
    },
    {
      title: 'Berbagi Doa & Dzikir Kustom di Profil & Publik',
      desc: 'Pengguna dapat memilih membagikan doa dan dzikir kustom ke profil atau publik (atau hanya pribadi), melihat serta menyimpan kiriman pengguna lain melalui tab Doa & Dzikir di Profil dan tab Dari Pengguna, serta mengajukan doa/dzikir milik pengguna lain menjadi permanen untuk disetujui admin.',
      date: '2026-12-31',
      source: 'auto',
    },
    {
      title: 'Sinkronisasi Tema Otomatis (Terbit/Terbenam & Sistem)',
      desc: 'Pengaturan tema kini mendukung opsi sinkronisasi otomatis mengikuti waktu matahari terbit/terbenam atau tema sistem perangkat, serta merapikan indikator teks status di halaman Detail Doa dan Pesan.',
      date: '2026-12-31',
      source: 'auto',
    },
    {
      title: 'Adzan Otomatis & Notifikasi HP/Desktop',
      desc: 'Penambahan suara adzan otomatis tepat pada jam sholat lengkap dengan notifikasi perangkat HP maupun desktop.',
      date: '2026-12-30',
      source: 'auto',
    },
    {
      title: 'Pencarian Langsung (Live Search) & Animasi Ikon',
      desc: 'Tersedia tombol dan bilah live search di header untuk mencari ayat, doa, dzikir, dan konten lainnya secara langsung, selaras dengan warna tema aktif serta dilengkapi animasi ikon notifikasi, pesan, dan pencarian.',
      date: '2026-12-30',
      source: 'auto',
    },
    {
      title: 'Edit Foto Profil & Sampul di Halaman Profil',
      desc: 'Pengguna kini dapat mengganti atau menghapus foto profil dan foto sampul (banner) langsung dari halaman Profil dengan kompresi otomatis tanpa perlu berpindah ke Pengaturan.',
      date: '2026-12-29',
      source: 'auto',
    },
    {
      title: 'Tema Glass Neumorphism, Pemilih Kubah & QR Code',
      desc: 'Pilihan tema di Pengaturan kini tampil sebagai kartu kubah ringkas, nama tema diperjelas menjadi Glass Neumorphism dengan tampilan kaca toska yang kontras dari Mode Malam, serta peningkatan ukuran dan ketajaman QR Code kartu kutipan agar lebih mudah dipindai.',
      date: '2026-12-29',
      source: 'auto',
    },
    {
      title: 'Menu Jadwal Sunnah Bekam',
      desc: 'Tersedia menu baru daftar jadwal Sunnah bekam (tanggal 17, 19, dan 21 Hijriah) lengkap dengan tanggal Masehi & Hijriah, koreksi ±1/±2 hari Kemenag RI, penanda hari utama (Senin, Selasa, Kamis), panduan dalil & titik bekam, serta pencatat Log Bekam pribadi.',
      date: '2026-12-28',
      source: 'auto',
    },
    {
      title: 'Ayat Harian, Doa Harian & Murottal',
      desc: 'Tersedia kartu Ayat Harian (lengkap dengan warna Tajwid & sorotan Tartil per kata) dan Doa Harian di Beranda beserta murottal Qari pilihan, mode ulangi, navigasi harian/acak, berbagi gambar, tautan langsung ke Mushaf rujukan, serta pencatatan akurat ke statistik murottal.',
      date: '2026-12-25',
      source: 'auto',
    },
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
  headerSubtitle: 'Dedikasi untuk ayah tercinta alm. Kamri bin Jawani',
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
    headerSubtitle: String(obj.headerSubtitle || DEFAULT_MEMORIAL.headerSubtitle)
      .trim()
      .slice(0, 140),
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
      cover_picture TEXT DEFAULT '',
      picture_customized INTEGER NOT NULL DEFAULT 0,
      name_customized INTEGER NOT NULL DEFAULT 0,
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
      arab TEXT NOT NULL DEFAULT '',
      latin TEXT NOT NULL DEFAULT '',
      arti TEXT NOT NULL DEFAULT '',
      target INTEGER NOT NULL DEFAULT 33,
      kind TEXT NOT NULL DEFAULT 'dzikir',
      visibility TEXT NOT NULL DEFAULT 'private',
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
    `CREATE TABLE IF NOT EXISTS la_social_likes (
      item_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (item_id, user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_social_likes_item ON la_social_likes(item_id)`,
    `CREATE TABLE IF NOT EXISTS la_social_shares (
      item_id TEXT PRIMARY KEY,
      share_count INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS la_social_comments (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL,
      item_kind TEXT NOT NULL DEFAULT 'doa',
      parent_id TEXT NOT NULL DEFAULT '',
      root_id TEXT NOT NULL DEFAULT '',
      reply_to_user_id TEXT NOT NULL DEFAULT '',
      reply_to_name TEXT NOT NULL DEFAULT '',
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL DEFAULT '',
      author_picture TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_social_comments_item ON la_social_comments(item_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS la_comment_reports (
      id TEXT PRIMARY KEY,
      comment_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      item_kind TEXT NOT NULL DEFAULT 'doa',
      comment_content TEXT NOT NULL DEFAULT '',
      comment_author_id TEXT NOT NULL DEFAULT '',
      comment_author_name TEXT NOT NULL DEFAULT '',
      reporter_id TEXT NOT NULL,
      reporter_name TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at INTEGER NOT NULL DEFAULT 0,
      resolved_at INTEGER NOT NULL DEFAULT 0,
      UNIQUE (comment_id, reporter_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_comment_reports_status ON la_comment_reports(status, created_at)`,
    `CREATE TABLE IF NOT EXISTS la_social_comment_likes (
      comment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (comment_id, user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_comment_likes_comment ON la_social_comment_likes(comment_id)`,
    `CREATE TABLE IF NOT EXISTS la_direct_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT 0,
      read_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_dm_conv ON la_direct_messages(conversation_id, created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_la_dm_recipient ON la_direct_messages(recipient_id, read_at)`,
    `CREATE TABLE IF NOT EXISTS la_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      actor_id TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL DEFAULT '',
      actor_picture TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      target_kind TEXT NOT NULL DEFAULT '',
      target_item_id TEXT NOT NULL DEFAULT '',
      target_peer_id TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_notifications_user ON la_notifications(user_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS la_user_moderation (
      user_id TEXT PRIMARY KEY,
      comment_ban_until INTEGER NOT NULL DEFAULT 0,
      dm_ban_until INTEGER NOT NULL DEFAULT 0,
      ban_reason TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS la_user_name_changes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      old_name TEXT NOT NULL DEFAULT '',
      new_name TEXT NOT NULL DEFAULT '',
      changed_by TEXT NOT NULL DEFAULT 'user',
      created_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_name_changes_user ON la_user_name_changes(user_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS la_profile_reports (
      id TEXT PRIMARY KEY,
      reported_user_id TEXT NOT NULL,
      reported_user_name TEXT NOT NULL DEFAULT '',
      reported_user_email TEXT NOT NULL DEFAULT '',
      reported_user_picture TEXT NOT NULL DEFAULT '',
      reporter_id TEXT NOT NULL,
      reporter_name TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at INTEGER NOT NULL DEFAULT 0,
      resolved_at INTEGER NOT NULL DEFAULT 0,
      UNIQUE (reported_user_id, reporter_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_profile_reports_status ON la_profile_reports(status, created_at)`,
    `CREATE TABLE IF NOT EXISTS la_conversation_settings (
      conversation_id TEXT PRIMARY KEY,
      auto_delete TEXT NOT NULL DEFAULT 'default',
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS la_user_blocks (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (blocker_id, blocked_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_user_blocks_blocked ON la_user_blocks(blocked_id)`,
    `CREATE TABLE IF NOT EXISTS la_friendships (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      addressee_id TEXT NOT NULL,
      pair_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_friendships_requester ON la_friendships(requester_id, status)`,
    `CREATE INDEX IF NOT EXISTS idx_la_friendships_addressee ON la_friendships(addressee_id, status)`,
    `CREATE TABLE IF NOT EXISTS la_profile_posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      item_kind TEXT NOT NULL DEFAULT 'doa',
      item_id TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      arab TEXT NOT NULL DEFAULT '',
      latin TEXT NOT NULL DEFAULT '',
      arti TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      surah_no INTEGER NOT NULL DEFAULT 0,
      ayat_no INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (author_id) REFERENCES la_users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_profile_posts_author ON la_profile_posts(author_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS la_profile_photos (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'avatar',
      url TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public',
      created_at INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_la_profile_photos_user ON la_profile_photos(user_id, created_at)`,
  ];
  await db.batch(statements.map((sql) => db.prepare(sql)));
  // Safe additive migrations for existing D1 databases
  try {
    await db.prepare('ALTER TABLE la_users ADD COLUMN picture_customized INTEGER NOT NULL DEFAULT 0').run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare('ALTER TABLE la_users ADD COLUMN name_customized INTEGER NOT NULL DEFAULT 0').run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare("ALTER TABLE la_users ADD COLUMN social_settings_json TEXT NOT NULL DEFAULT '{}'").run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare("ALTER TABLE la_users ADD COLUMN cover_picture TEXT DEFAULT ''").run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare("ALTER TABLE la_custom_dzikir ADD COLUMN kind TEXT NOT NULL DEFAULT 'dzikir'").run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare("ALTER TABLE la_custom_dzikir ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'").run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare("ALTER TABLE la_profile_photos ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'").run();
  } catch {
    // Column already exists
  }
  try {
    await db
      .prepare('CREATE INDEX IF NOT EXISTS idx_la_custom_dzikir_visibility ON la_custom_dzikir(visibility, created_at)')
      .run();
  } catch {
    // Index already exists or skipped
  }
  schemaInitialized = true;
}

function normalizeDzikirVisibility(val) {
  if (val === 'public' || val === 'profile' || val === 'private') return val;
  return 'private';
}

function normalizeDzikirKind(val, id = '') {
  if (val === 'doa' || val === 'dzikir') return val;
  return String(id || '').startsWith('custom_doa_') ? 'doa' : 'dzikir';
}

const DEFAULT_COMMUNITY = {
  commentsEnabled: true,
  dmEnabled: true,
  allowUsernameChange: true,
  usernameChangeLimit: 2,
  usernameChangePeriod: 'month',
  chatAutoDelete: 'off',
  commentsInitialCount: 5,
  repliesInitialCount: 2,
  commentsLoadMoreStep: 5,
};
const VALID_CHAT_AUTO_DELETE = new Set(['off', '24h', '3d', '7d', '14d', '30d']);
const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const QR_HEX_RE = /^[0-9A-Fa-f]{6}$/;
const QR_ECC_SET = new Set(['L', 'M', 'Q', 'H']);
const QR_LOGO_SHAPE_SET = new Set(['rounded', 'circle', 'square']);
const QR_LOGO_PRESET_RE = /^[a-zA-Z0-9_-]{1,40}$/;
const QR_LOGO_SIZE_RE = /^(0?\.\d{1,3}|\d{1,3})$/;
const MAX_QR_LOGO_DATA_URL_LEN = 250000;
const DEFAULT_QR_CONFIG = {
  enabled: true,
  apiBaseUrl: 'https://gariskode.my.id/api/qr',
  showLogo: true,
  logoUrl: '',
  logoPreset: '',
  logoSize: '18',
  logoShape: 'rounded',
  size: 480,
  fg: '06211F',
  bg: 'FFFFFF',
  ecc: 'H',
  apiKey: '',
};

function sanitizeQrLogoUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('data:')) {
    if (s.length <= MAX_QR_LOGO_DATA_URL_LEN && SAFE_QRIS_DATA_URL_RE.test(s)) {
      return s;
    }
    return '';
  }
  return sanitizeSafeUrl(s);
}

function sanitizeQrLogoPreset(raw) {
  const s = String(raw || '').trim();
  return QR_LOGO_PRESET_RE.test(s) ? s : '';
}

function sanitizeQrLogoSize(raw) {
  const s = String(raw ?? '').trim();
  if (!s || !QR_LOGO_SIZE_RE.test(s)) return '';
  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0) return '';
  // GarisKode expects integer percentage (12-22). Convert legacy decimal inputs like 0.18 -> 18.
  const pct = num < 1 ? Math.round(num * 100) : Math.round(num);
  return String(Math.max(12, Math.min(22, pct)));
}

function sanitizeQrLogoShape(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return QR_LOGO_SHAPE_SET.has(s) ? s : 'rounded';
}

function qrHexLuminance(hex) {
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const ch = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function ensureQrContrast(fgHex, bgHex) {
  const fg = sanitizeQrHex(fgHex, DEFAULT_QR_CONFIG.fg);
  const bg = sanitizeQrHex(bgHex, DEFAULT_QR_CONFIG.bg);
  const lFg = qrHexLuminance(fg);
  const lBg = qrHexLuminance(bg);
  const ratio = (Math.max(lFg, lBg) + 0.05) / (Math.min(lFg, lBg) + 0.05);
  if (ratio < 4.5 || lFg >= lBg) {
    return { fg: '06211F', bg: 'FFFFFF' };
  }
  return { fg, bg };
}

function buildQrUpstreamUrl(baseUrl, data, opts = {}) {
  const hasLogo = Boolean(opts.logo || opts.logoPreset);
  const params = new URLSearchParams({
    data,
    format: opts.format || 'png',
    size: String(opts.size || 480),
    fg: opts.fg || '06211F',
    bg: opts.bg || 'FFFFFF',
    ecc: hasLogo ? 'H' : opts.ecc || 'M',
  });
  if (opts.logoPreset) params.set('logoPreset', opts.logoPreset);
  if (opts.logo) params.set('logo', opts.logo);
  if (opts.logoSize && hasLogo) params.set('logoSize', String(opts.logoSize));
  if (opts.logoShape && hasLogo) params.set('logoShape', opts.logoShape);
  return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${params.toString()}`;
}

function sanitizeQrHex(raw, fallback) {
  const cleaned = String(raw || '').replace(/^#/, '').trim().toUpperCase();
  return QR_HEX_RE.test(cleaned) ? cleaned : fallback;
}

function sanitizeQrBaseUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return DEFAULT_QR_CONFIG.apiBaseUrl;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '').slice(0, 240);
    }
  } catch {
    // Invalid URL falls back to default
  }
  return DEFAULT_QR_CONFIG.apiBaseUrl;
}

function sanitizeQrStoredConfig(raw, existing) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const prev = existing && typeof existing === 'object' ? existing : DEFAULT_QR_CONFIG;
  const rawSize = Number(obj.size ?? prev.size);
  const size = Number.isFinite(rawSize)
    ? Math.max(120, Math.min(500, Math.round(rawSize)))
    : DEFAULT_QR_CONFIG.size;
  const rawEcc = String(obj.ecc || prev.ecc || 'H').toUpperCase();
  const ecc = QR_ECC_SET.has(rawEcc) ? rawEcc : 'H';

  let apiKey = typeof prev.apiKey === 'string' ? prev.apiKey : '';
  if (obj.clearApiKey === true) {
    apiKey = '';
  } else if (typeof obj.apiKey === 'string' && obj.apiKey.trim()) {
    apiKey = obj.apiKey.trim().replace(/[\r\n]/g, '').slice(0, 200);
  }

  return {
    enabled: obj.enabled !== undefined ? Boolean(obj.enabled) : prev.enabled !== false,
    apiBaseUrl: sanitizeQrBaseUrl(obj.apiBaseUrl ?? prev.apiBaseUrl),
    showLogo: obj.showLogo !== undefined ? Boolean(obj.showLogo) : prev.showLogo !== false,
    logoUrl: obj.logoUrl !== undefined ? sanitizeQrLogoUrl(obj.logoUrl) : sanitizeQrLogoUrl(prev.logoUrl),
    logoPreset:
      obj.logoPreset !== undefined
        ? sanitizeQrLogoPreset(obj.logoPreset)
        : sanitizeQrLogoPreset(prev.logoPreset),
    logoSize:
      obj.logoSize !== undefined
        ? sanitizeQrLogoSize(obj.logoSize)
        : sanitizeQrLogoSize(prev.logoSize),
    logoShape:
      obj.logoShape !== undefined
        ? sanitizeQrLogoShape(obj.logoShape)
        : sanitizeQrLogoShape(prev.logoShape),
    size,
    fg: sanitizeQrHex(obj.fg ?? prev.fg, DEFAULT_QR_CONFIG.fg),
    bg: sanitizeQrHex(obj.bg ?? prev.bg, DEFAULT_QR_CONFIG.bg),
    ecc,
    apiKey,
  };
}

function toPublicQrConfig(stored, envKey = '') {
  const clean = sanitizeQrStoredConfig(stored, DEFAULT_QR_CONFIG);
  const effectiveKey = clean.apiKey || String(envKey || '').trim();
  return {
    enabled: clean.enabled,
    apiBaseUrl: clean.apiBaseUrl,
    showLogo: clean.showLogo,
    logoUrl: clean.logoUrl,
    logoPreset: clean.logoPreset,
    logoSize: clean.logoSize,
    logoShape: clean.logoShape,
    size: clean.size,
    fg: clean.fg,
    bg: clean.bg,
    ecc: clean.ecc,
    hasApiKey: Boolean(effectiveKey),
  };
}

function toAdminQrConfig(stored, envKey = '') {
  const pub = toPublicQrConfig(stored, envKey);
  const clean = sanitizeQrStoredConfig(stored, DEFAULT_QR_CONFIG);
  const effectiveKey = clean.apiKey || String(envKey || '').trim();
  return {
    ...pub,
    apiKeyPreview: effectiveKey
      ? effectiveKey.length > 6
        ? `••••${effectiveKey.slice(-4)}`
        : '••••'
      : '',
  };
}

async function readQrStoredConfig(db) {
  const row = await db.prepare('SELECT value_json FROM la_app_settings WHERE key = ?').bind('qr').first();
  return sanitizeQrStoredConfig(safeJsonParse(row?.value_json, null), DEFAULT_QR_CONFIG);
}
const DEFAULT_PUBLISHER = {
  siteName: 'Lentera Ayat',
  siteUrl: 'https://lentera-ayat.vercel.app',
  contactEmail: '',
  contactNote: 'Kami berupaya membalas pesan yang masuk dalam waktu 1–3 hari kerja.',
  footerText:
    "© 2026 LenteraAyat • Mushaf Al-Qur'an Digital & Edukasi Ibadah Berbahasa Indonesia",
  supportBannerTitle: 'Gratis Tanpa Biaya Langganan',
  supportBannerBody:
    'Seluruh fitur utama LenteraAyat dapat diakses gratis tanpa biaya langganan. Jika Anda ingin mendukung operasional server dan pengembangan konten edukasi, silakan kunjungi menu Support.',
  showGuidesSection: true,
  showPolicyFooter: true,
  aboutTitle: 'Tentang Lentera Ayat',
  aboutBody: '',
  privacyTitle: 'Kebijakan Privasi',
  privacyBody: '',
  termsTitle: 'Syarat & Ketentuan serta Disclaimer',
  termsBody: '',
  tajwidTitle: 'Panduan Lengkap Ilmu Tajwid Dasar untuk Pemula',
  tajwidBody: '',
  sholatTitle: 'Panduan Sholat Fardhu, Wudhu & Dzikir Sesudah Sholat',
  sholatBody: '',
  updatedAt: '',
};

function sanitizePublisherText(raw, fallback, maxLen) {
  const val = raw === undefined || raw === null ? fallback : String(raw);
  return val
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizePublisherConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawEmail = sanitizePublisherText(obj.contactEmail, '', 160);
  const contactEmail = rawEmail && CONTACT_EMAIL_RE.test(rawEmail) ? rawEmail : '';
  const rawUrl = sanitizePublisherText(obj.siteUrl, DEFAULT_PUBLISHER.siteUrl, 240);
  let siteUrl = DEFAULT_PUBLISHER.siteUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      siteUrl = parsed.toString().replace(/\/$/, '');
    }
  } catch {
    siteUrl = DEFAULT_PUBLISHER.siteUrl;
  }
  return {
    siteName: sanitizePublisherText(obj.siteName, DEFAULT_PUBLISHER.siteName, 80) || DEFAULT_PUBLISHER.siteName,
    siteUrl,
    contactEmail,
    contactNote: sanitizePublisherText(obj.contactNote, DEFAULT_PUBLISHER.contactNote, 280),
    footerText: sanitizePublisherText(obj.footerText, DEFAULT_PUBLISHER.footerText, 240) || DEFAULT_PUBLISHER.footerText,
    supportBannerTitle:
      sanitizePublisherText(obj.supportBannerTitle, DEFAULT_PUBLISHER.supportBannerTitle, 100) ||
      DEFAULT_PUBLISHER.supportBannerTitle,
    supportBannerBody: sanitizePublisherText(
      obj.supportBannerBody,
      DEFAULT_PUBLISHER.supportBannerBody,
      360
    ),
    showGuidesSection: obj.showGuidesSection !== false,
    showPolicyFooter: obj.showPolicyFooter !== false,
    aboutTitle: sanitizePublisherText(obj.aboutTitle, DEFAULT_PUBLISHER.aboutTitle, 140) || DEFAULT_PUBLISHER.aboutTitle,
    aboutBody: sanitizePublisherText(obj.aboutBody, DEFAULT_PUBLISHER.aboutBody, 12000),
    privacyTitle: sanitizePublisherText(obj.privacyTitle, DEFAULT_PUBLISHER.privacyTitle, 140) || DEFAULT_PUBLISHER.privacyTitle,
    privacyBody: sanitizePublisherText(obj.privacyBody, DEFAULT_PUBLISHER.privacyBody, 12000),
    termsTitle: sanitizePublisherText(obj.termsTitle, DEFAULT_PUBLISHER.termsTitle, 140) || DEFAULT_PUBLISHER.termsTitle,
    termsBody: sanitizePublisherText(obj.termsBody, DEFAULT_PUBLISHER.termsBody, 12000),
    tajwidTitle: sanitizePublisherText(obj.tajwidTitle, DEFAULT_PUBLISHER.tajwidTitle, 140) || DEFAULT_PUBLISHER.tajwidTitle,
    tajwidBody: sanitizePublisherText(obj.tajwidBody, DEFAULT_PUBLISHER.tajwidBody, 12000),
    sholatTitle: sanitizePublisherText(obj.sholatTitle, DEFAULT_PUBLISHER.sholatTitle, 140) || DEFAULT_PUBLISHER.sholatTitle,
    sholatBody: sanitizePublisherText(obj.sholatBody, DEFAULT_PUBLISHER.sholatBody, 12000),
    updatedAt: sanitizePublisherText(obj.updatedAt, '', 40),
  };
}
const PERMANENT_BAN_TS = 4102444800000;

function sanitizeChatAutoDelete(raw) {
  const s = String(raw || '').trim();
  return VALID_CHAT_AUTO_DELETE.has(s) ? s : 'off';
}

function getChatAutoDeleteMs(option) {
  if (option === '24h') return 24 * 60 * 60 * 1000;
  if (option === '3d') return 3 * 24 * 60 * 60 * 1000;
  if (option === '7d') return 7 * 24 * 60 * 60 * 1000;
  if (option === '14d') return 14 * 24 * 60 * 60 * 1000;
  if (option === '30d') return 30 * 24 * 60 * 60 * 1000;
  return 0;
}

async function pruneExpiredDirectMessagesDb(db, community, onlyConvId = '') {
  const now = Date.now();
  const defaultMs = getChatAutoDeleteMs(sanitizeChatAutoDelete(community?.chatAutoDelete));
  if (onlyConvId) {
    const row = await db.prepare('SELECT auto_delete FROM la_conversation_settings WHERE conversation_id = ? LIMIT 1').bind(onlyConvId).first();
    const setting = String(row?.auto_delete || 'default');
    const ms = setting !== 'default' && VALID_CHAT_AUTO_DELETE.has(setting)
      ? getChatAutoDeleteMs(setting)
      : defaultMs;
    if (ms > 0) {
      await db.prepare('DELETE FROM la_direct_messages WHERE conversation_id = ? AND created_at < ?')
        .bind(onlyConvId, now - ms)
        .run();
    }
    return setting === 'default' || !VALID_CHAT_AUTO_DELETE.has(setting) ? 'default' : setting;
  }
  const overridesRes = await db.prepare('SELECT conversation_id, auto_delete FROM la_conversation_settings').all();
  const overrides = overridesRes.results || [];
  const overriddenIds = [];
  for (const r of overrides) {
    const cid = String(r.conversation_id || '');
    const s = String(r.auto_delete || 'default');
    if (!cid || s === 'default' || !VALID_CHAT_AUTO_DELETE.has(s)) continue;
    overriddenIds.push(cid);
    const ms = getChatAutoDeleteMs(s);
    if (ms > 0) {
      await db.prepare('DELETE FROM la_direct_messages WHERE conversation_id = ? AND created_at < ?')
        .bind(cid, now - ms)
        .run();
    }
  }
  if (defaultMs > 0) {
    if (overriddenIds.length === 0) {
      await db.prepare('DELETE FROM la_direct_messages WHERE created_at < ?').bind(now - defaultMs).run();
    } else {
      const placeholders = overriddenIds.map(() => '?').join(',');
      await db.prepare(
        `DELETE FROM la_direct_messages WHERE created_at < ? AND conversation_id NOT IN (${placeholders})`
      ).bind(now - defaultMs, ...overriddenIds).run();
    }
  }
  return 'default';
}

function sanitizeCommunityConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const periodRaw = String(obj.usernameChangePeriod || DEFAULT_COMMUNITY.usernameChangePeriod);
  const usernameChangePeriod = periodRaw === 'day' || periodRaw === 'year' ? periodRaw : 'month';
  const rawLimit = Number(obj.usernameChangeLimit);
  const usernameChangeLimit = Number.isFinite(rawLimit)
    ? Math.max(0, Math.min(100, Math.floor(rawLimit)))
    : DEFAULT_COMMUNITY.usernameChangeLimit;
  const chatAutoDelete = sanitizeChatAutoDelete(obj.chatAutoDelete);
  const rawInitComments = Number(obj.commentsInitialCount);
  const commentsInitialCount = Number.isFinite(rawInitComments)
    ? Math.max(1, Math.min(50, Math.floor(rawInitComments)))
    : DEFAULT_COMMUNITY.commentsInitialCount;
  const rawInitReplies = Number(obj.repliesInitialCount);
  const repliesInitialCount = Number.isFinite(rawInitReplies)
    ? Math.max(0, Math.min(20, Math.floor(rawInitReplies)))
    : DEFAULT_COMMUNITY.repliesInitialCount;
  const rawLoadStep = Number(obj.commentsLoadMoreStep);
  const commentsLoadMoreStep = Number.isFinite(rawLoadStep)
    ? Math.max(1, Math.min(50, Math.floor(rawLoadStep)))
    : DEFAULT_COMMUNITY.commentsLoadMoreStep;
  return {
    commentsEnabled: obj.commentsEnabled !== false,
    dmEnabled: obj.dmEnabled !== false,
    allowUsernameChange: obj.allowUsernameChange !== false,
    usernameChangeLimit,
    usernameChangePeriod,
    chatAutoDelete,
    commentsInitialCount,
    repliesInitialCount,
    commentsLoadMoreStep,
  };
}

const DEFAULT_LEVELING = {
  enabled: true,
  maxLevel: 100,
  baseXp: 100,
  stepXp: 35,
  customQuests: [],
  disabledBuiltinQuestIds: [],
  builtinQuestOverrides: {},
};

const VALID_WORKER_QUEST_CATEGORIES = new Set([
  'login',
  'dzikir',
  'murottal',
  'surah',
  'ruqyah',
  'dzikir_item',
  'like',
  'share',
  'comment',
]);

function sanitizeWorkerStartTime(raw) {
  const val = String(raw || '').trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) return undefined;
  return val;
}

function sanitizeWorkerQuestDefinition(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 90);
  if (!title) return null;

  const period = raw.period === 'weekly' ? 'weekly' : 'daily';
  const rawCategory = String(raw.category || 'murottal');
  const category = VALID_WORKER_QUEST_CATEGORIES.has(rawCategory) ? rawCategory : 'murottal';
  const rawShareKind = String(raw.targetShareKind || '');
  const targetShareKind =
    category === 'share'
      ? rawShareKind === 'surah' || rawShareKind === 'doa' || rawShareKind === 'dzikir'
        ? rawShareKind
        : 'any'
      : undefined;

  const allowSurah =
    category === 'surah' || (category === 'share' && targetShareKind === 'surah');
  const rawSurah = Math.floor(Number(raw.targetSurah));
  const targetSurah =
    allowSurah && Number.isFinite(rawSurah) && rawSurah >= 1 && rawSurah <= 114
      ? rawSurah
      : undefined;

  const rawFrom = Math.floor(Number(raw.targetAyatFrom));
  const targetAyatFrom =
    targetSurah && Number.isFinite(rawFrom) && rawFrom >= 1 && rawFrom <= 286
      ? rawFrom
      : undefined;

  const rawTo = Math.floor(Number(raw.targetAyatTo));
  const targetAyatTo =
    targetAyatFrom && Number.isFinite(rawTo) && rawTo >= targetAyatFrom && rawTo <= 286
      ? rawTo
      : targetAyatFrom;

  const requireFullSurah = category === 'surah' && Boolean(raw.requireFullSurah);

  const unit =
    category === 'login'
      ? 'days'
      : requireFullSurah ||
          category === 'dzikir' ||
          category === 'dzikir_item' ||
          category === 'like' ||
          category === 'share' ||
          category === 'comment'
        ? 'count'
        : 'seconds';

  const rawTarget = Math.floor(Number(raw.target));
  const defaultTarget = requireFullSurah
    ? 1
    : unit === 'seconds'
      ? 300
      : unit === 'count'
        ? 33
        : 1;
  const maxTarget =
    requireFullSurah && !targetSurah
      ? 114
      : unit === 'seconds'
        ? 86400
        : unit === 'count'
          ? 100000
          : 7;
  const target = Number.isFinite(rawTarget)
    ? Math.max(1, Math.min(maxTarget, rawTarget))
    : defaultTarget;

  const rawXp = Math.floor(Number(raw.rewardXp));
  const rewardXp = Number.isFinite(rawXp) ? Math.max(5, Math.min(10000, rawXp)) : 50;

  const rawId = String(raw.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const id = rawId || `custom_q_${Date.now()}_${idx}`;

  const targetDzikirId =
    category === 'dzikir_item'
      ? String(raw.targetDzikirId || '').trim().slice(0, 80) || undefined
      : undefined;

  const targetItemId =
    category === 'share' && (targetShareKind === 'doa' || targetShareKind === 'dzikir')
      ? String(raw.targetItemId || '').trim().slice(0, 120) || undefined
      : undefined;

  const targetLabel = String(raw.targetLabel || '').trim().slice(0, 90) || undefined;
  const scheduleDays = Array.isArray(raw.scheduleDays)
    ? Array.from(
        new Set(
          raw.scheduleDays
            .map((d) => Math.floor(Number(d)))
            .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6)
        )
      ).sort((a, b) => a - b)
    : [];
  const autoSchedule = Boolean(raw.autoSchedule) && scheduleDays.length > 0 && scheduleDays.length < 7;
  const startTime = sanitizeWorkerStartTime(raw.startTime);

  return {
    id,
    period,
    category,
    title,
    desc: String(raw.desc || '').trim().slice(0, 260) || title,
    target,
    unit,
    rewardXp,
    targetSurah,
    targetAyatFrom,
    targetAyatTo,
    requireFullSurah: requireFullSurah || undefined,
    targetDzikirId,
    targetShareKind,
    targetItemId,
    targetLabel,
    scheduleDays,
    autoSchedule,
    startTime,
    enabled: raw.enabled !== false,
    isCustom: true,
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

function sanitizeLevelingConfig(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawMax = Number(obj.maxLevel);
  const rawBase = Number(obj.baseXp);
  const rawStep = Number(obj.stepXp);
  const customQuests = [];
  if (Array.isArray(obj.customQuests)) {
    const seenIds = new Set();
    const seenKeys = new Set();
    for (let i = 0; i < Math.min(obj.customQuests.length, 60); i += 1) {
      const clean = sanitizeWorkerQuestDefinition(obj.customQuests[i], i);
      if (!clean) continue;
      const daysKey = clean.autoSchedule ? (clean.scheduleDays || []).join(',') : 'all';
      const dedupeKey = [
        clean.title.trim().toLowerCase().replace(/\s+/g, ' '),
        clean.period,
        clean.category,
        clean.targetSurah || '',
        clean.targetAyatFrom || '',
        clean.targetAyatTo || clean.targetAyatFrom || '',
        clean.requireFullSurah ? 'full' : '',
        (clean.targetDzikirId || '').trim().toLowerCase(),
        clean.targetShareKind || '',
        (clean.targetItemId || '').trim().toLowerCase(),
        clean.target,
        daysKey,
        clean.startTime || '',
      ].join('|');
      if (seenIds.has(clean.id) || seenKeys.has(dedupeKey)) continue;
      seenIds.add(clean.id);
      seenKeys.add(dedupeKey);
      customQuests.push(clean);
    }
  }
  const disabledBuiltinQuestIds = Array.isArray(obj.disabledBuiltinQuestIds)
    ? Array.from(
        new Set(
          obj.disabledBuiltinQuestIds
            .map((id) => String(id).trim().slice(0, 64))
            .filter(Boolean)
        )
      ).slice(0, 30)
    : [];
  const builtinQuestOverrides = {};
  if (obj.builtinQuestOverrides && typeof obj.builtinQuestOverrides === 'object') {
    const entries = Object.entries(obj.builtinQuestOverrides).slice(0, 30);
    for (const [rawId, rawDef] of entries) {
      const id = String(rawId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id || !rawDef || typeof rawDef !== 'object') continue;
      const clean = sanitizeWorkerQuestDefinition({ ...rawDef, id });
      if (!clean) continue;
      builtinQuestOverrides[id] = {
        ...clean,
        id,
        isCustom: false,
      };
    }
  }
  return {
    enabled: obj.enabled !== false,
    maxLevel: Number.isFinite(rawMax)
      ? Math.max(10, Math.min(1000, Math.floor(rawMax)))
      : DEFAULT_LEVELING.maxLevel,
    baseXp: Number.isFinite(rawBase)
      ? Math.max(20, Math.min(5000, Math.floor(rawBase)))
      : DEFAULT_LEVELING.baseXp,
    stepXp: Number.isFinite(rawStep)
      ? Math.max(0, Math.min(1000, Math.floor(rawStep)))
      : DEFAULT_LEVELING.stepXp,
    customQuests,
    disabledBuiltinQuestIds,
    builtinQuestOverrides,
  };
}

function extractXpFromPrefs(prefs) {
  if (!prefs || typeof prefs !== 'object') return 0;
  const q = prefs.questState;
  if (!q || typeof q !== 'object') return 0;
  return Math.max(0, Math.floor(Number(q.totalXp || 0)));
}

function sanitizeQuestStateInPrefs(rawPrefs) {
  if (!rawPrefs || typeof rawPrefs !== 'object') return {};
  const prefs = { ...rawPrefs };
  const qsRaw = prefs.questState;
  if (!qsRaw || typeof qsRaw !== 'object') return prefs;
  const qs = { ...qsRaw };

  const clampNestedSec = (raw) => {
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    for (const [dk, inner] of Object.entries(raw).slice(-25)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !inner || typeof inner !== 'object') continue;
      const cleanInner = {};
      for (const [k, v] of Object.entries(inner)) {
        const n = Math.min(86400, Math.max(0, Number(v) || 0));
        if (n > 0) cleanInner[k] = Math.round(n * 10) / 10;
      }
      if (Object.keys(cleanInner).length > 0) out[dk] = cleanInner;
    }
    return out;
  };

  if (qs.dailySurahSec !== undefined) qs.dailySurahSec = clampNestedSec(qs.dailySurahSec);
  if (qs.dailyAyatSec !== undefined) qs.dailyAyatSec = clampNestedSec(qs.dailyAyatSec);

  if (qs.dailyRuqyahSec && typeof qs.dailyRuqyahSec === 'object') {
    const cleanRuqyah = {};
    for (const [dk, v] of Object.entries(qs.dailyRuqyahSec).slice(-25)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) continue;
      const n = Math.min(86400, Math.max(0, Number(v) || 0));
      if (n > 0) cleanRuqyah[dk] = Math.round(n * 10) / 10;
    }
    qs.dailyRuqyahSec = cleanRuqyah;
  }

  if (qs.dailySurahVerifiedAyat && typeof qs.dailySurahVerifiedAyat === 'object') {
    const cleanVer = {};
    for (const [dk, inner] of Object.entries(qs.dailySurahVerifiedAyat).slice(-25)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !inner || typeof inner !== 'object') continue;
      const cleanSurahs = {};
      for (const [sKey, arr] of Object.entries(inner)) {
        const sNo = Math.floor(Number(sKey));
        if (!Number.isFinite(sNo) || sNo < 1 || sNo > 114 || !Array.isArray(arr)) continue;
        const uniq = Array.from(
          new Set(
            arr
              .map((x) => Math.floor(Number(x)))
              .filter((n) => Number.isFinite(n) && n >= 1 && n <= 286)
          )
        ).sort((a, b) => a - b);
        if (uniq.length > 0) cleanSurahs[String(sNo)] = uniq;
      }
      if (Object.keys(cleanSurahs).length > 0) cleanVer[dk] = cleanSurahs;
    }
    qs.dailySurahVerifiedAyat = cleanVer;
  }

  if (qs.dailyCheatFlags && typeof qs.dailyCheatFlags === 'object') {
    const cleanFlags = {};
    for (const [dk, val] of Object.entries(qs.dailyCheatFlags).slice(-14)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !val || typeof val !== 'object') continue;
      const seeks = Math.max(0, Math.min(9999, Math.floor(Number(val.seeks) || 0)));
      const speedHacks = Math.max(0, Math.min(9999, Math.floor(Number(val.speedHacks) || 0)));
      const mutedBlocks = Math.max(0, Math.min(9999, Math.floor(Number(val.mutedBlocks) || 0)));
      if (seeks + speedHacks + mutedBlocks <= 0) continue;
      cleanFlags[dk] = {
        seeks,
        speedHacks,
        mutedBlocks,
        lastReason: typeof val.lastReason === 'string' ? val.lastReason.slice(0, 60) : undefined,
        lastAt: Math.max(0, Number(val.lastAt) || 0) || undefined,
      };
    }
    qs.dailyCheatFlags = cleanFlags;
  }

  prefs.questState = qs;
  return prefs;
}

function computeLevelFromXp(rawXp, cfg) {
  return computeWorkerLevel(rawXp, cfg);
}

function isSafeAvatarUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^https:\/\//i.test(val) && val.length <= 500) return val;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 240000) {
    return val;
  }
  return '';
}

function isSafeCoverUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^https:\/\//i.test(val) && val.length <= 500) return val;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 380000) {
    return val;
  }
  return '';
}

function sanitizeDisplayName(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function getPeriodWindowMs(period) {
  if (period === 'day') return 24 * 60 * 60 * 1000;
  if (period === 'year') return 365 * 24 * 60 * 60 * 1000;
  return 30 * 24 * 60 * 60 * 1000;
}

function getConversationId(userA, userB) {
  return [String(userA), String(userB)].sort().join('__');
}

async function readCommunityConfig(db) {
  const row = await db.prepare('SELECT value_json FROM la_app_settings WHERE key = ?').bind('community').first();
  return sanitizeCommunityConfig(safeJsonParse(row?.value_json, null));
}

async function getUserModerationSnapshotDb(db, userId) {
  const [modRow, community] = await Promise.all([
    db.prepare('SELECT comment_ban_until, dm_ban_until, ban_reason FROM la_user_moderation WHERE user_id = ? LIMIT 1')
      .bind(userId)
      .first(),
    readCommunityConfig(db),
  ]);
  const cutoff = Date.now() - getPeriodWindowMs(community.usernameChangePeriod);
  const cntRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM la_user_name_changes WHERE user_id = ? AND changed_by = 'user' AND created_at >= ?`)
    .bind(userId, cutoff)
    .first();
  const used = Number(cntRow?.cnt || 0);
  return {
    commentBanUntil: Number(modRow?.comment_ban_until || 0),
    dmBanUntil: Number(modRow?.dm_ban_until || 0),
    banReason: String(modRow?.ban_reason || ''),
    nameChangesUsed: used,
    nameChangeLimit: community.usernameChangeLimit,
    nameChangePeriod: community.usernameChangePeriod,
    nameChangeRemaining: Math.max(0, community.usernameChangeLimit - used),
  };
}

async function countUnreadForUserDb(db, userId) {
  const [dmRow, ntfRow] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS cnt FROM la_direct_messages WHERE recipient_id = ? AND read_at = 0').bind(userId).first(),
    db.prepare('SELECT COUNT(*) AS cnt FROM la_notifications WHERE user_id = ? AND is_read = 0').bind(userId).first(),
  ]);
  return {
    unreadDm: Number(dmRow?.cnt || 0),
    unreadNotif: Number(ntfRow?.cnt || 0),
  };
}

async function pushNotificationDb(db, userId, payload) {
  if (!userId) return;
  const now = Date.now();
  const id = `ntf_${now}_${crypto.randomUUID().slice(0, 8)}`;
  await db
    .prepare(
      `INSERT INTO la_notifications
        (id, user_id, type, actor_id, actor_name, actor_picture, title, body, target_kind, target_item_id, target_peer_id, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .bind(
      id,
      String(userId),
      String(payload.type || 'moderation'),
      String(payload.actorId || ''),
      String(payload.actorName || '').slice(0, 100),
      String(payload.actorPicture || '').length <= 500 ? String(payload.actorPicture || '') : '',
      String(payload.title || '').slice(0, 140),
      String(payload.body || '').slice(0, 240),
      String(payload.targetKind || ''),
      String(payload.targetItemId || ''),
      String(payload.targetPeerId || ''),
      now
    )
    .run();
}

async function notifyAdminsDb(db, env, payload) {
  try {
    const res = await db.prepare('SELECT id, email FROM la_users').all();
    const admins = (res.results || []).filter((u) => isAdminEmail(String(u.email || ''), env));
    for (const admin of admins) {
      await pushNotificationDb(db, String(admin.id), payload);
    }
  } catch {
    // Non-fatal: do not block user request if notification dispatch fails
  }
}

function normalizeMediaVis(val) {
  return val === 'private' ? 'private' : 'public';
}

function parseSocialSettings(raw) {
  let obj = {};
  try {
    if (typeof raw === 'string' && raw.trim()) obj = JSON.parse(raw);
    else if (raw && typeof raw === 'object') obj = raw;
  } catch {
    obj = {};
  }
  return {
    allowFriendRequests: obj.allowFriendRequests !== false,
    statsVisibility: obj.statsVisibility === 'friends' ? 'friends' : 'public',
    avatarVisibility: normalizeMediaVis(obj.avatarVisibility),
    coverVisibility: normalizeMediaVis(obj.coverVisibility),
    albumVisibility: normalizeMediaVis(obj.albumVisibility),
  };
}

async function archiveProfilePhotoDb(db, userId, kind, url, visibility) {
  const clean = String(url || '').trim();
  if (!clean) return;
  const now = Date.now();
  const existing = await db
    .prepare('SELECT id FROM la_profile_photos WHERE user_id = ? AND kind = ? AND url = ? LIMIT 1')
    .bind(userId, kind, clean)
    .first()
    .catch(() => null);
  if (existing?.id) {
    await db
      .prepare('UPDATE la_profile_photos SET created_at = ? WHERE id = ?')
      .bind(now, String(existing.id))
      .run()
      .catch(() => {});
    return;
  }
  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM la_profile_photos WHERE user_id = ?')
    .bind(userId)
    .first()
    .catch(() => ({ cnt: 0 }));
  if (Number(countRow?.cnt || 0) >= 40) {
    await db
      .prepare(
        `DELETE FROM la_profile_photos WHERE id IN (
           SELECT id FROM la_profile_photos WHERE user_id = ? ORDER BY created_at ASC LIMIT ?
         )`
      )
      .bind(userId, Number(countRow.cnt) - 39)
      .run()
      .catch(() => {});
  }
  await db
    .prepare(
      'INSERT INTO la_profile_photos (id, user_id, kind, url, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(`ph_${crypto.randomUUID()}`, userId, kind, clean, normalizeMediaVis(visibility), now)
    .run()
    .catch(() => {});
}

async function propagateUserIdentityDb(db, userId, newName, newPicture) {
  const notifPic = String(newPicture || '').length <= 500 ? String(newPicture || '') : '';
  const updates = [
    db.prepare('UPDATE la_social_comments SET author_name = ?, author_picture = ? WHERE author_id = ?')
      .bind(newName, newPicture, userId),
    db.prepare(
      `UPDATE la_social_comments
       SET reply_to_name = ?, reply_to_user_id = CASE WHEN reply_to_user_id = '' THEN ? ELSE reply_to_user_id END
       WHERE reply_to_user_id = ?
          OR (reply_to_user_id = '' AND parent_id IN (SELECT id FROM la_social_comments WHERE author_id = ?))`
    )
      .bind(newName, userId, userId, userId),
    db.prepare('UPDATE la_comment_reports SET comment_author_name = ? WHERE comment_author_id = ?')
      .bind(newName, userId),
    db.prepare('UPDATE la_profile_reports SET reported_user_name = ?, reported_user_picture = ? WHERE reported_user_id = ?')
      .bind(newName, newPicture, userId),
    db.prepare('UPDATE la_notifications SET actor_name = ?, actor_picture = ? WHERE actor_id = ?')
      .bind(newName, notifPic, userId),
  ];
  // Run each update independently so a single auxiliary table failure never blocks comment identity sync
  for (const stmt of updates) {
    try {
      await stmt.run();
    } catch {
      // Continue propagating to remaining tables
    }
  }
}

function mapProfileReportRow(r) {
  return {
    id: String(r.id),
    reportedUserId: String(r.reported_user_id),
    reportedUserName: String(r.reported_user_name || ''),
    reportedUserEmail: String(r.reported_user_email || ''),
    reportedUserPicture: String(r.reported_user_picture || ''),
    reporterId: String(r.reporter_id || ''),
    reporterName: String(r.reporter_name || ''),
    reason: String(r.reason || ''),
    status: r.status === 'resolved' || r.status === 'dismissed' ? r.status : 'open',
    createdAt: Number(r.created_at || 0),
    resolvedAt: Number(r.resolved_at || 0),
  };
}

async function listProfileReportsDb(db) {
  const res = await db
    .prepare(
      `SELECT * FROM la_profile_reports
       ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'resolved' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 300`
    )
    .all();
  return (res.results || []).map(mapProfileReportRow);
}

const SOCIAL_ITEM_ID_RE = /^[A-Za-z0-9_.\-:]{1,120}$/;

function mapSocialCommentRow(r) {
  const hasLiveAuthor =
    r.live_author_exists !== undefined &&
    r.live_author_exists !== null &&
    String(r.live_author_exists) !== '';
  const liveAuthorName = String(r.live_author_name || '').trim();
  const liveAuthorPicture = hasLiveAuthor
    ? String(r.live_author_picture || '')
    : String(r.author_picture || '');
  const liveReplyToName = String(r.live_reply_to_name || '').trim();
  return {
    id: String(r.id),
    itemId: String(r.item_id),
    itemKind: r.item_kind === 'dzikir' ? 'dzikir' : 'doa',
    parentId: String(r.parent_id || ''),
    rootId: String(r.root_id || ''),
    replyToUserId: String(r.live_reply_to_user_id || r.reply_to_user_id || ''),
    replyToName: liveReplyToName || String(r.reply_to_name || ''),
    authorId: String(r.author_id || ''),
    authorName: liveAuthorName || String(r.author_name || ''),
    authorPicture: liveAuthorPicture,
    content: String(r.content || ''),
    createdAt: Number(r.created_at || 0),
  };
}

function mapCommentReportRow(r) {
  return {
    id: String(r.id),
    commentId: String(r.comment_id),
    itemId: String(r.item_id),
    itemKind: r.item_kind === 'dzikir' ? 'dzikir' : 'doa',
    commentContent: String(r.comment_content || ''),
    commentAuthorId: String(r.comment_author_id || ''),
    commentAuthorName: String(r.comment_author_name || ''),
    reporterId: String(r.reporter_id || ''),
    reporterName: String(r.reporter_name || ''),
    reason: String(r.reason || ''),
    status: r.status === 'resolved' || r.status === 'dismissed' ? r.status : 'open',
    createdAt: Number(r.created_at || 0),
    resolvedAt: Number(r.resolved_at || 0),
  };
}

async function readSocialStatsForItem(db, itemId, viewerUserId) {
  const [likesRow, commentsRow, sharesRow, myLikeRow] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS cnt FROM la_social_likes WHERE item_id = ?').bind(itemId).first(),
    db.prepare('SELECT COUNT(*) AS cnt FROM la_social_comments WHERE item_id = ?').bind(itemId).first(),
    db.prepare('SELECT share_count FROM la_social_shares WHERE item_id = ?').bind(itemId).first(),
    viewerUserId
      ? db.prepare('SELECT 1 AS ok FROM la_social_likes WHERE item_id = ? AND user_id = ? LIMIT 1').bind(itemId, viewerUserId).first()
      : Promise.resolve(null),
  ]);
  return {
    likeCount: Number(likesRow?.cnt || 0),
    commentCount: Number(commentsRow?.cnt || 0),
    shareCount: Number(sharesRow?.share_count || 0),
    likedByMe: Boolean(myLikeRow?.ok),
  };
}

async function readSocialSummary(db, viewerUserId) {
  const [likesRes, commentsRes, sharesRes, myLikesRes] = await Promise.all([
    db.prepare('SELECT item_id, COUNT(*) AS cnt FROM la_social_likes GROUP BY item_id').all(),
    db.prepare('SELECT item_id, COUNT(*) AS cnt FROM la_social_comments GROUP BY item_id').all(),
    db.prepare('SELECT item_id, share_count FROM la_social_shares').all(),
    viewerUserId
      ? db.prepare('SELECT item_id FROM la_social_likes WHERE user_id = ?').bind(viewerUserId).all()
      : Promise.resolve({ results: [] }),
  ]);
  const map = {};
  const ensure = (id) => {
    if (!map[id]) map[id] = { likeCount: 0, commentCount: 0, shareCount: 0, likedByMe: false };
    return map[id];
  };
  for (const r of likesRes.results || []) ensure(String(r.item_id)).likeCount = Number(r.cnt || 0);
  for (const r of commentsRes.results || []) ensure(String(r.item_id)).commentCount = Number(r.cnt || 0);
  for (const r of sharesRes.results || []) ensure(String(r.item_id)).shareCount = Number(r.share_count || 0);
  for (const r of myLikesRes.results || []) ensure(String(r.item_id)).likedByMe = true;
  return map;
}

async function listCommentsForItemDb(db, itemId, viewerUserId = null) {
  const res = await db
    .prepare(
      `SELECT c.*,
              au.id AS live_author_exists,
              au.name AS live_author_name,
              au.picture AS live_author_picture,
              COALESCE(NULLIF(c.reply_to_user_id, ''), pc.author_id, '') AS live_reply_to_user_id,
              COALESCE(NULLIF(ru.name, ''), NULLIF(pru.name, ''), c.reply_to_name) AS live_reply_to_name
       FROM la_social_comments c
       LEFT JOIN la_users au ON au.id = c.author_id
       LEFT JOIN la_users ru ON ru.id = c.reply_to_user_id
       LEFT JOIN la_social_comments pc ON pc.id = c.parent_id
       LEFT JOIN la_users pru ON pru.id = pc.author_id
       WHERE c.item_id = ?
       ORDER BY c.created_at ASC`
    )
    .bind(itemId)
    .all();
  const rows = res.results || [];
  if (rows.length === 0) return [];
  const likesRes = await db
    .prepare(
      `SELECT cl.comment_id, COUNT(*) AS cnt
       FROM la_social_comment_likes cl
       INNER JOIN la_social_comments c ON c.id = cl.comment_id
       WHERE c.item_id = ?
       GROUP BY cl.comment_id`
    )
    .bind(itemId)
    .all();
  const likeCountMap = new Map();
  for (const r of likesRes.results || []) {
    likeCountMap.set(String(r.comment_id), Number(r.cnt || 0));
  }
  const myLikedSet = new Set();
  if (viewerUserId) {
    const myRes = await db
      .prepare(
        `SELECT cl.comment_id
         FROM la_social_comment_likes cl
         INNER JOIN la_social_comments c ON c.id = cl.comment_id
         WHERE c.item_id = ? AND cl.user_id = ?`
      )
      .bind(itemId, viewerUserId)
      .all();
    for (const r of myRes.results || []) myLikedSet.add(String(r.comment_id));
  }
  return rows.map((r) => {
    const c = mapSocialCommentRow(r);
    return {
      ...c,
      likeCount: likeCountMap.get(c.id) || 0,
      likedByMe: myLikedSet.has(c.id),
    };
  });
}

async function listCommentReportsDb(db) {
  const res = await db
    .prepare(
      `SELECT * FROM la_comment_reports
       ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'resolved' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 300`
    )
    .all();
  return (res.results || []).map(mapCommentReportRow);
}

async function deleteCommentCascadeDb(db, commentId) {
  const rootRow = await db
    .prepare('SELECT * FROM la_social_comments WHERE id = ? LIMIT 1')
    .bind(commentId)
    .first();
  if (!rootRow) return null;
  const itemId = String(rootRow.item_id);
  const allRes = await db
    .prepare('SELECT id, parent_id FROM la_social_comments WHERE item_id = ?')
    .bind(itemId)
    .all();
  const rows = allRes.results || [];
  const toDelete = new Set([commentId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of rows) {
      const id = String(r.id);
      const pid = String(r.parent_id || '');
      if (pid && toDelete.has(pid) && !toDelete.has(id)) {
        toDelete.add(id);
        changed = true;
      }
    }
  }
  const deletedIds = Array.from(toDelete);
  const stmts = deletedIds.map((id) =>
    db.prepare('DELETE FROM la_social_comments WHERE id = ?').bind(id)
  );
  if (stmts.length > 0) await db.batch(stmts);
  return { itemId, deletedIds };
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
      `SELECT s.token_hash, s.user_id, s.expires_at, u.email, u.name, u.picture, u.cover_picture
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
    .prepare('SELECT key, value_json FROM la_app_settings WHERE key IN (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('announcement', 'changelog', 'doaList', 'support', 'memorial', 'menuOrder', 'seo', 'community', 'leveling', 'publisher', 'qr')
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
    community: sanitizeCommunityConfig(map.get('community')),
    leveling: sanitizeLevelingConfig(map.get('leveling')),
    publisher: sanitizePublisherConfig(map.get('publisher')),
    qr: toPublicQrConfig(map.get('qr')),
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
    const [config, qrStored] = await Promise.all([
      readAppConfig(env.DB),
      readQrStoredConfig(env.DB),
    ]);
    return jsonResponse(request, {
      ok: true,
      ...config,
      qr: toPublicQrConfig(qrStored, env?.GARISKODE_API_KEY),
    });
  }

  if (path === '/api/qr' && request.method === 'GET') {
    const url = new URL(request.url);
    const rawData = String(url.searchParams.get('data') || '').trim();
    if (!rawData || rawData.length > 600) {
      return jsonResponse(request, { ok: false, error: 'INVALID_QR_DATA' }, 400);
    }
    let validatedData = '';
    try {
      const parsed = new URL(rawData);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        validatedData = parsed.toString();
      }
    } catch {
      validatedData = '';
    }
    if (!validatedData) {
      return jsonResponse(request, { ok: false, error: 'INVALID_QR_URL' }, 400);
    }

    const qr = await readQrStoredConfig(env.DB);
    if (!qr.enabled) {
      return jsonResponse(request, { ok: false, error: 'QR_DISABLED' }, 404);
    }
    const effectiveKey = qr.apiKey || String(env?.GARISKODE_API_KEY || '').trim();
    const { fg: safeFg, bg: safeBg } = ensureQrContrast(qr.fg, qr.bg);
    const baseOpts = {
      format: 'png',
      size: Math.max(400, qr.size || 480),
      fg: safeFg,
      bg: safeBg,
      ecc: qr.showLogo ? 'H' : qr.ecc,
      logoSize: qr.showLogo ? (qr.logoSize || '18') : '',
      logoShape: qr.logoShape || 'rounded',
    };

    // Determine native logo parameter (data: URIs cannot fit in GET query strings)
    let nativeLogo = '';
    let nativePreset = '';
    if (qr.showLogo) {
      if (qr.logoUrl && /^https:\/\//i.test(qr.logoUrl)) {
        nativeLogo = qr.logoUrl;
      } else if (!qr.logoUrl && qr.logoPreset) {
        nativePreset = qr.logoPreset;
      } else if (!qr.logoUrl) {
        const pub = await readPublisherSafe(env.DB);
        const siteBase = String(pub?.siteUrl || 'https://lentera-ayat.vercel.app')
          .trim()
          .replace(/\/+$/, '');
        if (/^https:\/\//i.test(siteBase)) {
          nativeLogo = `${siteBase}/pwa-192x192.png`;
        }
      }
    }

    const headers = { Accept: 'image/png,image/*,*/*' };
    if (effectiveKey) headers['X-API-Key'] = effectiveKey;

    try {
      let logoApplied = false;
      let upstream = null;
      if (nativeLogo || nativePreset) {
        const urlWithLogo = buildQrUpstreamUrl(qr.apiBaseUrl, validatedData, {
          ...baseOpts,
          logo: nativeLogo || undefined,
          logoPreset: nativePreset || undefined,
        });
        const attempt = await fetch(urlWithLogo, { headers });
        const attemptCt = attempt.headers.get('content-type') || '';
        if (attempt.ok && attemptCt.startsWith('image/')) {
          upstream = attempt;
          logoApplied = true;
        }
      }
      if (!upstream) {
        const urlPlain = buildQrUpstreamUrl(qr.apiBaseUrl, validatedData, {
          ...baseOpts,
          ecc: qr.showLogo ? 'H' : qr.ecc,
        });
        upstream = await fetch(urlPlain, { headers });
      }
      const ct = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !ct.startsWith('image/')) {
        return jsonResponse(request, { ok: false, error: 'QR_UPSTREAM_FAILED' }, 502);
      }
      const bytes = await upstream.arrayBuffer();
      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': ct || 'image/png',
          'Cache-Control': 'public, max-age=3600',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'X-QR-Logo-Applied',
          'X-QR-Logo-Applied': logoApplied ? '1' : '0',
        },
      });
    } catch {
      return jsonResponse(request, { ok: false, error: 'QR_UPSTREAM_ERROR' }, 502);
    }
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
      'SELECT id, email, name, picture, cover_picture, picture_customized, name_customized FROM la_users WHERE google_sub = ? OR email = ? LIMIT 1'
    )
      .bind(googleUser.sub, googleUser.email)
      .first();

    if (user) {
      const existingPic = String(user.picture || '');
      const existingCover = String(user.cover_picture || '');
      const existingName = String(user.name || '');
      // Preserve custom uploaded photo (data:image/*), explicitly customized photo, or explicitly deleted photo ('')
      const keepCustomPic =
        Number(user.picture_customized || 0) === 1 || existingPic.startsWith('data:image/');
      const keepCustomName = Number(user.name_customized || 0) === 1 && existingName.length >= 2;
      const finalPic = keepCustomPic ? existingPic : googleUser.picture;
      const finalName = keepCustomName ? existingName : googleUser.name;
      const finalPicFlag = keepCustomPic ? 1 : 0;
      const finalNameFlag = keepCustomName ? 1 : 0;
      await env.DB.prepare(
        'UPDATE la_users SET google_sub = ?, email = ?, name = ?, picture = ?, picture_customized = ?, name_customized = ?, updated_at = ? WHERE id = ?'
      )
        .bind(
          googleUser.sub,
          googleUser.email,
          finalName,
          finalPic,
          finalPicFlag,
          finalNameFlag,
          now,
          user.id
        )
        .run();
      user = {
        id: user.id,
        email: googleUser.email,
        name: finalName,
        picture: finalPic,
        coverPicture: existingCover,
        isAdmin: isAdminEmail(googleUser.email, env),
      };
    } else {
      const newId = crypto.randomUUID();
      await env.DB.prepare(
        'INSERT INTO la_users (id, google_sub, email, name, picture, picture_customized, name_customized, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)'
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
      'SELECT id, title, arab, latin, arti, target, kind, visibility, created_at FROM la_custom_dzikir WHERE user_id = ? ORDER BY created_at DESC'
    )
      .bind(session.user_id)
      .all();

    const [globalStats, moderation] = await Promise.all([
      readGlobalStats(env.DB),
      getUserModerationSnapshotDb(env.DB, session.user_id),
    ]);
    return jsonResponse(request, {
      ok: true,
      isAdmin: isAdminEmail(session.email, env),
      user: {
        id: session.user_id,
        email: session.email,
        name: session.name,
        picture: session.picture || '',
        isAdmin: isAdminEmail(session.email, env),
        moderation,
      },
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
        kind: normalizeDzikirKind(r.kind, r.id),
        visibility: normalizeDzikirVisibility(r.visibility),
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
    const prevRow = await env.DB.prepare(
      'SELECT prefs_json, updated_at FROM la_user_progress WHERE user_id = ? LIMIT 1'
    )
      .bind(session.user_id)
      .first();
    const prevPrefs = safeJsonParse(prevRow?.prefs_json, {});
    const elapsedMs = prevRow ? Math.max(0, now - Number(prevRow.updated_at || 0)) : 0;

    const murotalSec = Math.max(0, Math.floor(Number(body.murotalSeconds || 0)));
    const deltaDzikir = Math.min(50000, Math.max(0, Math.floor(Number(body.deltaDzikir || 0))));
    const deltaMurotal = Math.min(
      86400,
      Math.max(0, Math.floor(Number(body.deltaMurotalSeconds || 0)))
    );

    const incomingPrefs =
      body.prefs && typeof body.prefs === 'object' ? { ...body.prefs } : {};
    const mergedQuestState = mergeAuthoritativeQuestState(
      prevPrefs?.questState,
      incomingPrefs.questState,
      elapsedMs
    );
    incomingPrefs.questState = mergedQuestState;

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
        JSON.stringify(incomingPrefs),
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
    return jsonResponse(request, { ok: true, globalStats, questState: mergedQuestState });
  }

  if (path === '/api/quests/claim' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const body = await request.json().catch(() => ({}));
    const questId = String(body.questId || '').trim().slice(0, 80);
    if (!questId) return jsonResponse(request, { ok: false, error: 'INVALID_QUEST_ID' }, 400);

    const [cfg, progRow] = await Promise.all([
      readAppConfig(env.DB),
      env.DB.prepare(
        'SELECT bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds FROM la_user_progress WHERE user_id = ? LIMIT 1'
      )
        .bind(session.user_id)
        .first(),
    ]);
    const prevPrefs = safeJsonParse(progRow?.prefs_json, {});
    const tasbih = safeJsonParse(progRow?.tasbih_json, null);
    const murotal = safeJsonParse(progRow?.murotal_json, null);

    const outcome = executeWorkerClaimQuest({
      questId,
      leveling: cfg.leveling,
      questStateRaw: prevPrefs?.questState,
      tasbih,
      murotal,
      tzOffsetMin: Number(body.tzOffsetMin),
    });
    if (!outcome.ok) {
      return jsonResponse(request, { ok: false, error: outcome.error }, outcome.status);
    }

    const nextPrefs = { ...prevPrefs, questState: outcome.questState };
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO la_user_progress (user_id, bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         prefs_json = excluded.prefs_json,
         updated_at = excluded.updated_at`
    )
      .bind(
        session.user_id,
        progRow?.bookmarks_json || '[]',
        progRow?.last_read_json ?? null,
        progRow?.tasbih_json ?? null,
        progRow?.murotal_json ?? null,
        JSON.stringify(nextPrefs),
        Number(progRow?.murotal_seconds || 0),
        now
      )
      .run();

    return jsonResponse(request, {
      ok: true,
      claimedIds: outcome.claimedIds,
      gainedXp: outcome.gainedXp,
      totalXp: outcome.totalXp,
      prevLevel: outcome.prevLevel,
      level: outcome.level,
      questState: outcome.questState,
    });
  }

  if (path === '/api/quests/claim-all' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);

    const body = await request.json().catch(() => ({}));
    const [cfg, progRow] = await Promise.all([
      readAppConfig(env.DB),
      env.DB.prepare(
        'SELECT bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds FROM la_user_progress WHERE user_id = ? LIMIT 1'
      )
        .bind(session.user_id)
        .first(),
    ]);
    const prevPrefs = safeJsonParse(progRow?.prefs_json, {});
    const tasbih = safeJsonParse(progRow?.tasbih_json, null);
    const murotal = safeJsonParse(progRow?.murotal_json, null);

    const outcome = executeWorkerClaimAllQuests({
      leveling: cfg.leveling,
      questStateRaw: prevPrefs?.questState,
      tasbih,
      murotal,
      tzOffsetMin: Number(body.tzOffsetMin),
    });
    if (!outcome.ok) {
      return jsonResponse(request, { ok: false, error: outcome.error }, outcome.status);
    }

    const nextPrefs = { ...prevPrefs, questState: outcome.questState };
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO la_user_progress (user_id, bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         prefs_json = excluded.prefs_json,
         updated_at = excluded.updated_at`
    )
      .bind(
        session.user_id,
        progRow?.bookmarks_json || '[]',
        progRow?.last_read_json ?? null,
        progRow?.tasbih_json ?? null,
        progRow?.murotal_json ?? null,
        JSON.stringify(nextPrefs),
        Number(progRow?.murotal_seconds || 0),
        now
      )
      .run();

    return jsonResponse(request, {
      ok: true,
      claimedIds: outcome.claimedIds,
      gainedXp: outcome.gainedXp,
      totalXp: outcome.totalXp,
      prevLevel: outcome.prevLevel,
      level: outcome.level,
      questState: outcome.questState,
    });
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
    if (!item || !item.id || !String(item.title || '').trim()) {
      return jsonResponse(request, { ok: false, error: 'INVALID_DZIKIR_ITEM' }, 400);
    }

    const itemId = String(item.id).slice(0, 100);
    const kind = normalizeDzikirKind(item.kind, itemId);
    const visibility = normalizeDzikirVisibility(item.visibility);

    await env.DB.prepare(
      `INSERT INTO la_custom_dzikir (user_id, id, title, arab, latin, arti, target, kind, visibility, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         title = excluded.title,
         arab = excluded.arab,
         latin = excluded.latin,
         arti = excluded.arti,
         target = excluded.target,
         kind = excluded.kind,
         visibility = excluded.visibility`
    )
      .bind(
        session.user_id,
        itemId,
        String(item.title).trim().slice(0, 120),
        String(item.arab || '').slice(0, 1500),
        String(item.latin || '').slice(0, 1500),
        String(item.arti || '').slice(0, 1500),
        kind === 'doa' ? 1 : Math.max(1, Math.min(10000, Math.floor(Number(item.target || 33)))),
        kind,
        visibility,
        Date.now()
      )
      .run();

    return jsonResponse(request, { ok: true });
  }

  if (path === '/api/dzikir/shared' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    const viewerId = session?.user_id || '';
    const isViewerAdmin = session ? isAdminEmail(session.email, env) : false;
    const urlObj = new URL(request.url);
    const targetUserId = String(urlObj.searchParams.get('userId') || '').trim();
    const kindParam = urlObj.searchParams.get('kind');
    const kindFilter = kindParam === 'doa' || kindParam === 'dzikir' ? kindParam : '';

    const approvedRes = await env.DB.prepare(
      `SELECT author_id, source_item_id FROM la_dzikir_submissions WHERE status IN ('approved', 'delete_requested')`
    )
      .all()
      .catch(() => ({ results: [] }));
    const approvedKeys = new Set(
      (approvedRes.results || []).map((r) => `${r.author_id}:${r.source_item_id}`)
    );

    if (targetUserId) {
      const target = await env.DB.prepare(
        'SELECT id, name, picture, email, social_settings_json FROM la_users WHERE id = ? LIMIT 1'
      )
        .bind(targetUserId)
        .first();
      if (!target) return jsonResponse(request, { ok: true, items: [], hiddenByPrivacy: false });
      const isSelf = viewerId === String(target.id);
      if (!isSelf && !isViewerAdmin) {
        const targetSettings = parseSocialSettings(target.social_settings_json);
        if (viewerId) {
          const flags = await getBlockFlagsDb(viewerId, targetUserId);
          if (flags.blockedMe) {
            return jsonResponse(request, { ok: true, items: [], hiddenByPrivacy: true });
          }
        }
        if (targetSettings.statsVisibility === 'friends') {
          if (!viewerId) {
            return jsonResponse(request, { ok: true, items: [], hiddenByPrivacy: true });
          }
          const pairKey = getPairKey(viewerId, targetUserId);
          const frRow = await env.DB.prepare(
            'SELECT status FROM la_friendships WHERE pair_key = ? LIMIT 1'
          )
            .bind(pairKey)
            .first();
          if (!frRow || String(frRow.status) !== 'accepted') {
            return jsonResponse(request, { ok: true, items: [], hiddenByPrivacy: true });
          }
        }
      }
      const rows = await env.DB.prepare(
        `SELECT id, title, arab, latin, arti, target, kind, visibility, created_at
         FROM la_custom_dzikir
         WHERE user_id = ? AND visibility IN ('profile', 'public')
         ORDER BY created_at DESC
         LIMIT 100`
      )
        .bind(targetUserId)
        .all();
      const items = (rows.results || [])
        .map((r) => {
          const k = normalizeDzikirKind(r.kind, r.id);
          return {
            id: String(r.id),
            title: String(r.title || ''),
            arab: String(r.arab || ''),
            latin: String(r.latin || ''),
            arti: String(r.arti || ''),
            target: Number(r.target || (k === 'doa' ? 1 : 33)),
            kind: k,
            visibility: normalizeDzikirVisibility(r.visibility),
            isCustom: false,
            isSharedCustom: true,
            source: 'custom',
            authorId: String(target.id),
            authorName: String(target.name || 'Pengguna'),
            authorPicture: String(target.picture || ''),
            authorIsAdmin: isAdminEmail(String(target.email || ''), env),
            createdAt: Number(r.created_at || 0),
          };
        })
        .filter((it) => (!kindFilter ? true : it.kind === kindFilter));
      return jsonResponse(request, { ok: true, items, hiddenByPrivacy: false });
    }

    const rows = await env.DB.prepare(
      `SELECT d.user_id, d.id, d.title, d.arab, d.latin, d.arti, d.target, d.kind, d.visibility, d.created_at,
              u.name AS author_name, u.picture AS author_picture, u.email AS author_email
       FROM la_custom_dzikir d
       LEFT JOIN la_users u ON u.id = d.user_id
       WHERE d.visibility = 'public'
       ORDER BY d.created_at DESC
       LIMIT 120`
    ).all();

    const blockedByOwners = new Set();
    if (viewerId && !isViewerAdmin) {
      const blkRes = await env.DB.prepare(
        'SELECT blocker_id FROM la_user_blocks WHERE blocked_id = ?'
      )
        .bind(viewerId)
        .all()
        .catch(() => ({ results: [] }));
      for (const b of blkRes.results || []) {
        blockedByOwners.add(String(b.blocker_id));
      }
    }

    const items = [];
    for (const r of rows.results || []) {
      const ownerId = String(r.user_id);
      if (!ownerId || !r.author_name) continue;
      if (ownerId !== viewerId && blockedByOwners.has(ownerId)) continue;
      if (approvedKeys.has(`${ownerId}:${r.id}`)) continue;
      const k = normalizeDzikirKind(r.kind, r.id);
      if (kindFilter && k !== kindFilter) continue;
      items.push({
        id: String(r.id),
        title: String(r.title || ''),
        arab: String(r.arab || ''),
        latin: String(r.latin || ''),
        arti: String(r.arti || ''),
        target: Number(r.target || (k === 'doa' ? 1 : 33)),
        kind: k,
        visibility: 'public',
        isCustom: false,
        isSharedCustom: true,
        source: 'custom',
        authorId: ownerId,
        authorName: String(r.author_name || 'Pengguna'),
        authorPicture: String(r.author_picture || ''),
        authorIsAdmin: isAdminEmail(String(r.author_email || ''), env),
        createdAt: Number(r.created_at || 0),
      });
      if (items.length >= 100) break;
    }
    return jsonResponse(request, { ok: true, items, hiddenByPrivacy: false });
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

    const sourceOwnerId = String(body.sourceOwnerId || '').trim().slice(0, 100);
    const isPeerRequest = Boolean(sourceOwnerId && sourceOwnerId !== session.user_id);

    let effectiveAuthorId = session.user_id;
    let effectiveAuthorName = session.name;
    let effectiveAuthorEmail = session.email;
    let finalKind = kind;
    let finalTitle = title;
    let finalArab = arab;
    let finalLatin = latin;
    let finalArti = arti;
    let finalTarget = target;

    if (isPeerRequest) {
      const ownerRow = await env.DB.prepare(
        'SELECT d.id, d.title, d.arab, d.latin, d.arti, d.target, d.kind, d.visibility, u.id AS owner_id, u.name AS owner_name, u.email AS owner_email FROM la_custom_dzikir d JOIN la_users u ON u.id = d.user_id WHERE d.user_id = ? AND d.id = ? LIMIT 1'
      )
        .bind(sourceOwnerId, sourceItemId)
        .first();
      if (!ownerRow) {
        return jsonResponse(request, { ok: false, error: 'SHARED_ITEM_NOT_FOUND' }, 404);
      }
      const vis = normalizeDzikirVisibility(ownerRow.visibility);
      if (vis !== 'profile' && vis !== 'public') {
        return jsonResponse(request, { ok: false, error: 'ITEM_PRIVATE' }, 403);
      }
      if (!isAdminEmail(session.email, env)) {
        const flags = await getBlockFlagsDb(session.user_id, sourceOwnerId);
        if (flags.blockedMe) return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
      }
      effectiveAuthorId = String(ownerRow.owner_id);
      effectiveAuthorName = String(ownerRow.owner_name || 'Pengguna');
      effectiveAuthorEmail = String(ownerRow.owner_email || '');
      finalKind = normalizeDzikirKind(ownerRow.kind, ownerRow.id);
      finalTitle = String(ownerRow.title || title);
      finalArab = String(ownerRow.arab || '');
      finalLatin = String(ownerRow.latin || '');
      finalArti = String(ownerRow.arti || '');
      finalTarget = finalKind === 'doa' ? 1 : Math.max(1, Math.min(10000, Math.floor(Number(ownerRow.target || 33))));
    }

    const existing = await env.DB.prepare(
      `SELECT * FROM la_dzikir_submissions WHERE author_id = ? AND source_item_id = ? AND status != 'deleted' LIMIT 1`
    )
      .bind(effectiveAuthorId, sourceItemId)
      .first();

    if (existing && (existing.status === 'approved' || existing.status === 'delete_requested')) {
      return jsonResponse(request, { ok: false, error: 'ALREADY_APPROVED' }, 409);
    }
    if (isPeerRequest && existing && existing.status === 'pending') {
      return jsonResponse(request, { ok: false, error: 'ALREADY_PENDING' }, 409);
    }

    const note = isPeerRequest ? `Diusulkan permanen oleh ${session.name}` : '';
    const kindLabel = finalKind === 'dzikir' ? 'Dzikir' : 'Doa';

    if (existing) {
      await env.DB.prepare(
        `UPDATE la_dzikir_submissions
         SET kind = ?, category = ?, title = ?, arab = ?, latin = ?, arti = ?, target = ?,
             author_name = ?, author_email = ?, status = 'pending', admin_note = ?, delete_reason = '', updated_at = ?
         WHERE id = ?`
      )
        .bind(finalKind, category, finalTitle, finalArab, finalLatin, finalArti, finalTarget, effectiveAuthorName, effectiveAuthorEmail, note, now, existing.id)
        .run();
      const updatedRow = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ?').bind(existing.id).first();
      await notifyAdminsDb(env.DB, env, {
        type: 'admin_request',
        actorId: session.user_id,
        actorName: session.name,
        actorPicture: session.picture || '',
        title: isPeerRequest ? `Usulan Permanen ${kindLabel}` : `Pengajuan Ulang ${kindLabel}`,
        body: isPeerRequest
          ? `"${finalTitle}" karya ${effectiveAuthorName} (diusulkan oleh ${session.name})`
          : `"${finalTitle}" oleh ${effectiveAuthorName}`,
        targetKind: 'admin_submission',
        targetItemId: existing.id,
      });
      return jsonResponse(request, { ok: true, submission: mapSubmissionRow(updatedRow) });
    }

    const id = `sub_${crypto.randomUUID()}`;
    await env.DB.prepare(
      `INSERT INTO la_dzikir_submissions
       (id, source_item_id, kind, category, title, arab, latin, arti, target, author_id, author_name, author_email, status, admin_note, delete_reason, approved_doa_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, '', '', ?, ?)`
    )
      .bind(id, sourceItemId, finalKind, category, finalTitle, finalArab, finalLatin, finalArti, finalTarget, effectiveAuthorId, effectiveAuthorName, effectiveAuthorEmail, note, now, now)
      .run();
    const createdRow = await env.DB.prepare('SELECT * FROM la_dzikir_submissions WHERE id = ?').bind(id).first();
    await notifyAdminsDb(env.DB, env, {
      type: 'admin_request',
      actorId: session.user_id,
      actorName: session.name,
      actorPicture: session.picture || '',
      title: isPeerRequest ? `Usulan Permanen ${kindLabel}` : `Pengajuan ${kindLabel} Baru`,
      body: isPeerRequest
        ? `"${finalTitle}" karya ${effectiveAuthorName} (diusulkan oleh ${session.name})`
        : `"${finalTitle}" oleh ${effectiveAuthorName}`,
      targetKind: 'admin_submission',
      targetItemId: id,
    });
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
    const kindLabel = existing.kind === 'dzikir' ? 'Dzikir' : 'Doa';
    await notifyAdminsDb(env.DB, env, {
      type: 'admin_request',
      actorId: session.user_id,
      actorName: session.name,
      actorPicture: session.picture || '',
      title: `Permintaan Hapus ${kindLabel}`,
      body: `"${existing.title}" oleh ${session.name}${reason ? ` — ${reason}` : ''}`,
      targetKind: 'admin_delete',
      targetItemId: id,
    });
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

  // Public / Authenticated Social API (Likes, Shares, Threaded Comments, Reports, Real-time SSE)
  if (path === '/api/social/stream' && request.method === 'GET') {
    const urlObj = new URL(request.url);
    const rawItemId = String(urlObj.searchParams.get('itemId') || '*').trim();
    const channelKey = rawItemId === '*' ? '*' : SOCIAL_ITEM_ID_RE.test(rawItemId) ? rawItemId : '*';
    const encoder = new TextEncoder();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event, data) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        try {
          sendEvent('ready', { channel: channelKey, ts: Date.now() });
          let lastSig = '';
          const cycles = 9;
          for (let i = 0; i < cycles; i += 1) {
            if (request.signal?.aborted) break;
            if (channelKey === '*') {
              const summary = await readSocialSummary(env.DB, null);
              const sig = JSON.stringify(summary);
              if (lastSig && sig !== lastSig) {
                sendEvent('sync:summary', { stats: summary });
              }
              lastSig = sig;
            } else {
              const [stats, comments] = await Promise.all([
                readSocialStatsForItem(env.DB, channelKey, null),
                listCommentsForItemDb(env.DB, channelKey, null),
              ]);
              const sig = `${stats.likeCount}:${stats.commentCount}:${stats.shareCount}:${comments.map((c) => `${c.id}:${c.likeCount || 0}`).join(',')}`;
              if (lastSig && sig !== lastSig) {
                sendEvent('sync:item', { itemId: channelKey, stats, comments });
              }
              lastSig = sig;
            }
            if (i < cycles - 1) {
              await sleep(2500);
            }
          }
        } catch {
          // Gracefully close on DB or abort error
        } finally {
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  }

  if (path === '/api/social/summary' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    const stats = await readSocialSummary(env.DB, session?.user_id || null);
    return jsonResponse(request, { ok: true, stats });
  }

  if (path === '/api/social/item' && request.method === 'GET') {
    const urlObj = new URL(request.url);
    const itemId = String(urlObj.searchParams.get('itemId') || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      return jsonResponse(request, { ok: false, error: 'INVALID_ITEM_ID' }, 400);
    }
    const session = await requireSession(request, env.DB);
    const [stats, comments, community] = await Promise.all([
      readSocialStatsForItem(env.DB, itemId, session?.user_id || null),
      listCommentsForItemDb(env.DB, itemId, session?.user_id || null),
      readCommunityConfig(env.DB),
    ]);
    return jsonResponse(request, { ok: true, stats, comments, commentsEnabled: community.commentsEnabled });
  }

  if (path === '/api/social/share' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const itemId = String(body.itemId || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      return jsonResponse(request, { ok: false, error: 'INVALID_ITEM_ID' }, 400);
    }
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO la_social_shares (item_id, share_count, updated_at)
       VALUES (?, 1, ?)
       ON CONFLICT(item_id) DO UPDATE SET share_count = share_count + 1, updated_at = excluded.updated_at`
    )
      .bind(itemId, now)
      .run();
    const session = await requireSession(request, env.DB);
    const stats = await readSocialStatsForItem(env.DB, itemId, session?.user_id || null);
    return jsonResponse(request, { ok: true, stats });
  }

  if (path === '/api/social/like' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const itemId = String(body.itemId || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      return jsonResponse(request, { ok: false, error: 'INVALID_ITEM_ID' }, 400);
    }
    const existing = await env.DB.prepare(
      'SELECT 1 AS ok FROM la_social_likes WHERE item_id = ? AND user_id = ? LIMIT 1'
    )
      .bind(itemId, session.user_id)
      .first();
    let liked = false;
    if (existing?.ok) {
      await env.DB.prepare('DELETE FROM la_social_likes WHERE item_id = ? AND user_id = ?')
        .bind(itemId, session.user_id)
        .run();
      liked = false;
    } else {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO la_social_likes (item_id, user_id, created_at) VALUES (?, ?, ?)'
      )
        .bind(itemId, session.user_id, Date.now())
        .run();
      liked = true;
      if (itemId.startsWith('post_')) {
        const postRow = await env.DB.prepare('SELECT author_id, title FROM la_profile_posts WHERE id = ? LIMIT 1')
          .bind(itemId)
          .first()
          .catch(() => null);
        const postAuthorId = String(postRow?.author_id || '');
        if (postAuthorId && postAuthorId !== session.user_id) {
          const actorName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
          await pushNotificationDb(env.DB, postAuthorId, {
            type: 'comment_like',
            actorId: session.user_id,
            actorName,
            actorPicture: isSafeAvatarUrl(session.picture || ''),
            title: `${actorName} menyukai kiriman profil Anda`,
            body: String(postRow?.title || 'Kiriman profil').slice(0, 140),
            targetKind: 'profile',
            targetPeerId: postAuthorId,
            targetItemId: itemId,
          });
        }
      }
    }
    const stats = await readSocialStatsForItem(env.DB, itemId, session.user_id);
    return jsonResponse(request, { ok: true, liked, stats });
  }

  if (path === '/api/social/comments' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const isAdmin = isAdminEmail(session.email, env);
    const [community, modRow] = await Promise.all([
      readCommunityConfig(env.DB),
      env.DB.prepare('SELECT comment_ban_until, ban_reason FROM la_user_moderation WHERE user_id = ? LIMIT 1')
        .bind(session.user_id)
        .first(),
    ]);
    if (!community.commentsEnabled && !isAdmin) {
      return jsonResponse(request, {
        ok: false,
        error: 'COMMENTS_LOCKED',
        detail: 'Fitur komentar sedang dikunci sementara oleh Admin.',
      }, 403);
    }
    if (!isAdmin && Number(modRow?.comment_ban_until || 0) > Date.now()) {
      return jsonResponse(request, {
        ok: false,
        error: 'COMMENT_BANNED',
        banUntil: Number(modRow.comment_ban_until),
        detail: String(modRow.ban_reason || 'Akun Anda sedang dibatasi untuk berkomentar.'),
      }, 403);
    }

    const body = await request.json().catch(() => ({}));
    const itemId = String(body.itemId || '').trim();
    const itemKind =
      body.itemKind === 'dzikir' ? 'dzikir' : body.itemKind === 'post' ? 'post' : 'doa';
    const content = String(body.content || '').trim().slice(0, 1000);
    const parentIdRaw = String(body.parentId || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      return jsonResponse(request, { ok: false, error: 'INVALID_ITEM_ID' }, 400);
    }
    if (!content) {
      return jsonResponse(request, { ok: false, error: 'EMPTY_COMMENT' }, 400);
    }

    let parentId = '';
    let rootId = '';
    let replyToUserId = '';
    let replyToName = '';
    if (parentIdRaw) {
      const parent = await env.DB.prepare(
        `SELECT c.*, COALESCE(NULLIF(u.name, ''), c.author_name) AS live_author_name
         FROM la_social_comments c
         LEFT JOIN la_users u ON u.id = c.author_id
         WHERE c.id = ? AND c.item_id = ? LIMIT 1`
      )
        .bind(parentIdRaw, itemId)
        .first();
      if (!parent) return jsonResponse(request, { ok: false, error: 'PARENT_NOT_FOUND' }, 404);
      parentId = String(parent.id);
      rootId = String(parent.root_id || parent.id);
      replyToUserId = String(parent.author_id || '');
      replyToName = String(parent.live_author_name || parent.author_name || '');
    }

    const now = Date.now();
    const id = `cmt_${now}_${crypto.randomUUID().slice(0, 8)}`;
    const authorName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
    const authorPicture = isSafeAvatarUrl(session.picture || '');

    await env.DB.prepare(
      `INSERT INTO la_social_comments
        (id, item_id, item_kind, parent_id, root_id, reply_to_user_id, reply_to_name, author_id, author_name, author_picture, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, itemId, itemKind, parentId, rootId, replyToUserId, replyToName, session.user_id, authorName, authorPicture, content, now)
      .run();

    let postAuthorId = '';
    if (itemKind === 'post') {
      const postRow = await env.DB.prepare('SELECT author_id, title FROM la_profile_posts WHERE id = ? LIMIT 1')
        .bind(itemId)
        .first()
        .catch(() => null);
      postAuthorId = String(postRow?.author_id || '');
    }

    if (replyToUserId && replyToUserId !== session.user_id) {
      await pushNotificationDb(env.DB, replyToUserId, {
        type: 'comment_reply',
        actorId: session.user_id,
        actorName: authorName,
        actorPicture: authorPicture,
        title: `${authorName} membalas komentar Anda`,
        body: content.slice(0, 140),
        targetKind: itemKind === 'post' ? 'profile' : itemKind,
        targetPeerId: itemKind === 'post' ? postAuthorId : undefined,
        targetItemId: itemId,
      });
    }
    if (itemKind === 'post' && postAuthorId && postAuthorId !== session.user_id && postAuthorId !== replyToUserId) {
      await pushNotificationDb(env.DB, postAuthorId, {
        type: 'comment_reply',
        actorId: session.user_id,
        actorName: authorName,
        actorPicture: authorPicture,
        title: `${authorName} mengomentari kiriman profil Anda`,
        body: content.slice(0, 140),
        targetKind: 'profile',
        targetPeerId: postAuthorId,
        targetItemId: itemId,
      });
    }

    const comment = {
      id,
      itemId,
      itemKind,
      parentId,
      rootId,
      replyToUserId,
      replyToName,
      authorId: session.user_id,
      authorName,
      authorPicture,
      content,
      likeCount: 0,
      likedByMe: false,
      createdAt: now,
    };
    const stats = await readSocialStatsForItem(env.DB, itemId, session.user_id);
    return jsonResponse(request, { ok: true, comment, stats });
  }

  if (path === '/api/social/comments/like' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const commentId = String(body.commentId || '').trim();
    const comment = await env.DB.prepare('SELECT * FROM la_social_comments WHERE id = ? LIMIT 1')
      .bind(commentId)
      .first();
    if (!comment) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    const existing = await env.DB.prepare(
      'SELECT 1 AS ok FROM la_social_comment_likes WHERE comment_id = ? AND user_id = ? LIMIT 1'
    )
      .bind(commentId, session.user_id)
      .first();
    let liked = false;
    if (existing?.ok) {
      await env.DB.prepare('DELETE FROM la_social_comment_likes WHERE comment_id = ? AND user_id = ?')
        .bind(commentId, session.user_id)
        .run();
      liked = false;
    } else {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO la_social_comment_likes (comment_id, user_id, created_at) VALUES (?, ?, ?)'
      )
        .bind(commentId, session.user_id, Date.now())
        .run();
      liked = true;
      const authorId = String(comment.author_id || '');
      if (authorId && authorId !== session.user_id) {
        const actorName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
        const isPost = comment.item_kind === 'post';
        let postAuthorId = '';
        if (isPost) {
          const postRow = await env.DB.prepare('SELECT author_id FROM la_profile_posts WHERE id = ? LIMIT 1')
            .bind(String(comment.item_id || ''))
            .first()
            .catch(() => null);
          postAuthorId = String(postRow?.author_id || '');
        }
        await pushNotificationDb(env.DB, authorId, {
          type: 'comment_like',
          actorId: session.user_id,
          actorName,
          actorPicture: String(session.picture || ''),
          title: `${actorName} menyukai ${comment.parent_id ? 'balasan' : 'komentar'} Anda`,
          body: String(comment.content || '').slice(0, 140),
          targetKind: isPost ? 'profile' : comment.item_kind === 'dzikir' ? 'dzikir' : 'doa',
          targetPeerId: isPost ? postAuthorId : undefined,
          targetItemId: String(comment.item_id || ''),
        });
      }
    }
    const cntRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_social_comment_likes WHERE comment_id = ?')
      .bind(commentId)
      .first();
    return jsonResponse(request, { ok: true, commentId, liked, likeCount: Number(cntRow?.cnt || 0) });
  }

  if (path === '/api/social/comments/delete' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const commentId = String(body.commentId || '').trim();
    const existing = await env.DB.prepare('SELECT * FROM la_social_comments WHERE id = ? LIMIT 1')
      .bind(commentId)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    const isOwner = String(existing.author_id) === session.user_id;
    const isAdmin = isAdminEmail(session.email, env);
    if (!isOwner && !isAdmin) {
      return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
    }
    const deleted = await deleteCommentCascadeDb(env.DB, commentId);
    if (!deleted) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    const now = Date.now();
    await env.DB.batch(
      deleted.deletedIds.map((id) =>
        env.DB.prepare(
          `UPDATE la_comment_reports SET status = 'resolved', resolved_at = ? WHERE comment_id = ? AND status = 'open'`
        ).bind(now, id)
      )
    );
    const stats = await readSocialStatsForItem(env.DB, deleted.itemId, session.user_id);
    return jsonResponse(request, { ok: true, deletedIds: deleted.deletedIds, stats });
  }

  if (path === '/api/social/comments/report' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const commentId = String(body.commentId || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 300);
    if (!reason) return jsonResponse(request, { ok: false, error: 'EMPTY_REASON' }, 400);
    const comment = await env.DB.prepare('SELECT * FROM la_social_comments WHERE id = ? LIMIT 1')
      .bind(commentId)
      .first();
    if (!comment) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (String(comment.author_id) === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'CANNOT_REPORT_OWN' }, 400);
    }
    const now = Date.now();
    const reporterName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
    const id = `rpt_${now}_${crypto.randomUUID().slice(0, 8)}`;
    await env.DB.prepare(
      `INSERT INTO la_comment_reports
        (id, comment_id, item_id, item_kind, comment_content, comment_author_id, comment_author_name, reporter_id, reporter_name, reason, status, created_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, 0)
       ON CONFLICT(comment_id, reporter_id) DO UPDATE SET
         reason = excluded.reason,
         status = 'open',
         created_at = excluded.created_at,
         resolved_at = 0`
    )
      .bind(
        id,
        String(comment.id),
        String(comment.item_id),
        comment.item_kind === 'dzikir' ? 'dzikir' : 'doa',
        String(comment.content || ''),
        String(comment.author_id || ''),
        String(comment.author_name || ''),
        session.user_id,
        reporterName,
        reason,
        now
      )
      .run();
    return jsonResponse(request, { ok: true });
  }

  // Profile, Directory, Direct Messages, Notifications
  if (path === '/api/profile/me' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const [moderation, unread] = await Promise.all([
      getUserModerationSnapshotDb(env.DB, session.user_id),
      countUnreadForUserDb(env.DB, session.user_id),
    ]);
    return jsonResponse(request, {
      ok: true,
      user: {
        id: session.user_id,
        email: session.email,
        name: session.name,
        picture: session.picture || '',
        coverPicture: String(session.cover_picture || ''),
        isAdmin: isAdminEmail(session.email, env),
        moderation,
      },
      unread,
    });
  }

  if (path === '/api/profile/update' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const isAdmin = isAdminEmail(session.email, env);
    const community = await readCommunityConfig(env.DB);
    const now = Date.now();
    let nextName = String(session.name || '');
    let nextPicture = String(session.picture || '');
    let nextCover = String(session.cover_picture || '');
    let changed = false;
    let nameChanged = false;
    let pictureChanged = false;
    let coverChanged = false;

    if (body.name !== undefined) {
      const cleaned = sanitizeDisplayName(body.name);
      if (cleaned.length < 2) {
        return jsonResponse(request, { ok: false, error: 'INVALID_NAME', detail: 'Nama minimal 2 karakter.' }, 400);
      }
      if (cleaned !== nextName) {
        if (!isAdmin) {
          if (!community.allowUsernameChange) {
            return jsonResponse(request, {
              ok: false,
              error: 'NAME_CHANGE_DISABLED',
              detail: 'Penggantian nama pengguna sedang dinonaktifkan oleh Admin.',
            }, 403);
          }
          const modSnap = await getUserModerationSnapshotDb(env.DB, session.user_id);
          if (modSnap.nameChangeRemaining <= 0) {
            const pLabel = community.usernameChangePeriod === 'day' ? 'hari' : community.usernameChangePeriod === 'year' ? 'tahun' : 'bulan';
            return jsonResponse(request, {
              ok: false,
              error: 'NAME_CHANGE_LIMIT',
              detail: `Batas ganti nama (${community.usernameChangeLimit}x per ${pLabel}) sudah tercapai.`,
            }, 429);
          }
        }
        await env.DB.prepare(
          `INSERT INTO la_user_name_changes (id, user_id, old_name, new_name, changed_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(`nch_${now}_${crypto.randomUUID().slice(0, 8)}`, session.user_id, nextName, cleaned, isAdmin ? 'admin' : 'user', now)
          .run();
        nextName = cleaned;
        nameChanged = true;
        changed = true;
      }
    }

    if (body.picture !== undefined) {
      const rawPic = String(body.picture || '').trim();
      if (rawPic === '') {
        nextPicture = '';
        pictureChanged = true;
        changed = true;
      } else {
        const safePic = isSafeAvatarUrl(rawPic);
        if (!safePic) {
          return jsonResponse(request, {
            ok: false,
            error: 'INVALID_AVATAR',
            detail: 'Format foto tidak valid. Gunakan gambar JPG/PNG/WebP kecil atau tautan HTTPS.',
          }, 400);
        }
        nextPicture = safePic;
        pictureChanged = true;
        changed = true;
      }
    }

    if (body.coverPicture !== undefined) {
      const rawCover = String(body.coverPicture || '').trim();
      if (rawCover === '') {
        nextCover = '';
        coverChanged = true;
        changed = true;
      } else {
        const safeCover = isSafeCoverUrl(rawCover);
        if (!safeCover) {
          return jsonResponse(request, {
            ok: false,
            error: 'INVALID_COVER',
            detail: 'Format foto sampul tidak valid. Gunakan gambar JPG/PNG/WebP atau tautan HTTPS.',
          }, 400);
        }
        nextCover = safeCover;
        coverChanged = true;
        changed = true;
      }
    }

    if (changed) {
      await env.DB.prepare(
        `UPDATE la_users
         SET name = ?,
             picture = ?,
             cover_picture = CASE WHEN ? = 1 THEN ? ELSE cover_picture END,
             name_customized = CASE WHEN ? = 1 THEN 1 ELSE name_customized END,
             picture_customized = CASE WHEN ? = 1 THEN 1 ELSE picture_customized END,
             updated_at = ?
         WHERE id = ?`
      )
        .bind(nextName, nextPicture, coverChanged ? 1 : 0, nextCover, nameChanged ? 1 : 0, pictureChanged ? 1 : 0, now, session.user_id)
        .run();
      if (nameChanged || pictureChanged) {
        await propagateUserIdentityDb(env.DB, session.user_id, nextName, nextPicture);
      }
      if ((pictureChanged && nextPicture) || (coverChanged && nextCover)) {
        const sRow = await env.DB.prepare('SELECT social_settings_json FROM la_users WHERE id = ? LIMIT 1')
          .bind(session.user_id)
          .first();
        const curSet = parseSocialSettings(sRow?.social_settings_json);
        if (pictureChanged && nextPicture) {
          await archiveProfilePhotoDb(env.DB, session.user_id, 'avatar', nextPicture, curSet.avatarVisibility);
        }
        if (coverChanged && nextCover) {
          await archiveProfilePhotoDb(env.DB, session.user_id, 'cover', nextCover, curSet.coverVisibility);
        }
      }
    }

    const moderation = await getUserModerationSnapshotDb(env.DB, session.user_id);
    return jsonResponse(request, {
      ok: true,
      user: {
        id: session.user_id,
        email: session.email,
        name: nextName,
        picture: nextPicture,
        coverPicture: nextCover,
        isAdmin,
        moderation,
      },
    });
  }

  const getPairKey = (a, b) => (a < b ? `${a}__${b}` : `${b}__${a}`);

  const getBlockFlagsDb = async (me, other) => {
    const rows = await env.DB.prepare(
      `SELECT blocker_id, blocked_id FROM la_user_blocks
       WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`
    )
      .bind(me, other, other, me)
      .all();
    let blockedByMe = false;
    let blockedMe = false;
    for (const r of rows.results || []) {
      if (String(r.blocker_id) === me && String(r.blocked_id) === other) blockedByMe = true;
      if (String(r.blocker_id) === other && String(r.blocked_id) === me) blockedMe = true;
    }
    return { blockedByMe, blockedMe };
  };

  if (path === '/api/users/search' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const urlObj = new URL(request.url);
    const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const res = q
      ? await env.DB.prepare(
          `SELECT id, name, picture, email FROM la_users
           WHERE id != ? AND LOWER(name) LIKE ?
             AND id NOT IN (SELECT blocker_id FROM la_user_blocks WHERE blocked_id = ?)
           ORDER BY updated_at DESC LIMIT 30`
        ).bind(session.user_id, `%${q}%`, session.user_id).all()
      : await env.DB.prepare(
          `SELECT id, name, picture, email FROM la_users
           WHERE id != ?
             AND id NOT IN (SELECT blocker_id FROM la_user_blocks WHERE blocked_id = ?)
           ORDER BY updated_at DESC LIMIT 30`
        ).bind(session.user_id, session.user_id).all();
    const users = (res.results || []).map((u) => ({
      id: String(u.id),
      name: String(u.name || ''),
      picture: String(u.picture || ''),
      isAdmin: isAdminEmail(String(u.email || ''), env),
    }));
    return jsonResponse(request, { ok: true, users });
  }

  if (path === '/api/users/profile' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const urlObj = new URL(request.url);
    const targetId = String(urlObj.searchParams.get('userId') || '').trim() || session.user_id;
    const target = await env.DB.prepare(
      'SELECT id, name, email, picture, cover_picture, created_at, social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(targetId)
      .first();
    if (!target) return jsonResponse(request, { ok: false, error: 'USER_NOT_FOUND' }, 404);
    const targetSettings = parseSocialSettings(target.social_settings_json);
    const isSelf = String(target.id) === session.user_id;
    const isAdmin = isAdminEmail(session.email, env);
    let blockedByMe = false;
    let blockedMe = false;
    let friendStatus = 'none';
    if (!isSelf) {
      const pairKey = getPairKey(session.user_id, targetId);
      const [flags, frRow] = await Promise.all([
        getBlockFlagsDb(session.user_id, targetId),
        env.DB.prepare('SELECT requester_id, addressee_id, status FROM la_friendships WHERE pair_key = ? LIMIT 1')
          .bind(pairKey)
          .first(),
      ]);
      blockedByMe = flags.blockedByMe;
      blockedMe = flags.blockedMe;
      if (frRow) {
        if (String(frRow.status) === 'accepted') friendStatus = 'friends';
        else friendStatus = String(frRow.requester_id) === session.user_id ? 'outgoing_pending' : 'incoming_pending';
      }
    }

    const statsHiddenByPrivacy =
      !isSelf && !isAdmin && !blockedMe && targetSettings.statsVisibility === 'friends' && friendStatus !== 'friends';

    let stats = null;
    if ((!blockedMe && !statsHiddenByPrivacy) || isAdmin) {
      const [progRow, friendsRow, commentsRow, itemLikesRow, commentLikesRow, customDzikirRow, postsRow] =
        await Promise.all([
          env.DB.prepare(
            'SELECT bookmarks_json, last_read_json, tasbih_json, murotal_json, prefs_json, murotal_seconds FROM la_user_progress WHERE user_id = ? LIMIT 1'
          ).bind(targetId).first(),
          env.DB.prepare(
            `SELECT COUNT(*) AS cnt FROM la_friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`
          ).bind(targetId, targetId).first(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_social_comments WHERE author_id = ?').bind(targetId).first(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_social_likes WHERE user_id = ?').bind(targetId).first(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_social_comment_likes WHERE user_id = ?').bind(targetId).first(),
          isSelf || isAdmin
            ? env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_custom_dzikir WHERE user_id = ?').bind(targetId).first()
            : env.DB.prepare("SELECT COUNT(*) AS cnt FROM la_custom_dzikir WHERE user_id = ? AND visibility IN ('profile', 'public')").bind(targetId).first(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_profile_posts WHERE author_id = ?').bind(targetId).first().catch(() => ({ cnt: 0 })),
        ]);

      let bookmarksArr = [];
      let tasbihObj = {};
      let murotalObj = {};
      let lastReadRaw = null;
      try {
        bookmarksArr = progRow?.bookmarks_json ? JSON.parse(String(progRow.bookmarks_json)) : [];
      } catch {
        bookmarksArr = [];
      }
      try {
        tasbihObj = progRow?.tasbih_json ? JSON.parse(String(progRow.tasbih_json)) : {};
      } catch {
        tasbihObj = {};
      }
      try {
        murotalObj = progRow?.murotal_json ? JSON.parse(String(progRow.murotal_json)) : {};
      } catch {
        murotalObj = {};
      }
      try {
        lastReadRaw = progRow?.last_read_json ? JSON.parse(String(progRow.last_read_json)) : null;
      } catch {
        lastReadRaw = null;
      }
      const lastRead =
        lastReadRaw && Number(lastReadRaw.surahNo || lastReadRaw.surah || 0) > 0
          ? {
              surahNo: Number(lastReadRaw.surahNo || lastReadRaw.surah || 0),
              surahName: String(lastReadRaw.surahName || ''),
              ayatNo: Number(lastReadRaw.ayatNo || lastReadRaw.ayat || 1),
            }
          : null;

      const prefsObj = safeJsonParse(progRow?.prefs_json, {});
      const lvlRow = await env.DB.prepare('SELECT value_json FROM la_app_settings WHERE key = ? LIMIT 1')
        .bind('leveling')
        .first()
        .catch(() => null);
      const levelingCfg = sanitizeLevelingConfig(safeJsonParse(lvlRow?.value_json, null));
      const xp = extractXpFromPrefs(prefsObj);
      const level = computeLevelFromXp(xp, levelingCfg);

      stats = {
        totalDzikir: Math.max(0, Number(tasbihObj?.lifetimeTotal || 0)),
        murotalSeconds: Math.max(
          0,
          Number(progRow?.murotal_seconds || murotalObj?.totalSeconds || murotalObj?.totalSec || 0)
        ),
        bookmarkCount: Array.isArray(bookmarksArr) ? bookmarksArr.length : 0,
        lastRead,
        friendsCount: Number(friendsRow?.cnt || 0),
        commentsGivenCount: Number(commentsRow?.cnt || 0),
        likesGivenCount: Number(itemLikesRow?.cnt || 0) + Number(commentLikesRow?.cnt || 0),
        customDzikirCount: Number(customDzikirRow?.cnt || 0),
        postsCount: Number(postsRow?.cnt || 0),
        xp,
        level,
      };
    }

    const avatarHiddenByPrivacy = !isSelf && !isAdmin && targetSettings.avatarVisibility === 'private';
    const coverHiddenByPrivacy = !isSelf && !isAdmin && targetSettings.coverVisibility === 'private';
    const albumHiddenByPrivacy = !isSelf && !isAdmin && targetSettings.albumVisibility === 'private';

    return jsonResponse(request, {
      ok: true,
      profile: {
        id: String(target.id),
        name: String(target.name || ''),
        picture: avatarHiddenByPrivacy ? '' : String(target.picture || ''),
        coverPicture: coverHiddenByPrivacy ? '' : String(target.cover_picture || ''),
        isAdmin: isAdminEmail(String(target.email || ''), env),
        createdAt: Number(target.created_at || 0),
      },
      stats,
      relationship: {
        isSelf,
        friendStatus,
        blockedByMe,
        blockedMe,
        statsHiddenByPrivacy,
        allowFriendRequests: targetSettings.allowFriendRequests,
        avatarHiddenByPrivacy,
        coverHiddenByPrivacy,
        albumHiddenByPrivacy,
        ...(isSelf || isAdmin
          ? {
              avatarVisibility: targetSettings.avatarVisibility,
              coverVisibility: targetSettings.coverVisibility,
              albumVisibility: targetSettings.albumVisibility,
            }
          : {}),
      },
    });
  }

  // Profile Photo Album Endpoints
  if (path === '/api/users/photos' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const urlObj = new URL(request.url);
    const targetId = String(urlObj.searchParams.get('userId') || '').trim() || session.user_id;
    const target = await env.DB.prepare(
      'SELECT id, social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(targetId)
      .first();
    if (!target) return jsonResponse(request, { ok: true, photos: [], hiddenByPrivacy: false });
    const isSelf = String(target.id) === session.user_id;
    const isAdmin = isAdminEmail(session.email, env);
    const targetSettings = parseSocialSettings(target.social_settings_json);

    if (!isSelf && !isAdmin) {
      const flags = await getBlockFlagsDb(session.user_id, targetId);
      if (flags.blockedMe) {
        return jsonResponse(request, { ok: true, photos: [], hiddenByPrivacy: true });
      }
      if (targetSettings.albumVisibility === 'private') {
        return jsonResponse(request, { ok: true, photos: [], hiddenByPrivacy: true });
      }
    }

    const res =
      isSelf || isAdmin
        ? await env.DB.prepare(
            'SELECT id, user_id, kind, url, visibility, created_at FROM la_profile_photos WHERE user_id = ? ORDER BY created_at DESC LIMIT 60'
          )
            .bind(targetId)
            .all()
        : await env.DB.prepare(
            "SELECT id, user_id, kind, url, visibility, created_at FROM la_profile_photos WHERE user_id = ? AND visibility = 'public' ORDER BY created_at DESC LIMIT 60"
          )
            .bind(targetId)
            .all();

    const photos = (res.results || []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      kind: String(r.kind) === 'cover' ? 'cover' : 'avatar',
      url: String(r.url || ''),
      visibility: normalizeMediaVis(r.visibility),
      createdAt: Number(r.created_at || 0),
    }));

    return jsonResponse(request, {
      ok: true,
      photos,
      hiddenByPrivacy: false,
      ...(isSelf || isAdmin ? { albumVisibility: targetSettings.albumVisibility } : {}),
    });
  }

  if (path === '/api/users/photos' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const kind = body.kind === 'cover' ? 'cover' : 'avatar';
    const rawUrl = String(body.url || '').trim();
    const safeUrl = kind === 'cover' ? isSafeCoverUrl(rawUrl) : isSafeAvatarUrl(rawUrl);
    if (!safeUrl) {
      return jsonResponse(request, { ok: false, error: 'INVALID_IMAGE', detail: 'Format gambar tidak valid.' }, 400);
    }
    const visibility = normalizeMediaVis(body.visibility);
    const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_profile_photos WHERE user_id = ?')
      .bind(session.user_id)
      .first();
    if (Number(countRow?.cnt || 0) >= 40) {
      await env.DB.prepare(
        `DELETE FROM la_profile_photos WHERE id IN (
           SELECT id FROM la_profile_photos WHERE user_id = ? ORDER BY created_at ASC LIMIT ?
         )`
      )
        .bind(session.user_id, Number(countRow.cnt) - 39)
        .run();
    }
    const id = `ph_${crypto.randomUUID()}`;
    const now = Date.now();
    await env.DB.prepare(
      'INSERT INTO la_profile_photos (id, user_id, kind, url, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
      .bind(id, session.user_id, kind, safeUrl, visibility, now)
      .run();

    if (body.setActive) {
      if (kind === 'cover') {
        await env.DB.prepare('UPDATE la_users SET cover_picture = ?, updated_at = ? WHERE id = ?')
          .bind(safeUrl, now, session.user_id)
          .run();
      } else {
        await env.DB.prepare(
          'UPDATE la_users SET picture = ?, picture_customized = 1, updated_at = ? WHERE id = ?'
        )
          .bind(safeUrl, now, session.user_id)
          .run();
        await propagateUserIdentityDb(env.DB, session.user_id, String(session.name || ''), safeUrl);
      }
    }

    return jsonResponse(request, {
      ok: true,
      photo: { id, userId: session.user_id, kind, url: safeUrl, visibility, createdAt: now },
    });
  }

  if (path === '/api/users/photos/privacy' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    if (!id) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    const existing = await env.DB.prepare('SELECT * FROM la_profile_photos WHERE id = ? LIMIT 1')
      .bind(id)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (String(existing.user_id) !== session.user_id && !isAdminEmail(session.email, env)) {
      return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
    }
    const vis = normalizeMediaVis(body.visibility);
    await env.DB.prepare('UPDATE la_profile_photos SET visibility = ? WHERE id = ?')
      .bind(vis, id)
      .run();
    return jsonResponse(request, {
      ok: true,
      photo: {
        id: String(existing.id),
        userId: String(existing.user_id),
        kind: String(existing.kind) === 'cover' ? 'cover' : 'avatar',
        url: String(existing.url || ''),
        visibility: vis,
        createdAt: Number(existing.created_at || 0),
      },
    });
  }

  if (path === '/api/users/photos/delete' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    if (!id) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    const existing = await env.DB.prepare('SELECT * FROM la_profile_photos WHERE id = ? LIMIT 1')
      .bind(id)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (String(existing.user_id) !== session.user_id && !isAdminEmail(session.email, env)) {
      return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
    }
    await env.DB.prepare('DELETE FROM la_profile_photos WHERE id = ?').bind(id).run();
    let clearedActive = null;
    const owner = await env.DB.prepare('SELECT id, name, picture, cover_picture FROM la_users WHERE id = ? LIMIT 1')
      .bind(existing.user_id)
      .first();
    if (owner) {
      const now = Date.now();
      if (String(existing.kind) === 'avatar' && String(owner.picture || '') === String(existing.url || '')) {
        await env.DB.prepare(
          "UPDATE la_users SET picture = '', picture_customized = 1, updated_at = ? WHERE id = ?"
        )
          .bind(now, owner.id)
          .run();
        await propagateUserIdentityDb(env.DB, String(owner.id), String(owner.name || ''), '');
        clearedActive = 'avatar';
      } else if (String(existing.kind) === 'cover' && String(owner.cover_picture || '') === String(existing.url || '')) {
        await env.DB.prepare("UPDATE la_users SET cover_picture = '', updated_at = ? WHERE id = ?")
          .bind(now, owner.id)
          .run();
        clearedActive = 'cover';
      }
    }
    return jsonResponse(request, { ok: true, clearedActive });
  }

  if (path === '/api/users/posts' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const urlObj = new URL(request.url);
    const targetId = String(urlObj.searchParams.get('userId') || '').trim() || session.user_id;
    const target = await env.DB.prepare(
      'SELECT id, social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(targetId)
      .first();
    if (!target) return jsonResponse(request, { ok: false, error: 'USER_NOT_FOUND' }, 404);
    const isSelf = String(target.id) === session.user_id;
    const isAdmin = isAdminEmail(session.email, env);
    if (!isSelf && !isAdmin) {
      const targetSettings = parseSocialSettings(target.social_settings_json);
      const flags = await getBlockFlagsDb(session.user_id, targetId);
      if (flags.blockedMe) {
        return jsonResponse(request, { ok: true, posts: [], hiddenByPrivacy: true });
      }
      if (targetSettings.statsVisibility === 'friends') {
        const pairKey = getPairKey(session.user_id, targetId);
        const frRow = await env.DB.prepare(
          'SELECT status FROM la_friendships WHERE pair_key = ? LIMIT 1'
        )
          .bind(pairKey)
          .first();
        if (!frRow || String(frRow.status) !== 'accepted') {
          return jsonResponse(request, { ok: true, posts: [], hiddenByPrivacy: true });
        }
      }
    }
    const [res, socialSummary] = await Promise.all([
      env.DB.prepare(
        `SELECT p.*, u.name AS live_name, u.picture AS live_picture, u.email AS live_email
         FROM la_profile_posts p
         LEFT JOIN la_users u ON u.id = p.author_id
         WHERE p.author_id = ?
         ORDER BY p.created_at DESC
         LIMIT 50`
      )
        .bind(targetId)
        .all(),
      readSocialSummary(env.DB, session.user_id),
    ]);
    const posts = (res.results || []).map((r) => {
      const id = String(r.id);
      const st = socialSummary[id] || { likeCount: 0, commentCount: 0, shareCount: 0, likedByMe: false };
      return {
        id,
        authorId: String(r.author_id),
        authorName: String(r.live_name || 'Pengguna'),
        authorPicture: String(r.live_picture || ''),
        authorIsAdmin: isAdminEmail(String(r.live_email || ''), env),
        itemKind: String(r.item_kind) === 'ayat' ? 'ayat' : String(r.item_kind) === 'dzikir' ? 'dzikir' : 'doa',
        itemId: String(r.item_id || ''),
        title: String(r.title || ''),
        arab: String(r.arab || ''),
        latin: String(r.latin || ''),
        arti: String(r.arti || ''),
        caption: String(r.caption || ''),
        surahNo: Number(r.surah_no || 0),
        ayatNo: Number(r.ayat_no || 0),
        likeCount: Number(st.likeCount || 0),
        commentCount: Number(st.commentCount || 0),
        shareCount: Number(st.shareCount || 0),
        likedByMe: Boolean(st.likedByMe),
        createdAt: Number(r.created_at || 0),
      };
    });
    return jsonResponse(request, { ok: true, posts, hiddenByPrivacy: false });
  }

  if (path === '/api/users/posts' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const itemKind = body.itemKind === 'ayat' ? 'ayat' : body.itemKind === 'dzikir' ? 'dzikir' : 'doa';
    const title = String(body.title || '').trim().slice(0, 140);
    if (!title) return jsonResponse(request, { ok: false, error: 'TITLE_REQUIRED' }, 400);
    const itemId = String(body.itemId || '').trim().slice(0, 120);
    const arab = String(body.arab || '').trim().slice(0, 2000);
    const latin = String(body.latin || '').trim().slice(0, 2000);
    const arti = String(body.arti || '').trim().slice(0, 2000);
    const caption = String(body.caption || '').trim().slice(0, 400);
    const surahNo = Math.max(0, Math.min(114, Math.floor(Number(body.surahNo || 0))));
    const ayatNo = Math.max(0, Math.min(300, Math.floor(Number(body.ayatNo || 0))));
    const id = `post_${crypto.randomUUID()}`;
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO la_profile_posts
       (id, author_id, item_kind, item_id, title, arab, latin, arti, caption, surah_no, ayat_no, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, session.user_id, itemKind, itemId, title, arab, latin, arti, caption, surahNo, ayatNo, now)
      .run();
    return jsonResponse(request, {
      ok: true,
      post: {
        id,
        authorId: session.user_id,
        authorName: String(session.name || 'Pengguna'),
        authorPicture: String(session.picture || ''),
        authorIsAdmin: isAdminEmail(String(session.email || ''), env),
        itemKind,
        itemId,
        title,
        arab,
        latin,
        arti,
        caption,
        surahNo,
        ayatNo,
        likeCount: 0,
        commentCount: 0,
        shareCount: 0,
        likedByMe: false,
        createdAt: now,
      },
    });
  }

  if (path === '/api/users/posts/delete' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    if (!id) return jsonResponse(request, { ok: false, error: 'POST_ID_REQUIRED' }, 400);
    const existing = await env.DB.prepare('SELECT id, author_id FROM la_profile_posts WHERE id = ? LIMIT 1')
      .bind(id)
      .first();
    if (!existing) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    if (String(existing.author_id) !== session.user_id && !isAdminEmail(session.email, env)) {
      return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
    }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM la_profile_posts WHERE id = ?').bind(id),
      env.DB.prepare('DELETE FROM la_social_likes WHERE item_id = ?').bind(id),
      env.DB.prepare('DELETE FROM la_social_shares WHERE item_id = ?').bind(id),
      env.DB.prepare('DELETE FROM la_social_comment_likes WHERE comment_id IN (SELECT id FROM la_social_comments WHERE item_id = ?)').bind(id),
      env.DB.prepare('DELETE FROM la_social_comments WHERE item_id = ?').bind(id),
    ]);
    return jsonResponse(request, { ok: true });
  }

  if (path === '/api/users/blocked' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const res = await env.DB.prepare(
      `SELECT u.id, u.name, u.picture, u.email, b.created_at AS blocked_at
       FROM la_user_blocks b
       INNER JOIN la_users u ON u.id = b.blocked_id
       WHERE b.blocker_id = ?
       ORDER BY b.created_at DESC`
    )
      .bind(session.user_id)
      .all();
    const blocked = (res.results || []).map((r) => ({
      id: String(r.id),
      name: String(r.name || ''),
      picture: String(r.picture || ''),
      isAdmin: isAdminEmail(String(r.email || ''), env),
      blockedAt: Number(r.blocked_at || 0),
    }));
    return jsonResponse(request, { ok: true, blocked });
  }

  if (path === '/api/users/block' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const targetId = String(body.userId || '').trim();
    const action = String(body.action || 'block').trim();
    if (!targetId || targetId === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'CANNOT_BLOCK_SELF', detail: 'Tidak dapat memblokir diri sendiri.' }, 400);
    }
    if (action !== 'block' && action !== 'unblock') {
      return jsonResponse(request, { ok: false, error: 'INVALID_ACTION' }, 400);
    }
    const target = await env.DB.prepare('SELECT id FROM la_users WHERE id = ? LIMIT 1').bind(targetId).first();
    if (!target) return jsonResponse(request, { ok: false, error: 'USER_NOT_FOUND' }, 404);
    if (action === 'block') {
      const pairKey = getPairKey(session.user_id, targetId);
      await env.DB.batch([
        env.DB.prepare(
          'INSERT OR REPLACE INTO la_user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)'
        ).bind(session.user_id, targetId, Date.now()),
        env.DB.prepare('DELETE FROM la_friendships WHERE pair_key = ?').bind(pairKey),
      ]);
      return jsonResponse(request, { ok: true, blockedByMe: true });
    }
    await env.DB.prepare('DELETE FROM la_user_blocks WHERE blocker_id = ? AND blocked_id = ?')
      .bind(session.user_id, targetId)
      .run();
    return jsonResponse(request, { ok: true, blockedByMe: false });
  }

  if (path === '/api/friends' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const me = session.user_id;
    const res = await env.DB.prepare(
      `SELECT f.requester_id, f.addressee_id, f.status, f.created_at, f.updated_at,
              u.id, u.name, u.picture, u.email
       FROM la_friendships f
       INNER JOIN la_users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
       WHERE f.requester_id = ? OR f.addressee_id = ?
       ORDER BY f.updated_at DESC`
    )
      .bind(me, me, me)
      .all();
    const friends = [];
    const incomingRequests = [];
    const outgoingRequests = [];
    for (const r of res.results || []) {
      const row = {
        id: String(r.id),
        name: String(r.name || ''),
        picture: String(r.picture || ''),
        isAdmin: isAdminEmail(String(r.email || ''), env),
        since: String(r.status) === 'accepted' ? Number(r.updated_at || 0) : Number(r.created_at || 0),
      };
      if (String(r.status) === 'accepted') friends.push(row);
      else if (String(r.addressee_id) === me) incomingRequests.push(row);
      else outgoingRequests.push(row);
    }
    const meSettingsRow = await env.DB.prepare(
      'SELECT social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(me)
      .first();
    return jsonResponse(request, {
      ok: true,
      friends,
      incomingRequests,
      outgoingRequests,
      counts: {
        friends: friends.length,
        incoming: incomingRequests.length,
        outgoing: outgoingRequests.length,
      },
      settings: parseSocialSettings(meSettingsRow?.social_settings_json),
    });
  }

  if (path === '/api/friends/settings' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const row = await env.DB.prepare(
      'SELECT social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(session.user_id)
      .first();
    return jsonResponse(request, { ok: true, settings: parseSocialSettings(row?.social_settings_json) });
  }

  if (path === '/api/friends/settings' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const currentRow = await env.DB.prepare(
      'SELECT social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(session.user_id)
      .first();
    const prev = parseSocialSettings(currentRow?.social_settings_json);
    const next = {
      allowFriendRequests:
        typeof body.allowFriendRequests === 'boolean'
          ? body.allowFriendRequests
          : prev.allowFriendRequests,
      statsVisibility:
        body.statsVisibility === 'friends' || body.statsVisibility === 'public'
          ? body.statsVisibility
          : prev.statsVisibility,
      avatarVisibility:
        body.avatarVisibility === 'private' || body.avatarVisibility === 'public'
          ? body.avatarVisibility
          : prev.avatarVisibility,
      coverVisibility:
        body.coverVisibility === 'private' || body.coverVisibility === 'public'
          ? body.coverVisibility
          : prev.coverVisibility,
      albumVisibility:
        body.albumVisibility === 'private' || body.albumVisibility === 'public'
          ? body.albumVisibility
          : prev.albumVisibility,
    };
    await env.DB.prepare(
      'UPDATE la_users SET social_settings_json = ?, updated_at = ? WHERE id = ?'
    )
      .bind(JSON.stringify(next), Date.now(), session.user_id)
      .run();
    return jsonResponse(request, { ok: true, settings: next });
  }

  if (path === '/api/friends/request' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const targetId = String(body.userId || '').trim();
    if (!targetId || targetId === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'INVALID_TARGET' }, 400);
    }
    const target = await env.DB.prepare(
      'SELECT id, social_settings_json FROM la_users WHERE id = ? LIMIT 1'
    )
      .bind(targetId)
      .first();
    if (!target) return jsonResponse(request, { ok: false, error: 'USER_NOT_FOUND' }, 404);
    const targetSettings = parseSocialSettings(target.social_settings_json);
    const flags = await getBlockFlagsDb(session.user_id, targetId);
    if (flags.blockedByMe || flags.blockedMe) {
      return jsonResponse(request, {
        ok: false,
        error: 'USER_BLOCKED',
        detail: 'Tidak dapat mengirim permintaan pertemanan karena salah satu akun sedang diblokir.',
      }, 403);
    }
    const pairKey = getPairKey(session.user_id, targetId);
    const existing = await env.DB.prepare(
      'SELECT id, requester_id, addressee_id, status FROM la_friendships WHERE pair_key = ? LIMIT 1'
    ).bind(pairKey).first();
    const now = Date.now();
    const actorName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
    if (existing) {
      if (String(existing.status) === 'accepted') {
        return jsonResponse(request, { ok: true, friendStatus: 'friends' });
      }
      if (String(existing.addressee_id) === session.user_id) {
        await env.DB.prepare(
          `UPDATE la_friendships SET status = 'accepted', updated_at = ? WHERE pair_key = ?`
        ).bind(now, pairKey).run();
        await pushNotificationDb(env.DB, targetId, {
          type: 'friend_accepted',
          actorId: session.user_id,
          actorName,
          actorPicture: String(session.picture || ''),
          title: `${actorName} menerima permintaan pertemanan Anda`,
          body: 'Sekarang kalian berteman di Lentera Ayat.',
          targetKind: 'profile',
          targetPeerId: session.user_id,
        });
        return jsonResponse(request, { ok: true, friendStatus: 'friends' });
      }
      return jsonResponse(request, { ok: true, friendStatus: 'outgoing_pending' });
    }
    if (!targetSettings.allowFriendRequests) {
      return jsonResponse(request, {
        ok: false,
        error: 'FRIEND_REQUESTS_DISABLED',
        detail: 'Pengguna ini sedang menonaktifkan permintaan pertemanan baru.',
      }, 403);
    }
    await env.DB.prepare(
      `INSERT INTO la_friendships (id, requester_id, addressee_id, pair_key, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    )
      .bind(`fr_${now}_${crypto.randomUUID().slice(0, 8)}`, session.user_id, targetId, pairKey, now, now)
      .run();
    await pushNotificationDb(env.DB, targetId, {
      type: 'friend_request',
      actorId: session.user_id,
      actorName,
      actorPicture: String(session.picture || ''),
      title: `${actorName} mengirim permintaan pertemanan`,
      body: 'Ketuk untuk melihat profil atau menerima permintaan.',
      targetKind: 'friends',
      targetPeerId: session.user_id,
    });
    return jsonResponse(request, { ok: true, friendStatus: 'outgoing_pending' });
  }

  if (path === '/api/friends/respond' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const targetId = String(body.userId || '').trim();
    const action = String(body.action || '').trim();
    if (!targetId || targetId === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'INVALID_TARGET' }, 400);
    }
    const pairKey = getPairKey(session.user_id, targetId);
    const existing = await env.DB.prepare(
      'SELECT requester_id, addressee_id, status FROM la_friendships WHERE pair_key = ? LIMIT 1'
    ).bind(pairKey).first();
    if (!existing) return jsonResponse(request, { ok: true, friendStatus: 'none' });
    if (action === 'accept') {
      if (String(existing.status) !== 'pending' || String(existing.addressee_id) !== session.user_id) {
        return jsonResponse(request, { ok: false, error: 'INVALID_REQUEST' }, 400);
      }
      const flags = await getBlockFlagsDb(session.user_id, targetId);
      if (flags.blockedByMe || flags.blockedMe) {
        return jsonResponse(request, { ok: false, error: 'USER_BLOCKED' }, 403);
      }
      const now = Date.now();
      await env.DB.prepare(
        `UPDATE la_friendships SET status = 'accepted', updated_at = ? WHERE pair_key = ?`
      ).bind(now, pairKey).run();
      const actorName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
      await pushNotificationDb(env.DB, targetId, {
        type: 'friend_accepted',
        actorId: session.user_id,
        actorName,
        actorPicture: String(session.picture || ''),
        title: `${actorName} menerima permintaan pertemanan Anda`,
        body: 'Sekarang kalian berteman di Lentera Ayat.',
        targetKind: 'profile',
        targetPeerId: session.user_id,
      });
      return jsonResponse(request, { ok: true, friendStatus: 'friends' });
    }
    if (action === 'decline' || action === 'cancel' || action === 'remove') {
      await env.DB.prepare('DELETE FROM la_friendships WHERE pair_key = ?').bind(pairKey).run();
      return jsonResponse(request, { ok: true, friendStatus: 'none' });
    }
    return jsonResponse(request, { ok: false, error: 'INVALID_ACTION' }, 400);
  }

  if (path === '/api/users/report' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const reportedUserId = String(body.userId || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 300);
    if (!reason) return jsonResponse(request, { ok: false, error: 'EMPTY_REASON' }, 400);
    if (reportedUserId === session.user_id) return jsonResponse(request, { ok: false, error: 'CANNOT_REPORT_OWN' }, 400);
    const target = await env.DB.prepare('SELECT id, name, email, picture FROM la_users WHERE id = ? LIMIT 1')
      .bind(reportedUserId)
      .first();
    if (!target) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
    const now = Date.now();
    const reporterName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
    await env.DB.prepare(
      `INSERT INTO la_profile_reports
        (id, reported_user_id, reported_user_name, reported_user_email, reported_user_picture, reporter_id, reporter_name, reason, status, created_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, 0)
       ON CONFLICT(reported_user_id, reporter_id) DO UPDATE SET
         reported_user_name = excluded.reported_user_name,
         reported_user_picture = excluded.reported_user_picture,
         reason = excluded.reason,
         status = 'open',
         created_at = excluded.created_at,
         resolved_at = 0`
    )
      .bind(
        `prp_${now}_${crypto.randomUUID().slice(0, 8)}`,
        String(target.id),
        String(target.name || ''),
        String(target.email || ''),
        String(target.picture || ''),
        session.user_id,
        reporterName,
        reason,
        now
      )
      .run();
    return jsonResponse(request, { ok: true });
  }

  if (path === '/api/dm/conversations' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const me = session.user_id;
    const community = await readCommunityConfig(env.DB);
    await pruneExpiredDirectMessagesDb(env.DB, community);
    const [msgRes, unread] = await Promise.all([
      env.DB.prepare(
        `SELECT * FROM la_direct_messages
         WHERE sender_id = ? OR recipient_id = ?
         ORDER BY created_at DESC
         LIMIT 400`
      ).bind(me, me).all(),
      countUnreadForUserDb(env.DB, me),
    ]);
    const convMap = new Map();
    const peerIds = new Set();
    for (const m of msgRes.results || []) {
      const peerId = String(m.sender_id) === me ? String(m.recipient_id) : String(m.sender_id);
      peerIds.add(peerId);
      if (!convMap.has(peerId)) {
        convMap.set(peerId, {
          peerId,
          lastMessage: String(m.content || ''),
          lastMessageAt: Number(m.created_at || 0),
          lastSenderId: String(m.sender_id || ''),
          unreadCount: 0,
        });
      }
      if (String(m.recipient_id) === me && Number(m.read_at || 0) === 0) {
        convMap.get(peerId).unreadCount += 1;
      }
    }
    const peerLookup = new Map();
    for (const pid of peerIds) {
      const u = await env.DB.prepare('SELECT id, name, picture, email FROM la_users WHERE id = ? LIMIT 1').bind(pid).first();
      if (u) peerLookup.set(pid, u);
    }
    const conversations = Array.from(convMap.values()).map((c) => {
      const u = peerLookup.get(c.peerId);
      return {
        ...c,
        peerName: String(u?.name || 'Pengguna'),
        peerPicture: String(u?.picture || ''),
        peerIsAdmin: u ? isAdminEmail(String(u.email || ''), env) : false,
      };
    });
    return jsonResponse(request, {
      ok: true,
      conversations,
      dmEnabled: community.dmEnabled,
      chatAutoDeleteDefault: community.chatAutoDelete,
      ...unread,
    });
  }

  if (path === '/api/dm/messages' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const urlObj = new URL(request.url);
    const peerId = String(urlObj.searchParams.get('peerId') || '').trim();
    if (!peerId || peerId === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'INVALID_PEER' }, 400);
    }
    const convId = getConversationId(session.user_id, peerId);
    const community = await readCommunityConfig(env.DB);
    const autoDelete = await pruneExpiredDirectMessagesDb(env.DB, community, convId);
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('UPDATE la_direct_messages SET read_at = ? WHERE conversation_id = ? AND recipient_id = ? AND read_at = 0')
        .bind(now, convId, session.user_id),
      env.DB.prepare(`UPDATE la_notifications SET is_read = 1 WHERE user_id = ? AND type = 'dm' AND target_peer_id = ? AND is_read = 0`)
        .bind(session.user_id, peerId),
    ]);
    const [peerRow, msgRes, unread] = await Promise.all([
      env.DB.prepare('SELECT id, name, picture, email FROM la_users WHERE id = ? LIMIT 1').bind(peerId).first(),
      env.DB.prepare(
        `SELECT m.*, u.name AS sender_name, u.picture AS sender_picture
         FROM la_direct_messages m
         LEFT JOIN la_users u ON u.id = m.sender_id
         WHERE m.conversation_id = ?
         ORDER BY m.created_at ASC
         LIMIT 150`
      ).bind(convId).all(),
      countUnreadForUserDb(env.DB, session.user_id),
    ]);
    const messages = (msgRes.results || []).map((m) => ({
      id: String(m.id),
      conversationId: String(m.conversation_id),
      senderId: String(m.sender_id),
      senderName: String(m.sender_name || 'Pengguna'),
      senderPicture: String(m.sender_picture || ''),
      recipientId: String(m.recipient_id),
      content: String(m.content || ''),
      createdAt: Number(m.created_at || 0),
      readAt: Number(m.read_at || 0),
    }));
    return jsonResponse(request, {
      ok: true,
      peer: peerRow
        ? {
            id: String(peerRow.id),
            name: String(peerRow.name || ''),
            picture: String(peerRow.picture || ''),
            isAdmin: isAdminEmail(String(peerRow.email || ''), env),
          }
        : null,
      messages,
      dmEnabled: community.dmEnabled,
      autoDelete,
      chatAutoDeleteDefault: community.chatAutoDelete,
      ...unread,
    });
  }

  if (path === '/api/dm/settings' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const peerId = String(body.peerId || '').trim();
    const rawSetting = String(body.autoDelete || 'default').trim();
    if (!peerId || peerId === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'INVALID_PEER' }, 400);
    }
    if (rawSetting !== 'default' && !VALID_CHAT_AUTO_DELETE.has(rawSetting)) {
      return jsonResponse(request, { ok: false, error: 'INVALID_AUTO_DELETE' }, 400);
    }
    const convId = getConversationId(session.user_id, peerId);
    const now = Date.now();
    if (rawSetting === 'default') {
      await env.DB.prepare('DELETE FROM la_conversation_settings WHERE conversation_id = ?').bind(convId).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO la_conversation_settings (conversation_id, auto_delete, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(conversation_id) DO UPDATE SET auto_delete = excluded.auto_delete, updated_at = excluded.updated_at`
      ).bind(convId, rawSetting, now).run();
    }
    const community = await readCommunityConfig(env.DB);
    await pruneExpiredDirectMessagesDb(env.DB, community, convId);
    const effective = rawSetting === 'default' ? community.chatAutoDelete : rawSetting;
    return jsonResponse(request, {
      ok: true,
      autoDelete: rawSetting,
      effective,
      chatAutoDeleteDefault: community.chatAutoDelete,
    });
  }

  if (path === '/api/admin/dm/clear-all' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    if (!isAdminEmail(session.email, env)) {
      return jsonResponse(request, { ok: false, error: 'FORBIDDEN' }, 403);
    }
    const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM la_direct_messages').first();
    const deletedCount = Number(countRow?.cnt || 0);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM la_direct_messages'),
      env.DB.prepare(`DELETE FROM la_notifications WHERE type = 'dm'`),
    ]);
    return jsonResponse(request, { ok: true, deletedCount });
  }

  if (path === '/api/dm/messages' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const isAdmin = isAdminEmail(session.email, env);
    const [community, modRow] = await Promise.all([
      readCommunityConfig(env.DB),
      env.DB.prepare('SELECT dm_ban_until, ban_reason FROM la_user_moderation WHERE user_id = ? LIMIT 1')
        .bind(session.user_id)
        .first(),
    ]);
    if (!community.dmEnabled && !isAdmin) {
      return jsonResponse(request, {
        ok: false,
        error: 'DM_LOCKED',
        detail: 'Fitur pesan langsung sedang dinonaktifkan sementara oleh Admin.',
      }, 403);
    }
    if (!isAdmin && Number(modRow?.dm_ban_until || 0) > Date.now()) {
      return jsonResponse(request, {
        ok: false,
        error: 'DM_BANNED',
        banUntil: Number(modRow.dm_ban_until),
        detail: String(modRow.ban_reason || 'Akun Anda sedang dibatasi untuk mengirim pesan langsung.'),
      }, 403);
    }
    const body = await request.json().catch(() => ({}));
    const recipientId = String(body.recipientId || '').trim();
    const content = String(body.content || '').trim().slice(0, 1500);
    if (!recipientId || recipientId === session.user_id) {
      return jsonResponse(request, { ok: false, error: 'INVALID_PEER' }, 400);
    }
    if (!content) return jsonResponse(request, { ok: false, error: 'EMPTY_MESSAGE' }, 400);
    const recipient = await env.DB.prepare('SELECT id FROM la_users WHERE id = ? LIMIT 1').bind(recipientId).first();
    if (!recipient) return jsonResponse(request, { ok: false, error: 'USER_NOT_FOUND' }, 404);
    const dmBlockFlags = await getBlockFlagsDb(session.user_id, recipientId);
    if (dmBlockFlags.blockedByMe || dmBlockFlags.blockedMe) {
      return jsonResponse(request, {
        ok: false,
        error: 'USER_BLOCKED',
        detail: 'Tidak dapat mengirim pesan karena salah satu akun sedang diblokir.',
      }, 403);
    }
    const convId = getConversationId(session.user_id, recipientId);
    await pruneExpiredDirectMessagesDb(env.DB, community, convId);
    const now = Date.now();
    const id = `dm_${now}_${crypto.randomUUID().slice(0, 8)}`;
    await env.DB.prepare(
      `INSERT INTO la_direct_messages (id, conversation_id, sender_id, recipient_id, content, created_at, read_at)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    ).bind(id, convId, session.user_id, recipientId, content, now).run();
    const senderName = String(session.name || String(session.email || '').split('@')[0] || 'Pengguna').slice(0, 100);
    const senderPicture = String(session.picture || '');
    await pushNotificationDb(env.DB, recipientId, {
      type: 'dm',
      actorId: session.user_id,
      actorName: senderName,
      actorPicture: senderPicture,
      title: `Pesan baru dari ${senderName}`,
      body: content.slice(0, 140),
      targetKind: 'dm',
      targetPeerId: session.user_id,
    });
    return jsonResponse(request, {
      ok: true,
      message: {
        id,
        conversationId: convId,
        senderId: session.user_id,
        senderName,
        senderPicture,
        recipientId,
        content,
        createdAt: now,
        readAt: 0,
      },
    });
  }

  if (path === '/api/notifications' && request.method === 'GET') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const [res, unread] = await Promise.all([
      env.DB.prepare('SELECT * FROM la_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
        .bind(session.user_id)
        .all(),
      countUnreadForUserDb(env.DB, session.user_id),
    ]);
    const notifications = (res.results || []).map((n) => ({
      id: String(n.id),
      type: String(n.type),
      actorId: String(n.actor_id || ''),
      actorName: String(n.actor_name || ''),
      actorPicture: String(n.actor_picture || ''),
      title: String(n.title || ''),
      body: String(n.body || ''),
      targetKind: n.target_kind ? String(n.target_kind) : undefined,
      targetItemId: n.target_item_id ? String(n.target_item_id) : undefined,
      targetPeerId: n.target_peer_id ? String(n.target_peer_id) : undefined,
      isRead: Number(n.is_read || 0) === 1,
      createdAt: Number(n.created_at || 0),
    }));
    if (isAdminEmail(session.email, env)) {
      const subIds = Array.from(
        new Set(
          notifications
            .filter((n) => n.type === 'admin_request' && n.targetItemId)
            .map((n) => n.targetItemId)
        )
      );
      if (subIds.length > 0) {
        const placeholders = subIds.map(() => '?').join(',');
        const subRes = await env.DB.prepare(
          `SELECT id, status FROM la_dzikir_submissions WHERE id IN (${placeholders})`
        )
          .bind(...subIds)
          .all()
          .catch(() => ({ results: [] }));
        const statusMap = new Map(
          (subRes.results || []).map((r) => [String(r.id), String(r.status || '')])
        );
        for (const n of notifications) {
          if (n.type === 'admin_request' && n.targetItemId) {
            n.submissionStatus = statusMap.get(n.targetItemId) || 'deleted';
          }
        }
      }
    }
    return jsonResponse(request, { ok: true, notifications, ...unread });
  }

  if (path === '/api/notifications/read' && request.method === 'POST') {
    const session = await requireSession(request, env.DB);
    if (!session) return jsonResponse(request, { ok: false, error: 'TOKEN_EXPIRED' }, 401);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    if (!id || id === 'all') {
      await env.DB.prepare('UPDATE la_notifications SET is_read = 1 WHERE user_id = ?').bind(session.user_id).run();
    } else {
      await env.DB.prepare('UPDATE la_notifications SET is_read = 1 WHERE user_id = ? AND id = ?')
        .bind(session.user_id, id)
        .run();
    }
    const unread = await countUnreadForUserDb(env.DB, session.user_id);
    return jsonResponse(request, { ok: true, ...unread });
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

    if (path === '/api/admin/comment-reports' && request.method === 'GET') {
      const reports = await listCommentReportsDb(env.DB);
      return jsonResponse(request, { ok: true, reports });
    }

    if (path === '/api/admin/comment-reports/resolve' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const reportId = String(body.reportId || '').trim();
      const action = String(body.action || '').trim();
      const row = await env.DB.prepare('SELECT * FROM la_comment_reports WHERE id = ? LIMIT 1')
        .bind(reportId)
        .first();
      if (!row) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
      const now = Date.now();
      if (action === 'delete_comment') {
        const deleted = await deleteCommentCascadeDb(env.DB, String(row.comment_id));
        const ids = deleted ? deleted.deletedIds : [String(row.comment_id)];
        await env.DB.batch(
          ids.map((cid) =>
            env.DB.prepare(
              `UPDATE la_comment_reports SET status = 'resolved', resolved_at = ? WHERE comment_id = ? AND status = 'open'`
            ).bind(now, cid)
          )
        );
        await env.DB.prepare(
          `UPDATE la_comment_reports SET status = 'resolved', resolved_at = ? WHERE id = ?`
        ).bind(now, reportId).run();
      } else if (action === 'dismiss') {
        await env.DB.prepare(
          `UPDATE la_comment_reports SET status = 'dismissed', resolved_at = ? WHERE id = ?`
        ).bind(now, reportId).run();
      } else if (action === 'resolve') {
        await env.DB.prepare(
          `UPDATE la_comment_reports SET status = 'resolved', resolved_at = ? WHERE id = ?`
        ).bind(now, reportId).run();
      } else {
        return jsonResponse(request, { ok: false, error: 'INVALID_ACTION' }, 400);
      }
      const reports = await listCommentReportsDb(env.DB);
      return jsonResponse(request, { ok: true, reports });
    }

    if (path === '/api/admin/users/rename' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const userId = String(body.userId || '').trim();
      const target = await env.DB.prepare('SELECT id, name, picture FROM la_users WHERE id = ? LIMIT 1')
        .bind(userId)
        .first();
      if (!target) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
      const now = Date.now();
      let nextName = String(target.name || '');
      let nextPicture = String(target.picture || '');
      let adminNameChanged = false;
      let adminPicReset = false;
      if (body.name !== undefined) {
        const cleaned = sanitizeDisplayName(body.name);
        if (cleaned.length < 2) return jsonResponse(request, { ok: false, error: 'INVALID_NAME' }, 400);
        await env.DB.prepare(
          `INSERT INTO la_user_name_changes (id, user_id, old_name, new_name, changed_by, created_at) VALUES (?, ?, ?, ?, 'admin', ?)`
        ).bind(`nch_${now}_${crypto.randomUUID().slice(0, 8)}`, userId, nextName, cleaned, now).run();
        nextName = cleaned;
        adminNameChanged = true;
      }
      if (body.resetPicture === true) {
        nextPicture = '';
        adminPicReset = true;
      }
      await env.DB.prepare(
        `UPDATE la_users
         SET name = ?,
             picture = ?,
             name_customized = CASE WHEN ? = 1 THEN 1 ELSE name_customized END,
             picture_customized = CASE WHEN ? = 1 THEN 1 ELSE picture_customized END,
             updated_at = ?
         WHERE id = ?`
      )
        .bind(nextName, nextPicture, adminNameChanged ? 1 : 0, adminPicReset ? 1 : 0, now, userId)
        .run();
      await propagateUserIdentityDb(env.DB, userId, nextName, nextPicture);
      await pushNotificationDb(env.DB, userId, {
        type: 'moderation',
        actorId: session.user_id,
        actorName: 'Admin',
        actorPicture: '',
        title: 'Profil Anda diperbarui oleh Admin',
        body: `Nama pengguna Anda saat ini adalah "${nextName}".`,
        targetKind: 'settings',
      });
      return jsonResponse(request, { ok: true, user: { id: userId, name: nextName, picture: nextPicture } });
    }

    if (path === '/api/admin/users/moderate' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const userId = String(body.userId || '').trim();
      const target = await env.DB.prepare('SELECT id FROM la_users WHERE id = ? LIMIT 1').bind(userId).first();
      if (!target) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
      const scope = String(body.target || 'both');
      const durationKey = String(body.duration || 'unblock');
      const reason = String(body.reason || '').trim().slice(0, 240);
      const now = Date.now();
      let until = 0;
      let label = 'dibuka';
      if (durationKey === '1h') { until = now + 3600_000; label = '1 jam'; }
      else if (durationKey === '1d') { until = now + 86400_000; label = '1 hari'; }
      else if (durationKey === '7d') { until = now + 7 * 86400_000; label = '7 hari'; }
      else if (durationKey === '30d') { until = now + 30 * 86400_000; label = '30 hari'; }
      else if (durationKey === 'permanent') { until = PERMANENT_BAN_TS; label = 'permanen'; }

      const existing = await env.DB.prepare(
        'SELECT comment_ban_until, dm_ban_until, ban_reason FROM la_user_moderation WHERE user_id = ? LIMIT 1'
      ).bind(userId).first();
      const nextCommentBan = scope === 'comment' || scope === 'both' ? until : Number(existing?.comment_ban_until || 0);
      const nextDmBan = scope === 'dm' || scope === 'both' ? until : Number(existing?.dm_ban_until || 0);
      const nextReason = until > 0 ? reason : nextCommentBan > 0 || nextDmBan > 0 ? String(existing?.ban_reason || '') : '';

      await env.DB.prepare(
        `INSERT INTO la_user_moderation (user_id, comment_ban_until, dm_ban_until, ban_reason, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           comment_ban_until = excluded.comment_ban_until,
           dm_ban_until = excluded.dm_ban_until,
           ban_reason = excluded.ban_reason,
           updated_at = excluded.updated_at`
      ).bind(userId, nextCommentBan, nextDmBan, nextReason, now).run();

      const scopeLabel = scope === 'comment' ? 'komentar' : scope === 'dm' ? 'pesan langsung (inbox)' : 'komentar & pesan langsung';
      await pushNotificationDb(env.DB, userId, {
        type: 'moderation',
        actorId: session.user_id,
        actorName: 'Admin',
        actorPicture: '',
        title: until > 0 ? `Pembatasan ${scopeLabel} (${label})` : `Pembatasan ${scopeLabel} dicabut`,
        body: until > 0 ? (reason || `Akun Anda dibatasi sementara pada ${scopeLabel}.`) : 'Akses Anda telah dipulihkan oleh Admin.',
        targetKind: 'settings',
      });

      return jsonResponse(request, {
        ok: true,
        moderation: { userId, commentBanUntil: nextCommentBan, dmBanUntil: nextDmBan, banReason: nextReason },
      });
    }

    if (path === '/api/admin/profile-reports' && request.method === 'GET') {
      const reports = await listProfileReportsDb(env.DB);
      return jsonResponse(request, { ok: true, reports });
    }

    if (path === '/api/admin/profile-reports/resolve' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const reportId = String(body.reportId || '').trim();
      const action = String(body.action || '').trim();
      const row = await env.DB.prepare('SELECT id FROM la_profile_reports WHERE id = ? LIMIT 1').bind(reportId).first();
      if (!row) return jsonResponse(request, { ok: false, error: 'NOT_FOUND' }, 404);
      const now = Date.now();
      if (action === 'dismiss' || action === 'resolve') {
        const status = action === 'dismiss' ? 'dismissed' : 'resolved';
        await env.DB.prepare('UPDATE la_profile_reports SET status = ?, resolved_at = ? WHERE id = ?')
          .bind(status, now, reportId)
          .run();
      } else {
        return jsonResponse(request, { ok: false, error: 'INVALID_ACTION' }, 400);
      }
      const reports = await listProfileReportsDb(env.DB);
      return jsonResponse(request, { ok: true, reports });
    }

    if (path === '/api/admin/overview' && request.method === 'GET') {
      const globalStats = await readGlobalStats(env.DB);
      const dzikirRow = await env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM la_custom_dzikir'
      ).first();
      const [config, qrStored, submissions, commentReports, profileReports] = await Promise.all([
        readAppConfig(env.DB),
        readQrStoredConfig(env.DB),
        listSubmissionsFromDb(env.DB),
        listCommentReportsDb(env.DB),
        listProfileReportsDb(env.DB),
      ]);
      const usersRes = await env.DB.prepare(
        `SELECT u.id, u.email, u.name, u.picture, u.created_at, u.updated_at,
                p.bookmarks_json, p.tasbih_json, p.prefs_json, p.murotal_seconds, p.updated_at AS progress_updated_at,
                m.comment_ban_until, m.dm_ban_until, m.ban_reason
         FROM la_users u
         LEFT JOIN la_user_progress p ON p.user_id = u.id
         LEFT JOIN la_user_moderation m ON m.user_id = u.id
         ORDER BY COALESCE(p.updated_at, u.updated_at) DESC
         LIMIT 200`
      ).all();

      const levelingCfg = sanitizeLevelingConfig(config.leveling);
      const users = (usersRes.results || []).map((r) => {
        const bookmarks = safeJsonParse(r.bookmarks_json, []);
        const tasbih = safeJsonParse(r.tasbih_json, null);
        const prefsObj = safeJsonParse(r.prefs_json, {});
        const xp = extractXpFromPrefs(prefsObj);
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
          xp,
          level: computeLevelFromXp(xp, levelingCfg),
          commentBanUntil: Number(r.comment_ban_until || 0),
          dmBanUntil: Number(r.dm_ban_until || 0),
          banReason: String(r.ban_reason || ''),
        };
      });
      return jsonResponse(request, {
        ok: true,
        globalStats,
        totalCustomDzikir: Number(dzikirRow?.cnt || 0),
        users,
        submissions,
        commentReports,
        profileReports,
        ...config,
        qr: toAdminQrConfig(qrStored, env?.GARISKODE_API_KEY),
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

      if (body.community && typeof body.community === 'object') {
        const cleanComm = sanitizeCommunityConfig(body.community);
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('community', JSON.stringify(cleanComm), now)
        );
        await pruneExpiredDirectMessagesDb(env.DB, cleanComm);
        autoNotes.push({
          title: 'Pengaturan Komunitas & Moderasi Diperbarui',
          desc: `Komentar: ${cleanComm.commentsEnabled ? 'Aktif' : 'Dikunci'} · Chat Langsung: ${cleanComm.dmEnabled ? 'Aktif' : 'Dikunci'} · Hapus otomatis chat: ${cleanComm.chatAutoDelete}.`,
        });
      }

      if (body.leveling && typeof body.leveling === 'object') {
        const cleanLvl = sanitizeLevelingConfig(body.leveling);
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('leveling', JSON.stringify(cleanLvl), now)
        );
        autoNotes.push({
          title: 'Pengaturan Quest & Level Diperbarui',
          desc: `Status: ${cleanLvl.enabled ? 'Aktif' : 'Nonaktif'} · Level Maksimal: ${cleanLvl.maxLevel} · XP Dasar: ${cleanLvl.baseXp}.`,
        });
      }

      if (body.publisher && typeof body.publisher === 'object') {
        const cleanPub = sanitizePublisherConfig({
          ...body.publisher,
          updatedAt: new Date(now).toISOString().slice(0, 10),
        });
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('publisher', JSON.stringify(cleanPub), now)
        );
        autoNotes.push({
          title: 'Halaman & Kontak Resmi Diperbarui',
          desc: `Identitas situs, banner support, footer, atau konten halaman edukasi/kebijakan telah disesuaikan.`,
        });
      }

      if (body.qr && typeof body.qr === 'object') {
        const prevQr = await readQrStoredConfig(env.DB);
        const cleanQr = sanitizeQrStoredConfig(body.qr, prevQr);
        statements.push(
          env.DB.prepare(
            `INSERT INTO la_app_settings (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          ).bind('qr', JSON.stringify(cleanQr), now)
        );
        autoNotes.push({
          title: 'Pengaturan QR Code Kartu Bagikan Diperbarui',
          desc: `Status QR: ${cleanQr.enabled ? 'Aktif' : 'Nonaktif'} · Logo tengah: ${cleanQr.showLogo ? 'Aktif' : 'Nonaktif'}.`,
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
      const [config, qrStored] = await Promise.all([
        readAppConfig(env.DB),
        readQrStoredConfig(env.DB),
      ]);
      return jsonResponse(request, {
        ok: true,
        ...config,
        qr: toAdminQrConfig(qrStored, env?.GARISKODE_API_KEY),
      });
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
    // Keep ownership meta tag in initial HTML for verification.
    // Ad scripts (adsbygoogle.js & gpt.js) are loaded dynamically by the app
    // ONLY on content-rich publisher screens, never on the boot loader or private tabs.
    addMeta('name', 'google-adsense-account', seo.adsenseClientId);
  }
  if (seo.enableJsonLd) {
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: seo.ogSiteName || seo.siteTitle,
      applicationCategory: 'EducationalApplication',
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
      const pages = [
        { path: '/', freq: 'daily', prio: '1.0' },
        { path: '/panduan-tajwid.html', freq: 'monthly', prio: '0.8' },
        { path: '/panduan-sholat.html', freq: 'monthly', prio: '0.8' },
        { path: '/tentang.html', freq: 'monthly', prio: '0.7' },
        { path: '/kebijakan-privasi.html', freq: 'yearly', prio: '0.5' },
        { path: '/syarat-ketentuan.html', freq: 'yearly', prio: '0.5' },
        { path: '/kontak.html', freq: 'yearly', prio: '0.5' },
      ];
      const urlEntries = pages
        .map(
          (p) =>
            `  <url>\n` +
            `    <loc>${escapeHtmlAttr(`${base}${p.path}`)}</loc>\n` +
            `    <changefreq>${p.freq}</changefreq>\n` +
            `    <priority>${p.prio}</priority>\n` +
            `  </url>`
        )
        .join('\n');
      const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `${urlEntries}\n` +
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
        } else if (seo.adManagerEnabled && seo.adManagerNetworkCode) {
          lines.push('# Tambahkan baris google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0 di Admin Panel.');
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
