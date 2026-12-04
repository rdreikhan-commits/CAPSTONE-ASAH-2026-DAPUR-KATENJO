import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CircleDollarSign,
  Receipt,
  Scale,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  computeFinancialStatements,
  computeMenuGramAndHPP,
  computeOrderGramAndHPP,
  formatGram,
  formatRupiah,
  getRemainingGram,
} from '../../lib/accounting';
import { FinanceBarChart } from '../Charts';
import type {
  AdminModuleKey,
  AppState,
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
      .slice(0, 4);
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
    <div className="space-y-6">
      {/* Filter Periode Khusus Dasbor (terpisah dari header utama & modul lain) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 text-xs text-stone-600 font-medium">
          <Calendar className="w-3.5 h-3.5 text-emerald-700" />
          <span>Rentang Ringkasan Dasbor:</span>
        </div>
        <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-stone-200">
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
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                period === p.id
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Clean Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500">Penjualan Bersih</p>
            <p className="text-xl font-bold text-stone-900 mt-1 tabular-nums">
              {formatRupiah(fin.netRevenue)}
            </p>
            <p className="text-[11px] text-emerald-700 font-medium mt-1">
              Penjualan kotor {formatRupiah(fin.grossRevenue)}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500">HPP Bahan Baku</p>
            <p className="text-xl font-bold text-stone-900 mt-1 tabular-nums">
              {formatRupiah(fin.totalCOGS)}
            </p>
            <p className="text-[11px] text-green-700 font-medium mt-1">
              {formatGram(fin.invSummary.totalUsedGram)} bahan terpakai
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-green-50 text-green-700 flex items-center justify-center">
            <Scale className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500">
              {canViewFinance ? 'Laba Bersih' : 'Diskon Promo Terpakai'}
            </p>
            <p className="text-xl font-bold text-emerald-800 mt-1 tabular-nums">
              {canViewFinance ? formatRupiah(fin.netProfit) : formatRupiah(fin.promoDiscounts)}
            </p>
            <p className="text-[11px] text-stone-500 mt-1">
              {canViewFinance
                ? `Margin ${fin.netMarginPct}% · Susut ${formatRupiah(fin.depreciationExpense)}`
                : `${fin.orders.filter((o) => o.promoCode !== 'NONE').length} pesanan pakai voucher`}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500">Saldo Kas & Antrean</p>
            <p className="text-xl font-bold text-stone-900 mt-1 tabular-nums">
              {canViewFinance ? formatRupiah(fin.cashBalance) : `${activeOrdersCount} Antrean`}
            </p>
            <p className="text-[11px] text-stone-500 mt-1">
              {activeOrdersCount} pesanan aktif · {fin.orders.length} total transaksi
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center">
            <CircleDollarSign className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Analytics + Top Menu & Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-stone-200/90">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-sm text-stone-900">Ringkasan Arus Penjualan & Beban</h3>
              <p className="text-xs text-stone-500">
                Perbandingan omzet, HPP bahan baku, dan beban operasional
              </p>
            </div>
            {canViewFinance && (
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="text-xs font-semibold text-emerald-800 hover:text-emerald-900 inline-flex items-center gap-1"
              >
                Lihat Laba Rugi <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <FinanceBarChart todayIncome={todayIncome} todayCOGS={todayCOGS} todayOpex={todayOpex} />
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-stone-900 flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-emerald-700" />
                Menu Terlaris
              </h3>
              <select
                value={topMenuCat}
                onChange={(e) => setTopMenuCat(e.target.value as 'Semua' | MenuCategory)}
                className="text-[11px] font-semibold bg-stone-100 border border-stone-200 rounded-lg px-2 py-1 text-stone-700 focus:outline-none"
              >
                <option value="Semua">Semua Kategori</option>
                <option value="Coffee">Coffee</option>
                <option value="Milk Base">Milk Base</option>
                <option value="Juice">Juice</option>
                <option value="Mocktail">Mocktail</option>
                <option value="Tea">Tea</option>
                <option value="Dessert">Dessert</option>
                <option value="Makanan">Makanan</option>
              </select>
            </div>
            <div className="space-y-3">
              {sortedMenus.map((m) => {
                const pct = Math.min(100, Math.round((m.soldCount / maxSold) * 100));
                const { hpp, marginPct } = computeMenuGramAndHPP(m, state.ingredients);
                return (
                  <div key={m.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-stone-800 truncate pr-2">{m.name}</span>
                      <span className="font-bold text-emerald-800 shrink-0 tabular-nums">
                        {m.soldCount} porsi
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-stone-500">
                      <span>HPP {formatRupiah(hpp)}</span>
                      <span className="text-emerald-700 font-medium">Margin {marginPct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  lowStockItems.length > 0
                    ? 'bg-red-50 text-red-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-stone-900">
                  {lowStockItems.length > 0
                    ? `${lowStockItems.length} Bahan Mendekati Minimum`
                    : 'Stok Bahan Baku Aman'}
                </div>
                <div className="text-[11px] text-stone-500">
                  {lowStockItems.length > 0
                    ? lowStockItems.map((i) => i.name).join(', ')
                    : 'Seluruh 8 bahan di atas batas minimum'}
                </div>
              </div>
            </div>
            {(role === 'PEMILIK' || role === 'DAPUR') && (
              <button
                type="button"
                onClick={() => onNavigate('produk_inventori')}
                className="text-xs font-semibold text-emerald-800 shrink-0"
              >
                Cek Stok →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-700" />
            Pesanan Terbaru
          </h3>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg text-[11px]">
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
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transaksi')}
              className="text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1"
            >
              Semua Pesanan <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500">
                <th className="py-2.5 px-3 font-medium">Order</th>
                <th className="py-2.5 px-3 font-medium">Pelanggan & Meja</th>
                <th className="py-2.5 px-3 font-medium">Menu</th>
                <th className="py-2.5 px-3 font-medium text-right">Total</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {recentOrders.map((order) => {
                const ordStats = computeOrderGramAndHPP(order, state.menus, state.ingredients);
                return (
                  <tr key={order.id} className="hover:bg-stone-50/70">
                    <td className="py-3 px-3 font-bold text-stone-800">
                      #{order.id}
                      <div className="text-[11px] font-normal text-stone-400">{order.time}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-stone-800">{order.customer}</div>
                      <div className="text-[11px] text-stone-500">{order.table}</div>
                    </td>
                    <td className="py-3 px-3 text-stone-600">
                      <div>{order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</div>
                      <div className="text-[11px] text-stone-400">
                        HPP {formatRupiah(ordStats.totalHPP)} · {ordStats.totalGram}g
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-stone-900 tabular-nums">
                      {formatRupiah(order.total)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          order.status === 'Selesai'
                            ? 'bg-emerald-50 text-emerald-700'
                            : order.status === 'Diproses'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {order.status === 'Baru' ? (
                        <button
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, 'Diproses')}
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-semibold"
                        >
                          Proses
                        </button>
                      ) : order.status === 'Diproses' ? (
                        <button
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, 'Selesai')}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold"
                        >
                          Selesai
                        </button>
                      ) : (
                        <span className="text-[11px] text-stone-400">Tuntas</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
