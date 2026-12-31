import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  ChevronDown,
  CornerDownRight,
  Loader2,
  Lock,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type { CloudAuth, PublicUserProfile, SocialComment } from '../types';
import {
  extractApiErrorMessage,
  formatBanExpiryId,
  formatRelativeTimeId,
  isSafeAvatarUrl,
} from '../utils/avatar';
import {
  deleteSocialComment,
  fetchSocialItem,
  postSocialComment,
  toggleCommentLike,
} from '../utils/cloudSync';

interface ProfilePostCommentsProps {
  postId: string;
  cloudAuth: CloudAuth;
  commentsEnabled?: boolean;
  initialCommentsCount?: number;
  initialRepliesCount?: number;
  loadMoreStep?: number;
  onRequireLogin: () => void;
  onOpenUserProfile?: (profile: PublicUserProfile) => void;
  onCommentCountChange?: (count: number) => void;
  onToast: (msg: string) => void;
}

function CommentAvatar({ name, picture }: { name: string; picture?: string }) {
  const initial = (name || 'P').trim().slice(0, 1).toUpperCase() || 'P';
  if (isSafeAvatarUrl(picture)) {
    return (
      <img
        src={picture}
        alt={name}
        referrerPolicy="no-referrer"
        className="w-7 h-7 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
      />
    );
  }
  return (
    <span className="w-7 h-7 rounded-full bg-[var(--primary-soft)] border border-[var(--border-subtle)] text-[var(--primary-ink)] text-[10.5px] font-extrabold flex items-center justify-center shrink-0">
      {initial}
    </span>
  );
}

export function ProfilePostComments({
  postId,
  cloudAuth,
  commentsEnabled = true,
  initialCommentsCount = 5,
  initialRepliesCount = 2,
  loadMoreStep = 5,
  onRequireLogin,
  onOpenUserProfile,
  onCommentCountChange,
  onToast,
}: ProfilePostCommentsProps) {
  const safeInitComments = Math.max(1, Math.min(50, Math.floor(Number(initialCommentsCount) || 5)));
  const safeInitReplies = Math.max(0, Math.min(20, Math.floor(Number(initialRepliesCount ?? 2))));
  const safeLoadStep = Math.max(1, Math.min(50, Math.floor(Number(loadMoreStep) || 5)));

  const [comments, setComments] = useState<SocialComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverEnabled, setServerEnabled] = useState(commentsEnabled);
  const [visibleTopCount, setVisibleTopCount] = useState(safeInitComments);
  const [visibleRepliesMap, setVisibleRepliesMap] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<SocialComment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyLikeId, setBusyLikeId] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);

  const onCommentCountChangeRef = useRef(onCommentCountChange);
  onCommentCountChangeRef.current = onCommentCountChange;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  useEffect(() => {
    setVisibleTopCount(safeInitComments);
  }, [postId, safeInitComments]);

  const isAdmin = Boolean(cloudAuth.user?.isAdmin);
  const currentUserId = cloudAuth.user?.id || '';
  const banUntil = Number(cloudAuth.user?.moderation?.commentBanUntil || 0);
  const banReason = String(cloudAuth.user?.moderation?.banReason || '');
  const isBanned = !isAdmin && banUntil > Date.now();
  const isLocked = !serverEnabled && !isAdmin;

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSocialItem(postId, cloudAuth.token)
      .then((res) => {
        if (!active) return;
        setComments(res.comments);
        setServerEnabled(res.commentsEnabled);
        onCommentCountChangeRef.current?.(res.stats.commentCount);
      })
      .catch(() => {
        if (!active) return;
        onToastRef.current('Gagal memuat komentar kiriman.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId, cloudAuth.token]);

  const { topLevel, repliesByRoot } = useMemo(() => {
    const top: SocialComment[] = [];
    const map: Record<string, SocialComment[]> = {};
    for (const c of comments) {
      if (!c.parentId) {
        top.push(c);
      } else {
        const key = c.rootId || c.parentId;
        if (!map[key]) map[key] = [];
        map[key].push(c);
      }
    }
    top.sort((a, b) => a.createdAt - b.createdAt);
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.createdAt - b.createdAt);
    }
    return { topLevel: top, repliesByRoot: map };
  }, [comments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token || !cloudAuth.user) {
      onRequireLogin();
      return;
    }
    const text = draft.trim();
    if (!text) return;
    setSubmitting(true);
    try {
      const res = await postSocialComment(cloudAuth.token, {
        itemId: postId,
        itemKind: 'post',
        content: text,
        parentId: replyingTo?.id,
      });
      setComments((prev) => [...prev, res.comment]);
      if (replyingTo) {
        const rootKey = res.comment.rootId || replyingTo.rootId || replyingTo.id;
        const currentLen = (repliesByRoot[rootKey]?.length || 0) + 1;
        setVisibleRepliesMap((prev) => ({
          ...prev,
          [rootKey]: Math.max(prev[rootKey] ?? safeInitReplies, currentLen),
        }));
      }
      onCommentCountChange?.(res.stats.commentCount);
      setDraft('');
      setReplyingTo(null);
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal mengirim komentar.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLikeComment = async (comment: SocialComment) => {
    if (!cloudAuth.token || !cloudAuth.user) {
      onRequireLogin();
      return;
    }
    setBusyLikeId(comment.id);
    try {
      const res = await toggleCommentLike(cloudAuth.token, comment.id);
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id
            ? { ...c, likedByMe: res.liked, likeCount: res.likeCount }
            : c
        )
      );
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menyukai komentar.'));
    } finally {
      setBusyLikeId(null);
    }
  };

  const handleDeleteComment = async (comment: SocialComment) => {
    if (!cloudAuth.token) return;
    setBusyDeleteId(comment.id);
    try {
      const res = await deleteSocialComment(cloudAuth.token, comment.id);
      const removed = new Set(res.deletedIds || [comment.id]);
      setComments((prev) => prev.filter((c) => !removed.has(c.id)));
      onCommentCountChange?.(res.stats.commentCount);
      onToast('Komentar dihapus.');
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menghapus komentar.'));
    } finally {
      setBusyDeleteId(null);
    }
  };

  const renderComment = (comment: SocialComment, isReply = false) => {
    const canDelete = isAdmin || (Boolean(currentUserId) && comment.authorId === currentUserId);
    const isMe = Boolean(currentUserId) && comment.authorId === currentUserId;
    const visitAuthor = () => {
      if (!onOpenUserProfile || !comment.authorId) return;
      onOpenUserProfile({
        id: comment.authorId,
        name: comment.authorName,
        picture: comment.authorPicture,
      });
    };

    return (
      <div
        key={comment.id}
        className={`animate-msg-pop-in flex items-start gap-2.5 ${
          isReply ? 'pl-8 pt-2' : 'pt-2.5'
        }`}
      >
        <button
          type="button"
          onClick={visitAuthor}
          disabled={!onOpenUserProfile || !comment.authorId}
          className="cursor-pointer disabled:cursor-default shrink-0 mt-0.5"
        >
          <CommentAvatar name={comment.authorName} picture={comment.authorPicture} />
        </button>

        <div className="min-w-0 flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <button
                type="button"
                onClick={visitAuthor}
                disabled={!onOpenUserProfile || !comment.authorId}
                className="text-[11.5px] font-bold text-[var(--ink)] hover:text-[var(--primary-ink)] truncate cursor-pointer disabled:cursor-default"
              >
                {comment.authorName}
              </button>
              {isMe && (
                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary-ink)]">
                  Anda
                </span>
              )}
              <span className="text-[10px] text-[var(--ink-muted)]">
                {formatRelativeTimeId(comment.createdAt)}
              </span>
            </div>

            {canDelete && (
              <button
                type="button"
                disabled={busyDeleteId === comment.id}
                onClick={() => handleDeleteComment(comment)}
                aria-label="Hapus komentar"
                className="p-1 rounded-lg text-[var(--ink-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {busyDeleteId === comment.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Trash2 className="w-3 h-3" />
                )}
              </button>
            )}
          </div>

          {comment.replyToName && isReply && (
            <p className="text-[10.5px] font-semibold text-[var(--primary-ink)] inline-flex items-center gap-1">
              <CornerDownRight className="w-3 h-3" />
              Membalas @{comment.replyToName}
            </p>
          )}

          <p className="text-xs text-[var(--ink)] leading-relaxed whitespace-pre-wrap break-words">
            {comment.content}
          </p>

          <div className="flex items-center gap-3 pt-0.5">
            <button
              type="button"
              disabled={busyLikeId === comment.id}
              onClick={() => handleLikeComment(comment)}
              className={`inline-flex items-center gap-1 text-[10.5px] font-bold cursor-pointer transition disabled:opacity-50 ${
                comment.likedByMe
                  ? 'text-[var(--primary-ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--primary-ink)]'
              }`}
            >
              <ThumbsUp className={`w-3 h-3 ${comment.likedByMe ? 'fill-current' : ''}`} />
              <span>{comment.likeCount || 0}</span>
            </button>

            {!isLocked && !isBanned && (
              <button
                type="button"
                onClick={() => setReplyingTo(comment)}
                className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer transition"
              >
                <CornerDownRight className="w-3 h-3" />
                Balas
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-msg-pop-in pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
      {loading ? (
        <div className="py-4 flex items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Memuat komentar...
        </div>
      ) : topLevel.length === 0 ? (
        <p className="text-[11.5px] text-[var(--ink-muted)] text-center py-2">
          Belum ada komentar. Jadilah yang pertama menulis komentar.
        </p>
      ) : (
        <div className="space-y-1 max-h-96 overflow-y-auto pr-1">
          {topLevel.slice(0, visibleTopCount).map((comment) => {
            const allReplies = repliesByRoot[comment.id] || [];
            const shownCount = visibleRepliesMap[comment.id] ?? safeInitReplies;
            const visibleReplies = allReplies.slice(0, shownCount);
            const hiddenReplies = Math.max(0, allReplies.length - visibleReplies.length);
            return (
              <div key={comment.id}>
                {renderComment(comment, false)}
                {visibleReplies.map((reply) => renderComment(reply, true))}
                {allReplies.length > 0 && (hiddenReplies > 0 || visibleReplies.length > safeInitReplies) && (
                  <div className="pl-8 pt-1 flex flex-wrap items-center gap-2">
                    {hiddenReplies > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleRepliesMap((prev) => ({
                            ...prev,
                            [comment.id]: (prev[comment.id] ?? safeInitReplies) + safeLoadStep,
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                      >
                        <ChevronDown className="w-3 h-3" />
                        Muat {Math.min(hiddenReplies, safeLoadStep)} balasan lainnya ({hiddenReplies})
                      </button>
                    )}
                    {visibleReplies.length > safeInitReplies && (
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleRepliesMap((prev) => ({
                            ...prev,
                            [comment.id]: safeInitReplies,
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <ChevronDown className="w-3 h-3 rotate-180" />
                        Tutup balasan
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {(topLevel.length > visibleTopCount || visibleTopCount > safeInitComments) && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {topLevel.length > visibleTopCount && (
                <button
                  type="button"
                  onClick={() => setVisibleTopCount((c) => c + safeLoadStep)}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] hover:border-[var(--primary)] cursor-pointer transition"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  Muat {Math.min(topLevel.length - visibleTopCount, safeLoadStep)} komentar lainnya ({topLevel.length - visibleTopCount} tersisa)
                </button>
              )}
              {visibleTopCount > safeInitComments && (
                <button
                  type="button"
                  onClick={() => setVisibleTopCount(safeInitComments)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                >
                  Ringkas
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {isLocked ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[11.5px] text-[var(--ink-muted)] flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Fitur komentar sedang dikunci sementara oleh Admin.</span>
        </div>
      ) : isBanned ? (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-300 flex items-center gap-2">
          <Ban className="w-3.5 h-3.5 shrink-0" />
          <span>
            Komentar dibatasi sampai {formatBanExpiryId(banUntil)}
            {banReason ? ` · ${banReason}` : ''}
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-1.5 pt-1">
          {replyingTo && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--primary-ink)] bg-[var(--primary-soft)] px-2.5 py-1 rounded-lg">
              <span className="truncate font-semibold">
                Membalas @{replyingTo.authorName}
              </span>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                aria-label="Batal balas"
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={1000}
              placeholder={
                cloudAuth.user
                  ? replyingTo
                    ? `Balas @${replyingTo.authorName}...`
                    : 'Tulis komentar...'
                  : 'Masuk untuk menulis komentar...'
              }
              onFocus={() => {
                if (!cloudAuth.token) onRequireLogin();
              }}
              className="flex-1 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={submitting || !draft.trim()}
              aria-label="Kirim komentar"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--primary)] hover:opacity-90 text-white px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
