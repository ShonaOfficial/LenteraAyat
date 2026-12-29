import { useEffect, useState } from 'react';
import {
  Ban,
  BookMarked,
  BookOpen,
  Flag,
  Headphones,
  Heart,
  Loader2,
  MessageCircle,
  MessageSquare,
  Shield,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CloudAuth,
  FriendStatus,
  PublicUserProfile,
  UserProfileDetail,
} from '../../types';
import { extractApiErrorMessage, isSafeAvatarUrl } from '../../utils/avatar';
import {
  fetchUserProfileDetail,
  reportUserProfile,
  respondFriendRequest,
  sendFriendRequest,
  setUserBlockStatus,
} from '../../utils/cloudSync';
import { formatDurationCompact } from '../../utils/helpers';

interface UserProfileModalProps {
  profile: PublicUserProfile | null;
  cloudAuth: CloudAuth;
  dmEnabled?: boolean;
  onClose: () => void;
  onStartMessage: (profile: PublicUserProfile) => void;
  onRequireLogin: () => void;
  onRelationshipChanged?: () => void;
  onToast: (msg: string) => void;
}

const REPORT_REASONS = [
  'Nama pengguna tidak pantas',
  'Foto profil tidak pantas',
  'Spam atau penipuan',
  'Pelecehan atau ujaran kebencian',
];

export function UserProfileModal({
  profile,
  cloudAuth,
  dmEnabled = true,
  onClose,
  onStartMessage,
  onRequireLogin,
  onRelationshipChanged,
  onToast,
}: UserProfileModalProps) {
  const [detail, setDetail] = useState<UserProfileDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!profile) {
      setDetail(null);
      return;
    }
    if (!cloudAuth.token) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchUserProfileDetail(cloudAuth.token, profile.id)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile, cloudAuth.token]);

  if (!profile) return null;

  const displayProfile = detail?.profile || profile;
  const isSelf =
    detail?.relationship.isSelf ??
    Boolean(cloudAuth.user?.id && cloudAuth.user.id === profile.id);
  const friendStatus: FriendStatus = detail?.relationship.friendStatus || 'none';
  const blockedByMe = Boolean(detail?.relationship.blockedByMe);
  const blockedMe = Boolean(detail?.relationship.blockedMe);
  const stats = detail?.stats || null;
  const canShowImg = isSafeAvatarUrl(displayProfile.picture);
  const initial = (displayProfile.name || 'P').trim().slice(0, 1).toUpperCase();

  const handleClose = () => {
    setReportOpen(false);
    setCustomNote('');
    setSelectedReason(REPORT_REASONS[0]);
    onClose();
  };

  const ensureLoggedIn = () => {
    if (!cloudAuth.token || !cloudAuth.user) {
      handleClose();
      onRequireLogin();
      return false;
    }
    return true;
  };

  const refreshProfile = async () => {
    if (!cloudAuth.token || !profile) return;
    try {
      const updated = await fetchUserProfileDetail(cloudAuth.token, profile.id);
      setDetail(updated);
    } catch {
      // Ignore refresh failure
    }
  };

  const handleMessageClick = () => {
    if (!ensureLoggedIn()) return;
    if (blockedByMe || blockedMe) {
      onToast('Tidak dapat mengirim pesan karena salah satu akun sedang diblokir.');
      return;
    }
    const target = displayProfile;
    handleClose();
    onStartMessage(target);
  };

  const handleFriendAction = async (
    action: 'request' | 'accept' | 'decline' | 'cancel' | 'remove'
  ) => {
    if (!ensureLoggedIn()) return;
    setActionBusy(true);
    try {
      if (action === 'request') {
        const res = await sendFriendRequest(cloudAuth.token, profile.id);
        onToast(
          res.friendStatus === 'friends'
            ? `Sekarang berteman dengan ${displayProfile.name}.`
            : 'Permintaan pertemanan dikirim.'
        );
      } else {
        await respondFriendRequest(cloudAuth.token, profile.id, action);
        if (action === 'accept') onToast(`Pertemanan dengan ${displayProfile.name} diterima.`);
        else if (action === 'decline') onToast('Permintaan pertemanan ditolak.');
        else if (action === 'cancel') onToast('Permintaan pertemanan dibatalkan.');
        else onToast(`${displayProfile.name} dihapus dari daftar teman.`);
      }
      await refreshProfile();
      onRelationshipChanged?.();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal memperbarui status pertemanan.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!ensureLoggedIn()) return;
    setActionBusy(true);
    try {
      const nextAction = blockedByMe ? 'unblock' : 'block';
      await setUserBlockStatus(cloudAuth.token, profile.id, nextAction);
      onToast(
        nextAction === 'block'
          ? `${displayProfile.name} telah diblokir.`
          : `Blokir untuk ${displayProfile.name} telah dibuka.`
      );
      await refreshProfile();
      onRelationshipChanged?.();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal mengubah status blokir.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!ensureLoggedIn()) return;
    const reasonText = customNote.trim()
      ? `${selectedReason} — ${customNote.trim()}`
      : selectedReason;
    setSubmitting(true);
    try {
      await reportUserProfile(cloudAuth.token, profile.id, reasonText);
      onToast('Laporan profil terkirim ke Admin.');
      handleClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      onToast(msg && msg.length < 120 ? msg : 'Gagal mengirim laporan profil.');
    } finally {
      setSubmitting(false);
    }
  };

  const joinedLabel = displayProfile.createdAt
    ? new Date(displayProfile.createdAt).toLocaleDateString('id-ID', {
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Profil ${displayProfile.name}`}
    >
      <div
        className="glass-panel rounded-3xl w-full max-w-md max-h-[88vh] overflow-y-auto p-5 border border-[var(--border-subtle)] shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {canShowImg ? (
              <img
                src={displayProfile.picture}
                alt={displayProfile.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-[var(--border-subtle)] shrink-0"
              />
            ) : (
              <div
                className="w-14 h-14 rounded-2xl font-bold text-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
              >
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-base font-bold text-[var(--ink)] truncate">
                  {displayProfile.name}
                </h3>
                {displayProfile.isAdmin && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/35">
                    <Shield className="w-2.5 h-2.5" />
                    Admin
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {isSelf
                  ? 'Profil Anda'
                  : joinedLabel
                    ? `Bergabung ${joinedLabel}`
                    : 'Anggota Lentera Ayat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup profil"
            className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status banner when blocked */}
        {(blockedByMe || blockedMe) && (
          <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 flex items-center gap-2">
            <Ban className="w-4 h-4 shrink-0" />
            <span>
              {blockedByMe
                ? 'Anda memblokir pengguna ini. Buka blokir untuk kembali berteman atau berkirim pesan.'
                : 'Pengguna ini membatasi akses profil dan interaksinya.'}
            </span>
          </div>
        )}

        {/* Privacy banner when stats are restricted to friends */}
        {!blockedByMe && !blockedMe && !reportOpen && detail?.relationship.statsHiddenByPrivacy && !stats && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-black/15 px-3.5 py-3 text-xs text-[var(--ink-muted)] text-center">
            Statistik pengguna ini hanya ditampilkan untuk teman.
          </div>
        )}

        {/* Guest prompt to view full stats */}
        {!cloudAuth.token && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-black/15 px-3.5 py-3 text-center space-y-2">
            <p className="text-xs text-[var(--ink-muted)]">
              Masuk untuk melihat statistik ibadah, menambah teman, atau memblokir pengguna.
            </p>
            <button
              type="button"
              onClick={() => {
                handleClose();
                onRequireLogin();
              }}
              className="btn-gold-neu px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Masuk Sekarang
            </button>
          </div>
        )}

        {/* Loading indicator */}
        {cloudAuth.token && loading && !detail && (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Memuat profil &amp; statistik...
          </div>
        )}

        {/* Full Visited Stats Grid */}
        {stats && !reportOpen && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-300" />
                  Dzikir
                </div>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {stats.totalDzikir.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Headphones className="w-3 h-3 text-teal-700 dark:text-teal-300" />
                  Murottal
                </div>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {formatDurationCompact(stats.murotalSeconds)}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Users className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                  Teman
                </div>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {stats.friendsCount.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <MessageCircle className="w-3 h-3 text-sky-700 dark:text-sky-300" />
                  Komentar
                </div>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {stats.commentsGivenCount.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Heart className="w-3 h-3 text-rose-600 dark:text-rose-300" />
                  Like
                </div>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {stats.likesGivenCount.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <BookOpen className="w-3 h-3 text-orange-700 dark:text-amber-200" />
                  Kustom
                </div>
                <p className="text-base font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                  {stats.customDzikirCount.toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            {(stats.bookmarkCount > 0 || stats.lastRead) && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                  <BookMarked className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                  {stats.bookmarkCount} Penanda Ayat
                </span>
                {stats.lastRead && (
                  <span className="font-semibold text-[var(--ink)] truncate">
                    Terakhir: {stats.lastRead.surahName || `Surah ${stats.lastRead.surahNo}`}{' '}
                    Ayat {stats.lastRead.ayatNo}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Social Actions */}
        {!isSelf && !reportOpen && cloudAuth.token && (
          <div className="space-y-2.5 pt-1">
            {/* Friend Controls */}
            {!blockedByMe && !blockedMe && (
              <div className="flex gap-2">
                {friendStatus === 'none' &&
                  (detail?.relationship.allowFriendRequests === false ? (
                    <div className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] text-center">
                      Permintaan teman dinonaktifkan
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleFriendAction('request')}
                      className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold bg-[#1e5f4d] hover:bg-[#174d3e] text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                    >
                      {actionBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      Tambah Teman
                    </button>
                  ))}
                {friendStatus === 'outgoing_pending' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleFriendAction('cancel')}
                    className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border border-amber-500/40 bg-amber-400/15 text-amber-800 dark:text-amber-200 hover:bg-amber-400/25 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    Batalkan Permintaan
                  </button>
                )}
                {friendStatus === 'incoming_pending' && (
                  <>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleFriendAction('accept')}
                      className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Terima Teman
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleFriendAction('decline')}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-60 transition"
                    >
                      Tolak
                    </button>
                  </>
                )}
                {friendStatus === 'friends' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleFriendAction('remove')}
                    className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-200 hover:border-rose-400/45 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Berteman &bull; Hapus
                  </button>
                )}
              </div>
            )}

            {/* Direct Message */}
            <button
              type="button"
              onClick={handleMessageClick}
              disabled={(!dmEnabled && !cloudAuth.user?.isAdmin) || blockedByMe || blockedMe}
              className="btn-gold-neu w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <MessageSquare className="w-4 h-4" />
              {blockedByMe || blockedMe
                ? 'Pesan Diblokir'
                : !dmEnabled && !cloudAuth.user?.isAdmin
                  ? 'Pesan Langsung Dikunci'
                  : 'Kirim Pesan Langsung'}
            </button>

            {/* Block & Report row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleToggleBlock}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-60 ${
                  blockedByMe
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <Ban className="w-3.5 h-3.5" />
                {blockedByMe ? 'Buka Blokir' : 'Blokir'}
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                Laporkan
              </button>
            </div>
          </div>
        )}

        {/* Inline Report Form */}
        {!isSelf && reportOpen && (
          <div className="space-y-3 pt-1 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-bold text-[var(--ink)]">Alasan Laporan Profil</p>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                    selectedReason === reason
                      ? 'border-rose-400/60 bg-rose-500/15 text-[var(--ink)]'
                      : 'border-[var(--border-subtle)] bg-black/15 text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="profile-report-reason"
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="accent-rose-400"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>
            <textarea
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value.slice(0, 240))}
              placeholder="Catatan tambahan (opsional)"
              rows={2}
              className="w-full rounded-xl px-3 py-2 text-xs bg-black/20 border border-[var(--border-subtle)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-rose-400/60"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold neu-inset text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitReport}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white hover:bg-rose-400 disabled:opacity-60 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Kirim Laporan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
