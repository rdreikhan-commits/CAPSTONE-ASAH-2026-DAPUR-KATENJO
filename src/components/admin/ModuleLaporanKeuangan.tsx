import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Info,
  Landmark,
  Plus,
  Printer,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computeFinancialStatements,
  formatGram,
  formatRupiah,
  getRemainingGram,
} from '../../lib/accounting';
import {
  extractApiError,
  fetchFinancialNarrative,
  type FinancialInsight,
} from '../../lib/apiClient';
import {
  exportExcelWorkbook,
  exportReportCSV,
  exportReportJPG,
  exportWordDocument,
} from '../../lib/exportReports';
import { AssetDepreciationChart } from '../Charts';
import type {
  AppState,
  AssetCategory,
  CashFlowCategory,
  DepreciationMethod,
  PeriodFilter,
} from '../../types';

interface ModuleLaporanKeuanganProps {
  state: AppState;
  onAddLedgerEntry: (entry: {
    type: 'INCOME' | 'EXPENSE';
    category: string;
    flowGroup: CashFlowCategory;
    desc: string;
    amount: number;
    method: string;
  }) => void;
  onAddFixedAsset: (data: {
    code: string;
    name: string;
    category: AssetCategory;
    acquisitionDate: string;
    cost: number;
    residualValue: number;
    usefulLifeYears: number;
    method: DepreciationMethod;
    paidWithCash: boolean;
  }) => void;
  onToggleAssetMethod: (assetId: string) => void;
  activeSubTab?: 'laba_neraca' | 'arus_kas' | 'buku_kas' | 'aset';
  onChangeSubTab?: (tab: 'laba_neraca' | 'arus_kas' | 'buku_kas' | 'aset') => void;
}

export function ModuleLaporanKeuangan({
  state,
  onAddLedgerEntry,
  onAddFixedAsset,
  onToggleAssetMethod,
  activeSubTab,
  onChangeSubTab,
}: ModuleLaporanKeuanganProps) {
  const [internalSubTab, setInternalSubTab] = useState<
    'laba_neraca' | 'arus_kas' | 'buku_kas' | 'aset'
  >('laba_neraca');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: 'laba_neraca' | 'arus_kas' | 'buku_kas' | 'aset') => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [reportPeriod, setReportPeriod] = useState<PeriodFilter>('month');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setExportOpen(false);
  }, [subTab]);

  useEffect(() => {
    if (!exportOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [exportOpen]);
  const [showAuditTable, setShowAuditTable] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditUnitFilter, setAuditUnitFilter] = useState<'ALL' | 'CAFE' | 'RESTO'>('ALL');
  const [modalMode, setModalMode] = useState<'ledger' | 'asset' | null>(null);
  const fin = computeFinancialStatements(state, reportPeriod);

  const filteredAuditIngredients = useMemo(() => {
    const q = auditSearch.toLowerCase();
    return state.ingredients.filter((ing) => {
      const matchUnit = auditUnitFilter === 'ALL' || ing.unitType === auditUnitFilter;
      const matchQ = ing.name.toLowerCase().includes(q) || ing.code.toLowerCase().includes(q);
      return matchUnit && matchQ;
    });
  }, [state.ingredients, auditSearch, auditUnitFilter]);

  // Buku Kas form
  const [finType, setFinType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [finFlow, setFinFlow] = useState<CashFlowCategory>('OPERASIONAL');
  const [finCat, setFinCat] = useState('Operasional & Utilitas');
  const [finDesc, setFinDesc] = useState('');
  const [finAmount, setFinAmount] = useState(100000);
  const [finMethod, setFinMethod] = useState('Tunai / Kas');
  const [finFormError, setFinFormError] = useState('');

  // Aset Tetap form
  const [selectedChartAssetId, setSelectedChartAssetId] = useState(
    state.fixedAssets[0]?.id || 'ast_1'
  );
  const [astCode, setAstCode] = useState(`AST-0${state.fixedAssets.length + 1}`);
  const [astName, setAstName] = useState('');
  const [astCat, setAstCat] = useState<AssetCategory>('Peralatan Dapur');
  const [astDate, setAstDate] = useState('2026-12-01');
  const [astCost, setAstCost] = useState(5000000);
  const [astRes, setAstRes] = useState(500000);
  const [astLife, setAstLife] = useState(4);
  const [astMethod, setAstMethod] = useState<DepreciationMethod>('STRAIGHT_LINE');
  const [astPaidCash, setAstPaidCash] = useState(true);
  const [astFormError, setAstFormError] = useState('');

  const chartAsset =
    state.fixedAssets.find((a) => a.id === selectedChartAssetId) || state.fixedAssets[0];

  const opexByCat: Record<string, number> = {};
  for (const r of fin.opexRows) {
    opexByCat[r.category] = (opexByCat[r.category] || 0) + r.amount;
  }

  const periodLabel =
    reportPeriod === 'today'
      ? 'Hari Ini'
      : reportPeriod === 'week'
      ? 'Mingguan'
      : reportPeriod === 'year'
      ? 'Tahunan'
      : 'Bulanan';

  const printDateLabel = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const lowStockIngredients = useMemo(
    () => state.ingredients.filter((ing) => getRemainingGram(ing) <= ing.minGram),
    [state.ingredients]
  );

  const topSellerMenu = useMemo(() => {
    const sold = state.menus.filter((m) => m.soldCount > 0);
    if (sold.length === 0) return null;
    return sold.reduce((best, m) => (m.soldCount > best.soldCount ? m : best), sold[0]);
  }, [state.menus]);

  const [narrative, setNarrative] = useState<string | null>(null);
  const [narrativeInsights, setNarrativeInsights] = useState<FinancialInsight[]>([]);
  const [narrativeLoading, setNarrativeLoading] = useState(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const [narrativeExpanded, setNarrativeExpanded] = useState(false);

  const lowStockNamesKey = lowStockIngredients.map((ing) => ing.name).join('|');
  const opexByCatKey = JSON.stringify(opexByCat);

  const loadNarrative = useCallback(() => {
    setNarrativeLoading(true);
    setNarrativeError(null);
    return fetchFinancialNarrative({
      periodLabel,
      netRevenue: fin.netRevenue,
      grossProfit: fin.grossProfit,
      grossMarginPct: fin.grossMarginPct,
      netProfit: fin.netProfit,
      netMarginPct: fin.netMarginPct,
      totalCashOpex: fin.totalCashOpex,
      netOperatingCashFlow: fin.netOperatingCashFlow,
      opexByCategory: opexByCat,
      lowStockCount: lowStockIngredients.length,
      lowStockNames: lowStockIngredients.map((ing) => ing.name),
      topSellerName: topSellerMenu?.name ?? null,
      topSellerQty: topSellerMenu?.soldCount ?? null,
    })
      .then((result) => {
        setNarrative(result.narrative);
        setNarrativeInsights(result.insights);
      })
      .catch((err) => {
        setNarrativeError(extractApiError(err, 'Ringkasan AI tidak tersedia.'));
      })
      .finally(() => {
        setNarrativeLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    periodLabel,
    fin.netRevenue,
    fin.grossProfit,
    fin.grossMarginPct,
    fin.netProfit,
    fin.netMarginPct,
    fin.totalCashOpex,
    fin.netOperatingCashFlow,
    opexByCatKey,
    lowStockIngredients.length,
    lowStockNamesKey,
    topSellerMenu?.name,
    topSellerMenu?.soldCount,
  ]);

  useEffect(() => {
    if (subTab !== 'laba_neraca') return;
    let cancelled = false;
    setNarrativeLoading(true);
    setNarrativeError(null);
    fetchFinancialNarrative({
      periodLabel,
      netRevenue: fin.netRevenue,
      grossProfit: fin.grossProfit,
      grossMarginPct: fin.grossMarginPct,
      netProfit: fin.netProfit,
      netMarginPct: fin.netMarginPct,
      totalCashOpex: fin.totalCashOpex,
      netOperatingCashFlow: fin.netOperatingCashFlow,
      opexByCategory: opexByCat,
      lowStockCount: lowStockIngredients.length,
      lowStockNames: lowStockIngredients.map((ing) => ing.name),
      topSellerName: topSellerMenu?.name ?? null,
      topSellerQty: topSellerMenu?.soldCount ?? null,
    })
      .then((result) => {
        if (cancelled) return;
        setNarrative(result.narrative);
        setNarrativeInsights(result.insights);
      })
      .catch((err) => {
        if (cancelled) return;
        setNarrativeError(extractApiError(err, 'Ringkasan AI tidak tersedia.'));
      })
      .finally(() => {
        if (!cancelled) setNarrativeLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    subTab,
    periodLabel,
    fin.netRevenue,
    fin.grossProfit,
    fin.grossMarginPct,
    fin.netProfit,
    fin.netMarginPct,
    fin.totalCashOpex,
    fin.netOperatingCashFlow,
    opexByCatKey,
    lowStockIngredients.length,
    lowStockNamesKey,
    topSellerMenu?.name,
    topSellerMenu?.soldCount,
  ]);

  const INSIGHT_ICON: Record<FinancialInsight['severity'], typeof CheckCircle2> = {
    good: CheckCircle2,
    warning: AlertTriangle,
    info: Info,
  };
  const INSIGHT_ICON_COLOR: Record<FinancialInsight['severity'], string> = {
    good: 'text-emerald-600',
    warning: 'text-amber-600',
    info: 'text-stone-400',
  };

  return (
    <div className="space-y-5">
      {/* Bank-Grade Print-Only Report untuk PDF / Cetak Resmi */}
      <div className="hidden print-only bg-white text-slate-900 font-sans text-[10pt] leading-snug">
        {/* Top Accent & Corporate Letterhead */}
        <div className="border-t-4 border-slate-900 pt-3 pb-3 border-b-2 border-slate-900 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo-katendjo.jpg"
              alt="Logo"
              className="w-12 h-12 rounded-lg object-cover border border-slate-300"
            />
            <div>
              <h1 className="text-base font-bold tracking-wide text-slate-900 uppercase">
                {state.settings.name} — Resto &amp; Cafe
              </h1>
              <p className="text-[8.5pt] text-slate-600">
                {state.settings.address} &bull; Telp/WA: {state.settings.whatsapp}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold tracking-wider text-slate-900 uppercase">
              Laporan Keuangan Konsolidasi
            </div>
            <div className="text-[8.5pt] text-slate-600 mt-0.5">
              Periode: <span className="font-semibold text-slate-900">{periodLabel}</span> &bull; Mata Uang: IDR
            </div>
            <div className="text-[8pt] text-slate-500">
              Dicetak: {printDateLabel} &bull; Status:{' '}
              <span className="font-semibold text-slate-900">
                {fin.balanceDifference === 0 ? 'SEIMBANG' : `SELISIH ${formatRupiah(fin.balanceDifference)}`}
              </span>
            </div>
          </div>
        </div>

        {/* Executive Highlights Strip */}
        <div className="grid grid-cols-4 border border-slate-300 divide-x divide-slate-300 my-4 tabular-nums">
          <div className="p-2.5">
            <div className="text-[7.5pt] font-bold uppercase tracking-wider text-slate-500">Penjualan Bersih</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">{formatRupiah(fin.netRevenue)}</div>
            <div className="text-[7.5pt] text-slate-500">Kotor {formatRupiah(fin.grossRevenue)}</div>
          </div>
          <div className="p-2.5">
            <div className="text-[7.5pt] font-bold uppercase tracking-wider text-slate-500">Laba Kotor</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">{formatRupiah(fin.grossProfit)}</div>
            <div className="text-[7.5pt] text-slate-500">Gross Margin {fin.grossMarginPct}%</div>
          </div>
          <div className="p-2.5">
            <div className="text-[7.5pt] font-bold uppercase tracking-wider text-slate-500">Laba Bersih</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">{formatRupiah(fin.netProfit)}</div>
            <div className="text-[7.5pt] text-slate-500">Net Margin {fin.netMarginPct}%</div>
          </div>
          <div className="p-2.5">
            <div className="text-[7.5pt] font-bold uppercase tracking-wider text-slate-500">Total Aktiva = Pasiva</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">{formatRupiah(fin.totalAssets)}</div>
            <div className="text-[7.5pt] text-slate-500">Selisih {formatRupiah(fin.balanceDifference)}</div>
          </div>
        </div>

        {/* I. Laporan Laba Rugi */}
        <div className="mb-4 break-inside-avoid">
          <h2 className="text-[9.5pt] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1 mb-1.5">
            I. Laporan Laba Rugi (Income Statement)
          </h2>
          <table className="w-full border-collapse tabular-nums text-[9pt]">
            <thead>
              <tr className="bg-slate-900 text-white text-[8pt] uppercase tracking-wider">
                <th className="py-1.5 px-2.5 text-left w-20">Kode</th>
                <th className="py-1.5 px-2.5 text-left">Pos / Keterangan Akun</th>
                <th className="py-1.5 px-2.5 text-right w-40">Nominal (IDR)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">4100</td>
                <td className="py-1 px-2.5">Penjualan Kotor (POS &amp; Mobile Self-Order)</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.grossRevenue)}</td>
              </tr>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="py-1 px-2.5 text-slate-400 font-mono">4200</td>
                <td className="py-1 px-2.5 pl-6">Diskon Promo &amp; Retur Penjualan</td>
                <td className="py-1 px-2.5 text-right">({formatRupiah(fin.promoDiscounts + fin.salesReturn)})</td>
              </tr>
              <tr className="bg-slate-50 border-y border-slate-400 font-bold text-slate-900">
                <td className="py-1.5 px-2.5 font-mono">4000</td>
                <td className="py-1.5 px-2.5">Penjualan Bersih (Net Sales)</td>
                <td className="py-1.5 px-2.5 text-right">{formatRupiah(fin.netRevenue)}</td>
              </tr>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="py-1 px-2.5 text-slate-400 font-mono">5100</td>
                <td className="py-1 px-2.5 pl-6">HPP Pemakaian Bahan Terjual ({formatGram(fin.invSummary.totalUsedGram)})</td>
                <td className="py-1 px-2.5 text-right">({formatRupiah(fin.cogsUsed)})</td>
              </tr>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="py-1 px-2.5 text-slate-400 font-mono">5200</td>
                <td className="py-1 px-2.5 pl-6">Beban Susut Bahan &amp; Sisa Etalase (Waste)</td>
                <td className="py-1 px-2.5 text-right">({formatRupiah(fin.wasteCost)})</td>
              </tr>
              <tr className="bg-slate-50 border-y border-slate-400 font-bold text-slate-900">
                <td className="py-1.5 px-2.5 font-mono">&mdash;</td>
                <td className="py-1.5 px-2.5">Laba Kotor (Gross Margin {fin.grossMarginPct}%)</td>
                <td className="py-1.5 px-2.5 text-right">{formatRupiah(fin.grossProfit)}</td>
              </tr>
              {Object.entries(opexByCat).map(([cat, amt]) => (
                <tr key={cat} className="border-b border-slate-200 text-slate-600">
                  <td className="py-1 px-2.5 text-slate-400 font-mono">6100</td>
                  <td className="py-1 px-2.5 pl-6">{cat}</td>
                  <td className="py-1 px-2.5 text-right">({formatRupiah(amt)})</td>
                </tr>
              ))}
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="py-1 px-2.5 text-slate-400 font-mono">6200</td>
                <td className="py-1 px-2.5 pl-6">Beban Penyusutan Aset Tetap</td>
                <td className="py-1 px-2.5 text-right">({formatRupiah(fin.depreciationExpense)})</td>
              </tr>
              <tr className="bg-slate-100 border-t border-slate-900 border-b-4 border-double font-bold text-slate-900">
                <td className="py-1.5 px-2.5 font-mono">&mdash;</td>
                <td className="py-1.5 px-2.5">LABA BERSIH USAHA (Net Margin {fin.netMarginPct}%)</td>
                <td className="py-1.5 px-2.5 text-right">{formatRupiah(fin.netProfit)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* II. Neraca Keuangan */}
        <div className="mb-4 break-inside-avoid">
          <h2 className="text-[9.5pt] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1 mb-1.5">
            II. Neraca Keuangan (Balance Sheet)
          </h2>
          <table className="w-full border-collapse tabular-nums text-[9pt]">
            <thead>
              <tr className="bg-slate-900 text-white text-[8pt] uppercase tracking-wider">
                <th className="py-1.5 px-2.5 text-left w-20">Kode</th>
                <th className="py-1.5 px-2.5 text-left">Pos Aktiva / Kewajiban &amp; Ekuitas</th>
                <th className="py-1.5 px-2.5 text-right w-40">Saldo (IDR)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">1100</td>
                <td className="py-1 px-2.5">Kas &amp; Saldo Bank / QRIS</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.cashBalance)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">1210</td>
                <td className="py-1 px-2.5">Persediaan Bahan Baku Mentah</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.invSummary.totalRawAssetValue)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">1220</td>
                <td className="py-1 px-2.5">Persediaan Etalase Matang ({fin.invSummary.totalEtalaseRemainQty} porsi)</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.invSummary.totalEtalaseAssetValue)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">1310</td>
                <td className="py-1 px-2.5">Harga Perolehan Aset Tetap</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.fixedAssetsCostTotal)}</td>
              </tr>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="py-1 px-2.5 text-slate-400 font-mono">1320</td>
                <td className="py-1 px-2.5 pl-6">Akumulasi Penyusutan Aset Tetap</td>
                <td className="py-1 px-2.5 text-right">({formatRupiah(fin.fixedAssetsAccumDepTotal)})</td>
              </tr>
              <tr className="bg-slate-100 border-t border-slate-900 border-b-4 border-double font-bold text-slate-900">
                <td className="py-1.5 px-2.5 font-mono">1000</td>
                <td className="py-1.5 px-2.5">TOTAL AKTIVA (ASSETS)</td>
                <td className="py-1.5 px-2.5 text-right">{formatRupiah(fin.totalAssets)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">2100</td>
                <td className="py-1 px-2.5">Utang Usaha Supplier</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.totalLiabilities)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">3100</td>
                <td className="py-1 px-2.5">Modal Pemilik ({state.settings.ownerName})</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.ownerCapital)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5 text-slate-500 font-mono">3200</td>
                <td className="py-1 px-2.5">Laba Ditahan / Berjalan</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.cumulativeNetProfit)}</td>
              </tr>
              <tr className="bg-slate-100 border-t border-slate-900 border-b-4 border-double font-bold text-slate-900">
                <td className="py-1.5 px-2.5 font-mono">2000+</td>
                <td className="py-1.5 px-2.5">TOTAL KEWAJIBAN &amp; EKUITAS (PASIVA)</td>
                <td className="py-1.5 px-2.5 text-right">{formatRupiah(fin.totalPasiva)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* III. Ringkasan Arus Kas */}
        <div className="mb-6 break-inside-avoid">
          <h2 className="text-[9.5pt] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1 mb-1.5">
            III. Ringkasan Arus Kas (Cash Flow Statement)
          </h2>
          <table className="w-full border-collapse tabular-nums text-[9pt]">
            <thead>
              <tr className="bg-slate-900 text-white text-[8pt] uppercase tracking-wider">
                <th className="py-1.5 px-2.5 text-left">Aktivitas Arus Kas</th>
                <th className="py-1.5 px-2.5 text-right w-40">Nominal (IDR)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5">Arus Kas Bersih Aktivitas Operasional</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.netOperatingCashFlow)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5">Arus Kas Bersih Aktivitas Investasi Aset Tetap</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.netInvestingCashFlow)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-1 px-2.5">Arus Kas Bersih Aktivitas Pendanaan</td>
                <td className="py-1 px-2.5 text-right">{formatRupiah(fin.netFinancingCashFlow)}</td>
              </tr>
              <tr className="bg-slate-100 border-t border-slate-900 border-b-4 border-double font-bold text-slate-900">
                <td className="py-1.5 px-2.5">SALDO KAS &amp; SETARA KAS AKHIR PERIODE</td>
                <td className="py-1.5 px-2.5 text-right">{formatRupiah(fin.cashBalance)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Signature Block */}
        <div className="grid grid-cols-2 gap-12 pt-4 break-inside-avoid text-center text-[8.5pt] text-slate-600">
          <div>
            <div>Disiapkan Oleh,</div>
            <div className="h-14" />
            <div className="font-bold text-slate-900 underline">Admin Keuangan</div>
            <div>{state.settings.name}</div>
          </div>
          <div>
            <div>Disetujui Oleh,</div>
            <div className="h-14" />
            <div className="font-bold text-slate-900 underline">{state.settings.ownerName}</div>
            <div>Pemilik / Direktur</div>
          </div>
        </div>

        <div className="mt-5 pt-2 border-t border-slate-300 text-center text-[7.5pt] text-slate-500">
          Dokumen ini diterbitkan secara elektronik oleh Sistem Akuntansi Terpadu {state.settings.name} pada {printDateLabel}.
        </div>
      </div>

      {/* Interactive Web UI (disembunyikan saat cetak PDF) */}
      <div className="no-print space-y-5">
      {/* Toolbar */}
      <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
            {(
              [
                { id: 'today', label: 'Hari Ini' },
                { id: 'week', label: 'Mingguan' },
                { id: 'month', label: 'Bulanan' },
                { id: 'year', label: 'Tahunan' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setReportPeriod(p.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  reportPeriod === p.id
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border ${
              fin.balanceDifference === 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {fin.balanceDifference === 0
              ? 'Neraca Seimbang'
              : `Selisih ${formatRupiah(fin.balanceDifference)}`}
          </span>

          {/* Menu Unduh PDF / Excel / CSV / Word */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5 text-emerald-300" />
              <span>Unduh Laporan</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-stone-200 shadow-xl z-40 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    window.print();
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium"
                >
                  <Printer className="w-4 h-4 text-red-600" />
                  <div>
                    <div className="font-semibold">PDF / Cetak Resmi</div>
                    <div className="text-[10px] text-stone-400">Simpan PDF siap cetak A4</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    exportExcelWorkbook(state, fin, reportPeriod);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  <div>
                    <div className="font-semibold">Excel Multi-Sheet (.xls)</div>
                    <div className="text-[10px] text-stone-400">6 sheet lengkap + stok & aset</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    exportReportCSV(state, fin, reportPeriod, subTab);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium"
                >
                  <FileText className="w-4 h-4 text-emerald-700" />
                  <div>
                    <div className="font-semibold">CSV Tabel Aktif (.csv)</div>
                    <div className="text-[10px] text-stone-400">Format ringan untuk spreadsheet</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    exportWordDocument(state, fin, reportPeriod);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium"
                >
                  <FileText className="w-4 h-4 text-blue-700" />
                  <div>
                    <div className="font-semibold">Dokumen Word (.doc)</div>
                    <div className="text-[10px] text-stone-400">Laporan ringkas manajemen</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    exportReportJPG(state, fin, reportPeriod);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium"
                >
                  <ImageIcon className="w-4 h-4 text-purple-700" />
                  <div>
                    <div className="font-semibold">Gambar Laporan (.jpg)</div>
                    <div className="text-[10px] text-stone-400">Ringkasan visual siap kirim WA</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {subTab === 'buku_kas' && (
            <button
              type="button"
              onClick={() => setModalMode('ledger')}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Catat Kas
            </button>
          )}
          {subTab === 'aset' && (
            <button
              type="button"
              onClick={() => setModalMode('asset')}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Aset
            </button>
          )}
        </div>
      </div>

      {/* Subtab 1: Laba Rugi & Neraca */}
      {subTab === 'laba_neraca' && (
        <div className="space-y-5">
          {/* Executive Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90 print-clean">
              <div className="text-[11px] font-medium text-stone-500">Penjualan Bersih</div>
              <div className="text-lg font-extrabold text-stone-900 mt-1">
                {formatRupiah(fin.netRevenue)}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                Kotor {formatRupiah(fin.grossRevenue)}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90 print-clean">
              <div className="text-[11px] font-medium text-stone-500">Laba Kotor</div>
              <div className="text-lg font-extrabold text-emerald-800 mt-1">
                {formatRupiah(fin.grossProfit)}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                Gross Margin {fin.grossMarginPct}%
              </div>
            </div>
            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200/90 print-clean">
              <div className="text-[11px] font-medium text-emerald-900">Laba Bersih</div>
              <div className="text-lg font-extrabold text-emerald-900 mt-1">
                {formatRupiah(fin.netProfit)}
              </div>
              <div className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                Net Margin {fin.netMarginPct}%
              </div>
            </div>
            <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200/90 print-clean">
              <div className="text-[11px] font-medium text-emerald-900">Total Aset = Pasiva</div>
              <div className="text-lg font-extrabold text-emerald-900 mt-1">
                {formatRupiah(fin.totalAssets)}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                Selisih {formatRupiah(fin.balanceDifference)}
              </div>
            </div>
          </div>

          {/* Ringkasan Keuangan Naratif (AI Engineering) */}
          <div className="bg-white rounded-2xl border border-stone-200/90 print-clean overflow-hidden">
            <div className="p-4 flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center">
                <Sparkles size={15} className="text-emerald-600" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[13px] font-semibold text-stone-800">Ringkasan Keuangan</h4>
                  {!narrativeLoading && !narrativeError && narrativeInsights.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNarrativeExpanded((v) => !v)}
                      className="flex items-center gap-1 text-[11px] font-medium text-stone-400 hover:text-emerald-700 transition-colors shrink-0"
                    >
                      {narrativeExpanded ? 'Sembunyikan rincian' : 'Lihat rincian'}
                      {narrativeExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                </div>
                {narrativeLoading && (
                  <div className="text-sm text-stone-400 mt-2 animate-pulse">Menyusun ringkasan…</div>
                )}
                {!narrativeLoading && narrativeError && (
                  <div className="text-sm text-rose-600 mt-2 flex items-center gap-2">
                    <span>{narrativeError}</span>
                    <button
                      type="button"
                      onClick={loadNarrative}
                      className="shrink-0 font-semibold underline hover:text-rose-800"
                    >
                      Coba Lagi
                    </button>
                  </div>
                )}
                {!narrativeLoading && !narrativeError && narrative && (
                  <p className="text-sm text-stone-600 mt-1.5 leading-relaxed">{narrative}</p>
                )}
              </div>
            </div>
            {!narrativeLoading && !narrativeError && narrativeExpanded && narrativeInsights.length > 0 && (
              <div className="border-t border-stone-100 divide-y divide-stone-100">
                {narrativeInsights.map((insight) => {
                  const Icon = INSIGHT_ICON[insight.severity];
                  return (
                    <div key={insight.id} className="flex items-start gap-2.5 px-4 py-2.5 pl-[52px]">
                      <Icon size={14} className={`mt-0.5 shrink-0 ${INSIGHT_ICON_COLOR[insight.severity]}`} />
                      <span className="text-[13px] text-stone-600 leading-snug">{insight.text}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Laporan Laba Rugi */}
            <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden flex flex-col justify-between print-clean">
              <div>
                <div className="bg-stone-50 border-b border-stone-200 px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-stone-900">Laporan Laba Rugi</h4>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Ringkasan pendapatan, HPP terjual, dan beban usaha
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900">
                    Margin {fin.netMarginPct}%
                  </span>
                </div>

                <div className="p-5 space-y-5 text-xs tabular-nums">
                  <div className="space-y-2">
                    <div className="font-bold text-stone-700 text-[11px] uppercase tracking-wide border-b border-stone-200 pb-1">
                      Pendapatan Penjualan
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Penjualan Kotor (POS & Self-Order)</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.grossRevenue)}
                      </span>
                    </div>
                    <div className="flex justify-between text-red-600">
                      <span>Diskon Promo & Retur</span>
                      <span>- {formatRupiah(fin.promoDiscounts + fin.salesReturn)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-stone-900 bg-stone-50 px-3.5 py-2 rounded-xl border border-stone-200/70">
                      <span>Penjualan Bersih</span>
                      <span>{formatRupiah(fin.netRevenue)}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-stone-700 text-[11px] uppercase tracking-wide border-b border-stone-200 pb-1">
                      Harga Pokok Penjualan (HPP)
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Pemakaian Bahan Terjual ({formatGram(fin.invSummary.totalUsedGram)})</span>
                      <span className="font-medium text-stone-800">{formatRupiah(fin.cogsUsed)}</span>
                    </div>
                    {fin.wasteCost > 0 && (
                      <div className="flex justify-between text-green-700">
                        <span>Beban Susut / Waste Etalase</span>
                        <span className="font-medium">{formatRupiah(fin.wasteCost)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-green-900 bg-green-50/70 px-3.5 py-2 rounded-xl border border-green-200/70">
                      <span>Total HPP</span>
                      <span>- {formatRupiah(fin.totalCOGS)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between font-bold bg-emerald-50 border border-emerald-200 text-emerald-950 px-3.5 py-2.5 rounded-xl">
                    <span>Laba Kotor</span>
                    <span>
                      {formatRupiah(fin.grossProfit)}{' '}
                      <span className="ml-1 text-[10px] bg-emerald-200/80 text-emerald-900 px-1.5 py-0.5 rounded-full">
                        {fin.grossMarginPct}%
                      </span>
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-stone-700 text-[11px] uppercase tracking-wide border-b border-stone-200 pb-1">
                      Beban Operasional & Penyusutan
                    </div>
                    {Object.entries(opexByCat).map(([cat, amt]) => (
                      <div key={cat} className="flex justify-between text-stone-600">
                        <span>{cat}</span>
                        <span className="font-medium text-stone-800">{formatRupiah(amt)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-emerald-900 font-medium">
                      <span>Beban Penyusutan Aset Tetap</span>
                      <span>{formatRupiah(fin.depreciationExpense)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-red-800 bg-red-50/70 px-3.5 py-2 rounded-xl border border-red-200/70">
                      <span>Total Beban</span>
                      <span>- {formatRupiah(fin.totalCashOpex + fin.depreciationExpense)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-emerald-50 border-t border-emerald-200 px-5 py-3.5 flex items-center justify-between tabular-nums">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-emerald-800 font-bold">
                    Laba Bersih Periode
                  </div>
                  <div className="text-xs font-semibold text-emerald-900">
                    Margin Bersih {fin.netMarginPct}%
                  </div>
                </div>
                <div className="font-extrabold text-lg text-emerald-900">
                  {formatRupiah(fin.netProfit)}
                </div>
              </div>
            </div>

            {/* Neraca Keuangan */}
            <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden flex flex-col justify-between print-clean">
              <div>
                <div className="bg-stone-50 border-b border-stone-200 px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-stone-900">Neraca Keuangan</h4>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Posisi Aktiva vs Kewajiban & Ekuitas Pemilik
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    Selisih {formatRupiah(fin.balanceDifference)}
                  </span>
                </div>

                <div className="p-5 space-y-5 text-xs tabular-nums">
                  <div className="space-y-2">
                    <div className="font-bold text-stone-700 text-[11px] uppercase tracking-wide border-b border-emerald-500 pb-1">
                      Aktiva (Aset)
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Kas & Saldo Bank / QRIS</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.cashBalance)}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Persediaan Bahan Mentah ({formatGram(fin.invSummary.totalRemainGram)})</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.invSummary.totalRawAssetValue)}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Persediaan Etalase Resto ({fin.invSummary.totalEtalaseRemainQty} porsi matang)</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.invSummary.totalEtalaseAssetValue)}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Harga Perolehan Aset Tetap</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.fixedAssetsCostTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-red-600">
                      <span>Akumulasi Penyusutan Aset</span>
                      <span>- {formatRupiah(fin.fixedAssetsAccumDepTotal)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-950 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-xl">
                      <span>Total Aktiva</span>
                      <span>{formatRupiah(fin.totalAssets)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-stone-200">
                    <div className="font-bold text-stone-700 text-[11px] uppercase tracking-wide border-b border-emerald-500 pb-1">
                      Pasiva (Kewajiban & Ekuitas)
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Utang Usaha Supplier</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.totalLiabilities)}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Modal Pemilik ({state.settings.ownerName})</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(fin.ownerCapital)}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Laba Ditahan / Berjalan</span>
                      <span className="font-bold text-emerald-800">
                        {formatRupiah(fin.cumulativeNetProfit)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-emerald-50 border-t border-emerald-200 px-5 py-3.5 flex items-center justify-between tabular-nums">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-emerald-800 font-bold">
                    Total Pasiva
                  </div>
                  <div className="text-xs text-emerald-700">
                    Selisih: {formatRupiah(fin.balanceDifference)}
                  </div>
                </div>
                <div className="font-extrabold text-lg text-emerald-900">
                  {formatRupiah(fin.totalPasiva)}
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible Audit HPP per Gram (Ringkas secara default agar halaman bersih) */}
          <div className="no-print bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAuditTable((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-stone-50/70 transition"
            >
              <div>
                <h4 className="font-bold text-sm text-stone-900">
                  Audit Detail Pemakaian & Persediaan ({state.ingredients.length} SKU Bahan Baku)
                </h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Klik untuk membuka rincian HPP per bahan baku (juga tersedia di unduhan Excel).
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                {showAuditTable ? (
                  <>
                    Tutup Rincian <ChevronUp className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Lihat Rincian <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </span>
            </button>

            {showAuditTable && (
              <div className="px-5 pb-5 pt-2 border-t border-stone-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 bg-stone-100 p-1 rounded-xl text-[11px] font-semibold">
                    {(
                      [
                        { id: 'ALL', label: 'Semua Unit' },
                        { id: 'CAFE', label: 'Unit Kafe' },
                        { id: 'RESTO', label: 'Unit Resto' },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setAuditUnitFilter(u.id)}
                        className={`px-2.5 py-1 rounded-lg transition ${
                          auditUnitFilter === u.id
                            ? 'bg-white text-stone-900 shadow-2xs'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Cari kode/nama bahan..."
                      className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50 focus:bg-white"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-stone-50">
                      <tr className="border-b border-stone-200 text-stone-500">
                        <th className="py-2 px-3 font-medium">Bahan Baku</th>
                        <th className="py-2 px-3 font-medium text-right">Harga / Unit</th>
                        <th className="py-2 px-3 font-medium text-right">Terpakai</th>
                        <th className="py-2 px-3 font-medium text-right">HPP Keluar</th>
                        <th className="py-2 px-3 font-medium text-right">Sisa Gudang</th>
                        <th className="py-2 px-3 font-medium text-right">Nilai Persediaan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 tabular-nums">
                      {filteredAuditIngredients.map((ing) => {
                        const rem = getRemainingGram(ing);
                        return (
                          <tr key={ing.id} className="hover:bg-stone-50">
                            <td className="py-2.5 px-3 font-semibold text-stone-800">
                              {ing.code} · {ing.name}
                            </td>
                            <td className="py-2.5 px-3 text-right text-stone-600">
                              Rp {Math.round(ing.costPerGram)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-green-700 font-medium">
                              {formatGram(ing.usedGram, ing.unit)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-green-900">
                              {formatRupiah(ing.usedGram * ing.costPerGram)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-medium">
                              {formatGram(rem, ing.unit)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-800">
                              {formatRupiah(rem * ing.costPerGram)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtab 2: Laporan Arus Kas */}
      {subTab === 'arus_kas' && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4 text-xs">
          <div>
            <h3 className="font-bold text-sm text-stone-900">Laporan Arus Kas</h3>
            <p className="text-stone-500">
              Pemisahan arus kas dari aktivitas Operasional, Investasi, dan Pendanaan.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
            <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-2">
              <div className="font-bold text-stone-800">1. Operasional</div>
              <div className="flex justify-between">
                <span>Kas Masuk</span>
                <span className="text-emerald-700 font-bold">{formatRupiah(fin.operatingCashIn)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kas Keluar</span>
                <span className="text-red-700 font-bold">-{formatRupiah(fin.operatingCashOut)}</span>
              </div>
              <div className="flex justify-between font-bold pt-2 border-t border-stone-200">
                <span>Bersih</span>
                <span>{formatRupiah(fin.netOperatingCashFlow)}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-2">
              <div className="font-bold text-stone-800">2. Investasi Aset</div>
              <div className="flex justify-between">
                <span>Kas Masuk</span>
                <span className="text-emerald-700 font-bold">{formatRupiah(fin.investingCashIn)}</span>
              </div>
              <div className="flex justify-between">
                <span>Pembelian Aset</span>
                <span className="text-red-700 font-bold">-{formatRupiah(fin.investingCashOut)}</span>
              </div>
              <div className="flex justify-between font-bold pt-2 border-t border-stone-200">
                <span>Bersih</span>
                <span>{formatRupiah(fin.netInvestingCashFlow)}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-2">
              <div className="font-bold text-stone-800">3. Pendanaan Modal</div>
              <div className="flex justify-between">
                <span>Setoran Modal</span>
                <span className="text-emerald-700 font-bold">{formatRupiah(fin.financingCashIn)}</span>
              </div>
              <div className="flex justify-between">
                <span>Penarikan Modal</span>
                <span className="text-red-700 font-bold">-{formatRupiah(fin.financingCashOut)}</span>
              </div>
              <div className="flex justify-between font-bold pt-2 border-t border-stone-200">
                <span>Bersih</span>
                <span>{formatRupiah(fin.netFinancingCashFlow)}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-stone-900 text-white flex flex-wrap items-center justify-between gap-3 tabular-nums">
            <div>
              <div className="text-[11px] text-stone-300">Perubahan Kas Periode</div>
              <div className="font-bold text-base text-emerald-300">
                {formatRupiah(fin.netCashChange)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-stone-300">Saldo Kas Akhir</div>
              <div className="font-bold text-base text-emerald-300">
                {formatRupiah(fin.cashBalance)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtab 3: Buku Kas Harian */}
      {subTab === 'buku_kas' && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-stone-900">
              Buku Kas Harian ({fin.ledger.filter((r) => ledgerTypeFilter === 'ALL' || r.type === ledgerTypeFilter).length} Transaksi)
            </h4>
            <div className="inline-flex items-center gap-1 bg-stone-100 p-1 rounded-xl text-[11px] font-semibold">
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'INCOME', label: 'Kas Masuk' },
                  { id: 'EXPENSE', label: 'Kas Keluar' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLedgerTypeFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    ledgerTypeFilter === f.id
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2.5 px-3 font-medium">Waktu</th>
                  <th className="py-2.5 px-3 font-medium">Kategori</th>
                  <th className="py-2.5 px-3 font-medium">Keterangan</th>
                  <th className="py-2.5 px-3 font-medium">Metode</th>
                  <th className="py-2.5 px-3 font-medium text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {fin.ledger
                  .filter((row) => ledgerTypeFilter === 'ALL' || row.type === ledgerTypeFilter)
                  .map((row) => {
                  const isInc = row.type === 'INCOME';
                  return (
                    <tr key={row.id} className="hover:bg-stone-50">
                      <td className="py-2.5 px-3 text-stone-500">{row.time}</td>
                      <td className="py-2.5 px-3 font-semibold text-stone-800">{row.category}</td>
                      <td className="py-2.5 px-3 text-stone-700">{row.desc}</td>
                      <td className="py-2.5 px-3 text-stone-500">{row.method}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                          isInc ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {isInc ? '+ ' : '- '}
                        {formatRupiah(row.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subtab 4: Aset Tetap & Penyusutan */}
      {subTab === 'aset' && (() => {
        const totalAcquisitionCost = fin.assetComputations.reduce((s, x) => s + x.asset.cost, 0);
        const totalAccumulatedDep = fin.assetComputations.reduce(
          (s, x) => s + x.calc.accumulatedTotal,
          0
        );
        const totalBookValue = fin.assetComputations.reduce(
          (s, x) => s + x.calc.currentBookValue,
          0
        );
        const depRatio =
          totalAcquisitionCost > 0
            ? Math.min(100, Math.round((totalAccumulatedDep / totalAcquisitionCost) * 100))
            : 0;

        return (
          <div className="space-y-5">
            {/* Ringkasan KPI Aset Tetap */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
                <div className="text-[11px] font-medium text-stone-500">Total Harga Perolehan</div>
                <div className="text-lg font-extrabold text-stone-900 mt-1 tabular-nums">
                  {formatRupiah(totalAcquisitionCost)}
                </div>
                <div className="text-[11px] text-stone-400 mt-0.5">
                  {fin.assetComputations.length} aset tetap aktif
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
                <div className="text-[11px] font-medium text-stone-500">Akumulasi Penyusutan</div>
                <div className="text-lg font-extrabold text-amber-700 mt-1 tabular-nums">
                  {formatRupiah(totalAccumulatedDep)}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{ width: `${depRatio}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-stone-500 tabular-nums">
                    {depRatio}%
                  </span>
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
                <div className="text-[11px] font-medium text-stone-500">Nilai Buku Saat Ini</div>
                <div className="text-lg font-extrabold text-emerald-800 mt-1 tabular-nums">
                  {formatRupiah(totalBookValue)}
                </div>
                <div className="text-[11px] text-emerald-700/80 mt-0.5">
                  Nilai aset bersih tercatat
                </div>
              </div>
              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                <div className="text-[11px] font-semibold text-emerald-900">Beban Susut / Bulan</div>
                <div className="text-lg font-extrabold text-emerald-900 mt-1 tabular-nums">
                  {formatRupiah(fin.fullMonthlyDepreciation)}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">
                  Otomatis masuk Laba Rugi
                </div>
              </div>
            </div>

            {/* Tabel Daftar Aset Tetap */}
            <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-stone-900">
                    Daftar Aset Tetap &amp; Penyusutan
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Klik baris aset untuk melihat grafik proyeksi penyusutan, atau klik tombol metode untuk mengubah metode perhitungan.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 text-[11px] font-semibold">
                  {fin.assetComputations.length} Aset Terdaftar
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                      <th className="py-3 px-4 font-semibold">Aset</th>
                      <th className="py-3 px-3 font-semibold">Kategori</th>
                      <th className="py-3 px-3 font-semibold text-right">Harga Beli</th>
                      <th className="py-3 px-3 font-semibold text-right">Residu</th>
                      <th className="py-3 px-3 font-semibold text-center">Umur</th>
                      <th className="py-3 px-3 font-semibold text-center">Progres Susut</th>
                      <th className="py-3 px-3 font-semibold text-right">Susut / Bln</th>
                      <th className="py-3 px-3 font-semibold text-right">Nilai Buku</th>
                      <th className="py-3 px-4 font-semibold text-center">Metode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 tabular-nums">
                    {fin.assetComputations.map(({ asset, calc }) => {
                      const depreciable = Math.max(1, asset.cost - asset.residualValue);
                      const pct = Math.min(
                        100,
                        Math.round((calc.accumulatedTotal / depreciable) * 100)
                      );
                      const isSelected = selectedChartAssetId === asset.id;

                      return (
                        <tr
                          key={asset.id}
                          onClick={() => setSelectedChartAssetId(asset.id)}
                          className={`cursor-pointer transition-colors hover:bg-emerald-50/40 ${
                            isSelected ? 'bg-emerald-50/70' : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-1.5 h-6 rounded-full shrink-0 ${
                                  isSelected ? 'bg-emerald-600' : 'bg-stone-200'
                                }`}
                              />
                              <div>
                                <div className="font-semibold text-stone-900">
                                  <span className="text-stone-400 font-mono mr-1">{asset.code}</span>
                                  {asset.name}
                                </div>
                                <div className="text-[11px] text-stone-400">
                                  Perolehan: {asset.acquisitionDate}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-[11px] font-medium">
                              {asset.category}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-medium text-stone-800">
                            {formatRupiah(asset.cost)}
                          </td>
                          <td className="py-3 px-3 text-right text-stone-500">
                            {formatRupiah(asset.residualValue)}
                          </td>
                          <td className="py-3 px-3 text-center text-stone-700">
                            {asset.usefulLifeYears} thn
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5 min-w-[84px]">
                              <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-600 rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-semibold text-stone-500 w-7 text-right">
                                {pct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-amber-700">
                            {formatRupiah(calc.monthlyDepreciation)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-emerald-800">
                            {formatRupiah(calc.currentBookValue)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              title="Klik untuk ganti metode penyusutan"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleAssetMethod(asset.id);
                              }}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                                asset.method === 'STRAIGHT_LINE'
                                  ? 'bg-stone-100 border-stone-300 text-stone-700 hover:bg-stone-200'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                              }`}
                            >
                              {asset.method === 'STRAIGHT_LINE' ? 'Garis Lurus' : 'Saldo Menurun 2x'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Grafik Proyeksi Penyusutan Aset Terpilih */}
            {chartAsset && (
              <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                      Proyeksi Nilai Buku &amp; Penyusutan Tahunan
                    </div>
                    <div className="text-sm font-bold text-stone-900 mt-0.5">
                      {chartAsset.code} · {chartAsset.name}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                    {chartAsset.method === 'STRAIGHT_LINE'
                      ? 'Metode Garis Lurus'
                      : 'Metode Saldo Menurun 2x'}
                  </span>
                </div>
                <AssetDepreciationChart asset={chartAsset} />
              </div>
            )}
          </div>
        );
      })()}

      {/* Modals for Add Ledger / Add Asset */}
      {modalMode === 'ledger' && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Catat Transaksi Buku Kas</h3>
              <button
                type="button"
                onClick={() => {
                  setModalMode(null);
                  setFinFormError('');
                }}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!finDesc.trim()) {
                  setFinFormError('Keterangan transaksi wajib diisi.');
                  return;
                }
                if (finAmount < 1000) {
                  setFinFormError('Nominal minimal Rp 1.000.');
                  return;
                }
                onAddLedgerEntry({
                  type: finType,
                  category: finCat,
                  flowGroup: finFlow,
                  desc: finDesc.trim(),
                  amount: finAmount,
                  method: finMethod,
                });
                setFinDesc('');
                setFinFormError('');
                setModalMode(null);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={finType}
                  onChange={(e) => setFinType(e.target.value as 'INCOME' | 'EXPENSE')}
                  className="px-3 py-2 border border-stone-300 rounded-xl bg-white font-semibold"
                >
                  <option value="EXPENSE">Kas Keluar</option>
                  <option value="INCOME">Kas Masuk</option>
                </select>
                <select
                  value={finFlow}
                  onChange={(e) => setFinFlow(e.target.value as CashFlowCategory)}
                  className="px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="OPERASIONAL">Operasional</option>
                  <option value="PENDANAAN">Pendanaan Modal</option>
                  <option value="INVESTASI">Investasi</option>
                </select>
              </div>
              <select
                value={finCat}
                onChange={(e) => setFinCat(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
              >
                <option value="Operasional & Utilitas">Operasional & Utilitas (Listrik, Gas, Wi-Fi)</option>
                <option value="Gaji & Upah Staf">Gaji & Shift Pegawai</option>
                <option value="Sewa Tempat">Beban Sewa</option>
                <option value="Kemasan & Perlengkapan">Kemasan & Perlengkapan</option>
                <option value="Pemasaran & Promosi">Pemasaran & Lainnya</option>
                <option value="Penjualan Offline">Penjualan Offline</option>
                <option value="Modal Pemilik">Modal Pemilik</option>
              </select>
              <input
                type="text"
                required
                value={finDesc}
                onChange={(e) => {
                  setFinDesc(e.target.value);
                  setFinFormError('');
                }}
                placeholder="Keterangan transaksi..."
                className={`w-full px-3 py-2 border rounded-xl ${
                  finFormError ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                }`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={finAmount}
                  onChange={(e) => {
                    setFinAmount(Number(e.target.value));
                    setFinFormError('');
                  }}
                  className={`px-3 py-2 border rounded-xl ${
                    finFormError ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                  }`}
                />
                <select
                  value={finMethod}
                  onChange={(e) => setFinMethod(e.target.value)}
                  className="px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="Tunai / Kas">Tunai — Kas Usaha / Laci Kasir</option>
                  <option value="Tunai (Kas Pribadi / Owner)">Tunai — Kas Pribadi / Kas Owner</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                </select>
              </div>
              {finFormError && <p className="text-[11px] text-red-600">{finFormError}</p>}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalMode(null);
                    setFinFormError('');
                  }}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Simpan Jurnal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalMode === 'asset' && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Tambah Aset Tetap</h3>
              <button
                type="button"
                onClick={() => {
                  setModalMode(null);
                  setAstFormError('');
                }}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!astName.trim()) {
                  setAstFormError('Nama aset wajib diisi.');
                  return;
                }
                if (astCost < 100000) {
                  setAstFormError('Harga beli minimal Rp 100.000.');
                  return;
                }
                setAstFormError('');
                onAddFixedAsset({
                  code: astCode,
                  name: astName.trim(),
                  category: astCat,
                  acquisitionDate: astDate,
                  cost: astCost,
                  residualValue: astRes,
                  usefulLifeYears: astLife,
                  method: astMethod,
                  paidWithCash: astPaidCash,
                });
                setAstName('');
                setAstCode(`AST-0${state.fixedAssets.length + 2}`);
                setModalMode(null);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={astCode}
                  onChange={(e) => setAstCode(e.target.value)}
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
                <input
                  type="text"
                  required
                  value={astName}
                  onChange={(e) => {
                    setAstName(e.target.value);
                    setAstFormError('');
                  }}
                  placeholder="Nama Aset"
                  className={`col-span-2 px-3 py-2 border rounded-xl ${
                    astFormError ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                  }`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={astCat}
                  onChange={(e) => setAstCat(e.target.value as AssetCategory)}
                  className="px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="Peralatan Dapur">Peralatan Dapur</option>
                  <option value="Elektronik/Kasir">Elektronik/Kasir</option>
                  <option value="Furnitur">Furnitur</option>
                </select>
                <input
                  type="date"
                  value={astDate}
                  onChange={(e) => setAstDate(e.target.value)}
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-stone-500">Harga Beli</label>
                  <input
                    type="number"
                    min={100000}
                    step={100000}
                    value={astCost}
                    onChange={(e) => {
                      setAstCost(Number(e.target.value));
                      setAstFormError('');
                    }}
                    className={`w-full px-2.5 py-2 border rounded-xl ${
                      astFormError ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500">Residu</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={astRes}
                    onChange={(e) => setAstRes(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500">Umur (Thn)</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={astLife}
                    onChange={(e) => setAstLife(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>
              <select
                value={astMethod}
                onChange={(e) => setAstMethod(e.target.value as DepreciationMethod)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
              >
                <option value="STRAIGHT_LINE">Garis Lurus (Straight-Line)</option>
                <option value="DOUBLE_DECLINING">Saldo Menurun Ganda (2x)</option>
              </select>
              <label className="flex items-center gap-2 text-[11px] text-stone-600">
                <input
                  type="checkbox"
                  checked={astPaidCash}
                  onChange={(e) => setAstPaidCash(e.target.checked)}
                />
                Pembelian tunai / transfer dari kas usaha
              </label>
              {astFormError && <p className="text-[11px] text-red-600">{astFormError}</p>}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalMode(null);
                    setAstFormError('');
                  }}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Simpan Aset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
