import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { DzikirItem } from '../types';

interface DzikirViewProps {
  items: DzikirItem[];
  adminDoaMeta?: Record<string, string>;
  onAddCustom: (item: Omit<DzikirItem, 'id' | 'isCustom'>) => void;
  onDeleteCustom: (id: string) => void;
  onOpenInTasbih: (id: string) => void;
  onToast: (msg: string) => void;
}

export function DzikirView({
  items,
  adminDoaMeta,
  onAddCustom,
  onDeleteCustom,
  onOpenInTasbih,
  onToast,
}: DzikirViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [arab, setArab] = useState('');
  const [latin, setLatin] = useState('');
  const [arti, setArti] = useState('');
  const [target, setTarget] = useState(33);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onToast('Judul dzikir atau doa wajib diisi');
      return;
    }
    onAddCustom({
      title: title.trim(),
      arab: arab.trim(),
      latin: latin.trim(),
      arti: arti.trim(),
      target: Math.max(1, Math.min(10000, Number(target) || 33)),
    });
    setTitle('');
    setArab('');
    setLatin('');
    setArti('');
    setTarget(33);
    setShowForm(false);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-5">
      <div className="max-w-[920px] mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--ink)]">
              Dzikir &amp; Doa Pribadi
            </h1>
            <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
              Pilih bacaan untuk langsung dihitung di Tasbih Digital, atau tambahkan doa pilihan sendiri.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] text-white px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Tutup Form' : 'Tambah Dzikir'}
          </button>
        </div>

        {/* Custom Dzikir Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-5 space-y-3 animate-modal-rise"
          >
            <h2 className="text-[14px] font-bold text-[var(--ink)]">
              Tambah Dzikir / Doa Kustom
            </h2>
            <div className="grid sm:grid-cols-[1fr_140px] gap-3">
              <label className="block space-y-1">
                <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                  Judul Bacaan *
                </span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Doa Kesembuhan"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                  Target Hitung
                </span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={target}
                  onChange={(e) => setTarget(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)] tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Teks Arab (opsional)
              </span>
              <input
                type="text"
                dir="rtl"
                value={arab}
                onChange={(e) => setArab(e.target.value)}
                placeholder="بِسْمِ اللّٰهِ..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-arabic text-[20px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Latin
              </span>
              <input
                type="text"
                value={latin}
                onChange={(e) => setLatin(e.target.value)}
                placeholder="Transliterasi bacaan"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11.5px] font-bold text-[var(--ink-muted)]">
                Arti / Terjemahan
              </span>
              <textarea
                rows={2}
                value={arti}
                onChange={(e) => setArti(e.target.value)}
                placeholder="Makna doa atau dzikir..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--primary)] resize-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs font-bold text-[var(--ink-muted)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-full bg-[var(--primary)] text-white px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Simpan Dzikir
              </button>
            </div>
          </form>
        )}

        {/* Dzikir Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-4 flex flex-col justify-between gap-3"
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 className="text-[14.5px] font-bold text-[var(--ink)]">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                      {item.isCustom
                        ? 'Dzikir Kustom'
                        : adminDoaMeta?.[item.id]
                          ? `${adminDoaMeta[item.id]} · Pilihan Admin`
                          : 'Bawaan'}{' '}
                      · Target {item.target}x
                    </p>
                  </div>
                  {item.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustom(item.id)}
                      className="p-1.5 text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                      aria-label={`Hapus ${item.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {item.arab && (
                  <p
                    dir="rtl"
                    className="font-arabic text-[24px] leading-[1.9] text-[var(--arab-ink)] text-right my-2"
                  >
                    {item.arab}
                  </p>
                )}
                {item.latin && (
                  <p className="text-[12px] font-semibold italic text-[var(--primary-ink)] mb-1">
                    {item.latin}
                  </p>
                )}
                {item.arti && (
                  <p className="text-[12px] leading-relaxed text-[var(--arti-ink)]">
                    &ldquo;{item.arti}&rdquo;
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenInTasbih(item.id)}
                className="w-full rounded-xl bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary-ink)] hover:text-white py-2 text-[12px] font-bold cursor-pointer transition-colors"
              >
                Hitung di Tasbih
              </button>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
