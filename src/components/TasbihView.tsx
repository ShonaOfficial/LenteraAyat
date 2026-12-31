import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TASBIH_TARGETS } from '../data/constants';
import type { DzikirItem, TasbihState, ThemeMode } from '../types';
import { getTodayDzikirCount, playTapTone, triggerHaptic } from '../utils/helpers';

interface TasbihViewProps {
  items: DzikirItem[];
  tasbih: TasbihState;
  themeMode: ThemeMode;
  active: boolean;
  onSelectPreset: (id: string) => void;
  onChangeTarget: (target: number) => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onResetCurrent: () => void;
  onToggleSound: () => void;
  onToggleVibe: () => void;
  onToast: (msg: string) => void;
}

const CYCLE_LEN = 34; // 0 = Imamah divider, 1..33 = beads

function getArcColors(theme: ThemeMode) {
  if (theme === 'theme-night') {
    return {
      cord: 'rgba(148, 163, 184, 0.3)',
      lensFill: 'rgba(56, 189, 248, 0.14)',
      lensRing: '#38bdf8',
      bead: '#0ea5e9',
      beadHi: '#bae6fd',
      beadDeep: '#0369a1',
      fasilah: '#2dd4bf',
      fasilahHi: '#ccfbf1',
      imamah: '#fbbf24',
      imamahHi: '#fef3c7',
    };
  }
  if (theme === 'theme-sepia') {
    return {
      cord: 'rgba(146, 105, 40, 0.34)',
      lensFill: 'rgba(180, 83, 9, 0.11)',
      lensRing: '#b45309',
      bead: '#b45309',
      beadHi: '#fde68a',
      beadDeep: '#78350f',
      fasilah: '#0f766e',
      fasilahHi: '#99f6e4',
      imamah: '#a16207',
      imamahHi: '#fef3c7',
    };
  }
  return {
    cord: 'rgba(2, 132, 199, 0.25)',
    lensFill: 'rgba(2, 132, 199, 0.11)',
    lensRing: '#0284c7',
    bead: '#0284c7',
    beadHi: '#bae6fd',
    beadDeep: '#0369a1',
    fasilah: '#0d9488',
    fasilahHi: '#99f6e4',
    imamah: '#d97706',
    imamahHi: '#fef3c7',
  };
}

export function TasbihView({
  items,
  tasbih,
  themeMode,
  active,
  onSelectPreset,
  onChangeTarget,
  onIncrement,
  onDecrement,
  onResetCurrent,
  onToggleSound,
  onToggleVibe,
  onToast,
}: TasbihViewProps) {
  const [expanded, setExpanded] = useState(false);
  const [bumpDir, setBumpDir] = useState<'up' | 'down' | null>(null);
  const [rippleKey, setRippleKey] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const visualPosRef = useRef<number>(tasbih.count);
  const targetPosRef = useRef<number>(tasbih.count);
  const animRafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    lastX: number;
    accumPx: number;
    moved: boolean;
  }>({ active: false, pointerId: -1, startX: 0, lastX: 0, accumPx: 0, moved: false });
  const resetTimerRef = useRef<number | null>(null);

  const activeItem =
    items.find((i) => i.id === tasbih.presetId) || items[0];

  // Draw C-Arc 33-bead + Imamah tassel divider
  const drawArc = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    if (w <= 0 || h <= 0) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pal = getArcColors(themeMode);
    const cx = w * 0.5;
    const radius = Math.min(w * 0.62, 260);
    const cy = radius + 36;

    // Cord line
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI * 0.84, -Math.PI * 0.16, false);
    ctx.strokeStyle = pal.cord;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Subtle caliper ticks
    for (let t = -6; t <= 6; t++) {
      const tickAngle = -Math.PI * 0.5 + t * 0.115;
      const rIn = radius - 22;
      const rOut = radius - (t === 0 ? 31 : 26);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(tickAngle) * rIn, cy + Math.sin(tickAngle) * rIn);
      ctx.lineTo(cx + Math.cos(tickAngle) * rOut, cy + Math.sin(tickAngle) * rOut);
      ctx.strokeStyle = t === 0 ? pal.lensRing : pal.cord;
      ctx.lineWidth = t === 0 ? 2.5 : 1.5;
      ctx.stroke();
    }

    // Focus lens ring at peak
    ctx.beginPath();
    ctx.arc(cx, cy - radius, 22, 0, Math.PI * 2);
    ctx.fillStyle = pal.lensFill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = pal.lensRing;
    ctx.stroke();

    const stepRad = 0.168;
    const visibleRange = 7;
    const visualPos = visualPosRef.current;
    const baseIdx = Math.round(visualPos);
    const frac = visualPos - baseIdx;

    for (let offset = -visibleRange; offset <= visibleRange; offset++) {
      const virtualPos = baseIdx + offset;
      const rel = offset - frac;
      const angle = -Math.PI * 0.5 + rel * stepRad;
      if (angle < -Math.PI * 0.86 || angle > -Math.PI * 0.14) continue;

      const bx = cx + Math.cos(angle) * radius;
      const by = cy + Math.sin(angle) * radius;
      const distFromCenter = Math.abs(rel);
      const scale = Math.max(0.58, 1.16 - distFromCenter * 0.11);

      const slotIndex = ((virtualPos % CYCLE_LEN) + CYCLE_LEN) % CYCLE_LEN;
      const isImamah = slotIndex === 0;
      const isFasilah = slotIndex === 11 || slotIndex === 22;
      const br = (isImamah ? 15.5 : isFasilah ? 14 : 12.5) * scale;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(angle + Math.PI * 0.5);
      ctx.shadowColor = 'rgba(2, 132, 199, 0.22)';
      ctx.shadowBlur = distFromCenter < 0.5 ? 12 : 5;
      ctx.shadowOffsetY = 3;

      if (isImamah) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = pal.imamah;
        ctx.lineWidth = 3 * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -br * 1.5);
        ctx.lineTo(0, br * 1.7);
        ctx.stroke();

        // Tassel fringe
        ctx.strokeStyle = pal.imamahHi;
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.moveTo(0, br * 1.32);
        ctx.lineTo(-4.5 * scale, br * 1.92);
        ctx.moveTo(0, br * 1.32);
        ctx.lineTo(0, br * 2.02);
        ctx.moveTo(0, br * 1.32);
        ctx.lineTo(4.5 * scale, br * 1.92);
        ctx.stroke();
        ctx.restore();

        const gradIm = ctx.createRadialGradient(-br * 0.3, -br * 0.3, 2, 0, 0, br * 1.3);
        gradIm.addColorStop(0, pal.imamahHi);
        gradIm.addColorStop(0.55, pal.imamah);
        gradIm.addColorStop(1, '#92400e');
        ctx.beginPath();
        ctx.ellipse(0, 0, br * 0.78, br * 1.18, 0, 0, Math.PI * 2);
        ctx.fillStyle = gradIm;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      } else if (isFasilah) {
        const gradFs = ctx.createRadialGradient(-br * 0.25, -br * 0.25, 2, 0, 0, br * 1.2);
        gradFs.addColorStop(0, pal.fasilahHi);
        gradFs.addColorStop(0.6, pal.fasilah);
        gradFs.addColorStop(1, '#115e59');
        ctx.beginPath();
        ctx.moveTo(0, -br * 1.15);
        ctx.lineTo(br * 0.95, 0);
        ctx.lineTo(0, br * 1.15);
        ctx.lineTo(-br * 0.95, 0);
        ctx.closePath();
        ctx.fillStyle = gradFs;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.stroke();
      } else {
        const gradBd = ctx.createRadialGradient(-br * 0.32, -br * 0.32, 1.5, 0, 0, br * 1.15);
        gradBd.addColorStop(0, pal.beadHi);
        gradBd.addColorStop(0.52, pal.bead);
        gradBd.addColorStop(1, pal.beadDeep);
        ctx.beginPath();
        ctx.arc(0, 0, br, 0, Math.PI * 2);
        ctx.fillStyle = gradBd;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.stroke();
      }

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      // Subtle bead number near center
      if (distFromCenter < 2.2) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(9.5 * scale)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isImamah ? '•' : String(slotIndex), 0, 0.5);
      }

      ctx.restore();
    }

    ctx.restore();
  }, [themeMode]);

  const animateToTarget = useCallback(() => {
    const diff = targetPosRef.current - visualPosRef.current;
    if (Math.abs(diff) < 0.01) {
      visualPosRef.current = targetPosRef.current;
      drawArc();
      animRafRef.current = null;
      return;
    }
    visualPosRef.current += diff * 0.24;
    drawArc();
    animRafRef.current = requestAnimationFrame(animateToTarget);
  }, [drawArc]);

  const triggerSpring = useCallback(() => {
    if (animRafRef.current === null) {
      animRafRef.current = requestAnimationFrame(animateToTarget);
    }
  }, [animateToTarget]);

  // Keep canvas sized crisply
  useEffect(() => {
    if (!active) return;
    const resize = () => {
      const canvas = canvasRef.current;
      const arena = arenaRef.current;
      if (!canvas || !arena) return;
      const rect = arena.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      drawArc();
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [active, drawArc]);

  // Sync visual position when count changes
  useEffect(() => {
    // Advance smoothly along bead cycle
    targetPosRef.current = tasbih.count;
    triggerSpring();
  }, [tasbih.count, triggerSpring]);

  // Redraw when theme changes
  useEffect(() => {
    drawArc();
  }, [themeMode, drawArc]);

  const handleStep = useCallback(
    (dir: 1 | -1) => {
      if (dir === 1) {
        onIncrement();
        setRippleKey((k) => k + 1);
        setBumpDir('up');
        const nextCount = tasbih.count + 1;
        const beadMod = nextCount % 33;
        const hitTarget = tasbih.target > 0 && nextCount === tasbih.target;
        const hitFasilah = beadMod === 11 || beadMod === 22 || beadMod === 0;
        if (tasbih.sound) {
          playTapTone(hitTarget ? 'target' : hitFasilah ? 'fasilah' : 'normal');
        }
        if (tasbih.vibe) {
          triggerHaptic(hitTarget ? [30, 50, 30] : hitFasilah ? 28 : 14);
        }
        if (hitTarget) {
          onToast(`MasyaAllah, target ${tasbih.target} tercapai`);
        }
      } else {
        if (tasbih.count <= 0) return;
        onDecrement();
        setBumpDir('down');
        if (tasbih.sound) playTapTone('minus');
        if (tasbih.vibe) triggerHaptic(10);
      }
      window.setTimeout(() => setBumpDir(null), 150);
    },
    [onIncrement, onDecrement, tasbih.count, tasbih.target, tasbih.sound, tasbih.vibe, onToast]
  );

  // Keyboard support when tab is active
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' || e.key === '+' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleStep(1);
      } else if (e.key === '-' || e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault();
        handleStep(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, handleStep]);

  // Pointer drag & tap handlers on C-Arc canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      accumPx: 0,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.lastX;
    d.lastX = e.clientX;
    d.accumPx += dx;
    if (Math.abs(e.clientX - d.startX) > 6) d.moved = true;

    const STEP_PX = 34;
    if (d.accumPx <= -STEP_PX) {
      d.accumPx += STEP_PX;
      handleStep(1);
    } else if (d.accumPx >= STEP_PX) {
      d.accumPx -= STEP_PX;
      handleStep(-1);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved && arenaRef.current) {
      const rect = arenaRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.32) {
        handleStep(-1);
      } else {
        handleStep(1);
      }
    }
  };

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    setConfirmReset(false);
    onResetCurrent();
    if (tasbih.sound) playTapTone('minus');
    onToast('Hitungan dzikir direset');
  };

  const cycleCount = Math.floor(tasbih.count / 33);
  const progressPct =
    tasbih.target > 0 ? Math.min(100, (tasbih.count / tasbih.target) * 100) : 0;

  return (
    <div className="h-full overflow-y-auto flex flex-col">
      <div className="w-full max-w-[680px] mx-auto flex-1 flex flex-col justify-between gap-3 px-4 py-4 select-none">
        {/* Dynamic Island Preset Selector */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] backdrop-blur-xl px-4 py-2.5 shadow-sm">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-3 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[var(--ink)] truncate">
                {activeItem?.title || 'Pilih Dzikir'}
              </p>
              <p className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums leading-snug">
                Target {tasbih.target} · Dzikir Hari Ini:{' '}
                <strong className="text-[var(--primary-ink)]">
                  {getTodayDzikirCount(tasbih).toLocaleString('id-ID')}
                </strong>{' '}
                · Total Dzikir:{' '}
                <strong className="text-[var(--ink)]">
                  {tasbih.lifetimeTotal.toLocaleString('id-ID')}
                </strong>
                <span className="block text-[10px] font-normal opacity-80">
                  Dzikir hari ini reset otomatis setiap jam 00.00
                </span>
              </p>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-[var(--ink-muted)] shrink-0 transition-transform duration-200 ${
                expanded ? 'rotate-180 text-[var(--primary)]' : ''
              }`}
            />
          </button>

          {expanded && (
            <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <select
                value={tasbih.presetId}
                onChange={(e) => {
                  onSelectPreset(e.target.value);
                  setExpanded(false);
                }}
                aria-label="Pilih bacaan dzikir"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[12.5px] font-bold text-[var(--ink)] outline-none cursor-pointer"
              >
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({item.target}x)
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[var(--ink-muted)] mr-1">
                  Target:
                </span>
                {TASBIH_TARGETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeTarget(t)}
                    className={`flex-1 min-w-[48px] rounded-xl py-1.5 text-[11.5px] font-bold border cursor-pointer tabular-nums transition-colors ${
                      tasbih.target === t
                        ? 'bg-[var(--primary)] text-white border-transparent'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Dzikir Reading Card */}
        <div
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] backdrop-blur-xl px-5 py-4 text-center"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <p className="font-arabic text-[26px] sm:text-[30px] leading-[1.9] text-[var(--arab-ink)] mb-1" dir="rtl">
            {activeItem?.arab || activeItem?.latin || activeItem?.title}
          </p>
          {activeItem?.latin && (
            <p className="text-[12.5px] font-bold text-[var(--primary-ink)]">
              {activeItem.latin}
            </p>
          )}
          {activeItem?.arti && (
            <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed mt-1 line-clamp-2 max-w-[520px] mx-auto">
              &ldquo;{activeItem.arti}&rdquo;
            </p>
          )}
        </div>

        {/* Interactive C-Arc 33-Bead Canvas Slider */}
        <div
          ref={arenaRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative flex-1 min-h-[210px] max-h-[280px] rounded-3xl flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing overflow-hidden border border-[var(--border-subtle)]"
          style={{
            background:
              'radial-gradient(ellipse at 50% 65%, var(--primary-soft) 0%, var(--surface) 75%)',
          }}
        >
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full block pointer-events-none"
          />

          <div className="relative z-10 flex flex-col items-center mt-10 pointer-events-none">
            <span
              className={`text-[60px] sm:text-[68px] font-extrabold leading-none tracking-tight text-[var(--ink)] tabular-nums transition-transform duration-150 ${
                bumpDir === 'up'
                  ? 'scale-110'
                  : bumpDir === 'down'
                    ? 'scale-92'
                    : 'scale-100'
              }`}
            >
              {tasbih.count}
            </span>
            <p className="mt-2 text-[12px] font-bold text-[var(--primary-ink)] tabular-nums">
              {tasbih.count}/{tasbih.target} · Putaran {cycleCount}
            </p>
            <div className="mt-1.5 w-36 h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--primary)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="absolute bottom-2.5 inset-x-4 flex items-center justify-between text-[10.5px] font-semibold text-[var(--ink-muted)] pointer-events-none">
            <span>Geser kanan / ketuk kiri: −1</span>
            <span>Geser kiri / ketuk: +1</span>
          </div>
        </div>

        {/* Tactile Bottom Controls */}
        <div className="space-y-2.5 shrink-0">
          <div className="grid grid-cols-[76px_1fr] gap-2.5">
            <button
              type="button"
              disabled={tasbih.count <= 0}
              onClick={() => handleStep(-1)}
              className="min-h-[60px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] flex flex-col items-center justify-center font-extrabold text-[18px] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 transition-transform"
              aria-label="Kurangi hitungan"
            >
              −1
              <span className="text-[10px] font-semibold text-[var(--ink-muted)]">
                Koreksi
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleStep(1)}
              className="relative overflow-hidden min-h-[60px] rounded-2xl text-white font-extrabold text-[15px] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
              style={{
                background:
                  themeMode === 'theme-sepia'
                    ? 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #92400e 100%)'
                    : 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #0369a1 100%)',
                boxShadow: '0 10px 24px rgba(2, 132, 199, 0.28)',
              }}
            >
              <span
                key={rippleKey}
                className="pointer-events-none absolute w-24 h-24 rounded-full bg-white/35 animate-ripple"
                style={{ display: rippleKey > 0 ? 'block' : 'none' }}
              />
              <span className="relative z-10">Ketuk Dzikir (+1)</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11.5px] font-bold border cursor-pointer transition-colors ${
                tasbih.sound
                  ? 'bg-[var(--primary-soft)] border-[var(--border-strong)] text-[var(--primary-ink)]'
                  : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
              }`}
            >
              {tasbih.sound ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              Suara
            </button>
            <button
              type="button"
              onClick={onToggleVibe}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11.5px] font-bold border cursor-pointer transition-colors ${
                tasbih.vibe
                  ? 'bg-[var(--primary-soft)] border-[var(--border-strong)] text-[var(--primary-ink)]'
                  : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Getar
            </button>
            <button
              type="button"
              onClick={handleResetClick}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11.5px] font-bold border cursor-pointer transition-colors ${
                confirmReset
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-rose-600'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {confirmReset ? 'Yakin Reset?' : 'Reset'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
