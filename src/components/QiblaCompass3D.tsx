import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Smartphone } from 'lucide-react';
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
  const [smoothState, setSmoothState] = useState({
    heading,
    tilt: hasLiveReading ? tiltDeg : 78,
    roll: hasLiveReading ? rollDeg : 0,
  });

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

  // Precompute 3D floor compass ring ticks (every 10°)
  const ringTicks = useMemo(
    () =>
      Array.from({ length: 36 }, (_, idx) => {
        const deg = idx * 10;
        return {
          deg,
          isCardinal: deg % 90 === 0,
          isMajor: deg % 30 === 0,
          label: HORIZON_CARDINALS[deg] ?? null,
        };
      }),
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
  const horizonShiftY = (clampedPitch - 90) * 3.1; // tilted up -> sky expands
  const clampedRoll = Math.max(-28, Math.min(28, -smoothState.roll));

  // Dynamic 3D ring tilt: more flat when phone leans back, flatter ellipse when upright
  const ringRotateX = Math.max(58, Math.min(82, 52 + (clampedPitch - 40) * 0.34));

  // Horizontal projection of Ka'bah beacon across the 3D stage (-50% .. +50% mapped to FOV)
  const beaconOffsetPct = (clampedDelta / FOV_HALF_DEG) * 44; // keep comfortably inside edges
  const beaconRotateY = (clampedDelta / FOV_HALF_DEG) * -28; // turns slightly in 3D space
  const beaconScale = isInView ? 0.88 + (1 - absDelta / FOV_HALF_DEG) * 0.24 : 0.82;

  const qiblaCardinal = formatCardinalDirection(bearingExact);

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

      {/* Main 3D Perspective Stage */}
      <div
        className={`relative w-full h-[360px] sm:h-[400px] rounded-[26px] overflow-hidden border select-none transition-shadow duration-300 ${
          isAligned
            ? 'border-[#f5d76e] shadow-[0_0_48px_rgba(245,215,110,0.40),inset_0_0_40px_rgba(245,215,110,0.12)]'
            : 'border-[#f5d76e]/35 shadow-[0_24px_55px_rgba(0,0,0,0.55)]'
        }`}
        style={{
          perspective: '900px',
          background: 'linear-gradient(180deg, #021410 0%, #073026 48%, #041c16 100%)',
        }}
      >
        {/* Subtle Twinkling Sky Stars */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[55%] opacity-55"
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
          className="absolute inset-0 will-change-transform"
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
            className="pointer-events-none absolute left-[-20%] right-[-20%] top-[48%] h-[2px]"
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
            className="pointer-events-none absolute left-[-40%] right-[-40%] top-[48%] h-[110%] origin-top opacity-45"
            style={{
              transform: 'rotateX(74deg)',
              backgroundImage:
                'linear-gradient(to right, rgba(245,215,110,0.18) 1px, transparent 1px),' +
                'linear-gradient(to bottom, rgba(16,185,129,0.22) 1px, transparent 1px)',
              backgroundSize: '46px 46px',
              WebkitMaskImage:
                'linear-gradient(180deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
              maskImage:
                'linear-gradient(180deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
            }}
          />

          {/* Panoramic Horizon Degree Strip */}
          <div className="pointer-events-none absolute inset-x-0 top-[48%] -translate-y-1/2 h-11 overflow-hidden">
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
            className="pointer-events-none absolute top-[48%] left-1/2 z-20 will-change-transform"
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
                height: isAligned ? '190px' : '130px',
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
                className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl flex items-center justify-center border-2 transition-all duration-300 ${
                  isAligned
                    ? 'bg-[#06261e]/90 border-[#fef08a] shadow-[0_0_32px_rgba(245,215,110,0.75)]'
                    : 'bg-[#06261e]/85 border-[#f5d76e]/80 shadow-[0_0_24px_rgba(245,215,110,0.38)]'
                }`}
              >
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                  {/* Isometric 3D Ka'bah illustration */}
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
                  {/* Golden Kiswah band */}
                  <polygon points="5,18 20,26 20,29 5,21" fill="#f5d76e" />
                  <polygon points="35,18 20,26 20,29 35,21" fill="#d4af37" />
                  {/* Small golden door */}
                  <polygon points="24,27 28,25 28,31.5 24,33.5" fill="#f5d76e" opacity="0.9" />
                </svg>
              </div>

              {/* Ground Anchor Ring */}
              <div
                className="mt-2 w-12 h-3 rounded-full border transition-all"
                style={{
                  borderColor: isAligned ? '#fef08a' : 'rgba(245,215,110,0.65)',
                  background: isAligned
                    ? 'radial-gradient(ellipse, rgba(245,215,110,0.6), transparent 72%)'
                    : 'radial-gradient(ellipse, rgba(245,215,110,0.28), transparent 72%)',
                }}
              />
            </div>
          </div>

          {/* 3D Tilted Metallic Compass Ring Floating Below Horizon */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 bottom-[14px] w-[260px] h-[260px] sm:w-[290px] sm:h-[290px] -translate-x-1/2 translate-y-[30%]"
            style={{
              transform: `translate(-50%, 30%) rotateX(${ringRotateX.toFixed(1)}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Rotating 3D Compass Disc */}
            <div
              className="relative w-full h-full rounded-full border-[3px] border-[#d4af37]/75 will-change-transform"
              style={{
                transform: `rotateZ(${(-smoothState.heading).toFixed(2)}deg)`,
                background:
                  'radial-gradient(circle, rgba(16,185,129,0.12) 0%, rgba(6,38,30,0.72) 64%, rgba(212,175,55,0.22) 100%)',
                boxShadow:
                  '0 0 36px rgba(0,0,0,0.55), inset 0 0 28px rgba(245,215,110,0.16)',
              }}
            >
              {/* Inner decorative Rub el Hizb rings */}
              <div className="absolute inset-8 rounded-full border border-[#f5d76e]/25 border-dashed" />
              <div className="absolute inset-16 rounded-full border border-emerald-300/20" />

              {/* Ticks around the 3D ring */}
              {ringTicks.map((t) => (
                <div
                  key={t.deg}
                  className="absolute inset-0 flex justify-center"
                  style={{ transform: `rotate(${t.deg}deg)` }}
                >
                  <div className="flex flex-col items-center pt-1.5">
                    <div
                      className="rounded-full"
                      style={{
                        width: t.isCardinal ? '3px' : t.isMajor ? '2px' : '1.5px',
                        height: t.isCardinal ? '14px' : t.isMajor ? '10px' : '6px',
                        background:
                          t.deg === 0
                            ? '#ef4444'
                            : t.isCardinal
                              ? '#f5d76e'
                              : 'rgba(209,250,229,0.45)',
                      }}
                    />
                    {t.label && (
                      <span
                        className={`mt-1 text-[11px] font-extrabold leading-none ${
                          t.deg === 0
                            ? 'text-red-400'
                            : t.isCardinal
                              ? 'text-[#f5d76e]'
                              : 'text-emerald-100/75'
                        }`}
                      >
                        {t.label}
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {/* Standalone Ka'bah Marker on the 3D Ring */}
              <div
                className="absolute inset-0 flex justify-center"
                style={{ transform: `rotate(${bearingExact}deg)` }}
              >
                <div className="-mt-3 w-7 h-7 rounded-full bg-[#041d17] border-2 border-[#f5d76e] flex items-center justify-center shadow-[0_0_16px_rgba(245,215,110,0.9)]">
                  <div className="w-3 h-3 rounded-[2px] bg-slate-900 border border-[#f5d76e]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Fixed Center 3D Reticle (cyan -> glowing gold when aligned) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[48%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex items-center justify-center"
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
          <div className="pointer-events-none absolute left-3 top-[46%] -translate-y-1/2 z-30 flex items-center gap-1 rounded-full bg-[#041d17]/80 border border-[#f5d76e]/55 px-2.5 py-1.5 text-[#f5d76e] shadow-lg animate-pulse">
            <ChevronLeft className="w-5 h-5" />
            <span className="text-[11px] font-extrabold tabular-nums">
              {absDelta.toFixed(0)}&deg;
            </span>
          </div>
        )}
        {!isInView && hasLiveReading && deltaToQibla > 0 && (
          <div className="pointer-events-none absolute right-3 top-[46%] -translate-y-1/2 z-30 flex items-center gap-1 rounded-full bg-[#041d17]/80 border border-[#f5d76e]/55 px-2.5 py-1.5 text-[#f5d76e] shadow-lg animate-pulse">
            <span className="text-[11px] font-extrabold tabular-nums">
              {absDelta.toFixed(0)}&deg;
            </span>
            <ChevronRight className="w-5 h-5" />
          </div>
        )}

        {/* Top HUD Info inside 3D stage */}
        <div className="pointer-events-none absolute top-3 inset-x-3 z-30 flex items-center justify-between text-[11px] font-bold">
          <span className="rounded-full bg-[#041d17]/75 border border-white/15 px-3 py-1 text-emerald-100 tabular-nums backdrop-blur-md">
            Kiblat {bearingExact.toFixed(2)}&deg; ({qiblaCardinal})
          </span>
          <span className="rounded-full bg-[#041d17]/75 border border-white/15 px-3 py-1 text-teal-200 tabular-nums backdrop-blur-md">
            {distanceKm.toLocaleString('id-ID', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}{' '}
            km
          </span>
        </div>

        {/* Bottom HUD Status Pill inside 3D stage */}
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap">
          {!hasLiveReading ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#041d17]/85 border border-[#f5d76e]/35 px-3.5 py-1.5 text-[11.5px] font-semibold text-emerald-100 backdrop-blur-md">
              <Smartphone className="w-3.5 h-3.5 text-[#f5d76e]" />
              Aktifkan Sensor HP &amp; tegakkan ponsel
            </span>
          ) : isAligned ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5d76e]/25 border border-[#f5d76e] px-4 py-1.5 text-[12px] font-extrabold text-[#fef08a] shadow-[0_0_20px_rgba(245,215,110,0.65)] backdrop-blur-md">
              <CheckCircle2 className="w-4 h-4" />
              Lurus Menghadap Kiblat
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#041d17]/85 border border-white/15 px-3.5 py-1.5 text-[11.5px] font-semibold text-emerald-50 tabular-nums backdrop-blur-md">
              {deltaToQibla < 0 ? 'Geser kiri' : 'Geser kanan'} {absDelta.toFixed(1)}&deg; &bull;{' '}
              {formatDms(bearingExact)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
