import { X } from 'lucide-react';
import type { Ayat } from '../../types';

interface TafsirModalProps {
  open: boolean;
  surahName: string;
  ayat: Ayat | null;
  tafsirText: string;
  loading: boolean;
  onClose: () => void;
}

export function TafsirModal({
  open,
  surahName,
  ayat,
  tafsirText,
  loading,
  onClose,
}: TafsirModalProps) {
  if (!open || !ayat) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[660px] max-h-[84vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
              Tafsir QS. {surahName} : {ayat.nomorAyat}
            </h2>
            <p className="text-[11.5px] text-[var(--ink-muted)]">
              Sumber: Tafsir Kemenag RI (equran.id)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup tafsir"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="rounded-2xl bg-[var(--primary-soft)] p-4">
            <p dir="rtl" className="font-arabic text-[26px] leading-[2.1] text-right text-[var(--arab-ink)]">
              {ayat.teksArab}
            </p>
            <p className="text-[12.5px] italic font-semibold text-[var(--primary-ink)] mt-2">
              {ayat.teksLatin}
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--arti-ink)] mt-1">
              &ldquo;{ayat.teksIndonesia}&rdquo;
            </p>
          </div>

          <div className="space-y-3 text-[13.5px] leading-[1.8] text-[var(--arti-ink)]">
            {loading ? (
              <p className="py-8 text-center text-[var(--ink-muted)] font-semibold">
                Memuat tafsir...
              </p>
            ) : tafsirText ? (
              tafsirText.split(/\n+/).map((para, i) => (
                <p key={i}>{para}</p>
              ))
            ) : (
              <p className="py-8 text-center text-[var(--ink-muted)]">
                Tafsir untuk ayat ini belum tersedia.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
