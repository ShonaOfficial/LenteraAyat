import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Heart,
  Loader2,
  MessageSquare,
  Reply,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { AppNotification, CloudAuth } from '../../types';
import { formatRelativeTimeId, isSafeAvatarUrl } from '../../utils/avatar';
import { fetchNotifications, markNotificationsRead } from '../../utils/cloudSync';

interface NotificationsModalProps {
  open: boolean;
  cloudAuth: CloudAuth;
  refreshKey?: number;
  onClose: () => void;
  onUnreadChange: (counts: { unreadDm: number; unreadNotif: number }) => void;
  onSelectNotification: (notif: AppNotification) => void;
  onToast: (msg: string) => void;
}

function NotifIcon({ type }: { type: AppNotification['type'] }) {
  if (type === 'comment_like') {
    return (
      <span className="w-7 h-7 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0">
        <Heart className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'comment_reply') {
    return (
      <span className="w-7 h-7 rounded-xl bg-teal-500/20 text-teal-300 flex items-center justify-center shrink-0">
        <Reply className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'dm') {
    return (
      <span className="w-7 h-7 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
        <MessageSquare className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'friend_request') {
    return (
      <span className="w-7 h-7 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
        <UserPlus className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'friend_accepted') {
    return (
      <span className="w-7 h-7 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
        <UserCheck className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span className="w-7 h-7 rounded-xl bg-orange-500/20 text-orange-300 flex items-center justify-center shrink-0">
      <ShieldAlert className="w-3.5 h-3.5" />
    </span>
  );
}

export function NotificationsModal({
  open,
  cloudAuth,
  refreshKey = 0,
  onClose,
  onUnreadChange,
  onSelectNotification,
  onToast,
}: NotificationsModalProps) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4 pt-14 sm:pt-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notifikasi"
    >
      <div
        className="glass-panel rounded-3xl w-full max-w-md max-h-[80vh] flex flex-col border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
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
                Balasan, suka, pesan langsung &amp; info moderasi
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
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleItemClick(n)}
                  className={`w-full text-left flex items-start gap-3 p-3 rounded-2xl border transition cursor-pointer ${
                    n.isRead
                      ? 'border-transparent bg-black/10 hover:bg-black/20'
                      : 'border-amber-300/35 bg-amber-400/10 hover:bg-amber-400/15'
                  }`}
                >
                  {showAvatar ? (
                    <img
                      src={n.actorPicture}
                      alt={n.actorName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[var(--border-subtle)]"
                    />
                  ) : (
                    <NotifIcon type={n.type} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[var(--ink)] leading-snug">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0 mt-1" />
                      )}
                    </div>
                    {n.body && (
                      <p className="text-[11.5px] text-[var(--ink-muted)] line-clamp-2 mt-0.5 leading-snug">
                        {n.body}
                      </p>
                    )}
                    <p className="text-[10px] text-[var(--ink-muted)] opacity-80 mt-1">
                      {formatRelativeTimeId(n.createdAt)}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
