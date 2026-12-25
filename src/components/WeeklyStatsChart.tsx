import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type { MurottalStats, TasbihState, ThemeMode } from '../types';
import { formatDurationCompact, formatDurationLong, getTodayDateKey } from '../utils/helpers';

interface WeeklyStatsChartProps {
  murottalStats: MurottalStats;
  tasbih: TasbihState;
  themeMode: ThemeMode;
}

type ChartMode = 'combined' | 'murottal' | 'dzikir';

interface DayPoint {
  dateKey: string;
  label: string;
  fullDate: string;
  murottalSec: number;
  murottalMin: number;
  dzikir: number;
}

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function buildWeeklySeries(
  murottalStats: MurottalStats,
  tasbih: TasbihState
): DayPoint[] {
  const todayKey = getTodayDateKey();
  const todayCountsSum =
    tasbih.lastResetDate === todayKey && tasbih.countsMap
      ? Object.values(tasbih.countsMap).reduce((sum, v) => sum + (Number(v) || 0), 0)
      : 0;
  const dailyCounts = tasbih.dailyCounts || {};

  const out: DayPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = getTodayDateKey(d);
    const sec = Math.max(0, Number(murottalStats.dailySec?.[key] || 0));
    const recordedDzikir = Math.max(0, Number(dailyCounts[key] || 0));
    const dzikirVal =
      key === todayKey ? Math.max(recordedDzikir, todayCountsSum) : recordedDzikir;

    const dayName = SHORT_DAYS[d.getDay()];
    const fullDate = d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });

    out.push({
      dateKey: key,
      label: i === 0 ? 'Hari ini' : dayName,
      fullDate,
      murottalSec: sec,
      murottalMin: Math.round((sec / 60) * 10) / 10,
      dzikir: dzikirVal,
    });
  }
  return out;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DayPoint }>;
  mode: ChartMode;
}

function WeeklyTooltip({ active, payload, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div
      className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] px-3.5 py-2.5 text-xs shadow-xl"
      style={{ backdropFilter: 'blur(12px)' }}
    >
      <p className="font-bold text-[var(--ink)] mb-1.5">{pt.fullDate}</p>
      <div className="space-y-1">
        {(mode === 'combined' || mode === 'murottal') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
              <span className="w-2 h-2 rounded-full bg-teal-400" />
              Murottal
            </span>
            <span className="font-bold text-[var(--ink)] tabular-nums">
              {pt.murottalSec > 0 ? formatDurationLong(pt.murottalSec) : '0 dtk'}
            </span>
          </div>
        )}
        {(mode === 'combined' || mode === 'dzikir') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Dzikir
            </span>
            <span className="font-bold text-[var(--ink)] tabular-nums">
              {pt.dzikir.toLocaleString('id-ID')} kali
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function WeeklyStatsChart({
  murottalStats,
  tasbih,
  themeMode,
}: WeeklyStatsChartProps) {
  const [mode, setMode] = useState<ChartMode>('combined');

  const data = useMemo(
    () => buildWeeklySeries(murottalStats, tasbih),
    [murottalStats, tasbih]
  );

  const summary = useMemo(() => {
    const totalSec = data.reduce((s, d) => s + d.murottalSec, 0);
    const totalDzikir = data.reduce((s, d) => s + d.dzikir, 0);
    return {
      totalSec,
      avgSec: Math.round(totalSec / 7),
      totalDzikir,
      avgDzikir: Math.round(totalDzikir / 7),
      hasData: totalSec > 0 || totalDzikir > 0,
    };
  }, [data]);

  const isSepia = themeMode === 'theme-sepia';
  const isLiquidLight =
    themeMode === 'theme-liquid' ||
    themeMode === 'theme-blush' ||
    themeMode === 'theme-sage';
  const gridColor = isSepia
    ? 'rgba(146, 105, 40, 0.16)'
    : isLiquidLight
      ? 'rgba(100, 116, 139, 0.16)'
      : 'rgba(167, 243, 208, 0.10)';
  const axisColor = isSepia ? '#786148' : isLiquidLight ? '#64748b' : '#8ab8ad';
  const murottalColor = isSepia
    ? '#0f766e'
    : themeMode === 'theme-liquid'
      ? '#2563eb'
      : themeMode === 'theme-blush'
        ? '#e11d48'
        : themeMode === 'theme-sage'
          ? '#059669'
          : '#2dd4bf';
  const dzikirColor = isSepia ? '#b45309' : isLiquidLight ? '#f59e0b' : '#f5b951';

  return (
    <section
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 space-y-4"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-[var(--ink)] truncate">
              Grafik Mingguan (7 Hari Terakhir)
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              Riwayat durasi murottal dan jumlah dzikir harian Anda
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1 shrink-0">
          {(
            [
              { id: 'combined', label: 'Gabungan' },
              { id: 'murottal', label: 'Murottal' },
              { id: 'dzikir', label: 'Dzikir' },
            ] as Array<{ id: ChartMode; label: string }>
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                  active
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
          <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
            Murottal 7 Hari
          </p>
          <p className="text-[15px] font-extrabold text-[var(--primary-ink)] tabular-nums mt-0.5">
            {formatDurationCompact(summary.totalSec)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
          <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
            Rata-rata / Hari
          </p>
          <p className="text-[15px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
            {formatDurationCompact(summary.avgSec)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
          <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
            Dzikir 7 Hari
          </p>
          <p
            className="text-[15px] font-extrabold tabular-nums mt-0.5"
            style={{ color: dzikirColor }}
          >
            {summary.totalDzikir.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
          <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
            Rata-rata Dzikir
          </p>
          <p className="text-[15px] font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
            {summary.avgDzikir.toLocaleString('id-ID')}
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-[var(--ink-muted)]">
        {(mode === 'combined' || mode === 'murottal') && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{ backgroundColor: murottalColor }}
            />
            Murottal (menit)
          </span>
        )}
        {(mode === 'combined' || mode === 'dzikir') && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: dzikirColor }}
            />
            Dzikir (kali)
          </span>
        )}
      </div>

      {/* Chart Container */}
      <div className="w-full h-[240px] sm:h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          {mode === 'combined' ? (
            <ComposedChart data={data} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="laMurottalBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={murottalColor} stopOpacity={0.95} />
                  <stop offset="100%" stopColor={murottalColor} stopOpacity={0.45} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                unit="m"
                width={42}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                width={38}
              />
              <Tooltip content={<WeeklyTooltip mode="combined" />} />
              <Bar
                yAxisId="left"
                dataKey="murottalMin"
                name="Murottal (menit)"
                fill="url(#laMurottalBar)"
                radius={[8, 8, 2, 2]}
                maxBarSize={34}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="dzikir"
                name="Dzikir (kali)"
                stroke={dzikirColor}
                strokeWidth={2.5}
                dot={{ r: 4, fill: dzikirColor, strokeWidth: 0 }}
                activeDot={{ r: 6, fill: dzikirColor, stroke: '#fff', strokeWidth: 1.5 }}
              />
            </ComposedChart>
          ) : mode === 'murottal' ? (
            <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="laMurottalOnly" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={murottalColor} stopOpacity={0.98} />
                  <stop offset="100%" stopColor={murottalColor} stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                unit="m"
                width={44}
              />
              <Tooltip content={<WeeklyTooltip mode="murottal" />} />
              <Bar
                dataKey="murottalMin"
                name="Murottal (menit)"
                fill="url(#laMurottalOnly)"
                radius={[10, 10, 2, 2]}
                maxBarSize={42}
              />
            </BarChart>
          ) : (
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="laDzikirArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={dzikirColor} stopOpacity={0.42} />
                  <stop offset="100%" stopColor={dzikirColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip content={<WeeklyTooltip mode="dzikir" />} />
              <Area
                type="monotone"
                dataKey="dzikir"
                name="Dzikir (kali)"
                stroke={dzikirColor}
                strokeWidth={2.5}
                fill="url(#laDzikirArea)"
                dot={{ r: 4, fill: dzikirColor, strokeWidth: 0 }}
                activeDot={{ r: 6, fill: dzikirColor, stroke: '#fff', strokeWidth: 1.5 }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {!summary.hasData && (
        <p className="text-center text-[11.5px] text-[var(--ink-muted)] pt-1">
          Belum ada aktivitas murottal atau dzikir tercatat dalam 7 hari terakhir. Mulai putar murottal atau berdzikir untuk melihat perkembangan mingguan Anda.
        </p>
      )}
    </section>
  );
}
