import { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { JUZ_START_MAP } from '../../data/constants';
import type { KhatamState, SurahFilter, SurahSummary } from '../../types';

interface SurahModalProps {
  open: boolean;
  surahList: SurahSummary[];
  currentSurahNo: number | null;
  khatam: KhatamState;
  onClose: () => void;
  onSelectSurah: (surahNo: number, ayatNo?: number) => void;
}

export function SurahModal({
  open,
  surahList,
  currentSurahNo,
  khatam,
  onClose,
  onSelectSurah,
}: SurahModalProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SurahFilter>('all');

  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return surahList.filter((s) => {
      if (filter === 'Mekah' && s.tempatTurun !== 'Mekah') return false;
      if (filter === 'Madinah' && s.tempatTurun !== 'Madinah') return false;
      if (!q) return true;
      return (
        s.namaLatin.toLowerCase().includes(q) ||
        s.arti.toLowerCase().includes(q) ||
        String(s.nomor) === q
      );
    });
  }, [surahList, query, filter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[760px] max-h-[86vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
              Daftar Surat &amp; Juz
            </h2>
            <p className="text-[11.5px] text-[var(--ink-muted)]">
              114 Surat · 30 Juz Al-Qur&apos;an
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup daftar surat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="shrink-0 px-5 pt-3 pb-2 space-y-2.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2">
            <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama surat, arti, atau nomor (1–114)..."
              className="flex-1 bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all' as SurahFilter, label: 'Semua (114)' },
              { id: 'juz' as SurahFilter, label: '30 Juz' },
              { id: 'Mekah' as SurahFilter, label: 'Makkiyah' },
              { id: 'Madinah' as SurahFilter, label: 'Madaniyah' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-bold border cursor-pointer whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-[var(--primary)] text-white border-transparent'
                    : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filter === 'juz' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {JUZ_START_MAP.map((j) => {
                const done = Boolean(khatam.completedJuz[j.juz]);
                return (
                  <button
                    key={j.juz}
                    type="button"
                    onClick={() => {
                      onSelectSurah(j.surah, j.ayat);
                      onClose();
                    }}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 text-left cursor-pointer transition-colors ${
                      done
                        ? 'bg-[var(--emerald-soft)] border-[var(--emerald)]/40'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <div>
                      <p className="text-[13px] font-extrabold text-[var(--ink)]">
                        Juz {j.juz}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">{j.label}</p>
                    </div>
                    {done && <Check className="w-4 h-4 text-[var(--emerald)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredSurahs.map((s) => {
                const active = currentSurahNo === s.nomor;
                return (
                  <button
                    key={s.nomor}
                    type="button"
                    onClick={() => {
                      onSelectSurah(s.nomor, 1);
                      onClose();
                    }}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--primary-soft)] border-[var(--border-strong)]'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary-ink)] font-extrabold text-[12px] flex items-center justify-center shrink-0 tabular-nums">
                        {s.nomor}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-[var(--ink)] truncate">
                          {s.namaLatin}
                        </p>
                        <p className="text-[11px] text-[var(--ink-muted)] truncate">
                          {s.arti} · {s.jumlahAyat} ayat
                        </p>
                      </div>
                    </div>
                    <span className="font-amiri text-[20px] text-[var(--primary-ink)] shrink-0">
                      {s.nama}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
