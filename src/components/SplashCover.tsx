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

interface SplashThemePalette {
  isLight: boolean;
  bg: string;
  orbs: [string, string, string] | null;
  frameBorder: string;
  frameShadow: string;
  cornerTop: string;
  cornerBottom: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  medallionBg: string;
  medallionBorder: string;
  medallionShadow: string;
  arabicCls: string;
  badgeCls: string;
  headingCls: string;
  nameCls: string;
  nameShadow: string;
  gridBg: string;
  gridBorder: string;
  gridShadow: string;
  gridDivider: string;
  labelLeftCls: string;
  labelRightCls: string;
  placeCls: string;
  dateCls: string;
  milestoneBorder: string;
  milestoneTitleCls: string;
  milestoneSubCls: string;
  prayerCls: string;
  brandPrimaryCls: string;
  brandAccentCls: string;
  trackBg: string;
  trackBorder: string;
  trackShadow: string;
  progressGrad: string;
  progressShadow: string;
  statusReadyCls: string;
  statusLoadingCls: string;
  disabledBtnBg: string;
  disabledBtnBorder: string;
  disabledBtnColor: string;
  fatihahCls: string;
}

function getSplashTheme(themeMode: ThemeMode): SplashThemePalette {
  if (themeMode === 'theme-sepia') {
    return {
      isLight: false,
      bg: 'radial-gradient(ellipse at top left, #4d3316 0%, #2b1b0a 56%, #180f05 100%)',
      orbs: null,
      frameBorder: '1px solid rgba(217, 158, 50, 0.45)',
      frameShadow: 'inset 0 0 36px rgba(217, 158, 50, 0.12)',
      cornerTop: 'border-[#f3d082]',
      cornerBottom: 'border-[#f3d082]',
      cardBg: 'linear-gradient(155deg, rgba(58, 36, 14, 0.72), rgba(28, 17, 6, 0.84))',
      cardBorder: '1px solid rgba(217, 158, 50, 0.36)',
      cardShadow: '0 22px 50px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(253, 230, 138, 0.15)',
      medallionBg: 'linear-gradient(145deg, rgba(217, 158, 50, 0.22), rgba(34, 21, 8, 0.82))',
      medallionBorder: '1.5px solid rgba(243, 208, 130, 0.5)',
      medallionShadow: '0 10px 26px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
      arabicCls: 'text-[#f3d082]',
      badgeCls: 'text-[#f3d082]/90',
      headingCls: 'text-[#e2c275]',
      nameCls: 'text-white',
      nameShadow: '0 2px 14px rgba(217, 158, 50, 0.3)',
      gridBg: 'rgba(28, 17, 6, 0.5)',
      gridBorder: '1px solid rgba(217, 158, 50, 0.36)',
      gridShadow: 'inset 2px 2px 6px rgba(0, 0, 0, 0.35)',
      gridDivider: '1px solid rgba(217, 158, 50, 0.28)',
      labelLeftCls: 'text-[#f3d082]',
      labelRightCls: 'text-[#f3d082]',
      placeCls: 'text-amber-100/80',
      dateCls: 'text-white',
      milestoneBorder: '1px solid rgba(217, 158, 50, 0.28)',
      milestoneTitleCls: 'text-[#f3d082]',
      milestoneSubCls: 'text-amber-100/75',
      prayerCls: 'text-amber-50/85',
      brandPrimaryCls: 'text-[#f3d082]',
      brandAccentCls: 'text-amber-200',
      trackBg: 'rgba(28, 17, 6, 0.65)',
      trackBorder: '1px solid rgba(217, 158, 50, 0.45)',
      trackShadow: 'inset 2px 2px 5px rgba(0, 0, 0, 0.45)',
      progressGrad: 'linear-gradient(90deg, #b57f1f 0%, #d99e32 45%, #fde68a 100%)',
      progressShadow: '0 0 12px rgba(243, 208, 130, 0.45)',
      statusReadyCls: 'text-[#f3d082]',
      statusLoadingCls: 'text-amber-100/75',
      disabledBtnBg: 'rgba(28, 17, 6, 0.65)',
      disabledBtnBorder: '1px solid rgba(217, 158, 50, 0.3)',
      disabledBtnColor: 'rgba(253, 230, 138, 0.55)',
      fatihahCls: 'text-[#f3d082]/80',
    };
  }

  if (themeMode === 'theme-liquid' || themeMode === 'theme-blush' || themeMode === 'theme-sage') {
    const isBlush = themeMode === 'theme-blush';
    const isSage = themeMode === 'theme-sage';
    return {
      isLight: true,
      bg: isBlush
        ? 'linear-gradient(135deg, #fff9f5 0%, #fff2f5 48%, #f2f9f7 100%)'
        : isSage
          ? 'linear-gradient(135deg, #f3fbf7 0%, #eaf7f1 50%, #f8faf2 100%)'
          : 'linear-gradient(135deg, #f5f9ff 0%, #eef6ff 45%, #fdf5f9 100%)',
      orbs: isBlush
        ? ['rgba(254, 215, 170, 0.52)', 'rgba(251, 207, 232, 0.52)', 'rgba(167, 243, 208, 0.42)']
        : isSage
          ? ['rgba(167, 243, 208, 0.55)', 'rgba(217, 249, 157, 0.42)', 'rgba(186, 230, 253, 0.42)']
          : ['rgba(147, 197, 253, 0.5)', 'rgba(251, 207, 232, 0.44)', 'rgba(167, 243, 208, 0.38)'],
      frameBorder: isBlush
        ? '1px solid rgba(251, 113, 133, 0.25)'
        : isSage
          ? '1px solid rgba(16, 185, 129, 0.24)'
          : '1px solid rgba(59, 130, 246, 0.22)',
      frameShadow: isBlush
        ? 'inset 0 0 40px rgba(251, 113, 133, 0.08)'
        : isSage
          ? 'inset 0 0 40px rgba(16, 185, 129, 0.08)'
          : 'inset 0 0 40px rgba(59, 130, 246, 0.08)',
      cornerTop: isBlush
        ? 'border-rose-400/70'
        : isSage
          ? 'border-emerald-500/65'
          : 'border-blue-500/65',
      cornerBottom: isBlush
        ? 'border-orange-300/80'
        : isSage
          ? 'border-amber-400/70'
          : 'border-pink-400/70',
      cardBg: 'rgba(255, 255, 255, 0.84)',
      cardBorder: '1px solid rgba(255, 255, 255, 0.94)',
      cardShadow: isBlush
        ? '0 22px 54px -18px rgba(225, 29, 72, 0.18), 0 0 0 1px rgba(244, 210, 200, 0.72), inset 0 1px 0 #ffffff'
        : isSage
          ? '0 22px 54px -18px rgba(5, 150, 105, 0.18), 0 0 0 1px rgba(167, 243, 208, 0.75), inset 0 1px 0 #ffffff'
          : '0 22px 54px -18px rgba(37, 99, 235, 0.18), 0 0 0 1px rgba(191, 219, 254, 0.72), inset 0 1px 0 #ffffff',
      medallionBg: isBlush
        ? 'linear-gradient(145deg, #fff1f2, #ffffff)'
        : isSage
          ? 'linear-gradient(145deg, #ecfdf5, #ffffff)'
          : 'linear-gradient(145deg, #eff6ff, #ffffff)',
      medallionBorder: '1.5px solid #ffffff',
      medallionShadow: isBlush
        ? '0 12px 26px -10px rgba(225, 29, 72, 0.24), 0 0 0 1px rgba(253, 164, 175, 0.55)'
        : isSage
          ? '0 12px 26px -10px rgba(5, 150, 105, 0.24), 0 0 0 1px rgba(110, 231, 183, 0.55)'
          : '0 12px 26px -10px rgba(37, 99, 235, 0.24), 0 0 0 1px rgba(147, 197, 253, 0.55)',
      arabicCls: isBlush ? 'text-rose-700' : isSage ? 'text-emerald-700' : 'text-blue-700',
      badgeCls: 'text-amber-700',
      headingCls: 'text-slate-600',
      nameCls: 'text-slate-900',
      nameShadow: 'none',
      gridBg: isBlush
        ? 'rgba(255, 241, 242, 0.65)'
        : isSage
          ? 'rgba(236, 253, 245, 0.68)'
          : 'rgba(239, 246, 255, 0.68)',
      gridBorder: '1px solid rgba(255, 255, 255, 0.92)',
      gridShadow: '0 4px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
      gridDivider: isBlush
        ? '1px solid rgba(244, 114, 182, 0.22)'
        : isSage
          ? '1px solid rgba(16, 185, 129, 0.2)'
          : '1px solid rgba(96, 165, 250, 0.24)',
      labelLeftCls: isBlush ? 'text-rose-600' : isSage ? 'text-emerald-700' : 'text-blue-600',
      labelRightCls: 'text-amber-700',
      placeCls: 'text-slate-500',
      dateCls: 'text-slate-800',
      milestoneBorder: isBlush
        ? '1px solid rgba(244, 114, 182, 0.22)'
        : isSage
          ? '1px solid rgba(16, 185, 129, 0.22)'
          : '1px solid rgba(59, 130, 246, 0.2)',
      milestoneTitleCls: isBlush ? 'text-rose-700' : isSage ? 'text-emerald-700' : 'text-blue-700',
      milestoneSubCls: 'text-slate-500',
      prayerCls: 'text-slate-600',
      brandPrimaryCls: 'text-slate-700',
      brandAccentCls: isBlush ? 'text-rose-600' : isSage ? 'text-emerald-600' : 'text-blue-600',
      trackBg: 'rgba(148, 163, 184, 0.22)',
      trackBorder: '1px solid rgba(255, 255, 255, 0.95)',
      trackShadow: 'inset 0 1px 3px rgba(15, 23, 42, 0.1)',
      progressGrad: isBlush
        ? 'linear-gradient(90deg, #fb7185 0%, #f97316 100%)'
        : isSage
          ? 'linear-gradient(90deg, #34d399 0%, #10b981 60%, #fbbf24 100%)'
          : 'linear-gradient(90deg, #38bdf8 0%, #3b82f6 60%, #f472b6 100%)',
      progressShadow: isBlush
        ? '0 2px 10px rgba(244, 63, 94, 0.35)'
        : isSage
          ? '0 2px 10px rgba(16, 185, 129, 0.35)'
          : '0 2px 10px rgba(59, 130, 246, 0.35)',
      statusReadyCls: isBlush ? 'text-rose-700' : isSage ? 'text-emerald-700' : 'text-blue-700',
      statusLoadingCls: 'text-slate-500',
      disabledBtnBg: 'rgba(241, 245, 249, 0.92)',
      disabledBtnBorder: '1px solid rgba(203, 213, 225, 0.8)',
      disabledBtnColor: '#94a3b8',
      fatihahCls: 'text-slate-500',
    };
  }

  const isNight = themeMode === 'theme-night';
  return {
    isLight: false,
    bg: isNight
      ? 'radial-gradient(ellipse at top left, #0a3430 0%, #041715 48%, #020908 100%)'
      : 'radial-gradient(ellipse at top left, #0f4b46 0%, #06211f 44%, #03100f 100%)',
    orbs: isNight
      ? ['rgba(20, 184, 166, 0.14)', 'rgba(16, 185, 129, 0.1)', 'rgba(245, 185, 81, 0.09)']
      : ['rgba(45, 212, 191, 0.2)', 'rgba(52, 211, 153, 0.14)', 'rgba(251, 191, 36, 0.12)'],
    frameBorder: '1px solid rgba(167, 243, 208, 0.16)',
    frameShadow: 'inset 0 0 42px rgba(45, 212, 191, 0.08)',
    cornerTop: 'border-teal-300/70',
    cornerBottom: 'border-amber-300/60',
    cardBg: isNight
      ? 'linear-gradient(145deg, rgba(10, 38, 36, 0.66), rgba(3, 18, 17, 0.84))'
      : 'linear-gradient(145deg, rgba(16, 56, 53, 0.56), rgba(6, 26, 24, 0.72))',
    cardBorder: '1px solid rgba(167, 243, 208, 0.16)',
    cardShadow: '0 24px 56px rgba(0, 0, 0, 0.46), 0 0 36px rgba(45, 212, 191, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
    medallionBg: 'linear-gradient(145deg, rgba(45, 212, 191, 0.2), rgba(6, 31, 29, 0.82))',
    medallionBorder: '1.5px solid rgba(94, 234, 212, 0.38)',
    medallionShadow: '0 10px 26px rgba(0, 0, 0, 0.38), 0 0 24px rgba(45, 212, 191, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
    arabicCls: 'text-teal-200',
    badgeCls: 'text-amber-300/95',
    headingCls: 'text-teal-200/90',
    nameCls: 'text-white',
    nameShadow: '0 2px 18px rgba(45, 212, 191, 0.28)',
    gridBg: 'rgba(4, 20, 19, 0.56)',
    gridBorder: '1px solid rgba(167, 243, 208, 0.14)',
    gridShadow: 'inset 2px 2px 6px rgba(0, 0, 0, 0.35), inset -1px -1px 4px rgba(153, 246, 228, 0.06)',
    gridDivider: '1px solid rgba(167, 243, 208, 0.12)',
    labelLeftCls: 'text-teal-300',
    labelRightCls: 'text-amber-300',
    placeCls: 'text-emerald-100/75',
    dateCls: 'text-white',
    milestoneBorder: '1px solid rgba(94, 234, 212, 0.22)',
    milestoneTitleCls: 'text-amber-300',
    milestoneSubCls: 'text-emerald-100/75',
    prayerCls: 'text-emerald-50/85',
    brandPrimaryCls: 'text-teal-300',
    brandAccentCls: 'text-amber-300',
    trackBg: 'rgba(4, 20, 19, 0.65)',
    trackBorder: '1px solid rgba(94, 234, 212, 0.28)',
    trackShadow: 'inset 2px 2px 5px rgba(0, 0, 0, 0.45)',
    progressGrad: 'linear-gradient(90deg, #14b8a6 0%, #5eead4 48%, #f5b951 100%)',
    progressShadow: '0 0 12px rgba(94, 234, 212, 0.55)',
    statusReadyCls: 'text-teal-200',
    statusLoadingCls: 'text-emerald-100/75',
    disabledBtnBg: 'rgba(4, 20, 19, 0.65)',
    disabledBtnBorder: '1px solid rgba(94, 234, 212, 0.2)',
    disabledBtnColor: 'rgba(209, 250, 229, 0.5)',
    fatihahCls: 'text-amber-200/80',
  };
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

  const t = getSplashTheme(themeMode);
  const statusText = ready
    ? 'LenteraAyat Siap Digunakan (100%)'
    : `Menyiapkan LenteraAyat... (${pct}%)`;

  return (
    <div
      className="fixed inset-0 z-[100] w-full h-[100dvh] overflow-y-auto transition-colors duration-300"
      style={{ background: t.bg }}
    >
      {/* Pattern Overlay */}
      <div
        aria-hidden="true"
        className={`cover-foil-pattern pointer-events-none fixed inset-0 ${
          t.isLight ? 'opacity-65' : 'opacity-90'
        }`}
      />

      {/* Ambient Glow Orbs matching active Theme */}
      {t.orbs && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full blur-[95px]"
            style={{ background: t.orbs[0] }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-1/4 -right-20 h-96 w-96 rounded-full blur-[110px]"
            style={{ background: t.orbs[1] }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -bottom-24 left-1/3 h-80 w-80 rounded-full blur-[105px]"
            style={{ background: t.orbs[2] }}
          />
        </>
      )}

      {/* Subtle Glass Frame Border */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-2.5 sm:inset-5 rounded-[24px] sm:rounded-[30px]"
        style={{ border: t.frameBorder, boxShadow: t.frameShadow }}
      >
        <span className={`absolute -top-[1px] -left-[1px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-l-2 rounded-tl-[24px] sm:rounded-tl-[30px] ${t.cornerTop}`} />
        <span className={`absolute -top-[1px] -right-[1px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-r-2 rounded-tr-[24px] sm:rounded-tr-[30px] ${t.cornerTop}`} />
        <span className={`absolute -bottom-[1px] -left-[1px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-l-2 rounded-bl-[24px] sm:rounded-bl-[30px] ${t.cornerBottom}`} />
        <span className={`absolute -bottom-[1px] -right-[1px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-r-2 rounded-br-[24px] sm:rounded-br-[30px] ${t.cornerBottom}`} />
      </div>

      {/* Centered Theme-Matched Glass Card */}
      <div className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center justify-center text-center px-5 sm:px-8 py-9">
        <div
          className="w-full max-w-[490px] rounded-[28px] px-6 sm:px-9 py-8 sm:py-9 flex flex-col items-center animate-modal-rise"
          style={{
            background: t.cardBg,
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            border: t.cardBorder,
            boxShadow: t.cardShadow,
          }}
        >
          {/* Logo Medallion */}
          <div className="relative flex items-center justify-center w-[80px] h-[80px] sm:w-[88px] sm:h-[88px] mb-5">
            <div
              className="w-full h-full rounded-[25%] flex items-center justify-center"
              style={{
                background: t.medallionBg,
                border: t.medallionBorder,
                boxShadow: t.medallionShadow,
              }}
            >
              <BrandLogo variant="mark" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-sm" />
            </div>
          </div>

          <p
            dir="rtl"
            className={`font-arabic text-[21px] sm:text-[24px] leading-[1.8] mb-2 ${t.arabicCls}`}
          >
            {mem.arabicFull}
          </p>

          <p className={`text-[10.5px] font-extrabold uppercase tracking-[0.2em] mb-3 ${t.badgeCls}`}>
            {mem.badge}
          </p>

          <p className={`font-amiri text-[17px] sm:text-[19px] leading-tight ${t.headingCls}`}>
            {mem.heading}
          </p>
          <h1
            className={`text-[24px] sm:text-[29px] font-bold tracking-tight whitespace-nowrap mt-0.5 mb-5 ${t.nameCls}`}
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              textShadow: t.nameShadow,
            }}
          >
            {mem.name}
          </h1>

          {/* Symmetrical Birth & Passing Grid */}
          <div
            className="w-full max-w-[390px] grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5"
            style={{
              border: t.gridBorder,
              background: t.gridBg,
              boxShadow: t.gridShadow,
            }}
          >
            <div className="px-3 py-3 text-center">
              <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.16em] mb-1 ${t.labelLeftCls}`}>
                Lahir
              </span>
              {birthInfo.place && (
                <span className={`block text-[12px] font-semibold leading-tight ${t.placeCls}`}>
                  {birthInfo.place}
                </span>
              )}
              <span className={`block text-[13px] font-bold mt-0.5 tabular-nums ${t.dateCls}`}>
                {birthInfo.date}
              </span>
            </div>
            <div className="px-3 py-3 text-center" style={{ borderLeft: t.gridDivider }}>
              <span className={`block text-[9.5px] font-extrabold uppercase tracking-[0.16em] mb-1 ${t.labelRightCls}`}>
                Wafat
              </span>
              {deathInfo.place && (
                <span className={`block text-[12px] font-semibold leading-tight ${t.placeCls}`}>
                  {deathInfo.place}
                </span>
              )}
              <span className={`block text-[13px] font-bold mt-0.5 tabular-nums ${t.dateCls}`}>
                {deathInfo.date}
              </span>
            </div>
          </div>

          {/* Automatic Hari Mengenang Counter */}
          {!memorial.isUpcoming && (
            <div
              className="w-full max-w-[390px] py-2.5 px-4 mb-4 rounded-xl"
              style={{
                borderTop: t.milestoneBorder,
                borderBottom: t.milestoneBorder,
              }}
            >
              <p className={`text-[14px] font-extrabold tracking-wide tabular-nums ${t.milestoneTitleCls}`}>
                {memorial.milestone
                  ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                  : `Mengenang Hari ke-${memorial.dayCount}`}
              </p>
              <p className={`text-[11.5px] font-medium mt-0.5 tabular-nums ${t.milestoneSubCls}`}>
                {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
              </p>
            </div>
          )}

          <p className={`text-[12.5px] sm:text-[13px] leading-[1.7] italic max-w-[395px] mb-5 ${t.prayerCls}`}>
            &ldquo;{mem.prayer}&rdquo;
          </p>

          <p className={`font-amiri text-[14px] font-bold uppercase tracking-[0.16em] mb-2.5 ${t.brandPrimaryCls}`}>
            Lentera<span className={t.brandAccentCls}>Ayat</span> · Dashboard Belajar
          </p>

          {/* Theme-Matched Loader Progress Bar */}
          <div
            className="w-[264px] max-w-[90%] h-[10px] rounded-full overflow-hidden mb-2 p-[1.5px]"
            style={{
              background: t.trackBg,
              border: t.trackBorder,
              boxShadow: t.trackShadow,
            }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-linear"
              style={{
                width: `${Math.min(100, Math.max(0, pct))}%`,
                background: t.progressGrad,
                boxShadow: t.progressShadow,
              }}
            />
          </div>
          <p
            className={`text-[11.5px] font-semibold mb-5 tabular-nums ${
              ready ? t.statusReadyCls : t.statusLoadingCls
            }`}
          >
            {statusText}
          </p>

          {/* "Buka LenteraAyat" button */}
          <button
            type="button"
            disabled={!ready}
            onClick={onEnter}
            className={`inline-flex items-center justify-center gap-2.5 rounded-full px-7 py-3 text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-all duration-300 ${
              ready ? 'btn-gold-neu cursor-pointer active:scale-[0.97]' : 'cursor-not-allowed opacity-90'
            }`}
            style={
              ready
                ? undefined
                : {
                    background: t.disabledBtnBg,
                    border: t.disabledBtnBorder,
                    color: t.disabledBtnColor,
                  }
            }
          >
            <BrandLogo variant="mark" className="w-6 h-6 shrink-0" />
            <span>Buka LenteraAyat</span>
          </button>

          <p className={`mt-4 text-[11px] font-semibold ${t.fatihahCls}`}>
            {mem.fatihah}
          </p>
        </div>
      </div>
    </div>
  );
}
