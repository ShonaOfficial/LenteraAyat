import type {
  AppChangelog,
  DzikirItem,
  JuzStartEntry,
  MenuBadge,
  RuqyahCategory,
  RuqyahCategoryKey,
  RuqyahTrack,
  SurahDetail,
  TajwidRuleInfo,
} from '../types';

export const EQURAN_API = 'https://equran.id/api/v2';
export const QURAN_COM_API = 'https://api.quran.com/api/v4';
export const GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim() ||
  '938183458027-m5ne4u5m711igcd791mukbbmgmg132ij.apps.googleusercontent.com';
export const CLOUDFLARE_API_BASE = (import.meta.env.VITE_API_BASE || '')
  .trim()
  .replace(/\/+$/, '');

export const STORAGE_KEYS = {
  BOOKMARKS: 'mushaf_quran_bookmarks_v1',
  LAST_READ: 'mushaf_quran_last_read_v1',
  PREFS: 'mushaf_quran_prefs_v1',
  TASBIH: 'mushaf_tasbih_state_v1',
  CUSTOM_DZIKIR: 'mushaf_custom_dzikir_v1',
  CLOUD_AUTH: 'mushaf_google_auth_v1',
  GLOBAL_CACHE: 'mushaf_global_dzikir_cache_v1',
  KHATAM: 'mushaf_khatam_tracker_v1',
  MUROTTAL_STATS: 'mushaf_murottal_stats_v1',
  BEKAM_LOG: 'mushaf_bekam_log_v1',
  BEKAM_PREFS: 'mushaf_bekam_prefs_v1',
  QUEST_STATE: 'mushaf_quest_state_v1',
} as const;

export const TOTAL_QURAN_AYAT = 6236;

export const MEMORIAL_INFO = {
  badge: 'Dedikasi & Amal Jariyah untuk Ayah Tercinta',
  headerSubtitle: 'Dedikasi untuk ayah tercinta alm. Kamri bin Jawani',
  arabicShort: 'اَللّٰهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ',
  arabicFull: 'اَللّٰهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ وَعَافِهِ وَاعْفُ عَنْهُ',
  heading: 'Mengenang Ayahanda Tercinta',
  name: 'Alm. Kamri bin Jawani',
  birth: 'Sambas, 11 April 1965',
  death: 'Singkawang, 16 Agustus 2026',
  prayer:
    "Ayah, terima kasih atas setiap peluh, doa, dan kasih sayang yang tak pernah putus. Semoga Allah SWT melapangkan kuburmu, mengampuni segala khilafmu, dan menjadikan setiap ayat Al-Qur'an, doa, serta dzikir yang terucap di LenteraAyat ini sebagai cahaya penerang dan amal jariyah yang terus mengalir untukmu.",
  fatihah: "Aamiin Ya Rabbal 'Alamin · Al-Fatihah untuk Ayah",
  loaderSeconds: 4.5,
};

export const DEFAULT_SUPPORT_CONFIG = {
  enabled: true,
  title: 'Dukung LenteraAyat',
  description:
    'LenteraAyat berkomitmen selalu gratis, bersih tanpa iklan, dan tanpa langganan agar dapat terus menemani ibadah harian dengan nyaman.',
  closingNote:
    'Doa tulus dan berbagi manfaat aplikasi ini kepada keluarga serta sahabat sudah menjadi dukungan terbaik bagi kami.',
  donationEnabled: false,
  donationTitle: 'Kotak Donasi & Sedekah Jariyah',
  donationNote:
    'Salurkan infak terbaik Anda untuk membantu biaya operasional server dan pengembangan fitur ibadah LenteraAyat.',
  bankName: '',
  accountNumber: '',
  accountName: '',
  ewalletName: '',
  ewalletNumber: '',
  donationLinkLabel: '',
  donationLinkUrl: '',
  qrisImageUrl: '',
};

export const DEFAULT_CHANGELOG: AppChangelog = {
  version: '0.0.5',
  autoTrack: true,
  items: [
    {
      title: 'Album Foto, Hapus & Privasi Foto Profil / Sampul',
      desc: 'Tersedia tab Album Foto di halaman Profil untuk menyimpan riwayat foto profil dan sampul (dengan filter Semua, Foto Profil, Sampul), pratinjau penuh, jadikan aktif, hapus foto, serta pengaturan privasi Publik atau Hanya Saya untuk foto profil, sampul, album, dan masing-masing foto.',
      date: '2026-12-31',
      source: 'auto',
    },
    {
      title: 'Berbagi Doa & Dzikir Kustom di Profil & Publik',
      desc: 'Pengguna dapat memilih membagikan doa dan dzikir kustom ke profil atau publik (atau hanya pribadi), melihat serta menyimpan kiriman pengguna lain melalui tab Doa & Dzikir di Profil dan tab Dari Pengguna, serta mengajukan doa/dzikir milik pengguna lain menjadi permanen untuk disetujui admin.',
      date: '2026-12-31',
      source: 'auto',
    },
    {
      title: 'Sinkronisasi Tema Otomatis (Terbit/Terbenam & Sistem)',
      desc: 'Pengaturan tema kini mendukung opsi sinkronisasi otomatis mengikuti waktu matahari terbit/terbenam atau tema sistem perangkat, serta merapikan indikator teks status di halaman Detail Doa dan Pesan.',
      date: '2026-12-31',
      source: 'auto',
    },
    {
      title: 'Adzan Otomatis & Notifikasi HP/Desktop',
      desc: 'Penambahan suara adzan otomatis tepat pada jam sholat lengkap dengan notifikasi perangkat HP maupun desktop.',
      date: '2026-12-30',
      source: 'auto',
    },
    {
      title: 'Pencarian Langsung (Live Search) & Animasi Ikon',
      desc: 'Tersedia tombol dan bilah live search di header untuk mencari ayat, doa, dzikir, dan konten lainnya secara langsung, selaras dengan warna tema aktif serta dilengkapi animasi ikon notifikasi, pesan, dan pencarian.',
      date: '2026-12-30',
      source: 'auto',
    },
    {
      title: 'Edit Foto Profil & Sampul di Halaman Profil',
      desc: 'Pengguna kini dapat mengganti atau menghapus foto profil dan foto sampul (banner) langsung dari halaman Profil dengan kompresi otomatis tanpa perlu berpindah ke Pengaturan.',
      date: '2026-12-29',
      source: 'auto',
    },
    {
      title: 'Tema Glass Neumorphism, Pemilih Kubah & QR Code',
      desc: 'Pilihan tema di Pengaturan kini tampil sebagai kartu kubah ringkas, nama tema diperjelas menjadi Glass Neumorphism dengan tampilan kaca toska yang kontras dari Mode Malam, serta peningkatan ukuran dan ketajaman QR Code kartu kutipan agar lebih mudah dipindai.',
      date: '2026-12-29',
      source: 'auto',
    },
    {
      title: 'Menu Jadwal Sunnah Bekam',
      desc: 'Tersedia menu baru daftar jadwal Sunnah bekam (tanggal 17, 19, dan 21 Hijriah) lengkap dengan tanggal Masehi & Hijriah, koreksi ±1/±2 hari Kemenag RI, penanda hari utama (Senin, Selasa, Kamis), panduan dalil & titik bekam, serta pencatat Log Bekam pribadi.',
      date: '2026-12-28',
      source: 'auto',
    },
    {
      title: 'Ayat Harian, Doa Harian & Murottal',
      desc: 'Tersedia kartu Ayat Harian (lengkap dengan warna Tajwid & sorotan Tartil per kata) dan Doa Harian di Beranda beserta murottal Qari pilihan, mode ulangi, navigasi harian/acak, berbagi gambar, tautan langsung ke Mushaf rujukan, serta pencatatan akurat ke statistik murottal.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Statistik Murottal untuk Semua Audio',
      desc: 'Durasi mendengarkan audio Ruqyah, Kisah Nabi, Kisah Sahabat, dan Kuis Ayat kini ikut tercatat dalam statistik murottal harian dan total.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Menu Ramadhan: Kalkulator Zakat & Lainnya',
      desc: 'Menu Ramadhan kini dilengkapi Kalkulator Zakat Fitrah, Maal, Profesi & Fidyah, pencatat Hutang Puasa (Qadha), kumpulan Doa & Niat Puasa, serta checklist Amalan Harian.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Mode Fokus pada Mushaf Al-Qur\'an',
      desc: 'Tambah tombol sakelar Mode Fokus di header Mushaf dan panel Opsi untuk menyembunyikan sidebar, dock audio, serta tombol aksi ayat agar teks Al-Qur\'an tampil maksimal.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Peta Arah Kiblat Interaktif 360°',
      desc: 'Peta Leaflet kini mendukung gestur dua jari untuk mencubit (zoom) dan memutar arah peta secara langsung, tombol reset kompas, serta tampilan Peta dan Satelit yang lebih bersih.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Kompas Kiblat Otomatis & Mode 3D Layar Penuh',
      desc: 'Sensor kompas aktif otomatis saat tab Kompas dibuka tanpa tombol manual, desain piringan 3D diperbarui lebih presisi, dan tersedia mode layar penuh untuk tampilan 3D.',
      date: '2026-12-25',
      source: 'auto',
    },
    {
      title: 'Riwayat Apa yang Baru di Admin Panel',
      desc: 'Catatan pembaruan kini dapat dilihat, ditambah, diurutkan, dan diedit langsung dari Admin Panel.',
      date: '2026-12-25',
      source: 'auto',
    },
  ],
};

export const DEFAULT_SEO_CONFIG = {
  siteTitle: "Lentera Ayat — Mushaf Al-Qur'an Digital",
  metaDescription:
    "Mushaf Al-Qur'an digital dengan Tajwid interaktif, sinkronisasi bacaan Tartil per kata, Tasbih digital, Jadwal Sholat, Dzikir & Doa, Kuis Al-Qur'an, Kisah Nabi, dan Audio Ruqyah.",
  metaKeywords:
    "Al-Qur'an digital, Mushaf Indonesia, Tajwid interaktif, Tartil per kata, Jadwal Sholat, Arah Kiblat, Dzikir dan Doa, Tasbih digital, Kisah Nabi, Ruqyah",
  author: 'Lentera Ayat',
  canonicalUrl: '',
  robots: 'index, follow' as const,
  themeColor: '#06211f',
  language: 'id',
  ogType: 'website' as const,
  ogSiteName: 'Lentera Ayat',
  ogLocale: 'id_ID',
  ogTitle: "Lentera Ayat — Mushaf Al-Qur'an Digital",
  ogDescription:
    "Mushaf Al-Qur'an digital dengan Tajwid interaktif, sinkronisasi bacaan Tartil per kata, Tasbih digital, Jadwal Sholat, Dzikir & Doa, Kuis Al-Qur'an, Kisah Nabi, dan Audio Ruqyah.",
  ogImageUrl: '',
  twitterCard: 'summary_large_image' as const,
  twitterSite: '',
  twitterTitle: "Lentera Ayat — Mushaf Al-Qur'an Digital",
  twitterDescription:
    "Mushaf Al-Qur'an digital dengan Tajwid interaktif, sinkronisasi bacaan Tartil per kata, Tasbih digital, Jadwal Sholat, Dzikir & Doa, Kuis Al-Qur'an, Kisah Nabi, dan Audio Ruqyah.",
  twitterImageUrl: '',
  googleSiteVerification: '',
  googleHtmlVerificationFile: '',
  bingSiteVerification: '',
  yandexVerification: '',
  enableJsonLd: true,
  adsenseEnabled: false,
  adsenseClientId: '',
  adsTxtContent: '',
  adManagerEnabled: false,
  adManagerNetworkCode: '',
  adManagerAdUnitPath: '',
  adManagerSingleRequest: true,
  adManagerCollapseEmptyDivs: true,
};

export const DEFAULT_MENU_ITEMS = [
  { id: 'susun_ayat', label: 'Susun Ayat', subtitle: 'Game hafalan ayat' },
  { id: 'quran', label: "Al-Qur'an", subtitle: 'Mushaf & Tajwid' },
  { id: 'iqra', label: 'Iqra & Tajwid', subtitle: 'Hijaiyah & Kuis' },
  { id: 'doa', label: 'Doa-Doa', subtitle: 'Kumpulan & doa kustom' },
  { id: 'dzikir', label: 'Dzikir & Wirid', subtitle: 'Wirid & dzikir kustom' },
  { id: 'kuis_ayat', label: 'Kuis Ayat', subtitle: 'Tebak ayat & arti' },
  { id: 'ruqyah', label: 'Ruqyah', subtitle: "Audio & ayat syifa'" },
  { id: 'kuis_hadits', label: 'Kuis Hadits', subtitle: 'Uji wawasan' },
  { id: 'ramadhan', label: 'Ramadhan', subtitle: 'Imsakiyah, Zakat & Khatam' },
  { id: 'bekam', label: 'Sunnah Bekam', subtitle: 'Jadwal 17, 19, 21 H & Log' },
  { id: 'kiblat', label: 'Arah Kiblat', subtitle: "Kompas & derajat Ka'bah" },
  { id: 'umroh', label: 'Panduan Umroh', subtitle: 'Manasik & Thawaf' },
  { id: 'sholat', label: 'Panduan Sholat', subtitle: 'Panduan lengkap' },
  { id: 'jenazah', label: 'Panduan Jenazah', subtitle: 'Mandikan s/d Kuburkan' },
  { id: 'support', label: 'Support', subtitle: 'Dukung aplikasi' },
  { id: 'kisah_nabi', label: 'Kisah Nabi', subtitle: '25 nabi, ayat & audio' },
  { id: 'kisah_sahabat', label: 'Kisah Sahabat', subtitle: 'Teladan, ayat & audio' },
] as const;

export const DEFAULT_MENU_BADGES: Record<string, MenuBadge> = {
  kuis_hadits: 'new',
  ramadhan: 'new',
  bekam: 'new',
  kiblat: 'new',
  umroh: 'new',
  sholat: 'new',
  jenazah: 'new',
  kisah_nabi: 'new',
  kisah_sahabat: 'new',
};

export const DEFAULT_MENU_ORDER = DEFAULT_MENU_ITEMS.map((item) => ({
  id: item.id as string,
  enabled: true,
  badge: (DEFAULT_MENU_BADGES[item.id] || 'none') as MenuBadge,
}));

export const QARI_OPTIONS = [
  { id: '7', name: 'Misyari Al-Afasy' },
  { id: '3', name: 'As-Sudais' },
  { id: '2', name: 'Abdul Basit' },
  { id: '4', name: 'Asy-Syatiri' },
  { id: '6', name: 'Al-Husary' },
] as const;

export const RUQYAH_QARI_OPTIONS = [
  { id: '05', name: 'Misyari Al-Afasy' },
  { id: '03', name: 'As-Sudais' },
  { id: '01', name: 'Abdullah Al-Juhany' },
  { id: '02', name: 'Abdul Muhsin Al-Qasim' },
  { id: '04', name: 'Ibrahim Al-Dossari' },
] as const;

export const SPEED_RATES = [0.75, 1, 1.25, 1.5] as const;
export const TASBIH_TARGETS = [33, 99, 100, 300, 1000] as const;
export const DAILY_AYAT_TARGETS = [10, 20, 50, 100, 200] as const;

export const JUZ_START_MAP: JuzStartEntry[] = [
  { juz: 1, surah: 1, ayat: 1, label: 'Al-Fatihah : 1' },
  { juz: 2, surah: 2, ayat: 142, label: 'Al-Baqarah : 142' },
  { juz: 3, surah: 2, ayat: 253, label: 'Al-Baqarah : 253' },
  { juz: 4, surah: 3, ayat: 93, label: "Ali 'Imran : 93" },
  { juz: 5, surah: 4, ayat: 24, label: "An-Nisa' : 24" },
  { juz: 6, surah: 4, ayat: 148, label: "An-Nisa' : 148" },
  { juz: 7, surah: 5, ayat: 82, label: "Al-Ma'idah : 82" },
  { juz: 8, surah: 6, ayat: 111, label: "Al-An'am : 111" },
  { juz: 9, surah: 7, ayat: 88, label: "Al-A'raf : 88" },
  { juz: 10, surah: 8, ayat: 41, label: 'Al-Anfal : 41' },
  { juz: 11, surah: 9, ayat: 93, label: 'At-Taubah : 93' },
  { juz: 12, surah: 11, ayat: 6, label: 'Hud : 6' },
  { juz: 13, surah: 12, ayat: 53, label: 'Yusuf : 53' },
  { juz: 14, surah: 15, ayat: 1, label: 'Al-Hijr : 1' },
  { juz: 15, surah: 17, ayat: 1, label: "Al-Isra' : 1" },
  { juz: 16, surah: 18, ayat: 75, label: 'Al-Kahf : 75' },
  { juz: 17, surah: 21, ayat: 1, label: "Al-Anbiya' : 1" },
  { juz: 18, surah: 23, ayat: 1, label: "Al-Mu'minun : 1" },
  { juz: 19, surah: 25, ayat: 21, label: 'Al-Furqan : 21' },
  { juz: 20, surah: 27, ayat: 56, label: 'An-Naml : 56' },
  { juz: 21, surah: 29, ayat: 46, label: "Al-'Ankabut : 46" },
  { juz: 22, surah: 33, ayat: 31, label: 'Al-Ahzab : 31' },
  { juz: 23, surah: 36, ayat: 28, label: 'Yasin : 28' },
  { juz: 24, surah: 39, ayat: 32, label: 'Az-Zumar : 32' },
  { juz: 25, surah: 41, ayat: 47, label: 'Fussilat : 47' },
  { juz: 26, surah: 46, ayat: 1, label: 'Al-Ahqaf : 1' },
  { juz: 27, surah: 51, ayat: 31, label: 'Adz-Dzariyat : 31' },
  { juz: 28, surah: 58, ayat: 1, label: 'Al-Mujadilah : 1' },
  { juz: 29, surah: 67, ayat: 1, label: 'Al-Mulk : 1' },
  { juz: 30, surah: 78, ayat: 1, label: "An-Naba' : 1" },
];

export const TAJWID_RULES_DB: Record<string, TajwidRuleInfo> = {
  'tj-mad': {
    name: 'Mad Wajib / Jaiz Muttashil-Munfashil',
    reason:
      'Huruf Mad (Alif, Wawu sukun, Ya sukun) bertemu huruf Hamzah atau tanda bendera panjang (~).',
    how: 'Dibaca panjang 4 sampai 5 harakat (sekitar 2 - 2,5 ketukan) dengan suara mengalir stabil.',
    colorClass: 'tj-mad',
    dotColor: '#9333ea',
  },
  'tj-ghunnah': {
    name: 'Ghunnah / Idgham Bighunnah',
    reason: 'Huruf Nun (نّ) atau Mim (مّ) bertasydid, atau Nun sukun/Tanwin bertemu huruf ي ن م و.',
    how: 'Dibaca berdengung jelas melalui pangkal hidung (khaisyum) dan ditahan selama 2 harakat.',
    colorClass: 'tj-ghunnah',
    dotColor: '#16a34a',
  },
  'tj-iqlab': {
    name: 'Iqlab (Membalik Bunyi)',
    reason: 'Nun sukun (نْ) atau Tanwin bertemu dengan huruf Ba (ب).',
    how: 'Bunyi Nun/Tanwin diubah menjadi bunyi Mim (م) yang samar disertai dengung 2 harakat dengan bibir merapat ringan.',
    colorClass: 'tj-iqlab',
    dotColor: '#2563eb',
  },
  'tj-idgham': {
    name: 'Idgham Bilaghunnah',
    reason: 'Nun sukun (نْ) atau Tanwin bertemu dengan huruf Lam (ل) atau Ra (ر).',
    how: 'Meleburkan bunyi Nun/Tanwin secara langsung ke huruf Lam atau Ra tanpa dengung.',
    colorClass: 'tj-idgham',
    dotColor: '#94a3b8',
  },
  'tj-ikhfa': {
    name: 'Ikhfa Haqiqi (Samar)',
    reason:
      'Nun sukun (نْ) atau Tanwin bertemu salah satu dari 15 huruf Ikhfa (ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك).',
    how: 'Dibaca samar-samar antara bunyi N dan NG dengan dengung 2 harakat sambil bersiap menuju makhraj huruf berikutnya.',
    colorClass: 'tj-ikhfa',
    dotColor: '#ea580c',
  },
  'tj-qalqalah': {
    name: 'Qalqalah (Pantulan Suara)',
    reason:
      'Salah satu huruf Qalqalah (ق ط ب ج د) berharakat sukun asli (Sughra) atau sukun karena waqaf (Kubra).',
    how: 'Dipantulkan dengan kuat dan jelas tanpa mencondongkan bunyi ke harakat Fathah, Kasrah, atau Dhammah.',
    colorClass: 'tj-qalqalah',
    dotColor: '#dc2626',
  },
};

export const TASBIH_PRESETS: DzikirItem[] = [
  {
    id: 'preset_0',
    title: 'Doa Kedua Orang Tua',
    arab: 'رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',
    latin: 'Rabbighfirli waliwalidayya warhamhuma kama rabbayani shaghira',
    arti: 'Wahai Tuhanku, ampunilah aku dan kedua orang tuaku, sayangilah mereka sebagaimana mereka menyayangiku di waktu kecil.',
    target: 100,
  },
  {
    id: 'preset_1',
    title: 'Subhanallah',
    arab: 'سُبْحَانَ اللّٰهِ',
    latin: 'Subhanallah',
    arti: 'Maha Suci Allah dari segala kekurangan.',
    target: 33,
  },
  {
    id: 'preset_2',
    title: 'Alhamdulillah',
    arab: 'اَلْحَمْدُ لِلّٰهِ',
    latin: 'Alhamdulillah',
    arti: 'Segala puji bagi Allah Tuhan semesta alam.',
    target: 33,
  },
  {
    id: 'preset_3',
    title: 'Allahu Akbar',
    arab: 'اَللّٰهُ اَكْبَرُ',
    latin: 'Allahu Akbar',
    arti: 'Allah Maha Besar.',
    target: 33,
  },
  {
    id: 'preset_4',
    title: 'Istighfar',
    arab: 'أَسْتَغْفِرُ اللّٰهَ الْعَظِيْمَ',
    latin: "Astaghfirullahal 'Adzim",
    arti: 'Aku memohon ampun kepada Allah Yang Maha Agung.',
    target: 100,
  },
  {
    id: 'preset_5',
    title: 'Sholawat Jibril',
    arab: 'صَلَّى اللّٰهُ عَلٰى مُحَمَّدٍ',
    latin: "Shallallahu 'ala Muhammad",
    arti: 'Semoga rahmat Allah senantiasa tercurah kepada Nabi Muhammad.',
    target: 100,
  },
  {
    id: 'preset_6',
    title: 'Tahlil',
    arab: 'لَا إِلٰهَ إِلَّا اللّٰهُ',
    latin: 'La ilaha illallah',
    arti: 'Tiada Tuhan yang berhak disembah selain Allah.',
    target: 100,
  },
];

export const DOA_PRESETS: DzikirItem[] = [
  { ...TASBIH_PRESETS[0], kind: 'doa' },
  {
    id: 'doa_sapu_jagat',
    title: 'Doa Sapu Jagat',
    arab: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    latin: 'Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina ‘adzaban-nar',
    arti: 'Ya Tuhan kami, berilah kami kebaikan di dunia dan kebaikan di akhirat, serta lindungilah kami dari azab neraka.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_ketenangan',
    title: 'Doa Ketenangan & Kelapangan Hati',
    arab: 'رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي',
    latin: 'Rabbisyrah li shadri wa yassir li amri',
    arti: 'Ya Tuhanku, lapangkanlah dadaku dan mudahkanlah untukku urusanku.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_kesembuhan',
    title: 'Doa Memohon Kesembuhan',
    arab: 'اللَّهُمَّ رَبَّ النَّاسِ أَذْهِبِ الْبَأْسَ، اشْفِهِ وَأَنْتَ الشَّافِي',
    latin: 'Allahumma rabban-nasi adzhibil-ba’sa, isyfihi wa antasy-syafi',
    arti: 'Ya Allah, Tuhan manusia, hilangkanlah penyakit ini, sembuhkanlah, Engkaulah Maha Penyembuh.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_sebelum_tidur',
    title: 'Doa Sebelum Tidur',
    arab: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    latin: 'Bismika Allahumma amutu wa ahya',
    arti: 'Dengan nama-Mu ya Allah aku mati dan aku hidup.',
    target: 1,
    kind: 'doa',
  },
  {
    id: 'doa_bangun_tidur',
    title: 'Doa Bangun Tidur',
    arab: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    latin: 'Alhamdulillahil-ladzi ahyana ba’da ma amatana wa ilaihin-nusyur',
    arti: 'Segala puji bagi Allah yang telah menghidupkan kami kembali setelah mematikan kami, dan kepada-Nya kami dibangkitkan.',
    target: 1,
    kind: 'doa',
  },
  {
    id: 'doa_sebelum_makan',
    title: 'Doa Sebelum Makan',
    arab: 'اللَّهُمَّ بَارِكْ لَنَا فِيمَا رَزَقْتَنَا وَقِنَا عَذَابَ النَّارِ',
    latin: 'Allahumma barik lana fima razaqtana wa qina ‘adzaban-nar',
    arti: 'Ya Allah, berkahilah kami dalam rezeki yang telah Engkau berikan kepada kami dan peliharalah kami dari siksa neraka.',
    target: 1,
    kind: 'doa',
  },
  {
    id: 'doa_keluar_rumah',
    title: 'Doa Keluar Rumah',
    arab: 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    latin: 'Bismillahi tawakkaltu ‘alallah, la haula wa la quwwata illa billah',
    arti: 'Dengan nama Allah, aku bertawakal kepada Allah; tiada daya dan kekuatan kecuali dengan pertolongan Allah.',
    target: 1,
    kind: 'doa',
  },
  {
    id: 'doa_ilmu',
    title: 'Doa Memohon Tambahan Ilmu',
    arab: 'رَّبِّ زِدْنِيْ عِلْمًا',
    latin: 'Rabbi zidnī ‘ilmā',
    arti: 'Ya Tuhanku, tambahkanlah ilmu kepadaku.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_keluarga_sakinah',
    title: 'Doa Keluarga Penyejuk Hati',
    arab: 'رَبَّنَا هَبْ لَنَا مِنْ اَزْوَاجِنَا وَذُرِّيّٰتِنَا قُرَّةَ اَعْيُنٍ وَّاجْعَلْنَا لِلْمُتَّقِيْنَ اِمَامًا',
    latin:
      'Rabbanā hab lanā min azwājinā wa żurriyyātinā qurrata a‘yuniw waj‘alnā lil-muttaqīna imāmā',
    arti: 'Ya Tuhan kami, anugerahkanlah kepada kami pasangan kami dan keturunan kami sebagai penyenang hati (kami), dan jadikanlah kami pemimpin bagi orang-orang yang bertakwa.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_keteguhan_hati',
    title: 'Doa Memohon Keteguhan Hati',
    arab: 'رَبَّنَا لَا تُزِغْ قُلُوْبَنَا بَعْدَ اِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَّدُنْكَ رَحْمَةً ۚاِنَّكَ اَنْتَ الْوَهَّابُ',
    latin:
      'Rabbanā lā tuzig qulūbanā ba‘da iż hadaitanā wa hab lanā mil ladunka raḥmah(tan), innaka antal-wahhāb(u)',
    arti: 'Ya Tuhan kami, janganlah Engkau condongkan hati kami kepada kesesatan setelah Engkau berikan petunjuk kepada kami, dan karuniakanlah kepada kami rahmat dari sisi-Mu.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_nabi_yunus',
    title: 'Doa Nabi Yunus Saat Gelisah',
    arab: 'لَآ اِلٰهَ اِلَّآ اَنْتَ سُبْحٰنَكَ اِنِّيْ كُنْتُ مِنَ الظّٰلِمِيْنَ',
    latin: 'Lā ilāha illā anta subḥānaka innī kuntu minaẓ-ẓālimīn(a)',
    arti: 'Tidak ada tuhan selain Engkau, Mahasuci Engkau. Sungguh, aku termasuk orang-orang yang zalim.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_rahmat_kahfi',
    title: 'Doa Rahmat & Petunjuk Lurus',
    arab: 'رَبَّنَآ اٰتِنَا مِنْ لَّدُنْكَ رَحْمَةً وَّهَيِّئْ لَنَا مِنْ اَمْرِنَا رَشَدًا',
    latin: "Rabbanā ātinā mil ladunka raḥmataw wa hayyi' lanā min amrinā rasyadā",
    arti: 'Ya Tuhan kami, berikanlah rahmat kepada kami dari sisi-Mu dan sempurnakanlah petunjuk yang lurus bagi kami dalam urusan kami.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_rezeki_musa',
    title: 'Doa Nabi Musa Memohon Kebaikan & Rezeki',
    arab: 'رَبِّ اِنِّيْ لِمَآ اَنْزَلْتَ اِلَيَّ مِنْ خَيْرٍ فَقِيْرٌ',
    latin: 'Rabbi innī limā anzalta ilayya min khairin faqīr(un)',
    arti: 'Ya Tuhanku, sesungguhnya aku sangat memerlukan sesuatu kebaikan (rezeki) yang Engkau turunkan kepadaku.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_keturunan_sholeh',
    title: 'Doa Agar Diri & Keturunan Menjaga Sholat',
    arab: 'رَبِّ اجْعَلْنِيْ مُقِيْمَ الصَّلٰوةِ وَمِنْ ذُرِّيَّتِيْۖ رَبَّنَا وَتَقَبَّلْ دُعَاۤءِ',
    latin: "Rabbij‘alnī muqīmaṣ-ṣalāti wa min żurriyyatī, rabbanā wa taqabbal du‘ā'",
    arti: 'Ya Tuhanku, jadikanlah aku dan anak cucuku orang yang tetap melaksanakan sholat. Ya Tuhan kami, perkenankanlah doaku.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_ampunan_adam',
    title: 'Doa Taubat & Memohon Ampunan',
    arab: 'رَبَّنَا ظَلَمْنَآ اَنْفُسَنَا وَاِنْ لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُوْنَنَّ مِنَ الْخٰسِرِيْنَ',
    latin:
      'Rabbanā ẓalamnā anfusanā wa il lam tagfir lanā wa tarḥamnā lanakūnanna minal-khāsirīn(a)',
    arti: 'Ya Tuhan kami, kami telah menzalimi diri kami sendiri. Jika Engkau tidak mengampuni kami dan memberi rahmat kepada kami, niscaya kami termasuk orang-orang yang rugi.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_syukur_nikmat',
    title: 'Doa Agar Pandai Bersyukur & Beramal Shalih',
    arab: 'رَبِّ اَوْزِعْنِيْٓ اَنْ اَشْكُرَ نِعْمَتَكَ الَّتِيْٓ اَنْعَمْتَ عَلَيَّ وَعَلٰى وَالِدَيَّ وَاَنْ اَعْمَلَ صَالِحًا تَرْضٰىهُ',
    latin:
      'Rabbi auzi‘nī an asykura ni‘matakal-latī an‘amta ‘alayya wa ‘alā wālidayya wa an a‘mala ṣāliḥan tarḍāh(u)',
    arti: 'Ya Tuhanku, anugerahkanlah aku ilham untuk tetap mensyukuri nikmat-Mu yang telah Engkau anugerahkan kepadaku dan kepada kedua orang tuaku, serta untuk mengerjakan kebajikan yang Engkau ridhai.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_lindungan_setan',
    title: 'Doa Perlindungan dari Bisikan Keburukan',
    arab: 'رَبِّ اَعُوْذُ بِكَ مِنْ هَمَزٰتِ الشَّيٰطِيْنِ وَاَعُوْذُ بِكَ رَبِّ اَنْ يَّحْضُرُوْنِ',
    latin:
      'Rabbi a‘ūżu bika min hamazātisy-syayāṭīn(i), wa a‘ūżu bika rabbi ay yaḥḍurūn(i)',
    arti: 'Ya Tuhanku, aku berlindung kepada-Mu dari bisikan-bisikan setan, dan aku berlindung kepada-Mu ya Tuhanku, agar mereka tidak mendekatiku.',
    target: 3,
    kind: 'doa',
  },
  {
    id: 'doa_husnul_khatimah',
    title: 'Doa Memohon Husnul Khatimah',
    arab: 'تَوَفَّنِيْ مُسْلِمًا وَّاَلْحِقْنِيْ بِالصّٰلِحِيْنَ',
    latin: 'Tawaffanī muslimaw wa alḥiqnī biṣ-ṣāliḥīn(a)',
    arti: 'Wafatkanlah aku dalam keadaan muslim dan gabungkanlah aku dengan orang-orang yang shalih.',
    target: 3,
    kind: 'doa',
  },
];

export const DZIKIR_PRESETS: DzikirItem[] = [
  ...TASBIH_PRESETS.slice(1).map((item) => ({ ...item, kind: 'dzikir' as const })),
  {
    id: 'dzikir_hasbunallah',
    title: 'Hasbunallah wa Ni’mal Wakil',
    arab: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ',
    latin: 'Hasbunallahu wa ni’mal wakil',
    arti: 'Cukuplah Allah menjadi penolong kami dan Allah adalah sebaik-baik pelindung.',
    target: 33,
    kind: 'dzikir',
  },
  {
    id: 'dzikir_hauqalah',
    title: 'Hauqalah',
    arab: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    latin: 'La haula wa la quwwata illa billah',
    arti: 'Tiada daya dan upaya melainkan dengan kekuatan Allah.',
    target: 33,
    kind: 'dzikir',
  },
  {
    id: 'dzikir_yunus',
    title: 'Tasbih Nabi Yunus',
    arab: 'لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',
    latin: 'La ilaha illa anta subhanaka inni kuntu minazh-zhalimin',
    arti: 'Tiada Tuhan selain Engkau, Maha Suci Engkau, sungguh aku termasuk orang-orang yang zalim.',
    target: 40,
    kind: 'dzikir',
  },
  {
    id: 'dzikir_subhanallah_wabihamdihi',
    title: 'Subhanallah wa Bihamdihi',
    arab: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ',
    latin: 'Subhanallahi wa bihamdihi subhanallahil ‘azhim',
    arti: 'Maha Suci Allah dengan segala puji-Nya, Maha Suci Allah Yang Maha Agung.',
    target: 100,
    kind: 'dzikir',
  },
];

export const AL_FATIHAH_FALLBACK: SurahDetail = {
  nomor: 1,
  nama: 'الفاتحة',
  namaLatin: 'Al-Fatihah',
  jumlahAyat: 7,
  tempatTurun: 'Mekah',
  arti: 'Pembukaan',
  ayat: [
    {
      nomorAyat: 1,
      teksArab: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ',
      teksLatin: 'Bismillāhir-raḥmānir-raḥīm(i).',
      teksIndonesia: 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.',
    },
    {
      nomorAyat: 2,
      teksArab: 'اَلْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَۙ',
      teksLatin: 'Al-ḥamdu lillāhi rabbil-‘ālamīn(a).',
      teksIndonesia: 'Segala puji bagi Allah, Tuhan seluruh alam,',
    },
    {
      nomorAyat: 3,
      teksArab: 'الرَّحْمٰنِ الرَّحِيْمِۙ',
      teksLatin: 'Ar-raḥmānir-raḥīm(i).',
      teksIndonesia: 'Yang Maha Pengasih, Maha Penyayang,',
    },
    {
      nomorAyat: 4,
      teksArab: 'مٰلِكِ يَوْمِ الدِّيْنِۗ',
      teksLatin: 'Māliki yaumid-dīn(i).',
      teksIndonesia: 'Pemilik hari pembalasan.',
    },
    {
      nomorAyat: 5,
      teksArab: 'اِيَّاكَ نَعْبُدُ وَاِيَّاكَ نَسْتَعِيْنُۗ',
      teksLatin: 'Iyyāka na‘budu wa iyyāka nasta‘īn(u).',
      teksIndonesia:
        'Hanya kepada Engkaulah kami menyembah dan hanya kepada Engkaulah kami mohon pertolongan.',
    },
    {
      nomorAyat: 6,
      teksArab: 'اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيْمَۙ',
      teksLatin: 'Ihdinaṣ-ṣirāṭal-mustaqīm(a).',
      teksIndonesia: 'Tunjukilah kami jalan yang lurus,',
    },
    {
      nomorAyat: 7,
      teksArab: 'صِرَاطَ الَّذِيْنَ اَنْعَمْتَ عَلَيْهِمْ ەۙ غَيْرِ الْمَغْضُوْبِ عَلَيْهِمْ وَلَا الضَّاۤلِّيْنَ ࣖ',
      teksLatin: 'Ṣirāṭal-lażīna an‘amta ‘alaihim, gairil-magḍūbi ‘alaihim wa laḍ-ḍāllīn(a).',
      teksIndonesia:
        '(yaitu) jalan orang-orang yang telah Engkau beri nikmat kepadanya; bukan (jalan) mereka yang dimurkai, dan bukan (pula jalan) mereka yang sesat.',
    },
  ],
};

const RUQYAH_BASE: Record<Exclude<RuqyahCategoryKey, 'semua'>, RuqyahCategory> = {
  anxiety_gerd: {
    title: 'Anxiety, GERD & Psikosomatis',
    shortLabel: 'Anxiety & GERD',
    desc: 'Untuk rasa cemas berlebih (anxiety), dada berdebar, asam lambung naik (GERD) akibat stres, dan kelapangan dada. Diawali Basmalah & Al-Fatihah.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah, Pembuka & Asy-Syifa', surah: 1, start: 1, end: 7 },
      { label: 'Al-Insyirah (1–8) · Kelapangan Dada', surah: 94, start: 1, end: 8 },
      { label: "Ar-Ra'd (28) · Ketenangan Hati", surah: 13, start: 28, end: 28 },
      { label: 'Taha (25–28) · Lapangkan Dada & Urusan', surah: 20, start: 25, end: 28 },
      { label: 'Al-Anbiya (87–88) · Doa Nabi Yunus Saat Gelisah', surah: 21, start: 87, end: 88 },
      { label: 'Yunus (57) · Penawar Penyakit di Dalam Dada', surah: 10, start: 57, end: 57 },
      { label: 'Al-Fath (4) · Penurun Ketenangan (Sakinah)', surah: 48, start: 4, end: 4 },
      { label: 'Al-Baqarah (286) · Penguat Batas Kemampuan', surah: 2, start: 286, end: 286 },
      { label: 'Al-Ikhlas (1–4) · Pemurnian Tauhid', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5) · Perlindungan', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6) · Perlindungan dari Was-was', surah: 114, start: 1, end: 6 },
    ],
  },
  tenang: {
    title: 'Pikiran Tenang & Sulit Tidur',
    shortLabel: 'Sulit Tidur',
    desc: 'Untuk overthinking, pikiran penuh sebelum tidur, gelisah di malam hari, dan mencari keteduhan jiwa (sakinah). Diawali Basmalah & Al-Fatihah.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Pembuka', surah: 1, start: 1, end: 7 },
      { label: 'Al-Fath (4) · Penurun Ketenangan (Sakinah)', surah: 48, start: 4, end: 4 },
      { label: 'At-Taubah (40) · Jangan Bersedih, Allah Bersama Kita', surah: 9, start: 40, end: 40 },
      { label: "Ar-Ra'd (28) · Ketenangan dengan Dzikir", surah: 13, start: 28, end: 28 },
      { label: 'Ayat Kursi (Al-Baqarah 255–257) · Penjagaan Malam', surah: 2, start: 255, end: 257 },
      { label: 'Al-Baqarah (285–286) · Penutup Malam', surah: 2, start: 285, end: 286 },
      { label: 'Ad-Duha (1–11) · Penguat Harapan & Jiwa', surah: 93, start: 1, end: 11 },
      { label: 'Al-Insyirah (1–8) · Kelapangan Hati', surah: 94, start: 1, end: 8 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5)', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6)', surah: 114, start: 1, end: 6 },
    ],
  },
  fisik: {
    title: 'Penyakit Fisik Umum (Ayat Syifa)',
    shortLabel: 'Ayat Syifa',
    desc: 'Ikhtiar batin kesembuhan sakit fisik, kelelahan tubuh, demam, dan nyeri. Dianjurkan meletakkan tangan kanan di bagian tubuh yang terasa sakit.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Induk Penyembuhan', surah: 1, start: 1, end: 7 },
      { label: 'At-Taubah (14) · Syifa bagi Hati', surah: 9, start: 14, end: 14 },
      { label: 'Yunus (57) · Penawar Penyakit di Dada', surah: 10, start: 57, end: 57 },
      { label: 'An-Nahl (69) · Syifa bagi Manusia', surah: 16, start: 69, end: 69 },
      { label: "Al-Isra (82) · Al-Qur'an Sebagai Obat & Rahmat", surah: 17, start: 82, end: 82 },
      { label: "Asy-Syu'ara (80) · Allah Yang Menyembuhkan", surah: 26, start: 80, end: 80 },
      { label: 'Fussilat (44) · Petunjuk & Penyembuh', surah: 41, start: 44, end: 44 },
      { label: 'Al-Baqarah (163–164) · Keagungan Penciptaan', surah: 2, start: 163, end: 164 },
      { label: 'Al-Hasyr (21–24) · Asmaul Husna', surah: 59, start: 21, end: 24 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5)', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6)', surah: 114, start: 1, end: 6 },
    ],
  },
  ain: {
    title: "Gangguan 'Ain, Hasad & Dengki",
    shortLabel: "'Ain & Hasad",
    desc: "Untuk perlindungan dari pandangan iri/dengki ('ain), rasa lemas tanpa sebab jelas, dan kegelisahan mendadak. Diawali Basmalah & Al-Fatihah.",
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Pembuka', surah: 1, start: 1, end: 7 },
      { label: 'Al-Baqarah (255) · Ayat Kursi', surah: 2, start: 255, end: 255 },
      { label: 'Al-Qalam (51–52) · Tolak Pandangan Hasad', surah: 68, start: 51, end: 52 },
      { label: 'An-Nisa (54) · Dengki Atas Karunia Allah', surah: 4, start: 54, end: 54 },
      { label: 'Al-Kafirun (1–6) · Pembebasan dari Kebatilan', surah: 109, start: 1, end: 6 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5) · Perlindungan dari Hasad', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6) · Perlindungan dari Bisikan', surah: 114, start: 1, end: 6 },
    ],
  },
  perlindungan: {
    title: 'Perlindungan Diri & Rumah',
    shortLabel: 'Diri & Rumah',
    desc: 'Menjaga suasana rumah tetap tenang, nyaman, dan terlindungi dari gangguan lahir maupun batin. Diawali Basmalah & Al-Fatihah.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Pembuka', surah: 1, start: 1, end: 7 },
      { label: 'Al-Baqarah (1–5) · Cahaya Petunjuk', surah: 2, start: 1, end: 5 },
      { label: 'Al-Baqarah (163–164) · Ketauhidan', surah: 2, start: 163, end: 164 },
      { label: 'Ayat Kursi (Al-Baqarah 255–257)', surah: 2, start: 255, end: 257 },
      { label: 'Al-Baqarah (285–286)', surah: 2, start: 285, end: 286 },
      { label: "Ali 'Imran (18–19) · Persaksian Tauhid", surah: 3, start: 18, end: 19 },
      { label: "Al-A'raf (54–56) · Pencipta Langit & Bumi", surah: 7, start: 54, end: 56 },
      { label: "Al-Mu'minun (115–118) · Penutup Doa Perlindungan", surah: 23, start: 115, end: 118 },
      { label: 'Al-Hasyr (21–24) · Keagungan Firman Allah', surah: 59, start: 21, end: 24 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5)', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6)', surah: 114, start: 1, end: 6 },
    ],
  },
  sihir_jin: {
    title: 'Tolak Sihir & Gangguan Jin',
    shortLabel: 'Sihir & Jin',
    desc: 'Ikhtiar membentengi diri dari gangguan sihir, was-was berat, dan gangguan makhluk halus. Diawali Basmalah & Al-Fatihah.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Pembuka', surah: 1, start: 1, end: 7 },
      { label: 'Al-Baqarah (1–5) · Pembuka Al-Baqarah', surah: 2, start: 1, end: 5 },
      { label: 'Al-Baqarah (102) · Batalnya Tipu Daya Sihir', surah: 2, start: 102, end: 102 },
      { label: 'Ayat Kursi (Al-Baqarah 255)', surah: 2, start: 255, end: 255 },
      { label: "Al-A'raf (117–122) · Ayat Pembatal Sihir", surah: 7, start: 117, end: 122 },
      { label: 'Yunus (81–82) · Allah Membatalkan Sihir', surah: 10, start: 81, end: 82 },
      { label: 'Taha (69) · Tidak Beruntung Penyihir', surah: 20, start: 69, end: 69 },
      { label: "Al-Mu'minun (97–98) · Berlindung dari Bisikan Setan", surah: 23, start: 97, end: 98 },
      { label: 'As-Saffat (1–10) · Penjaga Langit', surah: 37, start: 1, end: 10 },
      { label: "Al-Ahqaf (29–32) · Jin Mendengar Al-Qur'an", surah: 46, start: 29, end: 32 },
      { label: 'Ar-Rahman (33–36) · Ketidakberdayaan Jin & Manusia', surah: 55, start: 33, end: 36 },
      { label: 'Al-Hasyr (21–24) · Keagungan Firman Allah', surah: 59, start: 21, end: 24 },
      { label: 'Al-Jinn (1–9) · Pengakuan Bangsa Jin', surah: 72, start: 1, end: 9 },
      { label: 'Al-Kafirun (1–6)', surah: 109, start: 1, end: 6 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5)', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6)', surah: 114, start: 1, end: 6 },
    ],
  },
  rezeki_usaha: {
    title: 'Kelancaran Rezeki & Usaha',
    shortLabel: 'Rezeki & Usaha',
    desc: 'Menenangkan hati saat menghadapi ujian ekonomi, melapangkan jalan ikhtiar, dan mengundang keberkahan rezeki yang halal.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Pembuka Kebaikan', surah: 1, start: 1, end: 7 },
      { label: "Ali 'Imran (26–27) · Pemilik Kerajaan & Rezeki", surah: 3, start: 26, end: 27 },
      { label: 'At-Talaq (2–3) · Jalan Keluar & Rezeki Tak Terduga', surah: 65, start: 2, end: 3 },
      { label: 'Al-Insyirah (1–8) · Kemudahan Bersama Kesulitan', surah: 94, start: 1, end: 8 },
      { label: 'Al-Quraish (1–4) · Kecukupan & Rasa Aman', surah: 106, start: 1, end: 4 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5)', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6)', surah: 114, start: 1, end: 6 },
    ],
  },
  anak_keluarga: {
    title: 'Ketenangan Anak & Keluarga',
    shortLabel: 'Anak & Keluarga',
    desc: 'Menenangkan anak yang rewel/gelisah di malam hari, memohon perlindungan keluarga, dan menghadirkan suasana rumah yang penuh sakinah.',
    tracks: [
      { label: 'Al-Fatihah (1–7) · Basmalah & Pembuka', surah: 1, start: 1, end: 7 },
      { label: 'Ayat Kursi (Al-Baqarah 255)', surah: 2, start: 255, end: 255 },
      { label: 'Al-Furqan (74) · Doa Keluarga Penyejuk Hati', surah: 25, start: 74, end: 74 },
      { label: 'Al-Ikhlas (1–4)', surah: 112, start: 1, end: 4 },
      { label: 'Al-Falaq (1–5)', surah: 113, start: 1, end: 5 },
      { label: 'An-Nas (1–6)', surah: 114, start: 1, end: 6 },
    ],
  },
};

function buildAllRuqyahTracks(): RuqyahTrack[] {
  const seen = new Set<string>();
  const allTracks: RuqyahTrack[] = [];
  const order: Exclude<RuqyahCategoryKey, 'semua'>[] = [
    'anxiety_gerd',
    'tenang',
    'fisik',
    'ain',
    'perlindungan',
    'sihir_jin',
    'rezeki_usaha',
    'anak_keluarga',
  ];
  for (const key of order) {
    for (const tr of RUQYAH_BASE[key].tracks) {
      const uid = `${tr.surah}:${tr.start}:${tr.end}`;
      if (!seen.has(uid)) {
        seen.add(uid);
        allTracks.push({ ...tr });
      }
    }
  }
  return allTracks;
}

export const RUQYAH_CATALOG: Record<RuqyahCategoryKey, RuqyahCategory> = {
  semua: {
    title: 'Semua Bacaan Ruqyah Lengkap',
    shortLabel: 'Semua Bacaan',
    desc: "Seluruh rangkaian ayat Ruqyah Syar'iyyah dari semua kategori digabung berurutan tanpa duplikat. Mendukung putar di latar belakang.",
    tracks: buildAllRuqyahTracks(),
  },
  ...RUQYAH_BASE,
};

export const RUQYAH_CATEGORY_ORDER: RuqyahCategoryKey[] = [
  'semua',
  'anxiety_gerd',
  'tenang',
  'fisik',
  'ain',
  'perlindungan',
  'sihir_jin',
  'rezeki_usaha',
  'anak_keluarga',
];

export const RQ_SILENT_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export const CHAT_AUTO_DELETE_OPTIONS = [
  { value: 'off' as const, label: 'Nonaktif' },
  { value: '24h' as const, label: '24 Jam' },
  { value: '3d' as const, label: '3 Hari' },
  { value: '7d' as const, label: '7 Hari' },
  { value: '14d' as const, label: '14 Hari' },
  { value: '30d' as const, label: '1 Bulan (30 Hari)' },
];

export const DEFAULT_COMMUNITY_CONFIG = {
  commentsEnabled: true,
  dmEnabled: true,
  allowUsernameChange: true,
  usernameChangeLimit: 2,
  usernameChangePeriod: 'month' as 'day' | 'month' | 'year',
  chatAutoDelete: 'off' as 'off' | '24h' | '3d' | '7d' | '14d' | '30d',
  commentsInitialCount: 5,
  repliesInitialCount: 2,
  commentsLoadMoreStep: 5,
};

export const DEFAULT_PUBLISHER_CONFIG = {
  siteName: 'Lentera Ayat',
  siteUrl: 'https://lentera-ayat.vercel.app',
  contactEmail: '',
  contactNote: 'Kami berupaya membalas pesan yang masuk dalam waktu 1–3 hari kerja.',
  footerText:
    "© 2026 LenteraAyat • Mushaf Al-Qur'an Digital & Edukasi Ibadah Berbahasa Indonesia",
  supportBannerTitle: 'Gratis Tanpa Biaya Langganan',
  supportBannerBody:
    'Seluruh fitur utama LenteraAyat dapat diakses gratis tanpa biaya langganan. Jika Anda ingin mendukung operasional server dan pengembangan konten edukasi, silakan kunjungi menu Support.',
  showGuidesSection: true,
  showPolicyFooter: true,
  aboutTitle: 'Tentang Lentera Ayat',
  aboutBody: `Lentera Ayat adalah aplikasi web edukasi Islam dan Mushaf Al-Qur'an digital berbahasa Indonesia yang dibangun agar setiap Muslim dapat membaca Al-Qur'an, memahami kaidah tajwid, menjaga dzikir harian, dan mempelajari sejarah para Nabi serta Sahabat dengan antarmuka yang tenang, cepat, dan mudah digunakan di berbagai perangkat.

Visi & Misi Kami
• Menyediakan akses gratis ke Mushaf Al-Qur'an 30 Juz lengkap dengan teks Arab Utsmani, transliterasi Latin, terjemahan bahasa Indonesia, dan tafsir ringkas.
• Membantu pembelajar pemula maupun menengah mengenali hukum bacaan Tajwid secara visual dan mengikuti irama bacaan Tartil dari qari pilihan.
• Menghadirkan pendamping ibadah harian yang praktis: jadwal sholat kota di Indonesia, arah kiblat, kumpulan doa dan dzikir, tasbih digital, serta panduan ibadah.
• Membangun komunitas belajar yang santun dan aman untuk saling berbagi doa, dzikir, dan ayat Al-Qur'an yang bermanfaat.

Sumber Referensi & Akurasi Konten
• Teks & Terjemahan Al-Qur'an: API publik eQuran.id yang merujuk pada terjemahan dan tafsir resmi berbahasa Indonesia.
• Sinkronisasi Audio & Tartil Per Kata: Layanan audio Quran.com dan qari internasional bersanad.
• Jadwal Sholat & Arah Kiblat: Perhitungan astronomis melalui layanan AlAdhan API serta rumus geodesi koordinat Ka'bah di Makkah.
• Doa, Dzikir & Kisah Teladan: Disusun berdasarkan literatur Al-Qur'an, hadits sahih, dan sirah nabawiyah.

Komitmen Kualitas & Iklan yang Bertanggung Jawab
Lentera Ayat dapat diakses secara gratis oleh seluruh pengguna. Untuk mendukung biaya operasional server dan pengembangan konten edukasi berkelanjutan, kami dapat menampilkan iklan secara wajar hanya pada halaman yang berisi konten edukatif dan tidak mengganggu kekhusyukan membaca.`,
  privacyTitle: 'Kebijakan Privasi',
  privacyBody: `Privasi pengunjung merupakan prioritas utama bagi Lentera Ayat. Dokumen ini menjelaskan jenis informasi yang kami kumpulkan, bagaimana informasi tersebut digunakan, serta pilihan privasi Anda saat mengakses layanan kami.

1. Informasi yang Kami Kumpulkan
• Tanpa Login: Sebagian besar fitur dapat digunakan tanpa membuat akun. Preferensi bacaan (tema, ukuran huruf, penanda ayat, pilihan kota) disimpan secara lokal di perangkat Anda melalui localStorage.
• Dengan Login Google (Opsional): Jika Anda masuk menggunakan akun Google untuk sinkronisasi cloud dan fitur komunitas, kami menerima nama, alamat email, serta foto profil dasar dari Google.
• Data Komunitas: Doa/dzikir kustom yang Anda bagikan, komentar, tanda suka, permintaan pertemanan, dan kiriman profil disimpan di database layanan untuk mendukung interaksi antar pengguna.

2. Penggunaan Cookie & Google AdSense
• Vendor pihak ketiga, termasuk Google, menggunakan cookie untuk menayangkan iklan berdasarkan kunjungan Anda sebelumnya ke situs ini maupun situs lain di internet.
• Anda dapat menonaktifkan iklan yang dipersonalisasi kapan saja melalui Pengaturan Iklan Google (adssettings.google.com) atau situs www.aboutads.info.
• Iklan tidak ditampilkan pada halaman privat seperti kotak masuk pesan pribadi, pengaturan akun, atau panel pengelola.

3. Keamanan & Penghapusan Data
Kami menerapkan komunikasi terenkripsi (HTTPS) dan autentikasi sesi aman untuk melindungi data akun Anda. Anda dapat menghapus foto profil, kiriman profil, komentar, maupun meminta penghapusan akun melalui halaman Kontak apabila email pengelola resmi telah tersedia.

4. Persetujuan & Perubahan Kebijakan
Dengan menggunakan Lentera Ayat, Anda menyetujui Kebijakan Privasi ini. Pembaruan kebijakan dapat dilakukan sewaktu-waktu seiring pengembangan fitur dan kepatuhan regulasi.`,
  termsTitle: 'Syarat & Ketentuan serta Disclaimer',
  termsBody: `Dengan mengakses dan menggunakan situs Lentera Ayat, Anda memahami dan menyetujui syarat penggunaan berikut demi kenyamanan bersama.

1. Tujuan Edukasi & Referensi Ibadah
Seluruh materi pada Lentera Ayat disajikan sebagai sarana bantu belajar dan pengingat ibadah harian. Aplikasi ini tidak menggantikan bimbingan langsung dari guru Al-Qur'an, ustadz, atau ulama terpercaya, terutama untuk penguasaan makharijul huruf, fiqih lanjutan, dan hukum ibadah khusus.

2. Pedoman Komunitas & Konten Pengguna
• Dilarang mengunggah spam, promosi komersial tanpa izin, atau tautan berbahaya.
• Dilarang menyebarkan ujaran kebencian, pelecehan, fitnah, atau bahasa kasar.
• Dilarang mengubah atau menyebarkan teks ayat/doa yang menyesatkan atau bertentangan dengan ajaran yang sahih.
Pengelola berhak memoderasi atau menghapus konten yang melanggar pedoman komunitas serta membatasi akses bagi akun yang melakukan pelanggaran berulang.

3. Hak Kekayaan Intelektual & Ketersediaan Layanan
Tampilan, struktur kode, dan artikel panduan original Lentera Ayat dilindungi hak cipta. Teks Al-Qur'an, terjemahan, audio murottal, dan jadwal sholat bersumber dari penyedia API publik tepercaya. Kami tidak bertanggung jawab atas gangguan sementara akibat pemeliharaan server, koneksi internet pengguna, atau layanan API pihak ketiga.`,
  tajwidTitle: 'Panduan Lengkap Ilmu Tajwid Dasar untuk Pemula',
  tajwidBody: `Secara bahasa, tajwid berarti memperindah atau memperbaiki. Secara istilah, ilmu tajwid adalah ilmu yang mempelajari cara melafalkan setiap huruf hijaiyah dari tempat keluarnya (makhraj) beserta sifat-sifat aslinya sehingga bacaan Al-Qur'an terdengar tertib, indah, dan sesuai tuntunan.

1. Hukum Nun Sukun (نْ) dan Tanwin (ـً ـٍ ـٌ)
• Izhar Halqi: Bertemu huruf tenggorokan (ء ه ع ح غ خ), dibaca jelas tanpa dengung tambahan. Contoh: مِنْ خَوْفٍ.
• Idgham Bighunnah: Bertemu huruf ي ن م و dalam dua kata terpisah, dilebur disertai dengung 2 harakat. Contoh: مِنْ يَقُولُ.
• Idgham Bilaghunnah: Bertemu huruf ل atau ر, dilebur tanpa dengung. Contoh: مِنْ رَبِّهِمْ.
• Iqlab: Bertemu huruf ب, bunyi nun diganti mim samar disertai dengung 2 harakat. Contoh: مِنْ بَعْدِ.
• Ikhfa Haqiqi: Bertemu 15 huruf ikhfa, disamarkan di antara izhar dan idgham disertai dengung 2 harakat. Contoh: مِنْ شَرِّ.

2. Hukum Ghunnah (Dengung)
Huruf nun bertasydid (نّ) dan mim bertasydid (مّ) wajib dibaca berdengung selama kurang lebih 2 harakat. Contoh: إِنَّ dan ثُمَّ.

3. Hukum Mim Sukun (مْ)
• Ikhfa Syafawi: Bertemu ب, dibaca samar dengan dengung.
• Idgham Mimi: Bertemu م, dilebur menjadi satu mim bertasydid disertai dengung.
• Izhar Syafawi: Bertemu 26 huruf lainnya, dibaca jelas.

4. Hukum Qalqalah (Pantulan)
Lima huruf qalqalah: ب ج د ط ق. Saat sukun di tengah kata disebut Qalqalah Sughra (pantulan ringan), dan saat waqaf di akhir kata disebut Qalqalah Kubra (pantulan kuat).

5. Hukum Mad (Bacaan Panjang)
• Mad Thabi'i (Asli): 2 harakat.
• Mad Wajib Muttashil & Mad Jaiz Munfashil: 4–5 harakat.
• Mad Aridh Lissukun: 2, 4, atau 6 harakat secara konsisten saat waqaf.
• Mad Lazim: 6 harakat.

Mulailah berlatih satu halaman per hari dengan fitur penanda warna Tajwid dan audio Tartil di Lentera Ayat, lalu sempatkan talaqqi kepada guru Al-Qur'an.`,
  sholatTitle: 'Panduan Sholat Fardhu, Wudhu & Dzikir Sesudah Sholat',
  sholatBody: `Sholat lima waktu merupakan tiang agama dan ibadah wajib utama. Memahami urutan wudhu, waktu sholat, rukun sholat, dan dzikir setelah salam membantu menjaga kekhusyukan ibadah harian.

1. Urutan Wudhu yang Benar
• Niat wudhu di dalam hati dan membaca bismillah.
• Membasuh telapak tangan hingga pergelangan 3 kali.
• Berkumur dan membersihkan lubang hidung (istinsyaq) 3 kali.
• Membasuh seluruh wajah 3 kali.
• Membasuh kedua tangan hingga siku 3 kali (dahulukan kanan).
• Mengusap sebagian atau seluruh kepala lalu kedua telinga.
• Membasuh kedua kaki hingga mata kaki 3 kali secara menyeluruh.
• Membaca doa setelah wudhu dengan tenang dan tertib.

2. Waktu & Jumlah Rakaat Sholat Fardhu
• Subuh: 2 rakaat (fajar shadiq hingga terbit matahari).
• Dzuhur: 4 rakaat (matahari tergelincir hingga Ashar).
• Ashar: 4 rakaat (hingga matahari terbenam).
• Maghrib: 3 rakaat (matahari terbenam hingga hilangnya mega merah).
• Isya: 4 rakaat (hilangnya mega merah hingga terbit fajar).

3. Ringkasan Rukun Sholat
Niat, berdiri bagi yang mampu, takbiratul ihram, membaca Surah Al-Fatihah di tiap rakaat, ruku', i'tidal, sujud dua kali, duduk di antara dua sujud, duduk tasyahud akhir beserta shalawat atas Nabi SAW, dan mengucapkan salam ke kanan dan kiri dengan tertib serta thuma'ninah.

4. Dzikir Singkat Sesudah Sholat
• Astaghfirullāhal-'azhīm (3 kali).
• Subhānallāh (33x), Alhamdulillāh (33x), dan Allāhu Akbar (33x).
• Dilanjutkan kalimat tauhid dan Ayat Kursi (QS. Al-Baqarah: 255).`,
  updatedAt: '',
};

export const DEFAULT_QR_CONFIG = {
  enabled: true,
  apiBaseUrl: 'https://gariskode.my.id/api/qr',
  showLogo: true,
  logoUrl: '',
  logoPreset: '',
  logoSize: '18',
  logoShape: 'rounded' as 'rounded' | 'circle' | 'square',
  size: 480,
  fg: '06211F',
  bg: 'FFFFFF',
  ecc: 'H' as 'L' | 'M' | 'Q' | 'H',
  hasApiKey: false,
  apiKeyPreview: '',
};



