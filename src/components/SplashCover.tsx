import { useEffect, useMemo, useState } from 'react';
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
  memorialConfig,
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

  return (
    <div
      className="fixed inset-0 z-[100] w-full h-[100dvh] overflow-y-auto transition-colors duration-300"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: 'var(--bg-grad)',
      }}
    >
      {/* Subtle Theme-matched ambient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full blur-[95px]"
        style={{ background: 'var(--orb-1)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/4 -right-20 h-96 w-96 rounded-full blur-[110px]"
        style={{ background: 'var(--orb-2)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-24 left-1/3 h-80 w-80 rounded-full blur-[105px]"
        style={{ background: 'var(--orb-3)' }}
      />

      {/* Subtle Frame Border */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-2.5 sm:inset-5 rounded-[24px] sm:rounded-[30px] border border-[var(--border-subtle)]"
      >
        <span className="absolute -top-[1px] -left-[1px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-l-2 rounded-tl-[24px] sm:rounded-tl-[30px] border-[var(--border-strong)]" />
        <span className="absolute -top-[1px] -right-[1px] w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-r-2 rounded-tr-[24px] sm:rounded-tr-[30px] border-[var(--border-strong)]" />
        <span className="absolute -bottom-[1px] -left-[1px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-l-2 rounded-bl-[24px] sm:rounded-bl-[30px] border-[var(--gold-accent)]" />
        <span className="absolute -bottom-[1px] -right-[1px] w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-r-2 rounded-br-[24px] sm:rounded-br-[30px] border-[var(--gold-accent)]" />
      </div>

      {/* Centered Theme-Matched Card */}
      <div className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center justify-center text-center px-5 sm:px-8 py-9">
        <div
          className="w-full max-w-[490px] rounded-[28px] px-6 sm:px-9 py-8 sm:py-9 flex flex-col items-center border border-[var(--border-strong)] bg-[var(--surface-strong)] animate-modal-rise"
          style={{
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {/* Logo Medallion */}
          <div className="relative flex items-center justify-center w-[80px] h-[80px] sm:w-[88px] sm:h-[88px] mb-5">
            <div className="w-full h-full rounded-[25%] overflow-hidden flex items-center justify-center border border-[var(--border-subtle)] bg-[var(--surface)] shadow-md">
              <BrandLogo className="w-full h-full rounded-[24%]" />
            </div>
          </div>

          <p
            dir="rtl"
            className="font-arabic text-[21px] sm:text-[24px] leading-[1.8] mb-2 text-[var(--primary-ink)]"
          >
            {mem.arabicFull}
          </p>

          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.2em] mb-3 text-[var(--gold)]">
            {mem.badge}
          </p>

          <p className="font-amiri text-[17px] sm:text-[19px] leading-tight text-[var(--primary-ink)]">
            {mem.heading}
          </p>
          <h1
            className="text-[24px] sm:text-[29px] font-bold tracking-tight mt-0.5 mb-5 text-[var(--ink)]"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            {mem.name}
          </h1>

          {/* Symmetrical Birth & Passing Grid */}
          <div className="w-full max-w-[390px] grid grid-cols-2 rounded-2xl overflow-hidden mb-3.5 border border-[var(--border-subtle)] bg-[var(--surface)]">
            <div className="px-3 py-3 text-center">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] mb-1 text-[var(--primary-ink)]">
                Lahir
              </span>
              {birthInfo.place && (
                <span className="block text-[12px] font-semibold leading-tight text-[var(--ink-muted)]">
                  {birthInfo.place}
                </span>
              )}
              <span className="block text-[13px] font-bold mt-0.5 tabular-nums text-[var(--ink)]">
                {birthInfo.date}
              </span>
            </div>
            <div className="px-3 py-3 text-center border-l border-[var(--border-subtle)]">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.16em] mb-1 text-[var(--gold)]">
                Wafat
              </span>
              {deathInfo.place && (
                <span className="block text-[12px] font-semibold leading-tight text-[var(--ink-muted)]">
                  {deathInfo.place}
                </span>
              )}
              <span className="block text-[13px] font-bold mt-0.5 tabular-nums text-[var(--ink)]">
                {deathInfo.date}
              </span>
            </div>
          </div>

          {/* Automatic Hari Mengenang Counter */}
          {!memorial.isUpcoming && (
            <div className="w-full max-w-[390px] py-2.5 px-4 mb-4 rounded-xl border-y border-[var(--border-subtle)] bg-[var(--primary-soft)]">
              <p className="text-[14px] font-extrabold tracking-wide tabular-nums text-[var(--primary-ink)]">
                {memorial.milestone
                  ? `${memorial.milestone} · Hari ke-${memorial.dayCount}`
                  : `Mengenang Hari ke-${memorial.dayCount}`}
              </p>
              <p className="text-[11.5px] font-medium mt-0.5 tabular-nums text-[var(--ink-muted)]">
                {memorial.durationLabel} telah berlalu · Usia {memorial.ageYears} tahun
              </p>
            </div>
          )}

          <p className="text-[12.5px] sm:text-[13px] leading-[1.7] italic max-w-[395px] mb-5 text-[var(--arti-ink)]">
            &ldquo;{mem.prayer}&rdquo;
          </p>

          <p className="font-amiri text-[14px] font-bold uppercase tracking-[0.16em] mb-4 text-[var(--ink-muted)]">
            Lentera<span className="text-[var(--primary-ink)]">Ayat</span> · Dashboard Belajar
          </p>

          {/* "Buka LenteraAyat" button — always ready */}
          <button
            type="button"
            onClick={onEnter}
            className="inline-flex items-center justify-center gap-2.5 rounded-full px-7 py-3 text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer active:scale-[0.97]"
            style={{
              background: 'var(--cta-grad)',
              color: 'var(--cta-ink)',
              boxShadow: 'var(--cta-shadow)',
            }}
          >
            <BrandLogo className="w-6 h-6 rounded-[26%] shrink-0 shadow-xs" />
            <span>Buka LenteraAyat</span>
          </button>

          <p className="mt-4 text-[11px] font-semibold text-[var(--primary-ink)]">
            {mem.fatihah}
          </p>
        </div>
      </div>
    </div>
  );
}
