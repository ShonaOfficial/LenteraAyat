import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  ClipboardList,
  Heart,
  Loader2,
  MessageSquare,
  Reply,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { AppConfig, AppNotification, CloudAuth } from '../../types';
import { formatRelativeTimeId, isSafeAvatarUrl } from '../../utils/avatar';
import {
  fetchNotifications,
  markNotificationsRead,
  reviewAdminSubmission,
} from '../../utils/cloudSync';

interface NotificationsModalProps {
  open: boolean;
  cloudAuth: CloudAuth;
  isAdmin?: boolean;
  refreshKey?: number;
  onClose: () => void;
  onUnreadChange: (counts: { unreadDm: number; unreadNotif: number }) => void;
  onSelectNotification: (notif: AppNotification) => void;
  onConfigUpdated?: (config: AppConfig) => void;
  onToast: (msg: string) => void;
}

function NotifIcon({
  type,
  targetKind,
}: {
  type: AppNotification['type'];
  targetKind?: AppNotification['targetKind'];
}) {
  if (type === 'admin_request') {
    if (targetKind === 'admin_delete') {
      return (
        <span className="la-icon-tile la-tile-rose w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
          <Trash2 className="w-3.5 h-3.5" />
        </span>
      );
    }
    return (
      <span className="la-icon-tile la-tile-amber w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
        <ClipboardList className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'comment_like') {
    return (
      <span className="la-icon-tile la-tile-rose w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
        <Heart className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'comment_reply') {
    return (
      <span className="la-icon-tile la-tile-teal w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
        <Reply className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'dm') {
    return (
      <span className="la-icon-tile la-tile-caramel w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
        <MessageSquare className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'friend_request') {
    return (
      <span className="la-icon-tile la-tile-steel w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
        <UserPlus className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'friend_accepted') {
    return (
      <span className="la-icon-tile la-tile-sage w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
        <UserCheck className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span className="la-icon-tile la-tile-terracotta w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
      <ShieldAlert className="w-3.5 h-3.5" />
    </span>
  );
}

function getSubmissionStatusLabel(
  status: AppNotification['submissionStatus'],
  targetKind: AppNotification['targetKind']
): { label: string; className: string } | null {
  if (!status) return null;
  if (status === 'approved') {
    return {
      label: targetKind === 'admin_delete' ? 'Dipertahankan' : 'Disetujui',
      className: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    };
  }
  if (status === 'rejected') {
    return {
      label: 'Ditolak',
      className: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
    };
  }
  if (status === 'deleted') {
    return {
      label: 'Dihapus',
      className: 'text-[var(--ink-muted)] bg-white/5 border-[var(--border-subtle)]',
    };
  }
  return null;
}

export function NotificationsModal({
  open,
  cloudAuth,
  isAdmin = false,
  refreshKey = 0,
  onClose,
  onUnreadChange,
  onSelectNotification,
  onConfigUpdated,
  onToast,
}: NotificationsModalProps) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !cloudAuth.token) return;
    let cancelled = false;
    setLoading(true);
    fetchNotifications(cloudAuth.token)
      .then((res) => {
        if (cancelled) return;
        setItems(res.notifications);
        onUnreadChange({ unreadDm: res.unreadDm, unreadNotif: res.unreadNotif });
      })
      .catch(() => {
        if (!cancelled) onToast('Gagal memuat notifikasi.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, cloudAuth.token, refreshKey, onUnreadChange, onToast]);

  if (!open) return null;

  const hasUnread = items.some((n) => !n.isRead);

  const handleMarkAll = async () => {
    if (!cloudAuth.token || !hasUnread) return;
    setMarkingAll(true);
    try {
      const counts = await markNotificationsRead(cloudAuth.token, 'all');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      onUnreadChange(counts);
    } catch {
      onToast('Gagal menandai notifikasi dibaca.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (notif: AppNotification) => {
    if (!notif.isRead && cloudAuth.token) {
      setItems((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
      markNotificationsRead(cloudAuth.token, notif.id)
        .then((counts) => onUnreadChange(counts))
        .catch(() => {});
    }
    onSelectNotification(notif);
    onClose();
  };

  const handleQuickReview = async (
    notif: AppNotification,
    action: 'approve' | 'reject' | 'approve_delete' | 'reject_delete'
  ) => {
    if (!cloudAuth.token || !notif.targetItemId) return;
    setReviewingId(notif.id);
    try {
      const res = await reviewAdminSubmission(cloudAuth.token, {
        id: notif.targetItemId,
        action,
      });
      onConfigUpdated?.(res.config);
      const nextStatus: AppNotification['submissionStatus'] =
        action === 'approve' || action === 'reject_delete'
          ? 'approved'
          : action === 'reject'
            ? 'rejected'
            : 'deleted';
      setItems((prev) =>
        prev.map((n) =>
          n.id === notif.id || (n.type === 'admin_request' && n.targetItemId === notif.targetItemId)
            ? { ...n, isRead: true, submissionStatus: nextStatus }
            : n
        )
      );
      if (!notif.isRead) {
        markNotificationsRead(cloudAuth.token, notif.id)
          .then((counts) => onUnreadChange(counts))
          .catch(() => {});
      }
      if (action === 'approve') onToast('Pengajuan disetujui & langsung tayang untuk semua pengguna.');
      else if (action === 'reject') onToast('Pengajuan ditolak.');
      else if (action === 'approve_delete') onToast('Penghapusan disetujui.');
      else onToast('Permintaan hapus ditolak, item dipertahankan.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'FORBIDDEN') onToast('Akun ini tidak memiliki izin Admin.');
      else onToast('Gagal memproses pengajuan. Silakan coba dari Admin Panel.');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4 pt-14 sm:pt-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notifikasi"
    >
      <div
        className="animate-notif-slide-in glass-panel rounded-3xl w-full max-w-md max-h-[80vh] flex flex-col border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--ink)]">Notifikasi</h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {isAdmin
                  ? 'Aktivitas, pesan & pengajuan doa/dzikir'
                  : 'Balasan, suka, pesan langsung & info moderasi'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {hasUnread && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAll}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold neu-inset text-[var(--primary-ink)] hover:opacity-90 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {markingAll ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <CheckCheck className="w-3.5 h-3.5" />
                )}
                Dibaca semua
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup notifikasi"
              className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {loading && items.length === 0 ? (
            <div className="py-10 flex flex-col items-center gap-2 text-[var(--ink-muted)] text-xs">
              <Loader2 className="w-5 h-5 animate-spin" />
              Memuat notifikasi...
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <Bell className="w-8 h-8 text-[var(--ink-muted)] opacity-40 mx-auto" />
              <p className="text-sm font-semibold text-[var(--ink)]">Belum ada notifikasi</p>
              <p className="text-xs text-[var(--ink-muted)]">
                Aktivitas balasan, suka, dan pesan baru akan muncul di sini.
              </p>
            </div>
          ) : (
            items.map((n) => {
              const showAvatar = isSafeAvatarUrl(n.actorPicture);
              const isAdminReq = isAdmin && n.type === 'admin_request' && Boolean(n.targetItemId);
              const isDeleteReq = n.targetKind === 'admin_delete';
              const statusBadge = isAdminReq
                ? getSubmissionStatusLabel(n.submissionStatus, n.targetKind)
                : null;
              const canQuickReview =
                isAdminReq &&
                !statusBadge &&
                (isDeleteReq
                  ? !n.submissionStatus || n.submissionStatus === 'delete_requested'
                  : !n.submissionStatus || n.submissionStatus === 'pending');
              const isBusy = reviewingId === n.id;

              return (
                <div
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleItemClick(n)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleItemClick(n);
                    }
                  }}
                  className={`animate-msg-pop-in w-full text-left flex items-start gap-3 p-3 rounded-2xl border transition cursor-pointer ${
                    n.isRead
                      ? 'border-transparent bg-black/10 hover:bg-black/20'
                      : 'border-amber-300/35 bg-amber-400/10 hover:bg-amber-400/15'
                  }`}
                >
                  {showAvatar && !isAdminReq ? (
                    <img
                      src={n.actorPicture}
                      alt={n.actorName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[var(--border-subtle)]"
                    />
                  ) : (
                    <NotifIcon type={n.type} targetKind={n.targetKind} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[var(--ink)] leading-snug">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="animate-badge-pulse-amber w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 mt-1" />
                      )}
                    </div>
                    {n.body && (
                      <p className="text-[11.5px] text-[var(--ink-muted)] line-clamp-2 mt-0.5 leading-snug">
                        {n.body}
                      </p>
                    )}

                    {canQuickReview && (
                      <div
                        className="flex flex-wrap items-center gap-1.5 mt-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleQuickReview(n, isDeleteReq ? 'approve_delete' : 'approve')
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                            isDeleteReq
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200 hover:bg-rose-500/25 border border-rose-400/45'
                              : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25 border border-emerald-500/45'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : isDeleteReq ? (
                            <Trash2 className="w-3 h-3" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          {isDeleteReq ? 'Setujui Hapus' : 'Setujui'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleQuickReview(n, isDeleteReq ? 'reject_delete' : 'reject')
                          }
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/10 text-[var(--ink)] hover:bg-white/15 border border-[var(--border-subtle)] cursor-pointer disabled:opacity-50"
                        >
                          {isDeleteReq ? 'Pertahankan' : 'Tolak'}
                        </button>
                      </div>
                    )}

                    <div className="flex items-center flex-wrap gap-2 mt-1.5">
                      <p className="text-[10px] text-[var(--ink-muted)] opacity-80">
                        {formatRelativeTimeId(n.createdAt)}
                      </p>
                      {statusBadge && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      )}
                      {isAdminReq && (
                        <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300/90">
                          • Buka di Admin Panel
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
