import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  BarChart3,
  BookOpen,
  Camera,
  ChevronRight,
  Cloud,
  Download,
  Loader2,
  LogOut,
  Monitor,
  RefreshCw,
  Save,
  Shield,
  Sunrise,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_COMMUNITY_CONFIG,
  GOOGLE_CLIENT_ID,
  MEMORIAL_INFO,
} from '../data/constants';
import { AdzanSettingsCard } from './AdzanSettingsCard';
import { BrandLogo } from './BrandLogo';
import { UserSocialPanel } from './UserSocialPanel';
import type { AdzanSettings } from '../utils/adzan';
import type {
  AppCommunityConfig,
  AppMemorialConfig,
  CloudAuth,
  CloudUser,
  GlobalStats,
  MurottalStats,
  PublicUserProfile,
  TasbihState,
  ThemeAutoMode,
  ThemeMode,
} from '../types';
import { DEFAULT_SUN_TIMES, type SunTimesInfo } from '../utils/sunTheme';
import {
  compressAvatarFile,
  extractApiErrorMessage,
  formatBanExpiryId,
  isSafeAvatarUrl,
} from '../utils/avatar';
import { updateMyProfile } from '../utils/cloudSync';
import {
  formatDurationCompact,
  getMemorialStats,
  getTodayDateKey,
  getTodayDzikirCount,
  sumMurottalDays,
} from '../utils/helpers';

import {
  ensureGsiInitialized,
  ensureGsiScriptLoaded,
  renderGoogleSignInButton,
  setGoogleCredentialHandler,
  triggerGooglePrompt,
} from '../utils/googleAuth';

interface SettingsViewProps {
  themeMode: ThemeMode;
  themeAutoMode?: ThemeAutoMode;
  sunTimes?: SunTimesInfo | null;
  onSetTheme: (mode: ThemeMode) => void;
  onSetThemeAutoMode?: (mode: ThemeAutoMode) => void;
  autoNextSurah: boolean;
  onToggleAutoNext: () => void;
  cloudAuth: CloudAuth;
  syncing: boolean;
  syncStatus: string;
  onGoogleCredential: (credential: string) => void;
  onSyncNow: () => void;
  onLogout: () => void;
  murottalStats: MurottalStats;
  tasbih: TasbihState;
  customDzikirCount: number;
  globalStats: GlobalStats;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onOpenStats?: () => void;
  memorialConfig?: AppMemorialConfig;
  communityConfig?: AppCommunityConfig;
  onProfileUpdated?: (user: CloudUser) => void;
  onOpenUserProfile?: (profile: PublicUserProfile) => void;
  socialRefreshKey?: number;
  socialInitialSubTab?: 'stats' | 'friends' | 'blocked';
  onToast?: (msg: string) => void;
  onRefreshGlobalStats: () => void;
  onReopenCover: () => void;
  adzanSettings: AdzanSettings;
  onChangeAdzanSettings: (next: AdzanSettings) => void;
  onTestAdzan: () => void;
}

function splitPlaceDate(value: string): { place: string; date: string } {
  const parts = value.split(',');
  if (parts.length >= 2) {
    return { place: parts[0].trim(), date: parts.slice(1).join(',').trim() };
  }
  return { place: '', date: value.trim() };
}

export function SettingsView({
  themeMode,
  themeAutoMode = 'manual',
  sunTimes,
  onSetTheme,
  onSetThemeAutoMode,
  autoNextSurah,
  onToggleAutoNext,
  cloudAuth,
  syncing,
  syncStatus,
  onGoogleCredential,
  onSyncNow,
  onLogout,
  murottalStats,
  tasbih,
  customDzikirCount,
  globalStats,
  isAdmin,
  onOpenAdmin,
  onOpenStats,
  memorialConfig,
  communityConfig,
  onProfileUpdated,
  onOpenUserProfile,
  socialRefreshKey = 0,
  socialInitialSubTab = 'stats',
  onToast,
  onRefreshGlobalStats,
  onReopenCover,
  adzanSettings,
  onChangeAdzanSettings,
  onTestAdzan,
}: SettingsViewProps) {
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [dateTick, setDateTick] = useState(() => new Date().toDateString());
  const [gsiStatus, setGsiStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [gsiRetryTick, setGsiRetryTick] = useState(0);
  const [gsiNotice, setGsiNotice] = useState('');
  const onGoogleCredRef = useRef(onGoogleCredential);
  onGoogleCredRef.current = onGoogleCredential;
  const [downloadingLogo, setDownloadingLogo] = useState<number | null>(null);
  const [logoNotice, setLogoNotice] = useState('');

  // Profile editor state
  const [profileName, setProfileName] = useState(cloudAuth.user?.name || '');
  const [profilePic, setProfilePic] = useState(cloudAuth.user?.picture || '');
  const [profileUrlInput, setProfileUrlInput] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    setProfileName(cloudAuth.user?.name || '');
    setProfilePic(cloudAuth.user?.picture || '');
  }, [cloudAuth.user?.name, cloudAuth.user?.picture]);

  const comm = communityConfig || DEFAULT_COMMUNITY_CONFIG;
  const periodLabel =
    comm.usernameChangePeriod === 'day'
      ? 'hari ini'
      : comm.usernameChangePeriod === 'year'
        ? 'tahun ini'
        : 'bulan ini';
  const mod = cloudAuth.user?.moderation;
  const nameLimit = mod?.nameChangeLimit ?? comm.usernameChangeLimit;
  const nameRemaining =
    mod?.nameChangeRemaining !== undefined
      ? mod.nameChangeRemaining
      : Math.max(0, nameLimit - (mod?.nameChangesUsed || 0));
  const canRename =
    Boolean(cloudAuth.user?.isAdmin) ||
    (comm.allowUsernameChange && nameRemaining > 0);
  const commentBanUntil = Number(mod?.commentBanUntil || 0);
  const dmBanUntil = Number(mod?.dmBanUntil || 0);
  const hasCommentBan = !cloudAuth.user?.isAdmin && commentBanUntil > Date.now();
  const hasDmBan = !cloudAuth.user?.isAdmin && dmBanUntil > Date.now();

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileErr('');
    setProfileMsg('');
    try {
      const compressed = await compressAvatarFile(file);
      setProfilePic(compressed);
      setProfileUrlInput('');
      setProfileMsg('Foto siap disimpan. Klik "Simpan Profil".');
    } catch (err) {
      setProfileErr(extractApiErrorMessage(err, 'Gagal memproses gambar.'));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token || !cloudAuth.user) return;
    setProfileErr('');
    setProfileMsg('');
    const nextName = profileName.trim();
    const nextPic = profileUrlInput.trim() ? profileUrlInput.trim() : profilePic;
    if (!nextName || nextName.length < 2) {
      setProfileErr('Nama pengguna minimal 2 karakter.');
      return;
    }
    if (nextPic && !isSafeAvatarUrl(nextPic)) {
      setProfileErr('URL foto harus diawali https:// atau pilih gambar dari perangkat.');
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await updateMyProfile(cloudAuth.token, {
        name: nextName !== cloudAuth.user.name ? nextName : undefined,
        picture: nextPic !== (cloudAuth.user.picture || '') ? nextPic : undefined,
      });
      onProfileUpdated?.(updated);
      setProfileUrlInput('');
      setProfileMsg('Profil berhasil diperbarui.');
      onToast?.('Profil berhasil diperbarui.');
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Gagal menyimpan profil.');
      setProfileErr(msg);
      onToast?.(msg);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setProfileErr('');
    setProfileMsg('');
    if (!cloudAuth.token || !cloudAuth.user || !cloudAuth.user.picture) {
      setProfilePic('');
      setProfileUrlInput('');
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await updateMyProfile(cloudAuth.token, { picture: '' });
      setProfilePic('');
      setProfileUrlInput('');
      onProfileUpdated?.(updated);
      setProfileMsg('Foto profil dihapus permanen dari server.');
      onToast?.('Foto profil dihapus permanen dari server.');
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Gagal menghapus foto profil.');
      setProfileErr(msg);
      onToast?.(msg);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleDownloadLogoPng = async (size: number) => {
    setDownloadingLogo(size);
    setLogoNotice('');
    try {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Gagal merender logo'));
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas tidak tersedia'));
            return;
          }
          const r = size * 0.25;
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.arcTo(size, 0, size, size, r);
          ctx.arcTo(size, size, 0, size, r);
          ctx.arcTo(0, size, 0, 0, r);
          ctx.arcTo(0, 0, size, 0, r);
          ctx.closePath();
          ctx.clip();
          ctx.fillStyle = '#0a362b';
          ctx.fillRect(0, 0, size, size);
          const zoom = 1.18;
          const drawSize = size * zoom;
          const offset = (size - drawSize) / 2;
          ctx.drawImage(img, offset, offset, drawSize, drawSize);
          canvas.toBlob((pngBlob) => {
            if (!pngBlob) {
              reject(new Error('Gagal membuat file PNG'));
              return;
            }
            const pngUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `logo-lenteraayat-${size}px.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
            resolve();
          }, 'image/png');
        };
        img.src = '/pwa-512x512.png';
      });
      setLogoNotice(`Logo PNG ${size}×${size}px berhasil diunduh.`);
    } catch {
      setLogoNotice('Gagal mengunduh logo PNG. Silakan coba lagi.');
    } finally {
      setDownloadingLogo(null);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = new Date().toDateString();
      setDateTick((prev) => (prev === next ? prev : next));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const memorial = useMemo(() => getMemorialStats(new Date()), [dateTick]);
  const mem: AppMemorialConfig = {
    badge: memorialConfig?.badge || MEMORIAL_INFO.badge,
    arabicFull: memorialConfig?.arabicFull || MEMORIAL_INFO.arabicFull,
    heading: memorialConfig?.heading || MEMORIAL_INFO.heading,
    name: memorialConfig?.name || MEMORIAL_INFO.name,
    birth: memorialConfig?.birth || MEMORIAL_INFO.birth,
    death: memorialConfig?.death || MEMORIAL_INFO.death,
    prayer: memorialConfig?.prayer || MEMORIAL_INFO.prayer,
    fatihah: memorialConfig?.fatihah || MEMORIAL_INFO.fatihah,
  };
  const birthInfo = splitPlaceDate(mem.birth);
  const deathInfo = splitPlaceDate(mem.death);

  useEffect(() => {
    setGoogleCredentialHandler((credential) => onGoogleCredRef.current(credential));
  }, [onGoogleCredential]);

  useEffect(() => {
    if (cloudAuth.user || !googleBtnRef.current) return;
    let cancelled = false;
    setGsiStatus('loading');
    setGsiNotice('');

    const forceReload = gsiRetryTick > 0;
    ensureGsiScriptLoaded(forceReload).then((loaded) => {
      if (cancelled || !googleBtnRef.current) return;
      if (!loaded) {
        setGsiStatus('unavailable');
        return;
      }
      try {
        const initOk = ensureGsiInitialized(GOOGLE_CLIENT_ID, (credential) =>
          onGoogleCredRef.current(credential)
        );
        if (!initOk) {
          setGsiStatus('unavailable');
          return;
        }
        const availW = googleBtnRef.current.parentElement?.clientWidth || 268;
        const btnW = Math.min(280, Math.max(220, availW));
        const rendered = renderGoogleSignInButton(googleBtnRef.current, {
          theme: themeMode === 'theme-night' ? 'filled_black' : 'outline',
          size: 'large',
          width: btnW,
          onClick: () => setGsiNotice('Membuka jendela login Google...'),
        });
        setGsiStatus(rendered ? 'ready' : 'unavailable');
      } catch {
        setGsiStatus('unavailable');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [cloudAuth.user, themeMode, gsiRetryTick]);

  const todaySec = Number(murottalStats.dailySec[getTodayDateKey()] || 0);
  const weekSec = sumMurottalDays(murottalStats, 7);

  return (
    <div className="h-full overflow-y-auto px-4 py-5">
      <div className="max-w-[820px] mx-auto space-y-5 pb-6">
        <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--ink)]">
          Pengaturan
        </h1>

        {/* Theme & Playback Preferences */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-4"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="space-y-3">
            {(() => {
              const themeOptions: Array<{
                id: ThemeMode;
                label: string;
                bannerBg: string;
                bannerBgEnd: string;
                domeBg: string;
                brandMain: string;
                brandAccent: string;
                skeletonBg: string;
                cardBorder: string;
                activeFrame: string;
              }> = [
                {
                  id: 'default',
                  label: 'Langit & Taman',
                  bannerBg: '#b8e1f5',
                  bannerBgEnd: '#1e5f4d',
                  domeBg: '#fffdf8',
                  brandMain: '#1e5f4d',
                  brandAccent: '#d97736',
                  skeletonBg: 'rgba(229, 185, 76, 0.35)',
                  cardBorder: 'border-[#e7dec8]',
                  activeFrame: 'border-[#2f9e66]',
                },
                {
                  id: 'theme-liquid',
                  label: 'Ocean Sky',
                  bannerBg: '#3b82f6',
                  bannerBgEnd: '#1d4ed8',
                  domeBg: '#f8fbff',
                  brandMain: '#0f172a',
                  brandAccent: '#2563eb',
                  skeletonBg: 'rgba(59, 130, 246, 0.2)',
                  cardBorder: 'border-[#bfdbfe]',
                  activeFrame: 'border-[#2563eb]',
                },
                {
                  id: 'theme-blush',
                  label: 'Blush Pastel',
                  bannerBg: '#fb7185',
                  bannerBgEnd: '#e11d48',
                  domeBg: '#fff9fa',
                  brandMain: '#1e293b',
                  brandAccent: '#e11d48',
                  skeletonBg: 'rgba(225, 29, 72, 0.18)',
                  cardBorder: 'border-[#f4cac6]',
                  activeFrame: 'border-[#e11d48]',
                },
                {
                  id: 'theme-sage',
                  label: 'Soft Sage',
                  bannerBg: '#10b981',
                  bannerBgEnd: '#047857',
                  domeBg: '#f6fcf9',
                  brandMain: '#0f172a',
                  brandAccent: '#059669',
                  skeletonBg: 'rgba(5, 150, 105, 0.2)',
                  cardBorder: 'border-[#a7f3d0]',
                  activeFrame: 'border-[#059669]',
                },
                {
                  id: 'theme-sepia',
                  label: 'Sepia Hangat',
                  bannerBg: '#b45309',
                  bannerBgEnd: '#78350f',
                  domeBg: '#fcf7ec',
                  brandMain: '#271a0c',
                  brandAccent: '#b45309',
                  skeletonBg: 'rgba(146, 64, 14, 0.2)',
                  cardBorder: 'border-[#d9c19a]',
                  activeFrame: 'border-[#92400e]',
                },
                {
                  id: 'theme-night',
                  label: 'Mode Malam',
                  bannerBg: '#1e293b',
                  bannerBgEnd: '#0f172a',
                  domeBg: '#060a12',
                  brandMain: '#f1f5f9',
                  brandAccent: '#fbbf24',
                  skeletonBg: 'rgba(148, 163, 184, 0.28)',
                  cardBorder: 'border-[#64748b]/35',
                  activeFrame: 'border-[#fbbf24]',
                },
              ];
              const current = themeOptions.find((t) => t.id === themeMode) || themeOptions[0];

              return (
                <>
                  <h2 className="text-[14px] font-bold text-[var(--ink)]">
                    Tema Tampilan ·{' '}
                    <span className="text-[var(--primary-ink)]">{current.label}</span>
                  </h2>

                  {/* Compact rounded-rectangle miniature dome preview cards */}
                  <div
                    role="radiogroup"
                    aria-label="Pilihan warna tema tampilan"
                    className="grid grid-cols-3 sm:grid-cols-6 gap-2.5"
                  >
                    {themeOptions.map((opt) => {
                      const active = themeMode === opt.id;
                      const gradId = `la-theme-grad-${opt.id}`;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onSetTheme(opt.id)}
                          className="flex flex-col items-center justify-start gap-1.5 group cursor-pointer focus:outline-none"
                        >
                          <span
                            className={`w-full p-[2.5px] rounded-[14px] border-2 transition-all duration-200 ${
                              active
                                ? `${opt.activeFrame} shadow-sm`
                                : 'border-transparent group-hover:border-[var(--border-strong)]'
                            } group-focus-visible:ring-2 group-focus-visible:ring-[var(--primary-ink)]`}
                          >
                            <span
                              className={`block w-full aspect-[1.45/1] rounded-[10px] border overflow-hidden shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5 ${opt.cardBorder}`}
                            >
                              <svg
                                viewBox="0 0 180 124"
                                className="w-full h-full block"
                                aria-hidden="true"
                                preserveAspectRatio="xMidYMid slice"
                              >
                                <defs>
                                  <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor={opt.bannerBg} />
                                    <stop offset="100%" stopColor={opt.bannerBgEnd} />
                                  </linearGradient>
                                </defs>
                                {/* Banner sky */}
                                <rect width="180" height="124" fill={`url(#${gradId})`} />
                                {/* Scalloped Islamic dome / cloud-arch silhouette */}
                                <path
                                  d="M 8 124 C 6 96, 16 74, 34 73 C 38 56, 52 46, 65 48 C 72 34, 84 28, 90 15 C 96 28, 108 34, 115 48 C 128 46, 142 56, 146 73 C 164 74, 174 96, 172 124 Z"
                                  fill={opt.domeBg}
                                />
                                {/* Brand wordmark */}
                                <text
                                  x="90"
                                  y="76"
                                  textAnchor="middle"
                                  fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                                  fontSize="17"
                                  fontWeight="800"
                                  letterSpacing="-0.4"
                                >
                                  <tspan fill={opt.brandMain}>Lentera</tspan>
                                  <tspan fill={opt.brandAccent}>Ayat</tspan>
                                </text>
                                {/* Subtle miniature content lines */}
                                <rect
                                  x="54"
                                  y="89"
                                  width="72"
                                  height="7"
                                  rx="3.5"
                                  fill={opt.skeletonBg}
                                />
                                <rect
                                  x="66"
                                  y="101"
                                  width="48"
                                  height="7"
                                  rx="3.5"
                                  fill={opt.skeletonBg}
                                />
                              </svg>
                            </span>
                          </span>
                          <span
                            className={`text-[10.5px] sm:text-[11px] leading-snug text-center transition-colors ${
                              active
                                ? 'font-extrabold text-[var(--primary-ink)]'
                                : 'font-semibold text-[var(--ink-muted)] group-hover:text-[var(--ink)]'
                            }`}
                          >
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>

          {/* Sinkronisasi Tema Otomatis (Manual / Terbit–Terbenam / Sistem) */}
          {onSetThemeAutoMode && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-bold text-[var(--ink)]">
                    Sinkronisasi Tema Otomatis
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-muted)]">
                    {themeAutoMode === 'sunset'
                      ? `Otomatis gelap saat matahari terbenam (${sunTimes?.sunset || DEFAULT_SUN_TIMES.sunset}) & terang saat terbit (${sunTimes?.sunrise || DEFAULT_SUN_TIMES.sunrise}).`
                      : themeAutoMode === 'system'
                        ? 'Otomatis mengikuti mode terang / gelap pada sistem HP atau desktop.'
                        : 'Menggunakan tema pilihan secara manual.'}
                  </p>
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label="Sinkronisasi tema otomatis"
                className="grid grid-cols-3 gap-2"
              >
                {(
                  [
                    { id: 'manual', label: 'Manual', icon: <Save className="w-3.5 h-3.5" /> },
                    {
                      id: 'sunset',
                      label: 'Terbit / Terbenam',
                      icon: <Sunrise className="w-3.5 h-3.5" />,
                    },
                    { id: 'system', label: 'Sistem', icon: <Monitor className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((mode) => {
                  const active = themeAutoMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSetThemeAutoMode(mode.id)}
                      className={`rounded-2xl border-2 px-2.5 py-2.5 text-center transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        active
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)] shadow-sm'
                          : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--primary)]'
                      }`}
                    >
                      {mode.icon}
                      <span className="text-[11px] font-bold leading-tight">{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <div>
              <p className="text-[13.5px] font-bold text-[var(--ink)]">
                Lanjut Surat Otomatis
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)]">
                Otomatis memutar surat berikutnya setelah murottal selesai.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleAutoNext}
              className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                autoNextSurah ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              role="switch"
              aria-checked={autoNextSurah}
              aria-label="Lanjut surat otomatis"
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  autoNextSurah ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Adzan & Notifikasi Waktu Sholat */}
        <AdzanSettingsCard
          settings={adzanSettings}
          onChange={onChangeAdzanSettings}
          onTestAdzan={onTestAdzan}
          onToast={onToast}
        />

        {/* Google Login + Cloud Sync */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--primary-ink)]" />
              <h2 className="text-[14px] font-bold text-[var(--ink)]">
                Akun Google &amp; Sinkronisasi Cloud
              </h2>
            </div>
            <span className="text-[11px] font-bold text-[var(--ink-muted)]">
              {cloudAuth.user ? 'Terhubung' : 'Mode Tamu'}
            </span>
          </div>

          {cloudAuth.user ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {isSafeAvatarUrl(cloudAuth.user.picture) ? (
                    <img
                      src={cloudAuth.user.picture}
                      alt={cloudAuth.user.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-[var(--border-subtle)]"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center font-bold">
                      {cloudAuth.user.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-bold text-[var(--ink)] truncate">
                      {cloudAuth.user.name}
                    </p>
                    <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                      {cloudAuth.user.email}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen((v) => !v);
                      setProfileErr('');
                      setProfileMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                    {profileOpen ? 'Tutup Edit Profil' : 'Edit Profil & Foto'}
                  </button>
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    Sinkronkan
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Keluar
                  </button>
                </div>
              </div>

              {(hasCommentBan || hasDmBan) && (
                <div className="rounded-2xl border border-rose-400/45 bg-rose-500/10 px-3.5 py-2.5 text-[11.5px] text-rose-700 dark:text-rose-200 flex items-start gap-2.5">
                  <Ban className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    {hasCommentBan && (
                      <p className="font-bold">
                        Komentar dibatasi hingga {formatBanExpiryId(commentBanUntil)}.
                      </p>
                    )}
                    {hasDmBan && (
                      <p className="font-bold">
                        Pesan langsung dibatasi hingga {formatBanExpiryId(dmBanUntil)}.
                      </p>
                    )}
                    {mod?.banReason && <p className="opacity-85">Alasan: {mod.banReason}</p>}
                  </div>
                </div>
              )}

              {profileOpen && (
                <form
                  onSubmit={handleSaveProfile}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center gap-4">
                    {isSafeAvatarUrl(profileUrlInput.trim() || profilePic) ? (
                      <img
                        src={profileUrlInput.trim() || profilePic}
                        alt="Pratinjau foto profil"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-2xl object-cover border border-[var(--border-subtle)] shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center font-bold text-xl shrink-0">
                        {(profileName || 'P').trim().slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="space-y-1.5 flex-1 min-w-[200px]">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAvatarFileChange}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white px-3 py-1.5 text-[11.5px] font-bold cursor-pointer hover:opacity-95"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Unggah Foto
                        </button>
                        {(profilePic || profileUrlInput) && (
                          <button
                            type="button"
                            disabled={profileSaving}
                            onClick={handleRemoveAvatar}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 px-3 py-1.5 text-[11.5px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus Foto
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={profileUrlInput}
                        onChange={(e) => setProfileUrlInput(e.target.value)}
                        placeholder="Atau tempel URL foto https:// (opsional)"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="la-profile-name"
                        className="text-xs font-bold text-[var(--ink)]"
                      >
                        Nama Pengguna
                      </label>
                      <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                        {cloudAuth.user.isAdmin
                          ? 'Admin: tanpa batas'
                          : !comm.allowUsernameChange
                            ? 'Ganti nama dinonaktifkan Admin'
                            : `Sisa kuota: ${nameRemaining}/${nameLimit} ${periodLabel}`}
                      </span>
                    </div>
                    <input
                      id="la-profile-name"
                      type="text"
                      maxLength={40}
                      value={profileName}
                      disabled={!canRename}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Masukkan nama pengguna"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--primary)] disabled:opacity-60"
                    />
                  </div>

                  {profileErr && (
                    <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-300">
                      {profileErr}
                    </p>
                  )}
                  {profileMsg && (
                    <p className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {profileMsg}
                    </p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileName(cloudAuth.user?.name || '');
                        setProfilePic(cloudAuth.user?.picture || '');
                        setProfileUrlInput('');
                        setProfileOpen(false);
                      }}
                      className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--ink-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {profileSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Simpan Profil
                    </button>
                  </div>
                </form>
              )}

              <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                {syncStatus || 'Seluruh data bacaan, penanda, khatam, tasbih, murottal, dzikir, dan preferensi tersinkronisasi otomatis ke server cloud.'}
              </p>
              {isAdmin && onOpenAdmin && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <span className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                    Akun Anda memiliki akses pengelola aplikasi.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-goldLight px-3.5 py-1.5 text-xs font-bold cursor-pointer transition shrink-0"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Admin Panel
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[12px] text-[var(--ink-muted)] leading-relaxed">
                Masuk dengan akun Google untuk menyinkronkan data bacaan, penanda, khatam, tasbih, murottal, dzikir kustom, dan pengaturan secara otomatis di berbagai perangkat.
              </p>

              <div className="space-y-2.5">
                <div className="relative z-10 isolate [transform:translateZ(0)] min-h-[44px] flex items-center">
                  <div ref={googleBtnRef} className="min-h-[44px] w-full max-w-[280px]" />
                </div>

                {gsiStatus === 'loading' && (
                  <p className="text-[11.5px] text-[var(--ink-muted)] animate-pulse">
                    Memuat tombol Login Google...
                  </p>
                )}

                {gsiStatus === 'ready' && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setGsiNotice('');
                        triggerGooglePrompt((msg) => setGsiNotice(msg));
                      }}
                      className="font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                    >
                      Tombol tidak merespon? Coba login alternatif
                    </button>
                    <button
                      type="button"
                      onClick={() => setGsiRetryTick((n) => n + 1)}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Muat ulang
                    </button>
                  </div>
                )}

                {gsiStatus === 'unavailable' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setGsiRetryTick((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer hover:border-[var(--primary)]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Muat Ulang Tombol Google
                    </button>
                  </div>
                )}

                {gsiNotice && (
                  <p className="text-[11px] font-medium la-amber-text leading-relaxed">
                    {gsiNotice}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* User Panel: Own Stats, Friends & Requests, and Blocked Users */}
        {cloudAuth.user && onOpenUserProfile && (
          <UserSocialPanel
            cloudAuth={cloudAuth}
            refreshKey={socialRefreshKey}
            initialSubTab={socialInitialSubTab}
            onOpenUserProfile={onOpenUserProfile}
            onToast={(m) => onToast?.(m)}
          />
        )}

        {/* Compact link to dedicated Statistik & Khatam tab */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-[var(--ink)]">
                Statistik &amp; Progres Khatam
              </h2>
              <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                Murottal 7 hari: <strong className="text-[var(--ink)] tabular-nums">{formatDurationCompact(weekSec)}</strong>
                {' · '}Hari ini: <strong className="text-[var(--ink)] tabular-nums">{formatDurationCompact(todaySec)}</strong>
                {' · '}Dzikir Hari Ini: <strong className="text-[var(--primary-ink)] tabular-nums">{getTodayDzikirCount(tasbih).toLocaleString('id-ID')}</strong>
                {' · '}Total Dzikir: <strong className="text-[var(--ink)] tabular-nums">{tasbih.lifetimeTotal.toLocaleString('id-ID')}</strong>
                {customDzikirCount > 0 ? ` · ${customDzikirCount} dzikir kustom` : ''}
                {globalStats.totalUsers > 0 ? ` · ${globalStats.totalUsers.toLocaleString('id-ID')} jamaah` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshGlobalStats}
              aria-label="Segarkan statistik"
              className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {onOpenStats && (
              <button
                type="button"
                onClick={onOpenStats}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white px-4 py-2 text-xs font-bold cursor-pointer hover:opacity-95 transition"
              >
                Lihat Statistik
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>

        {/* Memorial Dedication Card */}
        <section
          className="relative rounded-3xl px-5 py-7 sm:p-8 text-center overflow-hidden"
          style={{
            background:
              'linear-gradient(155deg, #165242 0%, #124638 52%, #0b3228 100%)',
            border: '1.5px solid rgba(217, 158, 50, 0.45)',
            boxShadow:
              '0 16px 36px rgba(11, 50, 40, 0.24), inset 0 1px 0 rgba(243, 208, 130, 0.16)',
          }}
        >
          {/* Subtle inner gilded frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-[18px]"
            style={{ border: '1px solid rgba(212, 175, 55, 0.22)' }}
          />

          <div className="relative z-10 max-w-[440px] mx-auto">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#fde68a] mb-3">
              {mem.badge}
            </p>

            <p
              dir="rtl"
              className="font-arabic text-[22px] sm:text-[25px] leading-[1.8] text-[#f3e5ab] mb-3"
            >
              {mem.arabicFull}
            </p>

            <p className="font-amiri text-[16px] sm:text-[18px] text-[#e2c275] leading-tight">
              {mem.heading}
            </p>
            <h3
              className="text-[22px] sm:text-[25px] font-bold text-[#fdfbf6] tracking-tight whitespace-nowrap mt-0.5 mb-5"
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                textShadow: '0 2px 12px rgba(217, 158, 50, 0.28)',
              }}
            >
              {mem.name}
            </h3>

            {/* Symmetrical Birth & Passing Box */}
            <div
              className="grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5"
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(212, 175, 55, 0.3)',
              }}
            >
              <div className="px-3 py-3 text-center">
                <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                  Lahir
                </span>
                {birthInfo.place && (
                  <span className="block text-[11.5px] font-semibold text-slate-300 leading-tight">
                    {birthInfo.place}
                  </span>
                )}
                <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                  {birthInfo.date}
                </span>
              </div>
              <div
                className="px-3 py-3 text-center"
                style={{ borderLeft: '1px solid rgba(212, 175, 55, 0.25)' }}
              >
                <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                  Wafat
                </span>
                {deathInfo.place && (
                  <span className="block text-[11.5px] font-semibold text-slate-300 leading-tight">
                    {deathInfo.place}
                  </span>
                )}
                <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                  {deathInfo.date}
                </span>
              </div>
            </div>

            {/* Automatic Hari Mengenang Counter */}
            {!memorial.isUpcoming && (
              <div
                className="py-2.5 px-4 mb-5"
                style={{
                  borderTop: '1px solid rgba(212, 175, 55, 0.28)',
                  borderBottom: '1px solid rgba(212, 175, 55, 0.28)',
                }}
              >
                <p className="text-[14px] font-extrabold text-[#fde68a] tracking-wide tabular-nums">
                  {memorial.milestone
                    ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                    : `Mengenang Hari ke-${memorial.dayCount}`}
                </p>
                <p className="text-[11.5px] font-medium text-slate-300/90 mt-0.5 tabular-nums">
                  {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
                </p>
              </div>
            )}

            <p className="text-[12.5px] leading-[1.7] text-slate-300 italic max-w-[360px] mx-auto">
              &ldquo;{mem.prayer}&rdquo;
            </p>
            <p className="mt-3.5 text-[11.5px] font-bold text-[#fde68a]">
              {mem.fatihah}
            </p>
            <button
              type="button"
              onClick={onReopenCover}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/50 bg-white/5 hover:bg-white/12 px-5 py-2 text-[12px] font-bold text-[#fde68a] cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Lihat Sampul Mushaf
            </button>
          </div>
        </section>

        {/* Download Brand Logo (PNG / SVG) */}
        <section
          className="rounded-3xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo className="w-14 h-14 rounded-[25%] shadow-md" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--primary-ink)]">
                Unduh Logo LenteraAyat
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Simpan ikon resmi lentera &amp; ayat dalam format PNG tajam (latar sudut transparan) atau SVG asli.
              </p>
              {logoNotice && (
                <p className="text-[11px] font-semibold text-[var(--primary-ink)] mt-1">
                  {logoNotice}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloadingLogo !== null}
              onClick={() => handleDownloadLogoPng(512)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-teal-300/60 px-3.5 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer disabled:opacity-60 transition"
            >
              <Download className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
              {downloadingLogo === 512 ? 'Menyiapkan...' : 'PNG 512px'}
            </button>
            <button
              type="button"
              disabled={downloadingLogo !== null}
              onClick={() => handleDownloadLogoPng(1024)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingLogo === 1024 ? 'Menyiapkan...' : 'PNG 1024px'}
            </button>
            <a
              href="/favicon.svg"
              download="logo-lenteraayat.svg"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-teal-300/60 px-3 py-2 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] transition"
            >
              SVG
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
