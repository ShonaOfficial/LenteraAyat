import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RefreshCw, Square, X } from 'lucide-react';
import { EQURAN_API } from '../../data/constants';
import type { Ayat, QuizMode, QuizQuestion, QuizScope, SurahDetail } from '../../types';

interface QuizModalProps {
  open: boolean;
  currentSurah: SurahDetail | null;
  initialMode?: QuizMode;
  onClose: () => void;
  onJumpToAyat: (surahNo: number, ayatNo: number) => void;
  onPauseMurottal: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QuizModal({
  open,
  currentSurah,
  initialMode,
  onClose,
  onJumpToAyat,
  onPauseMurottal,
}: QuizModalProps) {
  const [mode, setMode] = useState<QuizMode>(initialMode ?? 'mix');
  const [scope, setScope] = useState<QuizScope>('juz30');
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [answered, setAnswered] = useState<null | { correct: boolean; pickedIdx?: number }>(null);
  const [puzzlePicked, setPuzzlePicked] = useState<number[]>([]);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setAudioPlaying(false);
  }, []);

  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (!open) {
      stopAudio();
    } else if (!prevOpenRef.current && initialMode) {
      setMode(initialMode);
      setQuestion(null);
    }
    prevOpenRef.current = open;
  }, [open, initialMode, stopAudio]);

  const loadQuestion = useCallback(async () => {
    stopAudio();
    setLoading(true);
    setAnswered(null);
    setPuzzlePicked([]);

    try {
      let surahData: SurahDetail | null = currentSurah;
      const pickSurahNo =
        scope === 'current' && currentSurah
          ? currentSurah.nomor
          : scope === 'juz30'
            ? 78 + Math.floor(Math.random() * 37)
            : 1 + Math.floor(Math.random() * 114);

      if (!surahData || surahData.nomor !== pickSurahNo) {
        const res = await fetch(`${EQURAN_API}/surat/${pickSurahNo}`);
        const json = (await res.json()) as { data?: SurahDetail };
        if (json.data) surahData = json.data;
      }

      if (!surahData || !surahData.ayat?.length) {
        setLoading(false);
        return;
      }

      const pool: Array<'sambung' | 'puzzle' | 'audio' | 'text'> = [
        'sambung',
        'puzzle',
        'audio',
        'text',
      ];
      const chosenMode =
        mode === 'mix' ? pool[Math.floor(Math.random() * pool.length)] : mode;

      const maxIdx = Math.max(0, surahData.ayat.length - (chosenMode === 'sambung' ? 2 : 1));
      const idx = Math.floor(Math.random() * (maxIdx + 1));
      const targetAyat: Ayat = surahData.ayat[idx];

      if (chosenMode === 'sambung' && surahData.ayat[idx + 1]) {
        const nextAyat = surahData.ayat[idx + 1];
        const distractors = shuffle(
          surahData.ayat.filter((a) => a.nomorAyat !== nextAyat.nomorAyat)
        ).slice(0, 3);
        const options = shuffle([
          { label: nextAyat.teksArab, sub: nextAyat.teksIndonesia, isCorrect: true },
          ...distractors.map((d) => ({
            label: d.teksArab,
            sub: d.teksIndonesia,
            isCorrect: false,
          })),
        ]);
        setQuestion({
          mode: 'sambung',
          surahNo: surahData.nomor,
          surahName: surahData.namaLatin,
          ayatNo: targetAyat.nomorAyat,
          targetAyat,
          promptLabel: `Lanjutan ayat setelah QS. ${surahData.namaLatin} : ${targetAyat.nomorAyat}`,
          promptArab: targetAyat.teksArab,
          promptLatin: targetAyat.teksLatin,
          options,
        });
      } else if (chosenMode === 'puzzle') {
        const words = targetAyat.teksArab.trim().split(/\s+/).filter(Boolean);
        const snippet = words.slice(0, Math.min(words.length, 6));
        setQuestion({
          mode: 'puzzle',
          surahNo: surahData.nomor,
          surahName: surahData.namaLatin,
          ayatNo: targetAyat.nomorAyat,
          targetAyat,
          promptLabel: `Susun urutan kata QS. ${surahData.namaLatin} : ${targetAyat.nomorAyat}`,
          promptLatin: targetAyat.teksIndonesia,
          puzzleAnswer: snippet,
          puzzleTokens: shuffle(snippet),
        });
      } else if (chosenMode === 'audio') {
        const audioUrl =
          targetAyat.audio?.['05'] ||
          targetAyat.audio?.['03'] ||
          Object.values(targetAyat.audio || {})[0];
        const distractors = shuffle(
          surahData.ayat.filter((a) => a.nomorAyat !== targetAyat.nomorAyat)
        ).slice(0, 3);
        const options = shuffle([
          {
            label: `Ayat ${targetAyat.nomorAyat}`,
            sub: targetAyat.teksIndonesia.slice(0, 80),
            isCorrect: true,
          },
          ...distractors.map((d) => ({
            label: `Ayat ${d.nomorAyat}`,
            sub: d.teksIndonesia.slice(0, 80),
            isCorrect: false,
          })),
        ]);
        setQuestion({
          mode: 'audio',
          surahNo: surahData.nomor,
          surahName: surahData.namaLatin,
          ayatNo: targetAyat.nomorAyat,
          targetAyat,
          promptLabel: `Dengarkan bacaan dari Surat ${surahData.namaLatin}, tebak nomor ayatnya`,
          audioUrl,
          options,
        });
      } else {
        const distractors = shuffle(
          surahData.ayat.filter((a) => a.nomorAyat !== targetAyat.nomorAyat)
        ).slice(0, 3);
        const options = shuffle([
          { label: targetAyat.teksIndonesia, isCorrect: true },
          ...distractors.map((d) => ({ label: d.teksIndonesia, isCorrect: false })),
        ]);
        setQuestion({
          mode: 'text',
          surahNo: surahData.nomor,
          surahName: surahData.namaLatin,
          ayatNo: targetAyat.nomorAyat,
          targetAyat,
          promptLabel: `Pilih terjemahan yang tepat untuk QS. ${surahData.namaLatin} : ${targetAyat.nomorAyat}`,
          promptArab: targetAyat.teksArab,
          options,
        });
      }
    } catch {
      setQuestion(null);
    } finally {
      setLoading(false);
    }
  }, [mode, scope, currentSurah, stopAudio]);

  useEffect(() => {
    if (open && !question && !loading) {
      loadQuestion();
    }
  }, [open, question, loading, loadQuestion]);

  if (!open) return null;

  const handleAnswerOption = (idx: number, isCorrect: boolean) => {
    if (answered) return;
    setAnswered({ correct: isCorrect, pickedIdx: idx });
    setScore((s) => ({
      correct: s.correct + (isCorrect ? 1 : 0),
      total: s.total + 1,
    }));
  };

  const handleTogglePuzzleToken = (idx: number) => {
    if (answered || !question?.puzzleTokens || !question.puzzleAnswer) return;
    const next = puzzlePicked.includes(idx)
      ? puzzlePicked.filter((i) => i !== idx)
      : [...puzzlePicked, idx];
    setPuzzlePicked(next);

    if (next.length === question.puzzleAnswer.length) {
      const assembled = next.map((i) => question.puzzleTokens![i]).join(' ');
      const target = question.puzzleAnswer.join(' ');
      const ok = assembled === target;
      setAnswered({ correct: ok });
      setScore((s) => ({ correct: s.correct + (ok ? 1 : 0), total: s.total + 1 }));
    }
  };

  const togglePlayClip = () => {
    if (!question?.audioUrl) return;
    onPauseMurottal();
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setAudioPlaying(false);
    }
    if (audioPlaying) {
      stopAudio();
    } else {
      audioRef.current.src = question.audioUrl;
      audioRef.current
        .play()
        .then(() => setAudioPlaying(true))
        .catch(() => setAudioPlaying(false));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[660px] max-h-[88vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
              Kuis Acak Al-Qur&apos;an
            </h2>
            <p className="text-[11.5px] font-semibold text-[var(--primary-ink)] tabular-nums">
              Skor: {score.correct} benar dari {score.total} soal
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup kuis"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode & Scope selectors */}
        <div className="shrink-0 px-5 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as QuizMode)}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--ink)] outline-none cursor-pointer"
          >
            <option value="mix">Mode: Campuran</option>
            <option value="sambung">Sambung Ayat</option>
            <option value="puzzle">Puzzle Susun Kata</option>
            <option value="audio">Tebak Suara MP3</option>
            <option value="text">Tebak Teks Arti</option>
          </select>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as QuizScope)}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--ink)] outline-none cursor-pointer"
          >
            <option value="juz30">Juz Amma (78–114)</option>
            <option value="all">Semua Surat (1–114)</option>
            <option value="current">Surat Aktif</option>
          </select>
          <button
            type="button"
            onClick={loadQuestion}
            className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--primary)] text-white px-3.5 py-1.5 text-[11.5px] font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Soal Baru
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading || !question ? (
            <p className="py-12 text-center text-[13px] font-semibold text-[var(--ink-muted)]">
              Menyiapkan soal kuis...
            </p>
          ) : (
            <>
              <p className="text-[12.5px] font-bold text-[var(--ink-muted)]">
                {question.promptLabel}
              </p>

              {question.promptArab && (
                <div className="rounded-2xl bg-[var(--primary-soft)] p-4">
                  <p dir="rtl" className="font-arabic text-[26px] leading-[2.1] text-right text-[var(--arab-ink)]">
                    {question.promptArab}
                  </p>
                </div>
              )}

              {question.mode === 'audio' && (
                <div className="rounded-2xl bg-[var(--primary-soft)] p-5 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlayClip}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] text-white px-6 py-3 text-[13px] font-bold cursor-pointer"
                  >
                    {audioPlaying ? (
                      <>
                        <Square className="w-4 h-4 fill-current" /> Hentikan Audio
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" /> Putar Potongan Ayat
                      </>
                    )}
                  </button>
                </div>
              )}

              {question.mode === 'puzzle' && question.puzzleTokens && question.puzzleAnswer && (
                <div className="space-y-3">
                  <p className="text-[12.5px] italic text-[var(--arti-ink)]">
                    Petunjuk arti: &ldquo;{question.promptLatin}&rdquo;
                  </p>
                  <div
                    dir="rtl"
                    className="min-h-[68px] rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-3 flex flex-wrap gap-2 items-center"
                  >
                    {puzzlePicked.length === 0 ? (
                      <span className="text-[12px] text-[var(--ink-muted)]" dir="ltr">
                        Ketuk kata Arab di bawah sesuai urutan bacaan (kanan ke kiri)
                      </span>
                    ) : (
                      puzzlePicked.map((tokIdx) => (
                        <button
                          key={tokIdx}
                          type="button"
                          onClick={() => handleTogglePuzzleToken(tokIdx)}
                          className="rounded-xl bg-[var(--primary)] text-white px-3 py-1.5 font-arabic text-[22px] cursor-pointer"
                        >
                          {question.puzzleTokens![tokIdx]}
                        </button>
                      ))
                    )}
                  </div>
                  <div dir="rtl" className="flex flex-wrap gap-2">
                    {question.puzzleTokens.map((tok, idx) => {
                      const used = puzzlePicked.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={used}
                          onClick={() => handleTogglePuzzleToken(idx)}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] px-3.5 py-2 font-arabic text-[22px] text-[var(--arab-ink)] cursor-pointer disabled:opacity-30"
                        >
                          {tok}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {question.options && (
                <div className="space-y-2">
                  {question.options.map((opt, idx) => {
                    const isPicked = answered?.pickedIdx === idx;
                    const showRight = answered && opt.isCorrect;
                    const showWrong = answered && isPicked && !opt.isCorrect;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={Boolean(answered)}
                        onClick={() => handleAnswerOption(idx, opt.isCorrect)}
                        className={`w-full rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                          showRight
                            ? 'bg-emerald-500/15 border-emerald-500 text-[var(--ink)]'
                            : showWrong
                              ? 'bg-rose-500/15 border-rose-500 text-[var(--ink)]'
                              : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
                        }`}
                      >
                        <p
                          dir={question.mode === 'sambung' ? 'rtl' : 'ltr'}
                          className={
                            question.mode === 'sambung'
                              ? 'font-arabic text-[23px] leading-[1.9] text-right'
                              : 'text-[13px] font-semibold leading-relaxed'
                          }
                        >
                          {opt.label}
                        </p>
                        {opt.sub && (
                          <p className="text-[11.5px] text-[var(--ink-muted)] mt-1 line-clamp-2">
                            {opt.sub}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {answered && (
                <div
                  className={`rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 ${
                    answered.correct
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <div>
                    <p className="text-[13.5px] font-extrabold">
                      {answered.correct ? 'MasyaAllah, Jawaban Benar!' : 'Belum Tepat, Coba Lagi'}
                    </p>
                    <p className="text-[12px] opacity-90">
                      QS. {question.surahName} : Ayat {question.ayatNo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToAyat(question.surahNo, question.ayatNo);
                      onClose();
                    }}
                    className="rounded-full bg-[var(--ink)] text-[var(--surface-strong)] px-4 py-1.5 text-[11.5px] font-bold cursor-pointer"
                  >
                    Lihat di Mushaf
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
