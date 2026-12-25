import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Smartphone,
} from 'lucide-react';
import {
  formatCardinalDirection,
  formatDms,
  normalizeDeg,
  signedAngleDelta,
} from '../utils/qibla';

interface QiblaCompass3DProps {
  bearingExact: number;
  distanceKm: number;
  heading: number;
  tiltDeg: number; // 0 = flat face-up, 90 = perfectly upright, >90 = tilted forward
  rollDeg: number; // screen roll angle to keep 3D horizon level
  sensorActive: boolean;
  hasLiveReading: boolean;
  isAutoTriggered: boolean;
}

const ALIGN_TOLERANCE = 2.5;
const FOV_HALF_DEG = 46;

const HORIZON_CARDINALS: Record<number, string> = {
  0: 'U',
  45: 'TL',
  90: 'T',
  135: 'TG',
  180: 'S',
  225: 'BD',
  270: 'B',
  315: 'BL',
};

export function QiblaCompass3D({
  bearingExact,
  distanceKm,
  heading,
  tiltDeg,
  rollDeg,
  sensorActive,
  hasLiveReading,
  isAutoTriggered,
}: QiblaCompass3DProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [smoothState, setSmoothState] = useState({
    heading,
    tilt: hasLiveReading ? tiltDeg : 78,
    roll: hasLiveReading ? rollDeg : 0,
  });

  // Escape key & scroll lock while 3D compass is in fullscreen mode
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const targetRef = useRef({
    heading,
    tilt: hasLiveReading ? tiltDeg : 78,
    roll: hasLiveReading ? rollDeg : 0,
  });
  const currentRef = useRef({
    heading,
    tilt: hasLiveReading ? tiltDeg : 78,
    roll: hasLiveReading ? rollDeg : 0,
  });
  const wasAlignedRef = useRef(false);

  useEffect(() => {
    targetRef.current = {
      heading,
      tilt: hasLiveReading ? tiltDeg : 78,
      roll: hasLiveReading ? rollDeg : 0,
    };
  }, [heading, tiltDeg, rollDeg, hasLiveReading]);

  // Smooth rAF interpolation for silky 3D perspective motion
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const dh = signedAngleDelta(currentRef.current.heading, targetRef.current.heading);
      const dt = targetRef.current.tilt - currentRef.current.tilt;
      const dr = signedAngleDelta(currentRef.current.roll, targetRef.current.roll);

      if (Math.abs(dh) > 0.04 || Math.abs(dt) > 0.08 || Math.abs(dr) > 0.08) {
        currentRef.current.heading = normalizeDeg(currentRef.current.heading + dh * 0.2);
        currentRef.current.tilt = currentRef.current.tilt + dt * 0.16;
        currentRef.current.roll = currentRef.current.roll + dr * 0.16;
        setSmoothState({
          heading: currentRef.current.heading,
          tilt: currentRef.current.tilt,
          roll: currentRef.current.roll,
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Precompute 3D compass disc ticks (every 5°) for razor-sharp SVG rendering
  const ringTicks = useMemo(
    () =>
      Array.from({ length: 72 }, (_, idx) => {
        const deg = idx * 5;
        return {
          deg,
          isCardinal: deg % 90 === 0,
          isMajor: deg % 30 === 0,
          isMedium: deg % 15 === 0,
        };
      }),
    []
  );

  // Cardinal & intercardinal labels placed symmetrically inside the 3D SVG disc
  const discCardinals = useMemo(
    () => [
      { label: 'U', deg: 0, color: '#f87171', size: 22, weight: 800 },
      { label: 'TL', deg: 45, color: 'rgba(209,250,229,0.78)', size: 12, weight: 700 },
      { label: 'T', deg: 90, color: '#f5d76e', size: 18, weight: 800 },
      { label: 'TG', deg: 135, color: 'rgba(209,250,229,0.78)', size: 12, weight: 700 },
      { label: 'S', deg: 180, color: '#f5d76e', size: 18, weight: 800 },
      { label: 'BD', deg: 225, color: 'rgba(209,250,229,0.78)', size: 12, weight: 700 },
      { label: 'B', deg: 270, color: '#f5d76e', size: 18, weight: 800 },
      { label: 'BL', deg: 315, color: 'rgba(209,250,229,0.78)', size: 12, weight: 700 },
    ],
    []
  );

  // Precompute horizon panoramic compass ticks across 360°
  const horizonTicks = useMemo(
    () =>
      Array.from({ length: 72 }, (_, idx) => {
        const deg = idx * 5;
        return {
          deg,
          isMajor: deg % 30 === 0,
          isMedium: deg % 15 === 0,
          label: HORIZON_CARDINALS[deg] ?? null,
        };
      }),
    []
  );

  const deltaToQibla = signedAngleDelta(smoothState.heading, bearingExact);
  const absDelta = Math.abs(deltaToQibla);
  const isAligned = hasLiveReading && absDelta <= ALIGN_TOLERANCE;
  const isInView = absDelta <= FOV_HALF_DEG;
  const clampedDelta = Math.max(-FOV_HALF_DEG, Math.min(FOV_HALF_DEG, deltaToQibla));

  // Subtle haptic pulse when user aligns upright with Ka'bah
  useEffect(() => {
    if (isAligned && !wasAlignedRef.current && sensorActive) {
      try {
        navigator.vibrate?.(30);
      } catch {
        // Ignore unsupported vibration API
      }
    }
    wasAlignedRef.current = isAligned;
  }, [isAligned, sensorActive]);

  // Visual horizon pitch shift: 90° upright = centered horizon (0px)
  const clampedPitch = Math.max(40, Math.min(125, smoothState.tilt));
  const horizonShiftY = (clampedPitch - 90) * 2.2;
  const clampedRoll = Math.max(-24, Math.min(24, -smoothState.roll));

  // Balanced 3D disc tilt angle (clean, legible perspective without flattening into a sliver)
  const ringRotateX = Math.max(54, Math.min(68, 56 + (clampedPitch - 55) * 0.2));

  // Horizontal projection of Ka'bah beacon across the 3D stage
  const beaconOffsetPct = (clampedDelta / FOV_HALF_DEG) * 44;
  const beaconRotateY = (clampedDelta / FOV_HALF_DEG) * -28;
  const beaconScale = isInView ? 0.86 + (1 - absDelta / FOV_HALF_DEG) * 0.2 : 0.8;

  const qiblaCardinal = formatCardinalDirection(bearingExact);
  const headingCardinal = formatCardinalDirection(smoothState.heading);

  const stageElement = (
    <div
      className={`overflow-hidden select-none transition-shadow duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-[90] w-screen h-[100dvh] rounded-none border-0'
          : 'relative w-full h-[380px] sm:h-[420px] rounded-[26px] border'
      } ${
        isAligned
          ? isFullscreen
            ? 'shadow-[inset_0_0_80px_rgba(245,215,110,0.18)]'
            : 'border-[#f5d76e] shadow-[0_0_48px_rgba(245,215,110,0.40),inset_0_0_40px_rgba(245,215,110,0.12)]'
          : isFullscreen
            ? ''
            : 'border-[#f5d76e]/35 shadow-[0_24px_55px_rgba(0,0,0,0.55)]'
      }`}
      style={{
        perspective: isFullscreen ? '1100px' : '900px',
        background: 'linear-gradient(180deg, #021410 0%, #073026 45%, #041c16 100%)',
      }}
    >
        {/* Subtle Twinkling Sky Stars */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[50%] opacity-55"
          style={{
            backgroundImage:
              'radial-gradient(1.5px 1.5px at 14% 22%, rgba(245,215,110,0.85), transparent),' +
              'radial-gradient(1.2px 1.2px at 31% 14%, rgba(255,255,255,0.75), transparent),' +
              'radial-gradient(1.6px 1.6px at 56% 18%, rgba(245,215,110,0.7), transparent),' +
              'radial-gradient(1.2px 1.2px at 78% 12%, rgba(255,255,255,0.7), transparent),' +
              'radial-gradient(1.4px 1.4px at 88% 30%, rgba(110,231,183,0.75), transparent),' +
              'radial-gradient(1px 1px at 42% 35%, rgba(255,255,255,0.6), transparent)',
          }}
        />

        {/* Roll & Pitch-Compensated 3D Horizon World */}
        <div
          className="pointer-events-none absolute inset-0 z-20 will-change-transform"
          style={{
            transform: `rotate(${clampedRoll.toFixed(2)}deg) translate3d(0, ${horizonShiftY.toFixed(
              1
            )}px, 0)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Distant Horizon Glow Band */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[-20%] right-[-20%] top-[43%] h-[2px]"
            style={{
              background: isAligned
                ? 'linear-gradient(90deg, transparent, rgba(245,215,110,0.95), transparent)'
                : 'linear-gradient(90deg, transparent, rgba(56,189,248,0.65), rgba(245,215,110,0.45), transparent)',
              boxShadow: isAligned
                ? '0 0 22px rgba(245,215,110,0.85)'
                : '0 0 18px rgba(56,189,248,0.45)',
            }}
          />

          {/* 3D Perspective Emerald Ground Plane Grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[-40%] right-[-40%] top-[43%] h-[120%] origin-top opacity-40"
            style={{
              transform: 'rotateX(76deg)',
              backgroundImage:
                'linear-gradient(to right, rgba(245,215,110,0.16) 1px, transparent 1px),' +
                'linear-gradient(to bottom, rgba(16,185,129,0.22) 1px, transparent 1px)',
              backgroundSize: '46px 46px',
              WebkitMaskImage:
                'linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.3) 55%, transparent 100%)',
              maskImage:
                'linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.3) 55%, transparent 100%)',
            }}
          />

          {/* Panoramic Horizon Degree Strip */}
          <div className="pointer-events-none absolute inset-x-0 top-[43%] -translate-y-1/2 h-11 overflow-hidden">
            {horizonTicks.map((t) => {
              const d = signedAngleDelta(smoothState.heading, t.deg);
              if (Math.abs(d) > FOV_HALF_DEG + 8) return null;
              const xPct = 50 + (d / FOV_HALF_DEG) * 48;
              return (
                <div
                  key={t.deg}
                  style={{ left: `${xPct.toFixed(2)}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5"
                >
                  {t.label && (
                    <span
                      className={`text-[10.5px] font-extrabold leading-none ${
                        t.deg === 0
                          ? 'text-red-400'
                          : t.deg % 90 === 0
                            ? 'text-[#f5d76e]'
                            : 'text-emerald-100/75'
                      }`}
                    >
                      {t.label}
                    </span>
                  )}
                  <div
                    className="rounded-full"
                    style={{
                      width: t.isMajor ? '2px' : '1px',
                      height: t.isMajor ? '12px' : t.isMedium ? '8px' : '5px',
                      background:
                        t.deg === 0
                          ? '#f87171'
                          : t.isMajor
                            ? 'rgba(245,215,110,0.75)'
                            : 'rgba(209,250,229,0.45)',
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* 3D Floating Ka'bah Monument Beacon */}
          <div
            className="pointer-events-none absolute top-[43%] left-1/2 z-20 will-change-transform"
            style={{
              transform: `translate(-50%, -84%) translate3d(${beaconOffsetPct.toFixed(
                2
              )}%, 0, 0) scale(${beaconScale.toFixed(3)}) rotateY(${beaconRotateY.toFixed(1)}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Vertical golden alignment beam reaching skyward */}
            <div
              className="absolute left-1/2 -translate-x-1/2 bottom-[6px] w-[3px] transition-all duration-300"
              style={{
                height: isAligned ? '170px' : '120px',
                background: isAligned
                  ? 'linear-gradient(180deg, transparent, rgba(254,240,138,0.85), #f5d76e)'
                  : 'linear-gradient(180deg, transparent, rgba(245,215,110,0.35), rgba(245,215,110,0.75))',
                boxShadow: isAligned ? '0 0 18px rgba(245,215,110,0.95)' : 'none',
              }}
            />

            {/* Floating Ka'bah 3D Cube Card */}
            <div className="relative flex flex-col items-center">
              <div
                className={`mb-2 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide uppercase border backdrop-blur-md transition-all ${
                  isAligned
                    ? 'bg-[#f5d76e]/25 border-[#f5d76e] text-[#fef08a] shadow-[0_0_16px_rgba(245,215,110,0.6)]'
                    : 'bg-[#041d17]/80 border-[#f5d76e]/50 text-[#f5d76e]'
                }`}
              >
                {isAligned ? 'Kiblat Lurus' : "Ka'bah"}
              </div>

              <div
                className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center border-2 transition-all duration-300 ${
                  isAligned
                    ? 'bg-[#06261e]/90 border-[#fef08a] shadow-[0_0_32px_rgba(245,215,110,0.75)]'
                    : 'bg-[#06261e]/85 border-[#f5d76e]/80 shadow-[0_0_24px_rgba(245,215,110,0.38)]'
                }`}
              >
                <svg width="36" height="36" viewBox="0 0 40 40" fill="none">
                  <polygon
                    points="20,4 35,12 20,20 5,12"
                    fill="#1f2937"
                    stroke="#f5d76e"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="5,12 20,20 20,36 5,28"
                    fill="#111827"
                    stroke="#d4af37"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="35,12 20,20 20,36 35,28"
                    fill="#0b1220"
                    stroke="#a8842a"
                    strokeWidth="1.2"
                  />
                  <polygon points="5,18 20,26 20,29 5,21" fill="#f5d76e" />
                  <polygon points="35,18 20,26 20,29 35,21" fill="#d4af37" />
                  <polygon points="24,27 28,25 28,31.5 24,33.5" fill="#f5d76e" opacity="0.9" />
                </svg>
              </div>

              {/* Ground Anchor Ring */}
              <div
                className="mt-1.5 w-11 h-2.5 rounded-full border transition-all"
                style={{
                  borderColor: isAligned ? '#fef08a' : 'rgba(245,215,110,0.65)',
                  background: isAligned
                    ? 'radial-gradient(ellipse, rgba(245,215,110,0.6), transparent 72%)'
                    : 'radial-gradient(ellipse, rgba(245,215,110,0.28), transparent 72%)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Fixed 3D Metallic Compass Disc Stage (dead-center, clear above bottom status pill) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 z-10 ${
            isFullscreen
              ? 'bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+3.75rem))] w-[min(78vw,310px)] h-[min(78vw,310px)] sm:w-[340px] sm:h-[340px]'
              : 'bottom-[12px] sm:bottom-[10px] w-[216px] h-[216px] sm:w-[256px] sm:h-[256px]'
          }`}
          style={{
            perspective: isFullscreen ? '860px' : '760px',
            transform: 'translate3d(-50%, 0, 0)',
          }}
        >
          {/* Tilted Disc Container */}
          <div
            className="relative w-full h-full will-change-transform"
            style={{
              transform: `rotateX(${ringRotateX.toFixed(1)}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Grounded ambient glow shadow underneath the 3D disc */}
            <div
              className="absolute inset-[-14px] rounded-full"
              style={{
                transform: 'translateZ(-18px)',
                background: isAligned
                  ? 'radial-gradient(circle, rgba(245,215,110,0.34) 0%, rgba(0,0,0,0.55) 62%, transparent 78%)'
                  : 'radial-gradient(circle, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.4) 60%, transparent 78%)',
              }}
            />

            {/* Extruded metallic rim thickness layers (gives physical 3D coin depth) */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                transform: 'translateZ(-10px)',
                background: 'linear-gradient(180deg, #5c4412 0%, #3d2c0b 55%, #8a681f 100%)',
                border: '1px solid rgba(245,215,110,0.28)',
              }}
            />
            <div
              className="absolute inset-0 rounded-full"
              style={{
                transform: 'translateZ(-5px)',
                background: 'linear-gradient(180deg, #7c5c19 0%, #4d390e 55%, #b38928 100%)',
              }}
            />

            {/* Fixed Forward Pointer Triangle at top edge of 3D disc */}
            <div
              className="absolute left-1/2 -top-[14px] z-30"
              style={{
                transform: 'translateX(-50%) translateZ(6px)',
                filter: isAligned
                  ? 'drop-shadow(0 0 10px rgba(245,215,110,0.95))'
                  : 'drop-shadow(0 0 8px rgba(56,189,248,0.75))',
              }}
            >
              <svg width="22" height="18" viewBox="0 0 22 18" fill="none">
                <polygon
                  points="11,17 2,2 20,2"
                  fill={isAligned ? '#fef08a' : '#38bdf8'}
                  stroke="#041d17"
                  strokeWidth="1.5"
                />
              </svg>
            </div>

            {/* Rotating High-Precision SVG Compass Disc */}
            <div
              className="relative w-full h-full rounded-full will-change-transform"
              style={{
                transform: `translateZ(1px) rotateZ(${(-smoothState.heading).toFixed(2)}deg)`,
                filter: isAligned
                  ? 'drop-shadow(0 0 18px rgba(245,215,110,0.35))'
                  : 'drop-shadow(0 12px 24px rgba(0,0,0,0.5))',
              }}
            >
              <svg viewBox="0 0 360 360" className="w-full h-full block overflow-visible">
                <defs>
                  <linearGradient id="la3dGoldBezel" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fde68a" />
                    <stop offset="28%" stopColor="#9c7723" />
                    <stop offset="52%" stopColor="#d4af37" />
                    <stop offset="78%" stopColor="#7a5a14" />
                    <stop offset="100%" stopColor="#f5d76e" />
                  </linearGradient>
                  <linearGradient id="la3dGoldInner" x1="100%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#6e5214" />
                    <stop offset="50%" stopColor="#f5d76e" />
                    <stop offset="100%" stopColor="#8c6c20" />
                  </linearGradient>
                  <radialGradient id="la3dDialBg" cx="50%" cy="45%" r="58%">
                    <stop offset="0%" stopColor="#105342" />
                    <stop offset="62%" stopColor="#062920" />
                    <stop offset="100%" stopColor="#031611" />
                  </radialGradient>
                  <linearGradient id="la3dQiblaBeam" x1="0%" y1="100%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="rgba(245,215,110,0.06)" />
                    <stop offset="100%" stopColor="rgba(245,215,110,0.55)" />
                  </linearGradient>
                </defs>

                {/* Layered Metallic Gold Bezel */}
                <circle cx="180" cy="180" r="176" fill="url(#la3dGoldBezel)" />
                <circle cx="180" cy="180" r="167" fill="#041d17" />
                <circle cx="180" cy="180" r="163" fill="url(#la3dGoldInner)" />
                <circle cx="180" cy="180" r="159" fill="url(#la3dDialBg)" />

                {/* Subtle Inner Geometric Rings & Rub el Hizb */}
                <circle
                  cx="180"
                  cy="180"
                  r="134"
                  fill="none"
                  stroke="rgba(245,215,110,0.18)"
                  strokeWidth="1"
                />
                <g opacity="0.22" stroke="#f5d76e" strokeWidth="1.2" fill="none">
                  <rect x="130" y="130" width="100" height="100" rx="3" />
                  <rect
                    x="130"
                    y="130"
                    width="100"
                    height="100"
                    rx="3"
                    transform="rotate(45 180 180)"
                  />
                  <circle cx="180" cy="180" r="52" strokeDasharray="3 4" />
                </g>

                {/* 360° Precision Ticks */}
                {ringTicks.map((t) => (
                  <line
                    key={t.deg}
                    x1="180"
                    y1="26"
                    x2="180"
                    y2={t.isCardinal ? 44 : t.isMajor ? 40 : t.isMedium ? 36 : 31}
                    stroke={
                      t.deg === 0
                        ? '#ef4444'
                        : t.isCardinal
                          ? '#f5d76e'
                          : t.isMajor
                            ? 'rgba(245,215,110,0.75)'
                            : 'rgba(209,250,229,0.42)'
                    }
                    strokeWidth={t.deg === 0 ? 3.5 : t.isCardinal ? 2.6 : t.isMajor ? 2 : 1.1}
                    strokeLinecap="round"
                    transform={`rotate(${t.deg} 180 180)`}
                  />
                ))}

                {/* Cardinal & Intercardinal Labels */}
                {discCardinals.map((item) => {
                  const rad = ((item.deg - 90) * Math.PI) / 180;
                  const x = 180 + 114 * Math.cos(rad);
                  const y = 180 + 114 * Math.sin(rad);
                  return (
                    <text
                      key={item.deg}
                      x={x.toFixed(1)}
                      y={y.toFixed(1)}
                      fill={item.color}
                      fontSize={item.size}
                      fontWeight={item.weight}
                      textAnchor="middle"
                      dominantBaseline="central"
                      transform={`rotate(${item.deg} ${x.toFixed(1)} ${y.toFixed(1)})`}
                    >
                      {item.label}
                    </text>
                  );
                })}

                {/* Qibla Direction Cone & Clean Embedded Ka'bah Badge */}
                <g transform={`rotate(${bearingExact} 180 180)`}>
                  <polygon points="180,180 162,48 198,48" fill="url(#la3dQiblaBeam)" />
                  <line
                    x1="180"
                    y1="180"
                    x2="180"
                    y2="46"
                    stroke={isAligned ? '#fef08a' : '#f5d76e'}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="180"
                    cy="42"
                    r="15"
                    fill="#041d17"
                    stroke={isAligned ? '#fef08a' : '#f5d76e'}
                    strokeWidth="2.4"
                  />
                  <rect
                    x="172.5"
                    y="34.5"
                    width="15"
                    height="15"
                    rx="2"
                    fill="#0f172a"
                    stroke="#d4af37"
                    strokeWidth="1.2"
                  />
                  <line
                    x1="172.5"
                    y1="39.5"
                    x2="187.5"
                    y2="39.5"
                    stroke="#f5d76e"
                    strokeWidth="2.2"
                  />
                </g>

                {/* Crisp Dual-Tone North/South Needle */}
                <polygon points="180,82 170,180 180,180" fill="#f87171" />
                <polygon points="180,82 190,180 180,180" fill="#b91c1c" />
                <polygon points="180,278 170,180 180,180" fill="#e2e8f0" />
                <polygon points="180,278 190,180 180,180" fill="#64748b" />

                {/* Metallic Gold Center Hub */}
                <circle
                  cx="180"
                  cy="180"
                  r="12"
                  fill="url(#la3dGoldBezel)"
                  stroke="#041d17"
                  strokeWidth="2.2"
                />
                <circle cx="180" cy="180" r="4.5" fill="#041d17" />
              </svg>
            </div>
          </div>
        </div>

        {/* Fixed Center 3D Reticle (cyan -> glowing gold when aligned) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[43%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex items-center justify-center"
        >
          <div
            className="w-16 h-16 rounded-full border-2 transition-all duration-300"
            style={{
              borderColor: isAligned ? '#fef08a' : 'rgba(56,189,248,0.65)',
              boxShadow: isAligned
                ? '0 0 24px rgba(245,215,110,0.85), inset 0 0 12px rgba(245,215,110,0.35)'
                : '0 0 12px rgba(56,189,248,0.35)',
            }}
          />
          <div
            className="absolute w-2.5 h-2.5 rounded-full transition-colors"
            style={{
              background: isAligned ? '#fef08a' : '#38bdf8',
              boxShadow: isAligned ? '0 0 12px #f5d76e' : '0 0 8px #38bdf8',
            }}
          />
        </div>

        {/* Off-screen Directional Guidance Chevrons */}
        {!isInView && hasLiveReading && deltaToQibla < 0 && (
          <div className="pointer-events-none absolute left-3 top-[43%] -translate-y-1/2 z-30 flex items-center gap-1 rounded-full bg-[#041d17]/80 border border-[#f5d76e]/55 px-2.5 py-1.5 text-[#f5d76e] shadow-lg animate-pulse">
            <ChevronLeft className="w-5 h-5" />
            <span className="text-[11px] font-extrabold tabular-nums">
              {absDelta.toFixed(0)}&deg;
            </span>
          </div>
        )}
        {!isInView && hasLiveReading && deltaToQibla > 0 && (
          <div className="pointer-events-none absolute right-3 top-[43%] -translate-y-1/2 z-30 flex items-center gap-1 rounded-full bg-[#041d17]/80 border border-[#f5d76e]/55 px-2.5 py-1.5 text-[#f5d76e] shadow-lg animate-pulse">
            <span className="text-[11px] font-extrabold tabular-nums">
              {absDelta.toFixed(0)}&deg;
            </span>
            <ChevronRight className="w-5 h-5" />
          </div>
        )}

        {/* Top HUD Info + Fullscreen Toggle inside 3D stage */}
        <div
          className={`absolute inset-x-3 z-30 flex items-start justify-between gap-2 text-[11px] font-bold ${
            isFullscreen
              ? 'top-[max(0.75rem,env(safe-area-inset-top))] sm:inset-x-5'
              : 'top-3'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-none">
            <span className="rounded-full bg-[#041d17]/78 border border-white/15 px-3 py-1.5 text-emerald-100 tabular-nums backdrop-blur-md">
              Kiblat {bearingExact.toFixed(2)}&deg; ({qiblaCardinal})
            </span>
            <span className="rounded-full bg-[#041d17]/78 border border-white/15 px-3 py-1.5 text-teal-200 tabular-nums backdrop-blur-md">
              {distanceKm.toLocaleString('id-ID', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}{' '}
              km
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            aria-label={isFullscreen ? 'Keluar layar penuh 3D' : 'Layar penuh kompas 3D'}
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#041d17]/82 hover:bg-[#0d4638] border border-[#f5d76e]/45 hover:border-[#f5d76e] px-3 py-1.5 text-[#f5d76e] backdrop-blur-md shadow-lg transition cursor-pointer shrink-0"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="text-[11px] font-bold">Tutup</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[11px] font-bold">Layar Penuh</span>
              </>
            )}
          </button>
        </div>

        {/* Live Heading Badge inside Fullscreen Mode */}
        {isFullscreen && (
          <div className="pointer-events-none absolute top-[max(3.75rem,calc(env(safe-area-inset-top)+3rem))] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1">
            <div
              className={`inline-flex items-baseline gap-2 rounded-full px-4 py-1.5 bg-[#041d17]/80 border backdrop-blur-md ${
                isAligned
                  ? 'border-[#f5d76e] shadow-[0_0_24px_rgba(245,215,110,0.45)]'
                  : 'border-[#f5d76e]/30'
              }`}
            >
              <span
                className={`text-2xl font-extrabold tabular-nums leading-none ${
                  isAligned ? 'text-[#fef08a]' : 'text-slate-50'
                }`}
              >
                {smoothState.heading.toFixed(1)}&deg;
              </span>
              <span className="text-xs font-semibold text-emerald-200/90">
                {headingCardinal}
              </span>
            </div>
            {hasLiveReading && (
              <span className="rounded-full bg-black/35 border border-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200/85 tabular-nums">
                Kemiringan {Math.round(smoothState.tilt)}&deg;
              </span>
            )}
          </div>
        )}

        {/* Bottom HUD Status Pill inside 3D stage */}
        <div
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-30 whitespace-nowrap ${
            isFullscreen
              ? 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]'
              : 'bottom-3'
          }`}
        >
          {!hasLiveReading ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#041d17]/88 border border-[#f5d76e]/35 px-3.5 py-1.5 text-[11.5px] font-semibold text-emerald-100 backdrop-blur-md shadow-lg">
              <Smartphone className="w-3.5 h-3.5 text-[#f5d76e]" />
              Tegakkan ponsel &amp; arahkan ke Ka&apos;bah
            </span>
          ) : isAligned ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5d76e]/25 border border-[#f5d76e] px-4 py-1.5 text-[12px] font-extrabold text-[#fef08a] shadow-[0_0_20px_rgba(245,215,110,0.65)] backdrop-blur-md">
              <CheckCircle2 className="w-4 h-4" />
              Lurus Menghadap Kiblat
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#041d17]/88 border border-white/15 px-3.5 py-1.5 text-[11.5px] font-semibold text-emerald-50 tabular-nums backdrop-blur-md shadow-lg">
              {deltaToQibla < 0 ? 'Geser kiri' : 'Geser kanan'} {absDelta.toFixed(1)}&deg; &bull;{' '}
              {formatDms(bearingExact)}
            </span>
          )}
        </div>
      </div>
  );

  return (
    <div className="w-full max-w-[540px] flex flex-col items-center gap-3">
      {/* Status Banner */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 bg-emerald-500/15 border border-emerald-400/35 text-emerald-100">
          <Smartphone className="w-3.5 h-3.5 text-[#f5d76e]" />
          {isAutoTriggered ? 'Mode 3D Otomatis (HP Tegak)' : 'Tampilan Kompas 3D'}
        </span>
        {hasLiveReading && (
          <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 bg-black/30 border border-white/15 text-emerald-200/90 tabular-nums">
            Kemiringan {Math.round(smoothState.tilt)}&deg;
          </span>
        )}
      </div>

      {/* Main 3D Perspective Stage (portaled to body when fullscreen so it covers all chrome) */}
      {isFullscreen && typeof document !== 'undefined'
        ? createPortal(stageElement, document.body)
        : stageElement}
    </div>
  );
}
