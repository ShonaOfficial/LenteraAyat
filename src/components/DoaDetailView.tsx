import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  ChevronDown,
  CircleDot,
  Copy,
  CornerDownRight,
  Flag,
  Heart,
  Link2,
  Lock,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { QuoteShareModal, type QuoteCardData } from './modals/QuoteShareModal';
import { ShareChoiceModal } from './modals/ShareChoiceModal';
import type {
  DzikirItem,
  PublicUserProfile,
  ShareToProfilePayload,
  SocialComment,
  SocialItemStats,
} from '../types';
import {
  extractApiErrorMessage,
  formatBanExpiryId,
  isSafeAvatarUrl,
} from '../utils/avatar';
import {
  EMPTY_SOCIAL_STATS,
  buildSocialShareUrl,
  deleteSocialComment,
  fetchSocialItem,
  incrementSocialShare,
  postSocialComment,
  reportSocialComment,
  subscribeSocialStream,
  toggleCommentLike,
  toggleSocialLike,
} from '../utils/cloudSync';

type CommentSortMode = 'relevant' | 'newest' | 'oldest';
const INITIAL_VISIBLE_COMMENTS = 6;
const LOAD_MORE_COMMENTS_STEP = 10;
const INITIAL_VISIBLE_REPLIES = 3;

const REPORT_PRESETS = [
  'Spam / Promosi',
  'Tidak pantas / Kasar',
  'Informasi menyesatkan',
  'Lainnya',
] as const;

interface DoaDetailViewProps {
  mode: 'doa' | 'dzikir';
  item: DzikirItem;
  sourceLabel: string;
  initialStats?: SocialItemStats;
  token?: string | null;
  currentUserId?: string;
  currentUserName?: string;
  currentUserPicture?: string;
  isAdmin: boolean;
  scrollToComments?: boolean;
  onBack: () => void;
  onRequireLogin: () => void;
  onStatsChanged: (itemId: string, stats: SocialItemStats) => void;
  onOpenInTasbih?: (id: string) => void;
  onOpenUserProfile?: (profile: PublicUserProfile) => void;
  onShareToProfile?: (payload: ShareToProfilePayload) => void;
  commentsEnabled?: boolean;
  initialCommentsCount?: number;
  initialRepliesCount?: number;
  loadMoreStep?: number;
  commentBanUntil?: number;
  commentBanReason?: string;
  onToast: (msg: string) => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Date(ts).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function AvatarBadge({ name, picture }: { name: string; picture?: string }) {
  const initial = (name || 'P').trim().charAt(0).toUpperCase() || 'P';
  if (isSafeAvatarUrl(picture)) {
    return (
      <img
        src={picture}
        alt={name}
        className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span className="w-8 h-8 rounded-full bg-emeraldDeep/15 border border-emeraldDeep/25 text-[var(--primary-ink)] text-xs font-extrabold flex items-center justify-center shrink-0">
      {initial}
    </span>
  );
}

export function DoaDetailView({
  mode,
  item,
  sourceLabel,
  initialStats,
  token,
  currentUserId,
  currentUserName,
  currentUserPicture,
  isAdmin,
  scrollToComments = false,
  onBack,
  onRequireLogin,
  onStatsChanged,
  onOpenInTasbih,
  onOpenUserProfile,
  onShareToProfile,
  commentsEnabled = true,
  initialCommentsCount = 5,
  initialRepliesCount = 2,
  loadMoreStep = 5,
  commentBanUntil = 0,
  commentBanReason = '',
  onToast,
}: DoaDetailViewProps) {
  const safeInitComments = Math.max(1, Math.min(50, Math.floor(Number(initialCommentsCount) || 5)));
  const safeInitReplies = Math.max(0, Math.min(20, Math.floor(Number(initialRepliesCount ?? 2))));
  const safeLoadStep = Math.max(1, Math.min(50, Math.floor(Number(loadMoreStep) || 5)));

  const isDoa = mode === 'doa';
  const [stats, setStats] = useState<SocialItemStats>(initialStats || { ...EMPTY_SOCIAL_STATS });
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [serverCommentsEnabled, setServerCommentsEnabled] = useState(commentsEnabled);
  const [loading, setLoading] = useState(true);

  const [sortMode, setSortMode] = useState<CommentSortMode>('relevant');
  const [visibleTopCount, setVisibleTopCount] = useState(safeInitComments);
  const [visibleRepliesMap, setVisibleRepliesMap] = useState<Record<string, number>>({});
  const [commentLikeBusyMap, setCommentLikeBusyMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setVisibleTopCount(safeInitComments);
  }, [item.id, safeInitComments]);

  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);

  const [replyingTo, setReplyingTo] = useState<SocialComment | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<string | null>(null);

  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportPreset, setReportPreset] = useState<string>(REPORT_PRESETS[0]);
  const [reportNote, setReportNote] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [quoteTarget, setQuoteTarget] = useState<QuoteCardData | null>(null);
  const [shareChoiceOpen, setShareChoiceOpen] = useState(false);

  const isCommentBanned = !isAdmin && commentBanUntil > Date.now();
  const isCommentsLocked = !isAdmin && !serverCommentsEnabled;

  useEffect(() => {
    setServerCommentsEnabled(commentsEnabled);
  }, [commentsEnabled]);

  const commentsSectionRef = useRef<HTMLElement | null>(null);
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const commitStats = useCallback(
    (next: SocialItemStats) => {
      setStats(next);
      onStatsChanged(item.id, next);
    },
    [item.id, onStatsChanged]
  );

  // Initial load from server
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSocialItem(item.id, token)
      .then((res) => {
        if (!active) return;
        setComments(res.comments);
        setServerCommentsEnabled(res.commentsEnabled);
        commitStats(res.stats);
      })
      .catch(() => {
        if (!active) return;
        setComments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [item.id, token, commitStats]);

  // Real-time SSE subscription for comments, likes, and shares
  useEffect(() => {
    return subscribeSocialStream(item.id, {
      onCommentCreated: (payload) => {
        if (payload.itemId !== item.id) return;
        setComments((prev) => {
          if (prev.some((c) => c.id === payload.comment.id)) return prev;
          return [...prev, payload.comment].sort((a, b) => a.createdAt - b.createdAt);
        });
        commitStats({
          ...payload.stats,
          likedByMe: statsRef.current.likedByMe,
        });
      },
      onCommentDeleted: (payload) => {
        if (payload.itemId !== item.id) return;
        const removed = new Set(payload.deletedIds);
        setComments((prev) => prev.filter((c) => !removed.has(c.id)));
        commitStats({
          ...payload.stats,
          likedByMe: statsRef.current.likedByMe,
        });
      },
      onCommentLiked: (payload) => {
        if (payload.itemId !== item.id) return;
        setComments((prev) =>
          prev.map((c) =>
            c.id === payload.commentId ? { ...c, likeCount: payload.likeCount } : c
          )
        );
      },
      onStatsUpdated: (payload) => {
        if (payload.itemId !== item.id) return;
        commitStats({
          ...payload.stats,
          likedByMe: statsRef.current.likedByMe,
        });
      },
      onSyncItem: (payload) => {
        if (payload.itemId !== item.id) return;
        setComments(payload.comments);
        commitStats({
          ...payload.stats,
          likedByMe: statsRef.current.likedByMe,
        });
      },
    });
  }, [item.id, commitStats]);

  useEffect(() => {
    if (scrollToComments && !loading) {
      window.requestAnimationFrame(() => {
        commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [scrollToComments, loading]);

  useEffect(() => {
    if (replyingTo) {
      window.requestAnimationFrame(() => {
        replyInputRef.current?.focus();
      });
    }
  }, [replyingTo]);

  // Build recursive reply map, descendant counts, and apply sorting
  const { sortedTopLevelComments, repliesByRoot, descendantCountById, commentById } = useMemo(() => {
    const byId = new Map<string, SocialComment>();
    for (const c of comments) byId.set(c.id, c);

    // Resolve top-level root id safely so deeply chained replies always flatten under one thread
    const resolveRootId = (c: SocialComment): string => {
      if (c.rootId && byId.has(c.rootId) && c.rootId !== c.id) {
        const rootCandidate = byId.get(c.rootId)!;
        if (!rootCandidate.parentId) return rootCandidate.id;
      }
      let cur: SocialComment = c;
      const visited = new Set<string>([cur.id]);
      while (cur.parentId && byId.has(cur.parentId) && !visited.has(cur.parentId)) {
        visited.add(cur.parentId);
        cur = byId.get(cur.parentId)!;
      }
      return cur.id;
    };

    const roots: SocialComment[] = [];
    const grouped = new Map<string, SocialComment[]>();
    for (const c of comments) {
      if (!c.parentId || !byId.has(c.parentId)) {
        roots.push(c);
      } else {
        const rId = resolveRootId(c);
        const list = grouped.get(rId);
        if (list) list.push(c);
        else grouped.set(rId, [c]);
      }
    }

    const descCount = new Map<string, number>();
    for (const [rId, list] of grouped.entries()) {
      list.sort((a, b) => a.createdAt - b.createdAt);
      descCount.set(rId, list.length);
    }

    const sortedRoots = [...roots].sort((a, b) => {
      if (sortMode === 'oldest') return a.createdAt - b.createdAt;
      if (sortMode === 'newest') return b.createdAt - a.createdAt;
      const scoreA = (Number(a.likeCount || 0) * 2) + ((descCount.get(a.id) || 0) * 1.5);
      const scoreB = (Number(b.likeCount || 0) * 2) + ((descCount.get(b.id) || 0) * 1.5);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAt - a.createdAt;
    });

    return {
      sortedTopLevelComments: sortedRoots,
      repliesByRoot: grouped,
      descendantCountById: descCount,
      commentById: byId,
    };
  }, [comments, sortMode]);

  const visibleTopComments = useMemo(
    () => sortedTopLevelComments.slice(0, visibleTopCount),
    [sortedTopLevelComments, visibleTopCount]
  );

  const handleToggleCommentLike = async (comment: SocialComment) => {
    if (!token) {
      onRequireLogin();
      return;
    }
    if (commentLikeBusyMap[comment.id]) return;
    setCommentLikeBusyMap((m) => ({ ...m, [comment.id]: true }));
    const prevLiked = Boolean(comment.likedByMe);
    const prevCount = Number(comment.likeCount || 0);
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));
    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id ? { ...c, likedByMe: nextLiked, likeCount: nextCount } : c
      )
    );
    try {
      const res = await toggleCommentLike(token, comment.id);
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id
            ? { ...c, likedByMe: res.liked, likeCount: res.likeCount }
            : c
        )
      );
    } catch (err) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id ? { ...c, likedByMe: prevLiked, likeCount: prevCount } : c
        )
      );
      onToast(extractApiErrorMessage(err, 'Gagal menyukai komentar.'));
    } finally {
      setCommentLikeBusyMap((m) => ({ ...m, [comment.id]: false }));
    }
  };

  const handleToggleLike = async () => {
    if (!token) {
      onRequireLogin();
      return;
    }
    if (likeBusy) return;
    setLikeBusy(true);
    const prev = stats;
    const optimisticLiked = !prev.likedByMe;
    commitStats({
      ...prev,
      likedByMe: optimisticLiked,
      likeCount: Math.max(0, prev.likeCount + (optimisticLiked ? 1 : -1)),
    });
    try {
      const res = await toggleSocialLike(token, item.id);
      commitStats(res.stats);
    } catch {
      commitStats(prev);
      onToast('Gagal memperbarui suka. Coba lagi.');
    } finally {
      setLikeBusy(false);
    }
  };

  const handleShareLink = async () => {
    const shareUrl = buildSocialShareUrl(mode, item.id);
    const shareTitle = `${item.title} — Lentera Ayat`;
    const shareText = item.arti
      ? `${item.title}\n"${item.arti}"`
      : item.title;

    let didShare = false;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        didShare = true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }
    if (!didShare) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        onToast(`Link ${isDoa ? 'doa' : 'dzikir'} disalin ke clipboard`);
        didShare = true;
      } catch {
        onToast('Gagal menyalin link');
      }
    }
    if (didShare) {
      const nextStats = await incrementSocialShare(item.id, token);
      if (nextStats) commitStats(nextStats);
    }
  };

  const handleCopyText = async () => {
    const lines = [
      item.title,
      item.arab,
      item.latin,
      item.arti ? `"${item.arti}"` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      onToast(`"${item.title}" disalin`);
    } catch {
      onToast('Gagal menyalin bacaan');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onRequireLogin();
      return;
    }
    const content = newComment.trim();
    if (!content) return;
    setSubmitting(true);
    try {
      const res = await postSocialComment(token, {
        itemId: item.id,
        itemKind: mode,
        content,
      });
      setComments((prev) =>
        prev.some((c) => c.id === res.comment.id)
          ? prev
          : [...prev, res.comment].sort((a, b) => a.createdAt - b.createdAt)
      );
      commitStats(res.stats);
      setNewComment('');
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal mengirim komentar. Coba lagi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent, target: SocialComment) => {
    e.preventDefault();
    if (!token) {
      onRequireLogin();
      return;
    }
    const content = replyText.trim();
    if (!content) return;
    setReplyBusy(true);
    try {
      const res = await postSocialComment(token, {
        itemId: item.id,
        itemKind: mode,
        content,
        parentId: target.id,
      });
      setComments((prev) =>
        prev.some((c) => c.id === res.comment.id)
          ? prev
          : [...prev, res.comment].sort((a, b) => a.createdAt - b.createdAt)
      );
      commitStats(res.stats);
      const rootKey = res.comment.rootId || target.rootId || target.id;
      const currentLen = (repliesByRoot.get(rootKey)?.length || 0) + 1;
      setVisibleRepliesMap((prev) => ({
        ...prev,
        [rootKey]: Math.max(prev[rootKey] ?? safeInitReplies, currentLen),
      }));
      setReplyingTo(null);
      setReplyText('');
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal mengirim balasan. Coba lagi.'));
    } finally {
      setReplyBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!token) return;
    setDeleteBusyId(commentId);
    try {
      const res = await deleteSocialComment(token, commentId);
      const removed = new Set(res.deletedIds);
      setComments((prev) => prev.filter((c) => !removed.has(c.id)));
      commitStats(res.stats);
      setConfirmDeleteId(null);
      if (replyingTo && removed.has(replyingTo.id)) {
        setReplyingTo(null);
        setReplyText('');
      }
      onToast('Komentar berhasil dihapus');
    } catch {
      onToast('Gagal menghapus komentar');
    } finally {
      setDeleteBusyId(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    if (!token) {
      onRequireLogin();
      return;
    }
    const note = reportNote.trim();
    const fullReason = note ? `${reportPreset}: ${note}` : reportPreset;
    setReportBusy(true);
    try {
      await reportSocialComment(token, commentId, fullReason);
      setReportingId(null);
      setReportNote('');
      setReportPreset(REPORT_PRESETS[0]);
      onToast('Laporan komentar dikirim ke Admin Panel');
    } catch {
      onToast('Gagal mengirim laporan komentar');
    } finally {
      setReportBusy(false);
    }
  };

  const renderCommentNode = (comment: SocialComment, depth: number) => {
    const allReplies = depth === 0 ? repliesByRoot.get(comment.id) || [] : [];
    const shownRepliesCount = visibleRepliesMap[comment.id] ?? safeInitReplies;
    const visibleReplies = depth === 0 ? allReplies.slice(0, shownRepliesCount) : [];
    const hiddenRepliesCount = Math.max(0, allReplies.length - visibleReplies.length);
    const totalDescendants = depth === 0 ? descendantCountById.get(comment.id) || 0 : 0;
    const likeCount = Number(comment.likeCount || 0);
    const likedByMe = Boolean(comment.likedByMe);
    const canDelete = Boolean(token && (isAdmin || (currentUserId && comment.authorId === currentUserId)));
    const canReport = Boolean(comment.authorId !== currentUserId);
    const isReplyingHere = replyingTo?.id === comment.id;
    const isConfirmingDelete = confirmDeleteId === comment.id;
    const isReportingHere = reportingId === comment.id;
    // Flat single-rail indent for all replies so threads never squeeze mobile screens
    const indentClass =
      depth > 0 ? 'ml-3 sm:ml-6 pl-2.5 sm:pl-3.5 border-l-2 border-[var(--border-subtle)]' : '';

    const isOwnComment = Boolean(currentUserId && comment.authorId === currentUserId);
    const displayAuthorName =
      (isOwnComment && currentUserName ? currentUserName : comment.authorName) || 'Pengguna';
    const displayAuthorPicture =
      isOwnComment && currentUserPicture !== undefined
        ? currentUserPicture
        : comment.authorPicture || '';
    const parentAuthorId =
      comment.replyToUserId || (comment.parentId ? commentById.get(comment.parentId)?.authorId || '' : '');
    const isReplyingToSelf = Boolean(currentUserId && parentAuthorId === currentUserId);
    const displayReplyToName =
      isReplyingToSelf && currentUserName
        ? currentUserName
        : comment.replyToName ||
          (comment.parentId ? commentById.get(comment.parentId)?.authorName || '' : '');

    const openAuthorProfile = () => {
      if (!onOpenUserProfile || !comment.authorId) return;
      onOpenUserProfile({
        id: comment.authorId,
        name: displayAuthorName,
        picture: displayAuthorPicture,
      });
    };

    return (
      <div key={comment.id} className={depth > 0 ? `mt-2.5 ${indentClass}` : ''}>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={openAuthorProfile}
                disabled={!onOpenUserProfile || !comment.authorId}
                className="shrink-0 cursor-pointer disabled:cursor-default hover:opacity-90 transition"
                title="Lihat profil pengguna"
              >
                <AvatarBadge name={displayAuthorName} picture={displayAuthorPicture} />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openAuthorProfile}
                    disabled={!onOpenUserProfile || !comment.authorId}
                    className="text-xs font-extrabold text-[var(--ink)] hover:text-[var(--primary-ink)] hover:underline truncate cursor-pointer disabled:cursor-default disabled:no-underline"
                  >
                    {displayAuthorName}
                  </button>
                  {isOwnComment && (
                    <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300">
                      Anda
                    </span>
                  )}
                  <span className="text-[10.5px] text-[var(--ink-muted)]">
                    · {formatRelativeTime(comment.createdAt)}
                  </span>
                </div>
                {displayReplyToName && (
                  <p className="text-[11px] font-semibold text-[var(--primary-ink)] flex items-center gap-1 mt-0.5">
                    <CornerDownRight className="w-3 h-3 shrink-0" />
                    Membalas @{displayReplyToName}
                  </p>
                )}
              </div>
            </div>

            {canDelete && (
              <div className="shrink-0">
                {isConfirmingDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={deleteBusyId === comment.id}
                      onClick={() => handleDeleteComment(comment.id)}
                      className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2 py-1 text-[10.5px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      {deleteBusyId === comment.id ? '...' : 'Hapus'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2 py-1 text-[10.5px] font-bold text-[var(--ink-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(comment.id);
                      setReportingId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer transition"
                    title={isAdmin && comment.authorId !== currentUserId ? 'Hapus sebagai Admin' : 'Hapus komentar'}
                    aria-label={`Hapus komentar ${comment.authorName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isAdmin && comment.authorId !== currentUserId && (
                      <span className="hidden sm:inline text-[10px] font-bold">Admin</span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          <p className="text-[13px] text-[var(--ink)] leading-relaxed whitespace-pre-wrap break-words pl-10">
            {displayReplyToName && (
              <span className="font-bold text-[var(--primary-ink)] mr-1">
                @{displayReplyToName}
              </span>
            )}
            {comment.content}
          </p>

          <div className="flex flex-wrap items-center gap-3 pl-10">
            <button
              type="button"
              onClick={() => handleToggleCommentLike(comment)}
              disabled={Boolean(commentLikeBusyMap[comment.id])}
              className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition disabled:opacity-60 ${
                likedByMe
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-[var(--ink-muted)] hover:text-rose-500'
              }`}
              aria-label={`Sukai komentar ${comment.authorName}`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${likedByMe ? 'fill-current' : ''}`} />
              <span className="tabular-nums">{likeCount}</span>
            </button>

            <button
              type="button"
              disabled={isCommentsLocked || isCommentBanned}
              onClick={() => {
                if (!token) {
                  onRequireLogin();
                  return;
                }
                if (isReplyingHere) {
                  setReplyingTo(null);
                  setReplyText('');
                } else {
                  setReplyingTo(comment);
                  setReplyText('');
                  setReportingId(null);
                }
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer transition disabled:opacity-45"
            >
              <CornerDownRight className="w-3.5 h-3.5" />
              {isReplyingHere
                ? 'Tutup Balasan'
                : depth === 0 && totalDescendants > 0
                  ? `Balas (${totalDescendants})`
                  : 'Balas'}
            </button>

            {canReport && (
              <button
                type="button"
                onClick={() => {
                  if (!token) {
                    onRequireLogin();
                    return;
                  }
                  setReportingId(isReportingHere ? null : comment.id);
                  setReportNote('');
                  setReplyingTo(null);
                  setConfirmDeleteId(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer transition"
              >
                <Flag className="w-3 h-3" />
                {isReportingHere ? 'Batal Lapor' : 'Laporkan'}
              </button>
            )}
          </div>

          {isReplyingHere && (
            <form
              onSubmit={(e) => handlePostReply(e, comment)}
              className="ml-10 pt-2 border-t border-[var(--border-subtle)] space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--primary-ink)] font-semibold">
                <span>Membalas @{displayAuthorName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo(null);
                    setReplyText('');
                  }}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  aria-label="Batal membalas"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                ref={replyInputRef}
                rows={2}
                maxLength={1000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Tulis balasan untuk @${displayAuthorName}...`}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--primary)] resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo(null);
                    setReplyText('');
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-muted)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={replyBusy || !replyText.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60 transition"
                >
                  <Send className="w-3 h-3" />
                  {replyBusy ? 'Mengirim...' : 'Kirim Balasan'}
                </button>
              </div>
            </form>
          )}

          {isReportingHere && (
            <form
              onSubmit={(e) => handleSubmitReport(e, comment.id)}
              className="ml-10 pt-2 border-t border-amber-500/25 space-y-2"
            >
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                Laporkan komentar @{displayAuthorName} ke Admin
              </p>
              <div className="flex flex-wrap gap-1.5">
                {REPORT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReportPreset(preset)}
                    className={`rounded-lg px-2.5 py-1 text-[10.5px] font-bold border cursor-pointer transition ${
                      reportPreset === preset
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={200}
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="Keterangan tambahan (opsional)"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-amber-400"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReportingId(null);
                    setReportNote('');
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-muted)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60 transition"
                >
                  <Flag className="w-3 h-3" />
                  {reportBusy ? 'Mengirim...' : 'Kirim Laporan'}
                </button>
              </div>
            </form>
          )}
        </div>

        {depth === 0 && allReplies.length > 0 && (
          <div className="space-y-1">
            {visibleReplies.map((child) => renderCommentNode(child, 1))}
            <div className="ml-3 sm:ml-6 flex flex-wrap items-center gap-2 pt-1">
              {hiddenRepliesCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setVisibleRepliesMap((prev) => ({
                      ...prev,
                      [comment.id]: (prev[comment.id] ?? safeInitReplies) + safeLoadStep,
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary-ink)] hover:border-emeraldDeep cursor-pointer transition"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  Muat {Math.min(hiddenRepliesCount, safeLoadStep)} balasan lainnya ({hiddenRepliesCount} tersisa)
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
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                >
                  <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                  Tutup balasan
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-5">
      <div className="max-w-[820px] mx-auto space-y-5 pb-10">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep px-3.5 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Daftar {isDoa ? 'Doa' : 'Dzikir'}
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isDoa && onOpenInTasbih && (
              <button
                type="button"
                onClick={() => onOpenInTasbih(item.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-3.5 py-2 text-xs font-bold cursor-pointer transition"
              >
                <CircleDot className="w-3.5 h-3.5" />
                Hitung di Tasbih
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep px-3 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer transition"
              title="Salin teks bacaan"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin
            </button>
          </div>
        </div>

        {/* Reading Card */}
        <article
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-7 space-y-5"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-emeraldDeep/10 text-[var(--primary-ink)] border border-emeraldDeep/20">
                {sourceLabel}
              </span>
              {!isDoa && (
                <span className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)] tabular-nums">
                  Target {item.target}x
                </span>
              )}
              {item.source === 'community' && item.authorName && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2.5 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                  <Users className="w-3 h-3" />
                  {item.authorName}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--ink)] tracking-tight leading-snug">
              {item.title}
            </h1>
          </div>

          {item.arab && (
            <p
              dir="rtl"
              className="font-arabic text-[28px] sm:text-[34px] leading-[2.05] text-[var(--arab-ink)] text-right py-2 border-y border-[var(--border-subtle)]/70"
            >
              {item.arab}
            </p>
          )}

          {item.latin && (
            <p className="text-[13.5px] sm:text-[14.5px] font-semibold italic text-[var(--primary-ink)] leading-relaxed">
              {item.latin}
            </p>
          )}

          {item.arti && (
            <p className="text-[13.5px] sm:text-[14.5px] text-[var(--arti-ink)] leading-relaxed">
              &ldquo;{item.arti}&rdquo;
            </p>
          )}

          {/* Engagement Bar: Like / Comments / Shares */}
          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={likeBusy}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border cursor-pointer transition ${
                  stats.likedByMe
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-rose-400/60 hover:text-rose-600'
                }`}
              >
                <Heart
                  className={`w-4 h-4 ${stats.likedByMe ? 'fill-current' : ''}`}
                />
                <span className="tabular-nums">{stats.likeCount}</span>
                <span>Suka</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  commentsSectionRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink)] hover:border-emeraldDeep cursor-pointer transition"
              >
                <MessageCircle className="w-4 h-4 text-[var(--primary-ink)]" />
                <span className="tabular-nums">{stats.commentCount}</span>
                <span>Komentar</span>
              </button>

              <button
                type="button"
                onClick={() => setShareChoiceOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer transition"
              >
                <Share2 className="w-4 h-4 text-[var(--primary-ink)]" />
                <span className="tabular-nums">{stats.shareCount}</span>
                <span>Bagikan</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleShareLink}
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer"
              title="Salin tautan langsung"
            >
              <Link2 className="w-3.5 h-3.5" />
              Salin tautan langsung
            </button>
          </div>
        </article>

        {/* Real-Time Threaded Comments Section */}
        <section
          ref={commentsSectionRef}
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
                Komentar &amp; Diskusi
              </h2>
              <span className="rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                {stats.commentCount}
              </span>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-emeraldDeep/10 border border-emeraldDeep/20 px-2 py-0.5 text-[10px] font-bold text-[var(--primary-ink)]">
                  <ShieldCheck className="w-3 h-3" />
                  Mode Moderasi Admin
                </span>
              </div>
            )}
          </div>

          {/* Lock / Ban Alerts */}
          {isCommentsLocked && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Komentar sedang dikunci sementara oleh Admin.</span>
            </div>
          )}
          {isCommentBanned && (
            <div className="rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200">
              <Ban className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Akses komentar Anda dibatasi hingga {formatBanExpiryId(commentBanUntil)}.
                </p>
                {commentBanReason && (
                  <p className="opacity-85 mt-0.5">Alasan: {commentBanReason}</p>
                )}
              </div>
            </div>
          )}

          {/* Comment Composer */}
          {token ? (
            <form onSubmit={handlePostComment} className="space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AvatarBadge name={currentUserName || 'Anda'} picture={currentUserPicture} />
                <div className="flex-1 space-y-2">
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={newComment}
                    disabled={isCommentsLocked || isCommentBanned || submitting}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder={
                      isCommentsLocked
                        ? 'Komentar sedang dikunci Admin...'
                        : isCommentBanned
                          ? 'Akses komentar Anda sedang dibatasi...'
                          : `Tulis komentar, doa, atau pengalaman mengamalkan ${isDoa ? 'doa' : 'dzikir'} ini...`
                    }
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)] resize-none disabled:opacity-55"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] text-[var(--ink-muted)] tabular-nums">
                      {newComment.length}/1000
                    </span>
                    <button
                      type="submit"
                      disabled={submitting || !newComment.trim() || isCommentsLocked || isCommentBanned}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submitting ? 'Mengirim...' : 'Kirim Komentar'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--ink-muted)]">
                Masuk dengan akun Google untuk memberikan suka, menulis komentar, membalas, atau melaporkan komentar.
              </p>
              <button
                type="button"
                onClick={onRequireLogin}
                className="rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer transition shrink-0"
              >
                Masuk Sekarang
              </button>
            </div>
          )}

          {/* Sort Controls */}
          {sortedTopLevelComments.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]/70">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mr-1">
                Urutkan:
              </span>
              {(
                [
                  { id: 'relevant', label: 'Relevan' },
                  { id: 'newest', label: 'Terbaru' },
                  { id: 'oldest', label: 'Terlama' },
                ] as Array<{ id: CommentSortMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    sortMode === opt.id
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Comments List */}
          {loading ? (
            <p className="text-xs text-[var(--ink-muted)] text-center py-8">
              Memuat komentar...
            </p>
          ) : sortedTopLevelComments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 px-4 text-center space-y-1">
              <MessageCircle className="w-6 h-6 text-[var(--ink-muted)] mx-auto opacity-60" />
              <p className="text-xs font-bold text-[var(--ink)]">
                Belum ada komentar
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Jadilah yang pertama berbagi komentar atau aminkan {isDoa ? 'doa' : 'dzikir'} ini.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTopComments.map((root) => renderCommentNode(root, 0))}
              {(sortedTopLevelComments.length > visibleTopCount ||
                visibleTopCount > safeInitComments) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {sortedTopLevelComments.length > visibleTopCount && (
                    <button
                      type="button"
                      onClick={() => setVisibleTopCount((c) => c + safeLoadStep)}
                      className="flex-1 min-w-[200px] py-2.5 px-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep text-xs font-bold text-[var(--primary-ink)] flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <ChevronDown className="w-4 h-4" />
                      Muat {Math.min(sortedTopLevelComments.length - visibleTopCount, safeLoadStep)} komentar lainnya ({sortedTopLevelComments.length - visibleTopCount} tersisa)
                    </button>
                  )}
                  {visibleTopCount > safeInitComments && (
                    <button
                      type="button"
                      onClick={() => setVisibleTopCount(safeInitComments)}
                      className="py-2.5 px-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:text-[var(--ink)] text-xs font-semibold text-[var(--ink-muted)] flex items-center justify-center gap-1 cursor-pointer transition"
                    >
                      <ChevronDown className="w-4 h-4 rotate-180" />
                      Ringkas
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <ShareChoiceModal
        open={shareChoiceOpen}
        title={item.title}
        url={buildSocialShareUrl(mode, item.id)}
        onClose={() => setShareChoiceOpen(false)}
        onChooseProfile={
          onShareToProfile
            ? () =>
                onShareToProfile({
                  itemKind: mode,
                  itemId: item.id,
                  title: item.title,
                  arab: item.arab,
                  latin: item.latin,
                  arti: item.arti,
                })
            : undefined
        }
        onChooseImage={() =>
          setQuoteTarget({
            source: item.title,
            arabic: item.arab,
            latin: item.latin,
            translation: item.arti,
            kind: mode,
            itemId: item.id,
            url: buildSocialShareUrl(mode, item.id),
          })
        }
        onChooseLink={handleShareLink}
      />

      <QuoteShareModal
        open={Boolean(quoteTarget)}
        quote={quoteTarget}
        onClose={() => setQuoteTarget(null)}
        onToast={onToast}
      />
    </div>
  );
}
