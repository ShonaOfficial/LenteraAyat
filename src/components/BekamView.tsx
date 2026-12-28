import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Droplets,
  Info,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { STORAGE_KEYS } from '../data/constants';
import { readJsonStorage, writeJsonStorage } from '../utils/helpers';
import {
  buildSunnahBekamSchedule,
  formatMasehiLong,
  getHijriDate,
  getLocalTodayMidday,
  isPriorityBekamWeekday,
  isSunnahBekamDay,
  parseDateInputKey,
  toDateInputKey,
  type SunnahBekamEntry,
} from '../utils/hijriCalendar';

interface BekamViewProps {
  onBack: () => void;
  onToast?: (msg: string) => void;
}

type BekamTab = 'jadwal' | 'log' | 'panduan';
type BekamType = 'basah' | 'kering' | 'luncur';

interface BekamLogEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  type: BekamType;
  points: string[];
  notes: string;
  createdAt: number;
}

interface BekamPrefs {
  hijriOffset: number; // -2..+2
}

const BEKAM_TYPE_LABELS: Record<BekamType, string> = {
  basah: 'Bekam Basah (Hijamah)',
  kering: 'Bekam Kering',
  luncur: 'Bekam Luncur',
};

const SUNNAH_POINTS = [
  { name: 'Al-Kahil', desc: 'Punuk / pangkal leher belakang (tulang C7–T1)' },
  { name: "Al-Akhda'ain", desc: 'Dua urat sisi kanan & kiri leher bagian belakang' },
  { name: 'Ummul Mughits', desc: 'Ubun-ubun / puncak kepala' },
  { name: 'Qomahduwah', desc: 'Bagian belakang kepala di atas tengkuk' },
  { name: 'Al-Katifain', desc: 'Kedua bahu kanan & kiri' },
  { name: 'Punggung Bawah / Pinggang', desc: 'Area lumbal untuk pegal & kelelahan' },
  { name: 'Betis / Punggung Kaki', desc: 'Area tungkai bawah' },
] as const;

const OFFSET_OPTIONS = [-2, -1, 0, 1, 2] as const;
const RANGE_OPTIONS = [
  { value: 3, label: '3 Bln' },
  { value: 6, label: '6 Bln' },
  { value: 12, label: '12 Bln' },
] as const;

function makeId(): string {
  return `bk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getCountdownLabel(dayDiff: number): string {
  if (dayDiff === 0) return 'Hari Ini';
  if (dayDiff === 1) return 'Besok';
  if (dayDiff > 1) return `${dayDiff} hari lagi`;
  if (dayDiff === -1) return 'Kemarin';
  return `${Math.abs(dayDiff)} hari lalu`;
}

export function BekamView({ onBack, onToast }: BekamViewProps) {
  const [tab, setTab] = useState<BekamTab>('jadwal');
  const [monthsAhead, setMonthsAhead] = useState<number>(6);
  const [priorityOnly, setPriorityOnly] = useState(false);

  const [prefs, setPrefs] = useState<BekamPrefs>(() => {
    const saved = readJsonStorage<Partial<BekamPrefs>>(STORAGE_KEYS.BEKAM_PREFS, {});
    const offset = typeof saved.hijriOffset === 'number' ? Math.max(-2, Math.min(2, saved.hijriOffset)) : 0;
    return { hijriOffset: offset };
  });

  const [logs, setLogs] = useState<BekamLogEntry[]>(() => {
    const saved = readJsonStorage<BekamLogEntry[]>(STORAGE_KEYS.BEKAM_LOG, []);
    return Array.isArray(saved) ? saved : [];
  });

  // Log form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formDateKey, setFormDateKey] = useState(() => toDateInputKey(getLocalTodayMidday()));
  const [formType, setFormType] = useState<BekamType>('basah');
  const [formPoints, setFormPoints] = useState<string[]>(['Al-Kahil']);
  const [customPoint, setCustomPoint] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    writeJsonStorage(STORAGE_KEYS.BEKAM_PREFS, prefs);
  }, [prefs]);

  useEffect(() => {
    writeJsonStorage(STORAGE_KEYS.BEKAM_LOG, logs);
  }, [logs]);

  const today = useMemo(() => getLocalTodayMidday(), []);
  const todayHijri = useMemo(
    () => getHijriDate(today, prefs.hijriOffset),
    [today, prefs.hijriOffset]
  );

  const fullSchedule = useMemo(
    () =>
      buildSunnahBekamSchedule({
        monthsAhead,
        hijriOffset: prefs.hijriOffset,
        includeRecentDays: 0,
      }),
    [monthsAhead, prefs.hijriOffset]
  );

  const filteredSchedule = useMemo(
    () => (priorityOnly ? fullSchedule.filter((item) => item.isPriorityDay) : fullSchedule),
    [fullSchedule, priorityOnly]
  );

  // Group schedule neatly by Hijri month-year
  const groupedSchedule = useMemo(() => {
    const map = new Map<string, SunnahBekamEntry[]>();
    for (const item of filteredSchedule) {
      const k = item.hijri.monthYearLabel;
      const list = map.get(k);
      if (list) list.push(item);
      else map.set(k, [item]);
    }
    return Array.from(map.entries());
  }, [filteredSchedule]);

  const nextSunnah = fullSchedule[0] || null;
  const loggedDateSet = useMemo(() => new Set(logs.map((l) => l.dateKey)), [logs]);

  const sortedLogs = useMemo(
    () =>
      [...logs].sort((a, b) => {
        if (b.dateKey !== a.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return b.createdAt - a.createdAt;
      }),
    [logs]
  );

  const lastBekamDaysAgo = useMemo(() => {
    if (sortedLogs.length === 0) return null;
    const latest = parseDateInputKey(sortedLogs[0].dateKey);
    const diff = Math.round((today.getTime() - latest.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  }, [sortedLogs, today]);

  const thisMonthCount = useMemo(
    () =>
      fullSchedule.filter(
        (item) => item.hijri.month === todayHijri.month && item.hijri.year === todayHijri.year
      ).length,
    [fullSchedule, todayHijri]
  );

  const formHijri = useMemo(
    () => getHijriDate(parseDateInputKey(formDateKey), prefs.hijriOffset),
    [formDateKey, prefs.hijriOffset]
  );
  const formWeekdayPriority = useMemo(
    () => isPriorityBekamWeekday(parseDateInputKey(formDateKey).getDay()),
    [formDateKey]
  );

  const openNewLogForm = (dateKey?: string) => {
    setEditingId(null);
    setFormDateKey(dateKey || toDateInputKey(getLocalTodayMidday()));
    setFormType('basah');
    setFormPoints(['Al-Kahil']);
    setCustomPoint('');
    setFormNotes('');
    setFormOpen(true);
    setTab('log');
  };

  const openEditLogForm = (entry: BekamLogEntry) => {
    setEditingId(entry.id);
    setFormDateKey(entry.dateKey);
    setFormType(entry.type);
    setFormPoints(entry.points.length > 0 ? [...entry.points] : []);
    setCustomPoint('');
    setFormNotes(entry.notes);
    setFormOpen(true);
    setTab('log');
  };

  const togglePoint = (name: string) => {
    setFormPoints((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const addCustomPoint = () => {
    const trimmed = customPoint.trim();
    if (!trimmed) return;
    if (!formPoints.includes(trimmed)) {
      setFormPoints((prev) => [...prev, trimmed]);
    }
    setCustomPoint('');
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    const extra = customPoint.trim();
    const finalPoints =
      extra && !formPoints.includes(extra) ? [...formPoints, extra] : [...formPoints];

    if (editingId) {
      setLogs((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                dateKey: formDateKey,
                type: formType,
                points: finalPoints,
                notes: formNotes.trim(),
              }
            : item
        )
      );
      onToast?.('Log bekam diperbarui');
    } else {
      const next: BekamLogEntry = {
        id: makeId(),
        dateKey: formDateKey,
        type: formType,
        points: finalPoints,
        notes: formNotes.trim(),
        createdAt: Date.now(),
      };
      setLogs((prev) => [next, ...prev]);
      onToast?.('Log bekam tersimpan');
    }

    setFormOpen(false);
    setEditingId(null);
    setCustomPoint('');
  };

  const handleDeleteLog = (id: string) => {
    setLogs((prev) => prev.filter((item) => item.id !== id));
    setConfirmDeleteId(null);
    onToast?.('Log bekam dihapus');
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[960px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-[var(--ink)] flex items-center gap-2 truncate">
                <Droplets className="w-5 h-5 text-[var(--primary-ink)] shrink-0" />
                Jadwal Sunnah Bekam
              </h1>
              <p className="text-xs text-[var(--ink-muted)] truncate">
                Tanggal 17, 19 &amp; 21 Hijriah beserta Masehi &amp; Log Pribadi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openNewLogForm()}
            className="btn-gold-neu px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Catat Log</span>
          </button>
        </div>

        {/* Hero Countdown Card */}
        <section className="hero-pattern rounded-[24px] p-5 sm:p-6 border shadow-lg text-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/35 text-emerald-100">
                  <Sparkles className="w-3 h-3" />
                  {nextSunnah ? getCountdownLabel(nextSunnah.dayDiff) : 'Jadwal Sunnah'}
                </span>
                {nextSunnah?.isPriorityDay && (
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold px-2.5 py-1 rounded-full bg-amber-300 text-amber-950">
                    Hari Utama ({nextSunnah.weekdayName})
                  </span>
                )}
              </div>

              <div className="pt-1">
                <p className="text-xs text-emerald-100/80 font-medium">
                  Jadwal Sunnah Terdekat
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-goldLight tracking-tight mt-0.5">
                  {nextSunnah ? nextSunnah.hijri.label : todayHijri.label}
                </h2>
                <p className="text-xs sm:text-sm text-emerald-50/90 mt-0.5">
                  {nextSunnah ? nextSunnah.masehiLabel : formatMasehiLong(today)}
                </p>
              </div>
            </div>

            {nextSunnah && (
              <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openNewLogForm(nextSunnah.dateKey)}
                  className="px-4 py-2 rounded-xl bg-emeraldDark/75 border border-white/25 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <CalendarCheck className="w-3.5 h-3.5 text-goldLight" />
                  {loggedDateSet.has(nextSunnah.dateKey)
                    ? 'Sudah Tercatat'
                    : 'Catat Sesi Ini'}
                </button>
              </div>
            )}
          </div>

          {/* Quick stats row */}
          <div className="grid grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-white/15">
            <div className="rounded-xl bg-black/20 border border-white/10 px-3 py-2">
              <p className="text-[10px] text-emerald-100/75 font-medium">Hari Ini</p>
              <p className="text-xs sm:text-[13px] font-extrabold text-white truncate mt-0.5">
                {todayHijri.day} {todayHijri.monthName}
              </p>
            </div>
            <div className="rounded-xl bg-black/20 border border-white/10 px-3 py-2">
              <p className="text-[10px] text-emerald-100/75 font-medium">Total Log</p>
              <p className="text-xs sm:text-[13px] font-extrabold text-goldLight tabular-nums mt-0.5">
                {logs.length} Sesi
              </p>
            </div>
            <div className="rounded-xl bg-black/20 border border-white/10 px-3 py-2">
              <p className="text-[10px] text-emerald-100/75 font-medium">Terakhir</p>
              <p className="text-xs sm:text-[13px] font-extrabold text-white truncate mt-0.5">
                {lastBekamDaysAgo === null
                  ? `${thisMonthCount} jadwal`
                  : lastBekamDaysAgo === 0
                    ? 'Hari ini'
                    : lastBekamDaysAgo < 0
                      ? 'Terjadwal'
                      : `${lastBekamDaysAgo} hr lalu`}
              </p>
            </div>
          </div>
        </section>

        {/* Sub-navigation Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1.5 glass-panel rounded-2xl">
          {[
            { id: 'jadwal' as const, label: 'Jadwal Sunnah', icon: Calendar },
            {
              id: 'log' as const,
              label: `Log Bekam${logs.length > 0 ? ` (${logs.length})` : ''}`,
              icon: ClipboardList,
            },
            { id: 'panduan' as const, label: 'Panduan & Dalil', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 active:scale-[0.97] cursor-pointer ${
                  active
                    ? 'btn-gold-neu shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Jadwal Sunnah */}
        {tab === 'jadwal' && (
          <div className="space-y-4 animate-bekam-panel-in">
            {/* Filters & Hijri Offset */}
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMonthsAhead(opt.value)}
                      className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition-all duration-200 active:scale-95 cursor-pointer border ${
                        monthsAhead === opt.value
                          ? 'bg-[var(--primary)] text-white border-[var(--primary)] shadow-sm'
                          : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPriorityOnly((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition-all duration-200 active:scale-95 cursor-pointer border ${
                      priorityOnly
                        ? 'bg-amber-400/20 text-[var(--gold)] border-amber-400/50 shadow-sm'
                        : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    Sen / Sel / Kam saja
                  </button>
                </div>

                {/* Hijri Adjustment */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[var(--ink-muted)] font-semibold">
                    Koreksi Hijriah:
                  </span>
                  <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-0.5">
                    {OFFSET_OPTIONS.map((off) => (
                      <button
                        key={off}
                        type="button"
                        onClick={() => setPrefs({ hijriOffset: off })}
                        className={`px-2 py-1 rounded-lg text-[10.5px] font-bold tabular-nums cursor-pointer transition-all duration-200 active:scale-95 ${
                          prefs.hijriOffset === off
                            ? 'bg-[var(--primary)] text-white shadow-sm'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                        title="Geser tanggal Hijriah untuk menyesuaikan Kemenag RI / hilal lokal"
                      >
                        {off > 0 ? `+${off}` : off}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[var(--ink-muted)] flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--primary-ink)]" />
                <span>
                  Berdasarkan kalender Umm al-Qura. Gunakan koreksi ±1/±2 hari bila awal bulan Hijriah berbeda dengan ketetapan Kemenag RI setempat. Tanda <strong className="text-[var(--gold)]">Hari Utama</strong> menandakan tanggal Sunnah yang jatuh pada Senin, Selasa, atau Kamis.
                </span>
              </p>
            </div>

            {/* Grouped Schedule Cards */}
            {groupedSchedule.length === 0 ? (
              <div className="glass-panel rounded-2xl p-8 text-center animate-bekam-panel-in">
                <p className="text-sm font-bold text-[var(--ink)]">
                  Tidak ada jadwal pada rentang ini.
                </p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Perluas rentang bulan atau matikan filter Sen / Sel / Kam.
                </p>
              </div>
            ) : (
              <div
                key={`${monthsAhead}-${priorityOnly ? 'p' : 'a'}-${prefs.hijriOffset}`}
                className="space-y-5"
              >
                {groupedSchedule.map(([monthTitle, items], groupIdx) => (
                  <section
                    key={monthTitle}
                    className="space-y-2.5 animate-bekam-card-in"
                    style={{ animationDelay: `${Math.min(groupIdx * 65, 260)}ms` }}
                  >
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-sm font-extrabold text-[var(--ink)] flex items-center gap-2">
                        <span
                          className="w-1.5 h-4 rounded-full bg-[var(--primary-ink)]/80"
                          aria-hidden="true"
                        />
                        {monthTitle}
                      </h3>
                      <span className="text-[11px] font-semibold text-[var(--ink-muted)] px-2 py-0.5 rounded-full bg-[var(--surface-strong)] border border-[var(--border-subtle)] tabular-nums">
                        {items.length} tanggal
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {items.map((item, itemIdx) => {
                        const isLogged = loggedDateSet.has(item.dateKey);
                        const isToday = item.dayDiff === 0;
                        const staggerMs = Math.min((groupIdx * 3 + itemIdx) * 38, 360);
                        return (
                          <article
                            key={item.dateKey}
                            style={{ animationDelay: `${staggerMs}ms` }}
                            className={`glass-panel bekam-schedule-card animate-bekam-card-in rounded-2xl p-4 flex flex-col justify-between gap-3 border group ${
                              isToday
                                ? 'bekam-schedule-card-today border-amber-400/75'
                                : item.isPriorityDay
                                  ? 'bekam-schedule-card-priority border-[var(--border-strong)]'
                                  : 'border-[var(--border-subtle)]'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              {/* Big Hijri Day Badge */}
                              <div
                                className={`bekam-day-badge w-12 h-12 rounded-2xl flex flex-col items-center justify-center shrink-0 border tabular-nums ${
                                  isToday || item.isPriorityDay
                                    ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950 border-amber-200/70 shadow-sm'
                                    : 'bg-[var(--primary-soft)] text-[var(--primary-ink)] border-[var(--border-strong)]'
                                }`}
                              >
                                <span className="text-lg font-extrabold leading-none">
                                  {item.hijri.day}
                                </span>
                                <span className="text-[8.5px] font-extrabold uppercase tracking-wide mt-0.5 opacity-85">
                                  H
                                </span>
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-[13px] font-extrabold text-[var(--ink)] truncate group-hover:text-[var(--primary-ink)] transition-colors duration-200">
                                    {item.hijri.label}
                                  </p>
                                </div>
                                <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5 truncate">
                                  {item.masehiLabel}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                  <span
                                    className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded-full transition-colors duration-200 ${
                                      isToday
                                        ? 'bg-amber-400/25 text-[var(--gold)] border border-amber-400/50'
                                        : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border border-[var(--border-subtle)]'
                                    }`}
                                  >
                                    {getCountdownLabel(item.dayDiff)}
                                  </span>
                                  {item.isPriorityDay && (
                                    <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-[var(--primary-ink)] border border-emerald-400/35">
                                      Hari Utama
                                    </span>
                                  )}
                                  {isLogged && (
                                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                                      <Check className="w-2.5 h-2.5" />
                                      Tercatat
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => openNewLogForm(item.dateKey)}
                              className={`group/btn w-full py-2 rounded-xl text-[11.5px] font-bold transition-all duration-200 active:scale-[0.98] cursor-pointer inline-flex items-center justify-center gap-1.5 border ${
                                isLogged
                                  ? 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]'
                                  : 'la-accent-btn'
                              }`}
                            >
                              {isLogged ? (
                                <>
                                  <Plus className="w-3.5 h-3.5 transition-transform duration-200 group-hover/btn:rotate-90" />
                                  Tambah Log Lagi
                                </>
                              ) : (
                                <>
                                  <CalendarCheck className="w-3.5 h-3.5 transition-transform duration-200 group-hover/btn:scale-110" />
                                  Catat Log Bekam
                                </>
                              )}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Log Bekam */}
        {tab === 'log' && (
          <div className="space-y-4 animate-bekam-panel-in">
            {/* Add/Edit Log Card */}
            {formOpen ? (
              <form
                onSubmit={handleSaveLog}
                className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4 border border-[var(--border-strong)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)] flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-[var(--primary-ink)]" />
                    {editingId ? 'Edit Log Bekam' : 'Tambah Log Bekam Baru'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingId(null);
                    }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
                    aria-label="Tutup form"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Date & auto Hijriah preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5 block">
                    <span className="text-[11.5px] font-bold text-[var(--ink)]">
                      Tanggal Masehi
                    </span>
                    <input
                      type="date"
                      required
                      value={formDateKey}
                      onChange={(e) => setFormDateKey(e.target.value)}
                      className="w-full rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3 py-2.5 text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </label>

                  <div className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex flex-col justify-center">
                    <span className="text-[10.5px] text-[var(--ink-muted)] font-semibold">
                      Bertepatan Tanggal Hijriah
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="text-sm font-extrabold text-[var(--primary-ink)]">
                        {formHijri.label}
                      </span>
                      {isSunnahBekamDay(formHijri.day) && (
                        <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-amber-300 text-amber-950">
                          Sunnah {formHijri.day}
                        </span>
                      )}
                      {formWeekdayPriority && (
                        <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-[var(--primary-ink)] border border-emerald-400/35">
                          Hari Utama
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Type selector */}
                <div className="space-y-1.5">
                  <span className="text-[11.5px] font-bold text-[var(--ink)] block">
                    Jenis Bekam
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(Object.keys(BEKAM_TYPE_LABELS) as BekamType[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFormType(key)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          formType === key
                            ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                            : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {BEKAM_TYPE_LABELS[key]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Points selection */}
                <div className="space-y-2">
                  <span className="text-[11.5px] font-bold text-[var(--ink)] block">
                    Titik Bekam ({formPoints.length} dipilih)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SUNNAH_POINTS.map((pt) => {
                      const active = formPoints.includes(pt.name);
                      return (
                        <button
                          key={pt.name}
                          type="button"
                          onClick={() => togglePoint(pt.name)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                            active
                              ? 'bg-amber-400/20 text-[var(--gold)] border-amber-400/55'
                              : 'bg-[var(--surface-strong)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {pt.name}
                        </button>
                      );
                    })}
                    {formPoints
                      .filter((p) => !SUNNAH_POINTS.some((sp) => sp.name === p))
                      .map((extra) => (
                        <button
                          key={extra}
                          type="button"
                          onClick={() => togglePoint(extra)}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-bold border bg-amber-400/20 text-[var(--gold)] border-amber-400/55 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          {extra}
                        </button>
                      ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customPoint}
                      onChange={(e) => setCustomPoint(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomPoint();
                        }
                      }}
                      placeholder="Tambah titik bekam lainnya..."
                      className="flex-1 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)]/70 focus:outline-none focus:border-[var(--primary)]"
                    />
                    <button
                      type="button"
                      onClick={addCustomPoint}
                      className="la-soft-btn px-3 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                    >
                      Tambah
                    </button>
                  </div>
                </div>

                {/* Notes */}
                <label className="space-y-1.5 block">
                  <span className="text-[11.5px] font-bold text-[var(--ink)]">
                    Catatan / Terapis / Kondisi (Opsional)
                  </span>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Contoh: Badan terasa lebih ringan, klinik bekam..."
                    className="w-full rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)]/70 focus:outline-none focus:border-[var(--primary)] resize-none"
                  />
                </label>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingId(null);
                    }}
                    className="la-soft-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="btn-gold-neu px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {editingId ? 'Simpan Perubahan' : 'Simpan Log'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => openNewLogForm()}
                  className="btn-gold-neu px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Log Bekam
                </button>
              </div>
            )}

            {/* Log History List */}
            {sortedLogs.length === 0 ? (
              <div className="glass-panel rounded-2xl p-8 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[var(--primary-ink)]">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <p className="text-sm font-extrabold text-[var(--ink)]">
                  Belum ada catatan log bekam
                </p>
                <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
                  Catat setiap sesi bekam Anda beserta tanggal Masehi, Hijriah, dan titik bekamnya. Data tersimpan otomatis di perangkat Anda.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {sortedLogs.map((entry) => {
                  const dt = parseDateInputKey(entry.dateKey);
                  const hijri = getHijriDate(dt, prefs.hijriOffset);
                  const sunnah = isSunnahBekamDay(hijri.day);
                  const priority = isPriorityBekamWeekday(dt.getDay());
                  const confirming = confirmDeleteId === entry.id;

                  return (
                    <article
                      key={entry.id}
                      className="glass-panel rounded-2xl p-4 space-y-2.5 border border-[var(--border-subtle)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[var(--ink)]">
                              {hijri.label}
                            </span>
                            {sunnah && (
                              <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-amber-300 text-amber-950">
                                Sunnah {hijri.day}
                              </span>
                            )}
                            {priority && (
                              <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-[var(--primary-ink)] border border-emerald-400/35">
                                Hari Utama
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                            {formatMasehiLong(dt)} &bull; {BEKAM_TYPE_LABELS[entry.type]}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteLog(entry.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[10.5px] font-extrabold cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg la-soft-btn text-[10.5px] font-bold cursor-pointer"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditLogForm(entry)}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
                                aria-label="Edit log"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-400/80 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                aria-label="Hapus log"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {entry.points.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {entry.points.map((pt) => (
                            <span
                              key={pt}
                              className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--ink)]"
                            >
                              {pt}
                            </span>
                          ))}
                        </div>
                      )}

                      {entry.notes && (
                        <p className="text-xs text-[var(--arti-ink)] leading-relaxed bg-[var(--surface-strong)]/60 rounded-xl px-3 py-2 border border-[var(--border-subtle)]">
                          {entry.notes}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Panduan & Dalil */}
        {tab === 'panduan' && (
          <div className="space-y-4 animate-bekam-panel-in">
            <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--primary-ink)]" />
                Dalil Tanggal &amp; Hari Sunnah Bekam
              </h3>
              <div className="space-y-3 text-xs sm:text-[13px] text-[var(--arti-ink)] leading-relaxed">
                <blockquote className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--ink)]">
                    “Barangsiapa berbekam pada tanggal 17, 19, dan 21 (bulan Hijriah), maka itu akan menjadi penyembuh dari setiap penyakit.”
                  </p>
                  <footer className="text-[11px] font-bold text-[var(--primary-ink)]">
                    — HR. Abu Dawud (no. 3861), At-Tirmidzi (no. 2053), hasan
                  </footer>
                </blockquote>
                <blockquote className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--ink)]">
                    “Berbekamlah pada hari Senin dan Selasa, karena pada hari itulah Allah menyembuhkan Nabi Ayyub. ... Berbekamlah pula pada hari Kamis.”
                  </p>
                  <footer className="text-[11px] font-bold text-[var(--primary-ink)]">
                    — HR. Ibnu Majah (no. 3487)
                  </footer>
                </blockquote>
                <blockquote className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--ink)]">
                    “Kesembuhan itu ada pada tiga hal: minum madu, sayatan pisau bekam (hijamah), dan sundutan api (kay). Dan aku melarang umatku dari kay.”
                  </p>
                  <footer className="text-[11px] font-bold text-[var(--primary-ink)]">
                    — HR. Al-Bukhari (no. 5680 &amp; 5681)
                  </footer>
                </blockquote>
              </div>
            </section>

            <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)] flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[var(--primary-ink)]" />
                Titik Bekam Sunnah Utama
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUNNAH_POINTS.map((pt) => (
                  <div
                    key={pt.name}
                    className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-3"
                  >
                    <p className="text-xs font-extrabold text-[var(--ink)]">{pt.name}</p>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                      {pt.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 flex items-start gap-3">
              <Info className="w-4 h-4 text-[var(--gold)] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-[var(--arti-ink)] leading-relaxed">
                <p className="font-extrabold text-[var(--gold)]">Catatan Kesehatan &amp; Keselamatan</p>
                <p>
                  Pastikan bekam dilakukan oleh terapis berizin dengan alat steril sekali pakai. Konsultasikan ke dokter terlebih dahulu jika Anda sedang hamil, mengidap anemia berat, gangguan pembekuan darah, atau mengonsumsi obat pengencer darah.
                </p>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
