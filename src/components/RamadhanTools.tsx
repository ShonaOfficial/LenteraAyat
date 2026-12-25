import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Copy,
  HandHeart,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Wallet,
} from 'lucide-react';

type ZakatType = 'fitrah' | 'maal' | 'profesi' | 'fidyah';

const QADHA_STORAGE_KEY = 'lentera_ramadhan_qadha_v1';
const AMALAN_STORAGE_KEY = 'lentera_ramadhan_amalan_v1';

const IDR_FMT = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

function fmtRp(value: number): string {
  return IDR_FMT.format(Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));
}

function parseNum(raw: string): number {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const RAMADHAN_DOAS = [
  {
    id: 'niat_puasa',
    title: 'Niat Puasa Ramadhan (Harian)',
    note: 'Dibaca pada malam hari hingga sebelum terbit fajar (Subuh).',
    arabic: 'نَوَيْتُ صَوْمَ غَدٍ عَنْ أَدَاءِ فَرْضِ شَهْرِ رَمَضَانَ هٰذِهِ السَّنَةِ لِلّٰهِ تَعَالَى',
    latin: "Nawaitu shauma ghadin 'an ada'i fardhi syahri ramadhana hadzihis sanati lillahi ta'ala.",
    meaning:
      'Saya niat berpuasa esok hari untuk menunaikan kewajiban bulan Ramadhan tahun ini karena Allah Ta’ala.',
  },
  {
    id: 'buka_shahih',
    title: 'Doa Berbuka Puasa (HR. Abu Daud)',
    note: 'Dibaca saat telah membatalkan puasa dengan air atau kurma.',
    arabic: 'ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوْقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللّٰهُ',
    latin: "Dzahabaz zhama'u wabtallatil 'uruqu wa tsabatal ajru insya Allah.",
    meaning:
      'Telah hilang rasa haus, urat-urat telah basah, dan pahala telah ditetapkan, insya Allah.',
  },
  {
    id: 'buka_umum',
    title: 'Doa Berbuka Puasa (Riwayat Umum)',
    note: 'Bacaan doa berbuka yang juga masyhur diamalkan masyarakat.',
    arabic: 'اَللّٰهُمَّ لَكَ صُمْتُ وَبِكَ آمَنْتُ وَعَلَى رِزْقِكَ أَفْطَرْتُ بِرَحْمَتِكَ يَا أَرْحَمَ الرَّاحِمِيْنَ',
    latin:
      "Allahumma laka shumtu wa bika amantu wa 'ala rizqika afthartu birahmatika ya arhamar rahimin.",
    meaning:
      'Ya Allah, karena-Mu aku berpuasa, kepada-Mu aku beriman, dan dengan rezeki-Mu aku berbuka, dengan rahmat-Mu wahai Yang Maha Penyayang.',
  },
  {
    id: 'lailatul_qadar',
    title: 'Doa Malam Lailatul Qadar',
    note: 'Dianjurkan diperbanyak pada sepuluh malam terakhir Ramadhan.',
    arabic: 'اَللّٰهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّيْ',
    latin: "Allahumma innaka 'afuwwun tuhibbul 'afwa fa'fu 'anni.",
    meaning:
      'Ya Allah, sesungguhnya Engkau Maha Pemaaf dan mencintai pemaafan, maka maafkanlah aku.',
  },
  {
    id: 'niat_tarawih',
    title: 'Niat Sholat Tarawih (Sendiri)',
    note: 'Tambahkan "ma’muman" jika berjamaah sebagai makmum.',
    arabic: 'أُصَلِّيْ سُنَّةَ التَّرَاوِيْحِ رَكْعَتَيْنِ مُسْتَقْبِلَ الْقِبْلَةِ لِلّٰهِ تَعَالَى',
    latin: "Ushalli sunnatat tarawihi rak'ataini mustaqbilal qiblati lillahi ta'ala.",
    meaning: 'Saya niat sholat sunnah Tarawih dua rakaat menghadap kiblat karena Allah Ta’ala.',
  },
  {
    id: 'niat_witir',
    title: 'Niat Sholat Witir (1 Rakaat Penutup)',
    note: 'Penutup sholat malam setelah Tarawih atau Tahajud.',
    arabic: 'أُصَلِّيْ سُنَّةَ الْوِتْرِ رَكْعَةً مُسْتَقْبِلَ الْقِبْلَةِ لِلّٰهِ تَعَالَى',
    latin: "Ushalli sunnatal witri rak'atan mustaqbilal qiblati lillahi ta'ala.",
    meaning: 'Saya niat sholat sunnah Witir satu rakaat menghadap kiblat karena Allah Ta’ala.',
  },
];

const DAILY_AMALAN_ITEMS = [
  { id: 'sahur', label: 'Makan sahur & niat puasa', group: 'Pagi' },
  { id: 'subuh', label: 'Sholat Subuh tepat waktu', group: 'Pagi' },
  { id: 'dzikir_pagi', label: 'Dzikir pagi & doa kebaikan', group: 'Pagi' },
  { id: 'tilawah', label: "Tilawah Al-Qur'an harian", group: 'Ibadah' },
  { id: 'sedekah', label: 'Sedekah atau berbagi kebaikan', group: 'Ibadah' },
  { id: 'dhuha', label: 'Sholat Dhuha (2–4 rakaat)', group: 'Siang' },
  { id: 'dzuhur_ashar', label: 'Sholat Dzuhur & Ashar tepat waktu', group: 'Siang' },
  { id: 'dzikir_petang', label: 'Dzikir petang & istighfar menjelang buka', group: 'Petang' },
  { id: 'buka_maghrib', label: 'Berbuka tepat waktu & Sholat Maghrib', group: 'Petang' },
  { id: 'isya_tarawih', label: 'Sholat Isya, Tarawih & Witir', group: 'Malam' },
];

const ASNAF_LIST = [
  { name: 'Fakir', desc: 'Tidak memiliki harta dan pekerjaan untuk memenuhi kebutuhan pokok.' },
  { name: 'Miskin', desc: 'Memiliki penghasilan namun belum mencukupi kebutuhan dasar.' },
  { name: 'Amil', desc: 'Pengelola dan penyalur zakat yang ditunjuk secara sah.' },
  { name: 'Muallaf', desc: 'Orang yang baru masuk Islam dan membutuhkan penguatan.' },
  { name: 'Riqab', desc: 'Hamba sahaya atau pembebasan dari perbudakan/penindasan.' },
  { name: 'Gharimin', desc: 'Orang yang berutang untuk kebutuhan dasar dan tak mampu melunasi.' },
  { name: 'Fisabilillah', desc: 'Pejuang di jalan Allah (dakwah, pendidikan, kemaslahatan).' },
  { name: 'Ibnu Sabil', desc: 'Musafir yang kehabisan bekal dalam perjalanan kebaikan.' },
];

interface ZakatCalculatorPanelProps {
  initialSubTab?: ZakatType;
}

export function ZakatCalculatorPanel({ initialSubTab = 'fitrah' }: ZakatCalculatorPanelProps) {
  const [subTab, setSubTab] = useState<ZakatType>(initialSubTab);
  const [copied, setCopied] = useState(false);
  const [showRef, setShowRef] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Zakat Fitrah state
  const [fitrahPeople, setFitrahPeople] = useState('1');
  const [fitrahMode, setFitrahMode] = useState<'beras' | 'nominal'>('beras');
  const [ricePrice, setRicePrice] = useState('15000');
  const [fitrahKgPerPerson, setFitrahKgPerPerson] = useState('2.5');
  const [fitrahNominal, setFitrahNominal] = useState('45000');

  // Shared gold price for nisab (85g)
  const [goldPricePerGram, setGoldPricePerGram] = useState('1500000');

  // Zakat Maal state
  const [maalSavings, setMaalSavings] = useState('0');
  const [maalInvestments, setMaalInvestments] = useState('0');
  const [maalGoldGrams, setMaalGoldGrams] = useState('0');
  const [maalReceivables, setMaalReceivables] = useState('0');
  const [maalDebt, setMaalDebt] = useState('0');

  // Zakat Profesi state
  const [profesiPeriod, setProfesiPeriod] = useState<'bulanan' | 'tahunan'>('bulanan');
  const [profesiSalary, setProfesiSalary] = useState('0');
  const [profesiBonus, setProfesiBonus] = useState('0');
  const [profesiExpenses, setProfesiExpenses] = useState('0');

  // Fidyah state
  const [fidyahDays, setFidyahDays] = useState('1');
  const [fidyahMealPrice, setFidyahMealPrice] = useState('30000');

  const goldPrice = parseNum(goldPricePerGram) || 1500000;
  const nisabTahunan = goldPrice * 85;
  const nisabBulanan = nisabTahunan / 12;

  const fitrahResult = useMemo(() => {
    const people = Math.max(0, Math.floor(parseNum(fitrahPeople)));
    const kgEach = parseNum(fitrahKgPerPerson) || 2.5;
    const totalKg = people * kgEach;
    const totalRp =
      fitrahMode === 'beras'
        ? totalKg * parseNum(ricePrice)
        : people * parseNum(fitrahNominal);
    return { people, kgEach, totalKg, totalRp };
  }, [fitrahPeople, fitrahMode, ricePrice, fitrahKgPerPerson, fitrahNominal]);

  const maalResult = useMemo(() => {
    const goldValue = parseNum(maalGoldGrams) * goldPrice;
    const totalAssets =
      parseNum(maalSavings) +
      parseNum(maalInvestments) +
      goldValue +
      parseNum(maalReceivables);
    const netWealth = Math.max(0, totalAssets - parseNum(maalDebt));
    const eligible = netWealth >= nisabTahunan;
    const zakat = eligible ? netWealth * 0.025 : 0;
    const gap = Math.max(0, nisabTahunan - netWealth);
    return { goldValue, totalAssets, netWealth, eligible, zakat, gap };
  }, [maalSavings, maalInvestments, maalGoldGrams, maalReceivables, maalDebt, goldPrice, nisabTahunan]);

  const profesiResult = useMemo(() => {
    const gross = parseNum(profesiSalary) + parseNum(profesiBonus);
    const net = Math.max(0, gross - parseNum(profesiExpenses));
    const nisabTarget = profesiPeriod === 'bulanan' ? nisabBulanan : nisabTahunan;
    const eligible = net >= nisabTarget;
    const zakat = eligible ? net * 0.025 : 0;
    const annualZakat = profesiPeriod === 'bulanan' ? zakat * 12 : zakat;
    return { gross, net, nisabTarget, eligible, zakat, annualZakat };
  }, [profesiPeriod, profesiSalary, profesiBonus, profesiExpenses, nisabBulanan, nisabTahunan]);

  const fidyahResult = useMemo(() => {
    const days = Math.max(0, Math.floor(parseNum(fidyahDays)));
    const mealPrice = parseNum(fidyahMealPrice);
    const totalRp = days * mealPrice;
    return { days, mealPrice, totalRp };
  }, [fidyahDays, fidyahMealPrice]);

  const summaryText = useMemo(() => {
    if (subTab === 'fitrah') {
      return `Perhitungan Zakat Fitrah\nJumlah Jiwa: ${fitrahResult.people} orang\nTotal Beras: ${fitrahResult.totalKg.toLocaleString('id-ID')} kg\nTotal Uang: ${fmtRp(fitrahResult.totalRp)}`;
    }
    if (subTab === 'maal') {
      return `Perhitungan Zakat Maal\nHarta Bersih: ${fmtRp(maalResult.netWealth)}\nNisab (85g emas): ${fmtRp(nisabTahunan)}\nStatus: ${maalResult.eligible ? 'Wajib Zakat' : 'Belum Mencapai Nisab'}\nZakat (2,5%): ${fmtRp(maalResult.zakat)}`;
    }
    if (subTab === 'profesi') {
      return `Perhitungan Zakat Penghasilan (${profesiPeriod})\nPenghasilan Bersih: ${fmtRp(profesiResult.net)}\nNisab: ${fmtRp(profesiResult.nisabTarget)}\nStatus: ${profesiResult.eligible ? 'Wajib Zakat' : 'Belum Mencapai Nisab'}\nZakat (2,5%): ${fmtRp(profesiResult.zakat)}`;
    }
    return `Perhitungan Fidyah Puasa\nJumlah Hari: ${fidyahResult.days} hari\nBiaya per Hari: ${fmtRp(fidyahResult.mealPrice)}\nTotal Fidyah: ${fmtRp(fidyahResult.totalRp)}`;
  }, [subTab, fitrahResult, maalResult, profesiResult, profesiPeriod, fidyahResult, nisabTahunan]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in some browsers
    }
  };

  return (
    <div className="space-y-4">
      <section
        className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 space-y-5"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--primary-ink)]">
              Kalkulator Zakat &amp; Fidyah
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Hitung Zakat Fitrah, Zakat Maal, Zakat Penghasilan, dan Fidyah secara cepat sesuai nisab emas 85 gram.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] px-3 py-1.5 text-xs font-bold text-[var(--primary-ink)] cursor-pointer transition shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Disalin' : 'Salin Hasil'}
          </button>
        </div>

        {/* Zakat Sub-tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: 'fitrah' as ZakatType, label: 'Zakat Fitrah', Icon: HandHeart },
            { id: 'maal' as ZakatType, label: 'Zakat Maal', Icon: Coins },
            { id: 'profesi' as ZakatType, label: 'Zakat Profesi', Icon: Wallet },
            { id: 'fidyah' as ZakatType, label: 'Fidyah', Icon: Calculator },
          ].map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-bold cursor-pointer transition ${
                  active
                    ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {label}
              </button>
            );
          })}
        </div>

        {/* ZAKAT FITRAH */}
        {subTab === 'fitrah' && (
          <div className="grid md:grid-cols-[1.25fr_1fr] gap-5 items-start">
            <div className="space-y-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFitrahMode('beras')}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold cursor-pointer transition ${
                    fitrahMode === 'beras'
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary-ink)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  Hitung per Kg Beras
                </button>
                <button
                  type="button"
                  onClick={() => setFitrahMode('nominal')}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold cursor-pointer transition ${
                    fitrahMode === 'nominal'
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary-ink)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  Nominal Paket / Jiwa
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">
                  Jumlah Jiwa (termasuk tanggungan keluarga)
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={fitrahPeople}
                  onChange={(e) => setFitrahPeople(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                />
              </label>

              {fitrahMode === 'beras' ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      Takaran Beras / Jiwa (kg)
                    </span>
                    <select
                      value={fitrahKgPerPerson}
                      onChange={(e) => setFitrahKgPerPerson(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep cursor-pointer tabular-nums"
                    >
                      <option value="2.5">2,5 kg (standar Indonesia)</option>
                      <option value="2.7">2,7 kg (cadangan aman)</option>
                      <option value="3">3,0 kg</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      Harga Beras / kg (Rp)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={ricePrice}
                      onChange={(e) => setRicePrice(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                    />
                  </label>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      Nominal Zakat Fitrah / Jiwa (Rp)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={fitrahNominal}
                      onChange={(e) => setFitrahNominal(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {['40000', '45000', '47000', '50000'].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setFitrahNominal(amt)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-2.5 py-1 text-[11px] font-bold text-[var(--primary-ink)] cursor-pointer tabular-nums"
                      >
                        {fmtRp(Number(amt))}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="hero-pattern rounded-2xl p-5 text-white border border-[#1d5e4c] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-goldLight">
                Total Zakat Fitrah
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-goldLight tabular-nums">
                {fmtRp(fitrahResult.totalRp)}
              </p>
              <div className="pt-2 border-t border-white/15 space-y-1 text-xs text-emerald-50/90 tabular-nums">
                <p>
                  Setara beras:{' '}
                  <strong className="text-white">
                    {fitrahResult.totalKg.toLocaleString('id-ID')} kg
                  </strong>
                </p>
                <p>
                  Untuk <strong className="text-white">{fitrahResult.people} jiwa</strong> (
                  {fitrahResult.kgEach.toLocaleString('id-ID')} kg/jiwa)
                </p>
              </div>
              <p className="text-[11px] text-emerald-100/80 leading-relaxed pt-1">
                Waktu utama pembayaran dimulai sejak awal Ramadhan hingga sebelum Sholat Idul Fitri.
              </p>
            </div>
          </div>
        )}

        {/* ZAKAT MAAL */}
        {subTab === 'maal' && (
          <div className="grid md:grid-cols-[1.25fr_1fr] gap-5 items-start">
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Uang Tunai &amp; Tabungan (Rp)</span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={maalSavings}
                    onChange={(e) => setMaalSavings(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Deposito / Investasi (Rp)</span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={maalInvestments}
                    onChange={(e) => setMaalInvestments(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Emas yang Dimiliki (gram)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={maalGoldGrams}
                    onChange={(e) => setMaalGoldGrams(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Piutang Lancar (Rp)</span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={maalReceivables}
                    onChange={(e) => setMaalReceivables(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Hutang Jatuh Tempo (Rp)</span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={maalDebt}
                    onChange={(e) => setMaalDebt(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Harga Emas / gram (Rp)</span>
                  <input
                    type="number"
                    min={100000}
                    step={10000}
                    value={goldPricePerGram}
                    onChange={(e) => setGoldPricePerGram(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Syarat wajib: harta bersih telah mencapai nisab <strong>85 gram emas</strong> ({fmtRp(nisabTahunan)}) dan dimiliki selama 1 tahun hijriah (haul).
              </p>
            </div>

            <div className="hero-pattern rounded-2xl p-5 text-white border border-[#1d5e4c] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-goldLight">
                {maalResult.eligible ? 'Wajib Zakat Maal (2,5%)' : 'Belum Mencapai Nisab'}
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-goldLight tabular-nums">
                {fmtRp(maalResult.zakat)}
              </p>
              <div className="pt-2 border-t border-white/15 space-y-1 text-xs text-emerald-50/90 tabular-nums">
                <p>
                  Harta bersih: <strong className="text-white">{fmtRp(maalResult.netWealth)}</strong>
                </p>
                <p>
                  Nilai emas: <strong className="text-white">{fmtRp(maalResult.goldValue)}</strong>
                </p>
                <p>
                  Nisab (85g): <strong className="text-white">{fmtRp(nisabTahunan)}</strong>
                </p>
                {!maalResult.eligible && (
                  <p className="text-amber-200 pt-1">
                    Kurang {fmtRp(maalResult.gap)} lagi untuk mencapai nisab.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ZAKAT PROFESI */}
        {subTab === 'profesi' && (
          <div className="grid md:grid-cols-[1.25fr_1fr] gap-5 items-start">
            <div className="space-y-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProfesiPeriod('bulanan')}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold cursor-pointer transition ${
                    profesiPeriod === 'bulanan'
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary-ink)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  Per Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setProfesiPeriod('tahunan')}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold cursor-pointer transition ${
                    profesiPeriod === 'tahunan'
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary-ink)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  Per Tahun
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Gaji / Penghasilan {profesiPeriod === 'bulanan' ? 'Bulanan' : 'Tahunan'} (Rp)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={profesiSalary}
                    onChange={(e) => setProfesiSalary(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Bonus / Pendapatan Lain (Rp)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={profesiBonus}
                    onChange={(e) => setProfesiBonus(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Kebutuhan Pokok &amp; Cicilan (Rp)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={profesiExpenses}
                    onChange={(e) => setProfesiExpenses(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">Harga Emas / gram (Rp)</span>
                  <input
                    type="number"
                    min={100000}
                    step={10000}
                    value={goldPricePerGram}
                    onChange={(e) => setGoldPricePerGram(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Nisab {profesiPeriod === 'bulanan' ? 'bulanan (85g ÷ 12)' : 'tahunan (85g)'}:{' '}
                <strong>{fmtRp(profesiResult.nisabTarget)}</strong>.
              </p>
            </div>

            <div className="hero-pattern rounded-2xl p-5 text-white border border-[#1d5e4c] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-goldLight">
                {profesiResult.eligible ? 'Wajib Zakat Profesi (2,5%)' : 'Belum Mencapai Nisab'}
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-goldLight tabular-nums">
                {fmtRp(profesiResult.zakat)}
              </p>
              <div className="pt-2 border-t border-white/15 space-y-1 text-xs text-emerald-50/90 tabular-nums">
                <p>
                  Penghasilan bersih: <strong className="text-white">{fmtRp(profesiResult.net)}</strong>
                </p>
                {profesiPeriod === 'bulanan' && profesiResult.eligible && (
                  <p>
                    Estimasi setahun: <strong className="text-white">{fmtRp(profesiResult.annualZakat)}</strong>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* FIDYAH */}
        {subTab === 'fidyah' && (
          <div className="grid md:grid-cols-[1.25fr_1fr] gap-5 items-start">
            <div className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--ink)]">
                  Jumlah Hari Puasa yang Ditinggalkan
                </span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={fidyahDays}
                  onChange={(e) => setFidyahDays(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                />
              </label>
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    Biaya 1 Porsi Makan / Hari (Rp)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={fidyahMealPrice}
                    onChange={(e) => setFidyahMealPrice(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['25000', '30000', '45000', '60000'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setFidyahMealPrice(amt)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-2.5 py-1 text-[11px] font-bold text-[var(--primary-ink)] cursor-pointer tabular-nums"
                    >
                      {fmtRp(Number(amt))}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Fidyah wajib bagi lansia lemah, sakit menahun, atau ibu hamil/menyusui sesuai pendapat ulama bila tidak mampu mengganti puasa (qadha).
              </p>
            </div>

            <div className="hero-pattern rounded-2xl p-5 text-white border border-[#1d5e4c] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-goldLight">
                Total Fidyah Puasa
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-goldLight tabular-nums">
                {fmtRp(fidyahResult.totalRp)}
              </p>
              <div className="pt-2 border-t border-white/15 space-y-1 text-xs text-emerald-50/90 tabular-nums">
                <p>
                  Untuk <strong className="text-white">{fidyahResult.days} hari</strong> puasa
                </p>
                <p>
                  Setara memberi makan{' '}
                  <strong className="text-white">{fidyahResult.days} orang miskin</strong>
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Collapsible Reference: Niat Zakat Fitrah & 8 Asnaf */}
      <section
        className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl overflow-hidden"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <button
          type="button"
          onClick={() => setShowRef((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--surface)]/50 transition"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-goldAccent shrink-0" />
            <span className="text-sm font-extrabold text-[var(--primary-ink)]">
              Niat Zakat Fitrah &amp; 8 Golongan Penerima (Asnaf)
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--ink-muted)] transition-transform ${
              showRef ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showRef && (
          <div className="px-5 pb-5 pt-1 space-y-4 border-t border-[var(--border-subtle)]">
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 space-y-1.5">
              <p className="text-xs font-extrabold text-[var(--primary-ink)]">
                Niat Zakat Fitrah (Untuk Diri Sendiri)
              </p>
              <p
                dir="rtl"
                className="font-arabic text-2xl leading-[1.9] text-right text-[var(--arab-ink)]"
              >
                نَوَيْتُ أَنْ أُخْرِجَ زَكَاةَ الْفِطْرِ عَنْ نَفْسِيْ فَرْضًا لِلّٰهِ تَعَالَى
              </p>
              <p className="text-xs italic font-semibold text-[var(--primary-ink)]">
                Nawaitu an ukhrija zakatal fithri &lsquo;an nafsi fardhan lillahi ta&rsquo;ala.
              </p>
              <p className="text-xs text-[var(--arti-ink)]">
                &ldquo;Saya niat mengeluarkan zakat fitrah untuk diriku sendiri, fardhu karena Allah Ta’ala.&rdquo;
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {ASNAF_LIST.map((item, idx) => (
                <div
                  key={item.name}
                  className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-3"
                >
                  <p className="text-xs font-extrabold text-[var(--primary-ink)]">
                    {idx + 1}. {item.name}
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

interface QadhaTrackerPanelProps {
  onOpenFidyah: () => void;
}

export function QadhaTrackerPanel({ onOpenFidyah }: QadhaTrackerPanelProps) {
  const [state, setState] = useState<{ owed: number; paid: number }>(() => {
    try {
      const saved = localStorage.getItem(QADHA_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { owed?: number; paid?: number };
        return {
          owed: Math.max(0, Number(parsed.owed) || 0),
          paid: Math.max(0, Number(parsed.paid) || 0),
        };
      }
    } catch {
      // ignore storage errors
    }
    return { owed: 0, paid: 0 };
  });

  useEffect(() => {
    try {
      localStorage.setItem(QADHA_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const remaining = Math.max(0, state.owed - state.paid);
  const pct = state.owed > 0 ? Math.min(100, Math.round((state.paid / state.owed) * 100)) : 0;

  return (
    <section
      className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 space-y-5"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--primary-ink)]">
            Catatan Hutang Puasa (Qadha)
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Pantau jumlah hari puasa yang perlu diganti sebelum Ramadhan berikutnya. Tersimpan di perangkat Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setState({ owed: 0, paid: 0 })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 text-center space-y-2.5">
          <p className="text-xs font-bold text-[var(--ink-muted)]">Total Hutang</p>
          <p className="text-3xl font-extrabold text-[var(--primary-ink)] tabular-nums">
            {state.owed}
          </p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                setState((p) => {
                  const nextOwed = Math.max(0, p.owed - 1);
                  return { owed: nextOwed, paid: Math.min(p.paid, nextOwed) };
                })
              }
              className="w-9 h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] flex items-center justify-center cursor-pointer hover:border-emeraldDeep"
              aria-label="Kurangi hutang puasa"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, owed: Math.min(365, p.owed + 1) }))}
              className="w-9 h-9 rounded-xl bg-emeraldDeep text-white flex items-center justify-center cursor-pointer hover:bg-emeraldDark"
              aria-label="Tambah hutang puasa"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 text-center space-y-2.5">
          <p className="text-xs font-bold text-[var(--ink-muted)]">Sudah Diqadha</p>
          <p className="text-3xl font-extrabold text-emerald-500 tabular-nums">{state.paid}</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, paid: Math.max(0, p.paid - 1) }))}
              className="w-9 h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] flex items-center justify-center cursor-pointer hover:border-emeraldDeep"
              aria-label="Kurangi qadha selesai"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setState((p) => ({ ...p, paid: Math.min(p.owed, p.paid + 1) }))
              }
              disabled={state.paid >= state.owed}
              className="px-3.5 h-9 rounded-xl bg-[#0d7c49] hover:bg-[#0a663b] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
            >
              Bayar +1
            </button>
          </div>
        </div>

        <div className="hero-pattern rounded-2xl border border-[#1d5e4c] p-4 text-center text-white flex flex-col justify-center space-y-1">
          <p className="text-xs font-bold text-goldLight">Sisa Hari</p>
          <p className="text-4xl font-extrabold tabular-nums">{remaining}</p>
          <p className="text-[11px] text-emerald-100/80">
            {state.owed === 0
              ? 'Belum ada catatan hutang'
              : remaining === 0
                ? 'Alhamdulillah, semua lunas!'
                : `${pct}% sudah terbayar`}
          </p>
        </div>
      </div>

      <div className="w-full h-2.5 rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-subtle)]">
        <div
          className="h-full bg-[#0d7c49] rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--arti-ink)]">
          Tidak mampu mengganti puasa karena kondisi tertentu? Hitung estimasi fidyah Anda.
        </p>
        <button
          type="button"
          onClick={onOpenFidyah}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer shrink-0"
        >
          <Calculator className="w-3.5 h-3.5" />
          Hitung Fidyah
        </button>
      </div>
    </section>
  );
}

export function RamadhanDoaPanel() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (doa: (typeof RAMADHAN_DOAS)[number]) => {
    try {
      await navigator.clipboard.writeText(
        `${doa.title}\n${doa.arabic}\n${doa.latin}\nArtinya: ${doa.meaning}`
      );
      setCopiedId(doa.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-3.5">
      {RAMADHAN_DOAS.map((doa) => (
        <article
          key={doa.id}
          className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 space-y-3"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--primary-ink)]">
                {doa.title}
              </h3>
              <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5">{doa.note}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(doa)}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] cursor-pointer shrink-0"
            >
              {copiedId === doa.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedId === doa.id ? 'Disalin' : 'Salin'}
            </button>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 space-y-1.5">
            <p
              dir="rtl"
              className="font-arabic text-2xl sm:text-[26px] leading-[1.9] text-right text-[var(--arab-ink)]"
            >
              {doa.arabic}
            </p>
            <p className="text-xs italic font-bold text-[var(--primary-ink)]">{doa.latin}</p>
            <p className="text-xs text-[var(--arti-ink)]">&ldquo;{doa.meaning}&rdquo;</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function RamadhanAmalanPanel() {
  const todayKey = getTodayKey();
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(AMALAN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { date?: string; items?: Record<string, boolean> };
        if (parsed.date === todayKey && parsed.items) {
          return parsed.items;
        }
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        AMALAN_STORAGE_KEY,
        JSON.stringify({ date: todayKey, items: checked })
      );
    } catch {
      // ignore storage errors
    }
  }, [todayKey, checked]);

  const doneCount = DAILY_AMALAN_ITEMS.filter((it) => checked[it.id]).length;
  const pct = Math.round((doneCount / DAILY_AMALAN_ITEMS.length) * 100);

  return (
    <section
      className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 space-y-4"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--primary-ink)]">
            Checklist Amalan Harian Ramadhan
          </h2>
          <p className="text-xs text-[var(--ink-muted)] tabular-nums">
            {doneCount} dari {DAILY_AMALAN_ITEMS.length} amalan selesai ({pct}%) &bull; {todayKey}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setChecked({})}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Hari Ini
        </button>
      </div>

      <div className="w-full h-2.5 rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-subtle)]">
        <div
          className="h-full bg-[#0d7c49] rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <ul className="grid sm:grid-cols-2 gap-2.5">
        {DAILY_AMALAN_ITEMS.map((item) => {
          const done = Boolean(checked[item.id]);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setChecked((p) => ({ ...p, [item.id]: !p[item.id] }))}
                className={`w-full rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition ${
                  done
                    ? 'bg-emeraldDeep text-white border-emeraldDeep'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-[13px] font-bold truncate">{item.label}</p>
                  <p
                    className={`text-[10.5px] font-semibold ${
                      done ? 'text-goldLight' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {item.group}
                  </p>
                </div>
                {done ? (
                  <CheckCircle2 className="w-5 h-5 text-goldLight shrink-0" />
                ) : (
                  <span className="w-5 h-5 rounded-full border border-[var(--border-strong)] shrink-0" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
