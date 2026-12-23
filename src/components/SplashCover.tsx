import { useEffect, useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { MEMORIAL_INFO } from '../data/constants';
import { getMemorialStats } from '../utils/helpers';

interface SplashCoverProps {
  visible: boolean;
  progress: number;
  statusText: string;
  onEnter: () => void;
}

export function SplashCover({
  visible,
  progress,
  statusText,
  onEnter,
}: SplashCoverProps) {
  const [dateTick, setDateTick] = useState(() => new Date().toDateString());

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = new Date().toDateString();
      setDateTick((prev) => (prev === next ? prev : next));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const memorial = useMemo(() => getMemorialStats(new Date()), [dateTick]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 w-full h-[100dvh] overflow-y-auto"
      style={{
        background:
          'radial-gradient(circle at 50% 16%, #133c63 0%, #07192c 56%, #030b14 100%)',
      }}
    >
      {/* Full-screen subtle gold lattice pattern */}
      <div
        aria-hidden="true"
        className="cover-foil-pattern pointer-events-none fixed inset-0 opacity-90"
      />

      {/* Full-screen gilded double border frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-2.5 sm:inset-5 rounded-[22px] sm:rounded-[28px]"
        style={{
          border: '1.5px solid rgba(212, 175, 55, 0.58)',
          boxShadow: 'inset 0 0 36px rgba(212, 175, 55, 0.1)',
        }}
      >
        <div
          className="absolute inset-1.5 rounded-[16px] sm:rounded-[22px]"
          style={{ border: '1px dashed rgba(243, 229, 171, 0.28)' }}
        />
        {/* Corner flourishes */}
        <span className="absolute -top-[1.5px] -left-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-l-2 border-[#f3e5ab] rounded-tl-[22px] sm:rounded-tl-[28px]" />
        <span className="absolute -top-[1.5px] -right-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-r-2 border-[#f3e5ab] rounded-tr-[22px] sm:rounded-tr-[28px]" />
        <span className="absolute -bottom-[1.5px] -left-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-l-2 border-[#f3e5ab] rounded-bl-[22px] sm:rounded-bl-[28px]" />
        <span className="absolute -bottom-[1.5px] -right-[1.5px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-r-2 border-[#f3e5ab] rounded-br-[22px] sm:rounded-br-[28px]" />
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
                fill="rgba(212, 175, 55, 0.14)"
                stroke="#e2c275"
                strokeWidth="1.5"
              />
              <rect
                x="14"
                y="14"
                width="52"
                height="52"
                rx="8"
                transform="rotate(45 40 40)"
                fill="rgba(212, 175, 55, 0.14)"
                stroke="#e2c275"
                strokeWidth="1.5"
              />
              <circle
                cx="40"
                cy="40"
                r="20"
                fill="rgba(6, 24, 43, 0.8)"
                stroke="#f3e5ab"
                strokeWidth="1"
              />
            </svg>
            <span
              className="relative z-10 font-arabic text-[26px] sm:text-[30px] leading-none text-[#fde68a]"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.65)' }}
            >
              اقْرَأْ
            </span>
          </div>

          <p
            dir="rtl"
            className="font-arabic text-[21px] sm:text-[25px] leading-[1.8] text-[#f3e5ab] mb-2"
          >
            {MEMORIAL_INFO.arabicFull}
          </p>

          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.22em] text-[#fde68a]/90 mb-3">
            {MEMORIAL_INFO.badge}
          </p>

          <p className="font-amiri text-[18px] sm:text-[20px] text-[#e2c275] leading-tight">
            Mengenang
          </p>
          <h1
            className="text-[24px] sm:text-[30px] font-bold text-white tracking-tight whitespace-nowrap mt-0.5 mb-5"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              textShadow: '0 2px 14px rgba(212, 175, 55, 0.35)',
            }}
          >
            {MEMORIAL_INFO.name}
          </h1>

          {/* Symmetrical Birth & Passing Grid */}
          <div
            className="w-full max-w-[380px] grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5"
            style={{
              border: '1px solid rgba(212, 175, 55, 0.36)',
              background: 'rgba(4, 15, 28, 0.5)',
            }}
          >
            <div className="px-3 py-3 text-center">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                Lahir
              </span>
              <span className="block text-[12px] font-semibold text-slate-300 leading-tight">
                Sambas
              </span>
              <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                11 April 1965
              </span>
            </div>
            <div
              className="px-3 py-3 text-center"
              style={{ borderLeft: '1px solid rgba(212, 175, 55, 0.28)' }}
            >
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] text-[#e2c275] mb-1">
                Wafat
              </span>
              <span className="block text-[12px] font-semibold text-slate-300 leading-tight">
                Singkawang
              </span>
              <span className="block text-[13px] font-bold text-white mt-0.5 tabular-nums">
                16 Agustus 2026
              </span>
            </div>
          </div>

          {/* Automatic Hari Mengenang Counter */}
          {!memorial.isUpcoming && (
            <div
              className="w-full max-w-[380px] py-2.5 px-4 mb-5"
              style={{
                borderTop: '1px solid rgba(212, 175, 55, 0.3)',
                borderBottom: '1px solid rgba(212, 175, 55, 0.3)',
              }}
            >
              <p className="text-[14px] sm:text-[15px] font-extrabold text-[#fde68a] tracking-wide tabular-nums">
                {memorial.milestone
                  ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                  : `Mengenang Hari ke-${memorial.dayCount}`}
              </p>
              <p className="text-[11.5px] font-medium text-slate-300/90 mt-0.5 tabular-nums">
                {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
              </p>
            </div>
          )}

          <p className="text-[12.5px] sm:text-[13px] leading-[1.7] text-slate-300 italic max-w-[380px] mb-6">
            &ldquo;{MEMORIAL_INFO.prayer}&rdquo;
          </p>

          <p className="font-amiri text-[14.5px] font-bold uppercase tracking-[0.16em] text-[#fde68a] mb-2.5">
            Lentera Ayat · Mushaf Digital
          </p>

          {/* Loading Progress Bar */}
          <div className="w-[240px] max-w-[85%] h-1.5 rounded-full bg-white/10 overflow-hidden border border-[#d4af37]/40 mb-1.5">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(12, progress))}%`,
                background: 'linear-gradient(90deg, #b89128, #fde68a, #38bdf8)',
              }}
            />
          </div>
          <p className="text-[11.5px] font-medium text-[#e2c275]/90 mb-5">
            {statusText}
          </p>

          <button
            type="button"
            onClick={onEnter}
            className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-[14px] font-extrabold text-[#06182b] cursor-pointer whitespace-nowrap shrink-0 transition-transform active:scale-[0.97] hover:brightness-105"
            style={{
              background:
                'linear-gradient(135deg, #facc15 0%, #eab308 50%, #ca8a04 100%)',
              border: '1.5px solid #fef08a',
              boxShadow: '0 10px 28px rgba(250, 204, 21, 0.4)',
            }}
          >
            <BookOpen className="w-4 h-4" />
            Buka Mushaf
          </button>

          <p className="mt-4 text-[11px] font-semibold text-[#e2c275]/80">
            {MEMORIAL_INFO.fatihah}
          </p>
        </div>
      </div>
    </div>
  );
}
