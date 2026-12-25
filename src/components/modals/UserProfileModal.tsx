import { useState } from 'react';
import { Flag, Loader2, MessageSquare, Shield, X } from 'lucide-react';
import type { CloudAuth, PublicUserProfile } from '../../types';
import { isSafeAvatarUrl } from '../../utils/avatar';
import { reportUserProfile } from '../../utils/cloudSync';

interface UserProfileModalProps {
  profile: PublicUserProfile | null;
  cloudAuth: CloudAuth;
  dmEnabled?: boolean;
  onClose: () => void;
  onStartMessage: (profile: PublicUserProfile) => void;
  onRequireLogin: () => void;
  onToast: (msg: string) => void;
}

const REPORT_REASONS = [
  'Nama pengguna tidak pantas',
  'Foto profil tidak pantas',
  'Spam atau penipuan',
  'Pelecehan atau ujaran kebencian',
];

export function UserProfileModal({
  profile,
  cloudAuth,
  dmEnabled = true,
  onClose,
  onStartMessage,
  onRequireLogin,
  onToast,
}: UserProfileModalProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!profile) return null;

  const isSelf = Boolean(cloudAuth.user?.id && cloudAuth.user.id === profile.id);
  const canShowImg = isSafeAvatarUrl(profile.picture);
  const initial = (profile.name || 'P').trim().slice(0, 1).toUpperCase();

  const handleClose = () => {
    setReportOpen(false);
    setCustomNote('');
    setSelectedReason(REPORT_REASONS[0]);
    onClose();
  };

  const handleMessageClick = () => {
    if (!cloudAuth.token || !cloudAuth.user) {
      handleClose();
      onRequireLogin();
      return;
    }
    const target = profile;
    handleClose();
    onStartMessage(target);
  };

  const handleSubmitReport = async () => {
    if (!cloudAuth.token || !cloudAuth.user) {
      handleClose();
      onRequireLogin();
      return;
    }
    const reasonText = customNote.trim()
      ? `${selectedReason} — ${customNote.trim()}`
      : selectedReason;
    setSubmitting(true);
    try {
      await reportUserProfile(cloudAuth.token, profile.id, reasonText);
      onToast('Laporan profil terkirim ke Admin.');
      handleClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      onToast(msg && msg.length < 120 ? msg : 'Gagal mengirim laporan profil.');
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
      aria-label={`Profil ${profile.name}`}
    >
      <div
        className="glass-panel rounded-3xl w-full max-w-sm p-5 border border-[var(--border-subtle)] shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {canShowImg ? (
              <img
                src={profile.picture}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-[var(--border-subtle)] shrink-0"
              />
            ) : (
              <div
                className="w-14 h-14 rounded-2xl font-bold text-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--cta-grad)', color: 'var(--cta-ink)' }}
              >
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-base font-bold text-[var(--ink)] truncate">
                  {profile.name}
                </h3>
                {profile.isAdmin && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/35">
                    <Shield className="w-2.5 h-2.5" />
                    Admin
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {isSelf ? 'Profil Anda' : 'Anggota Komunitas Lentera Ayat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup profil"
            className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isSelf && !reportOpen && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleMessageClick}
              disabled={!dmEnabled && !cloudAuth.user?.isAdmin}
              className="btn-gold-neu w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <MessageSquare className="w-4 h-4" />
              {!dmEnabled && !cloudAuth.user?.isAdmin
                ? 'Pesan Langsung Dikunci'
                : 'Kirim Pesan Langsung'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!cloudAuth.token || !cloudAuth.user) {
                  handleClose();
                  onRequireLogin();
                  return;
                }
                setReportOpen(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border border-rose-400/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              Laporkan Profil
            </button>
          </div>
        )}

        {!isSelf && reportOpen && (
          <div className="space-y-3 pt-1 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-bold text-[var(--ink)]">Alasan Laporan Profil</p>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                    selectedReason === reason
                      ? 'border-rose-400/60 bg-rose-500/15 text-[var(--ink)]'
                      : 'border-[var(--border-subtle)] bg-black/15 text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="profile-report-reason"
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="accent-rose-400"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>
            <textarea
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value.slice(0, 240))}
              placeholder="Catatan tambahan (opsional)"
              rows={2}
              className="w-full rounded-xl px-3 py-2 text-xs bg-black/20 border border-[var(--border-subtle)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-rose-400/60"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold neu-inset text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitReport}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white hover:bg-rose-400 disabled:opacity-60 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Kirim Laporan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
