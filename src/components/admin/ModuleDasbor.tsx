import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  ChefHat,
  CircleDollarSign,
  Cpu,
  Receipt,
  Scale,
  Send,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  computeFinancialStatements,
  computeOrderGramAndHPP,
  formatGram,
  formatRupiah,
  getRemainingGram,
} from '../../lib/accounting';
import {
  extractApiError,
  fetchDataSciencePredictions,
  fetchGenAiHistory,
  requestGenAiRecommendation,
} from '../../lib/apiClient';
import { FinanceBarChart } from '../Charts';
import { OwnerChat } from './OwnerChat';
import type {
  AdminModuleKey,
  AiInsightRecord,
  AppState,
  DataSciencePredictions,
  MenuCategory,
  OrderStatus,
  PeriodFilter,
  UserRole,
} from '../../types';

interface ModuleDasborProps {
  state: AppState;
  role: UserRole;
  onNavigate: (tab: AdminModuleKey) => void;
  onUpdateOrderStatus: (orderId: string, nextStatus: OrderStatus) => void;
}

function MiniSparkline({ color, points }: { color: string; points: string }) {
  return (
    <svg viewBox="0 0 64 28" className="w-16 h-7 shrink-0 overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function ModuleDasbor({
  state,
  role,
  onNavigate,
  onUpdateOrderStatus,
}: ModuleDasborProps) {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [topMenuCat, setTopMenuCat] = useState<'Semua' | MenuCategory>('Semua');
  const [recentChannel, setRecentChannel] = useState<'ALL' | 'Mobile Self-Order' | 'POS Walk-in'>(
    'ALL'
  );

  // Integrasi Data Science & Gen AI Backend
  const [dsData, setDsData] = useState<DataSciencePredictions | null>(state.dsInsights || null);
  const [dsError, setDsError] = useState('');
  const [aiHistory, setAiHistory] = useState<AiInsightRecord[]>(state.aiHistory || []);
  const [aiPrompt, setAiPrompt] = useState('Menu apa yang paling potensial untuk promo minggu ini?');
  const [aiFocus, setAiFocus] = useState<'sales' | 'stock' | 'promo' | 'finance'>('sales');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pred, hist] = await Promise.all([
          fetchDataSciencePredictions(),
          fetchGenAiHistory(),
        ]);
        if (active) {
          setDsData(pred);
          setAiHistory(hist);
          setDsError('');
        }
      } catch (err) {
        if (active) setDsError(extractApiError(err, 'Gagal memuat prediksi Data Science.'));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAskGenAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await requestGenAiRecommendation({
        prompt: aiPrompt.trim(),
        focus: aiFocus,
      });
      setAiHistory(res.history);
      setAiPrompt('');
    } catch (err) {
      setAiError(extractApiError(err, 'Layanan Gen AI gagal merespons.'));
    } finally {
      setAiLoading(false);
    }
  };
  const fin = computeFinancialStatements(state, period);
  const canViewFinance = role === 'PEMILIK';

  const todayIncome = state.ledger
    .filter((l) => l.period === 'today' && l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL')
    .reduce((a, b) => a + b.amount, 0);
  const todayOpex = state.ledger
    .filter(
      (l) =>
        l.period === 'today' &&
        l.type === 'EXPENSE' &&
        l.flowGroup === 'OPERASIONAL' &&
        l.category !== 'Belanja Stok Bahan Baku' &&
        l.category !== 'Pelunasan Utang Supplier'
    )
    .reduce((a, b) => a + b.amount, 0);
  const todayCOGS = state.orders
    .filter((o) => o.period === 'today')
    .reduce((a, o) => a + computeOrderGramAndHPP(o, state.menus, state.ingredients).totalHPP, 0);

  const sortedMenus = useMemo(() => {
    return [...state.menus]
      .filter((m) => topMenuCat === 'Semua' || m.category === topMenuCat)
      .sort((a, b) => b.soldCount - a.soldCount)
      .slice(0, 5);
  }, [state.menus, topMenuCat]);
  const maxSold = sortedMenus[0]?.soldCount || 1;

  const recentOrders = useMemo(() => {
    return fin.orders
      .filter((o) => recentChannel === 'ALL' || o.channel === recentChannel)
      .slice(0, 5);
  }, [fin.orders, recentChannel]);

  const lowStockItems = state.ingredients.filter((i) => getRemainingGram(i) <= i.minGram);
  const activeOrdersCount = state.orders.filter((o) => o.status !== 'Selesai').length;

  return (
    <div className="space-y-5">
      {/* 4 Clean KPI Cards with Pastel Icons & Mini Sparklines (anti-potong di zoom 150%) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-500">Penjualan Bersih</p>
            </div>
            <MiniSparkline color="#10b981" points="2,22 14,18 26,20 38,10 50,12 62,4" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {formatRupiah(fin.netRevenue)}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
              Kotor {formatRupiah(fin.grossRevenue)}
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-500">HPP Bahan Baku</p>
            </div>
            <MiniSparkline color="#0284c7" points="2,20 14,16 26,19 38,13 50,15 62,7" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {formatRupiah(fin.totalCOGS)}
            </p>
            <p className="text-[11px] text-sky-700 font-semibold mt-0.5">
              {formatGram(fin.invSummary.totalUsedGram)} terpakai
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-500">
                {canViewFinance ? 'Laba Bersih' : 'Diskon Promo'}
              </p>
            </div>
            <MiniSparkline color="#f59e0b" points="2,24 14,15 26,18 38,9 50,11 62,3" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {canViewFinance ? formatRupiah(fin.netProfit) : formatRupiah(fin.promoDiscounts)}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
              {canViewFinance
                ? `Margin ${fin.netMarginPct}% · Susut ${formatRupiah(fin.depreciationExpense)}`
                : `${fin.orders.filter((o) => o.promoCode !== 'NONE').length} order pakai voucher`}
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                <CircleDollarSign className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-500">Saldo Kas &amp; Antrean</p>
            </div>
            <MiniSparkline color="#8b5cf6" points="2,18 14,21 26,14 38,16 50,8 62,5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {canViewFinance ? formatRupiah(fin.cashBalance) : `${activeOrdersCount} Antrean`}
            </p>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
              {activeOrdersCount} aktif · {fin.orders.length} transaksi
            </p>
          </div>
        </div>
      </div>

      {/* Main Analytics + Menu Terlaris */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200/75 shadow-2xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Ringkasan Penjualan &amp; Beban</h3>
                <p className="text-[11px] text-slate-500">
                  Perbandingan omzet, HPP bahan baku, dan beban operasional
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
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
                  onClick={() => setPeriod(p.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    period === p.id
                      ? 'bg-[#0D945B] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <FinanceBarChart todayIncome={todayIncome} todayCOGS={todayCOGS} todayOpex={todayOpex} />
        </div>

        {/* Menu Terlaris with Product Thumbnails */}
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-200/75 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Trophy className="w-4 h-4" />
              </span>
              Menu Terlaris
            </h3>
            <div className="flex items-center gap-2">
              <select
                value={topMenuCat}
                onChange={(e) => setTopMenuCat(e.target.value as 'Semua' | MenuCategory)}
                className="text-[11px] font-semibold bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-none"
              >
                <option value="Semua">Semua</option>
                <option value="Coffee">Coffee</option>
                <option value="Milk Base">Milk Base</option>
                <option value="Juice">Juice</option>
                <option value="Mocktail">Mocktail</option>
                <option value="Tea">Tea</option>
                <option value="Dessert">Dessert</option>
                <option value="Makanan">Makanan</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {sortedMenus.map((m) => {
              const pct = Math.min(100, Math.round((m.soldCount / maxSold) * 100));
              return (
                <div key={m.id} className="flex items-center gap-3">
                  <img
                    src={m.image}
                    alt={m.name}
                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 truncate">{m.name}</span>
                      <span className="font-bold text-slate-600 shrink-0 tabular-nums text-[11px]">
                        {m.soldCount} porsi
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0D945B] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Pesanan Terbaru + Stok & Panduan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200/75 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </span>
              Pesanan Terbaru
            </h3>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px]">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'Mobile Self-Order', label: 'Mobile' },
                    { id: 'POS Walk-in', label: 'Kasir POS' },
                  ] as const
                ).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setRecentChannel(ch.id)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      recentChannel === ch.id
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('transaksi')}
                className="text-xs font-semibold text-[#0D945B] hover:text-emerald-800 inline-flex items-center gap-1"
              >
                Lihat Semua <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400">
                  <th className="py-2.5 px-2 font-medium">Kode Order</th>
                  <th className="py-2.5 px-2 font-medium">Pelanggan</th>
                  <th className="py-2.5 px-2 font-medium">Menu</th>
                  <th className="py-2.5 px-2 font-medium">Waktu</th>
                  <th className="py-2.5 px-2 font-medium text-right">Total</th>
                  <th className="py-2.5 px-2 font-medium text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {recentOrders.map((ord) => {
                  const displayOrderId = ord.id.startsWith('#') ? ord.id : `#${ord.id}`;
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-2 font-bold text-slate-900">{displayOrderId}</td>
                      <td className="py-2.5 px-2 text-slate-700 font-medium">{ord.customer}</td>
                      <td className="py-2.5 px-2 text-slate-600">
                        {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                      </td>
                      <td className="py-2.5 px-2 text-slate-500">{ord.time}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-slate-900">
                        {formatRupiah(ord.total)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <select
                          value={ord.status}
                          onChange={(e) =>
                            onUpdateOrderStatus(ord.id, e.target.value as OrderStatus)
                          }
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none ${
                            ord.status === 'Selesai'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : ord.status === 'Diproses'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          <option value="Baru">Baru</option>
                          <option value="Diproses">Diproses</option>
                          <option value="Selesai">Selesai</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Stock Alert + Brand Growth Card */}
        <div className="lg:col-span-4 space-y-4 flex flex-col justify-between">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/75 shadow-2xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  lowStockItems.length > 0
                    ? 'bg-red-50 text-red-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {lowStockItems.length > 0
                    ? `${lowStockItems.length} Bahan Mendekati Minimum`
                    : 'Stok Bahan Baku Aman'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {lowStockItems.length > 0
                    ? lowStockItems.map((i) => i.name).join(', ')
                    : `Seluruh ${state.ingredients.length} SKU aman`}
                </div>
              </div>
            </div>
            {(role === 'PEMILIK' || role === 'DAPUR') && (
              <button
                type="button"
                onClick={() => onNavigate('produk_inventori')}
                className="text-xs font-semibold text-[#0D945B] hover:underline shrink-0"
              >
                Cek Stok →
              </button>
            )}
          </div>

          <div className="bg-gradient-to-br from-emerald-50 via-[#F0FBF6] to-white p-5 rounded-2xl border border-emerald-200/80 shadow-2xs flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#0D945B] flex items-center justify-center shrink-0">
                <ChefHat className="w-6 h-6" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-0.5">
                  <Sparkles className="w-3 h-3" /> Operasional Terpadu
                </div>
                <h4 className="font-bold text-sm text-slate-900 leading-snug">
                  Terus berkembang bersama {state.settings.name}!
                </h4>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Kelola stok gramasi, etalase resto, dan pembukuan keuangan otomatis lebih rapi.
                </p>
              </div>
            </div>

            {canViewFinance ? (
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="w-full py-2.5 rounded-xl bg-[#0D945B] hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-xs"
              >
                Lihat Laporan Keuangan <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('transaksi')}
                className="w-full py-2.5 rounded-xl bg-[#0D945B] hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-xs"
              >
                Buka Antrean Transaksi <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Integrasi Data Science & Gen AI (Akses via Backend Express + Riwayat DB) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Panel Hasil Tim Data Science */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/75 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <Cpu className="w-4 h-4" />
              </span>
              Prediksi Data Science (7 Hari)
            </h3>
            {dsData && (
              <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                {dsData.modelVersion}
              </span>
            )}
          </div>

          {dsError ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {dsError}
            </div>
          ) : !dsData ? (
            <div className="text-xs text-slate-400 py-4">Memuat prediksi model Data Science...</div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                {dsData.demandForecast.slice(0, 4).map((f) => (
                  <div
                    key={f.menuId}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{f.menuName}</div>
                      <div className="text-[10px] text-slate-500">
                        Confidence {Math.round(f.confidence * 100)}% · Tren: {f.trend}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold tabular-nums">
                      ~{f.predictedQtyNext7d} porsi
                    </span>
                  </div>
                ))}
              </div>
              {dsData.restockAlerts && dsData.restockAlerts.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900">
                  <strong>Rekomendasi Restock DS:</strong>{' '}
                  {dsData.restockAlerts
                    .slice(0, 2)
                    .map((r) => `${r.ingName} (±${r.daysUntilEmpty} hari lagi)`)
                    .join(', ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Panel Asisten Gen AI (Via Backend /api/v1/ai/recommendations) */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/75 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-emerald-50 text-[#0D945B] flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </span>
              Asisten Bisnis Gen AI (Backend + Riwayat DB)
            </h3>
            <span className="text-[10px] text-slate-500">
              {aiHistory.length} riwayat tersimpan
            </span>
          </div>

          <form onSubmit={handleAskGenAi} className="flex flex-wrap gap-2 text-xs">
            <select
              value={aiFocus}
              onChange={(e) =>
                setAiFocus(e.target.value as 'sales' | 'stock' | 'promo' | 'finance')
              }
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-700"
            >
              <option value="sales">Fokus: Penjualan</option>
              <option value="stock">Fokus: Stok</option>
              <option value="promo">Fokus: Promo</option>
              <option value="finance">Fokus: Keuangan</option>
            </select>
            <input
              type="text"
              required
              minLength={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Tanya insight bisnis atau rekomendasi promo..."
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0D945B]"
            />
            <button
              type="submit"
              disabled={aiLoading}
              className="px-4 py-2 rounded-xl bg-[#0D945B] hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              {aiLoading ? 'Memproses...' : 'Tanya AI'}
            </button>
          </form>

          {aiError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              ⚠️ {aiError}
            </div>
          )}

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {aiHistory.length === 0 ? (
              <div className="text-xs text-slate-400 italic py-3">
                Belum ada riwayat konsultasi Gen AI. Kirim pertanyaan pertama Anda di atas.
              </div>
            ) : (
              aiHistory.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="font-bold text-emerald-700 uppercase">{item.focus}</span>
                    <span>{item.provider}</span>
                  </div>
                  <div className="font-semibold text-slate-900">Q: {item.prompt}</div>
                  <p className="text-slate-600 leading-relaxed">{item.answer}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {role === 'PEMILIK' && <OwnerChat />}
    </div>
  );
}
