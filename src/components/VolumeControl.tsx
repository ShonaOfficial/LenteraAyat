import { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';

interface VolumeControlProps {
  volume: number; // 0 to 1
  onChangeVolume: (next: number) => void;
  /** When true, collapses to a button + popover on small screens and shows inline slider on md+ */
  compactOnMobile?: boolean;
  /** Optional class for button/label tone (e.g., on dark surfaces) */
  tone?: 'default' | 'subtle';
}

export function VolumeControl({
  volume,
  onChangeVolume,
  compactOnMobile = false,
}: VolumeControlProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const lastNonZeroRef = useRef(volume > 0 ? volume : 0.8);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (volume > 0) lastNonZeroRef.current = volume;
  }, [volume]);

  // Close mobile popover when clicking outside
  useEffect(() => {
    if (!popoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [popoverOpen]);

  const pct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
  const isMuted = pct === 0;

  const toggleMute = () => {
    if (isMuted) {
      onChangeVolume(lastNonZeroRef.current || 0.8);
    } else {
      onChangeVolume(0);
    }
  };

  const Icon = isMuted ? VolumeX : pct < 50 ? Volume1 : Volume2;

  return (
    <div ref={wrapRef} className="relative inline-flex items-center gap-1.5 shrink-0">
      {/* Inline Mute Button (desktop always, mobile when not compactOnMobile) */}
      <button
        type="button"
        onClick={(e) => {
          if (compactOnMobile && window.innerWidth < 768) {
            e.stopPropagation();
            setPopoverOpen((o) => !o);
          } else {
            toggleMute();
          }
        }}
        className="w-8 h-8 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-emeraldDeep flex items-center justify-center text-[var(--primary-ink)] cursor-pointer transition shrink-0"
        title={isMuted ? 'Nyalakan suara' : `Volume ${pct}%`}
        aria-label={isMuted ? 'Nyalakan suara' : `Atur volume (${pct}%)`}
      >
        <Icon className="w-3.5 h-3.5" />
      </button>

      {/* Inline Slider */}
      <div
        className={`${compactOnMobile ? 'hidden md:inline-flex' : 'inline-flex'} items-center gap-1.5`}
      >
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={Math.max(0, Math.min(1, volume))}
          onChange={(e) => onChangeVolume(Number(e.target.value))}
          className="lentera-range w-[76px] sm:w-[88px] h-1 cursor-pointer"
          aria-label="Volume suara"
        />
        <span className="text-[10.5px] font-bold text-[var(--ink-muted)] tabular-nums w-[30px] text-right">
          {pct}%
        </span>
      </div>

      {/* Mobile Floating Volume Popover */}
      {compactOnMobile && popoverOpen && (
        <div
          className="md:hidden absolute bottom-11 right-0 z-50 w-[188px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-3 shadow-xl animate-modal-rise space-y-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-[var(--primary-ink)]">
            <span>Volume</span>
            <span className="tabular-nums">{pct}%</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="w-7 h-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] flex items-center justify-center text-[var(--primary-ink)] cursor-pointer shrink-0"
              aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan'}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={Math.max(0, Math.min(1, volume))}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="lentera-range flex-1 min-w-0 h-1.5 cursor-pointer"
              aria-label="Volume suara"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeVolume(Math.max(0, Math.round((volume - 0.1) * 100) / 100))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] py-1 text-[11px] font-bold text-[var(--ink)] cursor-pointer"
            >
              - Kecilkan
            </button>
            <button
              type="button"
              onClick={() => onChangeVolume(Math.min(1, Math.round((volume + 0.1) * 100) / 100))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] py-1 text-[11px] font-bold text-[var(--ink)] cursor-pointer"
            >
              + Besarkan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
