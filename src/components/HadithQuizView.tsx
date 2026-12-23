import { useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { HADITH_QUIZ } from '../data/learningContent';

interface HadithQuizViewProps {
  onBack: () => void;
}

export function HadithQuizView({ onBack }: HadithQuizViewProps) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const item = HADITH_QUIZ[index];

  const handlePick = (optIdx: number) => {
    if (picked !== null) return;
    setPicked(optIdx);
    if (optIdx === item.correctIndex) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (index + 1 >= HADITH_QUIZ.length) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setPicked(null);
    }
  };

  const handleRestart = () => {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[780px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)]">
                Kuis Hadits
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                Uji wawasan hadits-hadits pilihan yang sering diamalkan sehari-hari.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--primary-ink)] px-3 py-1.5 rounded-xl tabular-nums shrink-0">
            Skor {score}/{HADITH_QUIZ.length}
          </span>
        </div>

        {finished ? (
          <section
            className="hero-pattern rounded-3xl p-8 text-white text-center space-y-4 border border-[#1d5e4c]"
            style={{ boxShadow: 'var(--shadow-soft)' }}
          >
            <p className="text-xs font-bold uppercase tracking-widest text-goldLight">
              Selesai
            </p>
            <div className="text-5xl font-extrabold tabular-nums">
              {score} / {HADITH_QUIZ.length}
            </div>
            <p className="text-sm text-emerald-100 max-w-md mx-auto">
              {score === HADITH_QUIZ.length
                ? 'MasyaAllah, semua jawaban tepat! Semoga menjadi ilmu yang bermanfaat.'
                : 'Alhamdulillah, terus ulangi agar semakin hafal dan paham makna hadits Nabi.'}
            </p>
            <button
              type="button"
              onClick={handleRestart}
              className="btn-gold text-emeraldDark font-bold text-xs px-6 py-2.5 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Ulangi Kuis
            </button>
          </section>
        ) : (
          <section
            className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 space-y-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-muted)] tabular-nums">
              <span>
                Pertanyaan {index + 1} dari {HADITH_QUIZ.length}
              </span>
              <span>{item.source}</span>
            </div>

            <div className="space-y-3">
              <h2 className="text-base sm:text-lg font-extrabold text-[var(--primary-ink)] leading-snug">
                {item.question}
              </h2>
              {item.arabic && (
                <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-4 text-center">
                  <p dir="rtl" className="font-arabic text-2xl sm:text-3xl text-[var(--arab-ink)]">
                    {item.arabic}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {item.options.map((opt, optIdx) => {
                const isSelected = picked === optIdx;
                const isRight = picked !== null && optIdx === item.correctIndex;
                const isWrong = picked !== null && isSelected && optIdx !== item.correctIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => handlePick(optIdx)}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-xs sm:text-sm font-semibold transition cursor-pointer ${
                      isRight
                        ? 'bg-emerald-500/15 border-emerald-600 text-[var(--ink)]'
                        : isWrong
                          ? 'bg-rose-500/15 border-rose-500 text-[var(--ink)]'
                          : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className="rounded-2xl bg-mintBanner/70 dark:bg-emerald-950/40 border border-[#b9e6d5] dark:border-emerald-800/60 p-4 space-y-3">
                <p className="text-xs sm:text-sm font-bold text-emeraldDeep dark:text-emerald-200">
                  {picked === item.correctIndex
                    ? 'MasyaAllah, jawaban Anda tepat!'
                    : 'Belum tepat, mari simak penjelasannya:'}
                </p>
                <p className="text-xs sm:text-[13px] text-[var(--arti-ink)] leading-relaxed">
                  {item.explanation}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="bg-[#0d7c49] hover:bg-[#0a663b] text-white text-xs font-bold px-5 py-2 rounded-xl cursor-pointer"
                  >
                    {index + 1 >= HADITH_QUIZ.length ? 'Lihat Skor' : 'Pertanyaan Berikutnya'}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
