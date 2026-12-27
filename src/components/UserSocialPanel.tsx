import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Heart,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Settings,
  Shield,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  BlockedUserItem,
  CloudAuth,
  FriendsOverview,
  PublicUserProfile,
  UserProfileStats,
  UserSocialSettings,
} from '../types';
import { extractApiErrorMessage, formatRelativeTimeId, isSafeAvatarUrl } from '../utils/avatar';
import {
  fetchBlockedUsers,
  fetchFriendsOverview,
  fetchUserProfileDetail,
  respondFriendRequest,
  searchUsersDirectory,
  setUserBlockStatus,
  updateFriendsSettings,
} from '../utils/cloudSync';
import { formatDurationCompact } from '../utils/helpers';

type SocialSubTab = 'stats' | 'friends' | 'blocked';

interface UserSocialPanelProps {
  cloudAuth: CloudAuth;
  refreshKey?: number;
  initialSubTab?: SocialSubTab;
  onOpenUserProfile: (profile: PublicUserProfile) => void;
  onToast: (msg: string) => void;
}

function MiniAvatar({ name, picture }: { name: string; picture?: string }) {
  if (isSafeAvatarUrl(picture)) {
    return (
      <img
        src={picture}
        alt={name}
        referrerPolicy="no-referrer"
        className="w-9 h-9 rounded-xl object-cover border border-[var(--border-subtle)] shrink-0"
      />
    );
  }
  return (
    <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary-ink)] font-bold text-xs flex items-center justify-center shrink-0">
      {(name || 'P').trim().slice(0, 1).toUpperCase()}
    </div>
  );
}

export function UserSocialPanel({
  cloudAuth,
  refreshKey = 0,
  initialSubTab = 'stats',
  onOpenUserProfile,
  onToast,
}: UserSocialPanelProps) {
  const [subTab, setSubTab] = useState<SocialSubTab>(initialSubTab);
  const [myStats, setMyStats] = useState<UserProfileStats | null>(null);
  const [friendsData, setFriendsData] = useState<FriendsOverview>({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    counts: { friends: 0, incoming: 0, outgoing: 0 },
  });
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const [friendSettings, setFriendSettings] = useState<UserSocialSettings>({
    allowFriendRequests: true,
    statsVisibility: 'public',
  });
  const [showFriendSettings, setShowFriendSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [friendFilter, setFriendFilter] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadAll = useCallback(async () => {
    if (!cloudAuth.token) return;
    setLoading(true);
    try {
      const [meRes, frRes, blkRes] = await Promise.all([
        fetchUserProfileDetail(cloudAuth.token),
        fetchFriendsOverview(cloudAuth.token),
        fetchBlockedUsers(cloudAuth.token),
      ]);
      setMyStats(meRes.stats);
      setFriendsData(frRes);
      if (frRes.settings) setFriendSettings(frRes.settings);
      setBlockedUsers(blkRes);
    } catch {
      // Keep previous data silently on transient errors
    } finally {
      setLoading(false);
    }
  }, [cloudAuth.token]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshKey]);

  useEffect(() => {
    if (subTab !== 'friends' || !cloudAuth.token) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      setSearching(true);
      searchUsersDirectory(cloudAuth.token, q)
        .then((users) => setSearchResults(users))
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false));
    }, 280);
    return () => window.clearTimeout(t);
  }, [subTab, searchQuery, cloudAuth.token]);

  if (!cloudAuth.token || !cloudAuth.user) return null;

  const handleFriendRespond = async (
    userId: string,
    action: 'accept' | 'decline' | 'cancel' | 'remove'
  ) => {
    setBusyId(userId);
    try {
      await respondFriendRequest(cloudAuth.token, userId, action);
      if (action === 'accept') onToast('Permintaan pertemanan diterima.');
      else if (action === 'decline') onToast('Permintaan pertemanan ditolak.');
      else if (action === 'cancel') onToast('Permintaan pertemanan dibatalkan.');
      else onToast('Teman dihapus dari daftar.');
      await loadAll();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal memperbarui pertemanan.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (user: BlockedUserItem) => {
    setBusyId(user.id);
    try {
      await setUserBlockStatus(cloudAuth.token, user.id, 'unblock');
      onToast(`Blokir untuk ${user.name} telah dibuka.`);
      await loadAll();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal membuka blokir pengguna.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateFriendSettings = async (patch: Partial<UserSocialSettings>) => {
    const next: UserSocialSettings = { ...friendSettings, ...patch };
    setSavingSettings(true);
    try {
      const saved = await updateFriendsSettings(cloudAuth.token, next);
      setFriendSettings(saved);
      onToast('Pengaturan teman berhasil disimpan.');
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menyimpan pengaturan teman.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const visibleFriends = friendFilter.trim()
    ? friendsData.friends.filter((f) =>
        f.name.toLowerCase().includes(friendFilter.trim().toLowerCase())
      )
    : friendsData.friends;

  return (
    <section
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-4"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--primary-ink)]" />
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Panel Pengguna &amp; Komunitas
          </h2>
        </div>

        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          aria-label="Segarkan data sosial"
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          Segarkan
        </button>
      </div>

      {/* Sub-tab switch */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1">
        <button
          type="button"
          onClick={() => setSubTab('stats')}
          className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer transition ${
            subTab === 'stats'
              ? 'bg-[var(--primary)] text-white shadow-sm'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          Aktivitas Saya
        </button>
        <button
          type="button"
          onClick={() => setSubTab('friends')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer transition ${
            subTab === 'friends'
              ? 'bg-[var(--primary)] text-white shadow-sm'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          Teman ({friendsData.counts.friends})
          {friendsData.counts.incoming > 0 && (
            <span className="animate-badge-pulse-amber min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-extrabold flex items-center justify-center">
              {friendsData.counts.incoming}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('blocked')}
          className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer transition ${
            subTab === 'blocked'
              ? 'bg-[var(--primary)] text-white shadow-sm'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          Diblokir ({blockedUsers.length})
        </button>
      </div>

      {/* 1. Aktivitas Saya (Summary Metrics) */}
      {subTab === 'stats' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-center">
              <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--ink-muted)]">
                <Users className="w-3.5 h-3.5 text-emerald-500" />
                Jumlah Teman
              </div>
              <p className="text-xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
                {(myStats?.friendsCount ?? friendsData.counts.friends).toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-center">
              <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--ink-muted)]">
                <MessageCircle className="w-3.5 h-3.5 text-sky-500" />
                Komentar
              </div>
              <p className="text-xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
                {(myStats?.commentsGivenCount ?? 0).toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-center">
              <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--ink-muted)]">
                <Heart className="w-3.5 h-3.5 text-rose-500" />
                Like Diberikan
              </div>
              <p className="text-xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
                {(myStats?.likesGivenCount ?? 0).toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-center">
              <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--ink-muted)]">
                <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                Doa/Dzikir Kustom
              </div>
              <p className="text-xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
                {(myStats?.customDzikirCount ?? 0).toLocaleString('id-ID')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)] pt-1">
            <span>
              Total dzikir cloud:{' '}
              <strong className="text-[var(--ink)] tabular-nums">
                {(myStats?.totalDzikir ?? 0).toLocaleString('id-ID')}
              </strong>
              {' · '}Murottal:{' '}
              <strong className="text-[var(--ink)] tabular-nums">
                {formatDurationCompact(myStats?.murotalSeconds ?? 0)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                if (cloudAuth.user?.id) {
                  onOpenUserProfile({
                    id: cloudAuth.user.id,
                    name: cloudAuth.user.name,
                    picture: cloudAuth.user.picture || '',
                    isAdmin: cloudAuth.user.isAdmin,
                  });
                }
              }}
              className="font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
            >
              Pratinjau Profil Saya &rarr;
            </button>
          </div>
        </div>
      )}

      {/* 2. Teman, Permintaan Pertemanan & Pengaturan Teman */}
      {subTab === 'friends' && (
        <div className="space-y-4">
          {/* Quick toolbar: search + toggle Pengaturan Teman */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari pengguna untuk kunjungi profil atau tambah teman..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] pl-9 pr-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFriendSettings((v) => !v)}
                aria-expanded={showFriendSettings}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition shrink-0 ${
                  showFriendSettings
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pengaturan</span>
              </button>
            </div>

            {showFriendSettings && (
              <div className="animate-notif-slide-in rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--ink)]">
                      Izinkan Permintaan Teman
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                      Nonaktifkan jika tidak ingin menerima permintaan pertemanan baru.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={friendSettings.allowFriendRequests}
                    disabled={savingSettings}
                    onClick={() =>
                      handleUpdateFriendSettings({
                        allowFriendRequests: !friendSettings.allowFriendRequests,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                      friendSettings.allowFriendRequests ? 'bg-emerald-500' : 'bg-black/30'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        friendSettings.allowFriendRequests ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-subtle)]/70 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--ink)]">
                      Privasi Statistik Profil
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                      Atur siapa yang dapat melihat statistik dzikir, murottal &amp; aktivitas Anda.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-black/15 p-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => handleUpdateFriendSettings({ statsVisibility: 'public' })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition disabled:opacity-50 ${
                        friendSettings.statsVisibility === 'public'
                          ? 'bg-[var(--primary)] text-white shadow-sm'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => handleUpdateFriendSettings({ statsVisibility: 'friends' })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition disabled:opacity-50 ${
                        friendSettings.statsVisibility === 'friends'
                          ? 'bg-[var(--primary)] text-white shadow-sm'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Hanya Teman
                    </button>
                  </div>
                </div>
              </div>
            )}

            {searching && (
              <div className="text-[11.5px] text-[var(--ink-muted)] flex items-center gap-1.5 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Mencari pengguna...
              </div>
            )}

            {searchQuery.trim() && !searching && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {searchResults.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--ink-muted)] px-1">
                    Tidak ada pengguna ditemukan.
                  </p>
                ) : (
                  searchResults.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onOpenUserProfile(u)}
                      className="w-full flex items-center justify-between gap-2.5 p-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] text-left cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MiniAvatar name={u.name} picture={u.picture} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--ink)] truncate flex items-center gap-1">
                            {u.name}
                            {u.isAdmin && <Shield className="w-3 h-3 text-amber-400 shrink-0" />}
                          </p>
                          <p className="text-[10.5px] text-[var(--ink-muted)]">
                            Ketuk untuk kunjungi profil &amp; statistik
                          </p>
                        </div>
                      </div>
                      <UserPlus className="w-4 h-4 text-[var(--primary-ink)] shrink-0" />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Incoming Requests */}
          {friendsData.incomingRequests.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                Permintaan Masuk ({friendsData.incomingRequests.length})
              </p>
              <div className="space-y-2">
                {friendsData.incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(req)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <MiniAvatar name={req.name} picture={req.picture} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--ink)] truncate">{req.name}</p>
                        <p className="text-[10.5px] text-[var(--ink-muted)]">
                          {formatRelativeTimeId(req.since)}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleFriendRespond(req.id, 'accept')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Terima
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleFriendRespond(req.id, 'decline')}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink-muted)] hover:text-rose-500 cursor-pointer disabled:opacity-60"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Outgoing Requests */}
          {friendsData.outgoingRequests.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Menunggu Konfirmasi ({friendsData.outgoingRequests.length})
              </p>
              <div className="space-y-1.5">
                {friendsData.outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(req)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <MiniAvatar name={req.name} picture={req.picture} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--ink)] truncate">{req.name}</p>
                        <p className="text-[10.5px] text-[var(--ink-muted)]">
                          Dikirim {formatRelativeTimeId(req.since)}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleFriendRespond(req.id, 'cancel')}
                      className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink-muted)] hover:text-rose-500 cursor-pointer disabled:opacity-60"
                    >
                      Batalkan
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Accepted Friends */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Daftar Teman ({friendsData.friends.length})
              </p>
              {friendsData.friends.length > 3 && (
                <input
                  type="text"
                  value={friendFilter}
                  onChange={(e) => setFriendFilter(e.target.value)}
                  placeholder="Filter nama teman..."
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[11px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                />
              )}
            </div>
            {friendsData.friends.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-3 text-center">
                Belum ada teman. Cari nama pengguna di atas atau ketuk nama pengguna di komentar doa/dzikir.
              </p>
            ) : visibleFriends.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-3 text-center">
                Tidak ada teman yang cocok dengan pencarian.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visibleFriends.map((fr) => (
                  <div
                    key={fr.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(fr)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
                    >
                      <MiniAvatar name={fr.name} picture={fr.picture} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--ink)] truncate flex items-center gap-1">
                          {fr.name}
                          {fr.isAdmin && <Shield className="w-3 h-3 text-amber-400 shrink-0" />}
                        </p>
                        <p className="text-[10.5px] text-[var(--ink-muted)]">Kunjungi profil</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === fr.id}
                      onClick={() => handleFriendRespond(fr.id, 'remove')}
                      aria-label={`Hapus teman ${fr.name}`}
                      className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Daftar Pengguna yang Diblokir */}
      {subTab === 'blocked' && (
        <div className="space-y-2">
          {blockedUsers.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <Ban className="w-7 h-7 text-[var(--ink-muted)] opacity-40 mx-auto" />
              <p className="text-xs font-semibold text-[var(--ink)]">
                Tidak ada pengguna yang diblokir
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Pengguna yang Anda blokir akan muncul di sini dan dapat dibuka kembali kapan saja.
              </p>
            </div>
          ) : (
            blockedUsers.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MiniAvatar name={u.name} picture={u.picture} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--ink)] truncate">{u.name}</p>
                    <p className="text-[10.5px] text-[var(--ink-muted)]">
                      Diblokir {formatRelativeTimeId(u.blockedAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === u.id}
                  onClick={() => handleUnblock(u)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {busyId === u.id && <Loader2 className="w-3 h-3 animate-spin" />}
                  Buka Blokir
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
