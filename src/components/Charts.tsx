import React from 'react';
import { computeAssetDepreciation, formatRupiah } from '../lib/accounting';
import type { FixedAsset } from '../types';

export function FinanceBarChart({
  todayIncome,
  todayCOGS,
  todayOpex,
}: {
  todayIncome: number;
  todayCOGS: number;
  todayOpex: number;
}) {
  const series = [
    { label: 'Minggu 1', income: 1420000, cogs: 540000, opex: 310000 },
    { label: 'Minggu 2', income: 1680000, cogs: 620000, opex: 340000 },
    { label: 'Minggu 3', income: 2150000, cogs: 790000, opex: 550000 },
    { label: 'Kemarin', income: 497000, cogs: 185000, opex: 65000 },
    { label: 'Hari Ini', income: todayIncome, cogs: todayCOGS, opex: todayOpex },
  ];

  const maxVal = Math.max(
    100000,
    ...series.flatMap((s) => [s.income, s.cogs, s.opex])
  );

  const formatShortRp = (val: number) => {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}jt`;
    if (val >= 1000) return `${Math.round(val / 1000)}rb`;
    return `${val}`;
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2 items-stretch">
        {/* Y-Axis labels */}
        <div className="flex flex-col justify-between text-[10px] text-slate-400 py-4 pr-1 text-right tabular-nums select-none">
          <span>{formatShortRp(maxVal)}</span>
          <span>{formatShortRp(maxVal * 0.5)}</span>
          <span>0</span>
        </div>
        <div className="flex-1 grid grid-cols-5 gap-3 items-end h-56 pt-4 px-2 border-b border-l border-slate-200 relative">
          {series.map((item) => {
            const incH = Math.max(6, Math.round((item.income / maxVal) * 180));
            const cogsH = Math.max(6, Math.round((item.cogs / maxVal) * 180));
            const opexH = Math.max(6, Math.round((item.opex / maxVal) * 180));
            return (
              <div key={item.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="flex items-end gap-1.5 w-full justify-center">
                  <div
                    title={`Omzet: ${formatRupiah(item.income)}`}
                    className="w-3.5 sm:w-5 bg-[#0D945B] rounded-t-lg transition-all duration-300"
                    style={{ height: `${incH}px` }}
                  />
                  <div
                    title={`HPP Gramasi: ${formatRupiah(item.cogs)}`}
                    className="w-3.5 sm:w-5 bg-[#86EFAC] rounded-t-lg transition-all duration-300"
                    style={{ height: `${cogsH}px` }}
                  />
                  <div
                    title={`Beban OPEX: ${formatRupiah(item.opex)}`}
                    className="w-3.5 sm:w-5 bg-slate-400 rounded-t-lg transition-all duration-300"
                    style={{ height: `${opexH}px` }}
                  />
                </div>
                <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 text-center">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0D945B] inline-block" /> Omzet Bersih
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#86EFAC] inline-block" /> HPP Gramasi Bahan
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" /> Beban Operasional
        </span>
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
