import { useState } from 'react';
import { BookOpen, Loader2, Send, Sparkles, UserCircle, X } from 'lucide-react';
import type { CloudAuth, ProfilePost, ShareToProfilePayload } from '../../types';
import { extractApiErrorMessage } from '../../utils/avatar';
import { createProfilePost } from '../../utils/cloudSync';

interface ShareToProfileModalProps {
  open: boolean;
  payload: ShareToProfilePayload | null;
  cloudAuth: CloudAuth;
  onClose: () => void;
  onRequireLogin: () => void;
  onShared?: (post: ProfilePost) => void;
  onToast: (msg: string) => void;
}

const KIND_LABELS = {
  doa: 'Doa',
  dzikir: 'Dzikir',
  ayat: "Ayat Al-Qur'an",
} as const;

export function ShareToProfileModal({
  open,
  payload,
  cloudAuth,
  onClose,
  onRequireLogin,
  onShared,
  onToast,
}: ShareToProfileModalProps) {
  const [caption, setCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open || !payload) return null;

  const handleClose = () => {
    setCaption('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAuth.token || !cloudAuth.user) {
      handleClose();
      onRequireLogin();
      return;
    }
    setSubmitting(true);
    try {
      const post = await createProfilePost(cloudAuth.token, {
        ...payload,
        caption: caption.trim(),
      });
      onToast(`${KIND_LABELS[payload.itemKind]} berhasil dibagikan ke halaman Profil Anda.`);
      onShared?.(post);
      handleClose();
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Gagal membagikan ke halaman profil.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Bagikan ke Profil"
    >
      <div
        className="glass-panel animate-modal-rise rounded-3xl w-full max-w-md max-h-[88vh] flex flex-col border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-teal-500/20 text-[var(--primary-ink)] flex items-center justify-center shrink-0">
              <UserCircle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--ink)]">Bagikan ke Profil</h3>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                Tampilkan {KIND_LABELS[payload.itemKind].toLowerCase()} ini di halaman profil Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup modal bagikan ke profil"
            className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!cloudAuth.token || !cloudAuth.user ? (
          <div className="p-6 text-center space-y-3">
            <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
              Masuk dengan akun Anda terlebih dahulu untuk membagikan doa, dzikir, atau ayat ke halaman Profil.
            </p>
            <button
              type="button"
              onClick={() => {
                handleClose();
                onRequireLogin();
              }}
              className="btn-gold-neu px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Masuk Sekarang
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
            {/* Caption input */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--ink)]">
                Catatan / Refleksi <span className="font-normal text-[var(--ink-muted)]">(opsional)</span>
              </label>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, 400))}
                rows={3}
                placeholder="Tulis pengingat, rasa syukur, atau doa singkat..."
                className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--primary)]"
              />
              <p className="text-[10px] text-[var(--ink-muted)] text-right tabular-nums">
                {caption.length}/400
              </p>
            </div>

            {/* Content preview card */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--primary-soft)] text-[var(--primary-ink)]">
                  {payload.itemKind === 'ayat' ? (
                    <BookOpen className="w-3 h-3" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  {KIND_LABELS[payload.itemKind]}
                </span>
              </div>
              <p className="text-xs font-bold text-[var(--ink)] leading-snug">{payload.title}</p>
              {payload.arab && (
                <p
                  dir="rtl"
                  className="font-arabic text-[22px] leading-[1.9] text-[var(--arab-ink)] text-right line-clamp-3"
                >
                  {payload.arab}
                </p>
              )}
              {payload.latin && (
                <p className="text-[11.5px] italic text-[var(--primary-ink)] line-clamp-2">
                  {payload.latin}
                </p>
              )}
              {payload.arti && (
                <p className="text-[11.5px] text-[var(--arti-ink)] leading-relaxed line-clamp-3">
                  &ldquo;{payload.arti}&rdquo;
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 btn-gold-neu py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Bagikan Sekarang
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
