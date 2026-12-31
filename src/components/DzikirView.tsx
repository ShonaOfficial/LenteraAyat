import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  CircleDot,
  Clock,
  Copy,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { DoaDetailView } from './DoaDetailView';
import { QuoteShareModal, type QuoteCardData } from './modals/QuoteShareModal';
import { ShareChoiceModal } from './modals/ShareChoiceModal';
import type {
  DzikirItem,
  DzikirSubmission,
  DzikirVisibility,
  PublicUserProfile,
  ShareToProfilePayload,
  SocialItemStats,
} from '../types';
import {
  EMPTY_SOCIAL_STATS,
  buildSocialShareUrl,
  fetchSocialSummary,
  incrementSocialShare,
  subscribeSocialStream,
  toggleSocialLike,
} from '../utils/cloudSync';

type FilterTab = 'all' | 'builtin' | 'admin' | 'community' | 'shared' | 'custom';

interface DzikirViewProps {
  mode: 'doa' | 'dzikir';
  items: DzikirItem[];
  adminDoaMeta?: Record<string, string>;
  mySubmissions?: DzikirSubmission[];
  token?: string | null;
  currentUserId?: string;
  currentUserName?: string;
  currentUserPicture?: string;
  isAdmin?: boolean;
  isLoggedIn?: boolean;
  selectedItemId?: string | null;
  onSelectItem?: (id: string | null) => void;
  onRequireLogin?: () => void;
  onAddCustom: (item: Omit<DzikirItem, 'id' | 'isCustom'>) => void;
  onUpdateCustom: (id: string, item: Omit<DzikirItem, 'id' | 'isCustom'>) => void;
  onDeleteCustom: (id: string) => void;
  onShareSubmission?: (item: DzikirItem) => Promise<void>;
  onAdoptSharedItem?: (item: DzikirItem) => void;
  onChangeCustomVisibility?: (id: string, visibility: DzikirVisibility) => void;
  onRequestDeleteSubmission?: (submissionId: string, reason: string) => Promise<void>;
  onCancelDeleteRequest?: (submissionId: string) => Promise<void>;
  onOpenInTasbih?: (id: string) => void;
  onOpenTasbihPage?: () => void;
  onSwitchMode: (mode: 'doa' | 'dzikir') => void;
  commentsEnabled?: boolean;
  commentInitialCount?: number;
  replyInitialCount?: number;
  commentLoadMoreStep?: number;
  commentBanUntil?: number;
  commentBanReason?: string;
  onOpenUserProfile?: (profile: PublicUserProfile) => void;
  onShareToProfile?: (payload: ShareToProfilePayload) => void;
  onToast: (msg: string) => void;
}

export function DzikirView({
  mode,
  items,
  adminDoaMeta,
  mySubmissions = [],
  token,
  currentUserId,
  currentUserName,
  currentUserPicture,
  isAdmin = false,
  isLoggedIn = false,
  selectedItemId,
  onSelectItem,
  onRequireLogin,
  onAddCustom,
  onUpdateCustom,
  onDeleteCustom,
  onShareSubmission,
  onAdoptSharedItem,
  onChangeCustomVisibility,
  onRequestDeleteSubmission,
  onCancelDeleteRequest,
  onOpenInTasbih,
  onOpenTasbihPage,
  onSwitchMode,
  commentsEnabled = true,
  commentInitialCount,
  replyInitialCount,
  commentLoadMoreStep,
  commentBanUntil = 0,
  commentBanReason = '',
  onOpenUserProfile,
  onShareToProfile,
  onToast,
}: DzikirViewProps) {
  const isDoa = mode === 'doa';
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<QuoteCardData | null>(null);
  const [shareTarget, setShareTarget] = useState<DzikirItem | null>(null);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [busySubId, setBusySubId] = useState<string | null>(null);
  const [deleteReqTargetId, setDeleteReqTargetId] = useState<string | null>(null);
  const [deleteReqReason, setDeleteReqReason] = useState('');
  const [socialStatsMap, setSocialStatsMap] = useState<Record<string, SocialItemStats>>({});
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [scrollDetailComments, setScrollDetailComments] = useState(false);
  const [likeBusyId, setLikeBusyId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const [title, setTitle] = useState('');
  const [arab, setArab] = useState('');
  const [latin, setLatin] = useState('');
  const [arti, setArti] = useState('');
  const [target, setTarget] = useState(isDoa ? 1 : 33);
  const [visibility, setVisibility] = useState<DzikirVisibility>('private');

  const labelSingular = isDoa ? 'Doa' : 'Dzikir';
  const labelLower = isDoa ? 'doa' : 'dzikir';

  const activeItemId = selectedItemId !== undefined ? selectedItemId : internalSelectedId;
  const [displayedItemId, setDisplayedItemId] = useState<string | null>(activeItemId);
  const [viewPhase, setViewPhase] = useState<
    'idle' | 'list-out' | 'detail-in' | 'detail-out' | 'list-in'
  >(() => (activeItemId ? 'detail-in' : 'idle'));
  const transitionTimerRef = useRef<number | null>(null);

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTransitionTimer(), [clearTransitionTimer]);

  // Synchronize external activeItemId changes (deep links, notifications) with smooth animation
  useEffect(() => {
    if (activeItemId === displayedItemId) return;
    clearTransitionTimer();
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (activeItemId) {
      if (reduced || displayedItemId) {
        setDisplayedItemId(activeItemId);
        setViewPhase('detail-in');
      } else {
        setViewPhase('list-out');
        transitionTimerRef.current = window.setTimeout(() => {
          setDisplayedItemId(activeItemId);
          setViewPhase('detail-in');
          transitionTimerRef.current = null;
        }, 140);
      }
    } else if (displayedItemId) {
      if (reduced) {
        setDisplayedItemId(null);
        setViewPhase('idle');
      } else {
        setViewPhase('detail-out');
        transitionTimerRef.current = window.setTimeout(() => {
          setDisplayedItemId(null);
          setViewPhase('list-in');
          transitionTimerRef.current = null;
        }, 190);
      }
    }
  }, [activeItemId, displayedItemId, clearTransitionTimer]);

  const setActiveItemId = useCallback(
    (id: string | null, toComments = false) => {
      setScrollDetailComments(toComments);
      if (onSelectItem) onSelectItem(id);
      else setInternalSelectedId(id);
    },
    [onSelectItem]
  );

  // Load initial social summary stats (likes, comments, shares)
  useEffect(() => {
    let active = true;
    fetchSocialSummary(token).then((stats) => {
      if (!active) return;
      setSocialStatsMap(stats);
    });
    return () => {
      active = false;
    };
  }, [token]);

  // Real-time SSE subscription for list counters
  useEffect(() => {
    return subscribeSocialStream('*', {
      onStatsUpdated: ({ itemId, stats }) => {
        setSocialStatsMap((prev) => ({
          ...prev,
          [itemId]: {
            ...stats,
            likedByMe: prev[itemId]?.likedByMe ?? false,
          },
        }));
      },
      onSyncSummary: ({ stats }) => {
        setSocialStatsMap((prev) => {
          const next: Record<string, SocialItemStats> = {};
          for (const [id, st] of Object.entries(stats)) {
            next[id] = {
              ...st,
              likedByMe: prev[id]?.likedByMe ?? false,
            };
          }
          return next;
        });
      },
    });
  }, []);

  const handleStatsChanged = useCallback((itemId: string, next: SocialItemStats) => {
    setSocialStatsMap((prev) => ({ ...prev, [itemId]: next }));
  }, []);

  const handleCardLike = async (itemId: string) => {
    if (!token) {
      onRequireLogin?.();
      return;
    }
    if (likeBusyId === itemId) return;
    setLikeBusyId(itemId);
    const prev = socialStatsMap[itemId] || { ...EMPTY_SOCIAL_STATS };
    const optimisticLiked = !prev.likedByMe;
    setSocialStatsMap((m) => ({
      ...m,
      [itemId]: {
        ...prev,
        likedByMe: optimisticLiked,
        likeCount: Math.max(0, prev.likeCount + (optimisticLiked ? 1 : -1)),
      },
    }));
    try {
      const res = await toggleSocialLike(token, itemId);
      setSocialStatsMap((m) => ({ ...m, [itemId]: res.stats }));
    } catch {
      setSocialStatsMap((m) => ({ ...m, [itemId]: prev }));
      onToast('Gagal memperbarui suka');
    } finally {
      setLikeBusyId(null);
    }
  };

  const handleCardShareLink = async (item: DzikirItem) => {
    const shareUrl = buildSocialShareUrl(mode, item.id);
    const shareTitle = `${item.title} — Lentera Ayat`;
    const shareText = item.arti ? `${item.title}\n"${item.arti}"` : item.title;
    let didShare = false;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        didShare = true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    if (!didShare) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        onToast(`Link ${labelLower} disalin`);
        didShare = true;
      } catch {
        onToast('Gagal menyalin link');
      }
    }
    if (didShare) {
      const next = await incrementSocialShare(item.id, token);
      if (next) setSocialStatsMap((m) => ({ ...m, [item.id]: next }));
    }
  };

  const getSourceLabel = useCallback(
    (item: DzikirItem) => {
      if (item.isCustom) return `${labelSingular} Kustom`;
      if (item.isSharedCustom) {
        return item.authorName ? `Dari ${item.authorName}` : 'Dari Pengguna';
      }
      if (item.source === 'community') return 'Komunitas';
      if (item.source === 'builtin') return 'Bawaan';
      if (adminDoaMeta?.[item.id]) return `${adminDoaMeta[item.id]} · Pilihan Admin`;
      return 'Bawaan';
    },
    [labelSingular, adminDoaMeta]
  );

  const { subBySourceId, subById } = useMemo(() => {
    const bySource = new Map<string, DzikirSubmission>();
    const byId = new Map<string, DzikirSubmission>();
    for (const s of mySubmissions) {
      if (s.status === 'deleted') continue;
      byId.set(s.id, s);
      bySource.set(s.sourceItemId, s);
    }
    return { subBySourceId: bySource, subById: byId };
  }, [mySubmissions]);

  const counts = useMemo(() => {
    let builtin = 0;
    let admin = 0;
    let community = 0;
    let shared = 0;
    let custom = 0;
    for (const item of items) {
      if (item.isCustom) custom += 1;
      else if (item.isSharedCustom) shared += 1;
      else if (item.source === 'community') community += 1;
      else if (item.source === 'builtin') builtin += 1;
      else if (adminDoaMeta?.[item.id]) admin += 1;
      else builtin += 1;
    }
    return { all: items.length, builtin, admin, community, shared, custom };
  }, [items, adminDoaMeta]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'custom' && !item.isCustom) return false;
      if (filter === 'shared' && !item.isSharedCustom) return false;
      if (filter === 'community' && item.source !== 'community') return false;
      if (
        filter === 'admin' &&
        (item.isCustom || item.isSharedCustom || item.source === 'community' || item.source === 'builtin' || !adminDoaMeta?.[item.id])
      ) {
        return false;
      }
      if (
        filter === 'builtin' &&
        (item.isCustom || item.isSharedCustom || item.source === 'community' || (item.source !== 'builtin' && adminDoaMeta?.[item.id]))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.latin.toLowerCase().includes(q) ||
        item.arti.toLowerCase().includes(q) ||
        item.arab.includes(q) ||
        (item.authorName || '').toLowerCase().includes(q)
      );
    });
  }, [items, filter, search, adminDoaMeta]);

  const resetForm = () => {
    setTitle('');
    setArab('');
    setLatin('');
    setArti('');
    setTarget(isDoa ? 1 : 33);
    setVisibility('private');
    setEditingId(null);
    setShowForm(false);
  };

  const handleStartEdit = (item: DzikirItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setArab(item.arab || '');
    setLatin(item.latin || '');
    setArti(item.arti || '');
    setTarget(isDoa ? 1 : Math.max(1, item.target || 33));
    setVisibility(item.visibility || 'private');
    setShowForm(true);
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onToast(`Judul ${labelLower} wajib diisi`);
      return;
    }
    const payload = {
      title: title.trim(),
      arab: arab.trim(),
      latin: latin.trim(),
      arti: arti.trim(),
      target: isDoa ? 1 : Math.max(1, Math.min(10000, Number(target) || 33)),
      kind: mode,
      visibility,
    };
    if (editingId) {
      onUpdateCustom(editingId, payload);
    } else {
      onAddCustom(payload);
      setFilter('all');
    }
    resetForm();
  };

  const handleCopy = async (item: DzikirItem) => {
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
      onToast(`Gagal menyalin ${labelLower}`);
    }
  };

  const filterTabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: counts.all },
    { id: 'builtin', label: 'Bawaan', count: counts.builtin },
    ...(counts.admin > 0
      ? [{ id: 'admin' as FilterTab, label: 'Pilihan Admin', count: counts.admin }]
      : []),
    ...(counts.community > 0
      ? [{ id: 'community' as FilterTab, label: 'Komunitas', count: counts.community }]
      : []),
    ...(counts.shared > 0
      ? [{ id: 'shared' as FilterTab, label: 'Dari Pengguna', count: counts.shared }]
      : []),
    { id: 'custom', label: `${labelSingular} Kustom`, count: counts.custom },
  ];

  const selectedItem = useMemo(
    () => (displayedItemId ? items.find((i) => i.id === displayedItemId) || null : null),
    [displayedItemId, items]
  );

  if (selectedItem) {
    const detailAnimClass =
      viewPhase === 'detail-out' ? 'animate-doa-detail-out' : 'animate-doa-detail-in';
    return (
      <div className={`h-full will-change-transform ${detailAnimClass}`}>
        <DoaDetailView
          mode={mode}
          item={selectedItem}
          sourceLabel={getSourceLabel(selectedItem)}
          initialStats={socialStatsMap[selectedItem.id]}
          token={token}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserPicture={currentUserPicture}
          isAdmin={isAdmin}
          scrollToComments={scrollDetailComments}
          onBack={() => setActiveItemId(null)}
          onRequireLogin={() => onRequireLogin?.()}
          onStatsChanged={handleStatsChanged}
          onOpenInTasbih={onOpenInTasbih}
          onOpenUserProfile={onOpenUserProfile}
          onShareToProfile={onShareToProfile}
          commentsEnabled={commentsEnabled}
          initialCommentsCount={commentInitialCount}
          initialRepliesCount={replyInitialCount}
          loadMoreStep={commentLoadMoreStep}
          commentBanUntil={commentBanUntil}
          commentBanReason={commentBanReason}
          onToast={onToast}
        />
      </div>
    );
  }

  const listAnimClass =
    viewPhase === 'list-out'
      ? 'animate-doa-list-out'
      : viewPhase === 'list-in'
        ? 'animate-doa-list-in'
        : '';

  return (
    <div className={`h-full overflow-y-auto px-4 py-5 ${listAnimClass}`}>
      <div className="max-w-[960px] mx-auto space-y-5 pb-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl icon-neu-box flex items-center justify-center text-[var(--primary-ink)] shrink-0">
              {isDoa ? (
                <Heart className="w-5 h-5" strokeWidth={1.9} />
              ) : (
                <Sparkles className="w-5 h-5" strokeWidth={1.9} />
              )}
            </div>
            <div>
              <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--ink)] leading-tight">
                {isDoa ? 'Doa-Doa Harian & Kustom' : 'Dzikir & Wirid'}
              </h1>
              <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5 max-w-xl">
                {isDoa
                  ? 'Kumpulan doa pilihan harian beserta doa kustom pribadi Anda untuk dibaca dan disalin setiap saat.'
                  : 'Kumpulan dzikir, istighfar, shalawat, dan wirid kustom pribadi Anda. Dapat langsung dihitung di Tasbih Digital.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSwitchMode(isDoa ? 'dzikir' : 'doa')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] text-[var(--ink)] px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap transition"
            >
              {isDoa ? (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                  Buka Dzikir
                </>
              ) : (
                <>
                  <Heart className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                  Buka Doa
                </>
              )}
            </button>

            {!isDoa && onOpenTasbihPage && (
              <button
                type="button"
                onClick={onOpenTasbihPage}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] text-[var(--primary-ink)] px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap transition"
              >
                <CircleDot className="w-3.5 h-3.5" />
                Tasbih Digital
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  resetForm();
                } else {
                  setEditingId(null);
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:brightness-110 text-white px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {showForm ? 'Tutup Form' : `Tambah ${labelSingular} Kustom`}
            </button>
          </div>
        </div>

        {/* Custom Doa / Dzikir Form */}
        {showForm && (
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-5 space-y-3 animate-modal-rise"
            style={{ boxShadow: 'var(--shadow-soft)' }}
          >
            <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
              {editingId ? `Edit ${labelSingular} Kustom` : `Tambah ${labelSingular} Kustom`}
            </h2>
            <div className={isDoa ? 'block' : 'grid sm:grid-cols-[1fr_140px] gap-3'}>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                  Judul {labelSingular} *
                </span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    isDoa
                      ? 'Contoh: Doa Kesembuhan Orang Tua'
                      : 'Contoh: Wirid Pagi Pribadi'
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                />
              </label>
              {!isDoa && (
                <label className="block space-y-1">
                  <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                    Target Hitung
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={target}
                    onChange={(e) => setTarget(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)] tabular-nums"
                  />
                </label>
              )}
            </div>
            <label className="block space-y-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Teks Arab (opsional)
              </span>
              <input
                type="text"
                dir="rtl"
                value={arab}
                onChange={(e) => setArab(e.target.value)}
                placeholder="بِسْمِ اللّٰهِ..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-arabic text-[20px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Latin
              </span>
              <input
                type="text"
                value={latin}
                onChange={(e) => setLatin(e.target.value)}
                placeholder={`Transliterasi bacaan ${labelLower}`}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Arti / Terjemahan
              </span>
              <textarea
                rows={2}
                value={arti}
                onChange={(e) => setArti(e.target.value)}
                placeholder={`Makna ${labelLower}...`}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)] resize-none"
              />
            </label>

            {/* Visibility Selector */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Siapa yang Bisa Melihat?
              </span>
              <div
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                role="radiogroup"
                aria-label="Visibilitas bacaan kustom"
              >
                {(
                  [
                    {
                      id: 'private' as DzikirVisibility,
                      label: 'Hanya Saya',
                      desc: 'Pribadi, tersimpan di akunmu',
                      icon: Lock,
                    },
                    {
                      id: 'profile' as DzikirVisibility,
                      label: 'Bagikan di Profil',
                      desc: 'Tampil di halaman profilmu',
                      icon: User,
                    },
                    {
                      id: 'public' as DzikirVisibility,
                      label: 'Bagikan Publik',
                      desc: 'Tampil di profil & tab Dari Pengguna',
                      icon: Globe,
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = visibility === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setVisibility(opt.id)}
                      className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--primary)]/50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[12px] font-bold leading-tight">{opt.label}</p>
                        <p className="text-[10.5px] text-[var(--ink-muted)] leading-snug mt-0.5">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10.5px] text-[var(--ink-muted)] leading-relaxed">
                Bacaan yang dibagikan tetap bisa diajukan menjadi permanen di katalog utama (dengan persetujuan Admin).
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-bold text-[var(--ink-muted)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--primary)] text-white px-5 py-2 text-xs font-bold cursor-pointer"
              >
                {editingId ? 'Simpan Perubahan' : `Simpan ${labelSingular}`}
              </button>
            </div>
          </form>
        )}

        {/* Filter Chips & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 transition ${
                  filter === tab.id
                    ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
                }`}
              >
                {tab.label}{' '}
                <span className="opacity-75 tabular-nums">({tab.count})</span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Cari ${labelLower}...`}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] pl-9 pr-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>

        {/* Cards Grid */}
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-12 px-6 text-center space-y-2.5">
            <p className="text-sm font-bold text-[var(--ink)]">
              {filter === 'custom'
                ? `Belum ada ${labelLower} kustom`
                : `Tidak ada ${labelLower} yang cocok`}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {filter === 'custom'
                ? `Klik tombol "Tambah ${labelSingular} Kustom" di atas untuk menyimpan ${labelLower} pribadi Anda.`
                : 'Coba ubah kata kunci pencarian atau pilih tab filter lain.'}
            </p>
            {filter === 'custom' && (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah {labelSingular} Kustom
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => {
              const linkedSub = item.isCustom
                ? subBySourceId.get(item.id)
                : item.submissionId
                  ? subById.get(item.submissionId)
                  : undefined;
              const isApprovedCommunity = item.source === 'community';
              const isOwnApproved =
                isApprovedCommunity &&
                ((currentUserId && item.authorId === currentUserId) || Boolean(linkedSub));
              const canDirectDelete =
                item.isCustom &&
                (!linkedSub ||
                  linkedSub.status === 'pending' ||
                  linkedSub.status === 'rejected');

              const itemStats = socialStatsMap[item.id] || EMPTY_SOCIAL_STATS;

              const isSharedFromOther = Boolean(
                item.isSharedCustom && (!currentUserId || item.authorId !== currentUserId)
              );
              const itemVis: DzikirVisibility = item.visibility || 'private';

              return (
                <article
                  key={`${item.isSharedCustom ? `shared_${item.authorId}_` : ''}${item.id}`}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-4 flex flex-col justify-between gap-3 transition hover:border-emeraldDeep/40"
                  style={{ boxShadow: 'var(--shadow-soft)' }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setActiveItemId(item.id, false)}
                          className="min-w-0 text-left cursor-pointer group block w-full"
                        >
                          <h3 className="text-[14.5px] font-bold text-[var(--ink)] group-hover:text-[var(--primary-ink)] transition-colors">
                            {item.title}
                          </h3>
                        </button>
                        <p className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>
                            {item.isCustom
                              ? `${labelSingular} Kustom`
                              : item.isSharedCustom
                                ? 'Dibagikan Pengguna'
                                : isApprovedCommunity
                                  ? isOwnApproved
                                    ? 'Karya Anda · Permanen'
                                    : `Komunitas${item.authorName ? ` · ${item.authorName}` : ''}`
                                  : item.source === 'builtin'
                                    ? 'Bawaan'
                                    : adminDoaMeta?.[item.id]
                                      ? `${adminDoaMeta[item.id]} · Pilihan Admin`
                                      : 'Bawaan'}
                            {!isDoa ? ` · Target ${item.target}x` : ''}
                          </span>
                          {item.isSharedCustom && item.authorId && item.authorName && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenUserProfile?.({
                                  id: item.authorId!,
                                  name: item.authorName!,
                                  picture: item.authorPicture || '',
                                  isAdmin: item.authorIsAdmin,
                                })
                              }
                              className="inline-flex items-center gap-1 font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                            >
                              · {item.authorName}
                            </button>
                          )}
                        </p>

                        {/* Own Custom Visibility Badge (quick-toggleable) */}
                        {item.isCustom && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {onChangeCustomVisibility ? (
                              <select
                                value={itemVis}
                                aria-label={`Visibilitas ${item.title}`}
                                onChange={(e) =>
                                  onChangeCustomVisibility(
                                    item.id,
                                    e.target.value as DzikirVisibility
                                  )
                                }
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer outline-none ${
                                  itemVis === 'public'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                    : itemVis === 'profile'
                                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300'
                                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                                }`}
                              >
                                <option value="private">Hanya Saya</option>
                                <option value="profile">Di Profil</option>
                                <option value="public">Publik</option>
                              </select>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                                  itemVis === 'public'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                    : itemVis === 'profile'
                                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300'
                                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {itemVis === 'public' ? (
                                  <>
                                    <Globe className="w-2.5 h-2.5" />
                                    Publik
                                  </>
                                ) : itemVis === 'profile' ? (
                                  <>
                                    <User className="w-2.5 h-2.5" />
                                    Di Profil
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-2.5 h-2.5" />
                                    Hanya Saya
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        )}

                        {item.isSharedCustom && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            <Globe className="w-3 h-3" />
                            Publik dari Pengguna
                          </span>
                        )}

                        {/* Submission Status Badges */}
                        {linkedSub?.status === 'pending' && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                            <Clock className="w-3 h-3" />
                            Menunggu persetujuan Admin
                          </span>
                        )}
                        {linkedSub?.status === 'rejected' && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                            <XCircle className="w-3 h-3" />
                            Ditolak Admin{linkedSub.adminNote ? `: ${linkedSub.adminNote}` : ''}
                          </span>
                        )}
                        {isOwnApproved && linkedSub?.status === 'delete_requested' && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                            <Clock className="w-3 h-3" />
                            Permintaan hapus menunggu Admin
                          </span>
                        )}
                        {isApprovedCommunity && !isOwnApproved && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-teal-500/15 border border-teal-500/25 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                            <Users className="w-3 h-3" />
                            Disetujui Admin
                          </span>
                        )}
                        {isOwnApproved && linkedSub?.status === 'approved' && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-teal-500/15 border border-teal-500/25 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                            <CheckCircle2 className="w-3 h-3" />
                            Publik &amp; Permanen
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition"
                          aria-label={`Salin ${item.title}`}
                          title="Salin bacaan"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition"
                            aria-label={`Edit ${item.title}`}
                            title={`Edit ${labelLower} kustom`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDirectDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingId === item.id) resetForm();
                              onDeleteCustom(item.id);
                            }}
                            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition"
                            aria-label={`Hapus ${item.title}`}
                            title="Hapus item kustom"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveItemId(item.id, false)}
                      className="block w-full text-left cursor-pointer"
                    >
                      {item.arab && (
                        <p
                          dir="rtl"
                          className="font-arabic text-[24px] leading-[1.95] text-[var(--arab-ink)] text-right my-2"
                        >
                          {item.arab}
                        </p>
                      )}
                      {item.latin && (
                        <p className="text-[12px] font-semibold italic text-[var(--primary-ink)] mb-1 leading-relaxed">
                          {item.latin}
                        </p>
                      )}
                      {item.arti && (
                        <p className="text-[12px] leading-relaxed text-[var(--arti-ink)]">
                          &ldquo;{item.arti}&rdquo;
                        </p>
                      )}
                    </button>
                  </div>

                  {/* Social Engagement Bar: Like / Komentar / Bagikan */}
                  <div className="pt-2.5 border-t border-[var(--border-subtle)]/80 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCardLike(item.id)}
                        disabled={likeBusyId === item.id}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold cursor-pointer transition ${
                          itemStats.likedByMe
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-500/10'
                        }`}
                        aria-label={`Suka ${item.title}`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${itemStats.likedByMe ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{itemStats.likeCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveItemId(item.id, true)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition"
                        aria-label={`Komentar ${item.title}`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="tabular-nums">{itemStats.commentCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShareTarget(item)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] cursor-pointer transition"
                        aria-label={`Bagikan ${item.title}`}
                        title="Bagikan gambar atau tautan"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span className="tabular-nums">{itemStats.shareCount}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveItemId(item.id, false)}
                      className="text-[11px] font-bold text-[var(--primary-ink)] hover:underline cursor-pointer px-1.5 py-1 shrink-0"
                    >
                      Buka &amp; Diskusi
                    </button>
                  </div>

                  {/* Inline Delete Request Box for Own Approved Item */}
                  {isOwnApproved &&
                    linkedSub &&
                    deleteReqTargetId === linkedSub.id &&
                    onRequestDeleteSubmission && (
                      <div className="rounded-xl border border-amber-400/30 bg-[var(--surface)] p-3 space-y-2">
                        <p className="text-[11px] font-bold text-[var(--ink)]">
                          Ajukan penghapusan ke Admin
                        </p>
                        <input
                          type="text"
                          maxLength={300}
                          value={deleteReqReason}
                          onChange={(e) => setDeleteReqReason(e.target.value)}
                          placeholder="Alasan permintaan hapus (opsional)"
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-1.5 text-[11.5px] text-[var(--ink)] outline-none focus:border-amber-400/60"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteReqTargetId(null);
                              setDeleteReqReason('');
                            }}
                            className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-muted)] cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busySubId === linkedSub.id}
                            onClick={async () => {
                              setBusySubId(linkedSub.id);
                              try {
                                await onRequestDeleteSubmission(
                                  linkedSub.id,
                                  deleteReqReason.trim()
                                );
                                setDeleteReqTargetId(null);
                                setDeleteReqReason('');
                              } finally {
                                setBusySubId(null);
                              }
                            }}
                            className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            {busySubId === linkedSub.id ? 'Mengirim...' : 'Kirim Permintaan'}
                          </button>
                        </div>
                      </div>
                    )}

                  <div className="space-y-2">
                    {/* Community Share / Request Permanent Action Row */}
                    {item.isCustom &&
                      onShareSubmission &&
                      (!linkedSub || linkedSub.status === 'rejected') && (
                        <button
                          type="button"
                          disabled={busySubId === item.id}
                          onClick={async () => {
                            setBusySubId(item.id);
                            try {
                              await onShareSubmission(item);
                            } finally {
                              setBusySubId(null);
                            }
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 py-2 text-[11.5px] font-bold cursor-pointer transition disabled:opacity-60"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {busySubId === item.id
                            ? 'Mengajukan...'
                            : linkedSub?.status === 'rejected'
                              ? 'Ajukan Ulang ke Admin'
                              : isLoggedIn
                                ? 'Ajukan Jadi Permanen (ACC Admin)'
                                : 'Masuk & Ajukan Permanen'}
                        </button>
                      )}

                    {/* Actions for Shared Custom Items from Other Users */}
                    {isSharedFromOther && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {onAdoptSharedItem && (
                          <button
                            type="button"
                            onClick={() => onAdoptSharedItem(item)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary-ink)] hover:text-white py-2 px-2.5 text-[11px] font-bold cursor-pointer transition"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                            Simpan ke Milik Saya
                          </button>
                        )}
                        {onShareSubmission && (
                          <button
                            type="button"
                            disabled={busySubId === item.id}
                            onClick={async () => {
                              setBusySubId(item.id);
                              try {
                                await onShareSubmission(item);
                              } finally {
                                setBusySubId(null);
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 py-2 px-2.5 text-[11px] font-bold cursor-pointer transition disabled:opacity-60"
                          >
                            <Send className="w-3.5 h-3.5 shrink-0" />
                            {busySubId === item.id ? 'Mengusulkan...' : 'Ajukan Permanen'}
                          </button>
                        )}
                      </div>
                    )}

                    {isOwnApproved && linkedSub && linkedSub.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteReqTargetId(linkedSub.id);
                          setDeleteReqReason('');
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/20 text-amber-700 dark:text-amber-300 py-2 text-[11.5px] font-bold cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Ajukan Hapus ke Admin
                      </button>
                    )}

                    {isOwnApproved &&
                      linkedSub &&
                      linkedSub.status === 'delete_requested' &&
                      onCancelDeleteRequest && (
                        <button
                          type="button"
                          disabled={busySubId === linkedSub.id}
                          onClick={async () => {
                            setBusySubId(linkedSub.id);
                            try {
                              await onCancelDeleteRequest(linkedSub.id);
                            } finally {
                              setBusySubId(null);
                            }
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[var(--ink-muted)] py-2 text-[11.5px] font-bold cursor-pointer transition disabled:opacity-60"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          Batalkan Permintaan Hapus
                        </button>
                      )}

                    {!isDoa && onOpenInTasbih && (
                      <button
                        type="button"
                        onClick={() => onOpenInTasbih(item.id)}
                        className="w-full rounded-xl bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary-ink)] hover:text-white py-2 text-[12px] font-bold cursor-pointer transition-colors"
                      >
                        Hitung di Tasbih
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ShareChoiceModal
        open={Boolean(shareTarget)}
        title={shareTarget?.title || ''}
        url={shareTarget ? buildSocialShareUrl(mode, shareTarget.id) : ''}
        onClose={() => setShareTarget(null)}
        onChooseProfile={
          onShareToProfile && shareTarget
            ? () =>
                onShareToProfile({
                  itemKind: mode,
                  itemId: shareTarget.id,
                  title: shareTarget.title,
                  arab: shareTarget.arab,
                  latin: shareTarget.latin,
                  arti: shareTarget.arti,
                })
            : undefined
        }
        onChooseImage={() => {
          if (!shareTarget) return;
          setQuoteTarget({
            source: shareTarget.title,
            arabic: shareTarget.arab,
            latin: shareTarget.latin,
            translation: shareTarget.arti,
            kind: isDoa ? 'doa' : 'dzikir',
            itemId: shareTarget.id,
            url: buildSocialShareUrl(mode, shareTarget.id),
          });
        }}
        onChooseLink={() => {
          if (shareTarget) handleCardShareLink(shareTarget);
        }}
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
