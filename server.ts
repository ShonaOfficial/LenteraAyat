import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { ServerPersistence, type ServerSnapshotData } from './server/persistence.ts';
import {
  computeServerLevel,
  executeServerClaimAllQuests,
  executeServerClaimQuest,
  mergeAuthoritativeQuestState,
  type ServerLevelingConfig,
} from './server/questValidation.ts';

// Express server porting worker/index.js (/api/*) for AI Studio Web (Node.js) runtime.
// Persists server state atomically to .data/store.json (falls back to in-memory if read-only).

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;

interface AppAnnouncement {
  enabled: boolean;
  title: string;
  message: string;
}

interface AppChangelogItem {
  title: string;
  desc: string;
  date?: string;
  source?: 'auto' | 'manual';
}

interface AppChangelog {
  version: string;
  autoTrack?: boolean;
  items: AppChangelogItem[];
}

interface AppDoaItem {
  id: string;
  title: string;
  category?: string;
  kind?: 'doa' | 'dzikir';
  arab: string;
  latin: string;
  arti: string;
  target: number;
  createdAt?: number;
  hidden?: boolean;
  source?: 'builtin' | 'admin' | 'community';
  authorId?: string;
  authorName?: string;
  authorEmail?: string;
  submissionId?: string;
}

type SubmissionStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'delete_requested'
  | 'deleted';

interface StoredSubmission {
  id: string;
  sourceItemId: string;
  kind: 'doa' | 'dzikir';
  category: string;
  title: string;
  arab: string;
  latin: string;
  arti: string;
  target: number;
  authorId: string;
  authorName: string;
  authorEmail: string;
  status: SubmissionStatus;
  adminNote: string;
  deleteReason: string;
  approvedDoaId: string;
  requestedByName?: string;
  createdAt: number;
  updatedAt: number;
}

interface AppSupportConfig {
  enabled: boolean;
  title: string;
  description: string;
  closingNote: string;
  donationEnabled: boolean;
  donationTitle: string;
  donationNote: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  ewalletName: string;
  ewalletNumber: string;
  donationLinkLabel: string;
  donationLinkUrl: string;
  qrisImageUrl: string;
}

interface AppMemorialConfig {
  badge: string;
  headerSubtitle: string;
  arabicFull: string;
  heading: string;
  name: string;
  birth: string;
  death: string;
  prayer: string;
  fatihah: string;
  loaderSeconds: number;
}

interface AppSeoConfig {
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  author: string;
  canonicalUrl: string;
  robots: 'index, follow' | 'index, nofollow' | 'noindex, follow' | 'noindex, nofollow';
  themeColor: string;
  language: string;
  ogType: 'website' | 'article';
  ogSiteName: string;
  ogLocale: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  twitterCard: 'summary_large_image' | 'summary';
  twitterSite: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string;
  googleSiteVerification: string;
  googleHtmlVerificationFile: string;
  bingSiteVerification: string;
  yandexVerification: string;
  enableJsonLd: boolean;
  adsenseEnabled: boolean;
  adsenseClientId: string;
  adsTxtContent: string;
  adManagerEnabled: boolean;
  adManagerNetworkCode: string;
  adManagerAdUnitPath: string;
  adManagerSingleRequest: boolean;
  adManagerCollapseEmptyDivs: boolean;
}

type MenuBadge = 'none' | 'new' | 'coming_soon';

interface AppMenuItemConfig {
  id: string;
  enabled: boolean;
  badge: MenuBadge;
}

interface StoredUser {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  picture: string;
  coverPicture?: string;
  pictureCustomized?: boolean;
  nameCustomized?: boolean;
  socialSettings?: {
    allowFriendRequests: boolean;
    statsVisibility: 'public' | 'friends';
    avatarVisibility?: 'public' | 'private';
    coverVisibility?: 'public' | 'private';
    albumVisibility?: 'public' | 'private';
  };
  createdAt: number;
  updatedAt: number;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
  createdAt: number;
}

interface StoredProgress {
  bookmarks: unknown[];
  lastRead: unknown;
  tasbih: { lifetimeTotal?: number; [key: string]: unknown } | null;
  murotal: Record<string, unknown> | null;
  prefs: Record<string, unknown>;
  murotalSeconds: number;
  updatedAt: number;
}

interface StoredDzikir {
  userId: string;
  id: string;
  title: string;
  arab: string;
  latin: string;
  arti: string;
  target: number;
  kind: 'doa' | 'dzikir';
  visibility: 'private' | 'profile' | 'public';
  createdAt: number;
}

function normalizeDzikirVisibility(val: unknown): 'private' | 'profile' | 'public' {
  if (val === 'public' || val === 'profile' || val === 'private') return val;
  return 'private';
}

function normalizeDzikirKind(val: unknown, id = ''): 'doa' | 'dzikir' {
  if (val === 'doa' || val === 'dzikir') return val;
  return String(id).startsWith('custom_doa_') ? 'doa' : 'dzikir';
}

const DEFAULT_ANNOUNCEMENT: AppAnnouncement = {
  enabled: true,
  title: "Belajar Iqra' lebih interaktif cobain deh!",
  message: 'Klik menu Iqra & tajwid -> Latihan Baca Iqra Jilid 1-6...',
};

const DEFAULT_CHANGELOG: AppChangelog = {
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

const DEFAULT_SUPPORT: AppSupportConfig = {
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

const DEFAULT_MEMORIAL: AppMemorialConfig = {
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

const DEFAULT_SEO: AppSeoConfig = {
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

// In-memory store (replaces Cloudflare D1 binding env.DB)
const usersById = new Map<string, StoredUser>();
const sessionsByHash = new Map<string, StoredSession>();
const progressByUserId = new Map<string, StoredProgress>();
const dzikirByUserId = new Map<string, Map<string, StoredDzikir>>();
const submissionsById = new Map<string, StoredSubmission>();
interface StoredSocialComment {
  id: string;
  itemId: string;
  itemKind: 'doa' | 'dzikir' | 'post';
  parentId: string;
  rootId: string;
  replyToUserId: string;
  replyToName: string;
  authorId: string;
  authorName: string;
  authorPicture: string;
  content: string;
  createdAt: number;
}
interface StoredCommentReport {
  id: string;
  commentId: string;
  itemId: string;
  itemKind: 'doa' | 'dzikir';
  commentContent: string;
  commentAuthorId: string;
  commentAuthorName: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: number;
  resolvedAt: number;
}
interface StoredDirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  content: string;
  createdAt: number;
  readAt: number;
}
interface StoredNotification {
  id: string;
  userId: string;
  type:
    | 'comment_reply'
    | 'comment_like'
    | 'dm'
    | 'moderation'
    | 'friend_request'
    | 'friend_accepted'
    | 'admin_request';
  actorId: string;
  actorName: string;
  actorPicture: string;
  title: string;
  body: string;
  targetKind?: 'doa' | 'dzikir' | 'dm' | 'settings' | 'profile' | 'friends' | 'admin_submission' | 'admin_delete';
  targetItemId?: string;
  targetPeerId?: string;
  submissionStatus?: 'pending' | 'approved' | 'rejected' | 'delete_requested' | 'deleted';
  isRead: boolean;
  createdAt: number;
}
interface StoredFriendship {
  id: string;
  requesterId: string;
  addresseeId: string;
  pairKey: string;
  status: 'pending' | 'accepted';
  createdAt: number;
  updatedAt: number;
}
interface StoredProfilePost {
  id: string;
  authorId: string;
  itemKind: 'doa' | 'dzikir' | 'ayat';
  itemId: string;
  title: string;
  arab: string;
  latin: string;
  arti: string;
  caption: string;
  surahNo: number;
  ayatNo: number;
  createdAt: number;
}
interface StoredUserModeration {
  commentBanUntil: number;
  dmBanUntil: number;
  banReason: string;
  updatedAt: number;
}
interface StoredNameChangeEntry {
  oldName: string;
  newName: string;
  changedBy: 'user' | 'admin';
  createdAt: number;
}
interface StoredProfileReport {
  id: string;
  reportedUserId: string;
  reportedUserName: string;
  reportedUserEmail: string;
  reportedUserPicture: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: number;
  resolvedAt: number;
}
type ChatAutoDeleteOption = 'off' | '24h' | '3d' | '7d' | '14d' | '30d';
interface AppCommunityConfig {
  commentsEnabled: boolean;
  dmEnabled: boolean;
  allowUsernameChange: boolean;
  usernameChangeLimit: number;
  usernameChangePeriod: 'day' | 'month' | 'year';
  chatAutoDelete: ChatAutoDeleteOption;
  commentsInitialCount: number;
  repliesInitialCount: number;
  commentsLoadMoreStep: number;
}
const DEFAULT_COMMUNITY: AppCommunityConfig = {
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
interface AppPublisherConfig {
  siteName: string;
  siteUrl: string;
  contactEmail: string;
  contactNote: string;
  footerText: string;
  supportBannerTitle: string;
  supportBannerBody: string;
  showGuidesSection: boolean;
  showPolicyFooter: boolean;
  aboutTitle: string;
  aboutBody: string;
  privacyTitle: string;
  privacyBody: string;
  termsTitle: string;
  termsBody: string;
  tajwidTitle: string;
  tajwidBody: string;
  sholatTitle: string;
  sholatBody: string;
  updatedAt?: string;
}
const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
interface StoredQrConfig {
  enabled: boolean;
  apiBaseUrl: string;
  showLogo: boolean;
  logoUrl: string;
  logoPreset: string;
  logoSize: string;
  logoShape: 'rounded' | 'circle' | 'square';
  size: number;
  fg: string;
  bg: string;
  ecc: 'L' | 'M' | 'Q' | 'H';
  apiKey: string;
}
const MAX_QR_LOGO_DATA_URL_LEN = 250_000;
const QR_HEX_RE = /^[0-9A-Fa-f]{6}$/;
const QR_ECC_SET = new Set<string>(['L', 'M', 'Q', 'H']);
const QR_LOGO_SHAPE_SET = new Set<string>(['rounded', 'circle', 'square']);
const QR_LOGO_PRESET_RE = /^[a-zA-Z0-9_-]{1,40}$/;
const QR_LOGO_SIZE_RE = /^(0?\.\d{1,3}|\d{1,3})$/;
const DEFAULT_QR_CONFIG: StoredQrConfig = {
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
function sanitizeQrLogoUrl(raw: unknown): string {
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
function sanitizeQrLogoPreset(raw: unknown): string {
  const s = String(raw || '').trim();
  return QR_LOGO_PRESET_RE.test(s) ? s : '';
}
function sanitizeQrLogoSize(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s || !QR_LOGO_SIZE_RE.test(s)) return '';
  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0) return '';
  // GarisKode expects integer percentage (12-22). Convert legacy decimal inputs like 0.18 -> 18.
  const pct = num < 1 ? Math.round(num * 100) : Math.round(num);
  return String(Math.max(12, Math.min(22, pct)));
}
function sanitizeQrLogoShape(raw: unknown): 'rounded' | 'circle' | 'square' {
  const s = String(raw || '').trim().toLowerCase();
  return (QR_LOGO_SHAPE_SET.has(s) ? s : 'rounded') as 'rounded' | 'circle' | 'square';
}
function qrHexLuminance(hex: string): number {
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const ch = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}
function ensureQrContrast(fgHex: string, bgHex: string): { fg: string; bg: string } {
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
function buildQrUpstreamUrl(
  baseUrl: string,
  data: string,
  opts: {
    format?: string;
    size?: number;
    fg?: string;
    bg?: string;
    ecc?: string;
    logoPreset?: string;
    logo?: string;
    logoSize?: string;
    logoShape?: string;
  } = {}
): string {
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
function sanitizeQrHex(raw: unknown, fallback: string): string {
  const cleaned = String(raw || '').replace(/^#/, '').trim().toUpperCase();
  return QR_HEX_RE.test(cleaned) ? cleaned : fallback;
}
function sanitizeQrBaseUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return DEFAULT_QR_CONFIG.apiBaseUrl;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '').slice(0, 240);
    }
  } catch {
    // Fallback
  }
  return DEFAULT_QR_CONFIG.apiBaseUrl;
}
function sanitizeQrStoredConfig(raw: unknown, existing?: StoredQrConfig): StoredQrConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const prev = existing || DEFAULT_QR_CONFIG;
  const rawSize = Number(obj.size ?? prev.size);
  const size = Number.isFinite(rawSize)
    ? Math.max(120, Math.min(500, Math.round(rawSize)))
    : DEFAULT_QR_CONFIG.size;
  const rawEcc = String(obj.ecc || prev.ecc || 'H').toUpperCase();
  const ecc = (QR_ECC_SET.has(rawEcc) ? rawEcc : 'H') as 'L' | 'M' | 'Q' | 'H';
  let apiKey = prev.apiKey || '';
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
function toPublicQrConfig(stored: unknown) {
  const clean = sanitizeQrStoredConfig(stored, DEFAULT_QR_CONFIG);
  const envKey = String(process.env.GARISKODE_API_KEY || '').trim();
  const effectiveKey = clean.apiKey || envKey;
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
function toAdminQrConfig(stored: unknown) {
  const pub = toPublicQrConfig(stored);
  const clean = sanitizeQrStoredConfig(stored, DEFAULT_QR_CONFIG);
  const effectiveKey = clean.apiKey || String(process.env.GARISKODE_API_KEY || '').trim();
  return {
    ...pub,
    apiKeyPreview: effectiveKey
      ? effectiveKey.length > 6
        ? `••••${effectiveKey.slice(-4)}`
        : '••••'
      : '',
  };
}
const DEFAULT_PUBLISHER: AppPublisherConfig = {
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
function sanitizePublisherText(raw: unknown, fallback: string, maxLen: number): string {
  const val = raw === undefined || raw === null ? fallback : String(raw);
  return val
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}
function sanitizePublisherConfig(raw: unknown): AppPublisherConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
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
    siteName:
      sanitizePublisherText(obj.siteName, DEFAULT_PUBLISHER.siteName, 80) ||
      DEFAULT_PUBLISHER.siteName,
    siteUrl,
    contactEmail,
    contactNote: sanitizePublisherText(obj.contactNote, DEFAULT_PUBLISHER.contactNote, 280),
    footerText:
      sanitizePublisherText(obj.footerText, DEFAULT_PUBLISHER.footerText, 240) ||
      DEFAULT_PUBLISHER.footerText,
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
    aboutTitle:
      sanitizePublisherText(obj.aboutTitle, DEFAULT_PUBLISHER.aboutTitle, 140) ||
      DEFAULT_PUBLISHER.aboutTitle,
    aboutBody: sanitizePublisherText(obj.aboutBody, DEFAULT_PUBLISHER.aboutBody, 12000),
    privacyTitle:
      sanitizePublisherText(obj.privacyTitle, DEFAULT_PUBLISHER.privacyTitle, 140) ||
      DEFAULT_PUBLISHER.privacyTitle,
    privacyBody: sanitizePublisherText(obj.privacyBody, DEFAULT_PUBLISHER.privacyBody, 12000),
    termsTitle:
      sanitizePublisherText(obj.termsTitle, DEFAULT_PUBLISHER.termsTitle, 140) ||
      DEFAULT_PUBLISHER.termsTitle,
    termsBody: sanitizePublisherText(obj.termsBody, DEFAULT_PUBLISHER.termsBody, 12000),
    tajwidTitle:
      sanitizePublisherText(obj.tajwidTitle, DEFAULT_PUBLISHER.tajwidTitle, 140) ||
      DEFAULT_PUBLISHER.tajwidTitle,
    tajwidBody: sanitizePublisherText(obj.tajwidBody, DEFAULT_PUBLISHER.tajwidBody, 12000),
    sholatTitle:
      sanitizePublisherText(obj.sholatTitle, DEFAULT_PUBLISHER.sholatTitle, 140) ||
      DEFAULT_PUBLISHER.sholatTitle,
    sholatBody: sanitizePublisherText(obj.sholatBody, DEFAULT_PUBLISHER.sholatBody, 12000),
    updatedAt: sanitizePublisherText(obj.updatedAt, '', 40),
  };
}
const VALID_CHAT_AUTO_DELETE = new Set<string>(['off', '24h', '3d', '7d', '14d', '30d']);
function getChatAutoDeleteMs(option: ChatAutoDeleteOption): number {
  switch (option) {
    case '24h':
      return 24 * 60 * 60 * 1000;
    case '3d':
      return 3 * 24 * 60 * 60 * 1000;
    case '7d':
      return 7 * 24 * 60 * 60 * 1000;
    case '14d':
      return 14 * 24 * 60 * 60 * 1000;
    case '30d':
      return 30 * 24 * 60 * 60 * 1000;
    default:
      return 0;
  }
}
const PERMANENT_BAN_TS = 4102444800000; // 2100-01-01 UTC
const socialLikesByItem = new Map<string, Set<string>>();
const socialSharesByItem = new Map<string, number>();
const socialCommentsById = new Map<string, StoredSocialComment>();
const commentLikesById = new Map<string, Set<string>>();
const commentReportsById = new Map<string, StoredCommentReport>();
const profileReportsById = new Map<string, StoredProfileReport>();
const userBlocksByBlocker = new Map<string, Map<string, number>>();
const friendshipsByPairKey = new Map<string, StoredFriendship>();
const profilePostsById = new Map<string, StoredProfilePost>();

interface StoredProfilePhoto {
  id: string;
  userId: string;
  kind: 'avatar' | 'cover';
  url: string;
  visibility: 'public' | 'private';
  createdAt: number;
}

const profilePhotosById = new Map<string, StoredProfilePhoto>();

function normalizeMediaVis(val: unknown): 'public' | 'private' {
  return val === 'private' ? 'private' : 'public';
}

function getNormalizedSocialSettings(user: StoredUser) {
  return {
    allowFriendRequests: user.socialSettings?.allowFriendRequests !== false,
    statsVisibility: user.socialSettings?.statsVisibility === 'friends' ? ('friends' as const) : ('public' as const),
    avatarVisibility: normalizeMediaVis(user.socialSettings?.avatarVisibility),
    coverVisibility: normalizeMediaVis(user.socialSettings?.coverVisibility),
    albumVisibility: normalizeMediaVis(user.socialSettings?.albumVisibility),
  };
}

function archiveProfilePhoto(userId: string, kind: 'avatar' | 'cover', url: string, visibility: 'public' | 'private') {
  const clean = url.trim();
  if (!clean) return;
  for (const p of profilePhotosById.values()) {
    if (p.userId === userId && p.kind === kind && p.url === clean) {
      p.createdAt = Date.now();
      return;
    }
  }
  const userPhotos = Array.from(profilePhotosById.values())
    .filter((p) => p.userId === userId)
    .sort((a, b) => a.createdAt - b.createdAt);
  while (userPhotos.length >= 40) {
    const oldest = userPhotos.shift();
    if (oldest) profilePhotosById.delete(oldest.id);
  }
  const id = `ph_${crypto.randomUUID()}`;
  profilePhotosById.set(id, {
    id,
    userId,
    kind,
    url: clean,
    visibility,
    createdAt: Date.now(),
  });
}
const directMessagesByConv = new Map<string, StoredDirectMessage[]>();
const conversationAutoDeleteByConv = new Map<string, ChatAutoDeleteOption>();
const notificationsByUser = new Map<string, StoredNotification[]>();
const userModerationById = new Map<string, StoredUserModeration>();
const userNameChangesById = new Map<string, StoredNameChangeEntry[]>();
const socialSseClients = new Map<string, Set<Response>>();
const userSseClients = new Map<string, Set<Response>>();
const userSseTickets = new Map<string, { userId: string; expiresAt: number }>();
const globalStatsState = {
  totalDzikir: 0,
  totalMurotalSeconds: 0,
};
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

const DEFAULT_MENU_BADGES: Record<string, MenuBadge> = {
  kuis_hadits: 'new',
  ramadhan: 'new',
  kiblat: 'new',
  umroh: 'new',
  sholat: 'new',
  jenazah: 'new',
  kisah_nabi: 'new',
  kisah_sahabat: 'new',
};

const ALLOWED_MENU_BADGES = new Set<string>(['none', 'new', 'coming_soon']);

const appSettings = new Map<string, unknown>([
  ['announcement', { ...DEFAULT_ANNOUNCEMENT }],
  [
    'changelog',
    {
      ...DEFAULT_CHANGELOG,
      items: DEFAULT_CHANGELOG.items.map((item) => ({ ...item })),
    },
  ],
  ['doaList', []],
  ['support', { ...DEFAULT_SUPPORT }],
  ['memorial', { ...DEFAULT_MEMORIAL }],
  [
    'menuOrder',
    DEFAULT_MENU_IDS.map((id) => ({
      id,
      enabled: true,
      badge: DEFAULT_MENU_BADGES[id] || 'none',
    })),
  ],
  ['seo', { ...DEFAULT_SEO }],
  ['publisher', { ...DEFAULT_PUBLISHER }],
]);

function readWranglerVar(name: string): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'wrangler.toml'), 'utf-8');
    const match = raw.match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, 'm'));
    return match?.[1]?.trim() || '';
  } catch {
    return '';
  }
}

const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID?.trim() || readWranglerVar('GOOGLE_CLIENT_ID');
const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL?.trim() || readWranglerVar('ADMIN_EMAIL')
).toLowerCase();

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function isAdminEmail(email: string): boolean {
  return Boolean(email) && Boolean(ADMIN_EMAIL) && email.trim().toLowerCase() === ADMIN_EMAIL;
}

function getGlobalStats() {
  return {
    totalDzikir: globalStatsState.totalDzikir,
    totalMurotalSeconds: globalStatsState.totalMurotalSeconds,
    totalUsers: usersById.size,
  };
}

function sanitizeSafeUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

const SAFE_QRIS_DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_QRIS_DATA_URL_LEN = 650_000;

function sanitizeSafeImageUrl(raw: unknown): string {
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

function sanitizeDoaList(raw: unknown): AppDoaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 250)
    .map((it, idx) => {
      const obj = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      const title = String(obj.title || '').trim().slice(0, 120);
      if (!title) return null;
      const rawKind = String(obj.kind || '').trim();
      const rawSource = String(obj.source || '').trim();
      const item: AppDoaItem = {
        id: String(obj.id || `admin_doa_${Date.now()}_${idx}`).trim().slice(0, 100),
        title,
        category: String(obj.category || (rawKind === 'dzikir' ? 'Dzikir & Wirid' : 'Doa Harian'))
          .trim()
          .slice(0, 60),
        arab: String(obj.arab || '').trim().slice(0, 2000),
        latin: String(obj.latin || '').trim().slice(0, 2000),
        arti: String(obj.arti || '').trim().slice(0, 2000),
        target: Math.max(1, Math.min(10000, Math.floor(Number(obj.target || 33)))),
        createdAt: Number(obj.createdAt || Date.now()),
      };
      if (rawKind === 'doa' || rawKind === 'dzikir') item.kind = rawKind;
      if (obj.hidden === true) item.hidden = true;
      if (rawSource === 'builtin' || rawSource === 'admin' || rawSource === 'community') {
        item.source = rawSource;
      }
      if (obj.authorId) item.authorId = String(obj.authorId).trim().slice(0, 100);
      if (obj.authorName) item.authorName = String(obj.authorName).trim().slice(0, 120);
      if (obj.authorEmail) item.authorEmail = String(obj.authorEmail).trim().slice(0, 160);
      if (obj.submissionId) item.submissionId = String(obj.submissionId).trim().slice(0, 100);
      return item;
    })
    .filter((it): it is AppDoaItem => it !== null);
}

function listSortedSubmissions(authorId?: string): StoredSubmission[] {
  const priority: Record<SubmissionStatus, number> = {
    pending: 0,
    delete_requested: 1,
    approved: 2,
    rejected: 3,
    deleted: 4,
  };
  return Array.from(submissionsById.values())
    .filter((s) => (authorId ? s.authorId === authorId : true))
    .sort((a, b) => {
      const pa = priority[a.status] ?? 9;
      const pb = priority[b.status] ?? 9;
      if (!authorId && pa !== pb) return pa - pb;
      return b.updatedAt - a.updatedAt;
    });
}

function sanitizeSupportConfig(raw: unknown): AppSupportConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    enabled: obj.enabled !== false,
    title: String(obj.title || DEFAULT_SUPPORT.title).trim().slice(0, 120),
    description: String(obj.description || DEFAULT_SUPPORT.description).trim().slice(0, 500),
    closingNote: String(obj.closingNote || DEFAULT_SUPPORT.closingNote).trim().slice(0, 320),
    donationEnabled: Boolean(obj.donationEnabled),
    donationTitle: String(obj.donationTitle || DEFAULT_SUPPORT.donationTitle)
      .trim()
      .slice(0, 120),
    donationNote: String(obj.donationNote || DEFAULT_SUPPORT.donationNote)
      .trim()
      .slice(0, 400),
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

function sanitizeMemorialConfig(raw: unknown): AppMemorialConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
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

function extractAttrFromMetaTag(input: string, attrName: string): string {
  const doubleMatch = input.match(new RegExp(`${attrName}\\s*=\\s*"([^"]+)"`, 'i'));
  if (doubleMatch?.[1]) return doubleMatch[1].trim();
  const singleMatch = input.match(new RegExp(`${attrName}\\s*=\\s*'([^']+)'`, 'i'));
  if (singleMatch?.[1]) return singleMatch[1].trim();
  const unquotedMatch = input.match(new RegExp(`${attrName}\\s*=\\s*([^\\s/>"']+)`, 'i'));
  if (unquotedMatch?.[1]) return unquotedMatch[1].trim();
  return '';
}

function sanitizeVerificationCode(raw: unknown, allowDnsPrefix = false): string {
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

function sanitizeGoogleHtmlFile(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const contentMatch = trimmed.match(
    /google-site-verification\s*:\s*(google[a-zA-Z0-9_-]{4,64}\.html)/i
  );
  if (contentMatch?.[1]) return contentMatch[1].toLowerCase();
  if (GOOGLE_HTML_FILE_RE.test(trimmed)) return trimmed.toLowerCase();
  return '';
}

function extractAdsenseClientIdServer(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const caPubMatch = trimmed.match(/ca-pub-(\d{10,20})/i);
  if (caPubMatch?.[1]) return `ca-pub-${caPubMatch[1]}`;
  const pubMatch = trimmed.match(/\bpub-(\d{10,20})\b/i);
  if (pubMatch?.[1]) return `ca-pub-${pubMatch[1]}`;
  return ADSENSE_ID_RE.test(trimmed) ? trimmed : '';
}

function sanitizeAdsTxtContent(raw: unknown): string {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 20000);
}

function extractAdManagerNetworkServer(raw: unknown): string {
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

function extractAdManagerUnitServer(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const slotMatch = trimmed.match(/\/(\d{4,16}(?:,\d{4,16})?)\/([A-Za-z0-9_.\-/]{1,160})/);
  if (slotMatch?.[1] && slotMatch?.[2]) {
    const candidate = `/${slotMatch[1]}/${slotMatch[2].replace(/\/+$/, '')}`;
    return AD_MANAGER_UNIT_RE.test(candidate) ? candidate : '';
  }
  return AD_MANAGER_UNIT_RE.test(trimmed) ? trimmed : '';
}

function sanitizeSeoConfig(raw: unknown): AppSeoConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawRobots = String(obj.robots || DEFAULT_SEO.robots).trim();
  const rawTheme = String(obj.themeColor || DEFAULT_SEO.themeColor).trim();
  const cleanClientId = extractAdsenseClientIdServer(obj.adsenseClientId);
  const rawGoogleInput = String(obj.googleSiteVerification || '').trim();
  const extractedHtmlFromMain = sanitizeGoogleHtmlFile(rawGoogleInput);
  const cleanHtmlFile =
    sanitizeGoogleHtmlFile(obj.googleHtmlVerificationFile) || extractedHtmlFromMain;
  const cleanGoogleCode = extractedHtmlFromMain
    ? ''
    : sanitizeVerificationCode(rawGoogleInput, true);
  const cleanGamUnit =
    extractAdManagerUnitServer(obj.adManagerAdUnitPath) ||
    extractAdManagerUnitServer(obj.adManagerNetworkCode);
  const cleanGamNetwork =
    extractAdManagerNetworkServer(obj.adManagerNetworkCode) ||
    (cleanGamUnit ? cleanGamUnit.split('/')[1] || '' : '');

  return {
    siteTitle: String(obj.siteTitle ?? DEFAULT_SEO.siteTitle).trim().slice(0, 100) || DEFAULT_SEO.siteTitle,
    metaDescription: String(obj.metaDescription ?? DEFAULT_SEO.metaDescription).trim().slice(0, 320),
    metaKeywords: String(obj.metaKeywords ?? DEFAULT_SEO.metaKeywords).trim().slice(0, 400),
    author: String(obj.author ?? DEFAULT_SEO.author).trim().slice(0, 100),
    canonicalUrl: sanitizeSafeUrl(obj.canonicalUrl),
    robots: (ALLOWED_ROBOTS.has(rawRobots) ? rawRobots : 'index, follow') as AppSeoConfig['robots'],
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

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectSeoIntoHtml(html: string, seo: AppSeoConfig): string {
  const tags: string[] = [];
  const addMeta = (attr: 'name' | 'property', key: string, value: string) => {
    const v = (value || '').trim();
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

  let out = html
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

function sanitizeMenuOrder(raw: unknown): AppMenuItemConfig[] {
  const allowed = new Set(DEFAULT_MENU_IDS);
  const seen = new Set<string>();
  const result: AppMenuItemConfig[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const id = String(obj.id || '').trim();
      if (!allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      const rawBadge = typeof obj.badge === 'string' ? obj.badge.trim() : '';
      const badge: MenuBadge = ALLOWED_MENU_BADGES.has(rawBadge)
        ? (rawBadge as MenuBadge)
        : DEFAULT_MENU_BADGES[id] || 'none';
      result.push({ id, enabled: obj.enabled !== false, badge });
    }
  }
  for (const id of DEFAULT_MENU_IDS) {
    if (!seen.has(id)) {
      result.push({ id, enabled: true, badge: DEFAULT_MENU_BADGES[id] || 'none' });
    }
  }
  return result;
}

function sanitizeChangelog(raw: unknown): AppChangelog {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_CHANGELOG,
      items: DEFAULT_CHANGELOG.items.map((item) => ({ ...item })),
    };
  }
  const obj = raw as Record<string, unknown>;
  const version = String(obj.version || DEFAULT_CHANGELOG.version).trim().slice(0, 24) || DEFAULT_CHANGELOG.version;
  const autoTrack = obj.autoTrack !== false;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: AppChangelogItem[] = rawItems
    .slice(0, 30)
    .map((it) => {
      const entry = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      const title = String(entry.title || '').trim().slice(0, 120);
      if (!title) return null;
      const desc = String(entry.desc || '').trim().slice(0, 320);
      const rawDate = String(entry.date || '').trim().slice(0, 24);
      const source: 'auto' | 'manual' | undefined =
        entry.source === 'auto' || entry.source === 'manual' ? entry.source : undefined;
      return {
        title,
        desc,
        ...(rawDate ? { date: rawDate } : {}),
        ...(source ? { source } : {}),
      };
    })
    .filter((it): it is AppChangelogItem => it !== null);
  return { version, autoTrack, items };
}

function recordAutoChangelogEntries(entries: Array<{ title: string; desc: string }>): void {
  if (entries.length === 0) return;
  const current = sanitizeChangelog(appSettings.get('changelog'));
  if (current.autoTrack === false) return;
  const today = new Date().toISOString().slice(0, 10);
  const nextItems = [...current.items];
  for (const entry of entries) {
    const existingIdx = nextItems.findIndex(
      (it) => it.source === 'auto' && it.date === today && it.title === entry.title
    );
    const nextEntry: AppChangelogItem = {
      title: entry.title.slice(0, 120),
      desc: entry.desc.slice(0, 320),
      date: today,
      source: 'auto',
    };
    if (existingIdx >= 0) {
      nextItems.splice(existingIdx, 1);
    }
    nextItems.unshift(nextEntry);
  }
  appSettings.set('changelog', {
    version: current.version,
    autoTrack: true,
    items: nextItems.slice(0, 30),
  });
}

function sanitizeChatAutoDelete(raw: unknown): ChatAutoDeleteOption {
  const s = String(raw || '').trim();
  return VALID_CHAT_AUTO_DELETE.has(s) ? (s as ChatAutoDeleteOption) : 'off';
}

function getEffectiveChatAutoDelete(convId: string): ChatAutoDeleteOption {
  const override = conversationAutoDeleteByConv.get(convId);
  if (override) return override;
  return sanitizeCommunityConfig(appSettings.get('community')).chatAutoDelete;
}

function pruneExpiredDirectMessages(onlyConvId?: string): number {
  const now = Date.now();
  let removed = 0;
  const entries = onlyConvId
    ? (directMessagesByConv.has(onlyConvId)
        ? [[onlyConvId, directMessagesByConv.get(onlyConvId)!] as const]
        : [])
    : Array.from(directMessagesByConv.entries());
  for (const [convId, list] of entries) {
    const retention = getEffectiveChatAutoDelete(convId);
    const ms = getChatAutoDeleteMs(retention);
    if (!ms) continue;
    const cutoff = now - ms;
    const next = list.filter((m) => m.createdAt >= cutoff);
    if (next.length !== list.length) {
      removed += list.length - next.length;
      if (next.length === 0) directMessagesByConv.delete(convId);
      else directMessagesByConv.set(convId, next);
    }
  }
  return removed;
}

function sanitizeCommunityConfig(raw: unknown): AppCommunityConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const periodRaw = String(obj.usernameChangePeriod || DEFAULT_COMMUNITY.usernameChangePeriod);
  const usernameChangePeriod: AppCommunityConfig['usernameChangePeriod'] =
    periodRaw === 'day' || periodRaw === 'year' ? periodRaw : 'month';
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

interface StoredQuestDefinition {
  id: string;
  period: 'daily' | 'weekly';
  category: 'login' | 'dzikir' | 'murottal' | 'surah' | 'ruqyah' | 'dzikir_item' | 'like' | 'share' | 'comment';
  title: string;
  desc: string;
  target: number;
  unit: 'count' | 'seconds' | 'days';
  rewardXp: number;
  targetSurah?: number;
  targetAyatFrom?: number;
  targetAyatTo?: number;
  requireFullSurah?: boolean;
  targetDzikirId?: string;
  targetShareKind?: 'any' | 'surah' | 'doa' | 'dzikir';
  targetItemId?: string;
  targetLabel?: string;
  scheduleDays?: number[];
  autoSchedule?: boolean;
  startTime?: string;
  enabled?: boolean;
  isCustom?: boolean;
  createdAt?: number;
}

interface AppLevelingConfig {
  enabled: boolean;
  maxLevel: number;
  baseXp: number;
  stepXp: number;
  customQuests?: StoredQuestDefinition[];
  disabledBuiltinQuestIds?: string[];
  builtinQuestOverrides?: Record<string, StoredQuestDefinition>;
}

const DEFAULT_LEVELING: AppLevelingConfig = {
  enabled: true,
  maxLevel: 100,
  baseXp: 100,
  stepXp: 35,
  customQuests: [],
  disabledBuiltinQuestIds: [],
  builtinQuestOverrides: {},
};

const VALID_SERVER_QUEST_CATEGORIES = new Set<string>([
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

function sanitizeServerQuestDefinition(raw: unknown, idx = 0): StoredQuestDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = String(obj.title || '').trim().slice(0, 90);
  if (!title) return null;

  const period = obj.period === 'weekly' ? 'weekly' : 'daily';
  const rawCategory = String(obj.category || 'murottal');
  const category = (VALID_SERVER_QUEST_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'murottal') as StoredQuestDefinition['category'];
  const rawShareKind = String(obj.targetShareKind || '');
  const targetShareKind: StoredQuestDefinition['targetShareKind'] =
    category === 'share'
      ? rawShareKind === 'surah' || rawShareKind === 'doa' || rawShareKind === 'dzikir'
        ? rawShareKind
        : 'any'
      : undefined;

  const allowSurah =
    category === 'surah' || (category === 'share' && targetShareKind === 'surah');
  const rawSurah = Math.floor(Number(obj.targetSurah));
  const targetSurah =
    allowSurah && Number.isFinite(rawSurah) && rawSurah >= 1 && rawSurah <= 114
      ? rawSurah
      : undefined;

  const rawFrom = Math.floor(Number(obj.targetAyatFrom));
  const targetAyatFrom =
    targetSurah && Number.isFinite(rawFrom) && rawFrom >= 1 && rawFrom <= 286
      ? rawFrom
      : undefined;

  const rawTo = Math.floor(Number(obj.targetAyatTo));
  const targetAyatTo =
    targetAyatFrom && Number.isFinite(rawTo) && rawTo >= targetAyatFrom && rawTo <= 286
      ? rawTo
      : targetAyatFrom;

  const requireFullSurah = category === 'surah' && Boolean(obj.requireFullSurah);

  const unit: StoredQuestDefinition['unit'] =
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

  const rawTarget = Math.floor(Number(obj.target));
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

  const rawXp = Math.floor(Number(obj.rewardXp));
  const rewardXp = Number.isFinite(rawXp) ? Math.max(5, Math.min(10000, rawXp)) : 50;

  const rawId = String(obj.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const id = rawId || `custom_q_${Date.now()}_${idx}`;

  const targetDzikirId =
    category === 'dzikir_item'
      ? String(obj.targetDzikirId || '').trim().slice(0, 80) || undefined
      : undefined;

  const targetItemId =
    category === 'share' && (targetShareKind === 'doa' || targetShareKind === 'dzikir')
      ? String(obj.targetItemId || '').trim().slice(0, 120) || undefined
      : undefined;

  const targetLabel = String(obj.targetLabel || '').trim().slice(0, 90) || undefined;
  const scheduleDays = Array.isArray(obj.scheduleDays)
    ? Array.from(
        new Set(
          obj.scheduleDays
            .map((d) => Math.floor(Number(d)))
            .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6)
        )
      ).sort((a, b) => a - b)
    : [];
  const autoSchedule = Boolean(obj.autoSchedule) && scheduleDays.length > 0 && scheduleDays.length < 7;
  const rawStartTime = String(obj.startTime || '').trim();
  const startTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(rawStartTime) ? rawStartTime : undefined;

  return {
    id,
    period,
    category,
    title,
    desc: String(obj.desc || '').trim().slice(0, 260) || title,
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
    enabled: obj.enabled !== false,
    isCustom: true,
    createdAt: Number(obj.createdAt) || Date.now(),
  };
}

function sanitizeLevelingConfig(raw: unknown): AppLevelingConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawMax = Number(obj.maxLevel);
  const rawBase = Number(obj.baseXp);
  const rawStep = Number(obj.stepXp);
  const customQuests: StoredQuestDefinition[] = [];
  if (Array.isArray(obj.customQuests)) {
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    for (let i = 0; i < Math.min(obj.customQuests.length, 60); i += 1) {
      const clean = sanitizeServerQuestDefinition(obj.customQuests[i], i);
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
  const builtinQuestOverrides: Record<string, StoredQuestDefinition> = {};
  if (obj.builtinQuestOverrides && typeof obj.builtinQuestOverrides === 'object') {
    const entries = Object.entries(obj.builtinQuestOverrides as Record<string, unknown>).slice(0, 30);
    for (const [rawId, rawDef] of entries) {
      const id = String(rawId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id || !rawDef || typeof rawDef !== 'object') continue;
      const clean = sanitizeServerQuestDefinition({ ...(rawDef as Record<string, unknown>), id });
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

function extractXpFromPrefs(prefs: unknown): number {
  if (!prefs || typeof prefs !== 'object') return 0;
  const q = (prefs as Record<string, unknown>).questState;
  if (!q || typeof q !== 'object') return 0;
  return Math.max(0, Math.floor(Number((q as Record<string, unknown>).totalXp || 0)));
}

function computeLevelFromXp(rawXp: number, cfg: AppLevelingConfig): number {
  return computeServerLevel(rawXp, cfg as unknown as ServerLevelingConfig);
}

function getAppConfig(): {
  announcement: AppAnnouncement;
  changelog: AppChangelog;
  doaList: AppDoaItem[];
  support: AppSupportConfig;
  memorial: AppMemorialConfig;
  menuOrder: AppMenuItemConfig[];
  seo: AppSeoConfig;
  community: AppCommunityConfig;
  leveling: AppLevelingConfig;
  publisher: AppPublisherConfig;
  qr: ReturnType<typeof toPublicQrConfig>;
} {
  const rawAnn = appSettings.get('announcement') as Partial<AppAnnouncement> | undefined;
  const announcement: AppAnnouncement =
    rawAnn && typeof rawAnn === 'object'
      ? {
          enabled: rawAnn.enabled !== false,
          title: String(rawAnn.title || DEFAULT_ANNOUNCEMENT.title).slice(0, 140),
          message: String(rawAnn.message || DEFAULT_ANNOUNCEMENT.message).slice(0, 280),
        }
      : { ...DEFAULT_ANNOUNCEMENT };

  const changelog = sanitizeChangelog(appSettings.get('changelog'));

  return {
    announcement,
    changelog,
    doaList: sanitizeDoaList(appSettings.get('doaList')),
    support: sanitizeSupportConfig(appSettings.get('support')),
    memorial: sanitizeMemorialConfig(appSettings.get('memorial')),
    menuOrder: sanitizeMenuOrder(appSettings.get('menuOrder')),
    seo: sanitizeSeoConfig(appSettings.get('seo')),
    community: sanitizeCommunityConfig(appSettings.get('community')),
    leveling: sanitizeLevelingConfig(appSettings.get('leveling')),
    publisher: sanitizePublisherConfig(appSettings.get('publisher')),
    qr: toPublicQrConfig(appSettings.get('qr')),
  };
}

function findUserBySubOrEmail(googleSub: string, email: string): StoredUser | undefined {
  for (const user of usersById.values()) {
    if (user.googleSub === googleSub || user.email === email) {
      return user;
    }
  }
  return undefined;
}

function createSession(userId: string): { sessionToken: string; expiresAt: number } {
  const sessionToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(sessionToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  sessionsByHash.set(tokenHash, {
    tokenHash,
    userId,
    expiresAt,
    createdAt: now,
  });
  return { sessionToken, expiresAt };
}

function requireSession(
  req: Request
): { session: StoredSession; user: StoredUser } | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token || token.length < 16) return null;

  const tokenHash = sha256Hex(token);
  const session = sessionsByHash.get(tokenHash);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessionsByHash.delete(tokenHash);
    return null;
  }
  const user = usersById.get(session.userId);
  if (!user) return null;
  return { session, user };
}

async function verifyGoogleIdToken(
  idToken: string
): Promise<{ sub: string; email: string; name: string; picture: string } | null> {
  if (!idToken || typeof idToken !== 'string' || idToken.split('.').length !== 3) {
    return null;
  }
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const info = (await res.json()) as Record<string, unknown>;
  if (!info || !info.sub || !info.email) return null;

  if (GOOGLE_CLIENT_ID && info.aud !== GOOGLE_CLIENT_ID) return null;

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

function countAllCustomDzikir(): number {
  let total = 0;
  for (const map of dzikirByUserId.values()) {
    total += map.size;
  }
  return total;
}

const persistence = new ServerPersistence(path.join(__dirname, '.data'), (): ServerSnapshotData => ({
  version: 1,
  savedAt: Date.now(),
  users: Array.from(usersById.entries()),
  sessions: Array.from(sessionsByHash.entries()),
  progress: Array.from(progressByUserId.entries()),
  dzikir: Array.from(dzikirByUserId.entries()).map(([uid, inner]) => [uid, Array.from(inner.entries())]),
  submissions: Array.from(submissionsById.entries()),
  socialLikes: Array.from(socialLikesByItem.entries()).map(([k, set]) => [k, Array.from(set)]),
  socialShares: Array.from(socialSharesByItem.entries()),
  socialComments: Array.from(socialCommentsById.entries()),
  commentLikes: Array.from(commentLikesById.entries()).map(([k, set]) => [k, Array.from(set)]),
  commentReports: Array.from(commentReportsById.entries()),
  profileReports: Array.from(profileReportsById.entries()),
  userBlocks: Array.from(userBlocksByBlocker.entries()).map(([k, m]) => [k, Array.from(m.entries())]),
  friendships: Array.from(friendshipsByPairKey.entries()),
  profilePosts: Array.from(profilePostsById.entries()),
  profilePhotos: Array.from(profilePhotosById.entries()),
  directMessages: Array.from(directMessagesByConv.entries()),
  conversationAutoDelete: Array.from(conversationAutoDeleteByConv.entries()),
  notifications: Array.from(notificationsByUser.entries()),
  userModeration: Array.from(userModerationById.entries()),
  userNameChanges: Array.from(userNameChangesById.entries()),
  appSettings: Array.from(appSettings.entries()),
  globalStats: { ...globalStatsState },
}));

function restoreFromSnapshot(snap: ServerSnapshotData): void {
  const restoreMap = <V>(target: Map<string, V>, entries: Array<[string, unknown]> | undefined) => {
    if (!Array.isArray(entries)) return;
    target.clear();
    for (const entry of entries) {
      if (Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string') {
        target.set(entry[0], entry[1] as V);
      }
    }
  };
  restoreMap(usersById, snap.users);
  restoreMap(sessionsByHash, snap.sessions);
  restoreMap(progressByUserId, snap.progress);
  if (Array.isArray(snap.dzikir)) {
    dzikirByUserId.clear();
    for (const [uid, inner] of snap.dzikir) {
      if (typeof uid === 'string' && Array.isArray(inner)) {
        dzikirByUserId.set(uid, new Map(inner as Array<[string, StoredDzikir]>));
      }
    }
  }
  restoreMap(submissionsById, snap.submissions);
  if (Array.isArray(snap.socialLikes)) {
    socialLikesByItem.clear();
    for (const [k, arr] of snap.socialLikes) {
      if (typeof k === 'string' && Array.isArray(arr)) socialLikesByItem.set(k, new Set(arr));
    }
  }
  restoreMap(socialSharesByItem, snap.socialShares);
  restoreMap(socialCommentsById, snap.socialComments);
  if (Array.isArray(snap.commentLikes)) {
    commentLikesById.clear();
    for (const [k, arr] of snap.commentLikes) {
      if (typeof k === 'string' && Array.isArray(arr)) commentLikesById.set(k, new Set(arr));
    }
  }
  restoreMap(commentReportsById, snap.commentReports);
  restoreMap(profileReportsById, snap.profileReports);
  if (Array.isArray(snap.userBlocks)) {
    userBlocksByBlocker.clear();
    for (const [k, entries] of snap.userBlocks) {
      if (typeof k === 'string' && Array.isArray(entries)) userBlocksByBlocker.set(k, new Map(entries));
    }
  }
  restoreMap(friendshipsByPairKey, snap.friendships);
  restoreMap(profilePostsById, snap.profilePosts);
  restoreMap(profilePhotosById, snap.profilePhotos);
  restoreMap(directMessagesByConv, snap.directMessages);
  restoreMap(conversationAutoDeleteByConv, snap.conversationAutoDelete);
  restoreMap(notificationsByUser, snap.notifications);
  restoreMap(userModerationById, snap.userModeration);
  restoreMap(userNameChangesById, snap.userNameChanges);
  if (Array.isArray(snap.appSettings)) {
    for (const entry of snap.appSettings) {
      if (Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string') {
        appSettings.set(entry[0], entry[1]);
      }
    }
  }
  if (snap.globalStats && typeof snap.globalStats === 'object') {
    globalStatsState.totalDzikir = Math.max(0, Math.floor(Number(snap.globalStats.totalDzikir) || 0));
    globalStatsState.totalMurotalSeconds = Math.max(0, Math.floor(Number(snap.globalStats.totalMurotalSeconds) || 0));
  }
}

async function startServer() {
  const loadedSnapshot = persistence.load();
  if (loadedSnapshot) {
    restoreFromSnapshot(loadedSnapshot);
  }
  const flushOnExit = () => persistence.flushNow();
  process.once('SIGINT', () => {
    flushOnExit();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    flushOnExit();
    process.exit(0);
  });

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    // Do NOT set X-Frame-Options because the preview runs inside an iframe.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          persistence.scheduleSave();
        }
      });
    }
    next();
  });

  app.get('/api/stats', (_req: Request, res: Response) => {
    res.json({ ok: true, ...getGlobalStats() });
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json({ ok: true, ...getAppConfig() });
  });

  app.get('/api/qr', async (req: Request, res: Response) => {
    const rawData = String(req.query.data || '').trim();
    if (!rawData || rawData.length > 600) {
      res.status(400).json({ ok: false, error: 'INVALID_QR_DATA' });
      return;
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
      res.status(400).json({ ok: false, error: 'INVALID_QR_URL' });
      return;
    }

    const qr = sanitizeQrStoredConfig(appSettings.get('qr'), DEFAULT_QR_CONFIG);
    if (!qr.enabled) {
      res.status(404).json({ ok: false, error: 'QR_DISABLED' });
      return;
    }
    const effectiveKey = qr.apiKey || String(process.env.GARISKODE_API_KEY || '').trim();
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

    let nativeLogo = '';
    let nativePreset = '';
    if (qr.showLogo) {
      if (qr.logoUrl && /^https:\/\//i.test(qr.logoUrl)) {
        nativeLogo = qr.logoUrl;
      } else if (!qr.logoUrl && qr.logoPreset) {
        nativePreset = qr.logoPreset;
      } else if (!qr.logoUrl) {
        const siteBase = String(getAppConfig().publisher?.siteUrl || 'https://lentera-ayat.vercel.app')
          .trim()
          .replace(/\/+$/, '');
        if (/^https:\/\//i.test(siteBase)) {
          nativeLogo = `${siteBase}/pwa-192x192.png`;
        }
      }
    }

    const headers: Record<string, string> = { Accept: 'image/png,image/*,*/*' };
    if (effectiveKey) headers['X-API-Key'] = effectiveKey;
    try {
      let logoApplied = false;
      let upstream: globalThis.Response | null = null;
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
        res.status(502).json({ ok: false, error: 'QR_UPSTREAM_FAILED' });
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct || 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'X-QR-Logo-Applied');
      res.setHeader('X-QR-Logo-Applied', logoApplied ? '1' : '0');
      res.status(200).send(buf);
    } catch {
      res.status(502).json({ ok: false, error: 'QR_UPSTREAM_ERROR' });
    }
  });

  app.get('/api/google-verify', (req: Request, res: Response) => {
    const requestedFile = String(req.query.file || '').trim().toLowerCase();
    const configuredFile = String(getAppConfig().seo.googleHtmlVerificationFile || '')
      .trim()
      .toLowerCase();
    if (
      GOOGLE_HTML_FILE_RE.test(requestedFile) &&
      configuredFile &&
      requestedFile === configuredFile
    ) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`google-site-verification: ${configuredFile}`);
      return;
    }
    res.status(404).type('text/plain').send('Not Found');
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const idToken = String(body.idToken || body.credential || '').trim();
      if (!idToken) {
        res.status(400).json({ ok: false, error: 'MISSING_ID_TOKEN' });
        return;
      }

      const googleUser = await verifyGoogleIdToken(idToken);
      if (!googleUser) {
        res.status(401).json({ ok: false, error: 'INVALID_GOOGLE_TOKEN' });
        return;
      }

      const now = Date.now();
      let stored = findUserBySubOrEmail(googleUser.sub, googleUser.email);
      if (stored) {
        stored.googleSub = googleUser.sub;
        stored.email = googleUser.email;
        const keepCustomPic =
          Boolean(stored.pictureCustomized) || stored.picture.startsWith('data:image/');
        const keepCustomName = Boolean(stored.nameCustomized) && stored.name.length >= 2;
        if (!keepCustomName) stored.name = googleUser.name;
        if (!keepCustomPic) stored.picture = googleUser.picture;
        if (keepCustomPic) stored.pictureCustomized = true;
        if (keepCustomName) stored.nameCustomized = true;
        stored.updatedAt = now;
      } else {
        stored = {
          id: crypto.randomUUID(),
          googleSub: googleUser.sub,
          email: googleUser.email,
          name: googleUser.name,
          picture: googleUser.picture,
          pictureCustomized: false,
          nameCustomized: false,
          createdAt: now,
          updatedAt: now,
        };
        usersById.set(stored.id, stored);
      }

      const { sessionToken, expiresAt } = createSession(stored.id);
      res.json({
        ok: true,
        sessionToken,
        expiresAt,
        user: {
          id: stored.id,
          email: stored.email,
          name: stored.name,
          picture: stored.picture,
          isAdmin: isAdminEmail(stored.email),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      res.status(500).json({
        ok: false,
        error: 'SERVER_ERROR',
        detail: msg ? msg.slice(0, 180) : 'Terjadi gangguan pada server.',
      });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (auth) {
      sessionsByHash.delete(auth.session.tokenHash);
    }
    res.json({ ok: true });
  });

  app.get('/api/sync', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }

    const progress = progressByUserId.get(auth.user.id);
    const userDzikir = dzikirByUserId.get(auth.user.id);
    const customDzikir = userDzikir
      ? Array.from(userDzikir.values())
          .sort((a, b) => b.createdAt - a.createdAt)
          .map((r) => ({
            id: r.id,
            title: r.title,
            arab: r.arab,
            latin: r.latin,
            arti: r.arti,
            target: r.target,
            kind: normalizeDzikirKind(r.kind, r.id),
            visibility: normalizeDzikirVisibility(r.visibility),
            isCustom: true,
            createdAt: r.createdAt,
          }))
      : [];

    res.json({
      ok: true,
      isAdmin: isAdminEmail(auth.user.email),
      user: {
        id: auth.user.id,
        email: auth.user.email,
        name: auth.user.name,
        picture: auth.user.picture,
        isAdmin: isAdminEmail(auth.user.email),
        moderation: getUserModerationSnapshot(auth.user.id),
      },
      progress: {
        bookmarks: progress?.bookmarks ?? [],
        lastRead: progress?.lastRead ?? null,
        tasbih: progress?.tasbih ?? null,
        murotal: progress?.murotal ?? null,
        prefs: progress?.prefs ?? {},
        murotalSeconds: progress?.murotalSeconds ?? 0,
      },
      customDzikir,
      globalStats: getGlobalStats(),
    });
  });

  app.post('/api/progress', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const now = Date.now();
    const prevProgress = progressByUserId.get(auth.user.id);
    const elapsedMs = prevProgress ? Math.max(0, now - prevProgress.updatedAt) : 0;
    const murotalSec = Math.max(0, Math.floor(Number(body.murotalSeconds || 0)));
    const deltaDzikir = Math.min(50000, Math.max(0, Math.floor(Number(body.deltaDzikir || 0))));
    const deltaMurotal = Math.min(
      86400,
      Math.max(0, Math.floor(Number(body.deltaMurotalSeconds || 0)))
    );

    const incomingPrefs =
      body.prefs && typeof body.prefs === 'object'
        ? { ...(body.prefs as Record<string, unknown>) }
        : {};
    const prevQuestState =
      prevProgress?.prefs && typeof prevProgress.prefs === 'object'
        ? (prevProgress.prefs as Record<string, unknown>).questState
        : undefined;
    const mergedQuestState = mergeAuthoritativeQuestState(
      prevQuestState,
      incomingPrefs.questState,
      elapsedMs
    );
    incomingPrefs.questState = mergedQuestState;

    progressByUserId.set(auth.user.id, {
      bookmarks: Array.isArray(body.bookmarks) ? body.bookmarks : [],
      lastRead: body.lastRead ?? null,
      tasbih: (body.tasbih && typeof body.tasbih === 'object'
        ? body.tasbih
        : null) as StoredProgress['tasbih'],
      murotal: (body.murotal && typeof body.murotal === 'object'
        ? body.murotal
        : null) as StoredProgress['murotal'],
      prefs: incomingPrefs,
      murotalSeconds: murotalSec,
      updatedAt: now,
    });

    if (deltaDzikir > 0 || deltaMurotal > 0) {
      globalStatsState.totalDzikir += deltaDzikir;
      globalStatsState.totalMurotalSeconds += deltaMurotal;
    }

    res.json({ ok: true, globalStats: getGlobalStats(), questState: mergedQuestState });
  });

  app.post('/api/quests/claim', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const questId = String(body.questId || '').trim().slice(0, 80);
    if (!questId) {
      res.status(400).json({ ok: false, error: 'INVALID_QUEST_ID' });
      return;
    }
    const progress = progressByUserId.get(auth.user.id);
    const leveling = getAppConfig().leveling as unknown as ServerLevelingConfig;
    const outcome = executeServerClaimQuest({
      questId,
      leveling,
      questStateRaw: progress?.prefs?.questState,
      tasbih: progress?.tasbih ?? null,
      murotal: progress?.murotal ?? null,
      tzOffsetMin: Number(body.tzOffsetMin),
    });
    if (!outcome.ok) {
      res.status(outcome.status).json({ ok: false, error: outcome.error });
      return;
    }
    const baseProgress: StoredProgress = progress ?? {
      bookmarks: [],
      lastRead: null,
      tasbih: null,
      murotal: null,
      prefs: {},
      murotalSeconds: 0,
      updatedAt: Date.now(),
    };
    progressByUserId.set(auth.user.id, {
      ...baseProgress,
      prefs: {
        ...(baseProgress.prefs || {}),
        questState: outcome.questState,
      },
      updatedAt: Date.now(),
    });
    persistence.scheduleSave();
    res.json({
      ok: true,
      claimedIds: outcome.claimedIds,
      gainedXp: outcome.gainedXp,
      totalXp: outcome.totalXp,
      prevLevel: outcome.prevLevel,
      level: outcome.level,
      questState: outcome.questState,
    });
  });

  app.post('/api/quests/claim-all', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const progress = progressByUserId.get(auth.user.id);
    const leveling = getAppConfig().leveling as unknown as ServerLevelingConfig;
    const outcome = executeServerClaimAllQuests({
      leveling,
      questStateRaw: progress?.prefs?.questState,
      tasbih: progress?.tasbih ?? null,
      murotal: progress?.murotal ?? null,
      tzOffsetMin: Number(body.tzOffsetMin),
    });
    if (!outcome.ok) {
      res.status(outcome.status).json({ ok: false, error: outcome.error });
      return;
    }
    const baseProgress: StoredProgress = progress ?? {
      bookmarks: [],
      lastRead: null,
      tasbih: null,
      murotal: null,
      prefs: {},
      murotalSeconds: 0,
      updatedAt: Date.now(),
    };
    progressByUserId.set(auth.user.id, {
      ...baseProgress,
      prefs: {
        ...(baseProgress.prefs || {}),
        questState: outcome.questState,
      },
      updatedAt: Date.now(),
    });
    persistence.scheduleSave();
    res.json({
      ok: true,
      claimedIds: outcome.claimedIds,
      gainedXp: outcome.gainedXp,
      totalXp: outcome.totalXp,
      prevLevel: outcome.prevLevel,
      level: outcome.level,
      questState: outcome.questState,
    });
  });

  app.post('/api/dzikir', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    let userDzikir = dzikirByUserId.get(auth.user.id);
    if (!userDzikir) {
      userDzikir = new Map();
      dzikirByUserId.set(auth.user.id, userDzikir);
    }

    if (body.action === 'delete' && body.id) {
      const targetId = String(body.id);
      for (const [subId, sub] of submissionsById.entries()) {
        if (sub.authorId === auth.user.id && sub.sourceItemId === targetId) {
          if (sub.status === 'approved' || sub.status === 'delete_requested') {
            res.status(403).json({ ok: false, error: 'APPROVED_CANNOT_DELETE' });
            return;
          }
          if (sub.status === 'pending' || sub.status === 'rejected') {
            submissionsById.delete(subId);
          }
        }
      }
      userDzikir.delete(targetId);
      res.json({ ok: true });
      return;
    }

    const item = (body.item && typeof body.item === 'object' ? body.item : body) as Record<
      string,
      unknown
    >;
    if (!item || !item.id || !String(item.title || '').trim()) {
      res.status(400).json({ ok: false, error: 'INVALID_DZIKIR_ITEM' });
      return;
    }

    const id = String(item.id).slice(0, 100);
    const kind = normalizeDzikirKind(item.kind, id);
    const visibility = normalizeDzikirVisibility(item.visibility);
    const existing = userDzikir.get(id);
    userDzikir.set(id, {
      userId: auth.user.id,
      id,
      title: String(item.title).trim().slice(0, 120),
      arab: String(item.arab || '').slice(0, 1500),
      latin: String(item.latin || '').slice(0, 1500),
      arti: String(item.arti || '').slice(0, 1500),
      target: kind === 'doa' ? 1 : Math.max(1, Math.min(10000, Math.floor(Number(item.target || 33)))),
      kind,
      visibility,
      createdAt: existing?.createdAt ?? Date.now(),
    });

    res.json({ ok: true });
  });

  app.get('/api/dzikir/shared', (req: Request, res: Response) => {
    const auth = requireSession(req);
    const viewerId = auth?.user.id || '';
    const isViewerAdmin = auth ? isAdminEmail(auth.user.email) : false;
    const targetUserId = String(req.query.userId || '').trim();
    const kindFilter = req.query.kind === 'doa' || req.query.kind === 'dzikir' ? req.query.kind : '';

    // Build set of owner:sourceItemId already approved/delete_requested in community catalog
    const approvedKeys = new Set<string>();
    for (const sub of submissionsById.values()) {
      if (sub.status === 'approved' || sub.status === 'delete_requested') {
        approvedKeys.add(`${sub.authorId}:${sub.sourceItemId}`);
      }
    }

    if (targetUserId) {
      const target = usersById.get(targetUserId);
      if (!target) {
        res.json({ ok: true, items: [], hiddenByPrivacy: false });
        return;
      }
      const isSelf = viewerId === target.id;
      if (!isSelf && !isViewerAdmin) {
        if (viewerId && isBlockedBy(target.id, viewerId)) {
          res.json({ ok: true, items: [], hiddenByPrivacy: true });
          return;
        }
        if (target.socialSettings?.statsVisibility === 'friends') {
          if (!viewerId || getFriendStatusForPair(viewerId, target.id) !== 'friends') {
            res.json({ ok: true, items: [], hiddenByPrivacy: true });
            return;
          }
        }
      }
      const userMap = dzikirByUserId.get(targetUserId);
      const items = userMap
        ? Array.from(userMap.values())
            .filter((r) => {
              const vis = normalizeDzikirVisibility(r.visibility);
              if (vis !== 'profile' && vis !== 'public') return false;
              const k = normalizeDzikirKind(r.kind, r.id);
              if (kindFilter && k !== kindFilter) return false;
              return true;
            })
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 100)
            .map((r) => ({
              id: r.id,
              title: r.title,
              arab: r.arab,
              latin: r.latin,
              arti: r.arti,
              target: r.target,
              kind: normalizeDzikirKind(r.kind, r.id),
              visibility: normalizeDzikirVisibility(r.visibility),
              isCustom: false,
              isSharedCustom: true,
              source: 'custom' as const,
              authorId: target.id,
              authorName: target.name || 'Pengguna',
              authorPicture: target.picture || '',
              authorIsAdmin: isAdminEmail(target.email),
              createdAt: r.createdAt,
            }))
        : [];
      res.json({ ok: true, items, hiddenByPrivacy: false });
      return;
    }

    // Public custom items across all users
    const items: Array<Record<string, unknown>> = [];
    for (const [ownerId, map] of dzikirByUserId.entries()) {
      if (viewerId && !isViewerAdmin && ownerId !== viewerId && isBlockedBy(ownerId, viewerId)) {
        continue;
      }
      const owner = usersById.get(ownerId);
      if (!owner) continue;
      for (const r of map.values()) {
        if (normalizeDzikirVisibility(r.visibility) !== 'public') continue;
        if (approvedKeys.has(`${ownerId}:${r.id}`)) continue;
        const k = normalizeDzikirKind(r.kind, r.id);
        if (kindFilter && k !== kindFilter) continue;
        items.push({
          id: r.id,
          title: r.title,
          arab: r.arab,
          latin: r.latin,
          arti: r.arti,
          target: r.target,
          kind: k,
          visibility: 'public',
          isCustom: false,
          isSharedCustom: true,
          source: 'custom',
          authorId: owner.id,
          authorName: owner.name || 'Pengguna',
          authorPicture: owner.picture || '',
          authorIsAdmin: isAdminEmail(owner.email),
          createdAt: r.createdAt,
        });
      }
    }
    items.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    res.json({ ok: true, items: items.slice(0, 100), hiddenByPrivacy: false });
  });

  app.get('/api/submissions/mine', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    res.json({
      ok: true,
      submissions: listSortedSubmissions(auth.user.id),
    });
  });

  app.post('/api/submissions', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) {
      res.status(400).json({ ok: false, error: 'TITLE_REQUIRED' });
      return;
    }
    const kind: 'doa' | 'dzikir' = body.kind === 'dzikir' ? 'dzikir' : 'doa';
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
    const isPeerRequest = Boolean(sourceOwnerId && sourceOwnerId !== auth.user.id);

    let effectiveAuthorId = auth.user.id;
    let effectiveAuthorName = auth.user.name;
    let effectiveAuthorEmail = auth.user.email;
    let finalKind: 'doa' | 'dzikir' = kind;
    let finalTitle = title;
    let finalArab = arab;
    let finalLatin = latin;
    let finalArti = arti;
    let finalTarget = target;

    if (isPeerRequest) {
      const owner = usersById.get(sourceOwnerId);
      const ownerItem = dzikirByUserId.get(sourceOwnerId)?.get(sourceItemId);
      if (!owner || !ownerItem) {
        res.status(404).json({ ok: false, error: 'SHARED_ITEM_NOT_FOUND' });
        return;
      }
      const vis = normalizeDzikirVisibility(ownerItem.visibility);
      if (vis !== 'profile' && vis !== 'public') {
        res.status(403).json({ ok: false, error: 'ITEM_PRIVATE' });
        return;
      }
      if (!isAdminEmail(auth.user.email) && isBlockedBy(owner.id, auth.user.id)) {
        res.status(403).json({ ok: false, error: 'FORBIDDEN' });
        return;
      }
      effectiveAuthorId = owner.id;
      effectiveAuthorName = owner.name;
      effectiveAuthorEmail = owner.email;
      finalKind = normalizeDzikirKind(ownerItem.kind, ownerItem.id);
      finalTitle = ownerItem.title;
      finalArab = ownerItem.arab;
      finalLatin = ownerItem.latin;
      finalArti = ownerItem.arti;
      finalTarget = ownerItem.target;
    }

    let existing: StoredSubmission | undefined;
    for (const sub of submissionsById.values()) {
      if (sub.authorId === effectiveAuthorId && sub.sourceItemId === sourceItemId && sub.status !== 'deleted') {
        existing = sub;
        break;
      }
    }
    if (existing && (existing.status === 'approved' || existing.status === 'delete_requested')) {
      res.status(409).json({ ok: false, error: 'ALREADY_APPROVED' });
      return;
    }
    if (isPeerRequest && existing && existing.status === 'pending') {
      res.status(409).json({ ok: false, error: 'ALREADY_PENDING' });
      return;
    }

    const requestedByName = isPeerRequest ? auth.user.name : '';
    const submission: StoredSubmission = existing
      ? {
          ...existing,
          kind: finalKind,
          category,
          title: finalTitle,
          arab: finalArab,
          latin: finalLatin,
          arti: finalArti,
          target: finalTarget,
          authorName: effectiveAuthorName,
          authorEmail: effectiveAuthorEmail,
          requestedByName,
          status: 'pending',
          adminNote: isPeerRequest ? `Diusulkan permanen oleh ${auth.user.name}` : '',
          deleteReason: '',
          updatedAt: now,
        }
      : {
          id: `sub_${crypto.randomUUID()}`,
          sourceItemId,
          kind: finalKind,
          category,
          title: finalTitle,
          arab: finalArab,
          latin: finalLatin,
          arti: finalArti,
          target: finalTarget,
          authorId: effectiveAuthorId,
          authorName: effectiveAuthorName,
          authorEmail: effectiveAuthorEmail,
          requestedByName,
          status: 'pending',
          adminNote: isPeerRequest ? `Diusulkan permanen oleh ${auth.user.name}` : '',
          deleteReason: '',
          approvedDoaId: '',
          createdAt: now,
          updatedAt: now,
        };

    submissionsById.set(submission.id, submission);
    const kindLabel = finalKind === 'dzikir' ? 'Dzikir' : 'Doa';
    notifyAdmins({
      type: 'admin_request',
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorPicture: auth.user.picture || '',
      title: isPeerRequest
        ? `Usulan Permanen ${kindLabel}`
        : existing
          ? `Pengajuan Ulang ${kindLabel}`
          : `Pengajuan ${kindLabel} Baru`,
      body: isPeerRequest
        ? `"${finalTitle}" karya ${effectiveAuthorName} (diusulkan oleh ${auth.user.name})`
        : `"${finalTitle}" oleh ${effectiveAuthorName}`,
      targetKind: 'admin_submission',
      targetItemId: submission.id,
    });
    res.json({ ok: true, submission });
  });

  app.post('/api/submissions/delete', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const sub = submissionsById.get(id);
    if (!sub || sub.authorId !== auth.user.id) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (sub.status === 'approved' || sub.status === 'delete_requested') {
      res.status(403).json({ ok: false, error: 'APPROVED_CANNOT_DELETE' });
      return;
    }
    submissionsById.delete(id);
    res.json({ ok: true });
  });

  app.post('/api/submissions/request-delete', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 300);
    const sub = submissionsById.get(id);
    if (!sub || sub.authorId !== auth.user.id) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (sub.status !== 'approved' && sub.status !== 'delete_requested') {
      res.status(400).json({ ok: false, error: 'NOT_APPROVED' });
      return;
    }
    sub.status = 'delete_requested';
    sub.deleteReason = reason;
    sub.updatedAt = Date.now();
    submissionsById.set(sub.id, sub);
    const kindLabel = sub.kind === 'dzikir' ? 'Dzikir' : 'Doa';
    notifyAdmins({
      type: 'admin_request',
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorPicture: auth.user.picture || '',
      title: `Permintaan Hapus ${kindLabel}`,
      body: `"${sub.title}" oleh ${auth.user.name}${reason ? ` — ${reason}` : ''}`,
      targetKind: 'admin_delete',
      targetItemId: sub.id,
    });
    res.json({ ok: true, submission: sub });
  });

  app.post('/api/submissions/cancel-delete', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const sub = submissionsById.get(id);
    if (!sub || sub.authorId !== auth.user.id) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (sub.status !== 'delete_requested') {
      res.status(400).json({ ok: false, error: 'INVALID_STATUS' });
      return;
    }
    sub.status = 'approved';
    sub.deleteReason = '';
    sub.updatedAt = Date.now();
    submissionsById.set(sub.id, sub);
    res.json({ ok: true, submission: sub });
  });

  app.post('/api/admin/submissions/review', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const action = String(body.action || '').trim();
    const adminNote = String(body.adminNote || '').trim().slice(0, 300);
    const sub = submissionsById.get(id);
    if (!sub) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }

    const now = Date.now();
    const currentDoaList = sanitizeDoaList(appSettings.get('doaList'));

    if (action === 'approve') {
      const ov = (body.override && typeof body.override === 'object'
        ? body.override
        : {}) as Record<string, unknown>;
      const finalKind: 'doa' | 'dzikir' =
        ov.kind === 'dzikir' || ov.kind === 'doa' ? ov.kind : sub.kind;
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
      const entry: AppDoaItem = {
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
      if (existingIdx >= 0) {
        currentDoaList[existingIdx] = entry;
      } else {
        currentDoaList.unshift(entry);
      }
      appSettings.set('doaList', currentDoaList.slice(0, 250));

      sub.kind = finalKind;
      sub.title = finalTitle;
      sub.category = finalCategory;
      sub.arab = finalArab;
      sub.latin = finalLatin;
      sub.arti = finalArti;
      sub.target = finalTarget;
      sub.status = 'approved';
      sub.approvedDoaId = doaId;
      sub.adminNote = adminNote;
      sub.deleteReason = '';
      sub.updatedAt = now;
      submissionsById.set(sub.id, sub);

      recordAutoChangelogEntries([
        {
          title: `${finalKind === 'dzikir' ? 'Dzikir' : 'Doa'} Komunitas Disetujui`,
          desc: `"${finalTitle}" kini tersedia permanen untuk seluruh pengguna.`,
        },
      ]);
    } else if (action === 'reject') {
      sub.status = 'rejected';
      sub.adminNote = adminNote;
      sub.updatedAt = now;
      submissionsById.set(sub.id, sub);
    } else if (action === 'approve_delete') {
      const nextList = currentDoaList.filter(
        (d) => d.id !== sub.approvedDoaId && d.submissionId !== sub.id
      );
      appSettings.set('doaList', nextList);
      sub.status = 'deleted';
      sub.adminNote = adminNote;
      sub.updatedAt = now;
      submissionsById.set(sub.id, sub);
    } else if (action === 'reject_delete') {
      sub.status = 'approved';
      sub.deleteReason = '';
      sub.adminNote = adminNote;
      sub.updatedAt = now;
      submissionsById.set(sub.id, sub);
    } else {
      res.status(400).json({ ok: false, error: 'INVALID_ACTION' });
      return;
    }

    res.json({
      ok: true,
      submissions: listSortedSubmissions(),
      ...getAppConfig(),
    });
  });

  const SOCIAL_ITEM_ID_RE = /^[A-Za-z0-9_.\-:]{1,120}$/;

  function isSafeAvatarUrl(raw: string): string {
    const val = raw.trim();
    if (!val) return '';
    if (/^https:\/\//i.test(val) && val.length <= 500) return val;
    if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 240000) {
      return val;
    }
    return '';
  }

  function isSafeCoverUrl(raw: string): string {
    const val = raw.trim();
    if (!val) return '';
    if (/^https:\/\//i.test(val) && val.length <= 500) return val;
    if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 380000) {
      return val;
    }
    return '';
  }

  function sanitizeDisplayName(raw: unknown): string {
    return String(raw || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
  }

  function getPeriodWindowMs(period: AppCommunityConfig['usernameChangePeriod']): number {
    if (period === 'day') return 24 * 60 * 60 * 1000;
    if (period === 'year') return 365 * 24 * 60 * 60 * 1000;
    return 30 * 24 * 60 * 60 * 1000;
  }

  function getUserModerationSnapshot(userId: string) {
    const mod = userModerationById.get(userId);
    const community = getAppConfig().community;
    const windowMs = getPeriodWindowMs(community.usernameChangePeriod);
    const cutoff = Date.now() - windowMs;
    const used = (userNameChangesById.get(userId) || []).filter(
      (entry) => entry.changedBy === 'user' && entry.createdAt >= cutoff
    ).length;
    const limit = community.usernameChangeLimit;
    return {
      commentBanUntil: mod?.commentBanUntil || 0,
      dmBanUntil: mod?.dmBanUntil || 0,
      banReason: mod?.banReason || '',
      nameChangesUsed: used,
      nameChangeLimit: limit,
      nameChangePeriod: community.usernameChangePeriod,
      nameChangeRemaining: Math.max(0, limit - used),
    };
  }

  function getConversationId(userA: string, userB: string): string {
    return [userA, userB].sort().join('__');
  }

  function broadcastUserEvent(userId: string, eventName: string, data: unknown) {
    const set = userSseClients.get(userId);
    if (!set) return;
    for (const client of Array.from(set)) {
      writeSseEvent(client, eventName, data);
    }
  }

  function countUnreadForUser(userId: string) {
    let unreadDm = 0;
    for (const list of directMessagesByConv.values()) {
      for (const m of list) {
        if (m.recipientId === userId && !m.readAt) unreadDm += 1;
      }
    }
    const notifList = notificationsByUser.get(userId) || [];
    const unreadNotif = notifList.reduce((acc, n) => acc + (n.isRead ? 0 : 1), 0);
    return { unreadDm, unreadNotif };
  }

  function pushNotification(
    userId: string,
    payload: Omit<StoredNotification, 'id' | 'userId' | 'isRead' | 'createdAt'>
  ) {
    if (!userId) return null;
    const notif: StoredNotification = {
      id: `ntf_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      userId,
      ...payload,
      isRead: false,
      createdAt: Date.now(),
    };
    const existing = notificationsByUser.get(userId) || [];
    existing.unshift(notif);
    if (existing.length > 100) existing.length = 100;
    notificationsByUser.set(userId, existing);
    const counts = countUnreadForUser(userId);
    broadcastUserEvent(userId, 'notification:new', { notification: notif, ...counts });
    return notif;
  }

  function notifyAdmins(
    payload: Omit<StoredNotification, 'id' | 'userId' | 'isRead' | 'createdAt'>
  ) {
    for (const user of usersById.values()) {
      if (isAdminEmail(user.email)) {
        pushNotification(user.id, payload);
      }
    }
  }

  function propagateUserIdentity(userId: string, newName: string, newPicture: string) {
    const affectedItems = new Set<string>();
    const authoredCommentIds = new Set<string>();
    for (const c of socialCommentsById.values()) {
      if (c.authorId === userId) {
        c.authorName = newName;
        c.authorPicture = newPicture;
        authoredCommentIds.add(c.id);
        affectedItems.add(c.itemId);
      }
    }
    for (const c of socialCommentsById.values()) {
      if (c.replyToUserId === userId || (!c.replyToUserId && c.parentId && authoredCommentIds.has(c.parentId))) {
        c.replyToUserId = userId;
        c.replyToName = newName;
        affectedItems.add(c.itemId);
      }
    }
    for (const r of commentReportsById.values()) {
      if (r.commentAuthorId === userId) r.commentAuthorName = newName;
    }
    for (const r of profileReportsById.values()) {
      if (r.reportedUserId === userId) {
        r.reportedUserName = newName;
        r.reportedUserPicture = newPicture;
      }
    }
    const notifPic = newPicture.length <= 500 ? newPicture : '';
    for (const list of notificationsByUser.values()) {
      for (const n of list) {
        if (n.actorId === userId) {
          n.actorName = newName;
          n.actorPicture = notifPic;
        }
      }
    }
    for (const itemId of affectedItems) {
      broadcastSocialEvent(itemId, 'sync:item', {
        itemId,
        comments: listSortedCommentsForItem(itemId),
        stats: getSocialStatsForItem(itemId),
      });
    }
  }

  function getSocialStatsForItem(itemId: string, viewerUserId?: string) {
    const likes = socialLikesByItem.get(itemId);
    let commentCount = 0;
    for (const c of socialCommentsById.values()) {
      if (c.itemId === itemId) commentCount += 1;
    }
    return {
      likeCount: likes ? likes.size : 0,
      commentCount,
      shareCount: socialSharesByItem.get(itemId) || 0,
      likedByMe: Boolean(viewerUserId && likes?.has(viewerUserId)),
    };
  }

  function decorateComment(c: StoredSocialComment, viewerUserId?: string) {
    const likes = commentLikesById.get(c.id);
    const liveAuthor = c.authorId ? usersById.get(c.authorId) : undefined;
    const parentComment = c.parentId ? socialCommentsById.get(c.parentId) : undefined;
    const effectiveReplyToUserId = c.replyToUserId || parentComment?.authorId || '';
    const liveReplyUser = effectiveReplyToUserId ? usersById.get(effectiveReplyToUserId) : undefined;
    return {
      ...c,
      authorName: liveAuthor?.name || c.authorName,
      authorPicture: liveAuthor ? liveAuthor.picture : c.authorPicture,
      replyToUserId: effectiveReplyToUserId,
      replyToName: liveReplyUser?.name || c.replyToName,
      likeCount: likes ? likes.size : 0,
      likedByMe: Boolean(viewerUserId && likes?.has(viewerUserId)),
    };
  }

  function listSortedCommentsForItem(itemId: string, viewerUserId?: string) {
    return Array.from(socialCommentsById.values())
      .filter((c) => c.itemId === itemId)
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((c) => decorateComment(c, viewerUserId));
  }

  function listSortedCommentReports(): StoredCommentReport[] {
    const rank = (s: StoredCommentReport['status']) => (s === 'open' ? 0 : s === 'resolved' ? 1 : 2);
    return Array.from(commentReportsById.values()).sort(
      (a, b) => rank(a.status) - rank(b.status) || b.createdAt - a.createdAt
    );
  }

  function listSortedProfileReports(): StoredProfileReport[] {
    const rank = (s: StoredProfileReport['status']) => (s === 'open' ? 0 : s === 'resolved' ? 1 : 2);
    return Array.from(profileReportsById.values()).sort(
      (a, b) => rank(a.status) - rank(b.status) || b.createdAt - a.createdAt
    );
  }

  function deleteCommentCascade(commentId: string): { itemId: string; deletedIds: string[] } | null {
    const root = socialCommentsById.get(commentId);
    if (!root) return null;
    const toDelete = new Set<string>([commentId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of socialCommentsById.values()) {
        if (c.itemId === root.itemId && c.parentId && toDelete.has(c.parentId) && !toDelete.has(c.id)) {
          toDelete.add(c.id);
          changed = true;
        }
      }
    }
    for (const id of toDelete) {
      socialCommentsById.delete(id);
      commentLikesById.delete(id);
    }
    return { itemId: root.itemId, deletedIds: Array.from(toDelete) };
  }

  function writeSseEvent(res: Response, eventName: string, data: unknown) {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Ignore closed stream writes
    }
  }

  function broadcastSocialEvent(channelKey: string, eventName: string, data: unknown) {
    const keys = channelKey === '*' ? ['*'] : [channelKey, '*'];
    for (const key of keys) {
      const set = socialSseClients.get(key);
      if (!set) continue;
      for (const client of Array.from(set)) {
        writeSseEvent(client, eventName, data);
      }
    }
  }

  // Real-time SSE stream for Doa & Dzikir likes/shares/comments
  app.get('/api/social/stream', (req: Request, res: Response) => {
    const rawItemId = String(req.query.itemId || '*').trim();
    const channelKey = rawItemId === '*' ? '*' : SOCIAL_ITEM_ID_RE.test(rawItemId) ? rawItemId : '*';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let set = socialSseClients.get(channelKey);
    if (!set) {
      set = new Set();
      socialSseClients.set(channelKey, set);
    }
    set.add(res);

    writeSseEvent(res, 'ready', { channel: channelKey, ts: Date.now() });

    const pingTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(pingTimer);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(pingTimer);
      const currentSet = socialSseClients.get(channelKey);
      if (currentSet) {
        currentSet.delete(res);
        if (currentSet.size === 0) socialSseClients.delete(channelKey);
      }
    });
  });

  app.get('/api/social/summary', (req: Request, res: Response) => {
    const auth = requireSession(req);
    const viewerId = auth?.user.id;
    const itemIds = new Set<string>();
    for (const k of socialLikesByItem.keys()) itemIds.add(k);
    for (const k of socialSharesByItem.keys()) itemIds.add(k);
    for (const c of socialCommentsById.values()) itemIds.add(c.itemId);

    const stats: Record<string, ReturnType<typeof getSocialStatsForItem>> = {};
    for (const id of itemIds) {
      stats[id] = getSocialStatsForItem(id, viewerId);
    }
    res.json({ ok: true, stats });
  });

  app.get('/api/social/item', (req: Request, res: Response) => {
    const itemId = String(req.query.itemId || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      res.status(400).json({ ok: false, error: 'INVALID_ITEM_ID' });
      return;
    }
    const auth = requireSession(req);
    const viewerId = auth?.user.id;
    res.json({
      ok: true,
      stats: getSocialStatsForItem(itemId, viewerId),
      comments: listSortedCommentsForItem(itemId, viewerId),
      commentsEnabled: getAppConfig().community.commentsEnabled,
    });
  });

  app.post('/api/social/share', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const itemId = String(body.itemId || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      res.status(400).json({ ok: false, error: 'INVALID_ITEM_ID' });
      return;
    }
    const nextShareCount = (socialSharesByItem.get(itemId) || 0) + 1;
    socialSharesByItem.set(itemId, nextShareCount);
    const auth = requireSession(req);
    const publicStats = getSocialStatsForItem(itemId);
    broadcastSocialEvent(itemId, 'stats:updated', { itemId, stats: publicStats });
    res.json({
      ok: true,
      stats: getSocialStatsForItem(itemId, auth?.user.id),
    });
  });

  app.post('/api/social/like', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const itemId = String(body.itemId || '').trim();
    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      res.status(400).json({ ok: false, error: 'INVALID_ITEM_ID' });
      return;
    }
    let set = socialLikesByItem.get(itemId);
    if (!set) {
      set = new Set();
      socialLikesByItem.set(itemId, set);
    }
    let liked = false;
    if (set.has(auth.user.id)) {
      set.delete(auth.user.id);
      liked = false;
    } else {
      set.add(auth.user.id);
      liked = true;
      if (itemId.startsWith('post_')) {
        const post = profilePostsById.get(itemId);
        if (post && post.authorId !== auth.user.id) {
          const actorName = auth.user.name || auth.user.email.split('@')[0] || 'Pengguna';
          pushNotification(post.authorId, {
            type: 'comment_like',
            actorId: auth.user.id,
            actorName,
            actorPicture: auth.user.picture || '',
            title: `${actorName} menyukai kiriman profil Anda`,
            body: post.title.slice(0, 140),
            targetKind: 'profile',
            targetPeerId: post.authorId,
            targetItemId: itemId,
          });
        }
      }
    }
    const publicStats = getSocialStatsForItem(itemId);
    broadcastSocialEvent(itemId, 'stats:updated', { itemId, stats: publicStats });
    res.json({
      ok: true,
      liked,
      stats: getSocialStatsForItem(itemId, auth.user.id),
    });
  });

  app.post('/api/social/comments', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const admin = isAdminEmail(auth.user.email);
    const community = getAppConfig().community;
    if (!community.commentsEnabled && !admin) {
      res.status(403).json({
        ok: false,
        error: 'COMMENTS_LOCKED',
        detail: 'Fitur komentar sedang dikunci sementara oleh Admin.',
      });
      return;
    }
    const mod = userModerationById.get(auth.user.id);
    if (!admin && mod && mod.commentBanUntil > Date.now()) {
      res.status(403).json({
        ok: false,
        error: 'COMMENT_BANNED',
        banUntil: mod.commentBanUntil,
        detail: mod.banReason || 'Akun Anda sedang dibatasi untuk berkomentar.',
      });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const itemId = String(body.itemId || '').trim();
    const itemKind: 'doa' | 'dzikir' | 'post' =
      body.itemKind === 'dzikir' ? 'dzikir' : body.itemKind === 'post' ? 'post' : 'doa';
    const content = String(body.content || '').trim().slice(0, 1000);
    const parentIdRaw = String(body.parentId || '').trim();

    if (!SOCIAL_ITEM_ID_RE.test(itemId)) {
      res.status(400).json({ ok: false, error: 'INVALID_ITEM_ID' });
      return;
    }
    if (!content) {
      res.status(400).json({ ok: false, error: 'EMPTY_COMMENT' });
      return;
    }

    let parentId = '';
    let rootId = '';
    let replyToUserId = '';
    let replyToName = '';
    if (parentIdRaw) {
      const parent = socialCommentsById.get(parentIdRaw);
      if (!parent || parent.itemId !== itemId) {
        res.status(404).json({ ok: false, error: 'PARENT_NOT_FOUND' });
        return;
      }
      parentId = parent.id;
      rootId = parent.rootId || parent.id;
      replyToUserId = parent.authorId;
      const liveParentAuthor = parent.authorId ? usersById.get(parent.authorId) : undefined;
      replyToName = liveParentAuthor?.name || parent.authorName;
    }

    const authorName = auth.user.name || auth.user.email.split('@')[0] || 'Pengguna';
    const authorPicture = auth.user.picture || '';
    const comment: StoredSocialComment = {
      id: `cmt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      itemId,
      itemKind,
      parentId,
      rootId,
      replyToUserId,
      replyToName,
      authorId: auth.user.id,
      authorName,
      authorPicture,
      content,
      createdAt: Date.now(),
    };
    socialCommentsById.set(comment.id, comment);

    const postForNotif = itemKind === 'post' ? profilePostsById.get(itemId) : undefined;
    if (replyToUserId && replyToUserId !== auth.user.id) {
      pushNotification(replyToUserId, {
        type: 'comment_reply',
        actorId: auth.user.id,
        actorName: authorName,
        actorPicture: authorPicture,
        title: `${authorName} membalas komentar Anda`,
        body: content.slice(0, 140),
        targetKind: itemKind === 'post' ? 'profile' : itemKind,
        targetPeerId: itemKind === 'post' ? postForNotif?.authorId : undefined,
        targetItemId: itemId,
      });
    }
    if (
      itemKind === 'post' &&
      postForNotif?.authorId &&
      postForNotif.authorId !== auth.user.id &&
      postForNotif.authorId !== replyToUserId
    ) {
      pushNotification(postForNotif.authorId, {
        type: 'comment_reply',
        actorId: auth.user.id,
        actorName: authorName,
        actorPicture: authorPicture,
        title: `${authorName} mengomentari kiriman profil Anda`,
        body: content.slice(0, 140),
        targetKind: 'profile',
        targetPeerId: postForNotif.authorId,
        targetItemId: itemId,
      });
    }

    const decorated = decorateComment(comment, auth.user.id);
    const publicComment = decorateComment(comment);
    const publicStats = getSocialStatsForItem(itemId);
    broadcastSocialEvent(itemId, 'comment:created', {
      itemId,
      comment: publicComment,
      stats: publicStats,
    });
    broadcastSocialEvent('*', 'stats:updated', { itemId, stats: publicStats });

    res.json({
      ok: true,
      comment: decorated,
      stats: getSocialStatsForItem(itemId, auth.user.id),
    });
  });

  app.post('/api/social/comments/like', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const commentId = String(body.commentId || '').trim();
    const comment = socialCommentsById.get(commentId);
    if (!comment) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    let set = commentLikesById.get(commentId);
    if (!set) {
      set = new Set();
      commentLikesById.set(commentId, set);
    }
    let liked = false;
    if (set.has(auth.user.id)) {
      set.delete(auth.user.id);
      liked = false;
    } else {
      set.add(auth.user.id);
      liked = true;
      if (comment.authorId && comment.authorId !== auth.user.id) {
        const actorName = auth.user.name || auth.user.email.split('@')[0] || 'Pengguna';
        const isPost = comment.itemKind === 'post';
        const postAuthorId = isPost ? profilePostsById.get(comment.itemId)?.authorId : undefined;
        pushNotification(comment.authorId, {
          type: 'comment_like',
          actorId: auth.user.id,
          actorName,
          actorPicture: auth.user.picture || '',
          title: `${actorName} menyukai ${comment.parentId ? 'balasan' : 'komentar'} Anda`,
          body: comment.content.slice(0, 140),
          targetKind: comment.itemKind === 'post' ? 'profile' : comment.itemKind,
          targetPeerId: comment.itemKind === 'post' ? postAuthorId : undefined,
          targetItemId: comment.itemId,
        });
      }
    }
    const likeCount = set.size;
    broadcastSocialEvent(comment.itemId, 'comment:liked', {
      itemId: comment.itemId,
      commentId,
      likeCount,
    });
    res.json({ ok: true, commentId, liked, likeCount });
  });

  app.post('/api/social/comments/delete', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const commentId = String(body.commentId || '').trim();
    const existing = socialCommentsById.get(commentId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const admin = isAdminEmail(auth.user.email);
    if (existing.authorId !== auth.user.id && !admin) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    const deleted = deleteCommentCascade(commentId);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const deletedSet = new Set(deleted.deletedIds);
    const now = Date.now();
    for (const r of commentReportsById.values()) {
      if (deletedSet.has(r.commentId) && r.status === 'open') {
        r.status = 'resolved';
        r.resolvedAt = now;
      }
    }
    const publicStats = getSocialStatsForItem(deleted.itemId);
    broadcastSocialEvent(deleted.itemId, 'comment:deleted', {
      itemId: deleted.itemId,
      deletedIds: deleted.deletedIds,
      stats: publicStats,
    });
    broadcastSocialEvent('*', 'stats:updated', { itemId: deleted.itemId, stats: publicStats });

    res.json({
      ok: true,
      deletedIds: deleted.deletedIds,
      stats: getSocialStatsForItem(deleted.itemId, auth.user.id),
    });
  });

  app.post('/api/social/comments/report', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const commentId = String(body.commentId || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 300);
    if (!reason) {
      res.status(400).json({ ok: false, error: 'EMPTY_REASON' });
      return;
    }
    const comment = socialCommentsById.get(commentId);
    if (!comment) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (comment.authorId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'CANNOT_REPORT_OWN' });
      return;
    }
    const existing = Array.from(commentReportsById.values()).find(
      (r) => r.commentId === commentId && r.reporterId === auth.user.id
    );
    const now = Date.now();
    if (existing) {
      existing.reason = reason;
      existing.status = 'open';
      existing.createdAt = now;
      existing.resolvedAt = 0;
      res.json({ ok: true, report: existing });
      return;
    }
    const report: StoredCommentReport = {
      id: `rpt_${now}_${crypto.randomBytes(4).toString('hex')}`,
      commentId: comment.id,
      itemId: comment.itemId,
      itemKind: comment.itemKind === 'dzikir' ? 'dzikir' : 'doa',
      commentContent: comment.content,
      commentAuthorId: comment.authorId,
      commentAuthorName: comment.authorName,
      reporterId: auth.user.id,
      reporterName: auth.user.name || auth.user.email.split('@')[0] || 'Pengguna',
      reason,
      status: 'open',
      createdAt: now,
      resolvedAt: 0,
    };
    commentReportsById.set(report.id, report);
    res.json({ ok: true, report });
  });

  app.get('/api/admin/comment-reports', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    res.json({ ok: true, reports: listSortedCommentReports() });
  });

  app.post('/api/admin/comment-reports/resolve', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const reportId = String(body.reportId || '').trim();
    const action = String(body.action || '').trim();
    const report = commentReportsById.get(reportId);
    if (!report) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const now = Date.now();
    if (action === 'delete_comment') {
      const deleted = deleteCommentCascade(report.commentId);
      const deletedSet = new Set(deleted ? deleted.deletedIds : [report.commentId]);
      for (const r of commentReportsById.values()) {
        if (deletedSet.has(r.commentId) && r.status === 'open') {
          r.status = 'resolved';
          r.resolvedAt = now;
        }
      }
      report.status = 'resolved';
      report.resolvedAt = now;
      if (deleted) {
        const publicStats = getSocialStatsForItem(deleted.itemId);
        broadcastSocialEvent(deleted.itemId, 'comment:deleted', {
          itemId: deleted.itemId,
          deletedIds: deleted.deletedIds,
          stats: publicStats,
        });
        broadcastSocialEvent('*', 'stats:updated', { itemId: deleted.itemId, stats: publicStats });
      }
    } else if (action === 'dismiss') {
      report.status = 'dismissed';
      report.resolvedAt = now;
    } else if (action === 'resolve') {
      report.status = 'resolved';
      report.resolvedAt = now;
    } else {
      res.status(400).json({ ok: false, error: 'INVALID_ACTION' });
      return;
    }
    res.json({ ok: true, reports: listSortedCommentReports() });
  });

  // Private real-time user stream using short-lived opaque ticket (never session token in URL)
  app.post('/api/user/stream-ticket', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const now = Date.now();
    for (const [k, v] of userSseTickets.entries()) {
      if (v.expiresAt < now) userSseTickets.delete(k);
    }
    const ticket = crypto.randomBytes(16).toString('hex');
    userSseTickets.set(ticket, { userId: auth.user.id, expiresAt: now + 60_000 });
    res.json({ ok: true, ticket });
  });

  app.get('/api/user/stream', (req: Request, res: Response) => {
    const ticket = String(req.query.ticket || '').trim();
    const record = userSseTickets.get(ticket);
    if (!record || record.expiresAt < Date.now()) {
      if (record) userSseTickets.delete(ticket);
      res.status(401).json({ ok: false, error: 'INVALID_TICKET' });
      return;
    }
    userSseTickets.delete(ticket);
    const userId = record.userId;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let set = userSseClients.get(userId);
    if (!set) {
      set = new Set();
      userSseClients.set(userId, set);
    }
    set.add(res);

    writeSseEvent(res, 'ready', { ...countUnreadForUser(userId), ts: Date.now() });

    const pingTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(pingTimer);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(pingTimer);
      const current = userSseClients.get(userId);
      if (current) {
        current.delete(res);
        if (current.size === 0) userSseClients.delete(userId);
      }
    });
  });

  // User Profile & Directory
  app.get('/api/profile/me', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    res.json({
      ok: true,
      user: {
        id: auth.user.id,
        email: auth.user.email,
        name: auth.user.name,
        picture: auth.user.picture,
        coverPicture: auth.user.coverPicture || '',
        isAdmin: isAdminEmail(auth.user.email),
        moderation: getUserModerationSnapshot(auth.user.id),
      },
      unread: countUnreadForUser(auth.user.id),
    });
  });

  app.post('/api/profile/update', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const admin = isAdminEmail(auth.user.email);
    const community = getAppConfig().community;
    const now = Date.now();
    let changed = false;

    if (body.name !== undefined) {
      const nextName = sanitizeDisplayName(body.name);
      if (nextName.length < 2) {
        res.status(400).json({ ok: false, error: 'INVALID_NAME', detail: 'Nama minimal 2 karakter.' });
        return;
      }
      if (nextName !== auth.user.name) {
        if (!admin) {
          if (!community.allowUsernameChange) {
            res.status(403).json({
              ok: false,
              error: 'NAME_CHANGE_DISABLED',
              detail: 'Penggantian nama pengguna sedang dinonaktifkan oleh Admin.',
            });
            return;
          }
          const modSnap = getUserModerationSnapshot(auth.user.id);
          if (modSnap.nameChangeRemaining <= 0) {
            const periodLabel =
              community.usernameChangePeriod === 'day'
                ? 'hari'
                : community.usernameChangePeriod === 'year'
                  ? 'tahun'
                  : 'bulan';
            res.status(429).json({
              ok: false,
              error: 'NAME_CHANGE_LIMIT',
              detail: `Batas ganti nama (${community.usernameChangeLimit}x per ${periodLabel}) sudah tercapai.`,
            });
            return;
          }
        }
        const logs = userNameChangesById.get(auth.user.id) || [];
        logs.push({
          oldName: auth.user.name,
          newName: nextName,
          changedBy: admin ? 'admin' : 'user',
          createdAt: now,
        });
        userNameChangesById.set(auth.user.id, logs);
        auth.user.name = nextName;
        auth.user.nameCustomized = true;
        auth.user.updatedAt = now;
        changed = true;
      }
    }

    if (body.picture !== undefined) {
      const rawPic = String(body.picture || '').trim();
      if (rawPic === '') {
        auth.user.picture = '';
        auth.user.pictureCustomized = true;
        auth.user.updatedAt = now;
        changed = true;
      } else {
        const safePic = isSafeAvatarUrl(rawPic);
        if (!safePic) {
          res.status(400).json({
            ok: false,
            error: 'INVALID_AVATAR',
            detail: 'Format foto tidak valid. Gunakan gambar JPG/PNG/WebP kecil atau tautan HTTPS.',
          });
          return;
        }
        auth.user.picture = safePic;
        auth.user.pictureCustomized = true;
        auth.user.updatedAt = now;
        changed = true;
        archiveProfilePhoto(
          auth.user.id,
          'avatar',
          safePic,
          normalizeMediaVis(auth.user.socialSettings?.avatarVisibility)
        );
      }
    }

    if (body.coverPicture !== undefined) {
      const rawCover = String(body.coverPicture || '').trim();
      if (rawCover === '') {
        auth.user.coverPicture = '';
        auth.user.updatedAt = now;
        changed = true;
      } else {
        const safeCover = isSafeCoverUrl(rawCover);
        if (!safeCover) {
          res.status(400).json({
            ok: false,
            error: 'INVALID_COVER',
            detail: 'Format foto sampul tidak valid. Gunakan gambar JPG/PNG/WebP atau tautan HTTPS.',
          });
          return;
        }
        auth.user.coverPicture = safeCover;
        auth.user.updatedAt = now;
        changed = true;
        archiveProfilePhoto(
          auth.user.id,
          'cover',
          safeCover,
          normalizeMediaVis(auth.user.socialSettings?.coverVisibility)
        );
      }
    }

    if (changed) {
      usersById.set(auth.user.id, auth.user);
      propagateUserIdentity(auth.user.id, auth.user.name, auth.user.picture);
    }

    res.json({
      ok: true,
      user: {
        id: auth.user.id,
        email: auth.user.email,
        name: auth.user.name,
        picture: auth.user.picture,
        coverPicture: auth.user.coverPicture || '',
        isAdmin: admin,
        moderation: getUserModerationSnapshot(auth.user.id),
      },
    });
  });

  function getPairKey(a: string, b: string): string {
    return a < b ? `${a}__${b}` : `${b}__${a}`;
  }

  function isBlockedBy(blockerId: string, blockedId: string): boolean {
    return Boolean(userBlocksByBlocker.get(blockerId)?.has(blockedId));
  }

  function isMutuallyBlocked(a: string, b: string): boolean {
    return isBlockedBy(a, b) || isBlockedBy(b, a);
  }

  function getFriendStatusForPair(
    me: string,
    other: string
  ): 'none' | 'friends' | 'outgoing_pending' | 'incoming_pending' {
    const f = friendshipsByPairKey.get(getPairKey(me, other));
    if (!f) return 'none';
    if (f.status === 'accepted') return 'friends';
    return f.requesterId === me ? 'outgoing_pending' : 'incoming_pending';
  }

  function countUserFriends(userId: string): number {
    let count = 0;
    for (const f of friendshipsByPairKey.values()) {
      if (f.status === 'accepted' && (f.requesterId === userId || f.addresseeId === userId)) {
        count += 1;
      }
    }
    return count;
  }

  function computeUserPublicStats(userId: string, includePrivate = false) {
    const progress = progressByUserId.get(userId);
    const tasbihObj = (progress?.tasbih || {}) as Record<string, unknown>;
    const murotalObj = (progress?.murotal || {}) as Record<string, unknown>;
    const bookmarksArr = Array.isArray(progress?.bookmarks) ? progress.bookmarks : [];
    const lastReadRaw =
      progress?.lastRead && typeof progress.lastRead === 'object'
        ? (progress.lastRead as Record<string, unknown>)
        : null;
    const lastRead =
      lastReadRaw && Number(lastReadRaw.surahNo || lastReadRaw.surah || 0) > 0
        ? {
            surahNo: Number(lastReadRaw.surahNo || lastReadRaw.surah || 0),
            surahName: String(lastReadRaw.surahName || ''),
            ayatNo: Number(lastReadRaw.ayatNo || lastReadRaw.ayat || 1),
          }
        : null;

    let commentsGivenCount = 0;
    for (const c of socialCommentsById.values()) {
      if (c.authorId === userId) commentsGivenCount += 1;
    }

    let likesGivenCount = 0;
    for (const set of socialLikesByItem.values()) {
      if (set.has(userId)) likesGivenCount += 1;
    }
    for (const set of commentLikesById.values()) {
      if (set.has(userId)) likesGivenCount += 1;
    }

    const userDzikirMap = dzikirByUserId.get(userId);
    const customDzikirCount = userDzikirMap
      ? Array.from(userDzikirMap.values()).filter((r) => {
          const vis = normalizeDzikirVisibility(r.visibility);
          return includePrivate ? true : vis === 'profile' || vis === 'public';
        }).length
      : 0;
    let postsCount = 0;
    for (const p of profilePostsById.values()) {
      if (p.authorId === userId) postsCount += 1;
    }

    const levelingCfg = sanitizeLevelingConfig(appSettings.get('leveling'));
    const xp = extractXpFromPrefs(progress?.prefs);
    const level = computeLevelFromXp(xp, levelingCfg);

    return {
      totalDzikir: Math.max(0, Number(tasbihObj.lifetimeTotal || 0)),
      murotalSeconds: Math.max(
        0,
        Number(progress?.murotalSeconds || murotalObj.totalSeconds || murotalObj.totalSec || 0)
      ),
      bookmarkCount: bookmarksArr.length,
      lastRead,
      friendsCount: countUserFriends(userId),
      commentsGivenCount,
      likesGivenCount,
      customDzikirCount,
      postsCount,
      xp,
      level,
    };
  }

  app.get('/api/users/search', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const list = Array.from(usersById.values())
      .filter((u) => u.id !== auth.user.id)
      .filter((u) => !isBlockedBy(u.id, auth.user.id))
      .filter((u) => !q || u.name.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 30)
      .map((u) => ({
        id: u.id,
        name: u.name,
        picture: u.picture,
        isAdmin: isAdminEmail(u.email),
      }));
    res.json({ ok: true, users: list });
  });

  app.get('/api/users/profile', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const targetId = String(req.query.userId || '').trim() || auth.user.id;
    const target = usersById.get(targetId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      return;
    }
    const isSelf = target.id === auth.user.id;
    const targetSettings = getNormalizedSocialSettings(target);
    const friendStatus = isSelf ? 'none' : getFriendStatusForPair(auth.user.id, target.id);
    const blockedByMe = !isSelf && isBlockedBy(auth.user.id, target.id);
    const blockedMe = !isSelf && isBlockedBy(target.id, auth.user.id);
    const admin = isAdminEmail(auth.user.email);
    const statsHiddenByPrivacy =
      !isSelf && !admin && !blockedMe && targetSettings.statsVisibility === 'friends' && friendStatus !== 'friends';
    const hideStats = (blockedMe || statsHiddenByPrivacy) && !admin;
    const avatarHiddenByPrivacy = !isSelf && !admin && targetSettings.avatarVisibility === 'private';
    const coverHiddenByPrivacy = !isSelf && !admin && targetSettings.coverVisibility === 'private';
    const albumHiddenByPrivacy = !isSelf && !admin && targetSettings.albumVisibility === 'private';

    res.json({
      ok: true,
      profile: {
        id: target.id,
        name: target.name,
        picture: avatarHiddenByPrivacy ? '' : target.picture,
        coverPicture: coverHiddenByPrivacy ? '' : target.coverPicture || '',
        isAdmin: isAdminEmail(target.email),
        createdAt: target.createdAt,
      },
      stats: hideStats ? null : computeUserPublicStats(target.id, isSelf || admin),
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
        ...(isSelf || admin
          ? {
              avatarVisibility: targetSettings.avatarVisibility,
              coverVisibility: targetSettings.coverVisibility,
              albumVisibility: targetSettings.albumVisibility,
            }
          : {}),
      },
    });
  });

  // Profile Photo Album Endpoints
  app.get('/api/users/photos', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const targetId = String(req.query.userId || '').trim() || auth.user.id;
    const target = usersById.get(targetId);
    if (!target) {
      res.json({ ok: true, photos: [], hiddenByPrivacy: false });
      return;
    }
    const isSelf = target.id === auth.user.id;
    const admin = isAdminEmail(auth.user.email);
    const targetSettings = getNormalizedSocialSettings(target);

    if (!isSelf && !admin) {
      if (isBlockedBy(target.id, auth.user.id)) {
        res.json({ ok: true, photos: [], hiddenByPrivacy: true });
        return;
      }
      if (targetSettings.albumVisibility === 'private') {
        res.json({ ok: true, photos: [], hiddenByPrivacy: true });
        return;
      }
    }

    const photos = Array.from(profilePhotosById.values())
      .filter((p) => {
        if (p.userId !== targetId) return false;
        if (!isSelf && !admin && p.visibility !== 'public') return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 60);

    res.json({
      ok: true,
      photos,
      hiddenByPrivacy: false,
      albumVisibility: isSelf || admin ? targetSettings.albumVisibility : undefined,
    });
  });

  app.post('/api/users/photos', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const kind: 'avatar' | 'cover' = body.kind === 'cover' ? 'cover' : 'avatar';
    const rawUrl = String(body.url || '').trim();
    const safeUrl = kind === 'cover' ? isSafeCoverUrl(rawUrl) : isSafeAvatarUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).json({ ok: false, error: 'INVALID_IMAGE', detail: 'Format gambar tidak valid.' });
      return;
    }
    const visibility = normalizeMediaVis(body.visibility);
    const userPhotos = Array.from(profilePhotosById.values())
      .filter((p) => p.userId === auth.user.id)
      .sort((a, b) => a.createdAt - b.createdAt);
    while (userPhotos.length >= 40) {
      const oldest = userPhotos.shift();
      if (oldest) profilePhotosById.delete(oldest.id);
    }
    const id = `ph_${crypto.randomUUID()}`;
    const photo: StoredProfilePhoto = {
      id,
      userId: auth.user.id,
      kind,
      url: safeUrl,
      visibility,
      createdAt: Date.now(),
    };
    profilePhotosById.set(id, photo);

    if (body.setActive) {
      if (kind === 'cover') auth.user.coverPicture = safeUrl;
      else {
        auth.user.picture = safeUrl;
        auth.user.pictureCustomized = true;
      }
      auth.user.updatedAt = Date.now();
      usersById.set(auth.user.id, auth.user);
      if (kind === 'avatar') propagateUserIdentity(auth.user.id, auth.user.name, auth.user.picture);
    }
    res.json({ ok: true, photo });
  });

  app.post('/api/users/photos/privacy', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const existing = profilePhotosById.get(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (existing.userId !== auth.user.id && !isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    existing.visibility = normalizeMediaVis(body.visibility);
    profilePhotosById.set(id, existing);
    res.json({ ok: true, photo: existing });
  });

  app.post('/api/users/photos/delete', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const existing = profilePhotosById.get(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (existing.userId !== auth.user.id && !isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    profilePhotosById.delete(id);
    let clearedActive: 'avatar' | 'cover' | null = null;
    const owner = usersById.get(existing.userId);
    if (owner) {
      if (existing.kind === 'avatar' && owner.picture === existing.url) {
        owner.picture = '';
        owner.pictureCustomized = true;
        owner.updatedAt = Date.now();
        usersById.set(owner.id, owner);
        propagateUserIdentity(owner.id, owner.name, '');
        clearedActive = 'avatar';
      } else if (existing.kind === 'cover' && owner.coverPicture === existing.url) {
        owner.coverPicture = '';
        owner.updatedAt = Date.now();
        usersById.set(owner.id, owner);
        clearedActive = 'cover';
      }
    }
    res.json({ ok: true, clearedActive });
  });

  app.get('/api/users/posts', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const targetId = String(req.query.userId || '').trim() || auth.user.id;
    const target = usersById.get(targetId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      return;
    }
    const isSelf = target.id === auth.user.id;
    const admin = isAdminEmail(auth.user.email);
    if (!isSelf && !admin) {
      if (isBlockedBy(target.id, auth.user.id)) {
        res.json({ ok: true, posts: [], hiddenByPrivacy: true });
        return;
      }
      if (target.socialSettings?.statsVisibility === 'friends') {
        const st = getFriendStatusForPair(auth.user.id, target.id);
        if (st !== 'friends') {
          res.json({ ok: true, posts: [], hiddenByPrivacy: true });
          return;
        }
      }
    }
    const posts = Array.from(profilePostsById.values())
      .filter((p) => p.authorId === targetId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50)
      .map((p) => {
        const au = usersById.get(p.authorId);
        const st = getSocialStatsForItem(p.id, auth.user.id);
        return {
          ...p,
          authorName: au?.name || 'Pengguna',
          authorPicture: au?.picture || '',
          authorIsAdmin: au ? isAdminEmail(au.email) : false,
          likeCount: st.likeCount,
          commentCount: st.commentCount,
          shareCount: st.shareCount,
          likedByMe: st.likedByMe,
        };
      });
    res.json({ ok: true, posts, hiddenByPrivacy: false });
  });

  app.post('/api/users/posts', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const itemKind: 'doa' | 'dzikir' | 'ayat' =
      body.itemKind === 'ayat' ? 'ayat' : body.itemKind === 'dzikir' ? 'dzikir' : 'doa';
    const title = String(body.title || '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ ok: false, error: 'TITLE_REQUIRED' });
      return;
    }
    const post: StoredProfilePost = {
      id: `post_${crypto.randomUUID()}`,
      authorId: auth.user.id,
      itemKind,
      itemId: String(body.itemId || '').trim().slice(0, 120),
      title,
      arab: String(body.arab || '').trim().slice(0, 2000),
      latin: String(body.latin || '').trim().slice(0, 2000),
      arti: String(body.arti || '').trim().slice(0, 2000),
      caption: String(body.caption || '').trim().slice(0, 400),
      surahNo: Math.max(0, Math.min(114, Math.floor(Number(body.surahNo || 0)))),
      ayatNo: Math.max(0, Math.min(300, Math.floor(Number(body.ayatNo || 0)))),
      createdAt: Date.now(),
    };
    profilePostsById.set(post.id, post);
    res.json({
      ok: true,
      post: {
        ...post,
        authorName: auth.user.name || 'Pengguna',
        authorPicture: auth.user.picture || '',
        authorIsAdmin: isAdminEmail(auth.user.email),
        likeCount: 0,
        commentCount: 0,
        shareCount: 0,
        likedByMe: false,
      },
    });
  });

  app.post('/api/users/posts/delete', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const existing = profilePostsById.get(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    if (existing.authorId !== auth.user.id && !isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    profilePostsById.delete(id);
    socialLikesByItem.delete(id);
    socialSharesByItem.delete(id);
    for (const [cid, c] of Array.from(socialCommentsById.entries())) {
      if (c.itemId === id) {
        socialCommentsById.delete(cid);
        commentLikesById.delete(cid);
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/users/blocked', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const blockedMap = userBlocksByBlocker.get(auth.user.id) || new Map<string, number>();
    const blocked = Array.from(blockedMap.entries())
      .map(([uid, blockedAt]) => {
        const u = usersById.get(uid);
        if (!u) return null;
        return {
          id: u.id,
          name: u.name,
          picture: u.picture,
          isAdmin: isAdminEmail(u.email),
          blockedAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.blockedAt - a.blockedAt);
    res.json({ ok: true, blocked });
  });

  app.post('/api/users/block', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const targetId = String(body.userId || '').trim();
    const action = String(body.action || 'block').trim();
    if (!targetId || targetId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'CANNOT_BLOCK_SELF', detail: 'Tidak dapat memblokir diri sendiri.' });
      return;
    }
    if (action !== 'block' && action !== 'unblock') {
      res.status(400).json({ ok: false, error: 'INVALID_ACTION' });
      return;
    }
    const target = usersById.get(targetId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      return;
    }
    let set = userBlocksByBlocker.get(auth.user.id);
    if (!set) {
      set = new Map<string, number>();
      userBlocksByBlocker.set(auth.user.id, set);
    }
    if (action === 'block') {
      set.set(targetId, Date.now());
      friendshipsByPairKey.delete(getPairKey(auth.user.id, targetId));
      res.json({ ok: true, blockedByMe: true });
      return;
    }
    set.delete(targetId);
    res.json({ ok: true, blockedByMe: false });
  });

  app.get('/api/friends', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const me = auth.user.id;
    const friends: Array<{ id: string; name: string; picture: string; isAdmin: boolean; since: number }> = [];
    const incomingRequests: Array<{ id: string; name: string; picture: string; isAdmin: boolean; since: number }> = [];
    const outgoingRequests: Array<{ id: string; name: string; picture: string; isAdmin: boolean; since: number }> = [];

    for (const f of friendshipsByPairKey.values()) {
      if (f.requesterId !== me && f.addresseeId !== me) continue;
      const otherId = f.requesterId === me ? f.addresseeId : f.requesterId;
      const u = usersById.get(otherId);
      if (!u) continue;
      const row = {
        id: u.id,
        name: u.name,
        picture: u.picture,
        isAdmin: isAdminEmail(u.email),
        since: f.status === 'accepted' ? f.updatedAt : f.createdAt,
      };
      if (f.status === 'accepted') {
        friends.push(row);
      } else if (f.addresseeId === me) {
        incomingRequests.push(row);
      } else {
        outgoingRequests.push(row);
      }
    }

    friends.sort((a, b) => b.since - a.since);
    incomingRequests.sort((a, b) => b.since - a.since);
    outgoingRequests.sort((a, b) => b.since - a.since);

    res.json({
      ok: true,
      friends,
      incomingRequests,
      outgoingRequests,
      counts: {
        friends: friends.length,
        incoming: incomingRequests.length,
        outgoing: outgoingRequests.length,
      },
      settings: {
        allowFriendRequests: auth.user.socialSettings?.allowFriendRequests !== false,
        statsVisibility: auth.user.socialSettings?.statsVisibility === 'friends' ? 'friends' : 'public',
      },
    });
  });

  app.get('/api/friends/settings', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    res.json({
      ok: true,
      settings: getNormalizedSocialSettings(auth.user),
    });
  });

  app.post('/api/friends/settings', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const prev = getNormalizedSocialSettings(auth.user);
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
    auth.user.socialSettings = next;
    auth.user.updatedAt = Date.now();
    usersById.set(auth.user.id, auth.user);
    res.json({ ok: true, settings: next });
  });

  app.post('/api/friends/request', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const targetId = String(body.userId || '').trim();
    if (!targetId || targetId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'INVALID_TARGET' });
      return;
    }
    const target = usersById.get(targetId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      return;
    }
    if (isMutuallyBlocked(auth.user.id, targetId)) {
      res.status(403).json({
        ok: false,
        error: 'USER_BLOCKED',
        detail: 'Tidak dapat mengirim permintaan pertemanan karena salah satu akun sedang diblokir.',
      });
      return;
    }

    const pairKey = getPairKey(auth.user.id, targetId);
    const existing = friendshipsByPairKey.get(pairKey);
    const now = Date.now();
    const actorName = auth.user.name || auth.user.email.split('@')[0] || 'Pengguna';

    if (existing) {
      if (existing.status === 'accepted') {
        res.json({ ok: true, friendStatus: 'friends' });
        return;
      }
      if (existing.addresseeId === auth.user.id) {
        existing.status = 'accepted';
        existing.updatedAt = now;
        pushNotification(targetId, {
          type: 'friend_accepted',
          actorId: auth.user.id,
          actorName,
          actorPicture: auth.user.picture || '',
          title: `${actorName} menerima permintaan pertemanan Anda`,
          body: 'Sekarang kalian berteman di Lentera Ayat.',
          targetKind: 'profile',
          targetPeerId: auth.user.id,
        });
        res.json({ ok: true, friendStatus: 'friends' });
        return;
      }
      res.json({ ok: true, friendStatus: 'outgoing_pending' });
      return;
    }
    if (target.socialSettings?.allowFriendRequests === false) {
      res.status(403).json({
        ok: false,
        error: 'FRIEND_REQUESTS_DISABLED',
        detail: 'Pengguna ini sedang menonaktifkan permintaan pertemanan baru.',
      });
      return;
    }

    friendshipsByPairKey.set(pairKey, {
      id: `fr_${now}_${crypto.randomBytes(4).toString('hex')}`,
      requesterId: auth.user.id,
      addresseeId: targetId,
      pairKey,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    pushNotification(targetId, {
      type: 'friend_request',
      actorId: auth.user.id,
      actorName,
      actorPicture: auth.user.picture || '',
      title: `${actorName} mengirim permintaan pertemanan`,
      body: 'Ketuk untuk melihat profil atau menerima permintaan.',
      targetKind: 'friends',
      targetPeerId: auth.user.id,
    });

    res.json({ ok: true, friendStatus: 'outgoing_pending' });
  });

  app.post('/api/friends/respond', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const targetId = String(body.userId || '').trim();
    const action = String(body.action || '').trim();
    if (!targetId || targetId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'INVALID_TARGET' });
      return;
    }
    const pairKey = getPairKey(auth.user.id, targetId);
    const existing = friendshipsByPairKey.get(pairKey);
    if (!existing) {
      res.json({ ok: true, friendStatus: 'none' });
      return;
    }
    if (action === 'accept') {
      if (existing.status !== 'pending' || existing.addresseeId !== auth.user.id) {
        res.status(400).json({ ok: false, error: 'INVALID_REQUEST' });
        return;
      }
      if (isMutuallyBlocked(auth.user.id, targetId)) {
        res.status(403).json({ ok: false, error: 'USER_BLOCKED' });
        return;
      }
      existing.status = 'accepted';
      existing.updatedAt = Date.now();
      const actorName = auth.user.name || auth.user.email.split('@')[0] || 'Pengguna';
      pushNotification(targetId, {
        type: 'friend_accepted',
        actorId: auth.user.id,
        actorName,
        actorPicture: auth.user.picture || '',
        title: `${actorName} menerima permintaan pertemanan Anda`,
        body: 'Sekarang kalian berteman di Lentera Ayat.',
        targetKind: 'profile',
        targetPeerId: auth.user.id,
      });
      res.json({ ok: true, friendStatus: 'friends' });
      return;
    }
    if (action === 'decline' || action === 'cancel' || action === 'remove') {
      friendshipsByPairKey.delete(pairKey);
      res.json({ ok: true, friendStatus: 'none' });
      return;
    }
    res.status(400).json({ ok: false, error: 'INVALID_ACTION' });
  });

  app.post('/api/users/report', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const reportedUserId = String(body.userId || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 300);
    if (!reason) {
      res.status(400).json({ ok: false, error: 'EMPTY_REASON' });
      return;
    }
    if (reportedUserId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'CANNOT_REPORT_OWN' });
      return;
    }
    const target = usersById.get(reportedUserId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const existing = Array.from(profileReportsById.values()).find(
      (r) => r.reportedUserId === reportedUserId && r.reporterId === auth.user.id
    );
    const now = Date.now();
    if (existing) {
      existing.reason = reason;
      existing.status = 'open';
      existing.createdAt = now;
      existing.resolvedAt = 0;
      existing.reportedUserName = target.name;
      existing.reportedUserPicture = target.picture;
      res.json({ ok: true, report: existing });
      return;
    }
    const report: StoredProfileReport = {
      id: `prp_${now}_${crypto.randomBytes(4).toString('hex')}`,
      reportedUserId: target.id,
      reportedUserName: target.name,
      reportedUserEmail: target.email,
      reportedUserPicture: target.picture,
      reporterId: auth.user.id,
      reporterName: auth.user.name || auth.user.email.split('@')[0] || 'Pengguna',
      reason,
      status: 'open',
      createdAt: now,
      resolvedAt: 0,
    };
    profileReportsById.set(report.id, report);
    res.json({ ok: true, report });
  });

  // Direct Messages (Inbox)
  app.get('/api/dm/conversations', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    pruneExpiredDirectMessages();
    const me = auth.user.id;
    const convs: Array<{
      peerId: string;
      peerName: string;
      peerPicture: string;
      peerIsAdmin: boolean;
      lastMessage: string;
      lastMessageAt: number;
      lastSenderId: string;
      unreadCount: number;
    }> = [];
    for (const messages of directMessagesByConv.values()) {
      if (messages.length === 0) continue;
      const last = messages[messages.length - 1];
      if (last.senderId !== me && last.recipientId !== me) continue;
      const peerId = last.senderId === me ? last.recipientId : last.senderId;
      const peer = usersById.get(peerId);
      const unreadCount = messages.reduce(
        (acc, m) => acc + (m.recipientId === me && !m.readAt ? 1 : 0),
        0
      );
      convs.push({
        peerId,
        peerName: peer?.name || 'Pengguna',
        peerPicture: peer?.picture || '',
        peerIsAdmin: peer ? isAdminEmail(peer.email) : false,
        lastMessage: last.content,
        lastMessageAt: last.createdAt,
        lastSenderId: last.senderId,
        unreadCount,
      });
    }
    convs.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    const comm = getAppConfig().community;
    res.json({
      ok: true,
      conversations: convs,
      dmEnabled: comm.dmEnabled,
      chatAutoDeleteDefault: comm.chatAutoDelete,
      ...countUnreadForUser(me),
    });
  });

  app.get('/api/dm/messages', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const peerId = String(req.query.peerId || '').trim();
    if (!peerId || peerId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'INVALID_PEER' });
      return;
    }
    const peer = usersById.get(peerId);
    const convId = getConversationId(auth.user.id, peerId);
    pruneExpiredDirectMessages(convId);
    const list = directMessagesByConv.get(convId) || [];
    const now = Date.now();
    let markedRead = false;
    for (const m of list) {
      if (m.recipientId === auth.user.id && !m.readAt) {
        m.readAt = now;
        markedRead = true;
      }
    }
    // Also mark matching dm notifications as read
    const myNotifs = notificationsByUser.get(auth.user.id) || [];
    for (const n of myNotifs) {
      if (n.type === 'dm' && n.targetPeerId === peerId && !n.isRead) {
        n.isRead = true;
        markedRead = true;
      }
    }
    if (markedRead) {
      broadcastUserEvent(auth.user.id, 'unread:updated', countUnreadForUser(auth.user.id));
    }
    const decorated = list.slice(-150).map((m) => {
      const sender = usersById.get(m.senderId);
      return {
        ...m,
        senderName: sender?.name || 'Pengguna',
        senderPicture: sender?.picture || '',
      };
    });
    const comm = getAppConfig().community;
    const convOverride = conversationAutoDeleteByConv.get(convId) || 'default';
    res.json({
      ok: true,
      peer: peer
        ? {
            id: peer.id,
            name: peer.name,
            picture: peer.picture,
            isAdmin: isAdminEmail(peer.email),
          }
        : null,
      messages: decorated,
      dmEnabled: comm.dmEnabled,
      autoDelete: convOverride,
      chatAutoDeleteDefault: comm.chatAutoDelete,
      ...countUnreadForUser(auth.user.id),
    });
  });

  app.post('/api/dm/settings', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const peerId = String(body.peerId || '').trim();
    const rawSetting = String(body.autoDelete || 'default').trim();
    if (!peerId || peerId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'INVALID_PEER' });
      return;
    }
    if (rawSetting !== 'default' && !VALID_CHAT_AUTO_DELETE.has(rawSetting)) {
      res.status(400).json({ ok: false, error: 'INVALID_AUTO_DELETE' });
      return;
    }
    const convId = getConversationId(auth.user.id, peerId);
    if (rawSetting === 'default') conversationAutoDeleteByConv.delete(convId);
    else conversationAutoDeleteByConv.set(convId, rawSetting as ChatAutoDeleteOption);
    const prunedCount = pruneExpiredDirectMessages(convId);
    const comm = getAppConfig().community;
    const effective = getEffectiveChatAutoDelete(convId);
    broadcastUserEvent(peerId, 'dm:settings', { peerId: auth.user.id, autoDelete: rawSetting, effective });
    res.json({
      ok: true,
      autoDelete: rawSetting,
      effective,
      chatAutoDeleteDefault: comm.chatAutoDelete,
      prunedCount,
    });
  });

  app.post('/api/admin/dm/clear-all', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    let deletedCount = 0;
    for (const list of directMessagesByConv.values()) {
      deletedCount += list.length;
    }
    directMessagesByConv.clear();
    // Clear unread DM notifications so badges reset to zero
    for (const [uid, notifs] of notificationsByUser.entries()) {
      const next = notifs.filter((n) => n.type !== 'dm');
      if (next.length !== notifs.length) {
        notificationsByUser.set(uid, next);
      }
      broadcastUserEvent(uid, 'dm:cleared', { ...countUnreadForUser(uid) });
      broadcastUserEvent(uid, 'unread:updated', countUnreadForUser(uid));
    }
    res.json({ ok: true, deletedCount });
  });

  app.post('/api/dm/messages', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const admin = isAdminEmail(auth.user.email);
    const community = getAppConfig().community;
    if (!community.dmEnabled && !admin) {
      res.status(403).json({
        ok: false,
        error: 'DM_LOCKED',
        detail: 'Fitur pesan langsung sedang dinonaktifkan sementara oleh Admin.',
      });
      return;
    }
    const mod = userModerationById.get(auth.user.id);
    if (!admin && mod && mod.dmBanUntil > Date.now()) {
      res.status(403).json({
        ok: false,
        error: 'DM_BANNED',
        banUntil: mod.dmBanUntil,
        detail: mod.banReason || 'Akun Anda sedang dibatasi untuk mengirim pesan langsung.',
      });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const recipientId = String(body.recipientId || '').trim();
    const content = String(body.content || '').trim().slice(0, 1500);
    if (!recipientId || recipientId === auth.user.id) {
      res.status(400).json({ ok: false, error: 'INVALID_PEER' });
      return;
    }
    if (!content) {
      res.status(400).json({ ok: false, error: 'EMPTY_MESSAGE' });
      return;
    }
    const recipient = usersById.get(recipientId);
    if (!recipient) {
      res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      return;
    }
    if (isMutuallyBlocked(auth.user.id, recipientId)) {
      res.status(403).json({
        ok: false,
        error: 'USER_BLOCKED',
        detail: 'Tidak dapat mengirim pesan karena salah satu akun sedang diblokir.',
      });
      return;
    }
    const convId = getConversationId(auth.user.id, recipientId);
    pruneExpiredDirectMessages(convId);
    const msg: StoredDirectMessage = {
      id: `dm_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      conversationId: convId,
      senderId: auth.user.id,
      recipientId,
      content,
      createdAt: Date.now(),
      readAt: 0,
    };
    const list = directMessagesByConv.get(convId) || [];
    list.push(msg);
    if (list.length > 500) list.splice(0, list.length - 500);
    directMessagesByConv.set(convId, list);

    const senderName = auth.user.name || auth.user.email.split('@')[0] || 'Pengguna';
    const senderPicture = auth.user.picture || '';
    const decorated = { ...msg, senderName, senderPicture };

    broadcastUserEvent(recipientId, 'dm:new', {
      message: decorated,
      peerId: auth.user.id,
      ...countUnreadForUser(recipientId),
    });
    broadcastUserEvent(auth.user.id, 'dm:new', {
      message: decorated,
      peerId: recipientId,
      ...countUnreadForUser(auth.user.id),
    });

    pushNotification(recipientId, {
      type: 'dm',
      actorId: auth.user.id,
      actorName: senderName,
      actorPicture: senderPicture,
      title: `Pesan baru dari ${senderName}`,
      body: content.slice(0, 140),
      targetKind: 'dm',
      targetPeerId: auth.user.id,
    });

    res.json({ ok: true, message: decorated });
  });

  // Notifications
  app.get('/api/notifications', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const rawList = (notificationsByUser.get(auth.user.id) || []).slice(0, 60);
    const adminViewer = isAdminEmail(auth.user.email);
    const list = adminViewer
      ? rawList.map((n) => {
          if (n.type === 'admin_request' && n.targetItemId) {
            const sub = submissionsById.get(n.targetItemId);
            return { ...n, submissionStatus: sub ? sub.status : 'deleted' };
          }
          return n;
        })
      : rawList;
    res.json({
      ok: true,
      notifications: list,
      ...countUnreadForUser(auth.user.id),
    });
  });

  app.post('/api/notifications/read', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const list = notificationsByUser.get(auth.user.id) || [];
    for (const n of list) {
      if (!id || id === 'all' || n.id === id) n.isRead = true;
    }
    const counts = countUnreadForUser(auth.user.id);
    broadcastUserEvent(auth.user.id, 'unread:updated', counts);
    res.json({ ok: true, ...counts });
  });

  // Admin: Rename user, moderate/ban user, and resolve profile reports
  app.post('/api/admin/users/rename', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const userId = String(body.userId || '').trim();
    const user = usersById.get(userId);
    if (!user) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const now = Date.now();
    if (body.name !== undefined) {
      const nextName = sanitizeDisplayName(body.name);
      if (nextName.length < 2) {
        res.status(400).json({ ok: false, error: 'INVALID_NAME' });
        return;
      }
      const logs = userNameChangesById.get(userId) || [];
      logs.push({ oldName: user.name, newName: nextName, changedBy: 'admin', createdAt: now });
      userNameChangesById.set(userId, logs);
      user.name = nextName;
      user.nameCustomized = true;
      user.updatedAt = now;
    }
    if (body.resetPicture === true) {
      user.picture = '';
      user.pictureCustomized = true;
      user.updatedAt = now;
    }
    usersById.set(userId, user);
    propagateUserIdentity(userId, user.name, user.picture);
    pushNotification(userId, {
      type: 'moderation',
      actorId: auth.user.id,
      actorName: 'Admin',
      actorPicture: '',
      title: 'Profil Anda diperbarui oleh Admin',
      body: `Nama pengguna Anda saat ini adalah "${user.name}".`,
      targetKind: 'settings',
    });
    res.json({ ok: true, user: { id: user.id, name: user.name, picture: user.picture } });
  });

  app.post('/api/admin/users/moderate', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const userId = String(body.userId || '').trim();
    const user = usersById.get(userId);
    if (!user) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const target = String(body.target || 'both'); // 'comment' | 'dm' | 'both'
    const durationKey = String(body.duration || 'unblock'); // 'unblock' | '1h' | '1d' | '7d' | '30d' | 'permanent'
    const reason = String(body.reason || '').trim().slice(0, 240);
    const now = Date.now();
    let until = 0;
    let label = 'dibuka';
    if (durationKey === '1h') {
      until = now + 60 * 60 * 1000;
      label = '1 jam';
    } else if (durationKey === '1d') {
      until = now + 24 * 60 * 60 * 1000;
      label = '1 hari';
    } else if (durationKey === '7d') {
      until = now + 7 * 24 * 60 * 60 * 1000;
      label = '7 hari';
    } else if (durationKey === '30d') {
      until = now + 30 * 24 * 60 * 60 * 1000;
      label = '30 hari';
    } else if (durationKey === 'permanent') {
      until = PERMANENT_BAN_TS;
      label = 'permanen';
    }
    const current = userModerationById.get(userId) || {
      commentBanUntil: 0,
      dmBanUntil: 0,
      banReason: '',
      updatedAt: now,
    };
    if (target === 'comment' || target === 'both') current.commentBanUntil = until;
    if (target === 'dm' || target === 'both') current.dmBanUntil = until;
    current.banReason = until > 0 ? reason : current.commentBanUntil > 0 || current.dmBanUntil > 0 ? current.banReason : '';
    current.updatedAt = now;
    userModerationById.set(userId, current);

    const scopeLabel =
      target === 'comment' ? 'komentar' : target === 'dm' ? 'pesan langsung (inbox)' : 'komentar & pesan langsung';
    pushNotification(userId, {
      type: 'moderation',
      actorId: auth.user.id,
      actorName: 'Admin',
      actorPicture: '',
      title: until > 0 ? `Pembatasan ${scopeLabel} (${label})` : `Pembatasan ${scopeLabel} dicabut`,
      body: until > 0 ? (reason || `Akun Anda dibatasi sementara pada ${scopeLabel}.`) : 'Akses Anda telah dipulihkan oleh Admin.',
      targetKind: 'settings',
    });

    res.json({
      ok: true,
      moderation: {
        userId,
        commentBanUntil: current.commentBanUntil,
        dmBanUntil: current.dmBanUntil,
        banReason: current.banReason,
      },
    });
  });

  app.get('/api/admin/profile-reports', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    res.json({ ok: true, reports: listSortedProfileReports() });
  });

  app.post('/api/admin/profile-reports/resolve', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const reportId = String(body.reportId || '').trim();
    const action = String(body.action || '').trim();
    const report = profileReportsById.get(reportId);
    if (!report) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    const now = Date.now();
    if (action === 'dismiss') {
      report.status = 'dismissed';
      report.resolvedAt = now;
    } else if (action === 'resolve') {
      report.status = 'resolved';
      report.resolvedAt = now;
    } else {
      res.status(400).json({ ok: false, error: 'INVALID_ACTION' });
      return;
    }
    res.json({ ok: true, reports: listSortedProfileReports() });
  });

  app.get('/api/admin/overview', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }

    const levelingCfg = sanitizeLevelingConfig(appSettings.get('leveling'));
    const users = Array.from(usersById.values())
      .map((u) => {
        const p = progressByUserId.get(u.id);
        const mod = userModerationById.get(u.id);
        const xp = extractXpFromPrefs(p?.prefs);
        return {
          id: u.id,
          email: u.email,
          name: u.name,
          picture: u.picture,
          createdAt: u.createdAt,
          lastActiveAt: p?.updatedAt || u.updatedAt,
          bookmarkCount: Array.isArray(p?.bookmarks) ? p.bookmarks.length : 0,
          totalDzikir: Number(p?.tasbih?.lifetimeTotal || 0),
          murotalSeconds: Number(p?.murotalSeconds || 0),
          xp,
          level: computeLevelFromXp(xp, levelingCfg),
          commentBanUntil: mod?.commentBanUntil || 0,
          dmBanUntil: mod?.dmBanUntil || 0,
          banReason: mod?.banReason || '',
        };
      })
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
      .slice(0, 200);

    res.json({
      ok: true,
      globalStats: getGlobalStats(),
      totalCustomDzikir: countAllCustomDzikir(),
      users,
      submissions: listSortedSubmissions(),
      commentReports: listSortedCommentReports(),
      profileReports: listSortedProfileReports(),
      ...getAppConfig(),
      qr: toAdminQrConfig(appSettings.get('qr')),
    });
  });

  app.post('/api/admin/settings', (req: Request, res: Response) => {
    const auth = requireSession(req);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'TOKEN_EXPIRED' });
      return;
    }
    if (!isAdminEmail(auth.user.email)) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    let updated = false;
    let changelogExplicitlySaved = false;
    const autoNotes: Array<{ title: string; desc: string }> = [];

    if (body.announcement && typeof body.announcement === 'object') {
      const raw = body.announcement as Record<string, unknown>;
      const cleanAnn: AppAnnouncement = {
        enabled: Boolean(raw.enabled),
        title: String(raw.title || '').trim().slice(0, 140),
        message: String(raw.message || '').trim().slice(0, 280),
      };
      if (cleanAnn.enabled && !cleanAnn.title) {
        res.status(400).json({ ok: false, error: 'INVALID_ANNOUNCEMENT' });
        return;
      }
      appSettings.set('announcement', cleanAnn);
      updated = true;
      autoNotes.push({
        title: 'Pengumuman Beranda Diperbarui',
        desc: cleanAnn.enabled
          ? `Banner aktif: ${cleanAnn.title}`
          : 'Banner pengumuman beranda dinonaktifkan.',
      });
    }

    if (body.changelog && typeof body.changelog === 'object') {
      appSettings.set('changelog', sanitizeChangelog(body.changelog));
      updated = true;
      changelogExplicitlySaved = true;
    }

    if (Array.isArray(body.doaList)) {
      const cleanDoa = sanitizeDoaList(body.doaList);
      appSettings.set('doaList', cleanDoa);
      updated = true;
      autoNotes.push({
        title: 'Daftar Doa & Dzikir Diperbarui',
        desc: `Tersedia ${cleanDoa.length} doa pilihan pada menu Dzikir & Doa.`,
      });
    }

    if (body.support && typeof body.support === 'object') {
      const cleanSupport = sanitizeSupportConfig(body.support);
      appSettings.set('support', cleanSupport);
      updated = true;
      autoNotes.push({
        title: 'Informasi Support & Donasi Diperbarui',
        desc: cleanSupport.donationEnabled
          ? 'Teks dukungan dan kotak donasi telah diperbarui.'
          : 'Teks informasi dukungan LenteraAyat telah diperbarui.',
      });
    }

    if (body.memorial && typeof body.memorial === 'object') {
      appSettings.set('memorial', sanitizeMemorialConfig(body.memorial));
      updated = true;
      autoNotes.push({
        title: 'Halaman Dedikasi & Sampul Diperbarui',
        desc: 'Teks dedikasi amal jariyah atau durasi tampilan sampul telah diperbarui.',
      });
    }

    if (Array.isArray(body.menuOrder)) {
      const cleanMenu = sanitizeMenuOrder(body.menuOrder);
      appSettings.set('menuOrder', cleanMenu);
      updated = true;
      const visibleCount = cleanMenu.filter((m) => m.enabled).length;
      autoNotes.push({
        title: 'Susunan Menu Ibadah & Belajar Diperbarui',
        desc: `Urutan dan label ${visibleCount} menu aktif telah disesuaikan.`,
      });
    }

    if (body.seo && typeof body.seo === 'object') {
      appSettings.set('seo', sanitizeSeoConfig(body.seo));
      updated = true;
      autoNotes.push({
        title: 'Pengaturan SEO & Metadata Diperbarui',
        desc: 'Judul, deskripsi meta, atau konfigurasi situs telah diperbarui.',
      });
    }

    if (body.community && typeof body.community === 'object') {
      const cleanComm = sanitizeCommunityConfig(body.community);
      appSettings.set('community', cleanComm);
      pruneExpiredDirectMessages();
      updated = true;
      autoNotes.push({
        title: 'Pengaturan Komunitas & Moderasi Diperbarui',
        desc: `Komentar: ${cleanComm.commentsEnabled ? 'Aktif' : 'Dikunci'} · Chat Langsung: ${cleanComm.dmEnabled ? 'Aktif' : 'Dikunci'} · Hapus otomatis chat: ${cleanComm.chatAutoDelete}.`,
      });
    }

    if (body.leveling && typeof body.leveling === 'object') {
      const cleanLvl = sanitizeLevelingConfig(body.leveling);
      appSettings.set('leveling', cleanLvl);
      updated = true;
      autoNotes.push({
        title: 'Pengaturan Quest & Level Diperbarui',
        desc: `Status: ${cleanLvl.enabled ? 'Aktif' : 'Nonaktif'} · Level Maksimal: ${cleanLvl.maxLevel} · XP Dasar: ${cleanLvl.baseXp}.`,
      });
    }

    if (body.publisher && typeof body.publisher === 'object') {
      const cleanPub = sanitizePublisherConfig({
        ...body.publisher,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
      appSettings.set('publisher', cleanPub);
      updated = true;
      autoNotes.push({
        title: 'Halaman & Kontak Resmi Diperbarui',
        desc: `Identitas situs, banner support, footer, atau konten halaman edukasi/kebijakan telah disesuaikan.`,
      });
    }

    if (body.qr && typeof body.qr === 'object') {
      const prevQr = sanitizeQrStoredConfig(appSettings.get('qr'), DEFAULT_QR_CONFIG);
      const cleanQr = sanitizeQrStoredConfig(body.qr, prevQr);
      appSettings.set('qr', cleanQr);
      updated = true;
      autoNotes.push({
        title: 'Pengaturan QR Code Kartu Bagikan Diperbarui',
        desc: `Status QR: ${cleanQr.enabled ? 'Aktif' : 'Nonaktif'} · Logo tengah: ${cleanQr.showLogo ? 'Aktif' : 'Nonaktif'}.`,
      });
    }

    if (!updated) {
      res.status(400).json({ ok: false, error: 'NOTHING_TO_UPDATE' });
      return;
    }

    if (!changelogExplicitlySaved && autoNotes.length > 0) {
      recordAutoChangelogEntries(autoNotes);
    }

    res.json({ ok: true, ...getAppConfig(), qr: toAdminQrConfig(appSettings.get('qr')) });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'NOT_FOUND' });
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    const seo = getAppConfig().seo;
    const base = (seo.canonicalUrl || `${req.protocol}://${req.get('host') || 'localhost'}`).replace(/\/+$/, '');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const seo = getAppConfig().seo;
    const base = (seo.canonicalUrl || `${req.protocol}://${req.get('host') || 'localhost'}`).replace(/\/+$/, '');
    const escapedBase = escapeHtmlAttr(`${base}/`);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${escapedBase}</loc>\n` +
        `    <changefreq>daily</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

  app.get('/ads.txt', (_req: Request, res: Response) => {
    const seo = getAppConfig().seo;
    const custom = sanitizeAdsTxtContent(seo.adsTxtContent);
    const hasValidAdsense = Boolean(seo.adsenseEnabled && ADSENSE_ID_RE.test(seo.adsenseClientId));
    const pubId = hasValidAdsense ? seo.adsenseClientId.replace(/^ca-/i, '') : '';

    const lines: string[] = [];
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
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(`${lines.join('\n')}\n`);
  });

  app.get(/^\/(google[a-zA-Z0-9_-]{4,64}\.html)$/, (req: Request, res: Response, next) => {
    const requestedFile = (req.params[0] || '').toLowerCase();
    const configuredFile = (getAppConfig().seo.googleHtmlVerificationFile || '').toLowerCase();
    if (configuredFile && requestedFile === configuredFile) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`google-site-verification: ${configuredFile}`);
      return;
    }
    next();
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      try {
        const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
        const injected = injectSeoIntoHtml(rawHtml, getAppConfig().seo);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(injected);
      } catch {
        res.sendFile(indexHtmlPath);
      }
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`[Lentera Ayat] Server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Lentera Ayat] Failed to start server:', err);
  process.exit(1);
});
