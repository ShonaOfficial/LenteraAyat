import { useState } from 'react';
import { ArrowLeft, BookOpenCheck, Sparkles, Star } from 'lucide-react';
import {
  HIJAIYAH_LETTERS,
  IQRA_VOLUMES,
  TAJWID_SUMMARY,
  type HijaiyahLetter,
} from '../data/learningContent';
import { IQRO_RIBBON_COLORS } from '../utils/menuIconTheme';

interface IqraViewProps {
  onBack: () => void;
}

type IqraTab = 'hijaiyah' | 'jilid' | 'tajwid';
type HarakatKey = 'letter' | 'fathah' | 'kasrah' | 'dhammah';

const JILID_STAGES = ['Pemula', 'Sambung', 'Panjang', 'Tanwin', 'Tasydid', 'Mahir'];

export function IqraView({ onBack }: IqraViewProps) {
  const [tab, setTab] = useState<IqraTab>('jilid');
  const [harakat, setHarakat] = useState<HarakatKey>('fathah');
  const [selectedLetter, setSelectedLetter] = useState<HijaiyahLetter>(HIJAIYAH_LETTERS[0]);
  const [activeJilid, setActiveJilid] = useState(1);

  const currentVolume = IQRA_VOLUMES.find((v) => v.jilid === activeJilid) || IQRA_VOLUMES[0];
  const activeRibbon = IQRO_RIBBON_COLORS[(activeJilid - 1) % IQRO_RIBBON_COLORS.length];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1040px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0 transition active:scale-95"
              style={{ boxShadow: 'var(--shadow-card)' }}
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--primary-ink)] tracking-tight">
                Iqra &amp; Tajwid
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                Huruf Hijaiyah, latihan baca Iqra Jilid 1–6, dan ringkasan hukum Tajwid.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-[var(--surface-strong)] border border-[var(--border-subtle)] p-1.5 rounded-2xl">
            {(
              [
                { id: 'jilid', label: 'Iqra 1–6' },
                { id: 'hijaiyah', label: 'Hijaiyah' },
                { id: 'tajwid', label: 'Tajwid' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Iqra Jilid 1–6 */}
        {tab === 'jilid' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {IQRA_VOLUMES.map((vol) => {
                const active = vol.jilid === activeJilid;
                const ribbon = IQRO_RIBBON_COLORS[(vol.jilid - 1) % IQRO_RIBBON_COLORS.length];
                const stage = JILID_STAGES[(vol.jilid - 1) % JILID_STAGES.length];
                return (
                  <button
                    key={vol.jilid}
                    type="button"
                    onClick={() => setActiveJilid(vol.jilid)}
                    className={`iqro-card rounded-2xl py-2.5 px-2.5 text-center cursor-pointer border-2 transition ${
                      active
                        ? 'text-white -translate-y-1'
                        : 'bg-[var(--surface-strong)] text-[var(--ink)]'
                    }`}
                    style={
                      active
                        ? {
                            background: ribbon,
                            borderColor: ribbon,
                            boxShadow: `0 5px 0 rgba(15, 23, 42, 0.2), 0 12px 22px -6px ${ribbon}`,
                          }
                        : {
                            borderColor: `${ribbon}55`,
                          }
                    }
                  >
                    <div
                      className="h-1.5 rounded-full mb-2 mx-1"
                      style={{ background: active ? 'rgba(255,255,255,0.45)' : ribbon }}
                    />
                    <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
                      Jilid
                    </div>
                    <div className="font-display text-2xl font-bold tabular-nums leading-tight">
                      {vol.jilid}
                    </div>
                    <div className="text-[10px] font-semibold opacity-80 truncate">{stage}</div>
                  </button>
                );
              })}
            </div>

            <section
              className="iqro-card bg-[var(--surface-strong)] border-2 border-[var(--border-subtle)] rounded-3xl overflow-hidden"
              style={{ borderColor: `${activeRibbon}55` }}
            >
              <div
                className="px-5 py-4 sm:px-6 text-white flex flex-wrap items-center justify-between gap-3"
                style={{ background: activeRibbon }}
              >
                <div className="flex items-center gap-3">
                  <span className="w-11 h-11 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    <BookOpenCheck className="w-5 h-5 text-white" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold leading-snug">
                      {currentVolume.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-white/90 mt-0.5">
                      {currentVolume.focus}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-[11px] font-bold text-white border border-white/25">
                  <Star className="w-3.5 h-3.5 text-[#fde68a]" fill="#fde68a" />
                  {JILID_STAGES[(activeJilid - 1) % JILID_STAGES.length]}
                </span>
              </div>

              <div className="p-5 sm:p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {currentVolume.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-5 text-center space-y-2 transition hover:-translate-y-0.5"
                      style={{ boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.45)' }}
                    >
                      <p
                        dir="rtl"
                        className="font-arabic text-3xl sm:text-4xl leading-[1.85] text-[var(--arab-ink)]"
                      >
                        {ex.arab}
                      </p>
                      <span
                        className="inline-block px-3 py-1 rounded-lg text-xs font-bold tracking-wide text-white"
                        style={{ background: activeRibbon }}
                      >
                        {ex.latin}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Hijaiyah Interactive Grid */}
        {tab === 'hijaiyah' && (
          <div className="space-y-4">
            <section
              className="hero-pattern rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-2 border-[#e5b94c]/70"
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              <div className="flex items-center gap-4">
                <div
                  dir="rtl"
                  className="w-20 h-20 rounded-2xl bg-white/12 border-2 border-[#fde68a]/60 flex items-center justify-center font-arabic text-5xl text-[#fde68a] shrink-0"
                >
                  {selectedLetter[harakat]}
                </div>
                <div>
                  <p className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider font-bold text-[#fde68a]">
                    <Sparkles className="w-3 h-3" />
                    Huruf Terpilih
                  </p>
                  <h2 className="font-display text-2xl font-bold leading-tight">
                    {selectedLetter.name}{' '}
                    <span className="text-emerald-100 font-semibold text-base">
                      ({selectedLetter.latin})
                    </span>
                  </h2>
                  <p className="text-xs text-emerald-100/90 mt-1">
                    Makhraj: {selectedLetter.makhraj}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'letter', label: 'Dasar' },
                    { id: 'fathah', label: 'Fathah' },
                    { id: 'kasrah', label: 'Kasrah' },
                    { id: 'dhammah', label: 'Dhammah' },
                  ] as const
                ).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHarakat(h.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      harakat === h.id
                        ? 'bg-[#e5b94c] text-[#143d32] border-[#fde68a]'
                        : 'bg-[#143d32]/70 text-emerald-50 border-[#e5b94c]/40 hover:bg-[#143d32]'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </section>

            <section
              className="iqro-card bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-4 sm:p-6"
            >
              <div
                dir="rtl"
                className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 gap-2.5"
              >
                {HIJAIYAH_LETTERS.map((item, idx) => {
                  const active = selectedLetter.letter === item.letter;
                  const accent = IQRO_RIBBON_COLORS[idx % IQRO_RIBBON_COLORS.length];
                  return (
                    <button
                      key={item.letter}
                      type="button"
                      onClick={() => setSelectedLetter(item)}
                      className={`rounded-2xl border-2 p-3 flex flex-col items-center justify-center transition cursor-pointer hover:-translate-y-0.5 ${
                        active
                          ? 'text-white shadow-sm'
                          : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--arab-ink)] hover:border-[var(--primary)]'
                      }`}
                      style={
                        active
                          ? {
                              background: accent,
                              borderColor: accent,
                              boxShadow: `0 4px 0 rgba(15, 23, 42, 0.2)`,
                            }
                          : undefined
                      }
                    >
                      <span className="font-arabic text-3xl leading-none">{item[harakat]}</span>
                      <span
                        dir="ltr"
                        className={`text-[10.5px] font-bold mt-1.5 ${
                          active ? 'text-white' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Tajwid Summary */}
        {tab === 'tajwid' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TAJWID_SUMMARY.map((rule, idx) => {
              const ribbon = IQRO_RIBBON_COLORS[idx % IQRO_RIBBON_COLORS.length];
              return (
                <article
                  key={rule.name}
                  className="iqro-card bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl overflow-hidden flex flex-col"
                >
                  <div className="h-2 w-full" style={{ background: ribbon }} />
                  <div className="p-5 space-y-2.5 flex-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white/80"
                        style={{ background: ribbon }}
                      />
                      <h2 className="font-display text-base font-bold text-[var(--primary-ink)]">
                        {rule.name}
                      </h2>
                    </div>
                    <p className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                      Huruf: {rule.letters}
                    </p>
                    <p className="text-xs sm:text-[13px] text-[var(--arti-ink)] leading-relaxed">
                      {rule.desc}
                    </p>
                    <div className="rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] px-4 py-2.5 text-right">
                      <span dir="rtl" className="font-arabic text-2xl text-[var(--arab-ink)]">
                        {rule.example}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
