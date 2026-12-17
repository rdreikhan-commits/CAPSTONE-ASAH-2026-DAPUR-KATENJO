export type KpiTierInfo = {
  label: string;
  badgeClasses: string;
  barClasses: string;
};

export function getKpiTierInfo(score: number): KpiTierInfo {
  const safeScore = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));

  if (safeScore >= 90) {
    return {
      label: 'Sangat Baik',
      badgeClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      barClasses: 'from-emerald-500 to-teal-500',
    };
  }

  if (safeScore >= 80) {
    return {
      label: 'Cukup Baik',
      badgeClasses: 'bg-amber-50 text-amber-700 border-amber-200',
      barClasses: 'from-amber-400 to-orange-400',
    };
  }

  return {
    label: 'Perlu Perhatian',
    badgeClasses: 'bg-rose-50 text-rose-700 border-rose-200',
    barClasses: 'from-rose-500 to-red-400',
  };
}

type KpiProgressEnhancerProps = {
  score: number;
  title?: string;
};

export function KpiProgressEnhancer({
  score,
  title = 'Capaian KPI',
}: KpiProgressEnhancerProps) {
  const safeScore = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  const tier = getKpiTierInfo(safeScore);

  return (
    <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-stone-600">{title}</span>
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClasses}`}
          >
            {tier.label}
          </span>
          <span className="font-bold text-stone-800 tabular-nums">
            {safeScore}/100
          </span>
        </div>
      </div>

      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200/80">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${tier.barClasses} transition-all duration-300`}
          style={{ width: `${safeScore}%` }}
        />
      </div>
    </div>
  );
}