import { PlusSquare, Share, X } from 'lucide-react';

interface IOSInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function IOSInstallModal({ open, onClose }: IOSInstallModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--ink)]">
              Pasang LenteraAyat di iPhone / iPad
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Ikuti 2 langkah singkat di Safari untuk layar penuh seperti aplikasi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-xs text-[var(--ink)]">
          <li className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
            <span className="w-9 h-9 rounded-xl bg-teal-500/15 text-[var(--primary-ink)] flex items-center justify-center shrink-0">
              <Share className="w-4 h-4" />
            </span>
            <span>
              Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
            <span className="w-9 h-9 rounded-xl bg-amber-400/15 text-amber-400 [html.theme-sepia_&]:text-amber-700 flex items-center justify-center shrink-0">
              <PlusSquare className="w-4 h-4" />
            </span>
            <span>
              Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer hover:opacity-95 transition"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
