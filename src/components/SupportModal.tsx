import { useMemo } from 'react';
import { BookOpen, Heart, Lightbulb, Sparkles, X } from 'lucide-react';
import { MEMORIAL_INFO } from '../data/constants';
import { getMemorialStats } from '../utils/helpers';

export type InfoModalMode = 'support' | 'changelog' | 'coming_soon';

interface SupportModalProps {
  open: boolean;
  mode: InfoModalMode;
  comingSoonTitle?: string;
  onClose: () => void;
  onReopenCover: () => void;
}

export function SupportModal({
  open,
  mode,
  comingSoonTitle,
  onClose,
  onReopenCover,
}: SupportModalProps) {
  const memorial = useMemo(() => getMemorialStats(new Date()), []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] rounded-3xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            {mode === 'support' && (
              <span className="w-8 h-8 rounded-xl bg-[#fdecf1] text-rose-500 flex items-center justify-center">
                <Heart className="w-4 h-4 fill-current" />
              </span>
            )}
            {mode === 'changelog' && (
              <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Lightbulb className="w-4 h-4" />
              </span>
            )}
            {mode === 'coming_soon' && (
              <span className="w-8 h-8 rounded-xl bg-[var(--surface)] text-[var(--primary-ink)] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
            )}
            <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
              {mode === 'support'
                ? 'Dukung LenteraAyat'
                : mode === 'changelog'
                  ? 'Apa yang Baru · Versi 1.7.5'
                  : comingSoonTitle || 'Segera Hadir'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode === 'support' && (
            <>
              <p className="text-xs sm:text-sm text-[var(--arti-ink)] leading-relaxed">
                LenteraAyat berkomitmen selalu gratis, bersih tanpa iklan, dan tanpa langganan agar dapat terus menemani ibadah harian dengan nyaman.
              </p>

              <div className="rounded-2xl p-4 text-center space-y-2 hero-pattern text-white border border-[#1d5e4c]">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-goldLight">
                  {MEMORIAL_INFO.badge}
                </p>
                <p className="font-bold text-base">{MEMORIAL_INFO.name}</p>
                <p className="text-xs text-emerald-100/90 tabular-nums">
                  {!memorial.isUpcoming
                    ? memorial.milestone
                      ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                      : `Mengenang Hari ke-${memorial.dayCount}`
                    : 'Sambas, 11 April 1965 — Singkawang, 16 Agustus 2026'}
                </p>
                <p className="text-[11.5px] italic text-emerald-50/90 leading-relaxed pt-1">
                  &ldquo;{MEMORIAL_INFO.prayer}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReopenCover();
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-goldAccent/60 bg-white/10 hover:bg-white/20 px-4 py-1.5 text-[11.5px] font-bold text-goldLight cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Lihat Sampul Mushaf
                </button>
              </div>
              <p className="text-[11.5px] text-[var(--ink-muted)] text-center">
                Doa tulus dan berbagi manfaat aplikasi ini kepada keluarga serta sahabat sudah menjadi dukungan terbaik bagi kami.
              </p>
            </>
          )}

          {mode === 'changelog' && (
            <ul className="space-y-3 text-xs sm:text-[13px] text-[var(--arti-ink)]">
              <li className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-3.5">
                <strong className="text-[var(--primary-ink)] block mb-0.5">
                  Tampilan Baru Dashboard Belajar
                </strong>
                Sidebar navigasi modern bernuansa krem hangat, zamrud tua, dan aksen emas dengan jadwal sholat langsung.
              </li>
              <li className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-3.5">
                <strong className="text-[var(--primary-ink)] block mb-0.5">
                  Iqra &amp; Tajwid, Arah Kiblat, Panduan Ibadah
                </strong>
                Tambahan latihan Hijaiyah, Iqra Jilid 1–6, Kuis Hadits, Ramadhan, Kompas Kiblat, serta Panduan Umroh, Sholat &amp; Jenazah.
              </li>
              <li className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-3.5">
                <strong className="text-[var(--primary-ink)] block mb-0.5">
                  Sinkronisasi Cloudflare D1
                </strong>
                Login Google otomatis menyinkronkan penanda, khatam, tasbih, murottal, dzikir kustom &amp; pengaturan.
              </li>
            </ul>
          )}

          {mode === 'coming_soon' && (
            <div className="text-center py-4 space-y-2.5">
              <p className="text-sm font-bold text-[var(--primary-ink)]">
                Fitur {comingSoonTitle} sedang disiapkan.
              </p>
              <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto leading-relaxed">
                InsyaAllah akan segera hadir dengan bacaan ringkas, sumber terpercaya, dan tampilan nyaman dibaca bersama keluarga.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full bg-[#0d7c49] hover:bg-[#0a663b] text-white font-bold text-xs py-2.5 rounded-xl cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
