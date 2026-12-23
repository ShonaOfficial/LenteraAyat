import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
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

  useEffect(() => {
    if (!visible) return;
    if (skipAnimation) {
      setPct(100);
      setReady(true);
      return;
    }

    setPct(0);
    setReady(false);
    const startTime = Date.now();
    const durationMs = 4500;
    const maxWaitMs = 7500;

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
  }, [visible, skipAnimation]);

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
    ? 'radial-gradient(circle at 50% 18%, #4d3316 0%, #2b1b0a 58%, #180f05 100%)'
    : 'radial-gradient(circle at 50% 18%, #195947 0%, #124638 42%, #0b3228 76%, #061c16 100%)';
  const medallionInner = isSepia ? 'rgba(34, 21, 8, 0.88)' : 'rgba(11, 50, 40, 0.88)';
  const infoBoxBg = isSepia ? 'rgba(28, 17, 6, 0.55)' : 'rgba(11, 50, 40, 0.55)';
  const progressGrad = 'linear-gradient(90deg, #b57f1f 0%, #d99e32 45%, #f3d082 100%)';

  const statusText = ready
    ? 'LenteraAyat Siap Digunakan (100%)'
    : `Menyiapkan LenteraAyat... (${pct}%)`;

  return (
    <div
      className="fixed inset-0 z-[100] w-full h-[100dvh] overflow-y-auto"
      style={{ background: coverBackground }}
    >
      {/* Full-screen subtle emerald & gold lattice pattern */}
      <div
        aria-hidden="true"
        className="cover-foil-pattern pointer-events-none fixed inset-0 opacity-90"
      />

      {/* Full-screen gilded double border frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-2.5 sm:inset-5 rounded-[22px] sm:rounded-[28px]"
        style={{
          border: '1.5px solid rgba(217, 158, 50, 0.58)',
          boxShadow: 'inset 0 0 36px rgba(217, 158, 50, 0.12)',
        }}
      >
        <div
          className="absolute inset-1.5 rounded-[16px] sm:rounded-[22px]"
          style={{ border: '1px dashed rgba(243, 208, 130, 0.28)' }}
        />
        {/* Corner flourishes */}
        <span className="absolute -top-[1.5px] -left-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-l-2 border-[#f3d082] rounded-tl-[22px] sm:rounded-tl-[28px]" />
        <span className="absolute -top-[1.5px] -right-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-r-2 border-[#f3d082] rounded-tr-[22px] sm:rounded-tr-[28px]" />
        <span className="absolute -bottom-[1.5px] -left-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-l-2 border-[#f3d082] rounded-bl-[22px] sm:rounded-bl-[28px]" />
        <span className="absolute -bottom-[1.5px] -right-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-r-2 border-[#f3d082] rounded-br-[22px] sm:rounded-br-[28px]" />
      </div>

      {/* Centered full-screen content */}
      <div className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center justify-center text-center px-6 sm:px-10 py-10">
        <div className="w-full max-w-[460px] flex flex-col items-center animate-modal-rise">
          {/* Rub el Hizb Gold Medallion */}
          <div className="relative flex items-center justify-center w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] mb-5">
            <svg
              viewBox="0 0 80 80"
              className="absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <rect
                x="14"
                y="14"
                width="52"
                height="52"
                rx="8"
                fill="rgba(217, 158, 50, 0.16)"
                stroke="#d99e32"
                strokeWidth="1.5"
              />
              <rect
                x="14"
                y="14"
                width="52"
                height="52"
                rx="8"
                transform="rotate(45 40 40)"
                fill="rgba(217, 158, 50, 0.16)"
                stroke="#d99e32"
                strokeWidth="1.5"
              />
              <circle
                cx="40"
                cy="40"
                r="20"
                fill={medallionInner}
                stroke="#f3d082"
                strokeWidth="1.1"
              />
            </svg>
            <BrandLogo variant="mark" className="relative z-10 w-9 h-9 sm:w-10 sm:h-10 drop-shadow-md" />
          </div>

          <p
            dir="rtl"
            className="font-arabic text-[21px] sm:text-[25px] leading-[1.8] text-[#f3d082] mb-2"
          >
            {mem.arabicFull}
          </p>

          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.22em] text-[#f3d082]/90 mb-3">
            {mem.badge}
          </p>

          <p className="font-amiri text-[18px] sm:text-[20px] text-[#e2c275] leading-tight">
            {mem.heading}
          </p>
          <h1
            className="text-[24px] sm:text-[30px] font-bold text-[#fdfbf6] tracking-tight whitespace-nowrap mt-0.5 mb-5"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              textShadow: '0 2px 14px rgba(217, 158, 50, 0.3)',
            }}
          >
            {mem.name}
          </h1>

          {/* Symmetrical Birth & Passing Grid */}
          <div
            className="w-full max-w-[380px] grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5"
            style={{
              border: '1px solid rgba(217, 158, 50, 0.42)',
              background: infoBoxBg,
            }}
          >
            <div className="px-3 py-3 text-center">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#f3d082] mb-1">
                Lahir
              </span>
              {birthInfo.place && (
                <span className="block text-[12px] font-semibold text-emerald-100/80 leading-tight">
                  {birthInfo.place}
                </span>
              )}
              <span className="block text-[13px] font-bold text-[#fdfbf6] mt-0.5 tabular-nums">
                {birthInfo.date}
              </span>
            </div>
            <div
              className="px-3 py-3 text-center"
              style={{ borderLeft: '1px solid rgba(217, 158, 50, 0.3)' }}
            >
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#f3d082] mb-1">
                Wafat
              </span>
              {deathInfo.place && (
                <span className="block text-[12px] font-semibold text-emerald-100/80 leading-tight">
                  {deathInfo.place}
                </span>
              )}
              <span className="block text-[13px] font-bold text-[#fdfbf6] mt-0.5 tabular-nums">
                {deathInfo.date}
              </span>
            </div>
          </div>

          {/* Automatic Hari Mengenang Counter */}
          {!memorial.isUpcoming && (
            <div
              className="w-full max-w-[380px] py-2.5 px-4 mb-5"
              style={{
                borderTop: '1px solid rgba(217, 158, 50, 0.34)',
                borderBottom: '1px solid rgba(217, 158, 50, 0.34)',
              }}
            >
              <p className="text-[14px] sm:text-[15px] font-extrabold text-[#f3d082] tracking-wide tabular-nums">
                {memorial.milestone
                  ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                  : `Mengenang Hari ke-${memorial.dayCount}`}
              </p>
              <p className="text-[11.5px] font-medium text-emerald-100/80 mt-0.5 tabular-nums">
                {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
              </p>
            </div>
          )}

          <p className="text-[12.5px] sm:text-[13px] leading-[1.7] text-[#f3efe2]/85 italic max-w-[380px] mb-6">
            &ldquo;{mem.prayer}&rdquo;
          </p>

          <p className="font-amiri text-[14.5px] font-bold uppercase tracking-[0.16em] text-[#f3d082] mb-2.5">
            LenteraAyat · Dashboard Belajar
          </p>

          {/* Animated Loading Progress Bar (Matched to Emerald & Gold Theme) */}
          <div className="w-[248px] max-w-[85%] h-[8px] rounded-full bg-black/25 overflow-hidden border border-[#d99e32]/55 mb-2 shadow-inner">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-linear"
              style={{
                width: `${Math.min(100, Math.max(0, pct))}%`,
                background: progressGrad,
              }}
            />
          </div>
          <p className="text-[11.5px] font-semibold text-[#f3d082]/90 mb-5 tabular-nums">
            {statusText}
          </p>

          <button
            type="button"
            disabled={!ready}
            onClick={onEnter}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-all duration-300 ${
              ready
                ? 'btn-gold text-[#0b3228] cursor-pointer active:scale-[0.97]'
                : 'text-emerald-100/50 cursor-not-allowed opacity-85'
            }`}
            style={
              ready
                ? undefined
                : {
                    background: 'rgba(11, 50, 40, 0.72)',
                    border: '1.5px solid rgba(217, 158, 50, 0.28)',
                    boxShadow: 'none',
                  }
            }
          >
            <BookOpen className="w-4 h-4" />
            Buka LenteraAyat
          </button>

          <p className="mt-4 text-[11px] font-semibold text-[#f3d082]/80">
            {mem.fatihah}
          </p>
        </div>
      </div>
    </div>
  );
}
