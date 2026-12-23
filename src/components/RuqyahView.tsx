import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, Repeat, ShieldCheck, SkipBack, SkipForward } from 'lucide-react';
import {
  EQURAN_API,
  RQ_SILENT_WAV,
  RUQYAH_CATALOG,
  RUQYAH_CATEGORY_ORDER,
  RUQYAH_QARI_OPTIONS,
} from '../data/constants';
import type { Ayat, RuqyahCategoryKey, SurahDetail } from '../types';
import { VolumeControl } from './VolumeControl';

interface RuqyahViewProps {
  qari: string;
  onChangeQari: (q: string) => void;
  volume: number;
  onChangeVolume: (v: number) => void;
  onBack: () => void;
  onPauseMurottal: () => void;
}

const REPEAT_OPTIONS = [1, 3, 5, 7, 10, 0] as const;

export function RuqyahView({
  qari,
  onChangeQari,
  volume,
  onChangeVolume,
  onBack,
  onPauseMurottal,
}: RuqyahViewProps) {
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

  // Sync audio element volume whenever user adjusts it
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume]);

  // Release audio & wakeLock cleanly when leaving the page
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      keepAliveRef.current?.pause();
      releaseWakeLock();
    };
  }, [releaseWakeLock]);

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
    if (!track) return;
    let cancelled = false;
    setLoading(true);
    fetchSurah(track.surah).then((s) => {
      if (cancelled) return;
      setLoading(false);
      if (!s) return;
      const targetNo = Math.min(track.end, track.start + ayatOffset);
      const found = s.ayat.find((a) => a.nomorAyat === targetNo) || null;
      setCurrentAyat(found);

      if (found && 'mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${s.namaLatin} · Ayat ${found.nomorAyat}`,
          artist: RUQYAH_QARI_OPTIONS.find((q) => q.id === qari)?.name || 'LenteraAyat',
          album: cat.title,
        });
      }

      const nextFound = s.ayat.find((a) => a.nomorAyat === targetNo + 1);
      const nextUrl = nextFound?.audio?.[qari] || nextFound?.audio?.['05'];
      if (nextUrl && preloadRef.current) {
        preloadRef.current.src = nextUrl;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [track, ayatOffset, qari, cat.title, fetchSurah]);

  const playCurrentAyat = useCallback(
    async (autoPlay = true) => {
      if (!currentAyat || !audioRef.current) return;
      const url = currentAyat.audio?.[qari] || currentAyat.audio?.['05'];
      if (!url) return;
      onPauseMurottal();
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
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
    if (isPlaying && currentAyat) {
      playCurrentAyat(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  return (
    <div className="h-full overflow-y-auto">
      <audio ref={audioRef} preload="auto" playsInline onEnded={handleEnded} />
      <audio ref={preloadRef} preload="auto" className="hidden" />
      <audio ref={keepAliveRef} src={RQ_SILENT_WAV} loop muted className="hidden" />

      <div className="max-w-[960px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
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
                Audio Ruqyah Syar&apos;iyyah
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] truncate">
                {cat.title} &bull; {cat.tracks.length} rangkaian
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] px-3 py-1.5 rounded-xl tabular-nums shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            {trackIdx + 1} / {cat.tracks.length}
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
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
              className={`rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 transition ${
                catKey === key
                  ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                  : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
              }`}
            >
              {RUQYAH_CATALOG[key].shortLabel}
            </button>
          ))}
        </div>

        {/* Active Player Card */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] overflow-hidden"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {/* Emerald Top Strip */}
          <div className="hero-pattern px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1d5e4c]">
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-goldLight">
                Sedang Diputar &bull; Ayat {track ? Math.min(track.end, track.start + ayatOffset) : 1}
              </p>
              <h2 className="text-sm sm:text-base font-extrabold truncate mt-0.5">
                {track?.label}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Pilih Qari Ruqyah"
                value={qari}
                onChange={(e) => onChangeQari(e.target.value)}
                className="rounded-xl border border-goldAccent/45 bg-emeraldDark/75 px-3 py-1.5 text-xs font-bold text-emerald-50 outline-none cursor-pointer"
              >
                {RUQYAH_QARI_OPTIONS.map((q) => (
                  <option key={q.id} value={q.id} className="bg-emeraldDark text-white">
                    {q.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Jumlah Pengulangan"
                value={repeatMax}
                onChange={(e) => {
                  setRepeatMax(Number(e.target.value));
                  setRepeatCount(0);
                }}
                className="rounded-xl border border-goldAccent/45 bg-emeraldDark/75 px-3 py-1.5 text-xs font-bold text-emerald-50 outline-none cursor-pointer"
              >
                {REPEAT_OPTIONS.map((r) => (
                  <option key={r} value={r} className="bg-emeraldDark text-white">
                    Ulang: {r === 0 ? '∞' : `${r}x`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reading Body */}
          <div className="p-5 sm:p-6 space-y-4">
            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{cat.desc}</p>

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-[var(--ink-muted)]">
                <div className="w-8 h-8 rounded-full border-3 border-[var(--primary-soft)] border-t-emeraldDeep animate-spin" />
                <p className="text-xs font-semibold">Memuat bacaan ayat...</p>
              </div>
            ) : currentAyat ? (
              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                <p
                  dir="rtl"
                  className="font-arabic text-[26px] sm:text-[32px] leading-[2.15] text-right text-[var(--arab-ink)]"
                >
                  {currentAyat.teksArab}
                </p>
                <p className="text-xs sm:text-[13px] italic font-semibold text-[var(--primary-ink)]">
                  {currentAyat.teksLatin}
                </p>
                <p className="text-xs sm:text-[13.5px] leading-relaxed text-[var(--arti-ink)]">
                  &ldquo;{currentAyat.teksIndonesia}&rdquo;
                </p>
              </div>
            ) : null}

            {/* Playback Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                <Repeat className="w-3.5 h-3.5 text-[var(--primary-ink)]" />
                <span>
                  {repeatMax === 0
                    ? `Putaran ke-${repeatCount + 1} (∞)`
                    : `Putaran ${repeatCount + 1}/${repeatMax}`}
                </span>
              </div>

              <div className="flex items-center justify-center gap-3 mx-auto sm:mx-0">
                <button
                  type="button"
                  onClick={() => {
                    if (ayatOffset > 0) setAyatOffset((o) => o - 1);
                    else if (trackIdx > 0) {
                      setTrackIdx((i) => i - 1);
                      setAyatOffset(0);
                    }
                  }}
                  className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep flex items-center justify-center text-[var(--ink)] cursor-pointer transition"
                  aria-label="Ayat sebelumnya"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="inline-flex items-center gap-2 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-7 py-2.5 text-sm font-bold cursor-pointer shadow-sm transition"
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
                  className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep flex items-center justify-center text-[var(--ink)] cursor-pointer transition"
                  aria-label="Ayat berikutnya"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-center sm:justify-end w-full sm:w-auto">
                <VolumeControl
                  volume={volume}
                  onChangeVolume={(next) => {
                    onChangeVolume(next);
                    if (audioRef.current) audioRef.current.volume = next;
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Track List Grid */}
        <section
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-3"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--primary-ink)]">
              Daftar Rangkaian Bacaan
            </h3>
            <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
              {cat.tracks.length} rangkaian
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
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
                  className={`w-full text-left rounded-2xl border px-4 py-3 text-xs sm:text-[13px] cursor-pointer transition flex items-center gap-3 ${
                    active
                      ? 'bg-emeraldDeep text-white border-emeraldDeep font-bold shadow-sm'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60 font-semibold'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                      active
                        ? 'bg-goldAccent text-emeraldDark'
                        : 'bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)]'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="truncate">{tr.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
