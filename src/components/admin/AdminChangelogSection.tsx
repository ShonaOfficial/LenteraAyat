import type { FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AppChangelog } from '../../types';

interface AdminChangelogSectionProps {
  changelog: AppChangelog;
  saving: boolean;
  newLogTitle: string;
  newLogDate: string;
  newLogDesc: string;
  editingLogIdx: number | null;
  editLogTitle: string;
  editLogDate: string;
  editLogDesc: string;
  onChangeChangelog: (updater: (prev: AppChangelog) => AppChangelog) => void;
  onChangeNewLogTitle: (v: string) => void;
  onChangeNewLogDate: (v: string) => void;
  onChangeNewLogDesc: (v: string) => void;
  onSetEditingLogIdx: (idx: number | null) => void;
  onChangeEditLogTitle: (v: string) => void;
  onChangeEditLogDate: (v: string) => void;
  onChangeEditLogDesc: (v: string) => void;
  onLoadAutoChangelog: () => void;
  onAddChangelogItem: () => void;
  onApplyEditLog: () => void;
  onMoveLogItem: (fromIdx: number, toIdx: number) => void;
  onStartEditLog: (idx: number) => void;
  onSubmit: (e: FormEvent) => void;
}

export function AdminChangelogSection({
  changelog,
  saving,
  newLogTitle,
  newLogDate,
  newLogDesc,
  editingLogIdx,
  editLogTitle,
  editLogDate,
  editLogDesc,
  onChangeChangelog,
  onChangeNewLogTitle,
  onChangeNewLogDate,
  onChangeNewLogDesc,
  onSetEditingLogIdx,
  onChangeEditLogTitle,
  onChangeEditLogDate,
  onChangeEditLogDesc,
  onLoadAutoChangelog,
  onAddChangelogItem,
  onApplyEditLog,
  onMoveLogItem,
  onStartEditLog,
  onSubmit,
}: AdminChangelogSectionProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[var(--primary-ink)]">
            Kelola Apa yang Baru
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Catatan pembaruan terisi otomatis dan setiap perubahan pengaturan di Admin Panel dapat tercatat otomatis. Anda tetap bebas mengedit, mengurutkan, menambah, atau menghapus setiap item kapan saja.
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadAutoChangelog}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep px-3.5 py-2 text-xs font-bold text-[var(--primary-ink)] cursor-pointer transition shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Muat Pembaruan Otomatis
        </button>
      </div>

      <div className="grid sm:grid-cols-[200px_1fr] gap-3 items-center">
        <label className="block space-y-1">
          <span className="text-xs font-bold text-[var(--ink)]">Nomor Versi</span>
          <input
            type="text"
            maxLength={24}
            value={changelog.version}
            onChange={(e) => onChangeChangelog((p) => ({ ...p, version: e.target.value }))}
            placeholder="0.0.1"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
          />
        </label>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--ink)]">
              Catat Otomatis Perubahan Admin
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
              Tambahkan catatan otomatis saat Anda menyimpan Menu, Doa, Donasi, Dedikasi, Pengumuman, atau SEO.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={changelog.autoTrack !== false}
            onClick={() =>
              onChangeChangelog((p) => ({ ...p, autoTrack: p.autoTrack === false ? true : false }))
            }
            className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
              changelog.autoTrack !== false ? 'bg-emeraldDeep' : 'bg-slate-400/50'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                changelog.autoTrack !== false ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Add New Entry */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-2.5">
        <p className="text-xs font-bold text-[var(--primary-ink)]">Tambah Catatan Manual</p>
        <div className="grid sm:grid-cols-[1fr_160px] gap-2.5">
          <input
            type="text"
            maxLength={120}
            value={newLogTitle}
            onChange={(e) => onChangeNewLogTitle(e.target.value)}
            placeholder="Judul pembaruan (misal: Kontrol Volume Audio)"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep"
          />
          <input
            type="date"
            value={newLogDate}
            onChange={(e) => onChangeNewLogDate(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
          />
        </div>
        <textarea
          rows={2}
          maxLength={320}
          value={newLogDesc}
          onChange={(e) => onChangeNewLogDesc(e.target.value)}
          placeholder="Deskripsi singkat pembaruan..."
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
        />
        <button
          type="button"
          onClick={onAddChangelogItem}
          className="la-accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambahkan ke Daftar
        </button>
      </div>

      {/* Entry List */}
      <div className="flex items-center justify-between text-[11px] font-bold text-[var(--ink-muted)] px-1">
        <span>Daftar Catatan ({changelog.items.length}/30)</span>
        <span>Klik ikon pensil untuk mengedit catatan</span>
      </div>

      {changelog.items.length === 0 ? (
        <p className="text-xs text-[var(--ink-muted)] text-center py-5 rounded-2xl border border-dashed border-[var(--border-subtle)]">
          Belum ada catatan pembaruan. Klik <strong>Muat Pembaruan Otomatis</strong> di atas atau tambahkan catatan manual.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {changelog.items.map((item, idx) => {
            const isEditing = editingLogIdx === idx;
            return (
              <li
                key={`${item.title}-${idx}`}
                className={`rounded-2xl border px-4 py-3 transition ${
                  isEditing
                    ? 'border-emeraldDeep bg-[var(--surface)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)]'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid sm:grid-cols-[1fr_160px] gap-2">
                      <input
                        type="text"
                        maxLength={120}
                        value={editLogTitle}
                        onChange={(e) => onChangeEditLogTitle(e.target.value)}
                        placeholder="Judul pembaruan"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] outline-none focus:border-emeraldDeep"
                      />
                      <input
                        type="date"
                        value={editLogDate}
                        onChange={(e) => onChangeEditLogDate(e.target.value)}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none focus:border-emeraldDeep tabular-nums"
                      />
                    </div>
                    <textarea
                      rows={2}
                      maxLength={320}
                      value={editLogDesc}
                      onChange={(e) => onChangeEditLogDesc(e.target.value)}
                      placeholder="Deskripsi singkat pembaruan..."
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-emeraldDeep resize-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onSetEditingLogIdx(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-1 text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={onApplyEditLog}
                        className="inline-flex items-center gap-1 rounded-lg bg-emeraldDeep hover:bg-emeraldDark text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Terapkan Edit
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs sm:text-sm font-bold text-[var(--primary-ink)]">
                          {item.title}
                        </p>
                        {item.date && (
                          <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums">
                            {item.date}
                          </span>
                        )}
                      </div>
                      {item.desc && (
                        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                          {item.desc}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveLogItem(idx, idx - 1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        aria-label="Geser ke atas"
                        title="Geser ke atas"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveLogItem(idx, idx + 1)}
                        disabled={idx === changelog.items.length - 1}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        aria-label="Geser ke bawah"
                        title="Geser ke bawah"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartEditLog(idx)}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--primary-ink)] cursor-pointer"
                        aria-label="Edit catatan"
                        title="Edit catatan"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingLogIdx === idx) onSetEditingLogIdx(null);
                          onChangeChangelog((p) => ({
                            ...p,
                            items: p.items.filter((_, i) => i !== idx),
                          }));
                        }}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                        aria-label="Hapus catatan"
                        title="Hapus catatan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            onSetEditingLogIdx(null);
            onChangeChangelog((p) => ({ ...p, items: [] }));
          }}
          className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
        >
          Kosongkan Semua Catatan
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Menyimpan...' : 'Simpan Apa yang Baru'}
        </button>
      </div>
    </form>
  );
}
