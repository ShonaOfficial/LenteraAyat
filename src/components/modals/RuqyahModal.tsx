import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import {
  EQURAN_API,
  RQ_SILENT_WAV,
  RUQYAH_CATALOG,
  RUQYAH_CATEGORY_ORDER,
  RUQYAH_QARI_OPTIONS,
} from '../../data/constants';
import type { Ayat, RuqyahCategoryKey, SurahDetail } from '../../types';

interface RuqyahModalProps {
  open: boolean;
  qari: string;
  onChangeQari: (q: string) => void;
  onClose: () => void;
  onPauseMurottal: () => void;
}

const REPEAT_OPTIONS = [1, 3, 5, 7, 10, 0] as const;

export function RuqyahModal({
  open,
  qari,
  onChangeQari,
  onClose,
  onPauseMurottal,
}: RuqyahModalProps) {
  const [catKey, setCatKey] = useState<RuqyahCategoryKey>('semua');
  const [trackIdx, setTrackIdx] = useState(0);
  const [ayatOffset, setAyatOffset] = useState(0);
  const [repeatMax, setRepeatMax] = useState(1);
  const [repeatCount, setRepeatCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [surahCache, setSurahCache] = useState<Record<number, SurahDetail>>({});
  const [currentAyat, setCurrentAyat] = useState<Ayat | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveRef = useRef<HTMLAudioElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const cat = RUQYAH_CATALOG[catKey];
  const track = cat.tracks[trackIdx] || cat.tracks[0];
  const trackLen = track ? track.end - track.start + 1 : 1;

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: string) => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Ignore unsupported wakeLock
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
  }, []);

  const fetchSurah = useCallback(
    async (num: number): Promise<SurahDetail | null> => {
      if (surahCache[num]) return surahCache[num];
      try {
        const res = await fetch(`${EQURAN_API}/surat/${num}`);
        const json = (await res.json()) as { data?: SurahDetail };
        if (json.data) {
          setSurahCache((prev) => ({ ...prev, [num]: json.data! }));
          return json.data;
        }
      } catch {
        // Ignore network error
      }
      return null;
    },
    [surahCache]
  );

  // Load current ayat data when track or offset changes
  useEffect(() => {
    if (!open || !track) return;
    let cancelled = false;
    setLoading(true);
    fetchSurah(track.surah).then((s) => {
      if (cancelled) return;
      setLoading(false);
      if (!s) return;
      const targetNo = Math.min(track.end, track.start + ayatOffset);
      const found = s.ayat.find((a) => a.nomorAyat === targetNo) || null;
      setCurrentAyat(found);

      // Update Media Session metadata
      if (found && 'mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${s.namaLatin} · Ayat ${found.nomorAyat}`,
          artist: RUQYAH_QARI_OPTIONS.find((q) => q.id === qari)?.name || 'Lentera Ayat',
          album: cat.title,
        });
      }

      // Preload next ayat audio
      const nextFound = s.ayat.find((a) => a.nomorAyat === targetNo + 1);
      const nextUrl = nextFound?.audio?.[qari] || nextFound?.audio?.['05'];
      if (nextUrl && preloadRef.current) {
        preloadRef.current.src = nextUrl;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, track, ayatOffset, qari, cat.title, fetchSurah]);

  const playCurrentAyat = useCallback(
    async (autoPlay = true) => {
      if (!currentAyat || !audioRef.current) return;
      const url = currentAyat.audio?.[qari] || currentAyat.audio?.['05'];
      if (!url) return;
      onPauseMurottal();
      audioRef.current.src = url;
      if (autoPlay) {
        try {
          await audioRef.current.play();
          keepAliveRef.current?.play().catch(() => {});
          requestWakeLock();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
        }
      }
    },
    [currentAyat, qari, onPauseMurottal, requestWakeLock]
  );

  // Auto-play when ayat changes while already playing
  useEffect(() => {
    if (open && isPlaying && currentAyat) {
      playCurrentAyat(true);
    }
  }, [currentAyat?.nomorAyat, track?.surah, qari]);

  const handleEnded = useCallback(() => {
    if (ayatOffset + 1 < trackLen) {
      setAyatOffset((o) => o + 1);
      return;
    }
    if (repeatMax === 0 || repeatCount + 1 < repeatMax) {
      setRepeatCount((c) => c + 1);
      setAyatOffset(0);
      return;
    }
    // Move to next track
    if (trackIdx + 1 < cat.tracks.length) {
      setRepeatCount(0);
      setAyatOffset(0);
      setTrackIdx((i) => i + 1);
    } else {
      setIsPlaying(false);
      keepAliveRef.current?.pause();
      releaseWakeLock();
    }
  }, [ayatOffset, trackLen, repeatMax, repeatCount, trackIdx, cat.tracks.length, releaseWakeLock]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      keepAliveRef.current?.pause();
      releaseWakeLock();
      setIsPlaying(false);
    } else {
      playCurrentAyat(true);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[760px] max-h-[88vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <audio
          ref={audioRef}
          preload="auto"
          playsInline
          onEnded={handleEnded}
        />
        <audio ref={preloadRef} preload="auto" className="hidden" />
        <audio
          ref={keepAliveRef}
          src={RQ_SILENT_WAV}
          loop
          muted
          className="hidden"
        />

        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
              Audio Ruqyah Syar&apos;iyyah
            </h2>
            <p className="text-[11.5px] text-[var(--ink-muted)]">
              {cat.title} · {cat.tracks.length} rangkaian
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Tutup audio ruqyah"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="shrink-0 px-5 pt-3 pb-2 border-b border-[var(--border-subtle)] overflow-x-auto flex gap-1.5">
          {RUQYAH_CATEGORY_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setCatKey(key);
                setTrackIdx(0);
                setAyatOffset(0);
                setRepeatCount(0);
              }}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                catKey === key
                  ? 'bg-[var(--emerald)] text-white border-transparent'
                  : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--emerald)]'
              }`}
            >
              {RUQYAH_CATALOG[key].shortLabel}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-[12.5px] leading-relaxed text-[var(--arti-ink)]">
            {cat.desc}
          </p>

          {/* Active Player Card */}
          <div
            className="rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 sm:p-5 space-y-3"
            style={{ boxShadow: 'var(--shadow-soft)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-bold">
              <span className="text-[var(--primary-ink)] truncate">
                {track?.label}
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  value={qari}
                  onChange={(e) => onChangeQari(e.target.value)}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] cursor-pointer"
                >
                  {RUQYAH_QARI_OPTIONS.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.name}
                    </option>
                  ))}
                </select>
                <select
                  value={repeatMax}
                  onChange={(e) => {
                    setRepeatMax(Number(e.target.value));
                    setRepeatCount(0);
                  }}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] cursor-pointer"
                >
                  {REPEAT_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      Ulang: {r === 0 ? '∞' : `${r}x`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <p className="py-8 text-center text-[12.5px] text-[var(--ink-muted)]">
                Memuat bacaan ayat...
              </p>
            ) : currentAyat ? (
              <div className="space-y-2 py-1">
                <p dir="rtl" className="font-arabic text-[26px] leading-[2.1] text-right text-[var(--arab-ink)]">
                  {currentAyat.teksArab}
                </p>
                <p className="text-[12px] italic font-semibold text-[var(--primary-ink)]">
                  {currentAyat.teksLatin}
                </p>
                <p className="text-[12.5px] leading-relaxed text-[var(--arti-ink)]">
                  &ldquo;{currentAyat.teksIndonesia}&rdquo;
                </p>
              </div>
            ) : null}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (ayatOffset > 0) setAyatOffset((o) => o - 1);
                  else if (trackIdx > 0) {
                    setTrackIdx((i) => i - 1);
                    setAyatOffset(0);
                  }
                }}
                className="w-10 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
                aria-label="Ayat sebelumnya"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--emerald)] text-white px-7 py-2.5 text-[13px] font-bold cursor-pointer shadow-md"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" /> Jeda
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" /> Putar
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleEnded()}
                className="w-10 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-strong)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
                aria-label="Ayat berikutnya"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Track List */}
          <div className="space-y-1.5">
            <p className="text-[12px] font-bold text-[var(--ink-muted)] mb-2">
              Daftar Rangkaian Bacaan
            </p>
            {cat.tracks.map((tr, i) => {
              const active = i === trackIdx;
              return (
                <button
                  key={`${tr.surah}-${tr.start}-${tr.end}-${i}`}
                  type="button"
                  onClick={() => {
                    setTrackIdx(i);
                    setAyatOffset(0);
                    setRepeatCount(0);
                    setIsPlaying(true);
                  }}
                  className={`w-full text-left rounded-xl border px-3.5 py-2.5 text-[12.5px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--emerald-soft)] border-[var(--emerald)]/50 text-[var(--emerald)] font-bold'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--emerald)]'
                  }`}
                >
                  {i + 1}. {tr.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
