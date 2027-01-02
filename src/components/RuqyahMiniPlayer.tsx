import { useEffect, useRef } from 'react';
import { Loader2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { RuqyahMiniPlayerState } from '../utils/audioHub';
import { EQ_BAR_COUNT, sampleRuqyahAudioBands } from '../utils/audioSpectrum';
import { fmtTime } from '../utils/helpers';

interface RuqyahMiniPlayerProps {
  state: RuqyahMiniPlayerState;
  withSidebar?: boolean;
  sampler?: (out: Float32Array) => boolean;
  ariaLabel?: string;
  openTitle?: string;
  bufferingText?: string;
  fallbackSubtitle?: string;
  prevAriaLabel?: string;
  nextAriaLabel?: string;
  playAriaLabel?: string;
  pauseAriaLabel?: string;
  seekAriaLabel?: string;
  closeAriaLabel?: string;
  onOpenRuqyah: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (timeSec: number) => void;
  onClose: () => void;
}

const BAR_MIN_PX = 3;
const BAR_MAX_PX = 18;
const BAR_COLORS = [
  'var(--primary-ink)',
  'var(--gold-accent)',
  'var(--primary-ink)',
  'var(--gold-accent)',
  'var(--primary-ink)',
];

export function RuqyahMiniPlayer({
  state,
  withSidebar = true,
  sampler = sampleRuqyahAudioBands,
  ariaLabel = 'Pemutar mini Audio Ruqyah',
  openTitle = 'Buka halaman Audio Ruqyah',
  bufferingText = 'Memuat audio Ruqyah...',
  fallbackSubtitle = 'Audio Ruqyah',
  prevAriaLabel = 'Ayat Ruqyah sebelumnya',
  nextAriaLabel = 'Ayat Ruqyah berikutnya',
  playAriaLabel = 'Putar Audio Ruqyah',
  pauseAriaLabel = 'Jeda Audio Ruqyah',
  seekAriaLabel = 'Geser posisi audio Ruqyah',
  closeAriaLabel = 'Hentikan & tutup pemutar Ruqyah',
  onOpenRuqyah,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onClose,
}: RuqyahMiniPlayerProps) {
  const safeDuration = Number.isFinite(state.duration) && state.duration > 0 ? state.duration : 0;
  const safeTime =
    safeDuration > 0
      ? Math.max(0, Math.min(safeDuration, state.currentTime))
      : Math.max(0, state.currentTime);
  const progressPct = safeDuration > 0 ? (safeTime / safeDuration) * 100 : 0;

  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const smoothedRef = useRef<Float32Array>(new Float32Array(EQ_BAR_COUNT));
  const rawRef = useRef<Float32Array>(new Float32Array(EQ_BAR_COUNT));
  const samplerRef = useRef(sampler);
  samplerRef.current = sampler;

  // Direct DOM 60fps audio-reactive equalizer loop (zero React re-renders!)
  useEffect(() => {
    if (!state.isPlaying || state.isBuffering) {
      smoothedRef.current.fill(0);
      barRefs.current.forEach((el) => {
        if (el) {
          el.style.height = `${BAR_MIN_PX}px`;
          el.style.opacity = '0.55';
        }
      });
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      barRefs.current.forEach((el, i) => {
        if (el) {
          el.style.height = `${[7, 12, 15, 11, 8][i] || 9}px`;
          el.style.opacity = '0.9';
        }
      });
      return;
    }

    let rafId = 0;
    const render = () => {
      if (!document.hidden) {
        const raw = rawRef.current;
        const smoothed = smoothedRef.current;
        const active = samplerRef.current(raw);

        for (let i = 0; i < EQ_BAR_COUNT; i++) {
          const target = active ? raw[i] : 0;
          // Fast attack on vocal onset, smooth natural release on waqaf/silence
          const rate = target > smoothed[i] ? 0.42 : 0.17;
          smoothed[i] += (target - smoothed[i]) * rate;

          const el = barRefs.current[i];
          if (el) {
            const level = Math.max(0, Math.min(1, smoothed[i]));
            const px = BAR_MIN_PX + level * (BAR_MAX_PX - BAR_MIN_PX);
            el.style.height = `${px.toFixed(1)}px`;
            el.style.opacity = (0.58 + level * 0.42).toFixed(2);
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [state.isPlaying, state.isBuffering]);

  return (
    <div
      className={`fixed inset-x-0 z-40 pointer-events-none flex justify-center px-3 sm:px-5 ${
        withSidebar
          ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-[max(0.75rem,env(safe-area-inset-bottom))] lg:pl-[calc(320px+3rem)] xl:pl-[calc(336px+3rem)] lg:pr-8'
          : 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-6'
      }`}
    >
      <aside
        role="region"
        aria-label={ariaLabel}
        className="pointer-events-auto w-full max-w-[460px] md:max-w-[580px] lg:max-w-[680px] la-mini-player-surface rounded-2xl overflow-hidden animate-mini-player-in"
      >
        {/* Main row */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 px-3 pt-2.5 pb-1.5 sm:px-4 sm:py-2.5">
          {/* Clickable track info area */}
          <button
            type="button"
            onClick={onOpenRuqyah}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-xl"
            title={openTitle}
          >
            {/* Live audio-reactive 5-band equalizer / Surah badge */}
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
              {state.isBuffering ? (
                <Loader2 className="w-4 h-4 text-[var(--primary-ink)] animate-spin" />
              ) : state.isPlaying ? (
                <span className="flex items-end gap-[2.5px] h-[18px]" aria-hidden="true">
                  {Array.from({ length: EQ_BAR_COUNT }).map((_, idx) => (
                    <span
                      key={idx}
                      ref={(el) => {
                        barRefs.current[idx] = el;
                      }}
                      className="w-[3px] rounded-full will-change-[height,opacity]"
                      style={{
                        height: `${BAR_MIN_PX}px`,
                        backgroundColor: BAR_COLORS[idx],
                      }}
                    />
                  ))}
                </span>
              ) : (
                <span className="text-[11px] sm:text-xs font-extrabold text-[var(--primary-ink)] tabular-nums">
                  {state.surahNumber}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[13px] sm:text-[13.5px] font-bold leading-tight text-[var(--ink)] truncate group-hover:text-[var(--primary-ink)] transition-colors">
                {state.title}
              </p>
              <p className="text-[11px] sm:text-[11.5px] leading-tight text-[var(--ink-muted)] truncate mt-1">
                {state.isBuffering ? bufferingText : state.subtitle || fallbackSubtitle}
              </p>
            </div>
          </button>

          {/* Desktop inline seek bar */}
          <div className="hidden md:flex items-center gap-2.5 flex-[1.05] max-w-[230px] min-w-0">
            <span className="text-[10.5px] text-[var(--ink-muted)] tabular-nums font-medium w-9 text-right shrink-0">
              {fmtTime(safeTime)}
            </span>
            <div className="relative flex-1 h-1.5 rounded-full la-progress-track">
              <div
                className="h-full rounded-full la-progress-fill transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
              {safeDuration > 0 && (
                <input
                  type="range"
                  min={0}
                  max={safeDuration}
                  step={0.1}
                  value={safeTime}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label={seekAriaLabel}
                  className="absolute -inset-y-2.5 inset-x-0 w-full h-6 opacity-0 cursor-pointer"
                />
              )}
            </div>
            <span className="text-[10.5px] text-[var(--ink-muted)] tabular-nums font-medium w-9 shrink-0">
              {safeDuration > 0 ? fmtTime(safeDuration) : '--:--'}
            </span>
          </div>

          {/* Transport controls */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              className="hidden min-[380px]:flex w-8 h-8 rounded-xl items-center justify-center text-[var(--ink)] hover:bg-white/10 active:scale-95 transition cursor-pointer"
              aria-label={prevAriaLabel}
              title="Sebelumnya"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              className="w-9 h-9 rounded-xl btn-gold-neu flex items-center justify-center active:scale-95 transition cursor-pointer mx-0.5"
              aria-label={state.isPlaying ? pauseAriaLabel : playAriaLabel}
              title={state.isPlaying ? 'Jeda' : 'Putar'}
            >
              {state.isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : state.isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--ink)] hover:bg-white/10 active:scale-95 transition cursor-pointer"
              aria-label={nextAriaLabel}
              title="Berikutnya"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-5 bg-[var(--border-subtle)] mx-1 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 active:scale-95 transition cursor-pointer"
              aria-label={closeAriaLabel}
              title="Tutup & hentikan"
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>

        {/* Mobile / compact tablet slim seek bar row */}
        <div className="flex md:hidden items-center gap-2 px-3 pb-2.5 pt-0.5">
          <span className="text-[10px] text-[var(--ink-muted)] tabular-nums font-medium shrink-0">
            {fmtTime(safeTime)}
          </span>
          <div className="relative flex-1 h-1.5 rounded-full la-progress-track">
            <div
              className="h-full rounded-full la-progress-fill transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
            {safeDuration > 0 && (
              <input
                type="range"
                min={0}
                max={safeDuration}
                step={0.1}
                value={safeTime}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label={seekAriaLabel}
                className="absolute -inset-y-2.5 inset-x-0 w-full h-6 opacity-0 cursor-pointer"
              />
            )}
          </div>
          <span className="text-[10px] text-[var(--ink-muted)] tabular-nums font-medium shrink-0">
            {safeDuration > 0 ? fmtTime(safeDuration) : '--:--'}
          </span>
        </div>
      </aside>
    </div>
  );
}
