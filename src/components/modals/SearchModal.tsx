import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { QURAN_COM_API } from '../../data/constants';
import type { SurahDetail } from '../../types';

interface SearchResultItem {
  surahNo: number;
  ayatNo: number;
  title: string;
  snippet: string;
}

interface SearchModalProps {
  open: boolean;
  currentSurah: SurahDetail | null;
  onClose: () => void;
  onJumpToAyat: (surahNo: number, ayatNo: number) => void;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

export function SearchModal({
  open,
  currentSurah,
  onClose,
  onJumpToAyat,
}: SearchModalProps) {
  const [scope, setScope] = useState<'global' | 'current'>('global');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  if (!open) return null;

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    setLoading(true);
    setSearched(true);

    if (scope === 'current' && currentSurah) {
      const ql = q.toLowerCase();
      const matched = currentSurah.ayat
        .filter(
          (a) =>
            a.teksIndonesia.toLowerCase().includes(ql) ||
            a.teksLatin.toLowerCase().includes(ql) ||
            a.teksArab.includes(q)
        )
        .map((a) => ({
          surahNo: currentSurah.nomor,
          ayatNo: a.nomorAyat,
          title: `QS. ${currentSurah.namaLatin} : ${a.nomorAyat}`,
          snippet: a.teksIndonesia,
        }));
      setResults(matched);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(
        `${QURAN_COM_API}/search?q=${encodeURIComponent(q)}&size=25&language=id`
      );
      const data = (await res.json()) as {
        search?: {
          results?: Array<{
            verse_key: string;
            text?: string;
            translations?: Array<{ text: string }>;
          }>;
        };
      };
      const items = (data.search?.results || []).map((r) => {
        const [s, a] = r.verse_key.split(':').map(Number);
        return {
          surahNo: s,
          ayatNo: a,
          title: `QS. Surat ${s} : ${a}`,
          snippet: stripTags(r.translations?.[0]?.text || r.text || ''),
        };
      });
      setResults(items);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[640px] max-h-[82vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
            Pencarian Ayat Al-Qur&apos;an
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup pencarian"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={runSearch} className="shrink-0 p-4 border-b border-[var(--border-subtle)] space-y-2.5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setScope('global')}
              className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-bold border cursor-pointer ${
                scope === 'global'
                  ? 'bg-[var(--primary)] text-white border-transparent'
                  : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
              }`}
            >
              Lintas Surat (1–114)
            </button>
            <button
              type="button"
              onClick={() => setScope('current')}
              className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-bold border cursor-pointer ${
                scope === 'current'
                  ? 'bg-[var(--primary)] text-white border-transparent'
                  : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)]'
              }`}
            >
              Dalam {currentSurah?.namaLatin || 'Surat Aktif'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2">
              <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Contoh: sabar, rezeki, tenang, ampun..."
                className="flex-1 bg-transparent text-[13px] text-[var(--ink)] outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--primary)] text-white px-4 py-2 text-[12.5px] font-bold cursor-pointer whitespace-nowrap"
            >
              Cari
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <p className="py-10 text-center text-[13px] font-semibold text-[var(--ink-muted)]">
              Mencari ayat...
            </p>
          ) : results.length > 0 ? (
            results.map((r, i) => (
              <button
                key={`${r.surahNo}-${r.ayatNo}-${i}`}
                type="button"
                onClick={() => {
                  onJumpToAyat(r.surahNo, r.ayatNo);
                  onClose();
                }}
                className="w-full text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] p-3.5 cursor-pointer transition-colors"
              >
                <p className="text-[12px] font-extrabold text-[var(--primary-ink)] mb-1">
                  {r.title}
                </p>
                <p className="text-[12.5px] leading-relaxed text-[var(--arti-ink)] line-clamp-3">
                  {r.snippet}
                </p>
              </button>
            ))
          ) : (
            <p className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
              {searched
                ? 'Tidak ditemukan ayat yang cocok.'
                : 'Masukkan kata kunci untuk mencari ayat di seluruh Al-Qur\'an.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
