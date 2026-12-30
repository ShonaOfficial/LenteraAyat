import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Compass,
  Droplets,
  FileQuestion,
  Heart,
  HelpCircle,
  LayoutGrid,
  Loader2,
  Moon,
  ScrollText,
  Search,
  SearchX,
  ShieldCheck,
  Sparkles,
  CircleDot,
  X,
  BarChart3,
  Settings,
  MessageSquare,
} from 'lucide-react';
import {
  QURAN_COM_API,
  RUQYAH_CATALOG,
  RUQYAH_CATEGORY_ORDER,
} from '../../data/constants';
import { DAILY_AYAT_LIST, formatPassageRef } from '../../data/dailyContent';
import { GUIDE_CONTENTS, TAJWID_SUMMARY } from '../../data/learningContent';
import { COMPANIONS_STORIES, PROPHETS_STORIES } from '../../data/storiesContent';
import type { DzikirItem, SurahDetail, SurahSummary, TabId } from '../../types';
import { highlightQueryParts } from '../../utils/helpers';
import { getMenuPalette } from '../../utils/menuIconTheme';

export type SearchFilterCategory =
  | 'all'
  | 'quran'
  | 'doa'
  | 'dzikir'
  | 'kisah'
  | 'menu';

interface UnifiedSearchResult {
  id: string;
  category: Exclude<SearchFilterCategory, 'all'>;
  kindLabel: string;
  title: string;
  subtitle: string;
  arabic?: string;
  menuId: string;
  score: number;
  isOnline?: boolean;
  onSelect: () => void;
}

interface OnlineAyatHit {
  surahNo: number;
  ayatNo: number;
  snippet: string;
}

interface GlobalLiveSearchModalProps {
  open: boolean;
  surahList: SurahSummary[];
  currentSurah: SurahDetail | null;
  doaItems: DzikirItem[];
  dzikirItems: DzikirItem[];
  onClose: () => void;
  onJumpToAyat: (surahNo: number, ayatNo: number) => void;
  onOpenDoaOrDzikir: (kind: 'doa' | 'dzikir', itemId?: string) => void;
  onSelectTab: (tab: TabId) => void;
  onOpenSusunAyat: () => void;
  onOpenQuiz: () => void;
  onOpenRuqyah: () => void;
  onOpenSupport: () => void;
}

const FILTER_TABS: Array<{ id: SearchFilterCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'quran', label: 'Surat & Ayat' },
  { id: 'doa', label: 'Doa' },
  { id: 'dzikir', label: 'Dzikir' },
  { id: 'kisah', label: 'Kisah' },
  { id: 'menu', label: 'Menu & Panduan' },
];

const QUICK_SUGGESTIONS = [
  'Al-Kahfi',
  '2:255',
  'Sabar',
  'Rezeki',
  'Doa Tidur',
  'Istighfar',
  'Sunnah Bekam',
  'Ruqyah',
  'Sholat',
  'Nabi Yusuf',
];

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’‘`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeScore(queryNorm: string, primary: string, secondary = ''): number {
  const p = normalizeText(primary);
  const s = normalizeText(secondary);
  if (!queryNorm) return 0;
  if (p === queryNorm) return 120;
  if (p.startsWith(queryNorm)) return 95;
  if (p.includes(queryNorm)) return 75;
  if (s.includes(queryNorm)) return 45;
  // Token match fallback for multi-word queries
  const tokens = queryNorm.split(' ').filter((t) => t.length >= 2);
  if (tokens.length > 1) {
    const combined = `${p} ${s}`;
    const allMatch = tokens.every((t) => combined.includes(t));
    if (allMatch) return 35;
  }
  return 0;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const parts = useMemo(() => highlightQueryParts(text, query), [text, query]);
  return (
    <>
      {parts.map((part, idx) =>
        part.match ? (
          <mark
            key={idx}
            className="bg-amber-300/60 dark:bg-amber-400/35 text-inherit rounded px-0.5 font-semibold"
          >
            {part.text}
          </mark>
        ) : (
          <span key={idx}>{part.text}</span>
        )
      )}
    </>
  );
}

function renderResultIcon(menuId: string) {
  switch (menuId) {
    case 'quran':
    case 'sholat':
      return <BookOpen className="w-4 h-4" strokeWidth={2.2} />;
    case 'iqra':
    case 'kisah_nabi':
      return <BookText className="w-4 h-4" strokeWidth={2.2} />;
    case 'doa':
    case 'support':
      return <Heart className="w-4 h-4" strokeWidth={2.2} />;
    case 'dzikir':
      return <Sparkles className="w-4 h-4" strokeWidth={2.2} />;
    case 'tasbih':
      return <CircleDot className="w-4 h-4" strokeWidth={2.2} />;
    case 'ruqyah':
      return <ShieldCheck className="w-4 h-4" strokeWidth={2.2} />;
    case 'bekam':
      return <Droplets className="w-4 h-4" strokeWidth={2.2} />;
    case 'kiblat':
      return <Compass className="w-4 h-4" strokeWidth={2.2} />;
    case 'ramadhan':
      return <Moon className="w-4 h-4" strokeWidth={2.2} />;
    case 'susun_ayat':
      return <LayoutGrid className="w-4 h-4" strokeWidth={2.2} />;
    case 'kuis_ayat':
      return <HelpCircle className="w-4 h-4" strokeWidth={2.2} />;
    case 'kuis_hadits':
      return <FileQuestion className="w-4 h-4" strokeWidth={2.2} />;
    case 'statistik':
      return <BarChart3 className="w-4 h-4" strokeWidth={2.2} />;
    case 'inbox':
      return <MessageSquare className="w-4 h-4" strokeWidth={2.2} />;
    case 'settings':
      return <Settings className="w-4 h-4" strokeWidth={2.2} />;
    default:
      return <ScrollText className="w-4 h-4" strokeWidth={2.2} />;
  }
}

export function GlobalLiveSearchModal({
  open,
  surahList,
  currentSurah,
  doaItems,
  dzikirItems,
  onClose,
  onJumpToAyat,
  onOpenDoaOrDzikir,
  onSelectTab,
  onOpenSusunAyat,
  onOpenQuiz,
  onOpenRuqyah,
  onOpenSupport,
}: GlobalLiveSearchModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchFilterCategory>('all');
  const [onlineHits, setOnlineHits] = useState<OnlineAyatHit[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Reset focus when opened
  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [open]);

  // Close on Escape globally while open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const trimmedQuery = query.trim();
  const queryNorm = useMemo(() => normalizeText(trimmedQuery), [trimmedQuery]);

  const surahByNo = useMemo(() => {
    const map = new Map<number, SurahSummary>();
    for (const s of surahList) map.set(s.nomor, s);
    return map;
  }, [surahList]);

  // Live debounced online Qur'an ayat search (Quran.com API)
  useEffect(() => {
    if (!open) return;
    if (trimmedQuery.length < 3 || /^\d+\s*[:.,]\s*\d+$/.test(trimmedQuery)) {
      setOnlineHits([]);
      setOnlineLoading(false);
      return;
    }
    if (category !== 'all' && category !== 'quran') {
      setOnlineLoading(false);
      return;
    }

    const controller = new AbortController();
    setOnlineLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${QURAN_COM_API}/search?q=${encodeURIComponent(trimmedQuery)}&size=15&language=id`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setOnlineHits([]);
          return;
        }
        const data = (await res.json()) as {
          search?: {
            results?: Array<{
              verse_key: string;
              text?: string;
              translations?: Array<{ text: string }>;
            }>;
          };
        };
        const mapped: OnlineAyatHit[] = [];
        for (const r of data.search?.results || []) {
          const [sNo, aNo] = String(r.verse_key || '').split(':').map(Number);
          if (!Number.isFinite(sNo) || !Number.isFinite(aNo)) continue;
          mapped.push({
            surahNo: sNo,
            ayatNo: aNo,
            snippet: stripTags(r.translations?.[0]?.text || r.text || ''),
          });
        }
        setOnlineHits(mapped);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setOnlineHits([]);
        }
      } finally {
        if (!controller.signal.aborted) setOnlineLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, trimmedQuery, category]);

  // Menu entries indexed for instant navigation
  const menuEntries = useMemo(
    () => [
      {
        id: 'menu_quran',
        menuId: 'quran',
        title: "Al-Qur'an Digital",
        subtitle: 'Baca 114 surat, terjemahan, tafsir, tajwid & murottal',
        keywords: 'quran quran surat ayat mushaf tafsir murottal juz',
        action: () => onSelectTab('quran'),
      },
      {
        id: 'menu_doa',
        menuId: 'doa',
        title: 'Doa-Doa Harian',
        subtitle: 'Kumpulan doa pilihan, doa kustom & komunitas',
        keywords: 'doa harian mustajab tidur makan perjalanan',
        action: () => onSelectTab('doa'),
      },
      {
        id: 'menu_dzikir',
        menuId: 'dzikir',
        title: 'Dzikir & Wirid',
        subtitle: 'Dzikir pagi petang, sesudah sholat & wirid kustom',
        keywords: 'dzikir zikir wirid pagi petang istighfar tasbih',
        action: () => onSelectTab('dzikir'),
      },
      {
        id: 'menu_tasbih',
        menuId: 'tasbih',
        title: 'Tasbih Digital',
        subtitle: 'Hitung tasbih interaktif dengan getaran & target',
        keywords: 'tasbih counter hitung subhanallah alhamdulillah',
        action: () => onSelectTab('tasbih'),
      },
      {
        id: 'menu_iqra',
        menuId: 'iqra',
        title: 'Iqra & Tajwid',
        subtitle: 'Huruf Hijaiyah, latihan baca Iqra Jilid 1–6 & Tajwid',
        keywords: 'iqra iqro hijaiyah tajwid makhraj harakat belajar baca',
        action: () => onSelectTab('iqra'),
      },
      {
        id: 'menu_susun_ayat',
        menuId: 'susun_ayat',
        title: 'Susun Ayat',
        subtitle: 'Game menyusun potongan ayat hafalan',
        keywords: 'susun ayat game hafalan puzzle kuis',
        action: onOpenSusunAyat,
      },
      {
        id: 'menu_kuis_ayat',
        menuId: 'kuis_ayat',
        title: 'Kuis Ayat',
        subtitle: 'Latihan tebak ayat, lanjutkan ayat & arti',
        keywords: 'kuis ayat tebak sambung hafalan',
        action: onOpenQuiz,
      },
      {
        id: 'menu_kuis_hadits',
        menuId: 'kuis_hadits',
        title: 'Kuis Hadits',
        subtitle: 'Tebak kandungan hadits pilihan',
        keywords: 'kuis hadits sunnah nabawi',
        action: () => onSelectTab('hadits'),
      },
      {
        id: 'menu_ruqyah',
        menuId: 'ruqyah',
        title: "Ruqyah Syar'iyyah",
        subtitle: 'Audio & rangkaian ayat syifa penenang hati',
        keywords: 'ruqyah syifa anxiety gerd ain perlindungan sihir rezeki tenang',
        action: onOpenRuqyah,
      },
      {
        id: 'menu_bekam',
        menuId: 'bekam',
        title: 'Sunnah Bekam',
        subtitle: 'Jadwal tanggal 17, 19, 21 Hijriah & log bekam',
        keywords: 'bekam hijamah sunnah tanggal 17 19 21 hijriah masehi jadwal log',
        action: () => onSelectTab('bekam'),
      },
      {
        id: 'menu_ramadhan',
        menuId: 'ramadhan',
        title: 'Ramadhan & Imsakiyah',
        subtitle: 'Jadwal imsakiyah, buka puasa & target khatam',
        keywords: 'ramadhan puasa imsak sahur buka taraweh khatam',
        action: () => onSelectTab('ramadhan'),
      },
      {
        id: 'menu_kiblat',
        menuId: 'kiblat',
        title: 'Arah Kiblat',
        subtitle: 'Kompas live & derajat arah Ka’bah',
        keywords: 'kiblat kompas kabah arah sholat',
        action: () => onSelectTab('kiblat'),
      },
      {
        id: 'menu_sholat',
        menuId: 'sholat',
        title: 'Panduan Sholat',
        subtitle: 'Tata cara sholat wajib, sunnah & bacaannya',
        keywords: 'sholat salat wajib sunnah tahajud dhuha witir subuh dzuhur ashar maghrib isya',
        action: () => onSelectTab('sholat'),
      },
      {
        id: 'menu_umroh',
        menuId: 'umroh',
        title: 'Panduan Umroh',
        subtitle: 'Manasik, ihram, thawaf, sa’i & tahallul',
        keywords: 'umroh umrah haji manasik thawaf sai ihram tahallul talbiyah',
        action: () => onSelectTab('umroh'),
      },
      {
        id: 'menu_jenazah',
        menuId: 'jenazah',
        title: 'Panduan Jenazah',
        subtitle: 'Memandikan, mengkafani, menyolatkan & menguburkan',
        keywords: 'jenazah mayit kafan sholat jenazah takbir kubur',
        action: () => onSelectTab('jenazah'),
      },
      {
        id: 'menu_kisah_nabi',
        menuId: 'kisah_nabi',
        title: 'Kisah 25 Nabi',
        subtitle: 'Kisah teladan para nabi lengkap dengan ayat & audio',
        keywords: 'kisah nabi rasul adam nuh ibrahim musa isa muhammad yusuf',
        action: () => onSelectTab('kisah_nabi'),
      },
      {
        id: 'menu_kisah_sahabat',
        menuId: 'kisah_sahabat',
        title: 'Kisah Sahabat',
        subtitle: 'Teladan Khulafaur Rasyidin & para sahabat mulia',
        keywords: 'kisah sahabat abu bakar umar utsman ali khadijah aisyah bilal',
        action: () => onSelectTab('kisah_sahabat'),
      },
      {
        id: 'menu_statistik',
        menuId: 'statistik',
        title: 'Statistik & Progres',
        subtitle: 'Grafik bacaan, khatam & aktivitas ibadah',
        keywords: 'statistik grafik progres khatam murottal',
        action: () => onSelectTab('statistik'),
      },
      {
        id: 'menu_settings',
        menuId: 'settings',
        title: 'Pengaturan',
        subtitle: 'Tema tampilan, qari, ukuran teks & akun Google',
        keywords: 'pengaturan tema warna mode malam akun google qari font',
        action: () => onSelectTab('settings'),
      },
      {
        id: 'menu_support',
        menuId: 'support',
        title: 'Support & Dukungan',
        subtitle: 'Dukung pengembangan LenteraAyat',
        keywords: 'support donasi dukung infaq',
        action: onOpenSupport,
      },
    ],
    [onSelectTab, onOpenSusunAyat, onOpenQuiz, onOpenRuqyah, onOpenSupport]
  );

  // Build unified instant results
  const allResults = useMemo(() => {
    const out: UnifiedSearchResult[] = [];
    if (!queryNorm) return out;

    const seenAyat = new Set<string>();

    // 1. Direct reference jump (e.g. "2:255" or "18:10" or "al kahfi 10")
    const numericRef = trimmedQuery.match(/^(\d{1,3})\s*[:.,/\s]\s*(\d{1,3})$/);
    if (numericRef) {
      const sNo = Number(numericRef[1]);
      const aNo = Number(numericRef[2]);
      const sInfo = surahByNo.get(sNo);
      if (sNo >= 1 && sNo <= 114 && aNo >= 1 && (!sInfo || aNo <= sInfo.jumlahAyat)) {
        seenAyat.add(`${sNo}:${aNo}`);
        out.push({
          id: `direct_${sNo}_${aNo}`,
          category: 'quran',
          kindLabel: 'Buka Langsung',
          title: `QS. ${sInfo?.namaLatin || `Surat ${sNo}`} : ${aNo}`,
          subtitle: sInfo
            ? `${sInfo.arti} • ${sInfo.jumlahAyat} ayat (${sInfo.tempatTurun})`
            : `Langsung menuju Surat ${sNo} ayat ${aNo}`,
          arabic: sInfo?.nama,
          menuId: 'quran',
          score: 200,
          onSelect: () => onJumpToAyat(sNo, aNo),
        });
      }
    } else {
      const nameAndAyat = queryNorm.match(/^(.+?)\s+(\d{1,3})$/);
      if (nameAndAyat) {
        const namePart = nameAndAyat[1].trim();
        const aNo = Number(nameAndAyat[2]);
        const matchedSurah = surahList.find((s) => {
          const sn = normalizeText(s.namaLatin);
          return sn === namePart || sn.includes(namePart);
        });
        if (matchedSurah && aNo >= 1 && aNo <= matchedSurah.jumlahAyat) {
          seenAyat.add(`${matchedSurah.nomor}:${aNo}`);
          out.push({
            id: `direct_${matchedSurah.nomor}_${aNo}`,
            category: 'quran',
            kindLabel: 'Buka Langsung',
            title: `QS. ${matchedSurah.namaLatin} : ${aNo}`,
            subtitle: `${matchedSurah.arti} • Lompat langsung ke ayat ${aNo}`,
            arabic: matchedSurah.nama,
            menuId: 'quran',
            score: 195,
            onSelect: () => onJumpToAyat(matchedSurah.nomor, aNo),
          });
        }
      }
    }

    // 2. Surah list match
    for (const s of surahList) {
      const isNum = /^\d+$/.test(trimmedQuery) && String(s.nomor) === trimmedQuery;
      const score = isNum
        ? 140
        : computeScore(
            queryNorm,
            `${s.nomor}. ${s.namaLatin}`,
            `${s.arti} ${s.tempatTurun} ${s.nama}`
          );
      if (score > 0 || (trimmedQuery.length >= 2 && s.nama.includes(trimmedQuery))) {
        out.push({
          id: `surah_${s.nomor}`,
          category: 'quran',
          kindLabel: `Surat ${s.nomor}`,
          title: s.namaLatin,
          subtitle: `${s.arti} • ${s.jumlahAyat} ayat • ${s.tempatTurun}`,
          arabic: s.nama,
          menuId: 'quran',
          score: score || 80,
          onSelect: () => onJumpToAyat(s.nomor, 1),
        });
      }
    }

    // 3. Curated daily ayat (instant!)
    for (const a of DAILY_AYAT_LIST) {
      const ref = formatPassageRef(a);
      const score = computeScore(
        queryNorm,
        `${a.title} ${a.theme}`,
        `${ref} ${a.arti} ${a.latin} ${a.note || ''}`
      );
      if (score > 0 || (trimmedQuery.length >= 2 && a.arab.includes(trimmedQuery))) {
        seenAyat.add(`${a.surah}:${a.startAyat}`);
        out.push({
          id: `daily_ayat_${a.id}`,
          category: 'quran',
          kindLabel: 'Ayat Pilihan',
          title: `${a.title} (${ref})`,
          subtitle: a.arti,
          arabic: a.arab,
          menuId: 'quran',
          score: score || 70,
          onSelect: () => onJumpToAyat(a.surah, a.startAyat),
        });
      }
    }

    // 4. Current opened surah verses (instant!)
    if (currentSurah) {
      let count = 0;
      for (const a of currentSurah.ayat) {
        if (count >= 8) break;
        const key = `${currentSurah.nomor}:${a.nomorAyat}`;
        if (seenAyat.has(key)) continue;
        const score = computeScore(
          queryNorm,
          `${currentSurah.namaLatin} ${a.nomorAyat}`,
          `${a.teksIndonesia} ${a.teksLatin}`
        );
        if (score > 0 || (trimmedQuery.length >= 2 && a.teksArab.includes(trimmedQuery))) {
          seenAyat.add(key);
          count += 1;
          out.push({
            id: `curr_${currentSurah.nomor}_${a.nomorAyat}`,
            category: 'quran',
            kindLabel: 'Ayat Aktif',
            title: `QS. ${currentSurah.namaLatin} : ${a.nomorAyat}`,
            subtitle: a.teksIndonesia,
            arabic: a.teksArab,
            menuId: 'quran',
            score: score || 65,
            onSelect: () => onJumpToAyat(currentSurah.nomor, a.nomorAyat),
          });
        }
      }
    }

    // 5. Online live Qur'an search hits
    for (const hit of onlineHits) {
      const key = `${hit.surahNo}:${hit.ayatNo}`;
      if (seenAyat.has(key)) continue;
      seenAyat.add(key);
      const sInfo = surahByNo.get(hit.surahNo);
      out.push({
        id: `online_${key}`,
        category: 'quran',
        kindLabel: 'Ayat Al-Qur\'an',
        title: `QS. ${sInfo?.namaLatin || `Surat ${hit.surahNo}`} : ${hit.ayatNo}`,
        subtitle: hit.snippet,
        arabic: sInfo?.nama,
        menuId: 'quran',
        score: 52,
        isOnline: true,
        onSelect: () => onJumpToAyat(hit.surahNo, hit.ayatNo),
      });
    }

    // 6. Doa-Doa (builtin + admin + custom)
    for (const d of doaItems) {
      const score = computeScore(
        queryNorm,
        d.title,
        `${d.category || ''} ${d.arti} ${d.latin} ${d.isCustom ? 'doa kustom saya' : ''}`
      );
      if (score > 0 || (trimmedQuery.length >= 2 && d.arab.includes(trimmedQuery))) {
        out.push({
          id: `doa_${d.id}`,
          category: 'doa',
          kindLabel: d.isCustom ? 'Doa Kustom' : 'Doa',
          title: d.title,
          subtitle: d.arti || d.latin,
          arabic: d.arab,
          menuId: 'doa',
          score: score || 72,
          onSelect: () => onOpenDoaOrDzikir('doa', d.id),
        });
      }
    }

    // 7. Dzikir & Wirid (builtin + admin + custom)
    for (const d of dzikirItems) {
      const score = computeScore(
        queryNorm,
        d.title,
        `${d.category || ''} ${d.arti} ${d.latin} ${d.isCustom ? 'dzikir kustom saya' : ''}`
      );
      if (score > 0 || (trimmedQuery.length >= 2 && d.arab.includes(trimmedQuery))) {
        out.push({
          id: `dzikir_${d.id}`,
          category: 'dzikir',
          kindLabel: d.isCustom ? 'Dzikir Kustom' : 'Dzikir',
          title: d.title,
          subtitle: d.arti || d.latin,
          arabic: d.arab,
          menuId: 'dzikir',
          score: score || 72,
          onSelect: () => onOpenDoaOrDzikir('dzikir', d.id),
        });
      }
    }

    // 8. Kisah Nabi & Sahabat
    for (const st of PROPHETS_STORIES) {
      const score = computeScore(
        queryNorm,
        st.name,
        `${st.title} ${st.summary} ${st.categoryLabel} kisah nabi`
      );
      if (score > 0 || (trimmedQuery.length >= 2 && st.arabicName.includes(trimmedQuery))) {
        out.push({
          id: `nabi_${st.id}`,
          category: 'kisah',
          kindLabel: 'Kisah Nabi',
          title: st.name,
          subtitle: `${st.title} — ${st.summary}`,
          arabic: st.arabicName,
          menuId: 'kisah_nabi',
          score: score || 60,
          onSelect: () => onSelectTab('kisah_nabi'),
        });
      }
    }
    for (const st of COMPANIONS_STORIES) {
      const score = computeScore(
        queryNorm,
        st.name,
        `${st.title} ${st.summary} ${st.categoryLabel} kisah sahabat`
      );
      if (score > 0 || (trimmedQuery.length >= 2 && st.arabicName.includes(trimmedQuery))) {
        out.push({
          id: `sahabat_${st.id}`,
          category: 'kisah',
          kindLabel: 'Kisah Sahabat',
          title: st.name,
          subtitle: `${st.title} — ${st.summary}`,
          arabic: st.arabicName,
          menuId: 'kisah_sahabat',
          score: score || 60,
          onSelect: () => onSelectTab('kisah_sahabat'),
        });
      }
    }

    // 9. App Menus
    for (const m of menuEntries) {
      const score = computeScore(queryNorm, m.title, `${m.subtitle} ${m.keywords}`);
      if (score > 0) {
        out.push({
          id: m.id,
          category: 'menu',
          kindLabel: 'Menu',
          title: m.title,
          subtitle: m.subtitle,
          menuId: m.menuId,
          score: score + 5,
          onSelect: m.action,
        });
      }
    }

    // 10. Ruqyah categories
    for (const key of RUQYAH_CATEGORY_ORDER) {
      if (key === 'semua') continue;
      const cat = RUQYAH_CATALOG[key];
      const score = computeScore(queryNorm, cat.title, `${cat.shortLabel} ${cat.desc} ruqyah`);
      if (score > 0) {
        out.push({
          id: `ruqyah_${key}`,
          category: 'menu',
          kindLabel: 'Ruqyah',
          title: cat.title,
          subtitle: cat.desc,
          menuId: 'ruqyah',
          score,
          onSelect: onOpenRuqyah,
        });
      }
    }

    // 11. Tajwid rules
    for (const rule of TAJWID_SUMMARY) {
      const score = computeScore(queryNorm, rule.name, `${rule.letters} ${rule.desc} tajwid`);
      if (score > 0) {
        out.push({
          id: `tajwid_${rule.name}`,
          category: 'menu',
          kindLabel: 'Tajwid',
          title: `Tajwid: ${rule.name}`,
          subtitle: `${rule.letters} — ${rule.desc}`,
          arabic: rule.example,
          menuId: 'iqra',
          score,
          onSelect: () => onSelectTab('iqra'),
        });
      }
    }

    // 12. Panduan steps (Sholat, Umroh, Jenazah)
    (['sholat', 'umroh', 'jenazah'] as const).forEach((gid) => {
      const guide = GUIDE_CONTENTS[gid];
      for (const step of guide.steps) {
        const score = computeScore(
          queryNorm,
          step.title,
          `${step.desc} ${step.meaning || ''} ${step.latin || ''} ${guide.title}`
        );
        if (score >= 45) {
          out.push({
            id: `guide_${gid}_${step.title}`,
            category: 'menu',
            kindLabel: guide.title,
            title: step.title,
            subtitle: step.meaning || step.desc,
            arabic: step.arabic,
            menuId: gid,
            score: Math.min(score, 68),
            onSelect: () => onSelectTab(gid),
          });
        }
      }
    });

    out.sort((a, b) => b.score - a.score);
    return out;
  }, [
    queryNorm,
    trimmedQuery,
    surahList,
    surahByNo,
    currentSurah,
    onlineHits,
    doaItems,
    dzikirItems,
    menuEntries,
    onJumpToAyat,
    onOpenDoaOrDzikir,
    onSelectTab,
    onOpenRuqyah,
  ]);

  const counts = useMemo(() => {
    const map: Record<SearchFilterCategory, number> = {
      all: allResults.length,
      quran: 0,
      doa: 0,
      dzikir: 0,
      kisah: 0,
      menu: 0,
    };
    for (const r of allResults) map[r.category] += 1;
    return map;
  }, [allResults]);

  const visibleResults = useMemo(() => {
    const filtered =
      category === 'all' ? allResults : allResults.filter((r) => r.category === category);
    return filtered.slice(0, 40);
  }, [allResults, category]);

  useEffect(() => {
    setActiveIndex(0);
  }, [queryNorm, category]);

  const handleSelectResult = (item: UnifiedSearchResult) => {
    item.onSelect();
    onClose();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!visibleResults.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => {
        const next = Math.min(prev + 1, visibleResults.length - 1);
        const el = listRef.current?.querySelector(`[data-idx="${next}"]`);
        el?.scrollIntoView({ block: 'nearest' });
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => {
        const next = Math.max(prev - 1, 0);
        const el = listRef.current?.querySelector(`[data-idx="${next}"]`);
        el?.scrollIntoView({ block: 'nearest' });
        return next;
      });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = visibleResults[activeIndex] || visibleResults[0];
      if (picked) handleSelectResult(picked);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center p-3 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-14 bg-slate-950/55 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian Live LenteraAyat"
    >
      <div
        className="w-full max-w-[680px] max-h-[84dvh] flex flex-col rounded-[28px] border-2 border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden animate-modal-rise"
        style={{ boxShadow: '0 24px 60px rgba(15, 23, 42, 0.34), var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Live Search Input */}
        <div className="shrink-0 p-3.5 sm:p-4 border-b border-[var(--border-subtle)] bg-[var(--surface-strong)] space-y-3">
          <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[var(--border-subtle)] focus-within:border-[var(--primary)] bg-[var(--surface)] px-3.5 py-2.5 transition">
            <span className="la-icon-tile la-tile-quran w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" strokeWidth={2.5} />
            </span>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Cari ayat, surat, doa, dzikir, kisah, bekam..."
              className="flex-1 min-w-0 bg-transparent text-[14px] sm:text-[15px] font-medium text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none"
              autoComplete="off"
              spellCheck={false}
            />
            {onlineLoading && (
              <Loader2 className="w-4 h-4 text-[var(--primary-ink)] animate-spin shrink-0" />
            )}
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                aria-label="Hapus kata kunci"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              aria-label="Tutup pencarian"
            >
              Esc
            </button>
          </div>

          {/* Live Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {FILTER_TABS.map((t) => {
              const active = category === t.id;
              const count = queryNorm ? counts[t.id] : 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCategory(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold whitespace-nowrap transition cursor-pointer border ${
                    active
                      ? 'bg-[var(--primary)] text-white border-transparent shadow-sm'
                      : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)] hover:border-[var(--primary)]'
                  }`}
                >
                  <span>{t.label}</span>
                  {queryNorm && count > 0 && (
                    <span
                      className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold inline-flex items-center justify-center ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Search Results Body */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2.5">
          {!queryNorm ? (
            <div className="space-y-5 py-2">
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-1">
                  Pencarian Populer
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_SUGGESTIONS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setQuery(chip);
                        inputRef.current?.focus();
                      }}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-xs font-bold text-[var(--primary-ink)] hover:border-[var(--primary)] hover:-translate-y-0.5 transition cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-1">
                  Akses Cepat
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      menuId: 'quran',
                      title: "Al-Qur'an Digital",
                      sub: 'Cari surat & ayat 1–114',
                      action: () => onSelectTab('quran'),
                    },
                    {
                      menuId: 'doa',
                      title: 'Doa-Doa Harian',
                      sub: `${doaItems.length} bacaan doa tersedia`,
                      action: () => onSelectTab('doa'),
                    },
                    {
                      menuId: 'dzikir',
                      title: 'Dzikir & Wirid',
                      sub: `${dzikirItems.length} bacaan dzikir tersedia`,
                      action: () => onSelectTab('dzikir'),
                    },
                    {
                      menuId: 'bekam',
                      title: 'Sunnah Bekam',
                      sub: 'Jadwal 17, 19, 21 H & Log',
                      action: () => onSelectTab('bekam'),
                    },
                  ].map((qItem) => {
                    const palette = getMenuPalette(qItem.menuId);
                    return (
                      <button
                        key={qItem.menuId}
                        type="button"
                        onClick={() => {
                          qItem.action();
                          onClose();
                        }}
                        className="flex items-center gap-3 p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] text-left transition cursor-pointer group"
                      >
                        <span
                          className={`la-icon-tile ${palette.tileClass} w-10 h-10 rounded-xl flex items-center justify-center shrink-0`}
                        >
                          {renderResultIcon(qItem.menuId)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-[var(--ink)] truncate">
                            {qItem.title}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] truncate">
                            {qItem.sub}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] group-hover:text-[var(--primary-ink)] group-hover:translate-x-0.5 transition shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-center text-[var(--ink-muted)] pt-1">
                Tip: ketik langsung nomor ayat seperti <span className="font-bold text-[var(--primary-ink)]">2:255</span> atau <span className="font-bold text-[var(--primary-ink)]">Al-Kahfi 10</span>.
              </p>
            </div>
          ) : visibleResults.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 pb-1 text-[11px] text-[var(--ink-muted)]">
                <span>
                  Menampilkan <strong className="text-[var(--ink)]">{visibleResults.length}</strong>{' '}
                  hasil live untuk &ldquo;{trimmedQuery}&rdquo;
                </span>
                {onlineLoading && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--primary-ink)]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Mencari ayat...
                  </span>
                )}
              </div>

              {visibleResults.map((item, idx) => {
                const palette = getMenuPalette(item.menuId);
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    data-idx={idx}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelectResult(item)}
                    className={`w-full flex items-start gap-3 p-3 rounded-2xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <span
                      className={`la-icon-tile ${palette.tileClass} w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      {renderResultIcon(item.menuId)}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md text-white shrink-0"
                            style={{ background: palette.ribbonHex }}
                          >
                            {item.kindLabel}
                          </span>
                          <span className="text-[13.5px] font-bold text-[var(--ink)] truncate">
                            <HighlightedText text={item.title} query={trimmedQuery} />
                          </span>
                        </div>
                        {item.arabic && (
                          <span
                            dir="rtl"
                            className="font-arabic text-base text-[var(--arab-ink)] shrink-0 max-w-[120px] truncate hidden sm:inline"
                          >
                            {item.arabic}
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] leading-snug text-[var(--ink-muted)] line-clamp-2">
                        <HighlightedText text={item.subtitle} query={trimmedQuery} />
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : onlineLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-[var(--ink-muted)]">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--primary-ink)]" />
              <p className="text-xs font-semibold">
                Mencari ayat, doa, dan dzikir untuk &ldquo;{trimmedQuery}&rdquo;...
              </p>
            </div>
          ) : (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-center">
              <span className="la-icon-tile la-tile-terracotta w-12 h-12 rounded-2xl flex items-center justify-center">
                <SearchX className="w-6 h-6" />
              </span>
              <p className="font-display text-base font-bold text-[var(--ink)] mt-1">
                Tidak ada hasil untuk &ldquo;{trimmedQuery}&rdquo;
              </p>
              <p className="text-xs text-[var(--ink-muted)] max-w-xs">
                Coba kata kunci lain seperti nama surat, nomor ayat (2:255), nama doa, dzikir, atau menu.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
