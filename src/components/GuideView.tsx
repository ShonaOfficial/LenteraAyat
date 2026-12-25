import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  CalendarCheck,
  Check,
  CheckCircle2,
  ListChecks,
  Moon,
  Sparkles,
} from 'lucide-react';
import { GUIDE_CONTENTS, INDONESIAN_CITIES } from '../data/learningContent';
import type { KhatamState, TabId } from '../types';
import { fetchWithTimeout } from '../utils/helpers';
import {
  QadhaTrackerPanel,
  RamadhanAmalanPanel,
  RamadhanDoaPanel,
  ZakatCalculatorPanel,
} from './RamadhanTools';

interface GuideViewProps {
  guideId: 'umroh' | 'sholat' | 'jenazah';
  onBack: () => void;
}

export function GuideView({ guideId, onBack }: GuideViewProps) {
  const content = GUIDE_CONTENTS[guideId];
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setChecked({});
  }, [guideId]);

  const completedCount = Object.values(checked).filter(Boolean).length;

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[900px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)]">
                  {content.title}
                </h1>
                <span className="bg-amber-400 text-amber-950 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full">
                  {content.badge}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5">
                {content.subtitle}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[var(--primary-ink)] bg-[var(--surface)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-xl tabular-nums">
            {completedCount}/{content.steps.length} dipelajari
          </span>
        </div>

        <div className="space-y-3.5">
          {content.steps.map((step, idx) => {
            const done = Boolean(checked[idx]);
            return (
              <article
                key={step.title}
                className={`rounded-3xl border p-5 transition ${
                  done
                    ? 'bg-mintBanner/60 dark:bg-emerald-950/35 border-emerald-400/50'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)]'
                }`}
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-[var(--primary-ink)]">
                      {step.title}
                    </h2>
                    <p className="text-xs sm:text-[13.5px] text-[var(--arti-ink)] leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChecked((p) => ({ ...p, [idx]: !p[idx] }))}
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      done
                        ? 'bg-[#0d7c49] text-white border-[#0d7c49]'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:border-[var(--primary)]'
                    }`}
                    aria-label="Tandai sudah dibaca"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>

                {step.arabic && (
                  <div className="mt-4 rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 space-y-1.5">
                    <p
                      dir="rtl"
                      className="font-arabic text-2xl sm:text-[26px] leading-[1.9] text-right text-[var(--arab-ink)]"
                    >
                      {step.arabic}
                    </p>
                    {step.latin && (
                      <p className="text-xs font-bold italic text-[var(--primary-ink)]">
                        {step.latin}
                      </p>
                    )}
                    {step.meaning && (
                      <p className="text-xs text-[var(--arti-ink)]">
                        &ldquo;{step.meaning}&rdquo;
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface RamadhanViewProps {
  selectedCityId: string;
  khatam: KhatamState;
  onToggleJuz: (juz: number) => void;
  onChangeDailyTarget: (target: number) => void;
  onSelectTab: (tab: TabId) => void;
  onBack: () => void;
}

export function RamadhanView({
  selectedCityId,
  khatam,
  onToggleJuz,
  onChangeDailyTarget,
  onSelectTab,
  onBack,
}: RamadhanViewProps) {
  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );
  const [imsak, setImsak] = useState('--:--');
  const [subuh, setSubuh] = useState('--:--');
  const [maghrib, setMaghrib] = useState('--:--');
  const [activeRamadhanTab, setActiveRamadhanTab] = useState<
    'khatam' | 'zakat' | 'qadha' | 'doa' | 'amalan'
  >('khatam');
  const [zakatInitialSub, setZakatInitialSub] = useState<'fitrah' | 'fidyah'>('fitrah');

  useEffect(() => {
    let active = true;
    fetchWithTimeout(
      `https://api.aladhan.com/v1/timings?latitude=${city.lat}&longitude=${city.lng}&method=20`,
      {},
      9000
    )
      .then((r) => r.json())
      .then(
        (json: {
          data?: { timings?: { Imsak?: string; Fajr?: string; Maghrib?: string } };
        }) => {
          if (!active || !json.data?.timings) return;
          setImsak((json.data.timings.Imsak || '--:--').split(' ')[0]);
          setSubuh((json.data.timings.Fajr || '--:--').split(' ')[0]);
          setMaghrib((json.data.timings.Maghrib || '--:--').split(' ')[0]);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [city.lat, city.lng]);

  const completedJuzCount = Object.values(khatam.completedJuz || {}).filter(Boolean).length;
  const pct = Math.min(100, Math.round((completedJuzCount / 30) * 100));

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[940px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)]">
                Menu Ramadhan
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                Imsakiyah {city.name}, Tracker Khatam, Kalkulator Zakat &amp; Fidyah, Qadha, Doa &amp; Amalan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('quran')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0d7c49] hover:bg-[#0a663b] text-white px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            Lanjut Membaca
          </button>
        </div>

        {/* Imsakiyah Hero */}
        <section
          className="hero-pattern rounded-3xl p-5 sm:p-6 text-white border border-[#1d5e4c] grid grid-cols-1 sm:grid-cols-4 gap-4 items-center"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-white/10 border border-goldAccent/50 text-goldLight flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold text-goldLight uppercase tracking-wider">
                Imsakiyah
              </p>
              <p className="font-extrabold text-base">{city.name}</p>
            </div>
          </div>
          <div className="text-center sm:border-l sm:border-white/10">
            <p className="text-[11px] text-emerald-100/80">Imsak</p>
            <p className="text-2xl font-extrabold text-goldLight tabular-nums">{imsak}</p>
          </div>
          <div className="text-center sm:border-l sm:border-white/10">
            <p className="text-[11px] text-emerald-100/80">Subuh</p>
            <p className="text-2xl font-extrabold tabular-nums">{subuh}</p>
          </div>
          <div className="text-center sm:border-l sm:border-white/10">
            <p className="text-[11px] text-emerald-100/80">Berbuka (Maghrib)</p>
            <p className="text-2xl font-extrabold text-goldLight tabular-nums">{maghrib}</p>
          </div>
        </section>

        {/* Ramadhan Sub-Navigation */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'khatam' as const, label: 'Tracker Khatam', Icon: BookOpen },
            { id: 'zakat' as const, label: 'Kalkulator Zakat', Icon: Calculator },
            { id: 'qadha' as const, label: 'Hutang Puasa', Icon: CalendarCheck },
            { id: 'doa' as const, label: 'Doa & Niat', Icon: Sparkles },
            { id: 'amalan' as const, label: 'Amalan Harian', Icon: ListChecks },
          ].map(({ id, label, Icon }) => {
            const active = activeRamadhanTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'zakat') setZakatInitialSub('fitrah');
                  setActiveRamadhanTab(id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Khatam 30 Juz Checklist */}
        {activeRamadhanTab === 'khatam' && (
          <section
            className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 space-y-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--primary-ink)]">
                  Progres Khatam 30 Juz
                </h2>
                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {completedJuzCount} dari 30 juz selesai ({pct}%) &bull; Streak {khatam.streak} hari
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-muted)]">
                Target harian:
                <select
                  value={khatam.dailyTarget}
                  onChange={(e) => onChangeDailyTarget(Number(e.target.value))}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs font-bold text-[var(--primary-ink)] cursor-pointer"
                >
                  {[10, 20, 30, 50, 100].map((v) => (
                    <option key={v} value={v}>
                      {v} ayat/hari
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-subtle)]">
              <div
                className="h-full bg-[#0d7c49] rounded-full transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
              {Array.from({ length: 30 }, (_, i) => i + 1).map((juz) => {
                const done = Boolean(khatam.completedJuz?.[juz]);
                return (
                  <button
                    key={juz}
                    type="button"
                    onClick={() => onToggleJuz(juz)}
                    className={`rounded-2xl border py-3 px-2 flex flex-col items-center gap-1 transition cursor-pointer ${
                      done
                        ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-goldLight" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-[var(--border-strong)]" />
                    )}
                    <span className="text-xs font-bold tabular-nums">Juz {juz}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {activeRamadhanTab === 'zakat' && (
          <ZakatCalculatorPanel initialSubTab={zakatInitialSub} />
        )}

        {activeRamadhanTab === 'qadha' && (
          <QadhaTrackerPanel
            onOpenFidyah={() => {
              setZakatInitialSub('fidyah');
              setActiveRamadhanTab('zakat');
            }}
          />
        )}

        {activeRamadhanTab === 'doa' && <RamadhanDoaPanel />}

        {activeRamadhanTab === 'amalan' && <RamadhanAmalanPanel />}
      </div>
    </div>
  );
}
