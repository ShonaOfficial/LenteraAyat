import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Clock,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AdminOverviewData,
  AppAnnouncement,
  AppChangelog,
  AppConfig,
  CloudAuth,
} from '../types';
import { fetchAdminOverview, saveAdminSettings } from '../utils/cloudSync';
import { formatDurationCompact } from '../utils/helpers';

interface AdminPanelViewProps {
  cloudAuth: CloudAuth;
  isAdmin: boolean;
  onConfigUpdated: (config: AppConfig) => void;
  onBack: () => void;
  onOpenAccount: () => void;
  onToast: (msg: string) => void;
}

type AdminSection = 'overview' | 'announcement' | 'changelog';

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
    version: '1.0.0',
    items: [],
  });
  const [newLogTitle, setNewLogTitle] = useState('');
  const [newLogDesc, setNewLogDesc] = useState('');

  const loadOverview = useCallback(async () => {
    if (!cloudAuth.token || !isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchAdminOverview(cloudAuth.token);
      setData(res);
      setAnnouncement(res.announcement);
      setChangelog(res.changelog);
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
      onConfigUpdated(updated);
      onToast('Pengumuman beranda berhasil diperbarui');
    } catch {
      onToast('Gagal menyimpan pengumuman ke server');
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
      items: [{ title: t, desc: newLogDesc.trim() }, ...prev.items].slice(0, 20),
    }));
    setNewLogTitle('');
    setNewLogDesc('');
  };

  const handleSaveChangelog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token) return;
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
                Kelola statistik pengguna, pengumuman beranda, dan catatan pembaruan.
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
            { id: 'announcement' as AdminSection, label: 'Pengumuman Beranda', Icon: Megaphone },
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
              label: 'Dzikir Kustom',
              value: data ? data.totalCustomDzikir.toLocaleString('id-ID') : '—',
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
            <div>
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Kelola Apa yang Baru
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Atur nomor versi dan daftar catatan perubahan yang muncul pada sidebar serta dialog Apa yang Baru.
              </p>
            </div>

            <label className="block space-y-1 max-w-[200px]">
              <span className="text-xs font-bold text-[var(--ink)]">Nomor Versi</span>
              <input
                type="text"
                maxLength={24}
                value={changelog.version}
                onChange={(e) => setChangelog((p) => ({ ...p, version: e.target.value }))}
                placeholder="1.0.0"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
              />
            </label>

            {/* Add New Entry */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
              <p className="text-xs font-bold text-[var(--primary-ink)]">Tambah Catatan Baru</p>
              <input
                type="text"
                maxLength={120}
                value={newLogTitle}
                onChange={(e) => setNewLogTitle(e.target.value)}
                placeholder="Judul pembaruan (misal: Kontrol Volume Audio)"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
              />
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
                className="inline-flex items-center gap-1 rounded-xl border border-emeraldDeep text-emeraldDeep hover:bg-emeraldDeep hover:text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambahkan ke Daftar
              </button>
            </div>

            {/* Entry List */}
            {changelog.items.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] text-center py-4 rounded-2xl border border-dashed border-[var(--border-subtle)]">
                Belum ada catatan pembaruan. Tambahkan di atas atau biarkan kosong untuk status reset.
              </p>
            ) : (
              <ul className="space-y-2">
                {changelog.items.map((item, idx) => (
                  <li
                    key={`${item.title}-${idx}`}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--primary-ink)]">
                        {item.title}
                      </p>
                      {item.desc && (
                        <p className="text-xs text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                          {item.desc}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setChangelog((p) => ({
                          ...p,
                          items: p.items.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer shrink-0"
                      aria-label="Hapus catatan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setChangelog((p) => ({ ...p, items: [] }))}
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
