import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play, RefreshCw, Square } from 'lucide-react';
import { EQURAN_API } from '../data/constants';
import type { Ayat, QuizMode, QuizQuestion, QuizScope, SurahDetail } from '../types';
import { VolumeControl } from './VolumeControl';
import { announceAudioPlay, subscribeOtherAudioPlay } from '../utils/audioHub';

interface QuranQuizViewProps {
  currentSurah: SurahDetail | null;
  initialMode?: QuizMode;
  volume: number;
  onChangeVolume: (v: number) => void;
  onBack: () => void;
  onJumpToAyat: (surahNo: number, ayatNo: number) => void;
  onPauseMurottal: () => void;
  onMurottalTick: (secondsDelta: number) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QuranQuizView({
  currentSurah,
  initialMode = 'mix',
  volume,
  onChangeVolume,
  onBack,
  onJumpToAyat,
  onPauseMurottal,
  onMurottalTick,
}: QuranQuizViewProps) {
  const [mode, setMode] = useState<QuizMode>(initialMode);
  const [scope, setScope] = useState<QuizScope>('juz30');
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [answered, setAnswered] = useState<null | { correct: boolean; pickedIdx?: number }>(null);
  const [puzzlePicked, setPuzzlePicked] = useState<number[]>([]);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastStatTickRef = useRef<number>(0);
  const onMurottalTickRef = useRef(onMurottalTick);
  onMurottalTickRef.current = onMurottalTick;

  const flushStatTick = useCallback((discard = false) => {
    const prev = lastStatTickRef.current;
    if (!discard && prev > 0) {
      const delta = (Date.now() - prev) / 1000;
      if (delta > 0 && delta <= 15) {
        onMurottalTickRef.current(delta);
      }
    }
    lastStatTickRef.current = 0;
  }, []);

  const stopAudio = useCallback(() => {
    flushStatTick();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setAudioPlaying(false);
  }, [flushStatTick]);

  // Stop audio on unmount or when another audio source starts playing
  useEffect(() => {
    const unsub = subscribeOtherAudioPlay('quiz', () => {
      stopAudio();
    });
    return () => {
      unsub();
      stopAudio();
    };
  }, [stopAudio]);

  // Sync mode when switching directly between Kuis Ayat and Susun Ayat
  useEffect(() => {
    setMode(initialMode);
    setQuestion(null);
    setAnswered(null);
    setPuzzlePicked([]);
  }, [initialMode]);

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
    if (!question && !loading) {
      loadQuestion();
    }
  }, [question, loading, loadQuestion]);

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
      const el = new Audio();
      el.onplaying = () => {
        if (lastStatTickRef.current === 0) lastStatTickRef.current = Date.now();
      };
      el.ontimeupdate = () => {
        if (!el.paused && !el.ended && el.readyState >= 2) {
          const now = Date.now();
          if (lastStatTickRef.current === 0) {
            lastStatTickRef.current = now;
          } else {
            const delta = (now - lastStatTickRef.current) / 1000;
            if (delta >= 2) {
              onMurottalTickRef.current(Math.min(delta, 15));
              lastStatTickRef.current = now;
            }
          }
        }
      };
      el.onwaiting = () => flushStatTick();
      el.onpause = () => flushStatTick();
      el.onended = () => {
        flushStatTick();
        setAudioPlaying(false);
      };
      el.onerror = () => {
        flushStatTick(true);
        setAudioPlaying(false);
      };
      audioRef.current = el;
    }
    if (audioPlaying) {
      stopAudio();
    } else {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
      audioRef.current.src = question.audioUrl;
      audioRef.current
        .play()
        .then(() => {
          announceAudioPlay('quiz');
          setAudioPlaying(true);
          if (lastStatTickRef.current === 0) lastStatTickRef.current = Date.now();
        })
        .catch(() => {
          flushStatTick(true);
          setAudioPlaying(false);
        });
    }
  };

  const pageTitle = mode === 'puzzle' ? 'Susun Ayat' : 'Kuis Ayat Al-Qur\'an';
  const pageSubtitle =
    mode === 'puzzle'
      ? 'Latih hafalan dengan merangkai urutan kata ayat Al-Qur\'an.'
      : 'Sambung ayat, susun kata, tebak suara MP3, dan tebak arti.';

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[820px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        {/* Page Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)] truncate">
                {pageTitle}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] truncate">
                {pageSubtitle}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] px-3 py-1.5 rounded-xl tabular-nums shrink-0">
            Skor {score.correct}/{score.total}
          </span>
        </div>

        {/* Quiz Card */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          {/* Mode & Scope Controls */}
          <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--surface)]/70 flex flex-wrap items-center gap-2">
            <select
              aria-label="Mode Kuis"
              value={mode}
              onChange={(e) => setMode(e.target.value as QuizMode)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] outline-none cursor-pointer"
            >
              <option value="mix">Mode: Campuran</option>
              <option value="sambung">Sambung Ayat</option>
              <option value="puzzle">Puzzle Susun Kata</option>
              <option value="audio">Tebak Suara MP3</option>
              <option value="text">Tebak Teks Arti</option>
            </select>
            <select
              aria-label="Cakupan Surat"
              value={scope}
              onChange={(e) => setScope(e.target.value as QuizScope)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-3 py-2 text-xs font-bold text-[var(--ink)] outline-none cursor-pointer"
            >
              <option value="juz30">Juz Amma (78–114)</option>
              <option value="all">Semua Surat (1–114)</option>
              <option value="current">Surat Aktif</option>
            </select>
            <button
              type="button"
              onClick={loadQuestion}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Soal Baru
            </button>
          </div>

          {/* Question Body */}
          <div className="p-5 sm:p-6 space-y-5">
            {loading || !question ? (
              <div className="py-14 flex flex-col items-center justify-center gap-2.5 text-[var(--ink-muted)]">
                <div className="w-8 h-8 rounded-full border-3 border-[var(--primary-soft)] border-t-emeraldDeep animate-spin" />
                <p className="text-xs font-semibold">Menyiapkan soal kuis...</p>
              </div>
            ) : (
              <>
                <p className="text-xs sm:text-[13px] font-bold text-[var(--ink-muted)]">
                  {question.promptLabel}
                </p>

                {question.promptArab && (
                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-5">
                    <p
                      dir="rtl"
                      className="font-arabic text-[26px] sm:text-[32px] leading-[2.15] text-right text-[var(--arab-ink)]"
                    >
                      {question.promptArab}
                    </p>
                  </div>
                )}

                {question.mode === 'audio' && (
                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-6 flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={togglePlayClip}
                      className="inline-flex items-center gap-2 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-6 py-3 text-sm font-bold cursor-pointer transition shadow-sm"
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
                    <VolumeControl
                      volume={volume}
                      onChangeVolume={(next) => {
                        onChangeVolume(next);
                        if (audioRef.current) audioRef.current.volume = next;
                      }}
                    />
                  </div>
                )}

                {question.mode === 'puzzle' && question.puzzleTokens && question.puzzleAnswer && (
                  <div className="space-y-3.5">
                    <p className="text-xs sm:text-[13px] italic text-[var(--arti-ink)]">
                      Petunjuk arti: &ldquo;{question.promptLatin}&rdquo;
                    </p>
                    <div
                      dir="rtl"
                      className="min-h-[76px] rounded-2xl border-2 border-dashed border-emeraldDeep/35 bg-[var(--surface)] p-3.5 flex flex-wrap gap-2 items-center"
                    >
                      {puzzlePicked.length === 0 ? (
                        <span className="text-xs text-[var(--ink-muted)]" dir="ltr">
                          Ketuk kata Arab di bawah sesuai urutan bacaan (kanan ke kiri)
                        </span>
                      ) : (
                        puzzlePicked.map((tokIdx) => (
                          <button
                            key={tokIdx}
                            type="button"
                            onClick={() => handleTogglePuzzleToken(tokIdx)}
                            className="rounded-xl bg-emeraldDeep text-white px-3.5 py-1.5 font-arabic text-[22px] cursor-pointer shadow-sm"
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
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-emeraldDeep px-4 py-2 font-arabic text-[22px] text-[var(--arab-ink)] cursor-pointer disabled:opacity-30 transition"
                          >
                            {tok}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {question.options && (
                  <div className="space-y-2.5">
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
                          className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                            showRight
                              ? 'bg-emerald-500/15 border-emerald-600 text-[var(--ink)]'
                              : showWrong
                                ? 'bg-rose-500/15 border-rose-500 text-[var(--ink)]'
                                : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-emeraldDeep'
                          }`}
                        >
                          <p
                            dir={question.mode === 'sambung' ? 'rtl' : 'ltr'}
                            className={
                              question.mode === 'sambung'
                                ? 'font-arabic text-[24px] leading-[1.95] text-right'
                                : 'text-xs sm:text-[13.5px] font-semibold leading-relaxed'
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
                    className={`rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border ${
                      answered.correct
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-500/12 border-rose-500/35 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-extrabold">
                        {answered.correct ? 'MasyaAllah, Jawaban Benar!' : 'Belum Tepat, Coba Lagi'}
                      </p>
                      <p className="text-xs opacity-90">
                        QS. {question.surahName} : Ayat {question.ayatNo}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToAyat(question.surahNo, question.ayatNo)}
                      className="rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2 text-xs font-bold cursor-pointer transition"
                    >
                      Lihat di Mushaf
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
