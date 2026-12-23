import { Bookmark, Check, Trash2, X } from 'lucide-react';
import { DAILY_AYAT_TARGETS, TOTAL_QURAN_AYAT } from '../../data/constants';
import type { BookmarkItem, KhatamState, LastRead } from '../../types';

interface BookmarksModalProps {
  open: boolean;
  bookmarks: BookmarkItem[];
  lastRead: LastRead | null;
  khatam: KhatamState;
  onClose: () => void;
  onJumpToAyat: (surahNo: number, ayatNo: number) => void;
  onDeleteBookmark: (id: string) => void;
  onChangeDailyTarget: (target: number) => void;
  onToggleJuzComplete: (juz: number) => void;
}

export function BookmarksModal({
  open,
  bookmarks,
  lastRead,
  khatam,
  onClose,
  onJumpToAyat,
  onDeleteBookmark,
  onChangeDailyTarget,
  onToggleJuzComplete,
}: BookmarksModalProps) {
  if (!open) return null;

  const totalRead = Object.keys(khatam.readAyatKeys || {}).length;
  const completedJuzCount = Object.values(khatam.completedJuz || {}).filter(Boolean).length;
  const dailyPct = Math.min(100, (khatam.todayCount / Math.max(1, khatam.dailyTarget)) * 100);
  const overallPct = Math.min(100, (totalRead / TOTAL_QURAN_AYAT) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[680px] max-h-[86vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
              Bookmark &amp; Progres Khatam
            </h2>
            <p className="text-[11.5px] text-[var(--ink-muted)] tabular-nums">
              {completedJuzCount}/30 Juz selesai · Streak {khatam.streak} hari
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup bookmark"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Daily Khatam Progress */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[13.5px] font-bold text-[var(--ink)]">
                Target Harian
              </h3>
              <div className="flex items-center gap-1">
                {DAILY_AYAT_TARGETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeDailyTarget(t)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer tabular-nums ${
                      khatam.dailyTarget === t
                        ? 'bg-[var(--primary)] text-white'
                        : 'bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--ink)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11.5px] font-semibold tabular-nums">
                <span className="text-[var(--ink-muted)]">Hari ini</span>
                <span className="text-[var(--primary-ink)]">
                  {khatam.todayCount} / {khatam.dailyTarget} ayat
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--primary)] transition-all"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11.5px] font-semibold tabular-nums">
                <span className="text-[var(--ink-muted)]">Total Ayat Dibaca</span>
                <span className="text-[var(--emerald)]">
                  {totalRead} / {TOTAL_QURAN_AYAT} ({overallPct.toFixed(1)}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--emerald)] transition-all"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
            </div>

            <div>
              <p className="text-[11.5px] font-bold text-[var(--ink-muted)] mb-2">
                Checklist 30 Juz (ketuk untuk tandai selesai)
              </p>
              <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => {
                  const done = Boolean(khatam.completedJuz[j]);
                  return (
                    <button
                      key={j}
                      type="button"
                      onClick={() => onToggleJuzComplete(j)}
                      className={`h-8 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-0.5 cursor-pointer tabular-nums transition-colors ${
                        done
                          ? 'bg-[var(--emerald)] text-white border-transparent'
                          : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--emerald)]'
                      }`}
                    >
                      {done ? <Check className="w-3 h-3" /> : j}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Last Read */}
          {lastRead && (
            <section className="rounded-2xl bg-[var(--emerald-soft)] border border-[var(--emerald)]/30 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--emerald)]">
                  Terakhir Dibaca
                </p>
                <p className="text-[15px] font-extrabold text-[var(--ink)]">
                  QS. {lastRead.surahName} : Ayat {lastRead.ayatNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onJumpToAyat(lastRead.surahNo, lastRead.ayatNo);
                  onClose();
                }}
                className="rounded-full bg-[var(--emerald)] text-white px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Lanjutkan
              </button>
            </section>
          )}

          {/* Bookmarks List */}
          <section className="space-y-2.5">
            <h3 className="text-[13.5px] font-bold text-[var(--ink)] flex items-center gap-1.5">
              <Bookmark className="w-4 h-4 text-[var(--gold)]" />
              Ayat Tersimpan ({bookmarks.length})
            </h3>
            {bookmarks.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-[var(--ink-muted)] rounded-2xl border border-dashed border-[var(--border-subtle)]">
                Belum ada ayat yang ditandai bookmark.
              </p>
            ) : (
              bookmarks.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 flex items-start justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToAyat(b.surahNo, b.ayatNo);
                      onClose();
                    }}
                    className="flex-1 text-left cursor-pointer"
                  >
                    <p className="text-[12px] font-extrabold text-[var(--gold)] mb-1">
                      QS. {b.surahName} : {b.ayatNo}
                    </p>
                    <p dir="rtl" className="font-arabic text-[20px] text-[var(--arab-ink)] text-right leading-relaxed line-clamp-1">
                      {b.arab}
                    </p>
                    <p className="text-[12px] text-[var(--arti-ink)] mt-1 line-clamp-2">
                      {b.arti}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBookmark(b.id)}
                    className="p-1.5 text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer shrink-0"
                    aria-label="Hapus bookmark"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
