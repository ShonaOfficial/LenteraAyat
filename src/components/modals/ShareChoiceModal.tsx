import { Image as ImageIcon, Link2, Share2, UserCircle, X } from 'lucide-react';

interface ShareChoiceModalProps {
  open: boolean;
  title: string;
  url: string;
  onChooseProfile?: () => void;
  onChooseImage: () => void;
  onChooseLink: () => void;
  onClose: () => void;
}

export function ShareChoiceModal({
  open,
  title,
  url,
  onChooseProfile,
  onChooseImage,
  onChooseLink,
  onClose,
}: ShareChoiceModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pilih cara bagikan"
    >
      <div
        className="glass-panel animate-modal-rise rounded-3xl w-full max-w-sm border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--ink)]">Bagikan</h3>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pilihan bagikan"
            className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          {onChooseProfile && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onChooseProfile();
              }}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emerald-400/60 hover:bg-emerald-500/10 text-left transition cursor-pointer group"
            >
              <span className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <UserCircle className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[var(--ink)]">Bagikan ke Profil</p>
                <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug">
                  Tampilkan di halaman profil Anda dengan catatan renungan
                </p>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onChooseImage();
            }}
            className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--gold-accent)] hover:bg-[var(--gold-soft)] text-left transition cursor-pointer group"
          >
            <span className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <ImageIcon className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[var(--ink)]">Gambar</p>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug">
                Simpan atau bagikan kartu kutipan lengkap dengan URL
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onChooseLink();
            }}
            className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] text-left transition cursor-pointer group"
          >
            <span className="w-10 h-10 rounded-xl bg-teal-500/20 text-[var(--primary-ink)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Link2 className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[var(--ink)]">Link / URL</p>
              <p className="text-[11px] text-[var(--ink-muted)] truncate leading-snug">
                {url}
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
