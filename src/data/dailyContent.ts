export interface DailyPassageItem {
  id: string;
  kind: 'ayat' | 'doa';
  title: string;
  theme: string;
  surah: number;
  surahName: string;
  startAyat: number;
  endAyat: number;
  arab: string;
  latin: string;
  arti: string;
  /** Optional reflection or virtue note */
  note?: string;
  /** Optional matching preset id in DOA_PRESETS so user can open Doa detail page */
  doaPresetId?: string;
}

export function formatPassageRef(item: DailyPassageItem): string {
  if (item.endAyat > item.startAyat) {
    return `QS. ${item.surahName} (${item.surah}) : ${item.startAyat}–${item.endAyat}`;
  }
  return `QS. ${item.surahName} (${item.surah}) : ${item.startAyat}`;
}

export const DAILY_AYAT_LIST: DailyPassageItem[] = [
  {
    id: 'daily_ayat_rad_28',
    kind: 'ayat',
    title: 'Ketenangan Hati dengan Dzikir',
    theme: 'Ketenangan Hati',
    surah: 13,
    surahName: "Ar-Ra'd",
    startAyat: 28,
    endAyat: 28,
    arab: 'اَلَّذِيْنَ اٰمَنُوْا وَتَطْمَىِٕنُّ قُلُوْبُهُمْ بِذِكْرِ اللّٰهِ ۗ اَلَا بِذِكْرِ اللّٰهِ تَطْمَىِٕنُّ الْقُلُوْبُ ۗ',
    latin:
      'Allażīna āmanū wa taṭma\'innu qulūbuhum biżikrillāh(i), alā biżikrillāhi taṭma\'innul-qulūb(u).',
    arti:
      '(Yaitu) orang-orang yang beriman dan hati mereka menjadi tenteram dengan mengingat Allah. Ingatlah, hanya dengan mengingat Allah hati menjadi tenteram.',
    note: 'Saat pikiran terasa penuh, luangkan sejenak untuk berdzikir dan menyerahkan semuanya kepada Allah.',
  },
  {
    id: 'daily_ayat_insyirah_5_6',
    kind: 'ayat',
    title: 'Kemudahan Bersama Kesulitan',
    theme: 'Harapan',
    surah: 94,
    surahName: 'Al-Insyirah',
    startAyat: 5,
    endAyat: 6,
    arab: 'فَاِنَّ مَعَ الْعُسْرِ يُسْرًاۙ ۝ اِنَّ مَعَ الْعُسْرِ يُسْرًاۗ',
    latin: "Fa inna ma'al-'usri yusrā(n). Inna ma'al-'usri yusrā(n).",
    arti:
      'Maka sesungguhnya bersama kesulitan ada kemudahan. Sesungguhnya bersama kesulitan ada kemudahan.',
    note: 'Satu kesulitan tidak pernah hadir sendirian; Allah menyertakan jalan keluar dan kelapangan bersamanya.',
  },
  {
    id: 'daily_ayat_baqarah_152',
    kind: 'ayat',
    title: 'Ingatlah Allah, Dia Mengingatmu',
    theme: 'Syukur & Dzikir',
    surah: 2,
    surahName: 'Al-Baqarah',
    startAyat: 152,
    endAyat: 152,
    arab: 'فَاذْكُرُوْنِيْٓ اَذْكُرْكُمْ وَاشْكُرُوْا لِيْ وَلَا تَكْفُرُوْنِ ࣖ',
    latin: 'Fażkurūnī ażkurkum wasykurū lī wa lā takfurūn(i).',
    arti:
      'Maka ingatlah kepada-Ku, Aku pun akan ingat kepadamu. Bersyukurlah kepada-Ku, dan janganlah kamu ingkar kepada-Ku.',
    note: 'Hati yang senantiasa bersyukur akan melihat keberkahan dalam hal-hal sederhana hari ini.',
  },
  {
    id: 'daily_ayat_baqarah_153',
    kind: 'ayat',
    title: 'Sabar dan Sholat Sebagai Penolong',
    theme: 'Kesabaran',
    surah: 2,
    surahName: 'Al-Baqarah',
    startAyat: 153,
    endAyat: 153,
    arab: 'يٰٓاَيُّهَا الَّذِيْنَ اٰمَنُوا اسْتَعِيْنُوْا بِالصَّبْرِ وَالصَّلٰوةِ ۗ اِنَّ اللّٰهَ مَعَ الصّٰبِرِيْنَ',
    latin:
      'Yā ayyuhal-lażīna āmanusta‘īnū biṣ-ṣabri waṣ-ṣalāh(ti), innallāha ma‘aṣ-ṣābirīn(a).',
    arti:
      'Wahai orang-orang yang beriman! Mohonlah pertolongan (kepada Allah) dengan sabar dan sholat. Sungguh, Allah beserta orang-orang yang sabar.',
    note: 'Dua bekal terkuat saat menghadapi hari yang berat adalah hati yang sabar dan sujud yang tulus.',
  },
  {
    id: 'daily_ayat_baqarah_186',
    kind: 'ayat',
    title: 'Allah Sangat Dekat & Mengabulkan Doa',
    theme: 'Doa & Tawakal',
    surah: 2,
    surahName: 'Al-Baqarah',
    startAyat: 186,
    endAyat: 186,
    arab: 'وَاِذَا سَاَلَكَ عِبَادِيْ عَنِّيْ فَاِنِّيْ قَرِيْبٌ ۗ اُجِيْبُ دَعْوَةَ الدَّاعِ اِذَا دَعَانِۙ فَلْيَسْتَجِيْبُوْا لِيْ وَلْيُؤْمِنُوْا بِيْ لَعَلَّهُمْ يَرْشُدُوْنَ',
    latin:
      'Wa iżā sa\'alaka ‘ibādī ‘annī fa innī qarīb(un), ujību da‘watad-dā‘i iżā da‘ān(i), falyastajībū lī walyu\'minū bī la‘allahum yarsyudūn(a).',
    arti:
      'Dan apabila hamba-hamba-Ku bertanya kepadamu tentang Aku, maka sesungguhnya Aku dekat. Aku kabulkan permohonan orang yang berdoa apabila dia berdoa kepada-Ku.',
    note: 'Tidak ada doa yang terlalu kecil atau terlalu jauh untuk sampai kepada Allah SWT.',
  },
  {
    id: 'daily_ayat_baqarah_286',
    kind: 'ayat',
    title: 'Tidak Melebihi Batas Kemampuan',
    theme: 'Keteguhan',
    surah: 2,
    surahName: 'Al-Baqarah',
    startAyat: 286,
    endAyat: 286,
    arab: 'لَا يُكَلِّفُ اللّٰهُ نَفْسًا اِلَّا وُسْعَهَا ۗ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ',
    latin:
      'Lā yukallifullāhu nafsan illā wus‘ahā, lahā mā kasabat wa ‘alaihā maktasabat.',
    arti:
      'Allah tidak membebani seseorang melainkan sesuai dengan kesanggupannya. Dia mendapat (pahala) dari kebajikan yang dikerjakannya.',
    note: 'Jika Allah mengizinkan ujian itu hadir, berarti Allah tahu engkau sanggup melaluinya.',
  },
  {
    id: 'daily_ayat_ali_imran_139',
    kind: 'ayat',
    title: 'Jangan Lemah dan Jangan Bersedih',
    theme: 'Semangat',
    surah: 3,
    surahName: "Ali 'Imran",
    startAyat: 139,
    endAyat: 139,
    arab: 'وَلَا تَهِنُوْا وَلَا تَحْزَنُوْا وَاَنْتُمُ الْاَعْلَوْنَ اِنْ كُنْتُمْ مُّؤْمِنِيْنَ',
    latin: 'Wa lā tahinū wa lā taḥzanū wa antumul-a‘launa in kuntum mu\'minīn(a).',
    arti:
      'Dan janganlah kamu (merasa) lemah, dan jangan (pula) bersedih hati, sebab kamu paling tinggi (derajatnya), jika kamu orang beriman.',
    note: 'Bangkit perlahan; iman menjadikan jiwa kuat meski langkah terasa berat.',
  },
  {
    id: 'daily_ayat_ali_imran_173',
    kind: 'ayat',
    title: 'Cukuplah Allah Sebagai Penolong',
    theme: 'Tawakal',
    surah: 3,
    surahName: "Ali 'Imran",
    startAyat: 173,
    endAyat: 173,
    arab: 'حَسْبُنَا اللّٰهُ وَنِعْمَ الْوَكِيْلُ',
    latin: 'Ḥasbunallāhu wa ni‘mal-wakīl(u).',
    arti:
      'Cukuplah Allah menjadi penolong bagi kami dan Dia sebaik-baik pelindung.',
    note: 'Kalimat singkat yang menenangkan hati ketika rencana manusia terasa terbatas.',
  },
  {
    id: 'daily_ayat_ibrahim_7',
    kind: 'ayat',
    title: 'Janji Penambahan Nikmat',
    theme: 'Syukur',
    surah: 14,
    surahName: 'Ibrahim',
    startAyat: 7,
    endAyat: 7,
    arab: 'لَىِٕنْ شَكَرْتُمْ لَاَزِيْدَنَّكُمْ وَلَىِٕنْ كَفَرْتُمْ اِنَّ عَذَابِيْ لَشَدِيْدٌ',
    latin: "La'in syakartum la'azīdannakum wa la'in kafartum inna ‘ażābī lasyadīd(un).",
    arti:
      'Sesungguhnya jika kamu bersyukur, niscaya Aku akan menambah (nikmat) kepadamu, tetapi jika kamu mengingkari, maka pasti azab-Ku sangat berat.',
    note: 'Mulailah hari dengan menyebut tiga nikmat kecil yang sering kita anggap biasa.',
  },
  {
    id: 'daily_ayat_nahl_97',
    kind: 'ayat',
    title: 'Anugerah Kehidupan yang Baik',
    theme: 'Amal Shalih',
    surah: 16,
    surahName: 'An-Nahl',
    startAyat: 97,
    endAyat: 97,
    arab: 'مَنْ عَمِلَ صَالِحًا مِّنْ ذَكَرٍ اَوْ اُنْثٰى وَهُوَ مُؤْمِنٌ فَلَنُحْيِيَنَّهٗ حَيٰوةً طَيِّبَةًۚ',
    latin:
      'Man ‘amila ṣāliḥan min żakarin au unṡā wa huwa mu\'minun fa lanuḥyiyannahū ḥayātan ṭayyibah(tan).',
    arti:
      'Barangsiapa mengerjakan kebajikan, baik laki-laki maupun perempuan dalam keadaan beriman, maka pasti akan Kami berikan kepadanya kehidupan yang baik.',
    note: 'Kebaikan sekecil senyum dan tutur kata lembut dapat menjadi amal besar hari ini.',
  },
  {
    id: 'daily_ayat_isra_82',
    kind: 'ayat',
    title: "Al-Qur'an Sebagai Penawar & Rahmat",
    theme: 'Syifa',
    surah: 17,
    surahName: "Al-Isra'",
    startAyat: 82,
    endAyat: 82,
    arab: 'وَنُنَزِّلُ مِنَ الْقُرْاٰنِ مَا هُوَ شِفَاۤءٌ وَّرَحْمَةٌ لِّلْمُؤْمِنِيْنَۙ',
    latin: "Wa nunazzilu minal-qur'āni mā huwa syifā'un wa raḥmatul lil-mu'minīn(a).",
    arti:
      "Dan Kami turunkan dari Al-Qur'an (sesuatu) yang menjadi penawar dan rahmat bagi orang yang beriman.",
    note: "Membaca dan mendengarkan Al-Qur'an menghadirkan ketenangan bagi jiwa yang lelah.",
  },
  {
    id: 'daily_ayat_anbiya_107',
    kind: 'ayat',
    title: 'Rahmat bagi Seluruh Alam',
    theme: 'Kasih Sayang',
    surah: 21,
    surahName: "Al-Anbiya'",
    startAyat: 107,
    endAyat: 107,
    arab: 'وَمَآ اَرْسَلْنٰكَ اِلَّا رَحْمَةً لِّلْعٰلَمِيْنَ',
    latin: 'Wa mā arsalnāka illā raḥmatal lil-‘ālamīn(a).',
    arti:
      'Dan Kami tidak mengutus engkau (Muhammad) melainkan untuk (menjadi) rahmat bagi seluruh alam.',
    note: 'Teladani kasih sayang Nabi dalam bersikap lembut kepada keluarga dan sesama.',
  },
  {
    id: 'daily_ayat_zumar_53',
    kind: 'ayat',
    title: 'Jangan Berputus Asa dari Rahmat Allah',
    theme: 'Ampunan',
    surah: 39,
    surahName: 'Az-Zumar',
    startAyat: 53,
    endAyat: 53,
    arab: 'يٰعِبَادِيَ الَّذِيْنَ اَسْرَفُوْا عَلٰٓى اَنْفُسِهِمْ لَا تَقْنَطُوْا مِنْ رَّحْمَةِ اللّٰهِ ۗ اِنَّ اللّٰهَ يَغْفِرُ الذُّنُوْبَ جَمِيْعًا ۗ',
    latin:
      'Yā ‘ibādiyal-lażīna asrafū ‘alā anfusihim lā taqnaṭū mir raḥmatillāh(i), innallāha yagfiruż-żunūba jamī‘ā(n).',
    arti:
      'Wahai hamba-hamba-Ku yang melampaui batas terhadap diri mereka sendiri! Janganlah kamu berputus asa dari rahmat Allah. Sesungguhnya Allah mengampuni dosa-dosa semuanya.',
    note: 'Selama masih ada waktu bernapas, pintu taubat dan ampunan Allah selalu terbuka luas.',
  },
  {
    id: 'daily_ayat_fath_4',
    kind: 'ayat',
    title: 'Penurun Ketenangan (Sakinah)',
    theme: 'Sakinah',
    surah: 48,
    surahName: 'Al-Fath',
    startAyat: 4,
    endAyat: 4,
    arab: 'هُوَ الَّذِيْٓ اَنْزَلَ السَّكِيْنَةَ فِيْ قُلُوْبِ الْمُؤْمِنِيْنَ لِيَزْدَادُوْٓا اِيْمَانًا مَّعَ اِيْمَانِهِمْ ۗ',
    latin:
      'Huwal-lażī anzalas-sakīnata fī qulūbil-mu\'minīna liyazdādū īmānam ma‘a īmānihim.',
    arti:
      'Dialah yang telah menurunkan ketenangan ke dalam hati orang-orang mukmin untuk menambah keimanan atas keimanan mereka.',
    note: 'Ketenangan sejati datang dari dalam hati yang merasa dijaga oleh Allah.',
  },
  {
    id: 'daily_ayat_talaq_2_3',
    kind: 'ayat',
    title: 'Jalan Keluar & Rezeki Tak Terduga',
    theme: 'Rezeki & Takwa',
    surah: 65,
    surahName: 'At-Talaq',
    startAyat: 2,
    endAyat: 3,
    arab: 'وَمَنْ يَّتَّقِ اللّٰهَ يَجْعَلْ لَّهٗ مَخْرَجًا ۙ ۝ وَّيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُۗ وَمَنْ يَّتَوَكَّلْ عَلَى اللّٰهِ فَهُوَ حَسْبُهٗ ۗ',
    latin:
      'Wa may yattaqillāha yaj‘al lahū makhrajā(n). Wa yarzuqhu min ḥaiṡu lā yaḥtasib(u), wa may yatawakkal ‘alallāhi fahuwa ḥasbuh(ū).',
    arti:
      'Barangsiapa bertakwa kepada Allah niscaya Dia akan membukakan jalan keluar baginya, dan Dia memberinya rezeki dari arah yang tidak disangka-sangkanya.',
    note: 'Tetap jaga kejujuran dan takwa dalam ikhtiar; Allah yang mengatur kecukupan.',
  },
  {
    id: 'daily_ayat_duha_3_5',
    kind: 'ayat',
    title: 'Allah Tidak Pernah Meninggalkanmu',
    theme: 'Penghibur Hati',
    surah: 93,
    surahName: 'Ad-Duha',
    startAyat: 3,
    endAyat: 5,
    arab: 'مَا وَدَّعَكَ رَبُّكَ وَمَا قَلٰىۗ ۝ وَلَلْاٰخِرَةُ خَيْرٌ لَّكَ مِنَ الْاُوْلٰىۗ ۝ وَلَسَوْفَ يُعْطِيْكَ رَبُّكَ فَتَرْضٰىۗ',
    latin:
      'Mā wadda‘aka rabbuka wa mā qalā. Wa lal-ākhiratu khairul laka minal-ūlā. Wa lasaufa yu‘ṭīka rabbuka fa tarḍā.',
    arti:
      'Tuhanmu tidak meninggalkan engkau dan tidak (pula) membencimu. Dan sungguh, yang kemudian itu lebih baik bagimu daripada yang permulaan. Dan sungguh, kelak Tuhanmu pasti memberikan karunia-Nya kepadamu, sehingga engkau menjadi puas.',
    note: 'Hari-hari terbaik dalam hidupmu mungkin justru sedang Allah siapkan di depan.',
  },
  {
    id: 'daily_ayat_asr_1_3',
    kind: 'ayat',
    title: 'Menghargai Waktu dalam Kebaikan',
    theme: 'Waktu & Iman',
    surah: 103,
    surahName: "Al-'Asr",
    startAyat: 1,
    endAyat: 3,
    arab: 'وَالْعَصْرِۙ ۝ اِنَّ الْاِنْسَانَ لَفِيْ خُسْرٍۙ ۝ اِلَّا الَّذِيْنَ اٰمَنُوْا وَعَمِلُوا الصّٰلِحٰتِ وَتَوَاصَوْا بِالْحَقِّ ەۙ وَتَوَاصَوْا بِالصَّبْرِ',
    latin:
      'Wal-‘aṣr(i). Innal-insāna lafī khusr(in). Illal-lażīna āmanū wa ‘amiluṣ-ṣāliḥāti wa tawāṣau bil-ḥaqqi wa tawāṣau biṣ-ṣabr(i).',
    arti:
      'Demi masa. Sungguh, manusia berada dalam kerugian, kecuali orang-orang yang beriman dan mengerjakan kebajikan serta saling menasihati untuk kebenaran dan kesabaran.',
    note: 'Gunakan waktu luang hari ini untuk hal yang mendekatkan hati kepada kebaikan.',
  },
  {
    id: 'daily_ayat_baqarah_255',
    kind: 'ayat',
    title: 'Ayat Kursi — Keagungan & Penjagaan',
    theme: 'Perlindungan',
    surah: 2,
    surahName: 'Al-Baqarah',
    startAyat: 255,
    endAyat: 255,
    arab: 'اَللّٰهُ لَآ اِلٰهَ اِلَّا هُوَۚ اَلْحَيُّ الْقَيُّوْمُ ەۚ لَا تَأْخُذُهٗ سِنَةٌ وَّلَا نَوْمٌۗ لَهٗ مَا فِى السَّمٰوٰتِ وَمَا فِى الْاَرْضِۗ',
    latin:
      "Allāhu lā ilāha illā huw(a), al-ḥayyul-qayyūm(u), lā ta'khużuhū sinatuw wa lā naum(un), lahū mā fis-samāwāti wa mā fil-arḍ(i).",
    arti:
      'Allah, tidak ada tuhan selain Dia. Yang Mahahidup, Yang terus-menerus mengurus (makhluk-Nya), tidak mengantuk dan tidak tidur. Milik-Nya apa yang ada di langit dan apa yang ada di bumi.',
    note: 'Dianjurkan dibaca setiap selesai sholat fardhu serta pagi dan petang sebagai penjagaan.',
  },
  {
    id: 'daily_ayat_furqan_63',
    kind: 'ayat',
    title: 'Kerendahan Hati & Ucapan Damai',
    theme: 'Akhlak',
    surah: 25,
    surahName: 'Al-Furqan',
    startAyat: 63,
    endAyat: 63,
    arab: 'وَعِبَادُ الرَّحْمٰنِ الَّذِيْنَ يَمْشُوْنَ عَلَى الْاَرْضِ هَوْنًا وَّاِذَا خَاطَبَهُمُ الْجٰهِلُوْنَ قَالُوْا سَلٰمًا',
    latin:
      'Wa ‘ibādur-raḥmānil-lażīna yamsyūna ‘alal-arḍi haunaw wa iżā khāṭabahumul-jāhilūna qālū salāmā(n).',
    arti:
      'Dan hamba-hamba Tuhan Yang Maha Pengasih itu adalah orang-orang yang berjalan di bumi dengan rendah hati dan apabila orang-orang jahil menyapa mereka, mereka mengucapkan salam (kata-kata yang mengandung keselamatan).',
    note: 'Tenang menghadapi perbedaan adalah tanda kedewasaan iman dan akhlak mulia.',
  },
  {
    id: 'daily_ayat_taubah_40',
    kind: 'ayat',
    title: 'Jangan Bersedih, Allah Bersama Kita',
    theme: 'Penghibur Hati',
    surah: 9,
    surahName: 'At-Taubah',
    startAyat: 40,
    endAyat: 40,
    arab: 'لَا تَحْزَنْ اِنَّ اللّٰهَ مَعَنَاۚ فَاَنْزَلَ اللّٰهُ سَكِيْنَتَهٗ عَلَيْهِ',
    latin: 'Lā taḥzan innallāha ma‘anā, fa anzalallāhu sakīnatahū ‘alaih(i).',
    arti:
      'Janganlah engkau bersedih, sesungguhnya Allah bersama kita. Maka Allah menurunkan ketenangan kepadanya.',
    note: 'Tidak ada yang benar-benar sendirian selama Allah selalu menyertai langkahnya.',
  },
  {
    id: 'daily_ayat_hujurat_13',
    kind: 'ayat',
    title: 'Kemuliaan Diukur dari Takwa',
    theme: 'Persaudaraan',
    surah: 49,
    surahName: 'Al-Hujurat',
    startAyat: 13,
    endAyat: 13,
    arab: 'اِنَّ اَكْرَمَكُمْ عِنْدَ اللّٰهِ اَتْقٰىكُمْ ۗ اِنَّ اللّٰهَ عَلِيْمٌ خَبِيْرٌ',
    latin: 'Inna akramakum ‘indallāhi atqākum, innallāha ‘alīmun khabīr(un).',
    arti:
      'Sesungguhnya yang paling mulia di antara kamu di sisi Allah ialah orang yang paling bertakwa. Sungguh, Allah Maha Mengetahui, Mahateliti.',
    note: 'Hargai setiap sesama dengan tulus, karena kemuliaan hati hanya Allah yang menilai.',
  },
];

export const DAILY_DOA_LIST: DailyPassageItem[] = [
  {
    id: 'daily_doa_sapu_jagat',
    kind: 'doa',
    title: 'Doa Sapu Jagat (Kebaikan Dunia & Akhirat)',
    theme: 'Doa Utama',
    surah: 2,
    surahName: 'Al-Baqarah',
    startAyat: 201,
    endAyat: 201,
    arab: 'رَبَّنَآ اٰتِنَا فِى الدُّنْيَا حَسَنَةً وَّفِى الْاٰخِرَةِ حَسَنَةً وَّقِنَا عَذَابَ النَّارِ',
    latin:
      'Rabbanā ātinā fid-dunyā ḥasanatan wa fil-ākhirati ḥasanatan wa qinā ‘ażāban-nār.',
    arti:
      'Ya Tuhan kami, berilah kami kebaikan di dunia dan kebaikan di akhirat, dan lindungilah kami dari azab neraka.',
    note: 'Doa yang paling sering dipanjatkan Rasulullah ﷺ dalam berbagai kesempatan.',
    doaPresetId: 'doa_sapu_jagat',
  },
  {
    id: 'daily_doa_orang_tua',
    kind: 'doa',
    title: 'Doa untuk Kedua Orang Tua',
    theme: 'Orang Tua',
    surah: 17,
    surahName: "Al-Isra'",
    startAyat: 24,
    endAyat: 24,
    arab: 'رَبِّ ارْحَمْهُمَا كَمَا رَبَّيٰنِيْ صَغِيْرًا',
    latin: 'Rabbirḥamhumā kamā rabbayānī ṣagīrā.',
    arti:
      'Wahai Tuhanku, sayangilah keduanya sebagaimana mereka berdua telah mendidik aku waktu kecil.',
    note: 'Jadikan doa ini sebagai hadiah terbaik setiap hari untuk ayah dan ibu.',
    doaPresetId: 'preset_0',
  },
  {
    id: 'daily_doa_lapang_dada',
    kind: 'doa',
    title: 'Doa Kelapangan Dada & Kemudahan Urusan',
    theme: 'Ketenangan',
    surah: 20,
    surahName: 'Taha',
    startAyat: 25,
    endAyat: 28,
    arab: 'رَبِّ اشْرَحْ لِيْ صَدْرِيْۙ ۝ وَيَسِّرْ لِيْٓ اَمْرِيْۙ ۝ وَاحْلُلْ عُقْدَةً مِّنْ لِّسَانِيْۙ ۝ يَفْقَهُوْا قَوْلِيْ',
    latin:
      'Rabbisyraḥ lī ṣadrī. Wa yassir lī amrī. Waḥlul ‘uqdatam mil lisānī. Yafqahū qaulī.',
    arti:
      'Ya Tuhanku, lapangkanlah dadaku, dan mudahkanlah untukku urusanku, dan lepaskanlah kekakuan dari lidahku, agar mereka mengerti perkataanku.',
    note: 'Sangat baik dibaca sebelum memulai pekerjaan, belajar, atau berbicara penting.',
    doaPresetId: 'doa_ketenangan',
  },
  {
    id: 'daily_doa_ilmu',
    kind: 'doa',
    title: 'Doa Memohon Tambahan Ilmu',
    theme: 'Ilmu & Hikmah',
    surah: 20,
    surahName: 'Taha',
    startAyat: 114,
    endAyat: 114,
    arab: 'رَّبِّ زِدْنِيْ عِلْمًا',
    latin: 'Rabbi zidnī ‘ilmā.',
    arti: 'Ya Tuhanku, tambahkanlah ilmu kepadaku.',
    note: 'Doa singkat yang diajarkan langsung dalam Al-Qur’an untuk menuntut ilmu bermanfaat.',
    doaPresetId: 'doa_ilmu',
  },
  {
    id: 'daily_doa_keluarga',
    kind: 'doa',
    title: 'Doa Keluarga Penyejuk Hati',
    theme: 'Keluarga',
    surah: 25,
    surahName: 'Al-Furqan',
    startAyat: 74,
    endAyat: 74,
    arab: 'رَبَّنَا هَبْ لَنَا مِنْ اَزْوَاجِنَا وَذُرِّيّٰتِنَا قُرَّةَ اَعْيُنٍ وَّاجْعَلْنَا لِلْمُتَّقِيْنَ اِمَامًا',
    latin:
      'Rabbanā hab lanā min azwājinā wa żurriyyātinā qurrata a‘yuniw waj‘alnā lil-muttaqīna imāmā.',
    arti:
      'Ya Tuhan kami, anugerahkanlah kepada kami pasangan kami dan keturunan kami sebagai penyenang hati (kami), dan jadikanlah kami pemimpin bagi orang-orang yang bertakwa.',
    note: 'Memohon rumah tangga yang teduh, harmonis, dan penuh keberkahan iman.',
    doaPresetId: 'doa_keluarga_sakinah',
  },
  {
    id: 'daily_doa_teguh_hati',
    kind: 'doa',
    title: 'Doa Memohon Keteguhan Hati',
    theme: 'Istiqamah',
    surah: 3,
    surahName: "Ali 'Imran",
    startAyat: 8,
    endAyat: 8,
    arab: 'رَبَّنَا لَا تُزِغْ قُلُوْبَنَا بَعْدَ اِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَّدُنْكَ رَحْمَةً ۚاِنَّكَ اَنْتَ الْوَهَّابُ',
    latin:
      'Rabbanā lā tuzig qulūbanā ba‘da iż hadaitanā wa hab lanā mil ladunka raḥmah(tan), innaka antal-wahhāb(u).',
    arti:
      'Ya Tuhan kami, janganlah Engkau condongkan hati kami kepada kesesatan setelah Engkau berikan petunjuk kepada kami, dan karuniakanlah kepada kami rahmat dari sisi-Mu.',
    note: 'Agar hati tetap teguh di atas kebaikan di tengah kesibukan dan perubahan hidup.',
    doaPresetId: 'doa_keteguhan_hati',
  },
  {
    id: 'daily_doa_nabi_yunus',
    kind: 'doa',
    title: 'Doa Nabi Yunus Saat Gelisah',
    theme: 'Kesulitan',
    surah: 21,
    surahName: "Al-Anbiya'",
    startAyat: 87,
    endAyat: 87,
    arab: 'لَآ اِلٰهَ اِلَّآ اَنْتَ سُبْحٰنَكَ اِنِّيْ كُنْتُ مِنَ الظّٰلِمِيْنَ',
    latin: 'Lā ilāha illā anta subḥānaka innī kuntu minaẓ-ẓālimīn(a).',
    arti:
      'Tidak ada tuhan selain Engkau, Mahasuci Engkau. Sungguh, aku termasuk orang-orang yang zalim.',
    note: 'Doa penuh kerendahan hati untuk memohon kelapangan di saat merasa sempit.',
    doaPresetId: 'doa_nabi_yunus',
  },
  {
    id: 'daily_doa_rahmat_kahfi',
    kind: 'doa',
    title: 'Doa Rahmat & Petunjuk Lurus',
    theme: 'Petunjuk',
    surah: 18,
    surahName: 'Al-Kahf',
    startAyat: 10,
    endAyat: 10,
    arab: 'رَبَّنَآ اٰتِنَا مِنْ لَّدُنْكَ رَحْمَةً وَّهَيِّئْ لَنَا مِنْ اَمْرِنَا رَشَدًا',
    latin:
      'Rabbanā ātinā mil ladunka raḥmataw wa hayyi\' lanā min amrinā rasyadā.',
    arti:
      'Ya Tuhan kami, berikanlah rahmat kepada kami dari sisi-Mu dan sempurnakanlah petunjuk yang lurus bagi kami dalam urusan kami.',
    note: 'Doa Ashabul Kahfi ketika memohon perlindungan dan arah hidup terbaik.',
    doaPresetId: 'doa_rahmat_kahfi',
  },
  {
    id: 'daily_doa_musa_rezeki',
    kind: 'doa',
    title: 'Doa Nabi Musa Memohon Kebaikan & Rezeki',
    theme: 'Rezeki',
    surah: 28,
    surahName: 'Al-Qasas',
    startAyat: 24,
    endAyat: 24,
    arab: 'رَبِّ اِنِّيْ لِمَآ اَنْزَلْتَ اِلَيَّ مِنْ خَيْرٍ فَقِيْرٌ',
    latin: 'Rabbi innī limā anzalta ilayya min khairin faqīr(un).',
    arti:
      'Ya Tuhanku, sesungguhnya aku sangat memerlukan sesuatu kebaikan (rezeki) yang Engkau turunkan kepadaku.',
    note: 'Dibaca Nabi Musa ketika dalam kesulitan, lalu Allah bukakan jalan rezeki dan jodoh terbaik.',
    doaPresetId: 'doa_rezeki_musa',
  },
  {
    id: 'daily_doa_keturunan_sholat',
    kind: 'doa',
    title: 'Doa Agar Diri & Keturunan Menjaga Sholat',
    theme: 'Keluarga',
    surah: 14,
    surahName: 'Ibrahim',
    startAyat: 40,
    endAyat: 41,
    arab: 'رَبِّ اجْعَلْنِيْ مُقِيْمَ الصَّلٰوةِ وَمِنْ ذُرِّيَّتِيْۖ رَبَّنَا وَتَقَبَّلْ دُعَاۤءِ ۝ رَبَّنَا اغْفِرْ لِيْ وَلِوَالِدَيَّ وَلِلْمُؤْمِنِيْنَ',
    latin:
      'Rabbij‘alnī muqīmaṣ-ṣalāti wa min żurriyyatī, rabbanā wa taqabbal du‘ā\'. Rabbanagfir lī wa liwālidayya wa lil-mu\'minīn(a).',
    arti:
      'Ya Tuhanku, jadikanlah aku dan anak cucuku orang yang tetap melaksanakan sholat. Ya Tuhan kami, perkenankanlah doaku. Ampunilah aku, kedua orang tuaku, dan orang-orang beriman.',
    note: 'Doa Nabi Ibrahim yang memadukan permohonan sholat, ampunan, dan kasih keluarga.',
    doaPresetId: 'doa_keturunan_sholeh',
  },
  {
    id: 'daily_doa_ampunan_adam',
    kind: 'doa',
    title: 'Doa Taubat & Memohon Ampunan',
    theme: 'Ampunan',
    surah: 7,
    surahName: "Al-A'raf",
    startAyat: 23,
    endAyat: 23,
    arab: 'رَبَّنَا ظَلَمْنَآ اَنْفُسَنَا وَاِنْ لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُوْنَنَّ مِنَ الْخٰسِرِيْنَ',
    latin:
      'Rabbanā ẓalamnā anfusanā wa il lam tagfir lanā wa tarḥamnā lanakūnanna minal-khāsirīn(a).',
    arti:
      'Ya Tuhan kami, kami telah menzalimi diri kami sendiri. Jika Engkau tidak mengampuni kami dan memberi rahmat kepada kami, niscaya kami termasuk orang-orang yang rugi.',
    note: 'Doa taubat Nabi Adam AS yang sangat tulus untuk dibaca setiap hari.',
    doaPresetId: 'doa_ampunan_adam',
  },
  {
    id: 'daily_doa_syukur_sulaiman',
    kind: 'doa',
    title: 'Doa Agar Pandai Bersyukur & Beramal Shalih',
    theme: 'Syukur',
    surah: 27,
    surahName: 'An-Naml',
    startAyat: 19,
    endAyat: 19,
    arab: 'رَبِّ اَوْزِعْنِيْٓ اَنْ اَشْكُرَ نِعْمَتَكَ الَّتِيْٓ اَنْعَمْتَ عَلَيَّ وَعَلٰى وَالِدَيَّ وَاَنْ اَعْمَلَ صَالِحًا تَرْضٰىهُ',
    latin:
      'Rabbi auzi‘nī an asykura ni‘matakal-latī an‘amta ‘alayya wa ‘alā wālidayya wa an a‘mala ṣāliḥan tarḍāh(u).',
    arti:
      'Ya Tuhanku, anugerahkanlah aku ilham untuk tetap mensyukuri nikmat-Mu yang telah Engkau anugerahkan kepadaku dan kepada kedua orang tuaku, serta untuk mengerjakan kebajikan yang Engkau ridhai.',
    note: 'Doa Nabi Sulaiman AS agar nikmat yang diterima membawa kebaikan dan keridhaan Allah.',
    doaPresetId: 'doa_syukur_nikmat',
  },
  {
    id: 'daily_doa_lindungan_setan',
    kind: 'doa',
    title: 'Doa Perlindungan dari Bisikan Keburukan',
    theme: 'Perlindungan',
    surah: 23,
    surahName: "Al-Mu'minun",
    startAyat: 97,
    endAyat: 98,
    arab: 'رَبِّ اَعُوْذُ بِكَ مِنْ هَمَزٰتِ الشَّيٰطِيْنِ ۙ ۝ وَاَعُوْذُ بِكَ رَبِّ اَنْ يَّحْضُرُوْنِ',
    latin:
      'Rabbi a‘ūżu bika min hamazātisy-syayāṭīn(i). Wa a‘ūżu bika rabbi ay yaḥḍurūn(i).',
    arti:
      'Ya Tuhanku, aku berlindung kepada-Mu dari bisikan-bisikan setan, dan aku berlindung kepada-Mu ya Tuhanku, agar mereka tidak mendekatiku.',
    note: 'Membentengi hati dari was-was, rasa marah berlebih, dan pikiran negatif.',
    doaPresetId: 'doa_lindungan_setan',
  },
  {
    id: 'daily_doa_husnul_khatimah',
    kind: 'doa',
    title: 'Doa Memohon Husnul Khatimah',
    theme: 'Akhir yang Baik',
    surah: 12,
    surahName: 'Yusuf',
    startAyat: 101,
    endAyat: 101,
    arab: 'تَوَفَّنِيْ مُسْلِمًا وَّاَلْحِقْنِيْ بِالصّٰلِحِيْنَ',
    latin: 'Tawaffanī muslimaw wa alḥiqnī biṣ-ṣāliḥīn(a).',
    arti:
      'Wafatkanlah aku dalam keadaan muslim dan gabungkanlah aku dengan orang-orang yang shalih.',
    note: 'Penutup doa Nabi Yusuf AS yang mengingatkan kita pada tujuan akhir kehidupan.',
    doaPresetId: 'doa_husnul_khatimah',
  },
];

export function getDayOfYearIndex(date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.max(0, Math.floor(diff / 86400000));
}

export function getDefaultDailyIndex(length: number, offsetSeed = 0, date = new Date()): number {
  if (length <= 0) return 0;
  return (getDayOfYearIndex(date) + offsetSeed) % length;
}

const EQURAN_QARI_FOLDERS: Record<string, string> = {
  '01': 'Abdullah-Al-Juhany',
  '02': 'Abdul-Muhsin-Al-Qasim',
  '03': 'Abdurrahman-as-Sudais',
  '04': 'Ibrahim-Al-Dossari',
  '05': 'Misyari-Rasyid-Al-Afasi',
};

const VERSES_QURAN_FOLDERS: Record<string, string> = {
  '05': 'Alafasy/mp3',
  '03': 'Sudais/mp3',
};

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

export function buildDailyAyatAudioCandidates(
  surahNo: number,
  ayatNo: number,
  qariId: string
): string[] {
  const fileKey = `${pad3(surahNo)}${pad3(ayatNo)}.mp3`;
  const urls: string[] = [];
  const vcFolder = VERSES_QURAN_FOLDERS[qariId];
  if (vcFolder) {
    urls.push(`https://verses.quran.com/${vcFolder}/${fileKey}`);
  }
  const eqFolder = EQURAN_QARI_FOLDERS[qariId] || EQURAN_QARI_FOLDERS['05'];
  const eqUrl = `https://cdn.equran.id/audio-partial/${eqFolder}/${fileKey}`;
  if (!urls.includes(eqUrl)) urls.push(eqUrl);
  // Final safety fallback to Al-Afasy on verses.quran.com if another qari mirror fails
  const fallbackUrl = `https://verses.quran.com/Alafasy/mp3/${fileKey}`;
  if (!urls.includes(fallbackUrl)) urls.push(fallbackUrl);
  return urls;
}
