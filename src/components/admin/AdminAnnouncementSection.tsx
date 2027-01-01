import type { FormEvent } from 'react';
import { Save } from 'lucide-react';
import type { AppAnnouncement } from '../../types';

interface AdminAnnouncementSectionProps {
  announcement: AppAnnouncement;
  saving: boolean;
  onChange: (updater: (prev: AppAnnouncement) => AppAnnouncement) => void;
  onSubmit: (e: FormEvent) => void;
}

export function AdminAnnouncementSection({
  announcement,
  saving,
  onChange,
  onSubmit,
}: AdminAnnouncementSectionProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
            Banner Pengumuman Beranda
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Ditampilkan di bagian paling atas halaman Beranda untuk seluruh pengguna.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={announcement.enabled}
          onClick={() => onChange((p) => ({ ...p, enabled: !p.enabled }))}
          className={`relative w-12 h-7 rounded-full transition cursor-pointer shrink-0 ${
            announcement.enabled ? 'bg-emeraldDeep' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              announcement.enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-bold text-[var(--ink)]">Judul Pengumuman</span>
          <input
            type="text"
            maxLength={140}
            value={announcement.title}
            onChange={(e) => onChange((p) => ({ ...p, title: e.target.value }))}
            placeholder="Contoh: Belajar Iqra' lebih interaktif cobain deh!"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-[var(--ink)]">Pesan Singkat</span>
          <textarea
            rows={3}
            maxLength={280}
            value={announcement.message}
            onChange={(e) => onChange((p) => ({ ...p, message: e.target.value }))}
            placeholder="Contoh: Klik menu Iqra & Tajwid untuk mencoba latihan baca jilid 1-6."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
          />
        </label>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Menyimpan...' : 'Simpan Pengumuman'}
        </button>
      </div>
    </form>
  );
}
