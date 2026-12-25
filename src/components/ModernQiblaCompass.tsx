import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Compass, CornerUpLeft, CornerUpRight, RotateCw } from 'lucide-react';
import {
  formatCardinalDirection,
  formatDms,
  normalizeDeg,
  signedAngleDelta,
} from '../utils/qibla';

import { QiblaCompass3D } from './QiblaCompass3D';

export type CompassDisplayMode = 'both' | 'round' | 'linear' | '3d';
export type CompassSpinStyle = 'needle' | 'dial';

interface ModernQiblaCompassProps {
  bearingExact: number;
  distanceKm: number;
  heading: number;
  tiltDeg: number;
  rollDeg: number;
  isUpright: boolean;
  sensorActive: boolean;
  sensorMode: 'idle' | 'listening' | 'absolute' | 'ios' | 'relative' | 'unavailable';
  onToggleSensor: () => void;
  onOpenMap: () => void;
}

const ALIGN_TOLERANCE = 2.0;
const PX_PER_DEG = 5.4;
const LINEAR_MIN_DEG = -360;
const LINEAR_MAX_DEG = 720;

const CARDINAL_MAP: Record<number, string> = {
  0: 'U',
  45: 'TL',
  90: 'T',
  135: 'TG',
  180: 'S',
  225: 'BD',
  270: 'B',
  315: 'BL',
};

const ROUND_CARDINALS = [
  { label: 'U', deg: 0, color: '#ef4444', size: 22 },
  { label: 'TL', deg: 45, color: 'rgba(209,250,229,0.82)', size: 13 },
  { label: 'T', deg: 90, color: '#f8fafc', size: 18 },
  { label: 'TG', deg: 135, color: 'rgba(209,250,229,0.82)', size: 13 },
  { label: 'S', deg: 180, color: '#f8fafc', size: 18 },
  { label: 'BD', deg: 225, color: 'rgba(209,250,229,0.82)', size: 13 },
  { label: 'B', deg: 270, color: '#f8fafc', size: 18 },
  { label: 'BL', deg: 315, color: 'rgba(209,250,229,0.82)', size: 13 },
];

export function ModernQiblaCompass({
  bearingExact,
  distanceKm,
  heading,
  tiltDeg,
  rollDeg,
  isUpright,
  sensorActive,
  sensorMode,
  onToggleSensor,
  onOpenMap,
}: ModernQiblaCompassProps) {
  const [displayMode, setDisplayMode] = useState<CompassDisplayMode>('both');
  const [spinStyle, setSpinStyle] = useState<CompassSpinStyle>('dial');

  // Smooth interpolated display heading (rAF lerp with shortest wraparound path)
  const [smoothHeading, setSmoothHeading] = useState<number>(heading);
  const targetHeadingRef = useRef<number>(heading);
  const currentHeadingRef = useRef<number>(heading);
  const wasAlignedRef = useRef(false);

  // DOM refs for smooth sensor-driven transforms
  const linearBoxRef = useRef<HTMLDivElement | null>(null);
  const linearTrackRef = useRef<HTMLDivElement | null>(null);
  const dialGroupRef = useRef<SVGGElement | null>(null);
  const needleGroupRef = useRef<SVGGElement | null>(null);
  const unwrappedNeedleRef = useRef<number>(heading);
  const prevNeedleRawRef = useRef<number>(heading);

  useEffect(() => {
    targetHeadingRef.current = heading;
  }, [heading]);

  // Precompute 72 tick marks for the round compass SVG
  const roundTicks = useMemo(
    () =>
      Array.from({ length: 72 }, (_, idx) => {
        const deg = idx * 5;
        return {
          deg,
          isMajor: deg % 30 === 0,
          isMedium: deg % 15 === 0,
        };
      }),
    []
  );

  // Precompute repeating linear tape ticks (-360° .. 720°)
  const linearTicks = useMemo(() => {
    const arr: Array<{
      deg: number;
      norm: number;
      left: number;
      isCardinal: boolean;
      isNorth: boolean;
      isMajor: boolean;
      label: string | null;
    }> = [];
    for (let deg = LINEAR_MIN_DEG; deg <= LINEAR_MAX_DEG; deg += 5) {
      const norm = normalizeDeg(deg);
      const isCardinal = Object.prototype.hasOwnProperty.call(CARDINAL_MAP, norm);
      arr.push({
        deg,
        norm,
        left: (deg - LINEAR_MIN_DEG) * PX_PER_DEG,
        isCardinal,
        isNorth: norm === 0,
        isMajor: deg % 15 === 0,
        label: isCardinal ? CARDINAL_MAP[norm] : deg % 30 === 0 ? `${Math.round(norm)}°` : null,
      });
    }
    return arr;
  }, []);

  // Ka'bah markers replicated across all 3 cycles of the linear tape for seamless wraparound
  const linearKaabaPositions = useMemo(
    () =>
      [-360 + bearingExact, bearingExact, 360 + bearingExact].map((qDeg) => ({
        qDeg,
        left: (qDeg - LINEAR_MIN_DEG) * PX_PER_DEG,
      })),
    [bearingExact]
  );

  const applyTransforms = useCallback(
    (normDeg: number) => {
      // Linear tape scroll
      const box = linearBoxRef.current;
      const track = linearTrackRef.current;
      if (box && track) {
        const width = box.clientWidth || 320;
        const offsetX = width / 2 - (normDeg + 360) * PX_PER_DEG;
        track.style.transform = `translate3d(${offsetX.toFixed(2)}px, 0, 0)`;
      }

      // Round compass rotation (supports both 'dial' matching reference & 'needle' North-up)
      if (spinStyle === 'dial') {
        if (dialGroupRef.current) {
          dialGroupRef.current.style.transform = `rotate(${-normDeg}deg)`;
        }
        if (needleGroupRef.current) {
          needleGroupRef.current.style.transform = 'rotate(0deg)';
        }
      } else {
        if (dialGroupRef.current) {
          dialGroupRef.current.style.transform = 'rotate(0deg)';
        }
        const step = signedAngleDelta(prevNeedleRawRef.current, normDeg);
        prevNeedleRawRef.current = normDeg;
        unwrappedNeedleRef.current += step;
        if (needleGroupRef.current) {
          needleGroupRef.current.style.transform = `rotate(${unwrappedNeedleRef.current}deg)`;
        }
      }
    },
    [spinStyle]
  );

  // Smooth rAF interpolation loop
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const delta = signedAngleDelta(currentHeadingRef.current, targetHeadingRef.current);
      if (Math.abs(delta) > 0.03) {
        currentHeadingRef.current = normalizeDeg(currentHeadingRef.current + delta * 0.22);
        applyTransforms(currentHeadingRef.current);
        setSmoothHeading(currentHeadingRef.current);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    applyTransforms(currentHeadingRef.current);
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [applyTransforms]);

  // Re-center linear tape when switching modes or resizing
  useEffect(() => {
    const onResize = () => applyTransforms(currentHeadingRef.current);
    window.addEventListener('resize', onResize);
    const id = window.requestAnimationFrame(() => applyTransforms(currentHeadingRef.current));
    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(id);
    };
  }, [displayMode, spinStyle, isUpright, applyTransforms]);

  const hasLiveReading =
    sensorActive &&
    (sensorMode === 'absolute' || sensorMode === 'ios' || sensorMode === 'relative');
  const isAuto3D = displayMode !== '3d' && hasLiveReading && isUpright;
  const show3D = displayMode === '3d' || isAuto3D;
  const diff = signedAngleDelta(smoothHeading, bearingExact);
  const absDiff = Math.abs(diff);
  const isAligned = hasLiveReading && absDiff <= ALIGN_TOLERANCE;
  const cardinalName = formatCardinalDirection(smoothHeading);
  const qiblaCardinal = formatCardinalDirection(bearingExact);

  // Subtle haptic tick when newly aligned
  useEffect(() => {
    if (isAligned && !wasAlignedRef.current && sensorActive) {
      try {
        navigator.vibrate?.(25);
      } catch {
        // Ignore unsupported vibration API
      }
    }
    wasAlignedRef.current = isAligned;
  }, [isAligned, sensorActive]);

  const sensorBadge = (() => {
    switch (sensorMode) {
      case 'absolute':
      case 'ios':
        return { label: 'Sensor Live (Utara Sejati)', cls: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/15' };
      case 'relative':
        return { label: 'Sensor Relatif — Gerakkan Angka 8', cls: 'text-amber-200 border-amber-300/45 bg-amber-400/15' };
      case 'listening':
        return { label: 'Membaca sensor...', cls: 'text-emerald-100 border-white/20 bg-white/10' };
      case 'unavailable':
        return { label: 'Sensor kompas tidak terdeteksi di perangkat ini', cls: 'text-rose-200 border-rose-400/40 bg-rose-500/15' };
      default:
        return null;
    }
  })();

  return (
    <section
      className={`relative overflow-hidden rounded-[28px] p-4 sm:p-6 text-emerald-50 border transition-all duration-300 ${
        isAligned
          ? 'border-[#f5d76e] shadow-[0_0_46px_rgba(245,215,110,0.30)]'
          : 'border-[#d4af37]/30 shadow-[0_22px_50px_rgba(0,0,0,0.45)]'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 24%, #0e4a3b 0%, #072c23 50%, #041d17 100%)',
      }}
    >
      {/* Subtle ambient glow shifting cyan -> gold on alignment */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] rounded-full transition-all duration-300"
        style={{
          background: isAligned
            ? 'radial-gradient(circle, rgba(245,215,110,0.22) 0%, rgba(212,175,55,0.06) 48%, transparent 72%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.10) 0%, transparent 68%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center gap-5">
        {/* Top Controls: Display Mode Toggle (Keduanya | Bulat | Garis Lurus) + Sensor */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
          <nav
            aria-label="Pilih mode tampilan kompas"
            className="inline-flex p-1 rounded-full bg-[#072c23]/75 border border-[#f5d76e]/25 backdrop-blur-md"
          >
            {(
              [
                { id: 'both', label: 'Keduanya' },
                { id: 'round', label: 'Bulat' },
                { id: 'linear', label: 'Garis Lurus' },
                { id: '3d', label: '3D' },
              ] as const
            ).map((opt) => {
              const active =
                opt.id === '3d'
                  ? show3D
                  : !isAuto3D && displayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDisplayMode(opt.id)}
                  className={`rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition cursor-pointer ${
                    active
                      ? 'text-[#f5d76e] bg-gradient-to-br from-[#d4af37]/30 to-emerald-500/20 shadow-[inset_0_0_0_1px_rgba(245,215,110,0.5)]'
                      : 'text-emerald-100/70 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onToggleSensor}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[11.5px] font-bold border backdrop-blur-md transition cursor-pointer ${
              sensorActive
                ? 'border-[#f5d76e] text-[#f5d76e] bg-[#072c23]/80 shadow-[0_0_18px_rgba(245,215,110,0.28)]'
                : 'border-[#f5d76e]/30 text-emerald-50 bg-[#072c23]/70 hover:border-[#f5d76e]/60'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                sensorActive ? 'bg-emerald-400 shadow-[0_0_8px_#4ade80]' : 'bg-slate-500'
              }`}
            />
            {sensorActive ? 'Sensor Aktif' : 'Sensor HP'}
          </button>
        </div>

        {/* Live Heading Badge & Guidance */}
        <div className="text-center flex flex-col items-center gap-2">
          <div
            className={`inline-flex items-baseline gap-2.5 px-5 py-2 rounded-full bg-[#072c23]/70 border backdrop-blur-md transition-all ${
              isAligned
                ? 'border-[#f5d76e] shadow-[0_0_26px_rgba(245,215,110,0.38)]'
                : 'border-[#f5d76e]/25 shadow-lg'
            }`}
          >
            <span
              className={`text-3xl sm:text-[34px] font-extrabold tracking-tight tabular-nums leading-none ${
                isAligned
                  ? 'text-[#f5d76e] [text-shadow:0_0_14px_rgba(245,215,110,0.55)]'
                  : 'text-slate-50'
              }`}
            >
              {smoothHeading.toFixed(1)}&deg;
            </span>
            <span className="text-[12.5px] font-semibold text-emerald-200/90">
              {cardinalName}
            </span>
          </div>

          <div className="min-h-[22px] flex items-center justify-center">
            {!hasLiveReading ? (
              <span className="text-[12.5px] font-semibold text-emerald-100/80">
                {sensorMode === 'listening'
                  ? 'Membaca sensor perangkat...'
                  : sensorMode === 'unavailable'
                    ? 'Sensor tidak tersedia di perangkat ini'
                    : 'Aktifkan tombol Sensor HP untuk memulai'}
              </span>
            ) : isAligned ? (
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-[#f5d76e] [text-shadow:0_0_14px_rgba(245,215,110,0.75)]">
                <CheckCircle2 className="w-4 h-4" />
                Menghadap Kiblat
              </span>
            ) : diff < 0 ? (
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-100/95 tabular-nums">
                <CornerUpLeft className="w-4 h-4 text-sky-300" />
                Putar ke kiri {absDiff.toFixed(1)}&deg; ke Kiblat
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-100/95 tabular-nums">
                <CornerUpRight className="w-4 h-4 text-sky-300" />
                Putar ke kanan {absDiff.toFixed(1)}&deg; ke Kiblat
              </span>
            )}
          </div>
        </div>

        {/* 0. 3D UPRIGHT COMPASS (auto-activates when phone is held upright or in '3d' mode) */}
        {show3D && (
          <QiblaCompass3D
            bearingExact={bearingExact}
            distanceKm={distanceKm}
            heading={heading}
            tiltDeg={tiltDeg}
            rollDeg={rollDeg}
            sensorActive={sensorActive}
            hasLiveReading={hasLiveReading}
            isAutoTriggered={isAuto3D}
          />
        )}

        {/* 1. LINEAR TAPE COMPASS (Kompas Garis Lurus) */}
        {!show3D && (displayMode === 'both' || displayMode === 'linear') && (
          <div className="w-full max-w-[520px]">
            <div
              ref={linearBoxRef}
              className={`relative w-full h-[84px] rounded-[18px] overflow-hidden border backdrop-blur-md transition-all select-none ${
                isAligned
                  ? 'border-[#f5d76e] shadow-[0_0_30px_rgba(245,215,110,0.35),0_18px_40px_rgba(0,0,0,0.5)]'
                  : 'border-[#f5d76e]/35 shadow-[0_18px_40px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.14)]'
              }`}
              style={{
                background:
                  'linear-gradient(180deg, rgba(11,59,47,0.78) 0%, rgba(4,29,23,0.92) 100%)',
              }}
            >
              {/* Left & Right Smooth Mask */}
              <div
                className="absolute inset-0"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(90deg, transparent 0%, #000 18%, #000 82%, transparent 100%)',
                  maskImage:
                    'linear-gradient(90deg, transparent 0%, #000 18%, #000 82%, transparent 100%)',
                }}
              >
                <div
                  ref={linearTrackRef}
                  className="absolute top-0 left-0 h-full will-change-transform"
                >
                  {linearTicks.map((t) => (
                    <div
                      key={t.deg}
                      style={{ left: `${t.left}px` }}
                      className="absolute bottom-0 -translate-x-1/2 h-full flex flex-col items-center justify-end pb-2.5 pointer-events-none"
                    >
                      {t.label && (
                        <span
                          className={`mb-1.5 leading-none whitespace-nowrap ${
                            t.isNorth
                              ? 'text-[14px] font-extrabold text-red-500'
                              : t.isCardinal
                                ? 'text-[14px] font-extrabold text-slate-50'
                                : 'text-[11px] font-semibold text-emerald-100/70'
                          }`}
                        >
                          {t.label}
                        </span>
                      )}
                      <div
                        className="rounded-full"
                        style={{
                          height: t.isCardinal ? '20px' : t.isMajor ? '14px' : '8px',
                          width: t.isNorth ? '2.4px' : t.isCardinal ? '2px' : '1.5px',
                          background: t.isNorth
                            ? '#ef4444'
                            : t.isCardinal
                              ? '#f5d76e'
                              : t.isMajor
                                ? 'rgba(245,215,110,0.52)'
                                : 'rgba(226,232,240,0.34)',
                        }}
                      />
                    </div>
                  ))}

                  {/* Ka'bah Marker synced dynamically to Leaflet JS bearingExact */}
                  {linearKaabaPositions.map((k) => (
                    <div
                      key={k.qDeg}
                      style={{
                        left: `${k.left}px`,
                        filter: 'drop-shadow(0 0 8px rgba(245,215,110,0.8))',
                      }}
                      className="absolute top-[9px] -translate-x-1/2 flex flex-col items-center z-10 pointer-events-none"
                    >
                      <div className="w-6 h-6 rounded-full bg-[#041d17] border-2 border-[#f5d76e] flex items-center justify-center">
                        <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                          <rect
                            x="2"
                            y="2"
                            width="12"
                            height="12"
                            rx="1.5"
                            fill="#111827"
                            stroke="#f5d76e"
                            strokeWidth="1.5"
                          />
                          <line
                            x1="2"
                            y1="6.2"
                            x2="14"
                            y2="6.2"
                            stroke="#f5d76e"
                            strokeWidth="2"
                          />
                        </svg>
                      </div>
                      <div
                        className="w-[2px] h-[36px]"
                        style={{
                          background:
                            'linear-gradient(180deg, #f5d76e, rgba(245,215,110,0.1))',
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Center Reticle Line (cyan -> glowing gold when aligned) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] z-20 transition-all"
                style={{
                  background: isAligned
                    ? 'linear-gradient(180deg, #fef08a, #d4af37, #fef08a)'
                    : 'linear-gradient(180deg, #38bdf8, rgba(56,189,248,0.65), #38bdf8)',
                  boxShadow: isAligned
                    ? '0 0 16px rgba(245,215,110,1), 0 0 28px rgba(245,215,110,0.65)'
                    : '0 0 12px rgba(56,189,248,0.65)',
                }}
              >
                <div
                  className="absolute top-0 left-1/2 -translate-x-1/2 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent transition-colors"
                  style={{ borderTopColor: isAligned ? '#f5d76e' : '#38bdf8' }}
                />
              </div>
            </div>
          </div>
        )}

        {/* 2. ROUND METALLIC GOLD COMPASS (Kompas Bulat Modern) */}
        {!show3D && (displayMode === 'both' || displayMode === 'round') && (
          <div className="relative flex flex-col items-center pt-5">
            {/* Top Indicator Pointer (visible in dial mode) */}
            {spinStyle === 'dial' && (
              <svg
                viewBox="0 0 26 22"
                aria-hidden="true"
                className="absolute top-0 left-1/2 -translate-x-1/2 w-[26px] h-[22px] z-20 transition-all"
                style={{
                  filter: isAligned
                    ? 'drop-shadow(0 0 14px rgba(245,215,110,0.95))'
                    : 'drop-shadow(0 0 8px rgba(56,189,248,0.65))',
                }}
              >
                <polygon points="13,20 2,2 24,2" fill={isAligned ? '#f5d76e' : '#38bdf8'} />
              </svg>
            )}

            <div
              className={`relative rounded-full select-none transition-shadow duration-300 ${
                displayMode === 'round'
                  ? 'w-[min(82vw,350px)] h-[min(82vw,350px)]'
                  : 'w-[min(74vw,300px)] h-[min(74vw,300px)]'
              } ${
                isAligned
                  ? 'shadow-[0_0_42px_rgba(245,215,110,0.38),0_26px_60px_rgba(0,0,0,0.65),0_0_0_1px_rgba(245,215,110,0.65)]'
                  : 'shadow-[0_26px_60px_rgba(0,0,0,0.65),0_0_0_1px_rgba(245,215,110,0.2)]'
              }`}
            >
              <svg viewBox="0 0 400 400" className="w-full h-full block select-none">
                <defs>
                  <linearGradient id="laGoldBezel" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#f5d76e" />
                    <stop offset="28%" stopColor="#a8842a" />
                    <stop offset="55%" stopColor="#d4af37" />
                    <stop offset="80%" stopColor="#8b6b1e" />
                    <stop offset="100%" stopColor="#f5d76e" />
                  </linearGradient>

                  <linearGradient id="laGoldInner" x1="100%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#7c5f18" />
                    <stop offset="50%" stopColor="#f5d76e" />
                    <stop offset="100%" stopColor="#9a7b2c" />
                  </linearGradient>

                  <radialGradient id="laDialBg" cx="50%" cy="42%" r="60%">
                    <stop offset="0%" stopColor="#0d4638" />
                    <stop offset="65%" stopColor="#06261e" />
                    <stop offset="100%" stopColor="#031611" />
                  </radialGradient>

                  <linearGradient id="laNeedleRedL" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#f87171" />
                    <stop offset="100%" stopColor="#dc2626" />
                  </linearGradient>
                  <linearGradient id="laNeedleRedR" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#b91c1c" />
                    <stop offset="100%" stopColor="#7f1d1d" />
                  </linearGradient>
                  <linearGradient id="laNeedleWhiteL" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                  <linearGradient id="laNeedleWhiteR" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="100%" stopColor="#475569" />
                  </linearGradient>

                  <filter id="laKaabaGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Layered Metallic Gold Bezel */}
                <circle cx="200" cy="200" r="196" fill="url(#laGoldBezel)" />
                <circle cx="200" cy="200" r="189" fill="#041d17" />
                <circle cx="200" cy="200" r="185" fill="url(#laGoldInner)" />
                <circle cx="200" cy="200" r="181" fill="url(#laDialBg)" />

                {/* Dial Group (rotates in 'dial' mode, fixed North-up in 'needle' mode) */}
                <g
                  ref={dialGroupRef}
                  style={{ transformOrigin: '200px 200px', willChange: 'transform' }}
                >
                  {/* Rub el Hizb 8-pointed Islamic Star Ornament */}
                  <g opacity="0.2" stroke="#f5d76e" strokeWidth="1.2" fill="none">
                    <rect x="138" y="138" width="124" height="124" rx="4" />
                    <rect
                      x="138"
                      y="138"
                      width="124"
                      height="124"
                      rx="4"
                      transform="rotate(45 200 200)"
                    />
                    <circle cx="200" cy="200" r="64" strokeDasharray="3 5" />
                  </g>

                  {/* 360° Degree Scale Ticks */}
                  {roundTicks.map((t) => (
                    <line
                      key={t.deg}
                      x1="200"
                      y1="26"
                      x2="200"
                      y2={t.isMajor ? 42 : t.isMedium ? 37 : 32}
                      stroke={
                        t.deg === 0
                          ? '#ef4444'
                          : t.isMajor
                            ? '#f5d76e'
                            : 'rgba(209,250,229,0.4)'
                      }
                      strokeWidth={t.deg === 0 ? 3 : t.isMajor ? 2 : 1}
                      transform={`rotate(${t.deg} 200 200)`}
                    />
                  ))}

                  {/* Cardinal & Intercardinal Labels */}
                  {ROUND_CARDINALS.map((item) => {
                    const rad = ((item.deg - 90) * Math.PI) / 180;
                    const x = 200 + 136 * Math.cos(rad);
                    const y = 200 + 136 * Math.sin(rad);
                    return (
                      <text
                        key={item.deg}
                        x={x.toFixed(1)}
                        y={y.toFixed(1)}
                        fill={item.color}
                        fontSize={item.size}
                        fontWeight={item.size >= 18 ? 800 : 600}
                        textAnchor="middle"
                        dominantBaseline="central"
                      >
                        {item.label}
                      </text>
                    );
                  })}

                  {/* Standalone Ka'bah Marker on Outer Ring synced to Leaflet JS exact bearing */}
                  <g transform={`rotate(${bearingExact} 200 200)`} filter="url(#laKaabaGlow)">
                    <circle
                      cx="200"
                      cy="24"
                      r="16"
                      fill="#041d17"
                      stroke={isAligned ? '#6ee7b7' : '#f5d76e'}
                      strokeWidth="2.2"
                    />
                    <rect
                      x="192"
                      y="16"
                      width="16"
                      height="16"
                      rx="2"
                      fill="#111827"
                      stroke="#d4af37"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="192"
                      y1="21.5"
                      x2="208"
                      y2="21.5"
                      stroke="#f5d76e"
                      strokeWidth="2.2"
                    />
                  </g>

                  {/* 3D Dual-Tone Red/White Needle (moves independently in 'needle' mode) */}
                  <g
                    ref={needleGroupRef}
                    style={{ transformOrigin: '200px 200px', willChange: 'transform' }}
                  >
                    <polygon points="200,82 187,200 200,200" fill="url(#laNeedleRedL)" />
                    <polygon points="200,82 213,200 200,200" fill="url(#laNeedleRedR)" />
                    <polygon points="200,318 187,200 200,200" fill="url(#laNeedleWhiteL)" />
                    <polygon points="200,318 213,200 200,200" fill="url(#laNeedleWhiteR)" />
                  </g>
                </g>

                {/* Static Center Metallic Gold Pivot */}
                <circle
                  cx="200"
                  cy="200"
                  r="11"
                  fill="url(#laGoldBezel)"
                  stroke="#041d17"
                  strokeWidth="2"
                />
                <circle cx="200" cy="200" r="4" fill="#041d17" />
              </svg>
            </div>

            {/* Subtle Switch: Putar Piringan vs Hanya Jarum */}
            <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#041d17]/75 border border-[#f5d76e]/20 p-0.5 text-[10.5px] font-semibold">
              <button
                type="button"
                onClick={() => setSpinStyle('dial')}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                  spinStyle === 'dial'
                    ? 'bg-[#d4af37]/30 text-[#f5d76e]'
                    : 'text-emerald-100/65 hover:text-white'
                }`}
              >
                Putar Piringan
              </button>
              <button
                type="button"
                onClick={() => setSpinStyle('needle')}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                  spinStyle === 'needle'
                    ? 'bg-[#d4af37]/30 text-[#f5d76e]'
                    : 'text-emerald-100/65 hover:text-white'
                }`}
              >
                Hanya Jarum
              </button>
            </div>
          </div>
        )}

        {/* Precision Metrics Strip */}
        <div className="grid grid-cols-3 gap-2.5 w-full max-w-[460px]">
          <div className="rounded-2xl bg-black/25 border border-white/10 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
              Sudut Kiblat
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-[#f5d76e] tabular-nums mt-0.5">
              {bearingExact.toFixed(2)}&deg;
            </div>
            <div className="text-[9.5px] text-emerald-200/70 truncate">{qiblaCardinal}</div>
          </div>
          <div className="rounded-2xl bg-black/25 border border-white/10 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
              Format DMS
            </div>
            <div className="text-[13px] sm:text-[15px] font-extrabold text-white tabular-nums mt-1.5">
              {formatDms(bearingExact)}
            </div>
          </div>
          <div className="rounded-2xl bg-black/25 border border-white/10 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
              Jarak Ka&apos;bah
            </div>
            <div className="text-base sm:text-lg font-extrabold text-teal-200 tabular-nums mt-1">
              {distanceKm.toLocaleString('id-ID', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}{' '}
              <span className="text-[10px] font-semibold">km</span>
            </div>
          </div>
        </div>

        {/* Sensor Status Badge */}
        {sensorBadge && (
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border ${sensorBadge.cls}`}
          >
            <RotateCw
              className={`w-3 h-3 ${sensorMode === 'listening' ? 'animate-spin' : ''}`}
            />
            {sensorBadge.label}
          </div>
        )}

        {/* Map Verification Button */}
        <div className="w-full max-w-[460px] flex justify-center">
          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 hover:bg-teal-500/35 text-teal-100 border border-teal-300/35 px-5 py-2.5 text-xs font-bold cursor-pointer transition"
          >
            <Compass className="w-3.5 h-3.5" />
            Cek Peta Leaflet
          </button>
        </div>
      </div>
    </section>
  );
}
