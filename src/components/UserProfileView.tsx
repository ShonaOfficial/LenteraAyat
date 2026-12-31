import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  BookMarked,
  BookOpen,
  BookmarkPlus,
  Calendar,
  Camera,
  Check,
  ExternalLink,
  Flag,
  Globe,
  Headphones,
  Heart,
  ImagePlus,
  Images,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  QrCode,
  RefreshCw,
  Send,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ProfilePostComments } from './ProfilePostComments';
import { ProfileQrModal } from './modals/ProfileQrModal';
import { QuoteShareModal, type QuoteCardData } from './modals/QuoteShareModal';
import { ShareChoiceModal } from './modals/ShareChoiceModal';
import type {
  AppLevelingConfig,
  CloudAuth,
  CloudUser,
  DzikirItem,
  DzikirVisibility,
  MediaVisibility,
  ProfilePhoto,
  ProfilePhotoKind,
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
  addUserPhoto,
  buildUserProfileUrl,
  deleteProfilePost,
  deleteUserPhoto,
  fetchUserPhotos,
  fetchUserProfileDetail,
  fetchUserProfilePosts,
  fetchUserSharedDzikir,
  incrementSocialShare,
  reportUserProfile,
  respondFriendRequest,
  sendFriendRequest,
  setUserBlockStatus,
  toggleSocialLike,
  updateFriendsSettings,
  updateMyProfile,
  updateUserPhotoPrivacy,
} from '../utils/cloudSync';
import { formatDurationCompact } from '../utils/helpers';
import { getLevelFrameStyle } from '../utils/levelFrames';
import { computeLevelProgress, DEFAULT_LEVELING_CONFIG } from '../utils/quests';
import { LevelAvatarFrame } from './LevelAvatarFrame';

const REPORT_REASONS = [
  'Nama atau foto profil tidak pantas',
  'Pelecehan atau ujaran kasar',
  'Spam atau penipuan',
  'Akun palsu / peniruan identitas',
];

type ProfileSubTab = 'posts' | 'custom' | 'album' | 'stats';
type PostFilter = 'all' | ProfilePostKind;
type SharedCustomFilter = 'all' | 'doa' | 'dzikir';
type AlbumFilter = 'all' | ProfilePhotoKind;

interface UserProfileViewProps {
  targetProfile: PublicUserProfile | null;
  cloudAuth: CloudAuth;
  dmEnabled?: boolean;
  commentsEnabled?: boolean;
  commentInitialCount?: number;
  replyInitialCount?: number;
  commentLoadMoreStep?: number;
  focusPostId?: string | null;
  levelingConfig?: AppLevelingConfig;
  selfTotalXp?: number;
  onBack: () => void;
  onStartMessage: (profile: PublicUserProfile) => void;
  onOpenSettings: (subTab?: 'stats' | 'friends' | 'blocked') => void;
  onOpenQuest?: () => void;
  onOpenAyatInMushaf: (surahNo: number, ayatNo: number) => void;
  onOpenSocialItem: (kind: 'doa' | 'dzikir', itemId: string) => void;
  onOpenUserProfile?: (profile: PublicUserProfile) => void;
  onAdoptSharedItem?: (item: DzikirItem) => void;
  onRequestPermanentItem?: (item: DzikirItem) => Promise<void>;
  onChangeCustomVisibility?: (id: string, visibility: DzikirVisibility) => void;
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
  commentInitialCount,
  replyInitialCount,
  commentLoadMoreStep,
  focusPostId = null,
  levelingConfig,
  selfTotalXp = 0,
  onBack,
  onStartMessage,
  onOpenSettings,
  onOpenQuest,
  onOpenAyatInMushaf,
  onOpenSocialItem,
  onOpenUserProfile,
  onAdoptSharedItem,
  onRequestPermanentItem,
  onChangeCustomVisibility,
  onRequireLogin,
  onProfileUpdated,
  onSocialMutated,
  onToast,
}: UserProfileViewProps) {
  const [detail, setDetail] = useState<UserProfileDetail | null>(null);
  const [posts, setPosts] = useState<ProfilePost[]>([]);
  const [postsHidden, setPostsHidden] = useState(false);
  const [sharedItems, setSharedItems] = useState<DzikirItem[]>([]);
  const [sharedHidden, setSharedHidden] = useState(false);
  const [sharedFilter, setSharedFilter] = useState<SharedCustomFilter>('all');
  const [busySharedId, setBusySharedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [likeBusyMap, setLikeBusyMap] = useState<Record<string, boolean>>({});
  const [expandedCommentsMap, setExpandedCommentsMap] = useState<Record<string, boolean>>(() =>
    focusPostId ? { [focusPostId]: true } : {}
  );
  const [sharePostTarget, setSharePostTarget] = useState<ProfilePost | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<QuoteCardData | null>(null);
  const [profileQrOpen, setProfileQrOpen] = useState(false);

  const [subTab, setSubTab] = useState<ProfileSubTab>('posts');
  const [postFilter, setPostFilter] = useState<PostFilter>('all');

  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Self avatar & cover photo editing + Album Foto & Privacy
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const albumAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const albumCoverInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaBusy, setMediaBusy] = useState<'avatar' | 'cover' | null>(null);
  const [photoEditorTarget, setPhotoEditorTarget] = useState<'avatar' | 'cover' | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [coverImgBroken, setCoverImgBroken] = useState(false);

  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [albumHidden, setAlbumHidden] = useState(false);
  const [albumFilter, setAlbumFilter] = useState<AlbumFilter>('all');
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const [albumUploading, setAlbumUploading] = useState<ProfilePhotoKind | null>(null);
  const [privacyBusyKey, setPrivacyBusyKey] = useState<'avatar' | 'cover' | 'album' | null>(null);
  const [avatarVis, setAvatarVis] = useState<MediaVisibility>('public');
  const [coverVis, setCoverVis] = useState<MediaVisibility>('public');
  const [albumVis, setAlbumVis] = useState<MediaVisibility>('public');
  const [lightboxPhoto, setLightboxPhoto] = useState<ProfilePhoto | null>(null);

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
      const [det, postsRes, sharedRes, photosRes] = await Promise.all([
        fetchUserProfileDetail(cloudAuth.token, resolvedTargetId),
        fetchUserProfilePosts(cloudAuth.token, resolvedTargetId),
        fetchUserSharedDzikir(cloudAuth.token, resolvedTargetId),
        fetchUserPhotos(cloudAuth.token, resolvedTargetId),
      ]);
      setDetail(det);
      setPosts(postsRes.posts);
      setPostsHidden(postsRes.hiddenByPrivacy);
      setSharedItems(sharedRes.items);
      setSharedHidden(sharedRes.hiddenByPrivacy);
      setPhotos(photosRes.photos);
      setAlbumHidden(photosRes.hiddenByPrivacy);
      if (det.relationship.avatarVisibility) setAvatarVis(det.relationship.avatarVisibility);
      if (det.relationship.coverVisibility) setCoverVis(det.relationship.coverVisibility);
      if (det.relationship.albumVisibility) setAlbumVis(det.relationship.albumVisibility);
      else if (photosRes.albumVisibility) setAlbumVis(photosRes.albumVisibility);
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
    setSharedItems([]);
    setSharedHidden(false);
    setSharedFilter('all');
    setPhotos([]);
    setAlbumHidden(false);
    setAlbumFilter('all');
    setLightboxPhoto(null);
    setReportOpen(false);
    setSubTab('posts');
    setPostFilter('all');
    if (cloudAuth.token && resolvedTargetId) {
      loadProfileData();
    }
  }, [resolvedTargetId, cloudAuth.token, loadProfileData]);

  const expandedFocusPostRef = useRef<string | null>(null);
  const scrolledFocusPostRef = useRef<string | null>(null);

  useEffect(() => {
    if (!focusPostId) {
      expandedFocusPostRef.current = null;
      scrolledFocusPostRef.current = null;
      return;
    }
    if (expandedFocusPostRef.current !== focusPostId) {
      expandedFocusPostRef.current = focusPostId;
      setSubTab('posts');
      setPostFilter('all');
      setExpandedCommentsMap((prev) =>
        prev[focusPostId] ? prev : { ...prev, [focusPostId]: true }
      );
    }
    if (scrolledFocusPostRef.current !== focusPostId && posts.some((p) => p.id === focusPostId)) {
      scrolledFocusPostRef.current = focusPostId;
      const timer = window.setTimeout(() => {
        document.getElementById(`profile-post-${focusPostId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [focusPostId, posts]);

  const handleCommentCountChange = useCallback((postId: string, count: number) => {
    setPosts((prev) => {
      const idx = prev.findIndex((p) => p.id === postId);
      if (idx === -1 || prev[idx].commentCount === count) return prev;
      const next = prev.slice();
      next[idx] = { ...next[idx], commentCount: count };
      return next;
    });
  }, []);

  const filteredPosts = useMemo(() => {
    if (postFilter === 'all') return posts;
    return posts.filter((p) => p.itemKind === postFilter);
  }, [posts, postFilter]);

  const filteredSharedItems = useMemo(() => {
    if (sharedFilter === 'all') return sharedItems;
    return sharedItems.filter((it) => it.kind === sharedFilter);
  }, [sharedItems, sharedFilter]);

  const filteredPhotos = useMemo(() => {
    if (albumFilter === 'all') return photos;
    return photos.filter((p) => p.kind === albumFilter);
  }, [photos, albumFilter]);

  const handleToggleMediaPrivacy = async (
    target: 'avatar' | 'cover' | 'album',
    nextVis: MediaVisibility
  ) => {
    if (!cloudAuth.token) {
      onRequireLogin();
      return;
    }
    setPrivacyBusyKey(target);
    try {
      const payload =
        target === 'avatar'
          ? { avatarVisibility: nextVis }
          : target === 'cover'
            ? { coverVisibility: nextVis }
            : { albumVisibility: nextVis };
      const updated = await updateFriendsSettings(cloudAuth.token, payload);
      if (updated.avatarVisibility) setAvatarVis(updated.avatarVisibility);
      if (updated.coverVisibility) setCoverVis(updated.coverVisibility);
      if (updated.albumVisibility) setAlbumVis(updated.albumVisibility);
      const label =
        target === 'avatar'
          ? 'Foto profil'
          : target === 'cover'
            ? 'Foto sampul'
            : 'Album foto';
      onToast(
        nextVis === 'private'
          ? `${label} diatur ke Hanya Saya (privat).`
          : `${label} diatur ke Publik.`
      );
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal memperbarui privasi.'));
    } finally {
      setPrivacyBusyKey(null);
    }
  };

  const handleAlbumFileSelected = async (
    kind: ProfilePhotoKind,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !cloudAuth.token) return;
    setAlbumUploading(kind);
    try {
      const compressed =
        kind === 'avatar' ? await compressAvatarFile(file) : await compressCoverFile(file);
      const vis = kind === 'avatar' ? avatarVis : coverVis;
      const created = await addUserPhoto(cloudAuth.token, {
        kind,
        url: compressed,
        visibility: vis,
        setActive: false,
      });
      setPhotos((prev) => [created, ...prev]);
      onToast(
        kind === 'avatar'
          ? 'Foto profil baru ditambahkan ke album.'
          : 'Foto sampul baru ditambahkan ke album.'
      );
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menambahkan foto ke album.'));
    } finally {
      setAlbumUploading(null);
    }
  };

  const handleTogglePhotoItemPrivacy = async (photo: ProfilePhoto) => {
    if (!cloudAuth.token) return;
    const nextVis: MediaVisibility = photo.visibility === 'private' ? 'public' : 'private';
    setBusyPhotoId(photo.id);
    try {
      const updated = await updateUserPhotoPrivacy(cloudAuth.token, photo.id, nextVis);
      setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      onToast(
        nextVis === 'private'
          ? 'Foto diubah menjadi Hanya Saya.'
          : 'Foto diubah menjadi Publik.'
      );
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal mengubah privasi foto.'));
    } finally {
      setBusyPhotoId(null);
    }
  };

  const handleDeleteAlbumPhoto = async (photo: ProfilePhoto) => {
    if (!cloudAuth.token) return;
    setBusyPhotoId(photo.id);
    try {
      const res = await deleteUserPhoto(cloudAuth.token, photo.id);
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      if (lightboxPhoto?.id === photo.id) setLightboxPhoto(null);
      if (res.clearedActive === 'avatar') {
        const updatedUser: CloudUser = {
          ...(cloudAuth.user || { email: '', name: displayProfile.name }),
          id: cloudAuth.user?.id || displayProfile.id,
          picture: '',
        };
        applyUpdatedUser(updatedUser);
        setPosts((prev) =>
          prev.map((p) =>
            p.authorId === (updatedUser.id || cloudAuth.user?.id)
              ? { ...p, authorPicture: '' }
              : p
          )
        );
      } else if (res.clearedActive === 'cover') {
        const updatedUser: CloudUser = {
          ...(cloudAuth.user || { email: '', name: displayProfile.name }),
          id: cloudAuth.user?.id || displayProfile.id,
          coverPicture: '',
        };
        applyUpdatedUser(updatedUser);
      }
      onToast('Foto dihapus dari album.');
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal menghapus foto.'));
    } finally {
      setBusyPhotoId(null);
    }
  };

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
      // Refresh album photos so newly uploaded avatar/cover appears immediately
      if (nextValue !== '' && cloudAuth.token && resolvedTargetId) {
        fetchUserPhotos(cloudAuth.token, resolvedTargetId)
          .then((res) => setPhotos(res.photos))
          .catch(() => {});
      }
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
              onClick={() => setProfileQrOpen(true)}
              className="la-soft-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--primary-ink)] cursor-pointer"
              title="QR Code profil"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR Profil</span>
            </button>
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
                  className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/25 px-3 py-1.5 text-[11px] font-bold text-white shadow-md cursor-pointer transition disabled:opacity-60"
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
                {coverVis === 'private' && (
                  <span
                    className="absolute top-3 left-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-md border border-white/25 px-2.5 py-1 text-[10px] font-bold text-amber-200"
                    title="Sampul hanya terlihat olehmu"
                  >
                    <Lock className="w-3 h-3" />
                    Sampul Privat
                  </span>
                )}
              </>
            )}
          </div>

          <div className="px-4 sm:px-7 pb-5 sm:pb-6">
            {/* Avatar + Name + Action Row (Avatar overlaps cover; name & badges stay cleanly on surface below) */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4 relative z-10">
              <div className="flex items-start sm:items-end gap-3.5 sm:gap-4 min-w-0">
                <div className="relative shrink-0 -mt-12 sm:-mt-14">
                  <LevelAvatarFrame
                    level={
                      computeLevelProgress(
                        isSelf ? Math.max(selfTotalXp, Number(detail?.stats?.xp || 0)) : Number(detail?.stats?.xp || 0),
                        levelingConfig || DEFAULT_LEVELING_CONFIG
                      ).level
                    }
                    size="xl"
                  >
                    {showAvatar ? (
                      <img
                        src={displayProfile.picture}
                        alt={displayProfile.name}
                        referrerPolicy="no-referrer"
                        className="w-[82px] h-[82px] sm:w-[102px] sm:h-[102px] object-cover block bg-[var(--surface-strong)]"
                      />
                    ) : (
                      <div
                        className="w-[82px] h-[82px] sm:w-[102px] sm:h-[102px] text-3xl sm:text-4xl font-extrabold flex items-center justify-center"
                        style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
                      >
                        {initial}
                      </div>
                    )}
                  </LevelAvatarFrame>
                  {isSelf && avatarVis === 'private' && (
                    <span
                      className="absolute -top-1 -left-1 z-20 w-6 h-6 rounded-full bg-amber-500 text-slate-950 border-2 border-[var(--surface-strong)] shadow flex items-center justify-center"
                      title="Foto profil hanya terlihat olehmu"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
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
                      className="absolute -bottom-1 -right-1 z-20 w-8 h-8 rounded-full bg-[var(--primary)] hover:opacity-95 text-white border-2 border-[var(--surface-strong)] shadow-lg flex items-center justify-center cursor-pointer transition disabled:opacity-60"
                    >
                      {mediaBusy === 'avatar' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                <div className="min-w-0 flex-1 pt-2.5 sm:pt-3 sm:pb-0.5">
                  <div className="flex items-center gap-x-2 gap-y-1 flex-wrap">
                    <h1 className="text-lg sm:text-2xl font-extrabold text-[var(--ink)] tracking-tight leading-tight break-words">
                      {displayProfile.name}
                    </h1>
                    {displayProfile.isAdmin && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                        <Shield className="w-3 h-3" />
                        Admin
                      </span>
                    )}
                    {!statsHiddenByPrivacy && !blockedMe && (() => {
                      const lv = computeLevelProgress(
                        isSelf ? Math.max(selfTotalXp, Number(detail?.stats?.xp || 0)) : Number(detail?.stats?.xp || 0),
                        levelingConfig || DEFAULT_LEVELING_CONFIG
                      ).level;
                      const frame = getLevelFrameStyle(lv);
                      return (
                        <span
                          className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-amber-700 dark:text-amber-300 tabular-nums"
                          title={`Bingkai: ${frame.tierName} (${frame.rarityLabel})`}
                        >
                          <Trophy className="w-3 h-3" />
                          Lv. {lv} · {frame.tierName}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {joinedLabel ? `Bergabung ${joinedLabel}` : 'Anggota Lentera Ayat'}
                    </span>
                    {isSelf && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[var(--primary-ink)]">Profil Anda</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div
                className={
                  isSelf
                    ? 'grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0 w-full sm:w-auto'
                    : 'flex flex-wrap items-center gap-2 shrink-0'
                }
              >
                {isSelf ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenSettings('friends')}
                      className="la-soft-btn inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap"
                    >
                      <Users className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                      Kelola Teman
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSettings('stats')}
                      className="btn-gold-neu inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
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

            {/* Level & XP Progress Strip */}
            {!statsHiddenByPrivacy && !blockedMe && (() => {
              const lvlCfg = levelingConfig || DEFAULT_LEVELING_CONFIG;
              const resolvedXp = isSelf
                ? Math.max(selfTotalXp, Number(detail?.stats?.xp || 0))
                : Number(detail?.stats?.xp || 0);
              const lvlInfo = computeLevelProgress(resolvedXp, lvlCfg);
              return (
                <div className="mt-4 rounded-2xl border border-amber-400/35 bg-[var(--surface)]/80 px-3.5 py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-black border border-amber-300/70 shadow-sm tabular-nums"
                        style={{
                          background: 'linear-gradient(145deg, #d97706 0%, #f59e0b 55%, #b45309 100%)',
                          color: '#fffbeb',
                        }}
                      >
                        {lvlInfo.level}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[var(--ink)] leading-tight flex items-center gap-1.5 flex-wrap">
                          <span>Level {lvlInfo.level}</span>
                          <span className="text-[10.5px] font-bold text-amber-600 dark:text-amber-300">
                            · {lvlInfo.title}
                          </span>
                        </p>
                        <p className="text-[10.5px] text-[var(--ink-muted)] tabular-nums mt-0.5">
                          Total {lvlInfo.totalXp.toLocaleString('id-ID')} XP · Maks. Lv. {lvlInfo.maxLevel}
                        </p>
                      </div>
                    </div>

                    {isSelf && onOpenQuest && (
                      <button
                        type="button"
                        onClick={onOpenQuest}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-700 dark:text-amber-200 px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition shrink-0"
                      >
                        <Sparkles className="w-3 h-3" />
                        Quest &amp; XP
                      </button>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="h-2.5 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden p-[1px]">
                      <div
                        className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400"
                        style={{ width: `${Math.max(2, lvlInfo.progressPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-bold text-[var(--ink-muted)] tabular-nums">
                        {lvlInfo.isMaxLevel
                          ? 'Level Maksimal Tercapai!'
                          : `${lvlInfo.currentLevelXp.toLocaleString('id-ID')} / ${lvlInfo.nextLevelXp.toLocaleString('id-ID')} XP`}
                      </span>
                      <span className="font-bold text-[var(--primary-ink)] tabular-nums">
                        {lvlInfo.isMaxLevel
                          ? `Lv. ${lvlInfo.maxLevel}`
                          : `${lvlInfo.progressPct}% menuju Lv. ${lvlInfo.level + 1}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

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

                {/* Privacy Toggle for Active Avatar / Cover */}
                <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--ink-muted)]">
                    Privasi {photoEditorTarget === 'avatar' ? 'Foto Profil' : 'Foto Sampul'}
                  </span>
                  <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { id: 'public' as MediaVisibility, label: 'Publik', Icon: Globe },
                        { id: 'private' as MediaVisibility, label: 'Hanya Saya', Icon: Lock },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const currentVal = photoEditorTarget === 'avatar' ? avatarVis : coverVis;
                      const active = currentVal === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={privacyBusyKey === photoEditorTarget}
                          onClick={() => handleToggleMediaPrivacy(photoEditorTarget, id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition disabled:opacity-60 ${
                            active
                              ? 'bg-[var(--primary)] text-white shadow-sm'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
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

            {/* Quick Social Counters — symmetrical 3+2 on mobile, 5-across on desktop */}
            {stats && (
              <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] grid grid-cols-6 sm:grid-cols-5 gap-2 sm:gap-2.5 text-center">
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base sm:text-lg font-extrabold text-[var(--ink)] tabular-nums leading-tight">
                    {(stats.postsCount ?? posts.length).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">Kiriman</p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base sm:text-lg font-extrabold text-[var(--ink)] tabular-nums leading-tight">
                    {stats.friendsCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">Teman</p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base sm:text-lg font-extrabold text-[var(--ink)] tabular-nums leading-tight">
                    {stats.commentsGivenCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">Komentar</p>
                </div>
                <div className="col-span-3 sm:col-span-1 rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base sm:text-lg font-extrabold text-[var(--ink)] tabular-nums leading-tight">
                    {stats.likesGivenCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">Like</p>
                </div>
                <div className="col-span-3 sm:col-span-1 rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                  <p className="text-base sm:text-lg font-extrabold text-[var(--ink)] tabular-nums leading-tight">
                    {stats.customDzikirCount.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">Kustom</p>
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
              <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--ink-muted)] flex items-center gap-2 justify-center">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Kiriman dan statistik profil ini hanya ditampilkan untuk teman.</span>
              </div>
            )}
          </div>
        </section>

        {/* Sub-Tabs Switch (Kiriman / Doa & Dzikir / Album Foto / Statistik) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSubTab('posts')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                subTab === 'posts'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Kiriman ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('custom')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                subTab === 'custom'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Heart className="w-3.5 h-3.5 shrink-0" />
              Doa &amp; Dzikir ({sharedItems.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('album')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                subTab === 'album'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Images className="w-3.5 h-3.5 shrink-0" />
              Album ({photos.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('stats')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                subTab === 'stats'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              Statistik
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

          {subTab === 'custom' && sharedItems.length > 0 && (
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'doa', label: 'Doa' },
                  { id: 'dzikir', label: 'Dzikir' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSharedFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    sharedFilter === f.id
                      ? 'bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {subTab === 'album' && photos.length > 0 && (
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'avatar', label: 'Foto Profil' },
                  { id: 'cover', label: 'Sampul' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAlbumFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    albumFilter === f.id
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
                        initialCommentsCount={commentInitialCount}
                        initialRepliesCount={replyInitialCount}
                        loadMoreStep={commentLoadMoreStep}
                        onRequireLogin={onRequireLogin}
                        onOpenUserProfile={onOpenUserProfile}
                        onCommentCountChange={(count) =>
                          handleCommentCountChange(post.id, count)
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

        {/* Shared Custom Doa & Dzikir Tab */}
        {subTab === 'custom' && (
          <section className="space-y-3">
            {loading && sharedItems.length === 0 ? (
              <div className="glass-panel rounded-3xl py-12 flex flex-col items-center gap-2 text-xs text-[var(--ink-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
                Memuat doa &amp; dzikir kustom...
              </div>
            ) : sharedHidden ? (
              <div className="glass-panel rounded-3xl py-12 px-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-[var(--ink-muted)] opacity-50 mx-auto" />
                <p className="text-sm font-bold text-[var(--ink)]">Doa &amp; Dzikir Bersifat Privat</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Bertemanlah terlebih dahulu untuk melihat doa dan dzikir kustom yang dibagikan.
                </p>
              </div>
            ) : filteredSharedItems.length === 0 ? (
              <div className="glass-panel rounded-3xl py-12 px-6 text-center space-y-2">
                <Heart className="w-8 h-8 text-[var(--ink-muted)] opacity-45 mx-auto" />
                <p className="text-sm font-bold text-[var(--ink)]">
                  {sharedFilter === 'all'
                    ? 'Belum ada doa atau dzikir kustom yang dibagikan'
                    : `Belum ada ${sharedFilter} kustom yang dibagikan`}
                </p>
                <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto leading-relaxed">
                  {isSelf
                    ? 'Saat membuat atau mengedit Doa / Dzikir Kustom, pilih "Bagikan di Profil" atau "Bagikan Publik" agar tampil di sini.'
                    : 'Pengguna ini belum membagikan doa atau dzikir kustom di profilnya.'}
                </p>
              </div>
            ) : (
              filteredSharedItems.map((item) => {
                const isDoa = item.kind === 'doa';
                const vis: DzikirVisibility = item.visibility || 'profile';
                return (
                  <article
                    key={item.id}
                    className="glass-panel rounded-3xl p-5 space-y-3 border border-[var(--border-subtle)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              isDoa
                                ? 'bg-amber-400/15 text-amber-700 dark:text-amber-300 border-amber-400/35'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {isDoa ? 'Doa Kustom' : 'Dzikir Kustom'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              vis === 'public'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                            }`}
                          >
                            {vis === 'public' ? (
                              <>
                                <Globe className="w-2.5 h-2.5" />
                                Publik
                              </>
                            ) : (
                              <>
                                <User className="w-2.5 h-2.5" />
                                Di Profil
                              </>
                            )}
                          </span>
                          {!isDoa && (
                            <span className="text-[10px] font-bold text-[var(--ink-muted)] tabular-nums">
                              · Target {item.target}x
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-extrabold text-[var(--ink)]">
                          {item.title}
                        </h3>
                      </div>

                      {isSelf && onChangeCustomVisibility && (
                        <select
                          value={vis}
                          aria-label={`Visibilitas ${item.title}`}
                          onChange={(e) => {
                            const nextVis = e.target.value as DzikirVisibility;
                            onChangeCustomVisibility(item.id, nextVis);
                            if (nextVis === 'private') {
                              setSharedItems((prev) => prev.filter((x) => x.id !== item.id));
                            } else {
                              setSharedItems((prev) =>
                                prev.map((x) =>
                                  x.id === item.id ? { ...x, visibility: nextVis } : x
                                )
                              );
                            }
                          }}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--ink)] cursor-pointer outline-none"
                        >
                          <option value="private">Hanya Saya</option>
                          <option value="profile">Di Profil</option>
                          <option value="public">Publik</option>
                        </select>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2">
                      {item.arab && (
                        <p
                          dir="rtl"
                          className="font-arabic text-[24px] leading-[2] text-[var(--arab-ink)] text-right"
                        >
                          {item.arab}
                        </p>
                      )}
                      {item.latin && (
                        <p className="text-xs italic font-semibold text-[var(--primary-ink)] leading-relaxed">
                          {item.latin}
                        </p>
                      )}
                      {item.arti && (
                        <p className="text-xs sm:text-[13px] text-[var(--arti-ink)] leading-relaxed">
                          &ldquo;{item.arti}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isSelf && onAdoptSharedItem && (
                          <button
                            type="button"
                            onClick={() => onAdoptSharedItem(item)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary-ink)] hover:text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer transition"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            Simpan ke Milik Saya
                          </button>
                        )}
                        {onRequestPermanentItem && (
                          <button
                            type="button"
                            disabled={busySharedId === item.id}
                            onClick={async () => {
                              setBusySharedId(item.id);
                              try {
                                await onRequestPermanentItem(item);
                              } finally {
                                setBusySharedId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 px-3 py-1.5 text-[11px] font-bold cursor-pointer transition disabled:opacity-60"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {busySharedId === item.id
                              ? 'Mengirim...'
                              : isSelf
                                ? 'Ajukan Permanen (ACC Admin)'
                                : 'Usulkan Jadi Permanen'}
                          </button>
                        )}
                      </div>

                      {(isSelf || vis === 'public') && (
                        <button
                          type="button"
                          onClick={() => onOpenSocialItem(isDoa ? 'doa' : 'dzikir', item.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[var(--ink)] px-3 py-1.5 text-[11px] font-bold cursor-pointer transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Buka di {isDoa ? 'Doa' : 'Dzikir'}
                        </button>
                      )}
                    </div>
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

        {/* Album Foto Tab */}
        {subTab === 'album' && (
          <section className="space-y-4">
            {isSelf && (
              <div className="glass-panel rounded-3xl p-4 sm:p-5 border border-[var(--border-subtle)] space-y-3">
                <input
                  ref={albumAvatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleAlbumFileSelected('avatar', e)}
                  className="hidden"
                />
                <input
                  ref={albumCoverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleAlbumFileSelected('cover', e)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--ink)] flex items-center gap-1.5">
                      <Images className="w-4 h-4 text-[var(--primary-ink)]" />
                      Privasi Album Foto
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      Atur apakah album foto profil &amp; sampulmu dapat dilihat publik atau hanya dirimu sendiri.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 shrink-0">
                    {(
                      [
                        { id: 'public' as MediaVisibility, label: 'Publik', Icon: Globe },
                        { id: 'private' as MediaVisibility, label: 'Hanya Saya', Icon: Lock },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = albumVis === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={privacyBusyKey === 'album'}
                          onClick={() => handleToggleMediaPrivacy('album', id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer transition disabled:opacity-60 ${
                            active
                              ? 'bg-[var(--primary)] text-white shadow-sm'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    disabled={albumUploading !== null}
                    onClick={() => albumAvatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white px-3.5 py-2 text-[11.5px] font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    {albumUploading === 'avatar' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    Tambah Foto Profil
                  </button>
                  <button
                    type="button"
                    disabled={albumUploading !== null}
                    onClick={() => albumCoverInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] text-[var(--ink)] px-3.5 py-2 text-[11.5px] font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    {albumUploading === 'cover' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    Tambah Sampul
                  </button>
                </div>
              </div>
            )}

            {loading && photos.length === 0 ? (
              <div className="glass-panel rounded-3xl py-12 flex flex-col items-center gap-2 text-xs text-[var(--ink-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
                Memuat album foto...
              </div>
            ) : albumHidden ? (
              <div className="glass-panel rounded-3xl py-12 px-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-[var(--ink-muted)] opacity-50 mx-auto" />
                <p className="text-sm font-bold text-[var(--ink)]">Album Foto Bersifat Privat</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Pengguna ini membatasi akses album foto profil dan sampulnya hanya untuk dirinya sendiri.
                </p>
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="glass-panel rounded-3xl py-12 px-6 text-center space-y-2">
                <Images className="w-8 h-8 text-[var(--ink-muted)] opacity-45 mx-auto" />
                <p className="text-sm font-bold text-[var(--ink)]">
                  {albumFilter === 'all'
                    ? 'Belum ada foto di album'
                    : albumFilter === 'avatar'
                      ? 'Belum ada foto profil di album'
                      : 'Belum ada foto sampul di album'}
                </p>
                <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto leading-relaxed">
                  {isSelf
                    ? 'Setiap foto profil atau sampul yang kamu unggah otomatis tersimpan di album ini.'
                    : 'Pengguna ini belum memiliki foto publik di albumnya.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredPhotos.map((photo) => {
                  const isActive =
                    photo.kind === 'avatar'
                      ? displayProfile.picture === photo.url
                      : displayProfile.coverPicture === photo.url;
                  const isCover = photo.kind === 'cover';
                  const busy = busyPhotoId === photo.id;
                  return (
                    <article
                      key={photo.id}
                      className="glass-panel rounded-2xl overflow-hidden border border-[var(--border-subtle)] flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        className={`relative block w-full overflow-hidden bg-black/20 cursor-pointer group ${
                          isCover ? 'aspect-[16/9]' : 'aspect-square'
                        }`}
                      >
                        <img
                          src={photo.url}
                          alt={isCover ? 'Foto sampul' : 'Foto profil'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                          <span className="rounded-full bg-black/60 backdrop-blur-sm border border-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
                            {isCover ? 'Sampul' : 'Foto Profil'}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
                              <Check className="w-2.5 h-2.5" />
                              Aktif
                            </span>
                          )}
                        </div>
                        {isSelf && photo.visibility === 'private' && (
                          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                            <Lock className="w-2.5 h-2.5" />
                            Privat
                          </span>
                        )}
                      </button>

                      <div className="p-2.5 space-y-2">
                        <p className="text-[10.5px] text-[var(--ink-muted)]">
                          {formatRelativeTimeId(photo.createdAt)}
                        </p>

                        {isSelf && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isActive && (
                              <button
                                type="button"
                                disabled={busy || mediaBusy !== null}
                                onClick={() => handleSaveMedia(photo.kind, photo.url)}
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary-ink)] hover:text-white px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer transition disabled:opacity-60"
                              >
                                <Check className="w-3 h-3" />
                                Jadikan Aktif
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTogglePhotoItemPrivacy(photo)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold cursor-pointer transition disabled:opacity-60 ${
                                photo.visibility === 'private'
                                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-600 dark:text-amber-300'
                                  : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                              }`}
                              title={
                                photo.visibility === 'private'
                                  ? 'Hanya terlihat olehmu (klik untuk Publik)'
                                  : 'Terlihat publik (klik untuk Hanya Saya)'
                              }
                            >
                              {photo.visibility === 'private' ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Globe className="w-3 h-3" />
                              )}
                              {photo.visibility === 'private' ? 'Privat' : 'Publik'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteAlbumPhoto(photo)}
                              className="inline-flex items-center justify-center rounded-lg border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 p-1.5 cursor-pointer transition disabled:opacity-60"
                              aria-label="Hapus foto"
                              title="Hapus foto dari album"
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto"
        >
          <div
            className="relative max-w-3xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Tutup pratinjau"
              className="absolute -top-2 -right-2 z-10 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.kind === 'cover' ? 'Foto sampul' : 'Foto profil'}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] w-auto rounded-2xl border border-white/15 shadow-2xl object-contain"
            />
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-white/90">
              <span className="rounded-full bg-white/10 border border-white/20 px-3 py-1 font-bold">
                {lightboxPhoto.kind === 'cover' ? 'Foto Sampul' : 'Foto Profil'}
              </span>
              {isSelf && (
                <button
                  type="button"
                  onClick={() => handleDeleteAlbumPhoto(lightboxPhoto)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/85 hover:bg-rose-500 px-3 py-1 font-bold text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Foto
                </button>
              )}
            </div>
          </div>
        </div>
      )}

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

      <ProfileQrModal
        open={profileQrOpen}
        profile={displayProfile}
        profileUrl={buildUserProfileUrl(displayProfile.id)}
        showAvatar={showAvatar}
        onClose={() => setProfileQrOpen(false)}
        onToast={onToast}
      />
    </div>
  );
}
