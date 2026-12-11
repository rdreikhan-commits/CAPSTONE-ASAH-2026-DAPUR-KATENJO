import React, { useRef, useState } from 'react';
import { computeAssetDepreciation, formatRupiah } from '../lib/accounting';
import type { FixedAsset, PeriodFilter } from '../types';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function getPeriodLabel(period: PeriodFilter): string {
  const now = new Date();
  const month = MONTH_NAMES[now.getMonth()];
  const year = now.getFullYear();
  if (period === 'today') {
    return `${DAY_NAMES[now.getDay()]}, ${now.getDate()} ${month} ${year}`;
  }
  if (period === 'week') {
    return `Pekan ke-${getIsoWeekNumber(now)} • ${month} ${year}`;
  }
  if (period === 'month') {
    return `${month} ${year}`;
  }
  return `Tahun ${year}`;
}

export interface MonthlyFinanceBar {
  key: string;
  label: string;
  netRevenue: number;
  totalCOGS: number;
  totalOpex: number;
}

const SERIES_META = [
  { id: 'netRevenue' as const, label: 'Omzet Bersih', color: '#0D945B' },
  { id: 'totalCOGS' as const, label: 'HPP Gramasi', color: '#F59E0B' },
  { id: 'totalOpex' as const, label: 'Beban Operasional', color: '#94A3B8' },
];

// Perkiraan ukuran kartu tooltip gabungan (label + 3 baris series), dipakai untuk menjaga tooltip
// tetap di dalam viewport saat posisinya dihitung lewat getBoundingClientRect.
const TOOLTIP_WIDTH = 264;
const TOOLTIP_HEIGHT = 128;

function formatAxisRp(val: number): string {
  if (val >= 1000000) return `${(val / 1000000).toFixed(1).replace('.', ',')} jt`;
  if (val >= 1000) return `${Math.round(val / 1000)} rb`;
  return `${val}`;
}

export function FinanceBarChart({
  netRevenue,
  totalCOGS,
  totalOpex,
  period,
  monthlySeries,
}: {
  netRevenue: number;
  totalCOGS: number;
  totalOpex: number;
  period: PeriodFilter;
  monthlySeries?: MonthlyFinanceBar[];
}) {
  const chartHeightPx = 168;
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [hover, setHover] = useState<{ m: MonthlyFinanceBar; left: number; top: number } | null>(
    null
  );

  const showTooltip = (colIdx: number, m: MonthlyFinanceBar) => {
    const bar = barRefs.current[colIdx];
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const openLeft = window.innerWidth - rect.right < TOOLTIP_WIDTH + 16;
    const left = openLeft ? rect.left - TOOLTIP_WIDTH - 10 : rect.right + 10;
    const topRaw = rect.top - 8;
    const top = Math.min(
      Math.max(topRaw, 16),
      window.innerHeight - TOOLTIP_HEIGHT - 16
    );
    setHover({ m, left, top });
  };

  const legend = (
    <div className="flex flex-wrap items-center gap-4 px-2">
      {SERIES_META.map((s) => (
        <span key={s.id} className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium text-slate-600">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );

  // Rincian per sub-periode nyata (minggu/bulan kalender dari data asli) saat filter aktif
  if (monthlySeries && monthlySeries.length > 0) {
    const maxVal = Math.max(
      100000,
      ...monthlySeries.flatMap((m) => [m.netRevenue, m.totalCOGS, m.totalOpex])
    );
    const ticks = [maxVal, (maxVal * 2) / 3, maxVal / 3, 0];
    // Scroll horizontal hanya diperlukan saat kolom banyak (mis. Tahunan); Mingguan/Bulanan selalu muat tanpa slider.
    const needsHorizontalScroll = monthlySeries.length > 4;
    const tickTop = (fraction: number) => 8 + chartHeightPx * (1 - fraction);

    return (
      <div className="space-y-3">
        {legend}
        <div className="flex gap-2 items-stretch">
          <div
            className="w-9 shrink-0 flex flex-col justify-between text-[10px] text-slate-400 py-1 pr-1 text-right tabular-nums select-none"
            style={{ height: chartHeightPx + 16 }}
          >
            {ticks.map((t) => (
              <span key={t}>{formatAxisRp(t)}</span>
            ))}
          </div>
          <div
            className={`flex-1 grid gap-3 items-end px-2 border-b border-l border-slate-200 relative ${
              needsHorizontalScroll ? 'overflow-x-auto' : 'overflow-visible'
            }`}
            style={{
              height: chartHeightPx + 16,
              gridTemplateColumns: `repeat(${monthlySeries.length}, minmax(64px, 1fr))`,
            }}
          >
            <div
              className="absolute left-0 right-0 border-t border-dashed border-slate-200"
              style={{ top: tickTop(2 / 3) }}
            />
            <div
              className="absolute left-0 right-0 border-t border-dashed border-slate-200"
              style={{ top: tickTop(1 / 3) }}
            />
            {monthlySeries.map((m, colIdx) => {
              const netH = Math.max(3, Math.round((m.netRevenue / maxVal) * chartHeightPx));
              return (
                <div
                  key={m.key}
                  className="group relative flex flex-col items-center gap-1.5 h-full justify-end z-10"
                  onMouseEnter={() => showTooltip(colIdx, m)}
                  onMouseLeave={() => setHover(null)}
                >
                  <div className="flex items-end gap-1 h-full">
                    {SERIES_META.map((s, idx) => {
                      const value = m[s.id];
                      const barH = Math.max(3, Math.round((value / maxVal) * chartHeightPx));
                      return (
                        <div key={s.id} className="relative h-full flex items-end">
                          {idx === 0 && (
                            <span
                              className="absolute left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 opacity-0 scale-50 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 shadow z-20"
                              style={{ bottom: netH - 5, borderColor: s.color }}
                            />
                          )}
                          <div
                            ref={
                              idx === 0
                                ? (el) => {
                                    barRefs.current[colIdx] = el;
                                  }
                                : undefined
                            }
                            className="w-3.5 sm:w-5 rounded-t-sm transition-all duration-300"
                            style={{ height: `${barH}px`, backgroundColor: s.color }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {hover && (
          <div
            className="fixed z-50 pointer-events-none whitespace-nowrap"
            style={{ left: hover.left, top: hover.top, width: TOOLTIP_WIDTH }}
          >
            <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-left">
              <div className="text-sm font-bold text-slate-900 mb-2">{hover.m.label}</div>
              <div className="space-y-1.5">
                {SERIES_META.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatRupiah(hover.m[s.id])}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <div className="w-9 shrink-0" />
          <div
            className="flex-1 grid gap-3 px-2"
            style={{ gridTemplateColumns: `repeat(${monthlySeries.length}, minmax(64px, 1fr))` }}
          >
            {monthlySeries.map((m) => (
              <span
                key={m.key}
                className="text-[10px] sm:text-[11px] font-semibold text-slate-700 text-center truncate"
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const series = [
    { label: 'Omzet Bersih', value: netRevenue, color: '#0D945B' },
    { label: 'HPP Gramasi', value: totalCOGS, color: '#F59E0B' },
    { label: 'Beban Operasional', value: totalOpex, color: '#94A3B8' },
  ];

  const maxVal = Math.max(100000, ...series.map((s) => s.value));

  return (
    <div className="space-y-3">
      <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
        Periode: <span className="text-slate-800">{getPeriodLabel(period)}</span>
      </div>
      <div className="flex gap-2 items-stretch">
        <div
          className="flex flex-col justify-between text-[10px] text-slate-400 py-1 pr-1 text-right tabular-nums select-none"
          style={{ height: chartHeightPx + 16 }}
        >
          <span>{formatAxisRp(maxVal)}</span>
          <span>{formatAxisRp(maxVal * 0.5)}</span>
          <span>0</span>
        </div>
        <div
          className="flex-1 grid grid-cols-3 gap-4 items-end px-2 border-b border-l border-slate-200 relative"
          style={{ height: chartHeightPx + 16 }}
        >
          {/* Horizontal gridline at 50% */}
          <div
            className="absolute left-0 right-0 border-t border-dashed border-slate-200"
            style={{ top: 8 + chartHeightPx * 0.5 }}
          />
          {series.map((item) => {
            const barH = Math.max(4, Math.round((item.value / maxVal) * chartHeightPx));
            return (
              <div key={item.label} className="flex flex-col items-center gap-1.5 h-full justify-end z-10">
                <span className="text-[10px] font-bold text-slate-700 tabular-nums">
                  {formatAxisRp(item.value)}
                </span>
                <div className="group relative">
                  <div
                    className="w-10 sm:w-14 rounded-t-md transition-all duration-300 group-hover:brightness-90"
                    style={{ height: `${barH}px`, backgroundColor: item.color }}
                  />
                  <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 whitespace-nowrap">
                    <div className="bg-slate-900 text-white text-[11px] font-semibold rounded-lg px-2.5 py-1.5 shadow-lg">
                      <div className="text-slate-300 font-medium">{item.label}</div>
                      <div className="tabular-nums">{formatRupiah(item.value)}</div>
                    </div>
                    <div className="w-2 h-2 bg-slate-900 rotate-45 mx-auto -mt-1" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-4 px-2">
        {series.map((item) => (
          <span
            key={item.label}
            className="text-[10px] sm:text-[11px] font-medium text-slate-600 text-center truncate"
          >
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Gambar 2 Blueprint: Perbandingan Penurunan Nilai Buku Aset
 * Metode Garis Lurus vs Saldo Menurun Ganda
 */
export function AssetDepreciationChart({ asset }: { asset: FixedAsset }) {
  const { yearlySchedule, ddbRatePct } = computeAssetDepreciation(asset);
  const width = 560;
  const height = 220;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxC = Math.max(1, asset.cost);
  const n = Math.max(1, asset.usefulLifeYears);

  const getX = (year: number) => padL + (year / n) * innerW;
  const getY = (val: number) => padT + innerH - (val / maxC) * innerH;

  const slPoints = yearlySchedule.map((r) => `${getX(r.year)},${getY(r.slBookValue)}`).join(' ');
  const ddbPoints = yearlySchedule.map((r) => `${getX(r.year)},${getY(r.ddbBookValue)}`).join(' ');
  const residuY = getY(asset.residualValue);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-stone-800">
          Simulasi Nilai Buku: {asset.name} ({formatRupiah(asset.cost)}, {n} Tahun)
        </span>
        <span className="text-[11px] text-stone-500">
          Nilai Residu: {formatRupiah(asset.residualValue)} • Tarif DDB: {ddbRatePct}%/thn
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-52 bg-stone-50 rounded-xl border border-stone-200">
        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + innerH * (1 - ratio);
          const labelVal = Math.round((maxC * ratio) / 1000000);
          return (
            <g key={ratio}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e7e5e4" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#78716c">
                {labelVal}jt
              </text>
            </g>
          );
        })}

        {/* Residual line */}
        <line
          x1={padL}
          y1={residuY}
          x2={width - padR}
          y2={residuY}
          stroke="#78716c"
          strokeDasharray="3 3"
          strokeWidth="1.5"
        />

        {/* Straight line */}
        <polyline fill="none" stroke="#065f46" strokeWidth="3" points={slPoints} />
        {/* Double declining */}
        <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeDasharray="6 4" points={ddbPoints} />

        {/* Points & Year Labels */}
        {yearlySchedule.map((r) => {
          const cx = getX(r.year);
          const cySl = getY(r.slBookValue);
          const cyDdb = getY(r.ddbBookValue);
          return (
            <g key={r.year}>
              <circle cx={cx} cy={cySl} r="4" fill="#065f46" />
              <rect x={cx - 3.5} y={cyDdb - 3.5} width="7" height="7" fill="#10b981" />
              <text x={cx} y={cySl - 8} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#064e3b">
                {(r.slBookValue / 1000000).toFixed(1)}
              </text>
              <text x={cx} y={height - 10} textAnchor="middle" fontSize="10" fill="#57534e">
                Th {r.year}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] text-stone-600">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-[#065f46] inline-block" /> Garis Lurus (Standar UMKM F&B)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t-2 border-dashed border-emerald-600 inline-block" /> Saldo Menurun Ganda ({ddbRatePct}%/thn)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t border-dotted border-stone-500 inline-block" /> Nilai Residu
        </span>
      </div>
    </div>
  );
}
