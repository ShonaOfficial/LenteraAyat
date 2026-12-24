import { useEffect, useMemo, useRef, useState } from 'react';
import { MEMORIAL_INFO } from '../data/constants';
import { getMemorialStats } from '../utils/helpers';
import { BrandLogo } from './BrandLogo';
import type { AppMemorialConfig, ThemeMode } from '../types';

interface SplashCoverProps {
  visible: boolean;
  dataReady: boolean;
  skipAnimation?: boolean;
  themeMode?: ThemeMode;
  memorialConfig?: AppMemorialConfig;
  onEnter: () => void;
}

function splitPlaceDate(value: string): { place: string; date: string } {
  const parts = value.split(',');
  if (parts.length >= 2) {
    return { place: parts[0].trim(), date: parts.slice(1).join(',').trim() };
  }
  return { place: '', date: value.trim() };
}

export function SplashCover({
  visible,
  dataReady,
  skipAnimation = false,
  themeMode = 'default',
  memorialConfig,
  onEnter,
}: SplashCoverProps) {
  const [dateTick, setDateTick] = useState(() => new Date().toDateString());
  const [pct, setPct] = useState(skipAnimation ? 100 : 0);
  const [ready, setReady] = useState(skipAnimation);
  const dataReadyRef = useRef(dataReady);
  dataReadyRef.current = dataReady;

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = new Date().toDateString();
      setDateTick((prev) => (prev === next ? prev : next));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const configuredLoaderSec = Number.isFinite(Number(memorialConfig?.loaderSeconds))
    ? Math.max(0, Math.min(20, Number(memorialConfig?.loaderSeconds)))
    : 4.5;

  useEffect(() => {
    if (!visible) return;
    if (skipAnimation || configuredLoaderSec === 0) {
      setPct(100);
      setReady(true);
      return;
    }

    setPct(0);
    setReady(false);
    const startTime = Date.now();
    const durationMs = configuredLoaderSec * 1000;
    const maxWaitMs = durationMs + 3000;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const ratio = Math.min(1, elapsed / durationMs);
      let nextPct = Math.floor(ratio * 100);
      if (!dataReadyRef.current && nextPct >= 95 && elapsed < maxWaitMs) {
        nextPct = 95;
      }
      setPct(nextPct);

      if (ratio >= 1 && (dataReadyRef.current || elapsed >= maxWaitMs)) {
        window.clearInterval(timer);
        setPct(100);
        setReady(true);
      }
    }, 60);

    return () => {
      window.clearInterval(timer);
    };
  }, [visible, skipAnimation, configuredLoaderSec]);

  // Fast-complete once data arrives after the timer already passed 95%
  useEffect(() => {
    if (visible && !skipAnimation && dataReady && pct >= 95 && !ready) {
      setPct(100);
      setReady(true);
    }
  }, [visible, skipAnimation, dataReady, pct, ready]);

  const memorial = useMemo(() => getMemorialStats(new Date()), [dateTick]);
  const mem = {
    badge: memorialConfig?.badge || MEMORIAL_INFO.badge,
    arabicFull: memorialConfig?.arabicFull || MEMORIAL_INFO.arabicFull,
    heading: memorialConfig?.heading || MEMORIAL_INFO.heading,
    name: memorialConfig?.name || MEMORIAL_INFO.name,
    birth: memorialConfig?.birth || MEMORIAL_INFO.birth,
    death: memorialConfig?.death || MEMORIAL_INFO.death,
    prayer: memorialConfig?.prayer || MEMORIAL_INFO.prayer,
    fatihah: memorialConfig?.fatihah || MEMORIAL_INFO.fatihah,
  };
  const birthInfo = splitPlaceDate(mem.birth);
  const deathInfo = splitPlaceDate(mem.death);

  if (!visible) return null;

  const isSepia = themeMode === 'theme-sepia';
  const coverBackground = isSepia
    ? 'radial-gradient(ellipse at top left, #4d3316 0%, #2b1b0a 56%, #180f05 100%)'
    : 'radial-gradient(ellipse at top left, #0f4b46 0%, #06211f 44%, #03100f 100%)';
  const progressGrad = isSepia
    ? 'linear-gradient(90deg, #b57f1f 0%, #d99e32 45%, #fde68a 100%)'
    : 'linear-gradient(90deg, #14b8a6 0%, #5eead4 48%, #f5b951 100%)';

  const statusText = ready
    ? 'LenteraAyat Siap Digunakan (100%)'
    : `Menyiapkan LenteraAyat... (${pct}%)`;

  return (
    <div
      className="fixed inset-0 z-[100] w-full h-[100dvh] overflow-y-auto"
      style={{ background: coverBackground }}
    >
      {/* Glass Neu Islamic Geometric Background Pattern */}
      <div
        aria-hidden="true"
        className="cover-foil-pattern pointer-events-none fixed inset-0 opacity-90"
      />

      {/* Ambient Glow Orbs matching Glass Neu Theme */}
      {!isSepia && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-teal-400/20 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-1/4 -right-20 h-96 w-96 rounded-full bg-emerald-400/14 blur-[125px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -bottom-24 left-1/3 h-80 w-80 rounded-full bg-amber-400/12 blur-[120px]"
          />
        </>
      )}

      {/* Subtle Glass Frame Border */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-2.5 sm:inset-5 rounded-[24px] sm:rounded-[30px]"
        style={{
          border: isSepia
            ? '1px solid rgba(217, 158, 50, 0.45)'
            : '1px solid rgba(167, 243, 208, 0.16)',
          boxShadow: isSepia
            ? 'inset 0 0 36px rgba(217, 158, 50, 0.12)'
            : 'inset 0 0 42px rgba(45, 212, 191, 0.08)',
        }}
      >
        <span
          className={`absolute -top-[1px] -left-[1px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-l-2 rounded-tl-[24px] sm:rounded-tl-[30px] ${
            isSepia ? 'border-[#f3d082]' : 'border-teal-300/70'
          }`}
        />
        <span
          className={`absolute -top-[1px] -right-[1px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-r-2 rounded-tr-[24px] sm:rounded-tr-[30px] ${
            isSepia ? 'border-[#f3d082]' : 'border-teal-300/70'
          }`}
        />
        <span
          className={`absolute -bottom-[1px] -left-[1px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-l-2 rounded-bl-[24px] sm:rounded-bl-[30px] ${
            isSepia ? 'border-[#f3d082]' : 'border-amber-300/60'
          }`}
        />
        <span
          className={`absolute -bottom-[1px] -right-[1px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-r-2 rounded-br-[24px] sm:rounded-br-[30px] ${
            isSepia ? 'border-[#f3d082]' : 'border-amber-300/60'
          }`}
        />
      </div>

      {/* Centered Glass Neu Card */}
      <div className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center justify-center text-center px-5 sm:px-8 py-9">
        <div
          className="w-full max-w-[490px] rounded-[28px] px-6 sm:px-9 py-8 sm:py-9 flex flex-col items-center animate-modal-rise"
          style={{
            background: isSepia
              ? 'linear-gradient(155deg, rgba(58, 36, 14, 0.72), rgba(28, 17, 6, 0.84))'
              : 'linear-gradient(145deg, rgba(16, 56, 53, 0.56), rgba(6, 26, 24, 0.72))',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            border: isSepia
              ? '1px solid rgba(217, 158, 50, 0.36)'
              : '1px solid rgba(167, 243, 208, 0.16)',
            boxShadow: isSepia
              ? '0 22px 50px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(253, 230, 138, 0.15)'
              : '0 24px 56px rgba(0, 0, 0, 0.46), 0 0 36px rgba(45, 212, 191, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
          }}
        >
          {/* Glass Neu Medallion preserving exact BrandLogo */}
          <div className="relative flex items-center justify-center w-[80px] h-[80px] sm:w-[88px] sm:h-[88px] mb-5">
            <div
              className="w-full h-full rounded-[24px] flex items-center justify-center"
              style={{
                background: isSepia
                  ? 'linear-gradient(145deg, rgba(217, 158, 50, 0.22), rgba(34, 21, 8, 0.82))'
                  : 'linear-gradient(145deg, rgba(45, 212, 191, 0.2), rgba(6, 31, 29, 0.82))',
                border: isSepia
                  ? '1.5px solid rgba(243, 208, 130, 0.5)'
                  : '1.5px solid rgba(94, 234, 212, 0.38)',
                boxShadow: isSepia
                  ? '0 10px 26px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.18)'
                  : '0 10px 26px rgba(0, 0, 0, 0.38), 0 0 24px rgba(45, 212, 191, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
              }}
            >
              <BrandLogo variant="mark" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-md" />
            </div>
          </div>

          <p
            dir="rtl"
            className={`font-arabic text-[21px] sm:text-[24px] leading-[1.8] mb-2 ${
              isSepia ? 'text-[#f3d082]' : 'text-teal-200'
            }`}
          >
            {mem.arabicFull}
          </p>

          <p
            className={`text-[10.5px] font-extrabold uppercase tracking-[0.2em] mb-3 ${
              isSepia ? 'text-[#f3d082]/90' : 'text-amber-300/95'
            }`}
          >
            {mem.badge}
          </p>

          <p
            className={`font-amiri text-[17px] sm:text-[19px] leading-tight ${
              isSepia ? 'text-[#e2c275]' : 'text-teal-200/90'
            }`}
          >
            {mem.heading}
          </p>
          <h1
            className="text-[24px] sm:text-[29px] font-bold text-white tracking-tight whitespace-nowrap mt-0.5 mb-5"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              textShadow: isSepia
                ? '0 2px 14px rgba(217, 158, 50, 0.3)'
                : '0 2px 18px rgba(45, 212, 191, 0.28)',
            }}
          >
            {mem.name}
          </h1>

          {/* Symmetrical Birth & Passing Grid */}
          <div
            className="w-full max-w-[390px] grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5"
            style={{
              border: isSepia
                ? '1px solid rgba(217, 158, 50, 0.36)'
                : '1px solid rgba(167, 243, 208, 0.14)',
              background: isSepia ? 'rgba(28, 17, 6, 0.5)' : 'rgba(4, 20, 19, 0.56)',
              boxShadow:
                'inset 2px 2px 6px rgba(0, 0, 0, 0.35), inset -1px -1px 4px rgba(153, 246, 228, 0.06)',
            }}
          >
            <div className="px-3 py-3 text-center">
              <span
                className={`block text-[9.5px] font-extrabold uppercase tracking-[0.16em] mb-1 ${
                  isSepia ? 'text-[#f3d082]' : 'text-teal-300'
                }`}
              >
                Lahir
              </span>
              {birthInfo.place && (
                <span className="block text-[12px] font-semibold text-emerald-100/75 leading-tight">
                  {birthInfo.place}
                </span>
              )}
              <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                {birthInfo.date}
              </span>
            </div>
            <div
              className="px-3 py-3 text-center"
              style={{
                borderLeft: isSepia
                  ? '1px solid rgba(217, 158, 50, 0.28)'
                  : '1px solid rgba(167, 243, 208, 0.12)',
              }}
            >
              <span
                className={`block text-[9.5px] font-extrabold uppercase tracking-[0.16em] mb-1 ${
                  isSepia ? 'text-[#f3d082]' : 'text-amber-300'
                }`}
              >
                Wafat
              </span>
              {deathInfo.place && (
                <span className="block text-[12px] font-semibold text-emerald-100/75 leading-tight">
                  {deathInfo.place}
                </span>
              )}
              <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                {deathInfo.date}
              </span>
            </div>
          </div>

          {/* Automatic Hari Mengenang Counter */}
          {!memorial.isUpcoming && (
            <div
              className="w-full max-w-[390px] py-2.5 px-4 mb-4 rounded-xl"
              style={{
                borderTop: isSepia
                  ? '1px solid rgba(217, 158, 50, 0.28)'
                  : '1px solid rgba(94, 234, 212, 0.22)',
                borderBottom: isSepia
                  ? '1px solid rgba(217, 158, 50, 0.28)'
                  : '1px solid rgba(94, 234, 212, 0.22)',
              }}
            >
              <p
                className={`text-[14px] font-extrabold tracking-wide tabular-nums ${
                  isSepia ? 'text-[#f3d082]' : 'text-amber-300'
                }`}
              >
                {memorial.milestone
                  ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                  : `Mengenang Hari ke-${memorial.dayCount}`}
              </p>
              <p className="text-[11.5px] font-medium text-emerald-100/75 mt-0.5 tabular-nums">
                {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
              </p>
            </div>
          )}

          <p className="text-[12.5px] sm:text-[13px] leading-[1.7] text-emerald-50/85 italic max-w-[395px] mb-5">
            &ldquo;{mem.prayer}&rdquo;
          </p>

          <p className="font-amiri text-[14px] font-bold uppercase tracking-[0.16em] text-teal-300 mb-2.5">
            Lentera<span className="text-amber-300">Ayat</span> · Dashboard Belajar
          </p>

          {/* Glass Neu Loader Progress Bar */}
          <div
            className="w-[264px] max-w-[90%] h-[10px] rounded-full overflow-hidden mb-2 p-[1.5px]"
            style={{
              background: 'rgba(4, 20, 19, 0.65)',
              border: isSepia
                ? '1px solid rgba(217, 158, 50, 0.45)'
                : '1px solid rgba(94, 234, 212, 0.28)',
              boxShadow: 'inset 2px 2px 5px rgba(0, 0, 0, 0.45)',
            }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-linear"
              style={{
                width: `${Math.min(100, Math.max(0, pct))}%`,
                background: progressGrad,
                boxShadow: isSepia
                  ? '0 0 12px rgba(243, 208, 130, 0.45)'
                  : '0 0 12px rgba(94, 234, 212, 0.55)',
              }}
            />
          </div>
          <p
            className={`text-[11.5px] font-semibold mb-5 tabular-nums ${
              ready ? 'text-teal-200' : 'text-emerald-100/75'
            }`}
          >
            {statusText}
          </p>

          {/* "Buka LenteraAyat" button with BrandLogo */}
          <button
            type="button"
            disabled={!ready}
            onClick={onEnter}
            className={`inline-flex items-center justify-center gap-2.5 rounded-full px-7 py-3 text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-all duration-300 ${
              ready
                ? 'btn-gold-neu text-[#1f1606] cursor-pointer active:scale-[0.97]'
                : 'text-emerald-100/50 cursor-not-allowed opacity-85'
            }`}
            style={
              ready
                ? undefined
                : {
                    background: 'rgba(4, 20, 19, 0.65)',
                    border: '1px solid rgba(94, 234, 212, 0.2)',
                    boxShadow: 'inset 2px 2px 6px rgba(0, 0, 0, 0.35)',
                  }
            }
          >
            <BrandLogo variant="mark" className="w-6 h-6 shrink-0" />
            <span>Buka LenteraAyat</span>
          </button>

          <p
            className={`mt-4 text-[11px] font-semibold ${
              isSepia ? 'text-[#f3d082]/80' : 'text-amber-200/80'
            }`}
          >
            {mem.fatihah}
          </p>
        </div>
      </div>
    </div>
  );
}
