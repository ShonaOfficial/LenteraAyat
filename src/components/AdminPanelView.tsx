import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  BookOpenText,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  GripVertical,
  Heart,
  ImageUp,
  LayoutList,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_CHANGELOG,
  DEFAULT_MENU_BADGES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_MENU_ORDER,
  DEFAULT_SEO_CONFIG,
  DEFAULT_SUPPORT_CONFIG,
  MEMORIAL_INFO,
} from '../data/constants';
import type {
  AdminOverviewData,
  AppAnnouncement,
  AppChangelog,
  AppConfig,
  AppDoaItem,
  AppMemorialConfig,
  AppMenuItemConfig,
  AppSeoConfig,
  AppSupportConfig,
  CloudAuth,
  MenuBadge,
} from '../types';
import { fetchAdminOverview, saveAdminSettings } from '../utils/cloudSync';
import { formatDurationCompact } from '../utils/helpers';
import {
  ADSENSE_ID_RE,
  GOOGLE_HTML_FILE_RE,
  buildAdsTxtContent,
  extractAdsenseClientId,
  extractGoogleVerification,
  extractMetaVerificationCode,
  extractPubIdFromAdsTxt,
} from '../utils/seo';

interface AdminPanelViewProps {
  cloudAuth: CloudAuth;
  isAdmin: boolean;
  onConfigUpdated: (config: AppConfig) => void;
  onBack: () => void;
  onOpenAccount: () => void;
  onToast: (msg: string) => void;
}

type AdminSection =
  | 'overview'
  | 'menu'
  | 'announcement'
  | 'doa'
  | 'support'
  | 'memorial'
  | 'seo'
  | 'changelog';

const MENU_LABEL_MAP = new Map<string, { label: string; subtitle: string }>(
  DEFAULT_MENU_ITEMS.map((item) => [item.id, { label: item.label, subtitle: item.subtitle }])
);

function normalizeBadge(raw: unknown, id: string): MenuBadge {
  if (raw === 'none' || raw === 'new' || raw === 'coming_soon') return raw;
  return DEFAULT_MENU_BADGES[id] || 'none';
}

function normalizeMenuOrder(raw?: AppMenuItemConfig[]): AppMenuItemConfig[] {
  const seen = new Set<string>();
  const out: AppMenuItemConfig[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!MENU_LABEL_MAP.has(entry.id) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push({
        id: entry.id,
        enabled: entry.enabled !== false,
        badge: normalizeBadge(entry.badge, entry.id),
      });
    }
  }
  for (const def of DEFAULT_MENU_ORDER) {
    if (!seen.has(def.id)) {
      out.push({
        id: def.id,
        enabled: true,
        badge: DEFAULT_MENU_BADGES[def.id] || 'none',
      });
    }
  }
  return out;
}

const DEFAULT_MEMORIAL_STATE: AppMemorialConfig = {
  badge: MEMORIAL_INFO.badge,
  arabicFull: MEMORIAL_INFO.arabicFull,
  heading: MEMORIAL_INFO.heading,
  name: MEMORIAL_INFO.name,
  birth: MEMORIAL_INFO.birth,
  death: MEMORIAL_INFO.death,
  prayer: MEMORIAL_INFO.prayer,
  fatihah: MEMORIAL_INFO.fatihah,
  loaderSeconds: MEMORIAL_INFO.loaderSeconds,
};

function formatDateShort(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function AdminPanelView({
  cloudAuth,
  isAdmin,
  onConfigUpdated,
  onBack,
  onOpenAccount,
  onToast,
}: AdminPanelViewProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [userQuery, setUserQuery] = useState('');

  // Editable Announcement state
  const [announcement, setAnnouncement] = useState<AppAnnouncement>({
    enabled: true,
    title: '',
    message: '',
  });

  // Editable Changelog state
  const [changelog, setChangelog] = useState<AppChangelog>({
    ...DEFAULT_CHANGELOG,
    items: DEFAULT_CHANGELOG.items.map((item) => ({ ...item })),
  });
  const [newLogTitle, setNewLogTitle] = useState('');
  const [newLogDesc, setNewLogDesc] = useState('');
  const [newLogDate, setNewLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [editingLogIdx, setEditingLogIdx] = useState<number | null>(null);
  const [editLogTitle, setEditLogTitle] = useState('');
  const [editLogDesc, setEditLogDesc] = useState('');
  const [editLogDate, setEditLogDate] = useState('');

  // Editable Doa List state
  const [doaList, setDoaList] = useState<AppDoaItem[]>([]);
  const [newDoaTitle, setNewDoaTitle] = useState('');
  const [newDoaCategory, setNewDoaCategory] = useState('Doa Harian');
  const [newDoaTarget, setNewDoaTarget] = useState(33);
  const [newDoaArab, setNewDoaArab] = useState('');
  const [newDoaLatin, setNewDoaLatin] = useState('');
  const [newDoaArti, setNewDoaArti] = useState('');

  // Editable Support & Donation Box state
  const [support, setSupport] = useState<AppSupportConfig>({ ...DEFAULT_SUPPORT_CONFIG });

  // Editable Memorial state
  const [memorial, setMemorial] = useState<AppMemorialConfig>({ ...DEFAULT_MEMORIAL_STATE });

  // Editable SEO & Google AdSense state
  const [seo, setSeo] = useState<AppSeoConfig>({ ...DEFAULT_SEO_CONFIG });
  const [seoExtractNote, setSeoExtractNote] = useState<{
    google?: string;
    bing?: string;
    yandex?: string;
    adsense?: string;
    adsTxt?: string;
  }>({});

  // Editable Menu Order state
  const [menuOrder, setMenuOrder] = useState<AppMenuItemConfig[]>(() =>
    normalizeMenuOrder(DEFAULT_MENU_ORDER)
  );
  const [dragMenuIdx, setDragMenuIdx] = useState<number | null>(null);
  const [qrisUploading, setQrisUploading] = useState(false);
  const qrisFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = useCallback(async () => {
    if (!cloudAuth.token || !isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchAdminOverview(cloudAuth.token);
      setData(res);
      setAnnouncement(res.announcement);
      setChangelog({
        ...res.changelog,
        autoTrack: res.changelog.autoTrack !== false,
        items: Array.isArray(res.changelog.items) ? res.changelog.items : [],
      });
      setEditingLogIdx(null);
      setDoaList(Array.isArray(res.doaList) ? res.doaList : []);
      if (res.support) setSupport({ ...DEFAULT_SUPPORT_CONFIG, ...res.support });
      if (res.memorial) setMemorial({ ...DEFAULT_MEMORIAL_STATE, ...res.memorial });
      if (res.seo) setSeo({ ...DEFAULT_SEO_CONFIG, ...res.seo });
      setMenuOrder(normalizeMenuOrder(res.menuOrder));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'FORBIDDEN') {
        setErrorMsg('Akun ini tidak memiliki izin akses Admin.');
      } else if (msg === 'TOKEN_EXPIRED') {
        setErrorMsg('Sesi login telah berakhir. Silakan masuk ulang melalui menu Pengaturan.');
      } else {
        setErrorMsg('Data admin belum dapat dimuat dari server. Periksa koneksi lalu coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  }, [cloudAuth.token, isAdmin]);

  useEffect(() => {
    if (cloudAuth.token && isAdmin) {
      loadOverview();
    }
  }, [cloudAuth.token, isAdmin, loadOverview]);

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = userQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [data?.users, userQuery]);

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    if (announcement.enabled && !announcement.title.trim()) {
      onToast('Judul pengumuman wajib diisi jika banner aktif');
      return;
    }
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { announcement });
      setAnnouncement(updated.announcement);
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Pengumuman beranda berhasil diperbarui');
    } catch {
      onToast('Gagal menyimpan pengumuman ke server');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDoaItem = () => {
    const t = newDoaTitle.trim();
    if (!t) {
      onToast('Judul doa wajib diisi');
      return;
    }
    const newItem: AppDoaItem = {
      id: `admin_doa_${Date.now()}`,
      title: t,
      category: newDoaCategory.trim() || 'Doa Harian',
      arab: newDoaArab.trim(),
      latin: newDoaLatin.trim(),
      arti: newDoaArti.trim(),
      target: Math.max(1, Math.min(10000, Number(newDoaTarget) || 33)),
      createdAt: Date.now(),
    };
    setDoaList((prev) => [newItem, ...prev].slice(0, 100));
    setNewDoaTitle('');
    setNewDoaArab('');
    setNewDoaLatin('');
    setNewDoaArti('');
    setNewDoaTarget(33);
    onToast('Doa ditambahkan ke daftar — klik Simpan Daftar Doa untuk menerbitkan');
  };

  const handleSaveDoaList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { doaList });
      setDoaList(updated.doaList);
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Daftar doa berhasil diterbitkan untuk seluruh pengguna');
    } catch {
      onToast('Gagal menyimpan daftar doa ke server');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { support });
      setSupport({ ...DEFAULT_SUPPORT_CONFIG, ...updated.support });
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Pengaturan Support & Kotak Donasi berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan pengaturan Support & Donasi');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveMenuItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= menuOrder.length || fromIdx === toIdx) return;
    setMenuOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleSaveMenuOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { menuOrder });
      setMenuOrder(normalizeMenuOrder(updated.menuOrder));
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Urutan & label menu berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan pengaturan menu ke server');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMemorial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { memorial });
      setMemorial({ ...DEFAULT_MEMORIAL_STATE, ...updated.memorial });
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Dedikasi Ayah & durasi loader berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan dedikasi & amal jariyah');
    } finally {
      setSaving(false);
    }
  };

  const handleGoogleVerificationInput = (raw: string) => {
    const parsed = extractGoogleVerification(raw);
    if (parsed.extractedFrom === 'html_content' || parsed.extractedFrom === 'html_file') {
      setSeo((p) => ({
        ...p,
        googleHtmlVerificationFile: parsed.htmlFile,
      }));
      setSeoExtractNote((p) => ({
        ...p,
        google: `File verifikasi HTML otomatis terdeteksi: /${parsed.htmlFile}`,
      }));
      return;
    }
    setSeo((p) => ({ ...p, googleSiteVerification: parsed.code }));
    if (parsed.extractedFrom === 'meta') {
      setSeoExtractNote((p) => ({
        ...p,
        google: 'Kode verifikasi otomatis diekstrak dari tag <meta>.',
      }));
    } else if (parsed.extractedFrom === 'dns') {
      setSeoExtractNote((p) => ({
        ...p,
        google: 'Kode verifikasi otomatis diekstrak dari format DNS TXT.',
      }));
    } else {
      setSeoExtractNote((p) => ({ ...p, google: undefined }));
    }
  };

  const handleBingVerificationInput = (raw: string) => {
    const parsed = extractMetaVerificationCode(raw);
    setSeo((p) => ({ ...p, bingSiteVerification: parsed.code }));
    setSeoExtractNote((p) => ({
      ...p,
      bing: parsed.extracted ? 'Kode otomatis diekstrak dari tag <meta>.' : undefined,
    }));
  };

  const handleYandexVerificationInput = (raw: string) => {
    const parsed = extractMetaVerificationCode(raw);
    setSeo((p) => ({ ...p, yandexVerification: parsed.code }));
    setSeoExtractNote((p) => ({
      ...p,
      yandex: parsed.extracted ? 'Kode otomatis diekstrak dari tag <meta>.' : undefined,
    }));
  };

  const handleAdsenseIdInput = (raw: string) => {
    const parsed = extractAdsenseClientId(raw);
    setSeo((p) => ({ ...p, adsenseClientId: parsed.clientId }));
    setSeoExtractNote((p) => ({
      ...p,
      adsense: parsed.extracted
        ? `Publisher ID otomatis diekstrak: ${parsed.clientId}`
        : undefined,
    }));
  };

  const handleAdsTxtInput = (raw: string) => {
    const detectedCaPub = extractPubIdFromAdsTxt(raw);
    if (detectedCaPub && !seo.adsenseClientId.trim()) {
      setSeo((p) => ({
        ...p,
        adsTxtContent: raw,
        adsenseClientId: detectedCaPub,
      }));
      setSeoExtractNote((p) => ({
        ...p,
        adsTxt: `Publisher ID otomatis terdeteksi dari ads.txt: ${detectedCaPub}`,
      }));
      return;
    }
    setSeo((p) => ({ ...p, adsTxtContent: raw }));
    setSeoExtractNote((p) => ({ ...p, adsTxt: undefined }));
  };

  const handleAutofillAdsTxt = () => {
    const extracted = extractAdsenseClientId(seo.adsenseClientId).clientId;
    if (!ADSENSE_ID_RE.test(extracted)) {
      onToast('Isi Publisher ID AdSense (ca-pub-...) terlebih dahulu');
      return;
    }
    const pubId = extracted.replace(/^ca-/i, '');
    const adsLine = `google.com, ${pubId}, DIRECT, f08c47fec0942fa0`;
    setSeo((p) => {
      const current = (p.adsTxtContent || '').trim();
      if (new RegExp(`\\b${pubId}\\b`, 'i').test(current)) {
        return { ...p, adsenseClientId: extracted };
      }
      return {
        ...p,
        adsenseClientId: extracted,
        adsTxtContent: current ? `${current}\n${adsLine}` : adsLine,
      };
    });
    onToast('Baris Google AdSense ditambahkan ke ads.txt');
  };

  const effectiveAdsTxt = useMemo(
    () =>
      buildAdsTxtContent({
        adsenseEnabled: seo.adsenseEnabled,
        adsenseClientId: seo.adsenseClientId,
        adsTxtContent: seo.adsTxtContent,
      }),
    [seo.adsenseEnabled, seo.adsenseClientId, seo.adsTxtContent]
  );

  const handleCopyAdsTxt = async () => {
    try {
      await navigator.clipboard.writeText(effectiveAdsTxt);
      onToast('Isi ads.txt berhasil disalin');
    } catch {
      onToast('Gagal menyalin isi ads.txt');
    }
  };

  const handleDownloadAdsTxt = () => {
    const blob = new Blob([effectiveAdsTxt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ads.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('File ads.txt berhasil diunduh');
  };

  const handleSaveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    const trimmedAdId = extractAdsenseClientId(seo.adsenseClientId).clientId.trim();
    const cleanGoogle = extractGoogleVerification(seo.googleSiteVerification);
    const cleanHtmlFile =
      extractGoogleVerification(seo.googleHtmlVerificationFile || '').htmlFile ||
      cleanGoogle.htmlFile;
    const cleanBing = extractMetaVerificationCode(seo.bingSiteVerification).code;
    const cleanYandex = extractMetaVerificationCode(seo.yandexVerification).code;

    if (seo.adsenseEnabled && !ADSENSE_ID_RE.test(trimmedAdId)) {
      onToast('Format Publisher ID AdSense harus seperti ca-pub-1234567890123456');
      return;
    }
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, {
        seo: {
          ...seo,
          googleSiteVerification: cleanGoogle.code,
          googleHtmlVerificationFile: cleanHtmlFile,
          bingSiteVerification: cleanBing,
          yandexVerification: cleanYandex,
          adsenseClientId: trimmedAdId,
          adsTxtContent: (seo.adsTxtContent || '').trim(),
        },
      });
      setSeo({ ...DEFAULT_SEO_CONFIG, ...updated.seo });
      setSeoExtractNote({});
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Meta SEO, ads.txt & Google AdSense berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan pengaturan SEO & AdSense');
    } finally {
      setSaving(false);
    }
  };

  const handleAddChangelogItem = () => {
    const t = newLogTitle.trim();
    if (!t) {
      onToast('Isi judul catatan pembaruan terlebih dahulu');
      return;
    }
    setChangelog((prev) => ({
      ...prev,
      items: [
        {
          title: t,
          desc: newLogDesc.trim(),
          date: newLogDate.trim() || new Date().toISOString().slice(0, 10),
          source: 'manual' as const,
        },
        ...prev.items,
      ].slice(0, 30),
    }));
    setNewLogTitle('');
    setNewLogDesc('');
  };

  const handleLoadAutoChangelog = () => {
    setChangelog((prev) => {
      const existingTitles = new Set(prev.items.map((it) => it.title.trim().toLowerCase()));
      const additions = DEFAULT_CHANGELOG.items
        .filter((it) => !existingTitles.has(it.title.trim().toLowerCase()))
        .map((it) => ({ ...it }));
      if (additions.length === 0) {
        onToast('Semua pembaruan otomatis sudah ada dalam daftar');
        return prev;
      }
      onToast(`${additions.length} pembaruan otomatis dimuat — klik Simpan Apa yang Baru untuk menerbitkan`);
      return {
        ...prev,
        version: !prev.version || prev.version === '1.0.0' ? DEFAULT_CHANGELOG.version : prev.version,
        items: [...additions, ...prev.items].slice(0, 30),
      };
    });
  };

  const handleStartEditLog = (idx: number) => {
    const item = changelog.items[idx];
    if (!item) return;
    setEditingLogIdx(idx);
    setEditLogTitle(item.title);
    setEditLogDesc(item.desc || '');
    setEditLogDate(item.date || new Date().toISOString().slice(0, 10));
  };

  const handleApplyEditLog = () => {
    if (editingLogIdx === null) return;
    const t = editLogTitle.trim();
    if (!t) {
      onToast('Judul catatan tidak boleh kosong');
      return;
    }
    setChangelog((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === editingLogIdx
          ? {
              ...item,
              title: t,
              desc: editLogDesc.trim(),
              date: editLogDate.trim() || undefined,
            }
          : item
      ),
    }));
    setEditingLogIdx(null);
    onToast('Perubahan diterapkan — klik Simpan Apa yang Baru untuk menyimpan ke server');
  };

  const handleMoveLogItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= changelog.items.length || fromIdx === toIdx) return;
    setEditingLogIdx(null);
    setChangelog((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, items: next };
    });
  };

  const handleSaveChangelog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
    if (editingLogIdx !== null) {
      onToast('Selesaikan atau batalkan edit catatan terlebih dahulu');
      return;
    }
    setSaving(true);
    try {
      const updated = await saveAdminSettings(cloudAuth.token, { changelog });
      setChangelog(updated.changelog);
      onConfigUpdated(updated);
      onToast('Catatan Apa yang Baru berhasil disimpan');
    } catch {
      onToast('Gagal menyimpan catatan pembaruan');
    } finally {
      setSaving(false);
    }
  };

  if (!cloudAuth.user || !isAdmin) {
    return (
      <div className="h-full overflow-y-auto flex items-center justify-center p-5">
        <div
          className="max-w-[460px] w-full rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-7 text-center space-y-4"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="w-14 h-14 rounded-2xl bg-emeraldDeep text-goldLight flex items-center justify-center mx-auto shadow-sm">
            <Shield className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-[var(--primary-ink)]">
              Akses Terbatas
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
              Halaman Admin Panel hanya dapat diakses menggunakan akun Google pengelola yang terdaftar.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenAccount}
              className="rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer transition"
            >
              {cloudAuth.user ? 'Buka Pengaturan Akun' : 'Login Akun Admin'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2.5 text-xs font-bold text-[var(--ink)] cursor-pointer hover:border-emeraldDeep transition"
            >
              Kembali
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1040px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-emeraldDeep cursor-pointer shrink-0"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)] truncate">
                  Admin Panel
                </h1>
                <span className="rounded-lg bg-emeraldDeep text-goldLight text-[10px] font-extrabold px-2 py-0.5 uppercase tracking-wider shrink-0">
                  Pengelola
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] truncate">
                Kelola doa harian, support &amp; kotak donasi, dedikasi ayah, pengumuman, dan pembaruan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'overview' as AdminSection, label: 'Ringkasan & Pengguna', Icon: Users },
            { id: 'menu' as AdminSection, label: 'Menu & Label', Icon: LayoutList },
            { id: 'doa' as AdminSection, label: 'Doa & Dzikir', Icon: BookOpenText },
            { id: 'support' as AdminSection, label: 'Support & Donasi', Icon: Wallet },
            { id: 'memorial' as AdminSection, label: 'Dedikasi Ayah', Icon: Heart },
            { id: 'seo' as AdminSection, label: 'SEO & AdSense', Icon: Globe },
            { id: 'announcement' as AdminSection, label: 'Pengumuman', Icon: Megaphone },
            { id: 'changelog' as AdminSection, label: 'Apa yang Baru', Icon: Sparkles },
          ].map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: 'Total Pengguna',
              value: data ? data.globalStats.totalUsers.toLocaleString('id-ID') : '—',
              Icon: Users,
            },
            {
              label: 'Total Dzikir Global',
              value: data ? data.globalStats.totalDzikir.toLocaleString('id-ID') : '—',
              Icon: Sparkles,
            },
            {
              label: 'Total Murottal',
              value: data ? formatDurationCompact(data.globalStats.totalMurotalSeconds) : '—',
              Icon: Clock,
            },
            {
              label: 'Doa Pilihan Admin',
              value: data ? doaList.length.toLocaleString('id-ID') : '—',
              Icon: Bookmark,
            },
          ].map(({ label, value, Icon }) => (
            <div
              key={label}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-4 flex items-start justify-between gap-2"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div>
                <p className="text-[11px] font-semibold text-[var(--ink-muted)]">{label}</p>
                <p className="text-2xl font-extrabold text-[var(--primary-ink)] tabular-nums mt-1">
                  {value}
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </span>
            </div>
          ))}
        </div>

        {/* OVERVIEW & USERS */}
        {section === 'overview' && (
          <section
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Pengguna Terdaftar
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Menampilkan hingga 200 pengguna paling aktif berdasarkan waktu sinkronisasi terakhir.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 sm:w-[240px]">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                <input
                  type="text"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Cari nama atau email..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>

            {loading && !data ? (
              <div className="py-10 text-center text-xs font-semibold text-[var(--ink-muted)]">
                Memuat daftar pengguna...
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ink-muted)] rounded-2xl border border-dashed border-[var(--border-subtle)]">
                {userQuery ? 'Tidak ada pengguna yang cocok dengan pencarian.' : 'Belum ada pengguna terdaftar.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                      <th className="py-2.5 pr-3 font-bold">Pengguna</th>
                      <th className="py-2.5 px-3 font-bold">Dzikir</th>
                      <th className="py-2.5 px-3 font-bold">Murottal</th>
                      <th className="py-2.5 px-3 font-bold">Bookmark</th>
                      <th className="py-2.5 pl-3 font-bold text-right">Aktif Terakhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-[var(--surface)]/60 transition">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            {u.picture ? (
                              <img
                                src={u.picture}
                                alt={u.name}
                                className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-full bg-emeraldDeep text-goldLight text-xs font-bold flex items-center justify-center shrink-0">
                                {(u.name || u.email).slice(0, 1).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-[var(--ink)] truncate">{u.name}</p>
                              <p className="text-[11px] text-[var(--ink-muted)] truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums">
                          {u.totalDzikir.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums whitespace-nowrap">
                          {formatDurationCompact(u.murotalSeconds)}
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--ink)] tabular-nums">
                          {u.bookmarkCount}
                        </td>
                        <td className="py-3 pl-3 text-right text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                          {formatDateShort(u.lastActiveAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* MENU ORDER MANAGER */}
        {section === 'menu' && (
          <form
            onSubmit={handleSaveMenuOrder}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Atur Urutan &amp; Label Menu Ibadah &amp; Belajar
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Seret kartu atau gunakan panah untuk mengatur posisi, pilih label <strong>Baru</strong> / <strong>Coming Soon</strong> / <strong>Tanpa Label</strong> lewat dropdown, lalu klik ikon mata untuk menampilkan atau menyembunyikan menu. Menu berlabel <strong>Coming Soon</strong> terkunci bagi pengguna biasa, namun tetap dapat dibuka oleh admin untuk pratinjau.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMenuOrder((prev) => prev.map((m) => ({ ...m, badge: 'none' })))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400/40 transition cursor-pointer"
                >
                  Hilangkan Semua Label
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOrder(normalizeMenuOrder(DEFAULT_MENU_ORDER))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink)] hover:border-teal-300/50 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Bawaan
                </button>
              </div>
            </div>

            <ul className="space-y-2.5">
              {menuOrder.map((entry, idx) => {
                const meta = MENU_LABEL_MAP.get(entry.id);
                if (!meta) return null;
                return (
                  <li
                    key={entry.id}
                    draggable
                    onDragStart={() => setDragMenuIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragMenuIdx !== null && dragMenuIdx !== idx) {
                        handleMoveMenuItem(dragMenuIdx, idx);
                      }
                      setDragMenuIdx(null);
                    }}
                    onDragEnd={() => setDragMenuIdx(null)}
                    className={`rounded-2xl border p-3 sm:px-3.5 sm:py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 transition select-none ${
                      dragMenuIdx === idx
                        ? 'border-teal-300/70 bg-teal-400/15 scale-[1.01]'
                        : entry.enabled
                          ? 'border-[var(--border-subtle)] bg-[var(--surface)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface)]/45 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="text-[var(--ink-muted)] cursor-grab active:cursor-grabbing shrink-0"
                        title="Seret untuk mengurutkan"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <span className="w-6 h-6 rounded-lg neu-inset text-[11px] font-extrabold text-[var(--primary-ink)] flex items-center justify-center tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-[13px] sm:text-sm font-bold text-[var(--ink)] truncate">
                            {meta.label}
                          </p>
                          {(entry.badge || 'none') === 'new' && (
                            <span className="text-[9px] font-extrabold tracking-wider uppercase px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 text-amber-950 shrink-0 whitespace-nowrap">
                              Baru
                            </span>
                          )}
                          {(entry.badge || 'none') === 'coming_soon' && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-200/90 text-amber-950 shrink-0 whitespace-nowrap">
                              Coming Soon
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                          {meta.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 border-t border-[var(--border-subtle)] sm:pt-0 sm:border-t-0 shrink-0">
                      <select
                        aria-label={`Label untuk ${meta.label}`}
                        value={entry.badge || 'none'}
                        onChange={(e) => {
                          const nextBadge = e.target.value as MenuBadge;
                          setMenuOrder((prev) =>
                            prev.map((m) =>
                              m.id === entry.id ? { ...m, badge: nextBadge } : m
                            )
                          );
                        }}
                        className="flex-1 sm:flex-none sm:w-[136px] min-w-0 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 text-[11.5px] font-semibold text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                      >
                        <option value="none">Tanpa Label</option>
                        <option value="new">Baru</option>
                        <option value="coming_soon">Coming Soon</option>
                      </select>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveMenuItem(idx, idx - 1)}
                          disabled={idx === 0}
                          aria-label={`Geser ${meta.label} ke atas`}
                          className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] hover:border-teal-300/60 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveMenuItem(idx, idx + 1)}
                          disabled={idx === menuOrder.length - 1}
                          aria-label={`Geser ${meta.label} ke bawah`}
                          className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] hover:border-teal-300/60 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMenuOrder((prev) =>
                              prev.map((m) =>
                                m.id === entry.id ? { ...m, enabled: !m.enabled } : m
                              )
                            )
                          }
                          aria-label={entry.enabled ? `Sembunyikan ${meta.label}` : `Tampilkan ${meta.label}`}
                          title={entry.enabled ? 'Tampil di Beranda' : 'Disembunyikan'}
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition ${
                            entry.enabled
                              ? 'border-teal-400/40 bg-teal-400/15 text-[var(--primary-ink)]'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {entry.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Menu & Label'}
              </button>
            </div>
          </form>
        )}

        {/* DOA & DZIKIR MANAGER */}
        {section === 'doa' && (
          <form
            onSubmit={handleSaveDoaList}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Kelola Doa Pilihan Admin
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Doa yang ditambahkan di sini akan tampil untuk seluruh pengguna di halaman Dzikir &amp; Doa serta dapat langsung dihitung di Tasbih Digital.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <p className="text-xs font-bold text-[var(--primary-ink)]">Tambah Doa Baru</p>
              <div className="grid sm:grid-cols-[1fr_170px_110px] gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-muted)]">Judul Doa *</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={newDoaTitle}
                    onChange={(e) => setNewDoaTitle(e.target.value)}
                    placeholder="Contoh: Doa untuk Kedua Orang Tua"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-muted)]">Kategori</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={newDoaCategory}
                    onChange={(e) => setNewDoaCategory(e.target.value)}
                    placeholder="Doa Harian"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-muted)]">Target Hitung</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={newDoaTarget}
                    onChange={(e) => setNewDoaTarget(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-muted)]">Teks Arab</span>
                <textarea
                  rows={2}
                  dir="rtl"
                  maxLength={2000}
                  value={newDoaArab}
                  onChange={(e) => setNewDoaArab(e.target.value)}
                  placeholder="رَبِّ اغْفِرْ لِيْ وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِيْ صَغِيْرَا"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 font-arabic text-[20px] leading-relaxed text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-muted)]">Transliterasi Latin</span>
                <input
                  type="text"
                  maxLength={2000}
                  value={newDoaLatin}
                  onChange={(e) => setNewDoaLatin(e.target.value)}
                  placeholder="Rabbighfir lii waliwaalidayya warhamhumaa kamaa rabbayaanii shaghiiraa"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-muted)]">Arti / Terjemahan</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={newDoaArti}
                  onChange={(e) => setNewDoaArti(e.target.value)}
                  placeholder="Ya Tuhanku, ampunilah dosaku dan dosa kedua orang tuaku, sayangilah mereka sebagaimana mereka menyayangiku di waktu kecil."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
              <button
                type="button"
                onClick={handleAddDoaItem}
                className="la-accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambahkan Doa ke Daftar
              </button>
            </div>

            {doaList.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] text-center py-5 rounded-2xl border border-dashed border-[var(--border-subtle)]">
                Belum ada doa pilihan admin. Tambahkan doa di atas lalu klik Simpan Daftar Doa.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {doaList.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs sm:text-sm font-bold text-[var(--primary-ink)]">
                          {item.title}
                        </p>
                        <span className="text-[10px] font-bold uppercase tracking-wider la-amber-text bg-amber-400/15 border border-amber-400/25 px-2 py-0.5 rounded-md">
                          {item.category || 'Doa Harian'} · {item.target}x
                        </span>
                      </div>
                      {item.arab && (
                        <p dir="rtl" className="font-arabic text-[19px] text-[var(--arab-ink)] text-right leading-relaxed">
                          {item.arab}
                        </p>
                      )}
                      {item.latin && (
                        <p className="text-[11.5px] italic text-[var(--primary-ink)]">{item.latin}</p>
                      )}
                      {item.arti && (
                        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{item.arti}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDoaList((prev) => prev.filter((d) => d.id !== item.id))}
                      className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer shrink-0"
                      aria-label={`Hapus ${item.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Daftar Doa'}
              </button>
            </div>
          </form>
        )}

        {/* SUPPORT & DONATION BOX */}
        {section === 'support' && (
          <form
            onSubmit={handleSaveSupport}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Pengaturan Support &amp; Kotak Donasi
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Atur teks pada dialog Dukung LenteraAyat serta informasi rekening, e-wallet, QRIS, dan tautan donasi.
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary-ink)]">
                Teks Utama Dialog Dukungan
              </p>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Judul Dialog</span>
                <input
                  type="text"
                  maxLength={120}
                  value={support.title}
                  onChange={(e) => setSupport((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Dukung LenteraAyat"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Deskripsi Pembuka</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={support.description}
                  onChange={(e) => setSupport((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Catatan Penutup</span>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={support.closingNote}
                  onChange={(e) => setSupport((p) => ({ ...p, closingNote: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary-ink)]">
                    Kotak Donasi &amp; Sedekah Jariyah
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Aktifkan untuk menampilkan kotak rekening, e-wallet, QRIS, atau link donasi di dalam modal Dukungan.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={support.donationEnabled}
                  onClick={() => setSupport((p) => ({ ...p, donationEnabled: !p.donationEnabled }))}
                  className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${
                    support.donationEnabled ? 'bg-emeraldDeep' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      support.donationEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Judul Kotak Donasi</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={support.donationTitle}
                    onChange={(e) => setSupport((p) => ({ ...p, donationTitle: e.target.value }))}
                    placeholder="Kotak Donasi & Sedekah Jariyah"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Catatan Donasi</span>
                  <input
                    type="text"
                    maxLength={400}
                    value={support.donationNote}
                    onChange={(e) => setSupport((p) => ({ ...p, donationNote: e.target.value }))}
                    placeholder="Bantu operasional server & pengembangan..."
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </label>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--primary-ink)]">Transfer Bank</p>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={support.bankName}
                    onChange={(e) => setSupport((p) => ({ ...p, bankName: e.target.value }))}
                    placeholder="Nama Bank (misal: BSI)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={support.accountNumber}
                    onChange={(e) => setSupport((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder="Nomor Rekening"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold tabular-nums text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={support.accountName}
                    onChange={(e) => setSupport((p) => ({ ...p, accountName: e.target.value }))}
                    placeholder="Atas Nama"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--primary-ink)]">E-Wallet</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={60}
                    value={support.ewalletName}
                    onChange={(e) => setSupport((p) => ({ ...p, ewalletName: e.target.value }))}
                    placeholder="Nama E-Wallet (misal: GoPay / DANA / ShopeePay)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={support.ewalletNumber}
                    onChange={(e) => setSupport((p) => ({ ...p, ewalletNumber: e.target.value }))}
                    placeholder="Nomor E-Wallet"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold tabular-nums text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--primary-ink)]">Tautan Donasi &amp; Gambar QRIS (Opsional)</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={support.donationLinkLabel}
                    onChange={(e) => setSupport((p) => ({ ...p, donationLinkLabel: e.target.value }))}
                    placeholder="Label Tombol (misal: Donasi via Saweria)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                  <input
                    type="url"
                    maxLength={500}
                    value={support.donationLinkUrl}
                    onChange={(e) => setSupport((p) => ({ ...p, donationLinkUrl: e.target.value }))}
                    placeholder="https://..."
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                  />
                </div>

                {/* Upload / Preview Gambar QRIS */}
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-strong)] p-3.5 space-y-3">
                  <input
                    ref={qrisFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
                        onToast('Pilih file gambar berformat PNG, JPG, atau WebP.');
                        return;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        onToast('Ukuran gambar maksimal 5 MB.');
                        return;
                      }
                      setQrisUploading(true);
                      try {
                        const dataUrl = await new Promise<string>((resolve, reject) => {
                          const reader = new FileReader();
                          reader.onerror = () => reject(new Error('Gagal membaca file'));
                          reader.onload = () => {
                            const img = new Image();
                            img.onerror = () => reject(new Error('Gambar tidak valid'));
                            img.onload = () => {
                              const maxSide = 900;
                              const scale = Math.min(
                                1,
                                maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
                              );
                              const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
                              const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
                              const canvas = document.createElement('canvas');
                              canvas.width = width;
                              canvas.height = height;
                              const ctx = canvas.getContext('2d');
                              if (!ctx) {
                                reject(new Error('Canvas tidak tersedia'));
                                return;
                              }
                              // Crisp white backdrop so phone scanners always read QR cleanly
                              ctx.fillStyle = '#ffffff';
                              ctx.fillRect(0, 0, width, height);
                              ctx.drawImage(img, 0, 0, width, height);

                              const maxLen = 600_000;
                              let out = canvas.toDataURL('image/png');
                              if (out.length > maxLen) {
                                out = canvas.toDataURL('image/webp', 0.88);
                              }
                              if (out.length > maxLen) {
                                out = canvas.toDataURL('image/jpeg', 0.85);
                              }
                              if (out.length > maxLen) {
                                out = canvas.toDataURL('image/jpeg', 0.72);
                              }
                              if (out.length > 650_000) {
                                reject(new Error('Ukuran gambar QRIS masih terlalu besar setelah dikompres.'));
                                return;
                              }
                              resolve(out);
                            };
                            img.src = String(reader.result || '');
                          };
                          reader.readAsDataURL(file);
                        });
                        setSupport((p) => ({ ...p, qrisImageUrl: dataUrl }));
                        onToast('Gambar QRIS dimuat. Klik Simpan Support & Donasi untuk menyimpan.');
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
                      } finally {
                        setQrisUploading(false);
                      }
                    }}
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--ink)]">Gambar QRIS Donasi</p>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                        Unggah gambar PNG/JPG/WebP (maks. 5 MB, otomatis dioptimalkan agar tetap tajam saat dipindai) atau tempel URL gambar di bawah.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={qrisUploading}
                        onClick={() => qrisFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                      >
                        <ImageUp className="w-3.5 h-3.5" />
                        {qrisUploading
                          ? 'Memproses...'
                          : support.qrisImageUrl
                            ? 'Ganti Gambar'
                            : 'Upload Gambar'}
                      </button>
                      {support.qrisImageUrl && (
                        <button
                          type="button"
                          onClick={() => setSupport((p) => ({ ...p, qrisImageUrl: '' }))}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 [html.theme-sepia_&]:text-rose-700 [html.theme-liquid_&]:text-rose-700 [html.theme-blush_&]:text-rose-700 [html.theme-sage_&]:text-rose-700 px-3 py-2 text-xs font-bold cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  {support.qrisImageUrl && (
                    <div className="rounded-xl bg-white p-3 border border-[var(--border-subtle)] flex flex-col items-center gap-2">
                      <img
                        src={support.qrisImageUrl}
                        alt="Pratinjau QRIS Donasi"
                        className="max-h-52 w-auto max-w-full rounded-lg object-contain"
                      />
                      <span className="text-[10.5px] font-semibold text-emerald-800">
                        {support.qrisImageUrl.startsWith('data:')
                          ? 'Sumber: Gambar unggahan (klik Simpan Support & Donasi)'
                          : 'Sumber: URL gambar'}
                      </span>
                    </div>
                  )}

                  {support.qrisImageUrl.startsWith('data:') ? (
                    <p className="text-[11px] text-[var(--ink-muted)] italic">
                      Saat ini memakai gambar QRIS unggahan. Klik <strong>Hapus</strong> di atas jika ingin mengganti dengan tautan URL.
                    </p>
                  ) : (
                    <input
                      type="url"
                      maxLength={500}
                      value={support.qrisImageUrl}
                      onChange={(e) => setSupport((p) => ({ ...p, qrisImageUrl: e.target.value }))}
                      placeholder="Atau tempel URL Gambar QRIS (https://...)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Support & Donasi'}
              </button>
            </div>
          </form>
        )}

        {/* MEMORIAL DEDICATION FOR FATHER */}
        {section === 'memorial' && (
          <form
            onSubmit={handleSaveMemorial}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Dedikasi &amp; Amal Jariyah untuk Ayah
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Teks ini tampil di Sampul Mushaf, halaman Pengaturan, dan dialog Dukung LenteraAyat.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Label Atas</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.badge}
                  onChange={(e) => setMemorial((p) => ({ ...p, badge: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Judul Mengenang</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.heading}
                  onChange={(e) => setMemorial((p) => ({ ...p, heading: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Doa Arab</span>
              <input
                type="text"
                dir="rtl"
                maxLength={240}
                value={memorial.arabicFull}
                onChange={(e) => setMemorial((p) => ({ ...p, arabicFull: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 font-arabic text-[20px] text-[var(--ink)] outline-none focus:border-emeraldDeep"
              />
            </label>

            <div className="grid sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Nama Almarhum Ayah</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.name}
                  onChange={(e) => setMemorial((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Tempat, Tanggal Lahir</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.birth}
                  onChange={(e) => setMemorial((p) => ({ ...p, birth: e.target.value }))}
                  placeholder="Kota, DD Bulan YYYY"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Tempat, Tanggal Wafat</span>
                <input
                  type="text"
                  maxLength={120}
                  value={memorial.death}
                  onChange={(e) => setMemorial((p) => ({ ...p, death: e.target.value }))}
                  placeholder="Kota, DD Bulan YYYY"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Untaian Doa &amp; Kata Kenangan</span>
              <textarea
                rows={4}
                maxLength={600}
                value={memorial.prayer}
                onChange={(e) => setMemorial((p) => ({ ...p, prayer: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--ink)]">Penutup / Al-Fatihah</span>
              <input
                type="text"
                maxLength={160}
                value={memorial.fatihah}
                onChange={(e) => setMemorial((p) => ({ ...p, fatihah: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
              />
            </label>

            {/* Durasi Loader Mengenang */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--primary-ink)]">
                    Durasi Loader Mengenang (Detik)
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Atur berapa detik bilah pemuatan berjalan di sampul mengenang sebelum tombol Buka aktif (0–20 detik). Isi 0 untuk langsung aktif.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    aria-label="Durasi loader mengenang dalam detik"
                    value={memorial.loaderSeconds ?? 4.5}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setMemorial((p) => ({
                        ...p,
                        loaderSeconds: Number.isFinite(val)
                          ? Math.max(0, Math.min(20, val))
                          : 4.5,
                      }));
                    }}
                    className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-sm font-extrabold text-center text-[var(--ink)] tabular-nums outline-none focus:border-teal-300/60"
                  />
                  <span className="text-xs font-semibold text-[var(--ink-muted)]">detik</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[0, 2, 3, 4.5, 6, 8, 10].map((sec) => {
                  const selected = Number(memorial.loaderSeconds ?? 4.5) === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setMemorial((p) => ({ ...p, loaderSeconds: sec }))}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer tabular-nums transition ${
                        selected
                          ? 'bg-teal-600 text-white border-teal-500'
                          : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)] hover:border-teal-300/50'
                      }`}
                    >
                      {sec === 0 ? 'Instan (0s)' : `${sec} dtk`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMemorial({ ...DEFAULT_MEMORIAL_STATE })}
                className="text-xs font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
              >
                Gunakan Teks Bawaan untuk Ayah
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Dedikasi'}
              </button>
            </div>
          </form>
        )}

        {/* META SEO & GOOGLE ADSENSE */}
        {section === 'seo' && (
          <form
            onSubmit={handleSaveSeo}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Meta SEO &amp; Google AdSense
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Semua tag mesin pencari, OpenGraph, Twitter Card, verifikasi webmaster, Schema.org JSON-LD, dan skrip Google AdSense langsung disuntikkan ke bagian <strong>&lt;head&gt;</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeo({ ...DEFAULT_SEO_CONFIG })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--ink)] hover:border-teal-300/50 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>

            {/* Live Search Result Preview */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 space-y-1 text-left">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Pratinjau Hasil Pencarian Google
              </p>
              <p className="text-[11px] text-emerald-700 truncate">
                {seo.canonicalUrl || (typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://lenteraayat.id/')}
              </p>
              <p className="text-[16px] font-semibold text-[#1a0dab] leading-snug line-clamp-1">
                {seo.siteTitle || "Lentera Ayat — Mushaf Al-Qur'an Digital"}
              </p>
              <p className="text-[12px] text-[#4d5156] leading-relaxed line-clamp-2">
                {seo.metaDescription || 'Deskripsi singkat situs akan tampil di sini.'}
              </p>
            </div>

            {/* Search Engine Utama */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <p className="text-xs font-bold text-[var(--primary-ink)]">1. Mesin Pencari Utama (Google / Bing / Yandex)</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">Judul Situs (&lt;title&gt;)</span>
                    <span className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                      {seo.siteTitle.length}/60 ideal
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    value={seo.siteTitle}
                    onChange={(e) => setSeo((p) => ({ ...p, siteTitle: e.target.value }))}
                    placeholder="Lentera Ayat — Mushaf Al-Qur'an Digital"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Author / Penerbit</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={seo.author}
                    onChange={(e) => setSeo((p) => ({ ...p, author: e.target.value }))}
                    placeholder="Lentera Ayat"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink)]">Meta Description</span>
                  <span className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                    {seo.metaDescription.length}/160 ideal
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={320}
                  value={seo.metaDescription}
                  onChange={(e) => setSeo((p) => ({ ...p, metaDescription: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 resize-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Meta Keywords (pisahkan dengan koma)</span>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={seo.metaKeywords}
                  onChange={(e) => setSeo((p) => ({ ...p, metaKeywords: e.target.value }))}
                  placeholder="Al-Qur'an digital, Tajwid interaktif, Jadwal Sholat, Dzikir, Doa"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 resize-none"
                />
              </label>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-bold text-[var(--ink)]">Canonical URL (Opsional)</span>
                  <input
                    type="url"
                    maxLength={500}
                    value={seo.canonicalUrl}
                    onChange={(e) => setSeo((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder="https://domainanda.com/"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Robots</span>
                  <select
                    value={seo.robots}
                    onChange={(e) =>
                      setSeo((p) => ({ ...p, robots: e.target.value as AppSeoConfig['robots'] }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                  >
                    <option value="index, follow">index, follow</option>
                    <option value="index, nofollow">index, nofollow</option>
                    <option value="noindex, follow">noindex, follow</option>
                    <option value="noindex, nofollow">noindex, nofollow</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Theme Color &amp; Bahasa</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Theme color browser"
                      value={seo.themeColor}
                      onChange={(e) => setSeo((p) => ({ ...p, themeColor: e.target.value }))}
                      className="w-10 h-8 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      maxLength={12}
                      value={seo.language}
                      onChange={(e) => setSeo((p) => ({ ...p, language: e.target.value }))}
                      placeholder="id"
                      aria-label="Kode bahasa HTML"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                    />
                  </div>
                </label>
              </div>
            </div>

            {/* OpenGraph & Twitter Card */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <p className="text-xs font-bold text-[var(--primary-ink)]">2. OpenGraph (WhatsApp / Facebook / Telegram) &amp; Twitter Card</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:site_name</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={seo.ogSiteName}
                    onChange={(e) => setSeo((p) => ({ ...p, ogSiteName: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:type</span>
                  <select
                    value={seo.ogType}
                    onChange={(e) =>
                      setSeo((p) => ({ ...p, ogType: e.target.value as AppSeoConfig['ogType'] }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                  >
                    <option value="website">website</option>
                    <option value="article">article</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:locale</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={seo.ogLocale}
                    onChange={(e) => setSeo((p) => ({ ...p, ogLocale: e.target.value }))}
                    placeholder="id_ID"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:title (kosong = ikuti Judul Situs)</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={seo.ogTitle}
                    onChange={(e) => setSeo((p) => ({ ...p, ogTitle: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">og:image URL (1200×630 ideal)</span>
                  <input
                    type="url"
                    maxLength={500}
                    value={seo.ogImageUrl}
                    onChange={(e) => setSeo((p) => ({ ...p, ogImageUrl: e.target.value }))}
                    placeholder="https://domainanda.com/og-cover.png"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">og:description (kosong = ikuti Meta Description)</span>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={seo.ogDescription}
                  onChange={(e) => setSeo((p) => ({ ...p, ogDescription: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 resize-none"
                />
              </label>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">twitter:card</span>
                  <select
                    value={seo.twitterCard}
                    onChange={(e) =>
                      setSeo((p) => ({
                        ...p,
                        twitterCard: e.target.value as AppSeoConfig['twitterCard'],
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60 cursor-pointer"
                  >
                    <option value="summary_large_image">summary_large_image</option>
                    <option value="summary">summary</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">twitter:site (@akun)</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={seo.twitterSite}
                    onChange={(e) => setSeo((p) => ({ ...p, twitterSite: e.target.value }))}
                    placeholder="@lenteraayat"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">twitter:image URL (Opsional)</span>
                  <input
                    type="url"
                    maxLength={500}
                    value={seo.twitterImageUrl}
                    onChange={(e) => setSeo((p) => ({ ...p, twitterImageUrl: e.target.value }))}
                    placeholder="Kosong = ikuti og:image"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                </label>
              </div>
            </div>

            {/* Webmaster Verification & JSON-LD */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
              <div>
                <p className="text-xs font-bold text-[var(--primary-ink)]">3. Verifikasi Webmaster &amp; Schema.org (JSON-LD)</p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  Tempel <strong>kode saja</strong> atau <strong>kode HTML utuh</strong> (misalnya <code>&lt;meta name=&quot;google-site-verification&quot; content=&quot;...&quot; /&gt;</code>, format DNS TXT, atau nama file <code>googleXXXX.html</code>) — sistem otomatis mengekstrak kodenya.
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Google Search Console</span>
                  <input
                    type="text"
                    value={seo.googleSiteVerification}
                    onChange={(e) => handleGoogleVerificationInput(e.target.value)}
                    placeholder='Tempel kode atau <meta name="google-site-verification" ...>'
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.google && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.google}
                    </p>
                  )}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Bing Webmaster (msvalidate.01)</span>
                  <input
                    type="text"
                    value={seo.bingSiteVerification}
                    onChange={(e) => handleBingVerificationInput(e.target.value)}
                    placeholder='Tempel kode atau <meta name="msvalidate.01" ...>'
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.bing && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.bing}
                    </p>
                  )}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Yandex Verification</span>
                  <input
                    type="text"
                    value={seo.yandexVerification}
                    onChange={(e) => handleYandexVerificationInput(e.target.value)}
                    placeholder='Tempel kode atau <meta name="yandex-verification" ...>'
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seoExtractNote.yandex && (
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" />
                      {seoExtractNote.yandex}
                    </p>
                  )}
                </label>
              </div>

              {/* Optional Google HTML File Verification */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                    <span className="text-xs font-bold text-[var(--ink)]">
                      File Verifikasi HTML Google (Opsional)
                    </span>
                  </div>
                  {seo.googleHtmlVerificationFile &&
                    GOOGLE_HTML_FILE_RE.test(seo.googleHtmlVerificationFile) && (
                      <a
                        href={`/${seo.googleHtmlVerificationFile}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        Buka /{seo.googleHtmlVerificationFile}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={seo.googleHtmlVerificationFile || ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      const parsed = extractGoogleVerification(val);
                      setSeo((p) => ({
                        ...p,
                        googleHtmlVerificationFile: parsed.htmlFile || val,
                      }));
                    }}
                    placeholder="google1234567890abcdef.html"
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                  />
                  {seo.googleHtmlVerificationFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setSeo((p) => ({ ...p, googleHtmlVerificationFile: '' }))
                      }
                      className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-[var(--ink-muted)] hover:text-rose-500 cursor-pointer"
                      aria-label="Hapus file verifikasi HTML Google"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Tempel nama file (contoh: <code>googleabc123.html</code>) atau isi filenya — server akan otomatis melayani URL tersebut untuk verifikasi Search Console.
                </p>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3.5 py-2.5 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-[var(--ink)]">Aktifkan Data Terstruktur Schema.org (JSON-LD)</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Membantu Google memahami LenteraAyat sebagai aplikasi web resmi untuk rich snippet.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={seo.enableJsonLd}
                  onChange={(e) => setSeo((p) => ({ ...p, enableJsonLd: e.target.checked }))}
                  className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                />
              </label>
            </div>

            {/* Google AdSense & ads.txt */}
            <div className="rounded-2xl border border-amber-400/30 bg-[var(--surface)] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[var(--primary-ink)]">4. Google AdSense &amp; File ads.txt</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Menyuntikkan meta <code>google-adsense-account</code>, skrip <code>adsbygoogle.js</code>, dan melayani file <code>/ads.txt</code> secara otomatis.
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Aktifkan Google AdSense"
                  checked={seo.adsenseEnabled}
                  onChange={(e) => setSeo((p) => ({ ...p, adsenseEnabled: e.target.checked }))}
                  className="w-4 h-4 accent-teal-600 cursor-pointer shrink-0"
                />
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Publisher ID Google AdSense</span>
                <input
                  type="text"
                  value={seo.adsenseClientId}
                  onChange={(e) => handleAdsenseIdInput(e.target.value)}
                  placeholder="ca-pub-XXXX atau tempel kode <script> AdSense / baris ads.txt utuh"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                />
                {seoExtractNote.adsense && (
                  <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                    <Check className="w-3 h-3 shrink-0" />
                    {seoExtractNote.adsense}
                  </p>
                )}
                {seo.adsenseClientId && !ADSENSE_ID_RE.test(seo.adsenseClientId) && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    Format harus dimulai dengan <strong>ca-pub-</strong> diikuti 10–20 digit angka (bisa tempel tag script utuh).
                  </p>
                )}
              </label>

              {/* Custom ads.txt Editor */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-500" />
                      Pengelolaan File ads.txt
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Tempel seluruh baris <code>ads.txt</code> dari Google AdSense atau jaringan iklan resmi lainnya.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleAutofillAdsTxt}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 px-2.5 py-1.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 cursor-pointer transition"
                    >
                      <Sparkles className="w-3 h-3" />
                      Isi Otomatis
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyAdsTxt}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
                    >
                      <Copy className="w-3 h-3" />
                      Salin
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAdsTxt}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
                    >
                      <Download className="w-3 h-3" />
                      Unduh
                    </button>
                    <a
                      href="/ads.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] transition"
                    >
                      Buka /ads.txt
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={seo.adsTxtContent || ''}
                  onChange={(e) => handleAdsTxtInput(e.target.value)}
                  placeholder="google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-teal-300/60"
                />
                {seoExtractNote.adsTxt && (
                  <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                    <Check className="w-3 h-3 shrink-0" />
                    {seoExtractNote.adsTxt}
                  </p>
                )}

                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Pratinjau Output /ads.txt
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        /google\.com\s*,\s*pub-\d{10,20}\s*,/i.test(effectiveAdsTxt)
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {/google\.com\s*,\s*pub-\d{10,20}\s*,/i.test(effectiveAdsTxt)
                        ? 'AdSense valid'
                        : 'Belum ada baris pub-ID'}
                    </span>
                  </div>
                  <pre className="text-[11px] font-mono text-[var(--ink)] whitespace-pre-wrap break-all leading-relaxed">
                    {effectiveAdsTxt.trim()}
                  </pre>
                </div>
              </div>

              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Catatan: Setelah menekan <strong>Simpan SEO &amp; AdSense</strong>, endpoint <code>/ads.txt</code> langsung diperbarui otomatis (dan baris Publisher ID AdSense aktif otomatis ditambahkan bila belum tercantum).
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan SEO & AdSense'}
              </button>
            </div>
          </form>
        )}

        {/* ANNOUNCEMENT */}
        {section === 'announcement' && (
          <form
            onSubmit={handleSaveAnnouncement}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Banner Pengumuman Beranda
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Ditampilkan di bagian paling atas halaman Beranda untuk seluruh pengguna.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={announcement.enabled}
                onClick={() => setAnnouncement((p) => ({ ...p, enabled: !p.enabled }))}
                className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${
                  announcement.enabled ? 'bg-emeraldDeep' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    announcement.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Judul Pengumuman</span>
                <input
                  type="text"
                  maxLength={140}
                  value={announcement.title}
                  onChange={(e) => setAnnouncement((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Contoh: Belajar Iqra' lebih interaktif cobain deh!"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Pesan Singkat</span>
                <textarea
                  rows={3}
                  maxLength={280}
                  value={announcement.message}
                  onChange={(e) => setAnnouncement((p) => ({ ...p, message: e.target.value }))}
                  placeholder="Contoh: Klik menu Iqra & Tajwid untuk mencoba latihan baca jilid 1-6."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                />
              </label>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Pengumuman'}
              </button>
            </div>
          </form>
        )}

        {/* CHANGELOG */}
        {section === 'changelog' && (
          <form
            onSubmit={handleSaveChangelog}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                  Kelola Apa yang Baru
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Catatan pembaruan terisi otomatis dan setiap perubahan pengaturan di Admin Panel dapat tercatat otomatis. Anda tetap bebas mengedit, mengurutkan, menambah, atau menghapus setiap item kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadAutoChangelog}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-3.5 py-2 text-xs font-bold text-[var(--primary-ink)] cursor-pointer transition shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Muat Pembaruan Otomatis
              </button>
            </div>

            <div className="grid sm:grid-cols-[200px_1fr] gap-3 items-center">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">Nomor Versi</span>
                <input
                  type="text"
                  maxLength={24}
                  value={changelog.version}
                  onChange={(e) => setChangelog((p) => ({ ...p, version: e.target.value }))}
                  placeholder="0.0.1"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                />
              </label>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--ink)]">
                    Catat Otomatis Perubahan Admin
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                    Tambahkan catatan otomatis saat Anda menyimpan Menu, Doa, Donasi, Dedikasi, Pengumuman, atau SEO.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={changelog.autoTrack !== false}
                  onClick={() =>
                    setChangelog((p) => ({ ...p, autoTrack: p.autoTrack === false ? true : false }))
                  }
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    changelog.autoTrack !== false ? 'bg-emeraldDeep' : 'bg-slate-400/50'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      changelog.autoTrack !== false ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Add New Entry */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
              <p className="text-xs font-bold text-[var(--primary-ink)]">Tambah Catatan Manual</p>
              <div className="grid sm:grid-cols-[1fr_160px] gap-2.5">
                <input
                  type="text"
                  maxLength={120}
                  value={newLogTitle}
                  onChange={(e) => setNewLogTitle(e.target.value)}
                  placeholder="Judul pembaruan (misal: Kontrol Volume Audio)"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
                />
                <input
                  type="date"
                  value={newLogDate}
                  onChange={(e) => setNewLogDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                />
              </div>
              <textarea
                rows={2}
                maxLength={320}
                value={newLogDesc}
                onChange={(e) => setNewLogDesc(e.target.value)}
                placeholder="Deskripsi singkat pembaruan..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
              />
              <button
                type="button"
                onClick={handleAddChangelogItem}
                className="la-accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambahkan ke Daftar
              </button>
            </div>

            {/* Entry List */}
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--ink-muted)] px-1">
              <span>Daftar Catatan ({changelog.items.length}/30)</span>
              <span>Klik ikon pensil untuk mengedit catatan</span>
            </div>

            {changelog.items.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] text-center py-5 rounded-2xl border border-dashed border-[var(--border-subtle)]">
                Belum ada catatan pembaruan. Klik <strong>Muat Pembaruan Otomatis</strong> di atas atau tambahkan catatan manual.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {changelog.items.map((item, idx) => {
                  const isEditing = editingLogIdx === idx;
                  return (
                    <li
                      key={`${item.title}-${idx}`}
                      className={`rounded-2xl border px-4 py-3 transition ${
                        isEditing
                          ? 'border-emeraldDeep bg-[var(--surface)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface)]'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="grid sm:grid-cols-[1fr_160px] gap-2">
                            <input
                              type="text"
                              maxLength={120}
                              value={editLogTitle}
                              onChange={(e) => setEditLogTitle(e.target.value)}
                              placeholder="Judul pembaruan"
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                            />
                            <input
                              type="date"
                              value={editLogDate}
                              onChange={(e) => setEditLogDate(e.target.value)}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                            />
                          </div>
                          <textarea
                            rows={2}
                            maxLength={320}
                            value={editLogDesc}
                            onChange={(e) => setEditLogDesc(e.target.value)}
                            placeholder="Deskripsi singkat pembaruan..."
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingLogIdx(null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={handleApplyEditLog}
                              className="inline-flex items-center gap-1 rounded-lg bg-emeraldDeep hover:bg-emeraldDark text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Terapkan Edit
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs sm:text-sm font-bold text-[var(--primary-ink)]">
                                {item.title}
                              </p>
                              {item.date && (
                                <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums">
                                  {item.date}
                                </span>
                              )}
                            </div>
                            {item.desc && (
                              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                                {item.desc}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveLogItem(idx, idx - 1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              aria-label="Geser ke atas"
                              title="Geser ke atas"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLogItem(idx, idx + 1)}
                              disabled={idx === changelog.items.length - 1}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              aria-label="Geser ke bawah"
                              title="Geser ke bawah"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEditLog(idx)}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer"
                              aria-label="Edit catatan"
                              title="Edit catatan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingLogIdx === idx) setEditingLogIdx(null);
                                setChangelog((p) => ({
                                  ...p,
                                  items: p.items.filter((_, i) => i !== idx),
                                }));
                              }}
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                              aria-label="Hapus catatan"
                              title="Hapus catatan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingLogIdx(null);
                  setChangelog((p) => ({ ...p, items: [] }));
                }}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Kosongkan Semua Catatan
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Apa yang Baru'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
