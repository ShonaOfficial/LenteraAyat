import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  HIJAIYAH_LETTERS,
  IQRA_VOLUMES,
  TAJWID_SUMMARY,
  type HijaiyahLetter,
} from '../data/learningContent';

interface IqraViewProps {
  onBack: () => void;
}

type IqraTab = 'hijaiyah' | 'jilid' | 'tajwid';
type HarakatKey = 'letter' | 'fathah' | 'kasrah' | 'dhammah';

export function IqraView({ onBack }: IqraViewProps) {
  const [tab, setTab] = useState<IqraTab>('jilid');
  const [harakat, setHarakat] = useState<HarakatKey>('fathah');
  const [selectedLetter, setSelectedLetter] = useState<HijaiyahLetter>(HIJAIYAH_LETTERS[0]);
  const [activeJilid, setActiveJilid] = useState(1);

  const currentVolume = IQRA_VOLUMES.find((v) => v.jilid === activeJilid) || IQRA_VOLUMES[0];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1040px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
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
                Iqra &amp; Tajwid
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                Huruf Hijaiyah, latihan baca Iqra Jilid 1–6, dan ringkasan hukum Tajwid.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-[var(--surface)] border border-[var(--border-subtle)] p-1 rounded-xl">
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
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-emeraldDeep text-white shadow-sm'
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
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {IQRA_VOLUMES.map((vol) => {
                const active = vol.jilid === activeJilid;
                return (
                  <button
                    key={vol.jilid}
                    type="button"
                    onClick={() => setActiveJilid(vol.jilid)}
                    className={`rounded-2xl border py-2.5 px-3 text-center transition cursor-pointer ${
                      active
                        ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                        : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--primary-ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <div className="text-[10px] font-semibold opacity-80">JILID</div>
                    <div className="text-lg font-extrabold tabular-nums leading-tight">
                      {vol.jilid}
                    </div>
                  </button>
                );
              })}
            </div>

            <section
              className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 space-y-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div>
                <h2 className="text-lg font-extrabold text-[var(--primary-ink)]">
                  {currentVolume.title}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-1">
                  {currentVolume.focus}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {currentVolume.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-5 text-center space-y-2"
                  >
                    <p
                      dir="rtl"
                      className="font-arabic text-3xl sm:text-4xl leading-[1.8] text-[var(--arab-ink)]"
                    >
                      {ex.arab}
                    </p>
                    <p className="text-xs font-bold text-[var(--primary-ink)] tracking-wide">
                      {ex.latin}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Hijaiyah Interactive Grid */}
        {tab === 'hijaiyah' && (
          <div className="space-y-4">
            <section
              className="hero-pattern rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#1d5e4c]"
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              <div className="flex items-center gap-4">
                <div
                  dir="rtl"
                  className="w-20 h-20 rounded-2xl bg-white/10 border border-goldAccent/50 flex items-center justify-center font-arabic text-5xl text-goldLight shrink-0"
                >
                  {selectedLetter[harakat]}
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-bold text-goldLight">
                    Huruf Terpilih
                  </p>
                  <h2 className="text-2xl font-extrabold leading-tight">
                    {selectedLetter.name}{' '}
                    <span className="text-emerald-200 font-semibold text-base">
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
                        ? 'bg-goldAccent text-emeraldDark border-goldAccent'
                        : 'bg-emeraldDark/60 text-emerald-100 border-goldAccent/35 hover:bg-emeraldDark'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </section>

            <section
              className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-4 sm:p-6"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div
                dir="rtl"
                className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 gap-2.5"
              >
                {HIJAIYAH_LETTERS.map((item) => {
                  const active = selectedLetter.letter === item.letter;
                  return (
                    <button
                      key={item.letter}
                      type="button"
                      onClick={() => setSelectedLetter(item)}
                      className={`rounded-2xl border p-3 flex flex-col items-center justify-center transition cursor-pointer ${
                        active
                          ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                          : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--arab-ink)] hover:border-[var(--primary)]'
                      }`}
                    >
                      <span className="font-arabic text-3xl leading-none">{item[harakat]}</span>
                      <span
                        dir="ltr"
                        className={`text-[10.5px] font-bold mt-1.5 ${
                          active ? 'text-goldLight' : 'text-[var(--ink-muted)]'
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
            {TAJWID_SUMMARY.map((rule) => (
              <article
                key={rule.name}
                className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 space-y-2.5"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`w-3 h-3 rounded-full shrink-0 ${rule.color}`} />
                  <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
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
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
