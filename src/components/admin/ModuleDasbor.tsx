import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ChefHat,
  CircleDollarSign,
  Cpu,
  Minus,
  Receipt,
  Scale,
  ShoppingBag,
  TrendingDown,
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
import { FinanceBarChart, type MonthlyFinanceBar } from '../Charts';
import { AsistenDapoer } from './AsistenDapoer';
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

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

interface ModuleDasborProps {
  state: AppState;
  role: UserRole;
  onNavigate: (tab: AdminModuleKey) => void;
  onUpdateOrderStatus: (orderId: string, nextStatus: OrderStatus) => void;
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

  const loadDsAndHistory = useCallback(async () => {
    setDsError('');
    try {
      const [pred, hist] = await Promise.all([
        fetchDataSciencePredictions(),
        fetchGenAiHistory(),
      ]);
      setDsData(pred);
      setAiHistory(hist);
    } catch (err) {
      setDsError(extractApiError(err, 'Gagal memuat prediksi Data Science.'));
    }
  }, []);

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

  const periodSoldByMenu = useMemo(() => {
    const map = new Map<string, number>();
    for (const ord of fin.orders) {
      for (const item of ord.items) {
        map.set(item.menuId, (map.get(item.menuId) || 0) + item.qty);
      }
    }
    return map;
  }, [fin.orders]);

  const sortedMenus = useMemo(() => {
    return [...state.menus]
      .filter((m) => topMenuCat === 'Semua' || m.category === topMenuCat)
      .map((m) => ({ ...m, periodSold: periodSoldByMenu.get(m.id) || 0 }))
      .sort((a, b) => b.periodSold - a.periodSold)
      .slice(0, 5);
  }, [state.menus, topMenuCat, periodSoldByMenu]);
  const maxSold = sortedMenus[0]?.periodSold || 1;

  const recentOrders = useMemo(() => {
    return fin.orders
      .filter((o) => recentChannel === 'ALL' || o.channel === recentChannel)
      .slice(0, 5);
  }, [fin.orders, recentChannel]);

  const lowStockItems = state.ingredients.filter((i) => getRemainingGram(i) <= i.minGram);
  const activeOrdersCount = state.orders.filter((o) => o.status !== 'Selesai').length;

  // Totals nyata per bulan kalender (kunci "YYYY-MM") dari createdAt asli di ledger & order —
  // dasar untuk rincian Mingguan/Bulanan/Tahunan di FinanceBarChart, bukan data fabrikasi.
  const monthlyTotalsMap = useMemo(() => {
    const map = new Map<string, { netRevenue: number; totalCOGS: number; totalOpex: number }>();
    const ensure = (iso: string) => {
      const d = new Date(iso);
      const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
      let v = map.get(key);
      if (!v) {
        v = { netRevenue: 0, totalCOGS: 0, totalOpex: 0 };
        map.set(key, v);
      }
      return v;
    };

    for (const l of state.ledger) {
      if (l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL') {
        ensure(l.createdAt).netRevenue += l.amount;
      } else if (
        l.type === 'EXPENSE' &&
        l.flowGroup === 'OPERASIONAL' &&
        l.category !== 'Belanja Stok Bahan Baku' &&
        l.category !== 'Pelunasan Utang Supplier'
      ) {
        ensure(l.createdAt).totalOpex += l.amount;
      }
    }
    for (const ord of state.orders) {
      const { totalHPP } = computeOrderGramAndHPP(ord, state.menus, state.ingredients);
      ensure(ord.createdAt).totalCOGS += totalHPP;
    }
    return map;
  }, [state.ledger, state.orders, state.menus, state.ingredients]);

  const today = useMemo(() => new Date(), []);

  // Bulanan: bulan berjalan + 3 bulan sebelumnya (selalu 4 bulan, walau sebagian kosong).
  const monthlySeries: MonthlyFinanceBar[] = useMemo(() => {
    const bars: MonthlyFinanceBar[] = [];
    for (let i = 3; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
      const totals = monthlyTotalsMap.get(key) || { netRevenue: 0, totalCOGS: 0, totalOpex: 0 };
      bars.push({ key, label: `${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`, ...totals });
    }
    return bars;
  }, [monthlyTotalsMap, today]);

  // Tahunan: Januari s.d. bulan berjalan tahun ini.
  const yearlySeries: MonthlyFinanceBar[] = useMemo(() => {
    const bars: MonthlyFinanceBar[] = [];
    for (let m = 0; m <= today.getMonth(); m++) {
      const key = `${today.getFullYear()}-${String(m).padStart(2, '0')}`;
      const totals = monthlyTotalsMap.get(key) || { netRevenue: 0, totalCOGS: 0, totalOpex: 0 };
      bars.push({ key, label: MONTH_SHORT[m], ...totals });
    }
    return bars;
  }, [monthlyTotalsMap, today]);

  // Mingguan: pecah bulan berjalan menjadi Minggu 1-4 berdasarkan createdAt asli.
  const weeklySeries: MonthlyFinanceBar[] = useMemo(() => {
    const weeks: MonthlyFinanceBar[] = [1, 2, 3, 4].map((w) => ({
      key: `w${w}`,
      label: `Minggu ${w}`,
      netRevenue: 0,
      totalCOGS: 0,
      totalOpex: 0,
    }));
    const weekIndexForDay = (day: number) => Math.min(4, Math.ceil(day / 7)) - 1;
    const inCurrentMonth = (d: Date) =>
      d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();

    for (const l of state.ledger) {
      const d = new Date(l.createdAt);
      if (!inCurrentMonth(d)) continue;
      const w = weeks[weekIndexForDay(d.getDate())];
      if (l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL') {
        w.netRevenue += l.amount;
      } else if (
        l.type === 'EXPENSE' &&
        l.flowGroup === 'OPERASIONAL' &&
        l.category !== 'Belanja Stok Bahan Baku' &&
        l.category !== 'Pelunasan Utang Supplier'
      ) {
        w.totalOpex += l.amount;
      }
    }
    for (const ord of state.orders) {
      const d = new Date(ord.createdAt);
      if (!inCurrentMonth(d)) continue;
      const { totalHPP } = computeOrderGramAndHPP(ord, state.menus, state.ingredients);
      weeks[weekIndexForDay(d.getDate())].totalCOGS += totalHPP;
    }
    return weeks;
  }, [state.ledger, state.orders, state.menus, state.ingredients, today]);

  const chartBreakdownSeries =
    period === 'week' ? weeklySeries : period === 'month' ? monthlySeries : period === 'year' ? yearlySeries : undefined;

  return (
    <div className="space-y-5">
      {/* Ringkasan utama: 4 kartu statistik terpisah */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">Penjualan Bersih</p>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {formatRupiah(fin.netRevenue)}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
              Kotor {formatRupiah(fin.grossRevenue)}
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">HPP Bahan Baku</p>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {formatRupiah(fin.totalCOGS)}
            </p>
            <p className="text-[11px] text-sky-700 font-semibold mt-0.5">
              {formatGram(fin.invSummary.totalUsedGram)} terpakai
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">
              {canViewFinance ? 'Laba Bersih' : 'Diskon Promo'}
            </p>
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

        <div className="bg-white p-4 rounded-2xl border border-slate-200/75 flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <CircleDollarSign className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">Saldo Kas &amp; Antrean</p>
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
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200/75 flex flex-col justify-between">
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

          <FinanceBarChart
            netRevenue={fin.netRevenue}
            totalCOGS={fin.totalCOGS}
            totalOpex={fin.totalCashOpex}
            period={period}
            monthlySeries={chartBreakdownSeries}
          />
        </div>

        {/* Menu Terlaris with Product Thumbnails */}
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-200/75 space-y-4">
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
              const pct = Math.min(100, Math.round((m.periodSold / maxSold) * 100));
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
                        {m.periodSold} porsi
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
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200/75">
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
                      <td className="py-2.5 px-2 text-right font-bold text-slate-900 whitespace-nowrap">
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
          <div className="bg-white p-4 rounded-2xl border border-slate-200/75 flex items-center justify-between gap-3">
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

          <div className="bg-gradient-to-br from-emerald-50 via-[#F0FBF6] to-white p-5 rounded-2xl border border-emerald-200/80 flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#0D945B] flex items-center justify-center shrink-0">
                <ChefHat className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 leading-snug">
                  {canViewFinance ? 'Laporan Keuangan' : 'Antrean Pesanan'}
                </h4>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  {canViewFinance
                    ? 'Buku kas, laba rugi, arus kas, neraca, dan aset tetap dari transaksi yang tercatat.'
                    : 'Pesanan yang menunggu diproses beserta statusnya.'}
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
                Buka Antrean Pesanan <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Prediksi Tren (Data Science Backend) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-12 bg-white p-5 rounded-2xl border border-slate-200/75 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <Cpu className="w-4 h-4" />
              </span>
              Prediksi Tren
            </h3>
            {dsData && (
              <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                Model {dsData.modelVersion}
              </span>
            )}
          </div>

          {dsError ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between gap-2">
              <span>{dsError}</span>
              <button
                type="button"
                onClick={loadDsAndHistory}
                className="shrink-0 font-semibold text-red-700 hover:text-red-900 underline"
              >
                Coba Lagi
              </button>
            </div>
          ) : !dsData ? (
            <div className="text-xs text-slate-400 py-4">Memuat prediksi model Data Science...</div>
          ) : dsData.demandForecast.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">
              Belum ada cukup data transaksi untuk membuat prediksi tren.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400">
                      <th className="py-2.5 px-2 font-medium">Menu</th>
                      <th className="py-2.5 px-2 font-medium text-right">Prediksi (7 hari)</th>
                      <th className="py-2.5 px-2 font-medium text-right">Confidence</th>
                      <th className="py-2.5 px-2 font-medium text-center">Tren</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {dsData.demandForecast.slice(0, 4).map((f) => {
                      const trendMeta =
                        f.trend === 'naik'
                          ? { label: 'Naik', Icon: TrendingUp, badgeBg: 'bg-emerald-100', badgeText: 'text-emerald-700', valueText: 'text-emerald-700' }
                          : f.trend === 'turun'
                          ? { label: 'Turun', Icon: TrendingDown, badgeBg: 'bg-red-100', badgeText: 'text-red-700', valueText: 'text-slate-900' }
                          : { label: 'Stabil', Icon: Minus, badgeBg: 'bg-slate-200', badgeText: 'text-slate-600', valueText: 'text-slate-900' };
                      const confidencePct = Math.round(f.confidence * 100);
                      return (
                        <tr key={f.menuId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-2 font-bold text-slate-900">{f.menuName}</td>
                          <td className={`py-2.5 px-2 text-right font-bold whitespace-nowrap ${trendMeta.valueText}`}>
                            ~{f.predictedQtyNext7d} porsi
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-500">{confidencePct}%</td>
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${trendMeta.badgeBg} ${trendMeta.badgeText}`}
                            >
                              <trendMeta.Icon className="w-3 h-3" />
                              {trendMeta.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {dsData.restockAlerts && dsData.restockAlerts.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                  <span className="font-bold">Rekomendasi Restock DS:</span>{' '}
                  {dsData.restockAlerts.slice(0, 2).map((r, i) => (
                    <span key={r.ingId}>
                      {i > 0 && <span className="text-amber-300 mx-2">|</span>}
                      {r.ingName}{' '}
                      <span className="text-amber-600">(±{r.daysUntilEmpty} hari lagi)</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AsistenDapoer
        canChatBebas={role === 'PEMILIK'}
        aiHistory={aiHistory}
        aiPrompt={aiPrompt}
        aiFocus={aiFocus}
        aiLoading={aiLoading}
        aiError={aiError}
        setAiPrompt={setAiPrompt}
        setAiFocus={setAiFocus}
        onAskGenAi={handleAskGenAi}
      />
    </div>
  );
}
