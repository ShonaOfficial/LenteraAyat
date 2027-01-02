export type TabId =
  | 'home'
  | 'quran'
  | 'iqra'
  | 'jadwal'
  | 'tasbih'
  | 'doa'
  | 'dzikir'
  | 'ruqyah'
  | 'kuis'
  | 'hadits'
  | 'ramadhan'
  | 'bekam'
  | 'kiblat'
  | 'umroh'
  | 'sholat'
  | 'jenazah'
  | 'kisah_nabi'
  | 'kisah_sahabat'
  | 'statistik'
  | 'quest'
  | 'settings'
  | 'inbox'
  | 'profile'
  | 'admin';

export type ThemeMode =
  | 'default'
  | 'theme-sepia'
  | 'theme-night'
  | 'theme-liquid'
  | 'theme-blush'
  | 'theme-sage';
export type ThemeAutoMode = 'manual' | 'sunset' | 'system';
export type FontLevel = 'font-sm' | 'font-md' | 'font-lg';
export type TransMode = 'trans-all' | 'trans-arti' | 'trans-latin' | 'trans-none';
export type SurahFilter = 'all' | 'juz' | 'Mekah' | 'Madinah';

export interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  deskripsi?: string;
}

export interface WordData {
  pos: number;
  text: string;
  latin: string;
  arti: string;
}

export interface AyatAudioMap {
  '01'?: string;
  '02'?: string;
  '03'?: string;
  '04'?: string;
  '05'?: string;
  [key: string]: string | undefined;
}

export interface Ayat {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audio?: AyatAudioMap;
  words?: WordData[];
  juzNumber?: number;
  pageNumber?: number;
}

export interface SurahDetail extends SurahSummary {
  audioFull?: Record<string, string>;
  ayat: Ayat[];
  suratSebelumnya?: { nomor: number; namaLatin: string } | false;
  suratSelanjutnya?: { nomor: number; namaLatin: string } | false;
}

export interface SegmentTiming {
  pos: number;
  start: number;
  end: number;
}

export interface VerseTiming {
  ayatNo: number;
  verseKey: string;
  timestampFrom: number;
  timestampTo: number;
  segments: SegmentTiming[];
}

export interface ChapterAudioData {
  audioUrl: string;
  timings: Record<number, VerseTiming>;
  verseBounds: VerseTiming[];
}

export interface BookmarkItem {
  id: string;
  surahNo: number;
  surahName: string;
  ayatNo: number;
  arab: string;
  arti: string;
  savedAt: number;
}

export interface LastRead {
  surahNo: number;
  surahName: string;
  ayatNo: number;
  savedAt?: number;
}

export type DzikirVisibility = 'private' | 'profile' | 'public';

export interface DzikirItem {
  id: string;
  title: string;
  arab: string;
  latin: string;
  arti: string;
  target: number;
  isCustom?: boolean;
  kind?: 'doa' | 'dzikir';
  category?: string;
  source?: 'builtin' | 'admin' | 'community' | 'custom';
  visibility?: DzikirVisibility;
  isSharedCustom?: boolean;
  authorId?: string;
  authorName?: string;
  authorEmail?: string;
  authorPicture?: string;
  authorIsAdmin?: boolean;
  submissionId?: string;
  createdAt?: number;
}

export interface TasbihState {
  presetId: string;
  count: number;
  target: number;
  countsMap: Record<string, number>;
  targetsMap: Record<string, number>;
  dailyCounts?: Record<string, number>;
  lifetimeTotal: number;
  lastSyncedLifetime: number;
  lastResetDate: string;
  updatedAt: number;
  sound: boolean;
  vibe: boolean;
}

export interface MurottalStats {
  dailySec: Record<string, number>;
  totalSec: number;
  lastSyncedSec: number;
  updatedAt: number;
}

export interface KhatamState {
  dailyTarget: number;
  todayDate: string;
  todayCount: number;
  streak: number;
  lastActiveDate: string;
  readAyatKeys: Record<string, boolean>;
  completedJuz: Record<number, boolean>;
}

export interface UserModerationStatus {
  commentBanUntil: number;
  dmBanUntil: number;
  banReason: string;
  nameChangesUsed?: number;
  nameChangeLimit?: number;
  nameChangePeriod?: UsernameChangePeriod;
  nameChangeRemaining?: number;
}

export interface CloudUser {
  id?: string;
  email: string;
  name: string;
  picture?: string;
  coverPicture?: string;
  isAdmin?: boolean;
  moderation?: UserModerationStatus;
}

export interface CloudAuth {
  token: string;
  user: CloudUser | null;
  expiresAt?: number;
}

export interface GlobalStats {
  totalDzikir: number;
  totalMurotalSeconds: number;
  totalUsers: number;
}

export interface LoopConfig {
  active: boolean;
  from: number;
  to: number;
  maxRepeats: number; // 0 = infinity
  currentCount: number;
}

export interface JuzStartEntry {
  juz: number;
  surah: number;
  ayat: number;
  label: string;
}

export interface TajwidRuleInfo {
  name: string;
  reason: string;
  how: string;
  colorClass: string;
  dotColor: string;
}

export type RuqyahCategoryKey =
  | 'semua'
  | 'anxiety_gerd'
  | 'tenang'
  | 'fisik'
  | 'ain'
  | 'perlindungan'
  | 'sihir_jin'
  | 'rezeki_usaha'
  | 'anak_keluarga';

export interface RuqyahTrack {
  label: string;
  surah: number;
  start: number;
  end: number;
}

export interface RuqyahCategory {
  title: string;
  shortLabel: string;
  desc: string;
  tracks: RuqyahTrack[];
}

export type QuizMode = 'mix' | 'sambung' | 'puzzle' | 'audio' | 'text';
export type QuizScope = 'all' | 'juz30' | 'current';

export interface QuizQuestion {
  mode: 'sambung' | 'puzzle' | 'audio' | 'text';
  surahNo: number;
  surahName: string;
  ayatNo: number;
  targetAyat: Ayat;
  promptArab?: string;
  promptLatin?: string;
  promptLabel: string;
  options?: { label: string; sub?: string; isCorrect: boolean }[];
  puzzleTokens?: string[];
  puzzleAnswer?: string[];
  audioUrl?: string;
}

export interface UserPrefs {
  themeMode: ThemeMode;
  themeAutoMode?: ThemeAutoMode;
  fontLevel: FontLevel;
  transMode: TransMode;
  tajwidOn: boolean;
  tartilSyncMode: boolean;
  autoNextSurah: boolean;
  qariId: string;
  speedRate: number;
  ruqyahQari: string;
  volume?: number;
}

export interface AppAnnouncement {
  enabled: boolean;
  title: string;
  message: string;
}

export interface AppChangelogItem {
  title: string;
  desc: string;
  date?: string;
  source?: 'auto' | 'manual';
}

export interface AppChangelog {
  version: string;
  autoTrack?: boolean;
  items: AppChangelogItem[];
}

export interface AppDoaItem {
  id: string;
  title: string;
  category?: string;
  kind?: 'doa' | 'dzikir';
  arab: string;
  latin: string;
  arti: string;
  target: number;
  createdAt?: number;
  hidden?: boolean;
  source?: 'builtin' | 'admin' | 'community';
  authorId?: string;
  authorName?: string;
  authorEmail?: string;
  submissionId?: string;
}

export type SubmissionStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'delete_requested'
  | 'deleted';

export interface DzikirSubmission {
  id: string;
  sourceItemId: string;
  kind: 'doa' | 'dzikir';
  category: string;
  title: string;
  arab: string;
  latin: string;
  arti: string;
  target: number;
  authorId: string;
  authorName: string;
  authorEmail: string;
  status: SubmissionStatus;
  adminNote?: string;
  deleteReason?: string;
  approvedDoaId?: string;
  requestedByName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppSupportConfig {
  enabled: boolean;
  title: string;
  description: string;
  closingNote: string;
  donationEnabled: boolean;
  donationTitle: string;
  donationNote: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  ewalletName: string;
  ewalletNumber: string;
  donationLinkLabel: string;
  donationLinkUrl: string;
  qrisImageUrl: string;
}

export interface AppMemorialConfig {
  badge: string;
  headerSubtitle?: string;
  arabicFull: string;
  heading: string;
  name: string;
  birth: string;
  death: string;
  prayer: string;
  fatihah: string;
  loaderSeconds?: number;
}

export interface AppSeoConfig {
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  author: string;
  canonicalUrl: string;
  robots: 'index, follow' | 'index, nofollow' | 'noindex, follow' | 'noindex, nofollow';
  themeColor: string;
  language: string;
  ogType: 'website' | 'article';
  ogSiteName: string;
  ogLocale: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  twitterCard: 'summary_large_image' | 'summary';
  twitterSite: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string;
  googleSiteVerification: string;
  googleHtmlVerificationFile?: string;
  bingSiteVerification: string;
  yandexVerification: string;
  enableJsonLd: boolean;
  adsenseEnabled: boolean;
  adsenseClientId: string;
  adsTxtContent?: string;
  adManagerEnabled?: boolean;
  adManagerNetworkCode?: string;
  adManagerAdUnitPath?: string;
  adManagerSingleRequest?: boolean;
  adManagerCollapseEmptyDivs?: boolean;
}

export type MenuBadge = 'none' | 'new' | 'coming_soon';

export interface AppMenuItemConfig {
  id: string;
  enabled: boolean;
  badge?: MenuBadge;
}

export type UsernameChangePeriod = 'day' | 'month' | 'year';

export type ChatAutoDeleteOption = 'off' | '24h' | '3d' | '7d' | '14d' | '30d';

export interface AppCommunityConfig {
  commentsEnabled: boolean;
  dmEnabled: boolean;
  allowUsernameChange: boolean;
  usernameChangeLimit: number;
  usernameChangePeriod: UsernameChangePeriod;
  chatAutoDelete?: ChatAutoDeleteOption;
  commentsInitialCount?: number;
  repliesInitialCount?: number;
  commentsLoadMoreStep?: number;
}

export interface AppLevelingConfig {
  enabled: boolean;
  maxLevel: number;
  baseXp: number;
  stepXp: number;
  customQuests?: QuestDefinition[];
  disabledBuiltinQuestIds?: string[];
  builtinQuestOverrides?: Record<string, QuestDefinition>;
}

export type QuestPeriod = 'daily' | 'weekly';
export type QuestCategory =
  | 'login'
  | 'dzikir'
  | 'murottal'
  | 'surah'
  | 'ruqyah'
  | 'dzikir_item'
  | 'like'
  | 'share'
  | 'comment';

export interface QuestDefinition {
  id: string;
  period: QuestPeriod;
  category: QuestCategory;
  title: string;
  desc: string;
  target: number;
  unit: 'count' | 'seconds' | 'days';
  rewardXp: number;
  targetSurah?: number;
  targetAyatFrom?: number;
  targetAyatTo?: number;
  /** Jika true pada kategori 'surah', seluruh ayat target wajib didengarkan tanpa loncat/mute/kecepatan tinggi. */
  requireFullSurah?: boolean;
  targetDzikirId?: string;
  /** Target spesifik untuk kategori 'share': bebas, surah/ayat, doa, atau dzikir */
  targetShareKind?: 'any' | 'surah' | 'doa' | 'dzikir';
  /** ID Doa atau Dzikir yang wajib dibagikan untuk kategori 'share' */
  targetItemId?: string;
  targetLabel?: string;
  /** 0 = Minggu, 1 = Senin, ..., 6 = Sabtu. Kosong / 7 hari = setiap hari. */
  scheduleDays?: number[];
  /** Jika true, quest tampil otomatis hanya pada hari-hari di scheduleDays. */
  autoSchedule?: boolean;
  /** Jam mulai dalam format "HH:MM" (24 jam), mis. "18:00". Terkunci hingga jam ini. */
  startTime?: string;
  enabled?: boolean;
  isCustom?: boolean;
  createdAt?: number;
}

export interface UserQuestState {
  totalXp: number;
  claimedDaily: Record<string, string[]>;
  claimedWeekly: Record<string, string[]>;
  loginDays: Record<string, boolean>;
  dailySurahSec?: Record<string, Record<string, number>>;
  dailyAyatSec?: Record<string, Record<string, number>>;
  dailyRuqyahSec?: Record<string, number>;
  dailyDzikirById?: Record<string, Record<string, number>>;
  dailyLikes?: Record<string, number>;
  dailyShares?: Record<string, number>;
  dailyComments?: Record<string, number>;
  dailyShareSurah?: Record<string, Record<string, number>>;
  dailyShareAyat?: Record<string, Record<string, number>>;
  dailyShareById?: Record<string, Record<string, number>>;
  /** Ayat unik yang terverifikasi didengarkan jujur per hari & per surah (anti-curang). */
  dailySurahVerifiedAyat?: Record<string, Record<string, number[]>>;
  /** Ringkasan percobaan curang yang terdeteksi (loncat, kecepatan > 1.25x, atau audio bisu). */
  dailyCheatFlags?: Record<
    string,
    {
      seeks: number;
      speedHacks: number;
      mutedBlocks: number;
      lastReason?: string;
      lastAt?: number;
    }
  >;
  updatedAt: number;
}

export interface LevelProgressInfo {
  level: number;
  maxLevel: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  isMaxLevel: boolean;
  title: string;
}

export type PublisherPageId =
  | 'tentang'
  | 'kebijakan-privasi'
  | 'syarat-ketentuan'
  | 'kontak'
  | 'panduan-tajwid'
  | 'panduan-sholat';

export interface AppPublisherConfig {
  siteName: string;
  siteUrl: string;
  contactEmail: string;
  contactNote: string;
  footerText: string;
  supportBannerTitle: string;
  supportBannerBody: string;
  showGuidesSection: boolean;
  showPolicyFooter: boolean;
  aboutTitle: string;
  aboutBody: string;
  privacyTitle: string;
  privacyBody: string;
  termsTitle: string;
  termsBody: string;
  tajwidTitle: string;
  tajwidBody: string;
  sholatTitle: string;
  sholatBody: string;
  updatedAt?: string;
}

export type QrLogoShape = 'rounded' | 'circle' | 'square';

export interface AppQrConfig {
  enabled: boolean;
  apiBaseUrl: string;
  showLogo: boolean;
  logoUrl?: string;
  logoPreset?: string;
  logoSize?: string;
  logoShape?: QrLogoShape;
  size: number;
  fg: string;
  bg: string;
  ecc: 'L' | 'M' | 'Q' | 'H';
  hasApiKey?: boolean;
  apiKeyPreview?: string;
}

export interface AppQrConfigInput {
  enabled?: boolean;
  apiBaseUrl?: string;
  showLogo?: boolean;
  logoUrl?: string;
  logoPreset?: string;
  logoSize?: string;
  logoShape?: QrLogoShape;
  size?: number;
  fg?: string;
  bg?: string;
  ecc?: 'L' | 'M' | 'Q' | 'H';
  apiKey?: string;
  clearApiKey?: boolean;
}

export interface AppConfig {
  announcement: AppAnnouncement;
  changelog: AppChangelog;
  doaList: AppDoaItem[];
  support: AppSupportConfig;
  memorial: AppMemorialConfig;
  menuOrder: AppMenuItemConfig[];
  seo: AppSeoConfig;
  community?: AppCommunityConfig;
  leveling?: AppLevelingConfig;
  publisher?: AppPublisherConfig;
  qr?: AppQrConfig;
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  picture: string;
  createdAt: number;
  lastActiveAt: number;
  bookmarkCount: number;
  totalDzikir: number;
  murotalSeconds: number;
  xp?: number;
  level?: number;
  commentBanUntil?: number;
  dmBanUntil?: number;
  banReason?: string;
}

export interface SocialItemStats {
  likeCount: number;
  commentCount: number;
  shareCount: number;
  likedByMe: boolean;
}

export interface SocialComment {
  id: string;
  itemId: string;
  itemKind: 'doa' | 'dzikir' | 'post';
  parentId: string;
  rootId: string;
  replyToUserId: string;
  replyToName: string;
  authorId: string;
  authorName: string;
  authorPicture: string;
  content: string;
  likeCount?: number;
  likedByMe?: boolean;
  createdAt: number;
}

export type CommentReportStatus = 'open' | 'resolved' | 'dismissed';

export interface CommentReport {
  id: string;
  commentId: string;
  itemId: string;
  itemKind: 'doa' | 'dzikir';
  commentContent: string;
  commentAuthorId: string;
  commentAuthorName: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  status: CommentReportStatus;
  createdAt: number;
  resolvedAt: number;
}

export type ProfileReportStatus = 'open' | 'resolved' | 'dismissed';

export interface ProfileReport {
  id: string;
  reportedUserId: string;
  reportedUserName: string;
  reportedUserEmail: string;
  reportedUserPicture: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  status: ProfileReportStatus;
  createdAt: number;
  resolvedAt: number;
}

export interface PublicUserProfile {
  id: string;
  name: string;
  picture: string;
  coverPicture?: string;
  isAdmin?: boolean;
  createdAt?: number;
}

export type FriendStatus = 'none' | 'friends' | 'outgoing_pending' | 'incoming_pending';

export interface UserProfileStats {
  totalDzikir: number;
  murotalSeconds: number;
  bookmarkCount: number;
  lastRead: { surahNo: number; surahName: string; ayatNo: number } | null;
  friendsCount: number;
  commentsGivenCount: number;
  likesGivenCount: number;
  customDzikirCount: number;
  postsCount?: number;
  xp?: number;
  level?: number;
}

export type ProfilePostKind = 'doa' | 'dzikir' | 'ayat';

export interface ProfilePost {
  id: string;
  authorId: string;
  authorName: string;
  authorPicture: string;
  authorIsAdmin?: boolean;
  itemKind: ProfilePostKind;
  itemId: string;
  title: string;
  arab: string;
  latin: string;
  arti: string;
  caption: string;
  surahNo: number;
  ayatNo: number;
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
  likedByMe?: boolean;
  createdAt: number;
}

export interface ShareToProfilePayload {
  itemKind: ProfilePostKind;
  itemId?: string;
  title: string;
  arab?: string;
  latin?: string;
  arti?: string;
  surahNo?: number;
  ayatNo?: number;
}

export type MediaVisibility = 'public' | 'private';
export type ProfilePhotoKind = 'avatar' | 'cover';

export interface ProfilePhoto {
  id: string;
  userId: string;
  kind: ProfilePhotoKind;
  url: string;
  visibility: MediaVisibility;
  createdAt: number;
}

export interface UserSocialSettings {
  allowFriendRequests: boolean;
  statsVisibility: 'public' | 'friends';
  avatarVisibility?: MediaVisibility;
  coverVisibility?: MediaVisibility;
  albumVisibility?: MediaVisibility;
}

export interface UserProfileRelationship {
  isSelf: boolean;
  friendStatus: FriendStatus;
  blockedByMe: boolean;
  blockedMe: boolean;
  statsHiddenByPrivacy?: boolean;
  allowFriendRequests?: boolean;
  avatarHiddenByPrivacy?: boolean;
  coverHiddenByPrivacy?: boolean;
  albumHiddenByPrivacy?: boolean;
  avatarVisibility?: MediaVisibility;
  coverVisibility?: MediaVisibility;
  albumVisibility?: MediaVisibility;
}

export interface UserProfileDetail {
  profile: PublicUserProfile;
  stats: UserProfileStats | null;
  relationship: UserProfileRelationship;
}

export interface BlockedUserItem {
  id: string;
  name: string;
  picture: string;
  isAdmin?: boolean;
  blockedAt: number;
}

export interface FriendListItem {
  id: string;
  name: string;
  picture: string;
  isAdmin?: boolean;
  since: number;
}

export interface FriendsOverview {
  friends: FriendListItem[];
  incomingRequests: FriendListItem[];
  outgoingRequests: FriendListItem[];
  counts: {
    friends: number;
    incoming: number;
    outgoing: number;
  };
  settings?: UserSocialSettings;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderPicture: string;
  recipientId: string;
  content: string;
  createdAt: number;
  readAt: number;
}

export interface ConversationSummary {
  peerId: string;
  peerName: string;
  peerPicture: string;
  peerIsAdmin?: boolean;
  lastMessage: string;
  lastMessageAt: number;
  lastSenderId: string;
  unreadCount: number;
}

export type AppNotificationType =
  | 'comment_reply'
  | 'comment_like'
  | 'dm'
  | 'moderation'
  | 'friend_request'
  | 'friend_accepted'
  | 'admin_request';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  actorId: string;
  actorName: string;
  actorPicture: string;
  title: string;
  body: string;
  targetKind?: 'doa' | 'dzikir' | 'dm' | 'settings' | 'profile' | 'friends' | 'admin_submission' | 'admin_delete';
  targetItemId?: string;
  targetPeerId?: string;
  submissionStatus?: 'pending' | 'approved' | 'rejected' | 'delete_requested' | 'deleted';
  isRead: boolean;
  createdAt: number;
}

export interface AdminOverviewData {
  globalStats: GlobalStats;
  totalCustomDzikir: number;
  users: AdminUserRow[];
  announcement: AppAnnouncement;
  changelog: AppChangelog;
  doaList: AppDoaItem[];
  support: AppSupportConfig;
  memorial: AppMemorialConfig;
  menuOrder: AppMenuItemConfig[];
  seo: AppSeoConfig;
  community?: AppCommunityConfig;
  leveling?: AppLevelingConfig;
  publisher?: AppPublisherConfig;
  qr?: AppQrConfig;
  submissions?: DzikirSubmission[];
  commentReports?: CommentReport[];
  profileReports?: ProfileReport[];
}


