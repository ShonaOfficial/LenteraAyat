import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  Camera,
  ExternalLink,
  Flag,
  Headphones,
  Heart,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ProfilePostComments } from './ProfilePostComments';
import { QuoteShareModal, type QuoteCardData } from './modals/QuoteShareModal';
import { ShareChoiceModal } from './modals/ShareChoiceModal';
import type {
  CloudAuth,
  CloudUser,
  ProfilePost,
  ProfilePostKind,
  PublicUserProfile,
  UserProfileDetail,
} from '../types';
import {
  compressAvatarFile,
  compressCoverFile,
  extractApiErrorMessage,
  formatRelativeTimeId,
  isSafeAvatarUrl,
  isSafeCoverUrl,
} from '../utils/avatar';
import {
  buildUserProfileUrl,
  deleteProfilePost,
  fetchUserProfileDetail,
  fetchUserProfilePosts,
  incrementSocialShare,
  reportUserProfile,
  respondFriendRequest,
  sendFriendRequest,
  setUserBlockStatus,
  toggleSocialLike,
  updateMyProfile,
} from '../utils/cloudSync';
import { formatDurationCompact } from '../utils/helpers';

const REPORT_REASONS = [
  'Nama atau foto profil tidak pantas',
  'Pelecehan atau ujaran kasar',
  'Spam atau penipuan',
  'Akun palsu / peniruan identitas',
];

type ProfileSubTab = 'posts' | 'stats';
type PostFilter = 'all' | ProfilePostKind;

interface UserProfileViewProps {
  targetProfile: PublicUserProfile | null;
  cloudAuth: CloudAuth;
  dmEnabled?: boolean;
  commentsEnabled?: boolean;
  focusPostId?: string | null;
  onBack: () => void;
  onStartMessage: (profile: PublicUserProfile) => void;
  onOpenSettings: (subTab?: 'stats' | 'friends' | 'blocked') => void;
  onOpenAyatInMushaf: (surahNo: number, ayatNo: number) => void;
  onOpenSocialItem: (kind: 'doa' | 'dzikir', itemId: string) => void;
  onOpenUserProfile?: (profile: PublicUserProfile) => void;
  onRequireLogin: () => void;
  onProfileUpdated?: (user: CloudUser) => void;
  onSocialMutated?: () => void;
  onToast: (msg: string) => void;
}

const POST_KIND_META: Record<
  ProfilePostKind,
  { label: string; badgeClass: string }
> = {
  ayat: {
    label: "Ayat Al-Qur'an",
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
  },
  doa: {
    label: 'Doa',
    badgeClass: 'bg-amber-400/15 text-amber-700 dark:text-amber-300 border-amber-400/35',
  },
  dzikir: {
    label: 'Dzikir',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
};

export function UserProfileView({
  targetProfile,
  cloudAuth,
  dmEnabled = true,
  commentsEnabled = true,
  focusPostId = null,
  onBack,
  onStartMessage,
  onOpenSettings,
  onOpenAyatInMushaf,
  onOpenSocialItem,
  onOpenUserProfile,
  onRequireLogin,
  onProfileUpdated,
  onSocialMutated,
  onToast,
}: UserProfileViewProps) {
  const [detail, setDetail] = useState<UserProfileDetail | null>(null);
  const [posts, setPosts] = useState<ProfilePost[]>([]);
  const [postsHidden, setPostsHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [likeBusyMap, setLikeBusyMap] = useState<Record<string, boolean>>({});
  const [expandedCommentsMap, setExpandedCommentsMap] = useState<Record<string, boolean>>(() =>
    focusPostId ? { [focusPostId]: true } : {}
  );
  const [sharePostTarget, setSharePostTarget] = useState<ProfilePost | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<QuoteCardData | null>(null);

  const [subTab, setSubTab] = useState<ProfileSubTab>('posts');
  const [postFilter, setPostFilter] = useState<PostFilter>('all');

  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Self avatar & cover photo editing
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaBusy, setMediaBusy] = useState<'avatar' | 'cover' | null>(null);
  const [photoEditorTarget, setPhotoEditorTarget] = useState<'avatar' | 'cover' | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [coverImgBroken, setCoverImgBroken] = useState(false);

  const resolvedTargetId = targetProfile?.id || cloudAuth.user?.id || '';
  const isViewerAdmin = Boolean(cloudAuth.user?.isAdmin);
  const isSelf = Boolean(
    detail?.relationship.isSelf ||
      (cloudAuth.user?.id && resolvedTargetId === cloudAuth.user.id)
  );

  const loadProfileData = useCallback(async () => {
    if (!resolvedTargetId || !cloudAuth.token) return;
    setLoading(true);
    try {
      const [det, postsRes] = await Promise.all([
        fetchUserProfileDetail(cloudAuth.token, resolvedTargetId),
        fetchUserProfilePosts(cloudAuth.token, resolvedTargetId),
      ]);
      setDetail(det);
      setPosts(postsRes.posts);
      setPostsHidden(postsRes.hiddenByPrivacy);
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal memuat halaman profil.'));
    } finally {
      setLoading(false);
    }
  }, [resolvedTargetId, cloudAuth.token, onToast]);

  useEffect(() => {
    setDetail(null);
    setPosts([]);
    setPostsHidden(false);
    setReportOpen(false);
    setSubTab('posts');
    setPostFilter('all');
    if (cloudAuth.token && resolvedTargetId) {
      loadProfileData();
    }
  }, [resolvedTargetId, cloudAuth.token, loadProfileData]);

  useEffect(() => {
    if (!focusPostId) return;
    setSubTab('posts');
    setPostFilter('all');
    setExpandedCommentsMap((prev) => ({ ...prev, [focusPostId]: true }));
    if (posts.some((p) => p.id === focusPostId)) {
      const timer = window.setTimeout(() => {
        document.getElementById(`profile-post-${focusPostId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [focusPostId, posts]);

  const filteredPosts = useMemo(() => {
    if (postFilter === 'all') return posts;
    return posts.filter((p) => p.itemKind === postFilter);
  }, [posts, postFilter]);

  const displayProfile: PublicUserProfile = detail?.profile ||
    targetProfile || {
      id: cloudAuth.user?.id || '',
      name: cloudAuth.user?.name || 'Pengguna',
      picture: cloudAuth.user?.picture || '',
      coverPicture: cloudAuth.user?.coverPicture || '',
      isAdmin: cloudAuth.user?.isAdmin,
    };

  const stats = detail?.stats || null;
  const friendStatus = detail?.relationship.friendStatus || 'none';
  const blockedByMe = Boolean(detail?.relationship.blockedByMe);
  const blockedMe = Boolean(detail?.relationship.blockedMe);
  const statsHiddenByPrivacy = Boolean(detail?.relationship.statsHiddenByPrivacy);

  const joinedLabel = displayProfile.createdAt
    ? new Date(displayProfile.createdAt).toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
      })
    : '';

  const showAvatar = isSafeAvatarUrl(displayProfile.picture);
  const activeCoverUrl =
    isSafeCoverUrl(displayProfile.coverPicture) && !coverImgBroken
      ? String(displayProfile.coverPicture || '').trim()
      : '';
  const initial = (displayProfile.name || 'P').trim().slice(0, 1).toUpperCase();

  useEffect(() => {
    setCoverImgBroken(false);
  }, [displayProfile.coverPicture]);

  const applyUpdatedUser = useCallback(
    (updated: CloudUser) => {
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                name: updated.name || prev.profile.name,
                picture: updated.picture ?? prev.profile.picture,
                coverPicture: updated.coverPicture ?? prev.profile.coverPicture,
              },
            }
          : prev
      );
      onProfileUpdated?.(updated);
      onSocialMutated?.();
    },
    [onProfileUpdated, onSocialMutated]
  );

  const handleSaveMedia = async (kind: 'avatar' | 'cover', nextValue: string) => {
    if (!cloudAuth.token) {
      onRequireLogin();
      return;
    }
    setMediaBusy(kind);
    try {
      const payload =
        kind === 'avatar' ? { picture: nextValue } : { coverPicture: nextValue };
      const updated = await updateMyProfile(cloudAuth.token, payload);
      applyUpdatedUser(updated);
      if (kind === 'avatar') {
        setPosts((prev) =>
          prev.map((p) =>
            p.authorId === (updated.id || cloudAuth.user?.id)
              ? { ...p, authorPicture: updated.picture || '' }
              : p
          )
        );
      } else {
        setCoverImgBroken(false);
      }
      setPhotoEditorTarget(null);
      setPhotoUrlDraft('');
      onToast(
        nextValue === ''
          ? kind === 'avatar'
            ? 'Foto profil dihapus.'
            : 'Foto sampul dihapus.'
          : kind === 'avatar'
            ? 'Foto profil berhasil diperbarui.'
            : 'Foto sampul berhasil diperbarui.'
      );
    } catch (err) {
      onToast(
        extractApiErrorMessage(
          err,
          kind === 'avatar' ? 'Gagal memperbarui foto profil.' : 'Gagal memperbarui foto sampul.'
        )
      );
    } finally {
      setMediaBusy(null);
    }
  };

  const handleMediaFileSelected = async (
    kind: 'avatar' | 'cover',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaBusy(kind);
    try {
      const compressed =
        kind === 'avatar' ? await compressAvatarFile(file) : await compressCoverFile(file);
      await handleSaveMedia(kind, compressed);
    } catch (err) {
      setMediaBusy(null);
      onToast(extractApiErrorMessage(err, 'Gagal memproses file gambar.'));
    }
  };

  const handleApplyMediaUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoEditorTarget) return;
    const trimmed = photoUrlDraft.trim();
    const isValid =
      photoEditorTarget === 'avatar' ? isSafeAvatarUrl(trimmed) : isSafeCoverUrl(trimmed);
    if (!isValid || !/^https:\/\//i.test(trimmed)) {
      onToast('Masukkan tautan gambar HTTPS yang valid.');
      return;
    }
    await handleSaveMedia(photoEditorTarget, trimmed);
  };

  const handleCopyProfileLink = async () => {
    if (!displayProfile.id) return;
    const url = buildUserProfileUrl(displayProfile.id);
    try {
      await navigator.clipboard.writeText(url);
      onToast('Tautan profil disalin.');
    } catch {
      onToast('Gagal menyalin tautan profil.');
    }
  };

  const handleFriendAction = async (
    action: 'request' | 'accept' | 'decline' | 'cancel' | 'remove'
  ) => {
    if (!cloudAuth.token || !displayProfile.id) {
      onRequireLogin();
      return;
    }
    setActionBusy(true);
    try {
      const res =
        action === 'request'
          ? await sendFriendRequest(cloudAuth.token, displayProfile.id)
          : await respondFriendRequest(cloudAuth.token, displayProfile.id, action);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              relationship: { ...prev.relationship, friendStatus: res.friendStatus },
            }
          : prev
      );
      if (action === 'request') onToast(`Permintaan pertemanan dikirim ke ${displayProfile.name}.`);
      else if (action === 'accept') onToast(`Sekarang Anda berteman dengan ${displayProfile.name}.`);
      else if (action === 'decline') onToast('Permintaan pertemanan ditolak.');
      else if (action === 'cancel') onToast('Permintaan pertemanan dibatalkan.');
      else onToast(`${displayProfile.name} dihapus dari daftar teman.`);
      onSocialMutated?.();
      await loadProfileData();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal memperbarui status pertemanan.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!cloudAuth.token || !displayProfile.id) {
      onRequireLogin();
      return;
    }
    setActionBusy(true);
    try {
      const nextAction = blockedByMe ? 'unblock' : 'block';
      await setUserBlockStatus(cloudAuth.token, displayProfile.id, nextAction);
      onToast(
        nextAction === 'block'
          ? `${displayProfile.name} telah diblokir.`
          : `Blokir untuk ${displayProfile.name} telah dibuka.`
      );
      onSocialMutated?.();
      await loadProfileData();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal memperbarui status blokir.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token || !displayProfile.id) return;
    const fullReason = note.trim() ? `${reason}: ${note.trim()}` : reason;
    setSubmittingReport(true);
    try {
      await reportUserProfile(cloudAuth.token, displayProfile.id, fullReason);
      onToast('Laporan profil terkirim ke Admin untuk ditinjau.');
      setReportOpen(false);
      setNote('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'ALREADY_REPORTED') onToast('Anda sudah melaporkan profil ini sebelumnya.');
      else onToast(extractApiErrorMessage(err, 'Gagal mengirim laporan profil.'));
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!cloudAuth.token) return;
    setDeletingPostId(postId);
    try {
      await deleteProfilePost(cloudAuth.token, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setDetail((prev) =>
        prev?.stats
          ? {
              ...prev,
              stats: {
                ...prev.stats,
                postsCount: Math.max(0, (prev.stats.postsCount ?? posts.length) - 1),
              },
            }
          : prev
      );
      onToast('Kiriman dihapus dari halaman profil.');
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menghapus kiriman.'));
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleOpenPostSource = (post: ProfilePost) => {
    if (post.itemKind === 'ayat' && post.surahNo > 0) {
      onOpenAyatInMushaf(post.surahNo, post.ayatNo || 1);
      return;
    }
    if ((post.itemKind === 'doa' || post.itemKind === 'dzikir') && post.itemId) {
      onOpenSocialItem(post.itemKind, post.itemId);
    }
  };

  const handleTogglePostLike = async (post: ProfilePost) => {
    if (!cloudAuth.token || !cloudAuth.user) {
      onRequireLogin();
      return;
    }
    if (likeBusyMap[post.id]) return;
    setLikeBusyMap((prev) => ({ ...prev, [post.id]: true }));
    try {
      const res = await toggleSocialLike(cloudAuth.token, post.id);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                likedByMe: res.liked,
                likeCount: res.stats.likeCount,
                commentCount: res.stats.commentCount,
                shareCount: res.stats.shareCount,
              }
            : p
        )
      );
      onSocialMutated?.();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menyukai kiriman.'));
    } finally {
      setLikeBusyMap((prev) => ({ ...prev, [post.id]: false }));
    }
  };

  const handleSharePostLink = async (post: ProfilePost) => {
    const shareUrl = buildUserProfileUrl(post.authorId, post.id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast('Tautan kiriman disalin ke clipboard.');
    } catch {
      onToast('Gagal menyalin tautan.');
    }
    try {
      const stats = await incrementSocialShare(post.id, cloudAuth.token);
      if (stats) {
        setPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, shareCount: stats.shareCount } : p))
        );
      }
    } catch {
      // Ignore share counter errors
    }
  };

  const handleSharePostImage = (post: ProfilePost) => {
    const shareUrl = buildUserProfileUrl(post.authorId, post.id);
    setQuoteTarget({
      source: post.title,
      arabic: post.arab,
      latin: post.latin,
      translation: post.arti,
      kind: post.itemKind,
      url: shareUrl,
    });
    incrementSocialShare(post.id, cloudAuth.token)
      .then((stats) => {
        if (!stats) return;
        setPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, shareCount: stats.shareCount } : p))
        );
      })
      .catch(() => {});
  };

  if (!cloudAuth.token || !cloudAuth.user) {
    return (
      <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="animate-inbox-slide-in glass-panel rounded-3xl p-8 max-w-lg mx-auto mt-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[var(--primary-ink)]">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-[var(--ink)]">Halaman Profil</h2>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            Masuk dengan akun Anda untuk memiliki halaman profil pribadi, membagikan doa, dzikir, dan ayat, serta mengunjungi profil pengguna lain.
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={onRequireLogin}
              className="btn-gold-neu px-6 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Masuk Sekarang
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 pb-20">
      <div className="animate-inbox-slide-in max-w-4xl mx-auto space-y-4">
        {/* Top Navigation Row */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="la-soft-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyProfileLink}
              className="la-soft-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--ink)] cursor-pointer"
              title="Salin tautan profil"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salin Tautan</span>
            </button>
            <button
              type="button"
              onClick={loadProfileData}
              disabled={loading}
              aria-label="Segarkan profil"
              className="la-soft-btn p-2 rounded-xl text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Social Media Profile Hero Card */}
        <section className="glass-panel rounded-[28px] overflow-hidden border border-[var(--border-subtle)] shadow-xl">
          {/* Cover Banner */}
          <div
            className="h-32 sm:h-44 relative cover-foil-pattern overflow-hidden"
            style={{
              background:
                'linear-gradient(135deg, rgba(15, 118, 110, 0.72) 0%, rgba(6, 33, 31, 0.92) 58%, rgba(180, 130, 35, 0.42) 100%)',
            }}
          >
            {activeCoverUrl && (
              <img
                src={activeCoverUrl}
                alt={`Foto sampul ${displayProfile.name}`}
                referrerPolicy="no-referrer"
                onError={() => setCoverImgBroken(true)}
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />

            {isSelf && (
              <>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleMediaFileSelected('cover', e)}
                  className="hidden"
                />
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleMediaFileSelected('avatar', e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={mediaBusy !== null}
                  onClick={() => {
                    setPhotoUrlDraft(
                      displayProfile.coverPicture && /^https:\/\//i.test(displayProfile.coverPicture)
                        ? displayProfile.coverPicture
                        : ''
                    );
                    setPhotoEditorTarget((cur) => (cur === 'cover' ? null : 'cover'));
                  }}
                  className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/25 px-3 py-1.5 text-[11px] font-bold text-white shadow-md cursor-pointer transition disabled:opacity-60"
                  title="Edit foto sampul"
                >
                  {mediaBusy === 'cover' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {activeCoverUrl ? 'Ganti Sampul' : 'Tambah Sampul'}
                  </span>
                  <span className="sm:hidden">Sampul</span>
                </button>
              </>
            )}
          </div>

          <div className="px-5 sm:px-7 pb-6">
            {/* Avatar + Action Row */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
              <div className="flex items-end gap-4 min-w-0">
                <div className="relative shrink-0">
                  {showAvatar ? (
                    <img
                      src={displayProfile.picture}
                      alt={displayProfile.name}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover border-4 border-[var(--bg-canvas)] shadow-xl block"
                    />
                  ) : (
                    <div
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl text-3xl sm:text-4xl font-extrabold flex items-center justify-center border-4 border-[var(--bg-canvas)] shadow-xl"
                      style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
                    >
                      {initial}
                    </div>
                  )}
                  {isSelf && (
                    <button
                      type="button"
                      disabled={mediaBusy !== null}
                      onClick={() => {
                        setPhotoUrlDraft(
                          displayProfile.picture && /^https:\/\//i.test(displayProfile.picture)
                            ? displayProfile.picture
                            : ''
                        );
                        setPhotoEditorTarget((cur) => (cur === 'avatar' ? null : 'avatar'));
                      }}
                      aria-label="Edit foto profil"
                      title="Edit foto profil"
                      className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[var(--primary)] hover:opacity-95 text-white border-2 border-[var(--bg-canvas)] shadow-lg flex items-center justify-center cursor-pointer transition disabled:opacity-60"
                    >
                      {mediaBusy === 'avatar' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <div className="min-w-0 pb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--ink)] tracking-tight truncate">
                      {displayProfile.name}
                    </h1>
                    {displayProfile.isAdmin && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/35">
                        <Shield className="w-3 h-3" />
                        Admin
                      </span>
                    )}
                    {isSelf && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary-ink)] border border-[var(--border-subtle)]">
                        Profil Anda
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] mt-1 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {joinedLabel ? `Bergabung ${joinedLabel}` : 'Anggota Lentera Ayat'}
                  </p>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {isSelf ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenSettings('friends')}
                      className="la-soft-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                      Kelola Teman
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSettings('stats')}
                      className="btn-gold-neu inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Edit Profil
                    </button>
                  </>
                ) : (
                  <>
                    {!blockedByMe && !blockedMe && friendStatus === 'none' &&
                      (detail?.relationship.allowFriendRequests === false ? (
                        <span className="px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-black/15 text-[var(--ink-muted)]">
                          Pertemanan dinonaktifkan
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleFriendAction('request')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white cursor-pointer disabled:opacity-60 transition"
                        >
                          {actionBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                          Tambah Teman
                        </button>
                      ))}

                    {!blockedByMe && !blockedMe && friendStatus === 'outgoing_pending' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleFriendAction('cancel')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-amber-300/40 bg-amber-400/15 text-amber-200 cursor-pointer disabled:opacity-60"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        Batalkan Permintaan
                      </button>
                    )}

                    {!blockedByMe && !blockedMe && friendStatus === 'incoming_pending' && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleFriendAction('accept')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-60"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Terima
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleFriendAction('decline')}
                          className="px-3 py-2 rounded-xl text-xs font-bold border border-[var(--border-subtle)] bg-black/15 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-60"
                        >
                          Tolak
                        </button>
                      </>
                    )}

                    {!blockedByMe && !blockedMe && friendStatus === 'friends' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleFriendAction('remove')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-rose-500/15 hover:text-rose-200 hover:border-rose-400/45 cursor-pointer disabled:opacity-60 transition"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Berteman
                      </button>
                    )}

                    {!blockedByMe && !blockedMe && (dmEnabled || isViewerAdmin) && (
                      <button
                        type="button"
                        onClick={() => onStartMessage(displayProfile)}
                        className="btn-gold-neu inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Pesan
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleBlockToggle}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-60 transition ${
                        blockedByMe
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-black/15 text-[var(--ink-muted)] hover:text-rose-400 hover:border-rose-400/45'
                      }`}
                      title={blockedByMe ? 'Buka blokir pengguna' : 'Blokir pengguna'}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {blockedByMe ? 'Buka Blokir' : 'Blokir'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportOpen((v) => !v)}
                      className="p-2 rounded-xl border border-[var(--border-subtle)] bg-black/15 text-[var(--ink-muted)] hover:text-amber-300 hover:border-amber-300/40 cursor-pointer transition"
                      aria-label="Laporkan profil"
                      title="Laporkan profil"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Inline Avatar / Cover Photo Editor Panel (Self only) */}
            {isSelf && photoEditorTarget && (
              <div className="animate-notif-slide-in mt-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[var(--ink)] flex items-center gap-1.5">
                    {photoEditorTarget === 'avatar' ? (
                      <>
                        <Camera className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                        Edit Foto Profil
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                        Edit Foto Sampul
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoEditorTarget(null);
                      setPhotoUrlDraft('');
                    }}
                    className="p-1 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label="Tutup editor foto"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={mediaBusy !== null}
                    onClick={() =>
                      (photoEditorTarget === 'avatar' ? avatarInputRef : coverInputRef).current?.click()
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    {mediaBusy === photoEditorTarget ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Upload Gambar
                  </button>

                  {((photoEditorTarget === 'avatar' && showAvatar) ||
                    (photoEditorTarget === 'cover' && Boolean(displayProfile.coverPicture))) && (
                    <button
                      type="button"
                      disabled={mediaBusy !== null}
                      onClick={() => handleSaveMedia(photoEditorTarget, '')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {photoEditorTarget === 'avatar' ? 'Hapus Foto' : 'Hapus Sampul'}
                    </button>
                  )}

                  <span className="text-[10.5px] text-[var(--ink-muted)]">
                    {photoEditorTarget === 'avatar'
                      ? 'JPG/PNG/WebP · otomatis dipotong 1:1'
                      : 'JPG/PNG/WebP · otomatis dipotong 3:1 (banner)'}
                  </span>
                </div>

                <form onSubmit={handleApplyMediaUrl} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={photoUrlDraft}
                    onChange={(e) => setPhotoUrlDraft(e.target.value)}
                    placeholder="Atau tempel tautan gambar HTTPS..."
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--primary)]"
                  />
                  <button
                    type="submit"
                    disabled={mediaBusy !== null || !photoUrlDraft.trim()}
                    className="la-soft-btn px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer disabled:opacity-50"
                  >
                    Terapkan Tautan
                  </button>
                </form>
              </div>
            )}

            {/* Inline Report Form */}
            {reportOpen && !isSelf && (
              <form
                onSubmit={handleSubmitReport}
                className="animate-notif-slide-in mt-4 rounded-2xl border border-amber-400/35 bg-black/20 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-amber-300">Laporkan Profil Ini</p>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/30 px-3 py-2 text-xs text-[var(--ink)] outline-none"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r} value={r} className="bg-slate-900 text-white">
                      {r}
                    </option>
                  ))}
                </select>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value.slice(0, 240))}
                  rows={2}
                  placeholder="Keterangan tambahan (opsional)..."
                  className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-black/30 px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReport}
                    className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer disabled:opacity-60"
                  >
                    {submittingReport ? 'Mengirim...' : 'Kirim Laporan'}
                  </button>
                </div>
              </form>
            )}

            {/* Quick Social Counters */}
            {stats && (
              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                <div className="rounded-2xl bg-black/15 border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                    {(stats.postsCount ?? posts.length).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Kiriman</p>
                </div>
                <div className="rounded-2xl bg-black/15 border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                    {stats.friendsCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Teman</p>
                </div>
                <div className="rounded-2xl bg-black/15 border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                    {stats.commentsGivenCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Komentar</p>
                </div>
                <div className="rounded-2xl bg-black/15 border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                    {stats.likesGivenCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Like</p>
                </div>
                <div className="rounded-2xl bg-black/15 border border-[var(--border-subtle)] py-2.5 px-2 col-span-2 sm:col-span-1">
                  <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                    {stats.customDzikirCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Kustom</p>
                </div>
              </div>
            )}

            {/* Blocked / Privacy Notices */}
            {(blockedByMe || blockedMe) && (
              <div className="mt-4 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
                <Ban className="w-4 h-4 shrink-0" />
                <span>
                  {blockedByMe
                    ? 'Anda memblokir pengguna ini. Buka blokir untuk kembali berteman atau berkirim pesan.'
                    : 'Pengguna ini membatasi akses profil dan interaksinya.'}
                </span>
              </div>
            )}

            {!blockedByMe && !blockedMe && statsHiddenByPrivacy && (
              <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-black/15 px-4 py-3 text-xs text-[var(--ink-muted)] flex items-center gap-2 justify-center">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Kiriman dan statistik profil ini hanya ditampilkan untuk teman.</span>
              </div>
            )}
          </div>
        </section>

        {/* Sub-Tabs Switch (Kiriman / Statistik) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1">
            <button
              type="button"
              onClick={() => setSubTab('posts')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                subTab === 'posts'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Kiriman ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('stats')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                subTab === 'stats'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Statistik Ibadah
            </button>
          </div>

          {subTab === 'posts' && posts.length > 0 && (
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'ayat', label: 'Ayat' },
                  { id: 'doa', label: 'Doa' },
                  { id: 'dzikir', label: 'Dzikir' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPostFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    postFilter === f.id
                      ? 'bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Feed Tab: Shared Doa, Dzikir & Ayat */}
        {subTab === 'posts' && (
          <section className="space-y-3">
            {loading && posts.length === 0 ? (
              <div className="glass-panel rounded-3xl py-12 flex flex-col items-center gap-2 text-xs text-[var(--ink-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
                Memuat kiriman profil...
              </div>
            ) : postsHidden ? (
              <div className="glass-panel rounded-3xl py-12 px-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-[var(--ink-muted)] opacity-50 mx-auto" />
                <p className="text-sm font-bold text-[var(--ink)]">Kiriman Bersifat Privat</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Bertemanlah terlebih dahulu untuk melihat doa, dzikir, dan ayat yang dibagikan.
                </p>
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="glass-panel rounded-3xl py-12 px-6 text-center space-y-2">
                <Sparkles className="w-8 h-8 text-[var(--ink-muted)] opacity-45 mx-auto" />
                <p className="text-sm font-bold text-[var(--ink)]">
                  {postFilter === 'all' ? 'Belum ada kiriman' : `Belum ada kiriman ${postFilter}`}
                </p>
                <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto leading-relaxed">
                  {isSelf
                    ? 'Bagikan doa, dzikir, atau ayat Al-Qur’an favorit Anda lewat tombol Bagikan untuk menampilkannya di sini.'
                    : 'Pengguna ini belum membagikan doa, dzikir, atau ayat ke halaman profilnya.'}
                </p>
              </div>
            ) : (
              filteredPosts.map((post) => {
                const meta = POST_KIND_META[post.itemKind];
                const canDelete = isSelf || isViewerAdmin;
                const canOpen =
                  (post.itemKind === 'ayat' && post.surahNo > 0) ||
                  ((post.itemKind === 'doa' || post.itemKind === 'dzikir') && Boolean(post.itemId));

                return (
                  <article
                    key={post.id}
                    id={`profile-post-${post.id}`}
                    className={`animate-msg-pop-in glass-panel rounded-3xl p-5 space-y-3 border transition ${
                      focusPostId === post.id
                        ? 'border-[var(--primary)] shadow-lg'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {/* Post author header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isSafeAvatarUrl(post.authorPicture) ? (
                          <img
                            src={post.authorPicture}
                            alt={post.authorName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-xl object-cover border border-[var(--border-subtle)] shrink-0"
                          />
                        ) : (
                          <div
                            className="w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0"
                            style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
                          >
                            {(post.authorName || 'P').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-[var(--ink)] truncate">
                              {post.authorName}
                            </span>
                            <span
                              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[var(--ink-muted)]">
                            {formatRelativeTimeId(post.createdAt)}
                          </p>
                        </div>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          disabled={deletingPostId === post.id}
                          onClick={() => handleDeletePost(post.id)}
                          aria-label="Hapus kiriman"
                          title="Hapus kiriman dari profil"
                          className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                        >
                          {deletingPostId === post.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Personal reflection caption */}
                    {post.caption && (
                      <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap">
                        {post.caption}
                      </p>
                    )}

                    {/* Embedded Doa / Dzikir / Ayat card */}
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
                      <p className="text-xs font-extrabold text-[var(--primary-ink)]">
                        {post.title}
                      </p>
                      {post.arab && (
                        <p
                          dir="rtl"
                          className="font-arabic text-[24px] sm:text-[26px] leading-[2] text-[var(--arab-ink)] text-right"
                        >
                          {post.arab}
                        </p>
                      )}
                      {post.latin && (
                        <p className="text-xs italic font-semibold text-[var(--primary-ink)] leading-relaxed">
                          {post.latin}
                        </p>
                      )}
                      {post.arti && (
                        <p className="text-xs sm:text-[13px] text-[var(--arti-ink)] leading-relaxed">
                          &ldquo;{post.arti}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* Post footer social actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]/70">
                      <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                        <button
                          type="button"
                          disabled={Boolean(likeBusyMap[post.id])}
                          onClick={() => handleTogglePostLike(post)}
                          aria-label={post.likedByMe ? 'Batal sukai kiriman' : 'Sukai kiriman'}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer transition disabled:opacity-60 ${
                            post.likedByMe
                              ? 'bg-rose-500/15 text-rose-400 border border-rose-400/35'
                              : 'text-[var(--ink-muted)] hover:text-rose-400 hover:bg-rose-500/10 border border-transparent'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                          <span className="tabular-nums">{post.likeCount || 0}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCommentsMap((prev) => ({
                              ...prev,
                              [post.id]: !prev[post.id],
                            }))
                          }
                          aria-label="Komentar kiriman"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer transition ${
                            expandedCommentsMap[post.id]
                              ? 'bg-[var(--primary-soft)] text-[var(--primary-ink)] border border-[var(--primary)]/30'
                              : 'text-[var(--ink-muted)] hover:text-[var(--primary-ink)] hover:bg-[var(--primary-soft)] border border-transparent'
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span className="tabular-nums">{post.commentCount || 0}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSharePostTarget(post)}
                          aria-label="Bagikan kiriman"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold text-[var(--ink-muted)] hover:text-amber-400 hover:bg-amber-400/10 border border-transparent cursor-pointer transition"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span className="tabular-nums">{post.shareCount || 0}</span>
                        </button>
                      </div>

                      {canOpen && (
                        <button
                          type="button"
                          onClick={() => handleOpenPostSource(post)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary-ink)] hover:text-white px-3 py-1.5 text-[11.5px] font-bold cursor-pointer transition"
                        >
                          {post.itemKind === 'ayat' ? (
                            <>
                              <BookOpen className="w-3.5 h-3.5" />
                              Buka di Mushaf
                            </>
                          ) : (
                            <>
                              <ExternalLink className="w-3.5 h-3.5" />
                              Buka &amp; Diskusi
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Inline expandable comments section */}
                    {expandedCommentsMap[post.id] && (
                      <ProfilePostComments
                        postId={post.id}
                        cloudAuth={cloudAuth}
                        commentsEnabled={commentsEnabled}
                        onRequireLogin={onRequireLogin}
                        onOpenUserProfile={onOpenUserProfile}
                        onCommentCountChange={(count) =>
                          setPosts((prev) =>
                            prev.map((p) => (p.id === post.id ? { ...p, commentCount: count } : p))
                          )
                        }
                        onToast={onToast}
                      />
                    )}
                  </article>
                );
              })
            )}
          </section>
        )}

        {/* Stats Tab */}
        {subTab === 'stats' && (
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 border border-[var(--border-subtle)]">
            {!stats ? (
              <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
                Statistik ibadah tidak tersedia untuk ditampilkan.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      Total Dzikir
                    </div>
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {stats.totalDzikir.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      <Headphones className="w-4 h-4 text-teal-300" />
                      Murottal
                    </div>
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {formatDurationCompact(stats.murotalSeconds)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      <Users className="w-4 h-4 text-emerald-300" />
                      Jumlah Teman
                    </div>
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {stats.friendsCount.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      <MessageCircle className="w-4 h-4 text-sky-300" />
                      Komentar Diberikan
                    </div>
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {stats.commentsGivenCount.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      <Heart className="w-4 h-4 text-rose-300" />
                      Like Diberikan
                    </div>
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {stats.likesGivenCount.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-muted)]">
                      <BookOpen className="w-4 h-4 text-amber-200" />
                      Doa/Dzikir Kustom
                    </div>
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {stats.customDzikirCount.toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>

                {(stats.bookmarkCount > 0 || stats.lastRead) && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                      <BookMarked className="w-4 h-4 text-[var(--primary-ink)]" />
                      {stats.bookmarkCount} Penanda Ayat Tersimpan
                    </span>
                    {stats.lastRead && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenAyatInMushaf(stats.lastRead!.surahNo, stats.lastRead!.ayatNo)
                        }
                        className="font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                      >
                        Terakhir: {stats.lastRead.surahName || `Surah ${stats.lastRead.surahNo}`}{' '}
                        Ayat {stats.lastRead.ayatNo} &rarr;
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      <ShareChoiceModal
        open={Boolean(sharePostTarget)}
        title={sharePostTarget?.title || ''}
        url={
          sharePostTarget ? buildUserProfileUrl(sharePostTarget.authorId, sharePostTarget.id) : ''
        }
        onClose={() => setSharePostTarget(null)}
        onChooseImage={() => {
          if (sharePostTarget) handleSharePostImage(sharePostTarget);
        }}
        onChooseLink={() => {
          if (sharePostTarget) handleSharePostLink(sharePostTarget);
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
