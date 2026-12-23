export interface CityOption {
  id: string;
  name: string;
  province: string;
  lat: number;
  lng: number;
}

export const INDONESIAN_CITIES: CityOption[] = [
  { id: 'jakarta', name: 'Jakarta', province: 'DKI Jakarta', lat: -6.2088, lng: 106.8456 },
  { id: 'pontianak', name: 'Pontianak', province: 'Kalimantan Barat', lat: -0.0263, lng: 109.3425 },
  { id: 'singkawang', name: 'Singkawang', province: 'Kalimantan Barat', lat: 0.9092, lng: 108.9846 },
  { id: 'sambas', name: 'Sambas', province: 'Kalimantan Barat', lat: 1.3625, lng: 109.3025 },
  { id: 'bandung', name: 'Bandung', province: 'Jawa Barat', lat: -6.9175, lng: 107.6191 },
  { id: 'surabaya', name: 'Surabaya', province: 'Jawa Timur', lat: -7.2575, lng: 112.7521 },
  { id: 'yogyakarta', name: 'Yogyakarta', province: 'DI Yogyakarta', lat: -7.7956, lng: 110.3695 },
  { id: 'semarang', name: 'Semarang', province: 'Jawa Tengah', lat: -6.9667, lng: 110.4167 },
  { id: 'medan', name: 'Medan', province: 'Sumatera Utara', lat: 3.5952, lng: 98.6722 },
  { id: 'makassar', name: 'Makassar', province: 'Sulawesi Selatan', lat: -5.1477, lng: 119.4327 },
  { id: 'palembang', name: 'Palembang', province: 'Sumatera Selatan', lat: -2.9761, lng: 104.7754 },
  { id: 'balikpapan', name: 'Balikpapan', province: 'Kalimantan Timur', lat: -1.2379, lng: 116.8529 },
];

export const PRAYER_METHODS = [
  { id: 20, label: 'Kemenag RI' },
  { id: 11, label: 'NU (Nahdlatul Ulama)' },
  { id: 3, label: 'Muhammadiyah' },
] as const;

export function calculateQiblaBearing(lat: number, lng: number): number {
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLng = (39.826206 * Math.PI) / 180;
  const userLat = (lat * Math.PI) / 180;
  const userLng = (lng * Math.PI) / 180;
  const dLng = kaabaLng - userLng;
  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  let bearing = (Math.atan2(y, x) * 180) / Math.PI;
  if (bearing < 0) bearing += 360;
  return Math.round(bearing);
}

export function calculateDistanceToKaabaKm(lat: number, lng: number): number {
  const R = 6371;
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLng = (39.826206 * Math.PI) / 180;
  const userLat = (lat * Math.PI) / 180;
  const userLng = (lng * Math.PI) / 180;
  const dLat = kaabaLat - userLat;
  const dLng = kaabaLng - userLng;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(userLat) * Math.cos(kaabaLat) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export interface HijaiyahLetter {
  letter: string;
  name: string;
  latin: string;
  makhraj: string;
  fathah: string;
  kasrah: string;
  dhammah: string;
}

export const HIJAIYAH_LETTERS: HijaiyahLetter[] = [
  { letter: 'ا', name: 'Alif', latin: 'a', makhraj: 'Rongga mulut (Al-Jauf)', fathah: 'اَ', kasrah: 'اِ', dhammah: 'اُ' },
  { letter: 'ب', name: 'Ba', latin: 'ba', makhraj: 'Dua bibir (Asy-Syafatan)', fathah: 'بَ', kasrah: 'بِ', dhammah: 'بُ' },
  { letter: 'ت', name: 'Ta', latin: 'ta', makhraj: 'Ujung lidah & pangkal gigi seri atas', fathah: 'تَ', kasrah: 'تِ', dhammah: 'تُ' },
  { letter: 'ث', name: 'Tsa', latin: 'tsa', makhraj: 'Ujung lidah & ujung gigi seri atas', fathah: 'ثَ', kasrah: 'ثِ', dhammah: 'ثُ' },
  { letter: 'ج', name: 'Jim', latin: 'ja', makhraj: 'Tengah lidah & langit-langit atas', fathah: 'جَ', kasrah: 'جِ', dhammah: 'جُ' },
  { letter: 'ح', name: 'Ha', latin: 'ha', makhraj: 'Tengah tenggorokan', fathah: 'حَ', kasrah: 'حِ', dhammah: 'حُ' },
  { letter: 'خ', name: 'Kha', latin: 'kha', makhraj: 'Atas tenggorokan', fathah: 'خَ', kasrah: 'خِ', dhammah: 'خُ' },
  { letter: 'د', name: 'Dal', latin: 'da', makhraj: 'Ujung lidah & pangkal gigi seri atas', fathah: 'دَ', kasrah: 'دِ', dhammah: 'دُ' },
  { letter: 'ذ', name: 'Dzal', latin: 'dza', makhraj: 'Ujung lidah & ujung gigi seri atas', fathah: 'ذَ', kasrah: 'ذِ', dhammah: 'ذُ' },
  { letter: 'ر', name: 'Ra', latin: 'ra', makhraj: 'Ujung lidah & gusi atas', fathah: 'رَ', kasrah: 'رِ', dhammah: 'رُ' },
  { letter: 'ز', name: 'Zay', latin: 'za', makhraj: 'Ujung lidah & gigi seri bawah', fathah: 'زَ', kasrah: 'زِ', dhammah: 'زُ' },
  { letter: 'س', name: 'Sin', latin: 'sa', makhraj: 'Ujung lidah & gigi seri bawah', fathah: 'سَ', kasrah: 'سِ', dhammah: 'سُ' },
  { letter: 'ش', name: 'Syin', latin: 'sya', makhraj: 'Tengah lidah & langit-langit', fathah: 'شَ', kasrah: 'شِ', dhammah: 'شُ' },
  { letter: 'ص', name: 'Shad', latin: 'sha', makhraj: 'Ujung lidah & gigi seri bawah (tebal)', fathah: 'صَ', kasrah: 'صِ', dhammah: 'صُ' },
  { letter: 'ض', name: 'Dhad', latin: 'dha', makhraj: 'Tepi lidah & geraham atas', fathah: 'ضَ', kasrah: 'ضِ', dhammah: 'ضُ' },
  { letter: 'ط', name: 'Tha', latin: 'tha', makhraj: 'Ujung lidah & pangkal gigi seri atas (tebal)', fathah: 'طَ', kasrah: 'طِ', dhammah: 'طُ' },
  { letter: 'ظ', name: 'Zha', latin: 'zha', makhraj: 'Ujung lidah & ujung gigi seri atas (tebal)', fathah: 'ظَ', kasrah: 'ظِ', dhammah: 'ظُ' },
  { letter: 'ع', name: 'Ain', latin: "'a", makhraj: 'Tengah tenggorokan', fathah: 'عَ', kasrah: 'عِ', dhammah: 'عُ' },
  { letter: 'غ', name: 'Ghain', latin: 'gha', makhraj: 'Atas tenggorokan', fathah: 'غَ', kasrah: 'غِ', dhammah: 'غُ' },
  { letter: 'ف', name: 'Fa', latin: 'fa', makhraj: 'Bibir bawah & ujung gigi seri atas', fathah: 'فَ', kasrah: 'فِ', dhammah: 'فُ' },
  { letter: 'ق', name: 'Qaf', latin: 'qa', makhraj: 'Pangkal lidah & langit-langit lunak', fathah: 'قَ', kasrah: 'قِ', dhammah: 'قُ' },
  { letter: 'ك', name: 'Kaf', latin: 'ka', makhraj: 'Pangkal lidah dekat makhraj Qaf', fathah: 'كَ', kasrah: 'كِ', dhammah: 'كُ' },
  { letter: 'ل', name: 'Lam', latin: 'la', makhraj: 'Tepi lidah depan & gusi atas', fathah: 'لَ', kasrah: 'لِ', dhammah: 'لُ' },
  { letter: 'م', name: 'Mim', latin: 'ma', makhraj: 'Dua bibir (dengan dengung)', fathah: 'مَ', kasrah: 'مِ', dhammah: 'مُ' },
  { letter: 'ن', name: 'Nun', latin: 'na', makhraj: 'Ujung lidah & gusi atas (dengan dengung)', fathah: 'نَ', kasrah: 'نِ', dhammah: 'نُ' },
  { letter: 'و', name: 'Waw', latin: 'wa', makhraj: 'Dua bibir membulat', fathah: 'وَ', kasrah: 'وِ', dhammah: 'وُ' },
  { letter: 'ه', name: 'Ha', latin: 'ha', makhraj: 'Pangkal tenggorokan', fathah: 'هَ', kasrah: 'هِ', dhammah: 'هُ' },
  { letter: 'ء', name: 'Hamzah', latin: "'a", makhraj: 'Pangkal tenggorokan (putus tegas)', fathah: 'أَ', kasrah: 'إِ', dhammah: 'أُ' },
  { letter: 'ي', name: 'Ya', latin: 'ya', makhraj: 'Tengah lidah & langit-langit', fathah: 'يَ', kasrah: 'يِ', dhammah: 'يُ' },
];

export interface IqraVolume {
  jilid: number;
  title: string;
  focus: string;
  examples: Array<{ arab: string; latin: string }>;
}

export const IQRA_VOLUMES: IqraVolume[] = [
  {
    jilid: 1,
    title: 'Iqra Jilid 1',
    focus: 'Pengenalan huruf tunggal berharakat fathah dibaca pendek & tegas.',
    examples: [
      { arab: 'بَ تَ ثَ', latin: 'ba - ta - tsa' },
      { arab: 'جَ حَ خَ', latin: 'ja - ha - kha' },
      { arab: 'دَ ذَ رَ زَ', latin: 'da - dza - ra - za' },
      { arab: 'سَ شَ صَ ضَ', latin: 'sa - sya - sha - dha' },
    ],
  },
  {
    jilid: 2,
    title: 'Iqra Jilid 2',
    focus: 'Huruf bersambung dan pengenalan bacaan panjang (mad) dua harakat.',
    examples: [
      { arab: 'بَتَ — بَاتَ', latin: 'ba-ta — baa-ta' },
      { arab: 'سَمَ — سَمَا', latin: 'sa-ma — sa-maa' },
      { arab: 'قَالَ', latin: 'qaa-la' },
      { arab: 'كَتَبَ', latin: 'ka-ta-ba' },
    ],
  },
  {
    jilid: 3,
    title: 'Iqra Jilid 3',
    focus: 'Latihan harakat kasrah (i), dhammah (u), dan mad ya/waw.',
    examples: [
      { arab: 'بِتُ — سَمِعَ', latin: 'bi-tu — sa-mi-‘a' },
      { arab: 'قِيْلَ — يَقُوْلُ', latin: 'qii-la — ya-quu-lu' },
      { arab: 'شُكِرَ', latin: 'syu-ki-ra' },
      { arab: 'كَرِيْمُ', latin: 'ka-rii-mu' },
    ],
  },
  {
    jilid: 4,
    title: 'Iqra Jilid 4',
    focus: 'Tanwin (an, in, un), ya/waw sukun, serta qalqalah dasar.',
    examples: [
      { arab: 'بًا بٍِ بٌ', latin: 'ban - bin - bun' },
      { arab: 'قَولٌ — بَيْتٌ', latin: 'qau-lun — bai-tun' },
      { arab: 'اَحَدٌ', latin: 'a-ha-dun' },
      { arab: 'خَلَقْ', latin: 'kha-laq (memantul)' },
    ],
  },
  {
    jilid: 5,
    title: 'Iqra Jilid 5',
    focus: 'Cara waqaf (berhenti), alif lam, tasydid, dan bacaan dengung.',
    examples: [
      { arab: 'اِنَّ — اَنَّ', latin: 'inna — anna (dengung)' },
      { arab: 'اَلْحَمْدُ', latin: 'al-ham-du' },
      { arab: 'رَبَّنَا', latin: 'rab-ba-naa' },
      { arab: 'عَلِيْمًا حَكِيْمًا', latin: '‘alii-man ha-kii-maa' },
    ],
  },
  {
    jilid: 6,
    title: 'Iqra Jilid 6',
    focus: 'Idgham, ikhfa, iqlab, mad panjang, dan tanda waqaf dalam Al-Qur\'an.',
    examples: [
      { arab: 'مِنْ بَعْدِ', latin: 'mim ba‘di (iqlab)' },
      { arab: 'مِنْ رَبِّهِمْ', latin: 'mir rabbihim (idgham bila ghunnah)' },
      { arab: 'مَنْ يَعْمَلْ', latin: 'may ya‘mal (idgham bighunnah)' },
      { arab: 'مِنْ شَرِّ', latin: 'min syarri (ikhfa)' },
    ],
  },
];

export const TAJWID_SUMMARY = [
  {
    name: 'Ghunnah',
    color: 'bg-emerald-600',
    letters: 'نّ / مّ',
    desc: 'Membaca dengan dengung di pangkal hidung selama 2 harakat saat Nun atau Mim bertasydid.',
    example: 'إِنَّا أَعْطَيْنَاكَ',
  },
  {
    name: 'Ikhfa Haqiqi',
    color: 'bg-orange-600',
    letters: '15 huruf (ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك)',
    desc: 'Menyamarkan bunyi Nun mati/tanwin disertai dengung ketika bertemu salah satu dari 15 huruf ikhfa.',
    example: 'مِنْ شَرِّ مَا خَلَقَ',
  },
  {
    name: 'Iqlab',
    color: 'bg-blue-700',
    letters: 'ب',
    desc: 'Mengubah bunyi Nun mati/tanwin menjadi bunyi Mim yang didengungkan ketika bertemu huruf Ba.',
    example: 'مِنْ بَعْدِ',
  },
  {
    name: 'Qalqalah',
    color: 'bg-red-700',
    letters: 'ق ط ب ج د (baju di toko)',
    desc: 'Memantulkan bunyi huruf saat berada dalam keadaan sukun (mati) baik di tengah maupun akhir bacaan.',
    example: 'قُلْ هُوَ اللّٰهُ أَحَدٌ',
  },
  {
    name: 'Idgham',
    color: 'bg-slate-600',
    letters: 'ي ن م و (bighunnah) · ل ر (bila ghunnah)',
    desc: 'Meleburkan Nun mati/tanwin ke huruf berikutnya, dengan dengung atau tanpa dengung.',
    example: 'مِنْ رَبِّهِمْ',
  },
  {
    name: 'Mad',
    color: 'bg-purple-700',
    letters: 'ا و ي',
    desc: 'Memanjangkan suara huruf antara 2 hingga 6 harakat sesuai jenis mad (Thabi‘i, Wajib, Jaiz, Lazim).',
    example: 'وَلَا الضَّالِّينَ',
  },
];

export interface HadithQuizItem {
  question: string;
  arabic?: string;
  options: string[];
  correctIndex: number;
  source: string;
  explanation: string;
}

export const HADITH_QUIZ: HadithQuizItem[] = [
  {
    question: 'Menurut hadits pertama dalam Arbain Nawawi, setiap amal perbuatan sangat tergantung pada...',
    arabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ',
    options: ['Jumlahnya', 'Niatnya', 'Waktunya', 'Saksinya'],
    correctIndex: 1,
    source: 'HR. Bukhari & Muslim',
    explanation: 'Rasulullah ﷺ bersabda: "Sesungguhnya setiap amal tergantung pada niatnya, dan setiap orang akan mendapat balasan sesuai niatnya."',
  },
  {
    question: 'Sebaik-baik manusia di antara kalian menurut hadits Nabi ﷺ adalah yang paling...',
    arabic: 'خَيْرُ النَّاسِ أَنْفَعُهُمْ لِلنَّاسِ',
    options: ['Banyak hartanya', 'Tinggi jabatannya', 'Bermanfaat bagi manusia lain', 'Sering bepergian'],
    correctIndex: 2,
    source: 'HR. Ahmad & Thabrani',
    explanation: 'Keutamaan seorang muslim tampak dari manfaat yang ia hadirkan bagi sesama dengan ikhlas.',
  },
  {
    question: 'Dalam hadits populer, kebersihan/kesucian adalah bagian dari...',
    arabic: 'الطُّهُورُ شَطْرُ الْإِيمَانِ',
    options: ['Adab makan', 'Iman', 'Ketenangan tidur', 'Tradisi Arab'],
    correctIndex: 1,
    source: 'HR. Muslim',
    explanation: '"At-Thuhuru syathrul iman" — Bersuci (menjaga kebersihan lahir dan batin) adalah sebagian dari iman.',
  },
  {
    question: 'Sebaik-baik kalian adalah orang yang mempelajari dan mengajarkan...',
    arabic: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    options: ['Ilmu perdagangan', 'Al-Qur\'an', 'Bahasa asing', 'Syair lama'],
    correctIndex: 1,
    source: 'HR. Bukhari',
    explanation: 'Belajar membaca, memahami, dan mengajarkan Al-Qur\'an merupakan amalan paling mulia dalam Islam.',
  },
  {
    question: 'Senyummu di hadapan saudaramu bernilai sebagai...',
    arabic: 'تَبَسُّمُكَ فِي وَجْهِ أَخِيكَ لَكَ صَدَقَةٌ',
    options: ['Sedekah', 'Kewajiban hukum', 'Ghibah', 'Sunnah muakkad saja'],
    correctIndex: 0,
    source: 'HR. Tirmidzi',
    explanation: 'Islam sangat memuliakan kelembutan dan keramahan; senyum tulus pun dicatat sebagai sedekah.',
  },
  {
    question: 'Apa tiga amalan yang pahalanya tidak terputus setelah seseorang wafat?',
    options: [
      'Harta warisan, rumah besar, kendaraan',
      'Sedekah jariyah, ilmu yang bermanfaat, dan doa anak saleh',
      'Puasa sunnah, ziarah, dan perjalanan jauh',
      'Gelar kehormatan, popularitas, dan jabatan',
    ],
    correctIndex: 1,
    source: 'HR. Muslim',
    explanation: 'Ketiga amal jariyah ini terus mengalirkan pahala bagi seorang hamba meski telah berpulang ke rahmatullah.',
  },
];

export interface GuideStep {
  title: string;
  desc: string;
  arabic?: string;
  latin?: string;
  meaning?: string;
}

export interface GuideContent {
  id: 'umroh' | 'sholat' | 'jenazah';
  title: string;
  subtitle: string;
  badge: string;
  steps: GuideStep[];
}

export const GUIDE_CONTENTS: Record<'umroh' | 'sholat' | 'jenazah', GuideContent> = {
  umroh: {
    id: 'umroh',
    title: 'Panduan Umroh',
    subtitle: 'Urutan ringkas rukun, wajib, dan doa manasik Umroh dari ihram hingga tahallul.',
    badge: 'Manasik & Thawaf',
    steps: [
      {
        title: '1. Mandi Sunnah & Memakai Kain Ihram',
        desc: 'Sebelum tiba di Miqat, disunnahkan mandi, memakai wewangian di badan (bukan di kain ihram), lalu mengenakan pakaian ihram.',
      },
      {
        title: '2. Niat Ihram di Miqat & Membaca Talbiyah',
        desc: 'Ucapkan niat umroh di Miqat lalu perbanyak bacaan Talbiyah sepanjang perjalanan menuju Masjidil Haram.',
        arabic: 'لَبَّيْكَ اللَّهُمَّ عُمْرَةً',
        latin: 'Labbaykallahumma ‘umratan',
        meaning: 'Aku memenuhi panggilan-Mu ya Allah untuk berumroh.',
      },
      {
        title: '3. Thawaf 7 Putaran Mengelilingi Ka‘bah',
        desc: 'Mulai sejajar Hajar Aswad dengan posisi Ka‘bah di sebelah kiri. Saat melintasi Rukun Yamani menuju Hajar Aswad, baca doa sapu jagat.',
        arabic: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
        latin: 'Rabbana aatina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina ‘adzaban-nar',
        meaning: 'Ya Tuhan kami, berilah kami kebaikan di dunia dan kebaikan di akhirat serta peliharalah kami dari siksa neraka.',
      },
      {
        title: '4. Sholat Sunnah di Belakang Maqam Ibrahim & Minum Zamzam',
        desc: 'Setelah 7 putaran thawaf, laksanakan sholat sunnah 2 rakaat di belakang Maqam Ibrahim lalu minum air Zamzam sambil berdoa.',
      },
      {
        title: '5. Sa‘i 7 Kali Antara Bukit Shafa dan Marwah',
        desc: 'Dimulai dari Shafa (berhenti menghadap Ka‘bah sambil berdzikir) dan berakhir di Marwah sebanyak 7 lintasan.',
      },
      {
        title: '6. Tahallul (Memotong Rambut)',
        desc: 'Laki-laki dianjurkan mencukur habis (halq) atau memendekkan rambut secara merata. Perempuan memotong ujung rambut seukuran ruas jari. Rangkaian umroh selesai.',
      },
    ],
  },
  sholat: {
    id: 'sholat',
    title: 'Panduan Sholat Lengkap',
    subtitle: 'Rukun dan bacaan pokok sholat fardhu sesuai tuntunan yang mudah diikuti.',
    badge: 'Wajib & Sunnah',
    steps: [
      {
        title: '1. Niat & Takbiratul Ihram',
        desc: 'Berdiri menghadap kiblat (bagi yang mampu), berniat dalam hati, lalu mengangkat kedua tangan sejajar bahu atau daun telinga sambil mengucapkan takbir.',
        arabic: 'اللَّهُ أَكْبَرُ',
        latin: 'Allahu Akbar',
        meaning: 'Allah Maha Besar.',
      },
      {
        title: '2. Membaca Doa Iftitah & Al-Fatihah',
        desc: 'Disunnahkan membaca doa iftitah lalu wajib membaca surat Al-Fatihah di setiap rakaat, dilanjutkan surat pendek pada rakaat pertama dan kedua.',
      },
      {
        title: '3. Ruku‘ dengan Tuma‘ninah',
        desc: 'Membungkukkan badan hingga punggung rata, tangan menggenggam lutut, dan membaca tasbih ruku‘.',
        arabic: 'سُبْحَانَ رَبِّيَ الْعَظِيمِ',
        latin: 'Subhana rabbiyal ‘azhim (3x)',
        meaning: 'Maha Suci Tuhanku Yang Maha Agung.',
      },
      {
        title: '4. I‘tidal (Bangkit dari Ruku‘)',
        desc: 'Berdiri tegak kembali sambil mengangkat tangan dan memuji Allah.',
        arabic: 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ ، رَبَّنَا وَلَكَ الْحَمْدُ',
        latin: 'Sami‘allahu liman hamidah, rabbana wa lakal hamd',
        meaning: 'Allah mendengar orang yang memuji-Nya. Ya Tuhan kami, bagi-Mu segala puji.',
      },
      {
        title: '5. Sujud & Duduk di Antara Dua Sujud',
        desc: 'Sujud dilakukan dua kali dengan tujuh anggota badan menyentuh lantai. Di antara keduanya duduk sejenak dengan tuma‘ninah.',
        arabic: 'سُبْحَانَ رَبِّيَ الْأَعْلَى',
        latin: 'Subhana rabbiyal a‘la (3x)',
        meaning: 'Maha Suci Tuhanku Yang Maha Tinggi.',
      },
      {
        title: '6. Tasyahud Akhir & Salam',
        desc: 'Membaca tahiyat, shalawat kepada Nabi Ibrahim dan Nabi Muhammad ﷺ, berdoa memohon perlindungan, lalu menoleh ke kanan dan ke kiri mengucapkan salam.',
        arabic: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
        latin: 'Assalamu ‘alaikum wa rahmatullah',
        meaning: 'Semoga keselamatan dan rahmat Allah tercurah kepada kalian.',
      },
    ],
  },
  jenazah: {
    id: 'jenazah',
    title: 'Panduan Pengurusan Jenazah',
    subtitle: 'Ringkasan fardhu kifayah dari memandikan, mengkafani, menyolatkan hingga memakamkan.',
    badge: 'Mandikan s/d Kuburkan',
    steps: [
      {
        title: '1. Memandikan Jenazah',
        desc: 'Dilakukan di tempat tertutup oleh mahram atau yang sejenis. Bersihkan najis, wudhukan jenazah, lalu siram seluruh tubuh dengan air bersih & sabun secara ganjil (3 atau 5 kali), terakhir dengan air kapur barus.',
      },
      {
        title: '2. Mengkafani Jenazah',
        desc: 'Disunnahkan menggunakan kain putih bersih dan wewangian. Untuk laki-laki 3 lembar kain kafan, sedangkan untuk perempuan 5 lembar (kain sarung, baju kurung, kerudung, dan dua lembar pembungkus).',
      },
      {
        title: '3. Menyolatkan Jenazah (4 Takbir Tanpa Ruku‘)',
        desc: 'Takbir 1: baca Al-Fatihah. Takbir 2: baca shalawat Nabi. Takbir 3: doakan jenazah. Takbir 4: berdoa ringkas lalu salam.',
        arabic: 'اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ وَعَافِهِ وَاعْفُ عَنْهُ',
        latin: 'Allahummaghfir lahu warhamhu wa ‘afihi wa‘fu ‘anhu',
        meaning: 'Ya Allah, ampunilah dia, rahmatilah dia, sejahterakanlah dia, dan maafkanlah kesalahannya. (Untuk perempuan gunakan "laha / warhamha").',
      },
      {
        title: '4. Mengantarkan & Memakamkan Jenazah',
        desc: 'Iringi jenazah dengan tenang dan penuh perenungan. Letakkan jenazah miring di atas sisi kanan menghadap kiblat di liang lahat, lalu baca bismillah ketika meletakkannya.',
        arabic: 'بِسْمِ اللَّهِ وَعَلَى مِلَّةِ رَسُولِ اللَّهِ',
        latin: 'Bismillahi wa ‘ala millati Rasulillah',
        meaning: 'Dengan nama Allah dan di atas ajaran Rasulullah.',
      },
      {
        title: '5. Mendoakan Keteguhan Setelah Pemakaman',
        desc: 'Setelah tanah ditutup rapi, dianjurkan berdiri sejenak untuk memohonkan ampunan serta keteguhan bagi almarhum/almarhumah saat ditanya di alam kubur.',
      },
    ],
  },
};
