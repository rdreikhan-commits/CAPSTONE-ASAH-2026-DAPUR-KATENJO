import React, { useMemo, useState } from 'react';
import { ClipboardList, CreditCard, Monitor, Plus, Printer, Scale, Search, Sparkles, Wallet } from 'lucide-react';
import { computeMenuGramAndHPP, computeOrderGramAndHPP, formatRupiah } from '../../lib/accounting';
import { extractApiError, suggestExpenseAccount, type ExpenseAccountSuggestion } from '../../lib/apiClient';
import { DEFAULT_TABLES } from '../../lib/tables';
import type {
  AppState,
  CashFlowCategory,
  MenuCategory,
  Order,
  OrderStatus,
  UserRole,
} from '../../types';

interface ModuleTransaksiProps {
  state: AppState;
  role: UserRole;
  actorName: string;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onSubmitPosOrder: (params: {
    cart: Record<string, number>;
    customerName: string;
    table: string;
    payment: string;
    promoCode: string;
    notes: string;
    channel: 'POS Walk-in';
    actorName: string;
    actorRole: UserRole;
  }) => string | null;
  onAddShiftReconciliation: (rec: {
    cashier: string;
    shiftName: string;
    systemCash: number;
    actualCash: number;
    systemQris: number;
    actualQris: number;
    note: string;
  }) => void;
  onAddCashExpense: (entry: {
    category: string;
    flowGroup: CashFlowCategory;
    desc: string;
    method: string;
    type: 'INCOME' | 'EXPENSE';
    amount: number;
  }) => void;
}

const PRICE_SUFFIX_MULTIPLIER: Record<string, number> = {
  rb: 1000,
  ribu: 1000,
  k: 1000,
  jt: 1_000_000,
  juta: 1_000_000,
};

/** Deteksi harga dari ekor kalimat, mis. "ayam 2000" -> 2000, "galon 15rb" -> 15000, "kopi 2 jt" -> 2000000. */
function parsePriceFromDesc(desc: string): number | null {
  const tokens = desc.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  const last = tokens[tokens.length - 1];

  const combined = last.match(/^(\d[\d.,]*)(rb|ribu|k|jt|juta)?$/i);
  if (combined) {
    const num = parseInt(combined[1].replace(/[.,]/g, ''), 10);
    if (!Number.isNaN(num)) {
      const mult = combined[2] ? PRICE_SUFFIX_MULTIPLIER[combined[2].toLowerCase()] : 1;
      return num * mult;
    }
  }

  if (tokens.length >= 2) {
    const secondLast = tokens[tokens.length - 2];
    const mult = PRICE_SUFFIX_MULTIPLIER[last.toLowerCase()];
    if (mult && /^\d[\d.,]*$/.test(secondLast)) {
      const num = parseInt(secondLast.replace(/[.,]/g, ''), 10);
      if (!Number.isNaN(num)) return num * mult;
    }
  }

  return null;
}

export function ModuleTransaksi({
  state,
  role,
  actorName,
  onUpdateOrderStatus,
  onSubmitPosOrder,
  onAddShiftReconciliation,
  onAddCashExpense,
}: ModuleTransaksiProps) {
  const [subTab, setSubTab] = useState<'antrean' | 'pos' | 'pengeluaran' | 'shift'>('antrean');
  const [expCategory, setExpCategory] = useState<string>('Operasional & Utilitas');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState(25000);
  const [expMethod, setExpMethod] = useState('Tunai / Kas');
  const [expSuggestion, setExpSuggestion] = useState<ExpenseAccountSuggestion | null>(null);
  const [expSuggestedPrice, setExpSuggestedPrice] = useState<number | null>(null);
  const [expSuggestLoading, setExpSuggestLoading] = useState(false);
  const [expSuggestError, setExpSuggestError] = useState('');

  async function handleSuggestExpenseAccount() {
    if (!expDesc.trim()) return;
    setExpSuggestLoading(true);
    setExpSuggestError('');
    setExpSuggestion(null);
    setExpSuggestedPrice(null);
    try {
      setExpSuggestion(await suggestExpenseAccount(expDesc.trim()));
      setExpSuggestedPrice(parsePriceFromDesc(expDesc));
    } catch (err) {
      setExpSuggestError(extractApiError(err, 'Saran akun AI sedang tidak tersedia.'));
    } finally {
      setExpSuggestLoading(false);
    }
  }

  function handleApplySuggestion() {
    if (expSuggestion?.appCategory) setExpCategory(expSuggestion.appCategory);
    if (expSuggestedPrice !== null) setExpAmount(expSuggestedPrice);
  }
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState<'Semua' | MenuCategory>('Semua');
  const [posCustomer, setPosCustomer] = useState('Pelanggan Walk-in');
  const [posTable, setPosTable] = useState('Meja Lt. 1 (Indoor)');
  const [posPayment, setPosPayment] = useState('Tunai / Cash');
  const [posPromo, setPosPromo] = useState('NONE');
  const [posNotes, setPosNotes] = useState('');

  const todayCashSystem = state.ledger
    .filter((l) => l.period === 'today' && l.type === 'INCOME' && l.method.includes('Tunai'))
    .reduce((s, l) => s + l.amount, 0);
  const todayQrisSystem = state.ledger
    .filter((l) => l.period === 'today' && l.type === 'INCOME' && l.method.includes('QRIS'))
    .reduce((s, l) => s + l.amount, 0);

  const [actualCash, setActualCash] = useState(todayCashSystem);
  const [actualQris, setActualQris] = useState(todayQrisSystem);
  const [shiftName, setShiftName] = useState('Shift Pagi-Siang (09:00 - 16:00)');
  const [shiftNote, setShiftNote] = useState('Laci kasir dan saldo QRIS sudah dihitung.');

  const filteredOrders = state.orders.filter(
    (o) => statusFilter === 'ALL' || o.status === statusFilter
  );

  const posTotals = useMemo(() => {
    let subtotal = 0;
    let totalGram = 0;
    for (const [id, qty] of Object.entries(posCart)) {
      if (qty <= 0) continue;
      const m = state.menus.find((x) => x.id === id);
      if (!m || !m.available) continue;
      subtotal += m.price * qty;
      totalGram += computeMenuGramAndHPP(m, state.ingredients).totalGram * qty;
    }
    const promo = state.promos.find(
      (p) => p.code === posPromo && p.active && subtotal >= p.minSpend
    );
    const discount =
      promo && subtotal > 0
        ? Math.min(
            subtotal,
            promo.type === 'PERCENT' ? Math.round((subtotal * promo.value) / 100) : promo.value
          )
        : 0;
    return { subtotal, discount, total: Math.max(0, subtotal - discount), totalGram };
  }, [posCart, posPromo, state.menus, state.ingredients, state.promos]);

  const handlePosCheckout = () => {
    const id = onSubmitPosOrder({
      cart: posCart,
      customerName: posCustomer,
      table: posTable,
      payment: posPayment,
      promoCode: posPromo,
      notes: posNotes,
      channel: 'POS Walk-in',
      actorName,
      actorRole: role,
    });
    if (id) {
      setPosCart({});
      setPosNotes('');
      setSubTab('antrean');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('antrean')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'antrean' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Antrean Dapur ({state.orders.filter((o) => o.status !== 'Selesai').length})
          </button>
          {(role === 'PEMILIK' || role === 'KASIR') && (
            <>
              <button
                type="button"
                onClick={() => setSubTab('pos')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  subTab === 'pos' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Kasir POS
              </button>
              <button
                type="button"
                onClick={() => setSubTab('pengeluaran')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  subTab === 'pengeluaran' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                Pengeluaran Kasir
              </button>
              <button
                type="button"
                onClick={() => {
                  setActualCash(todayCashSystem);
                  setActualQris(todayQrisSystem);
                  setSubTab('shift');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  subTab === 'shift' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Rekonsiliasi Shift
              </button>
            </>
          )}
        </div>
      </div>

      {/* Antrean Dapur */}
      {subTab === 'antrean' && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-stone-900">Antrean Pesanan & Dapur</h3>
              <p className="text-xs text-stone-500">
                Perbarui status pesanan agar langsung tersinkron ke perangkat pelanggan.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(['ALL', 'Baru', 'Diproses', 'Selesai'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    statusFilter === st
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {st === 'ALL' ? 'Semua' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const ordStats = computeOrderGramAndHPP(order, state.menus, state.ingredients);
              return (
                <div
                  key={order.id}
                  className="p-4 rounded-2xl border border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-stone-900">
                        {order.id.startsWith('#') ? order.id : `#${order.id}`}
                      </span>
                      <span className="text-xs font-semibold text-stone-700">{order.customer}</span>
                      <span className="text-[11px] bg-white border border-stone-200 text-stone-600 px-2 py-0.5 rounded-md">
                        {order.table}
                      </span>
                      <span className="text-[11px] text-stone-400">{order.time}</span>
                    </div>
                    <div className="text-xs text-stone-600">
                      {order.items.map((i, idx) => (
                        <span key={idx} className="inline-block mr-3">
                          <strong>{i.qty}×</strong> {i.name}
                        </span>
                      ))}
                    </div>
                    {role !== 'WAITERS' && (
                      <div className="text-[11px] text-stone-500 flex items-center gap-1.5">
                        <Scale className="w-3 h-3 text-green-700" />
                        <span>
                          {ordStats.totalGram}g bahan
                          {(role === 'PEMILIK' || role === 'KASIR') &&
                            ` · HPP ${formatRupiah(ordStats.totalHPP)}`}
                        </span>
                      </div>
                    )}
                    {order.notes && (
                      <div className="text-[11px] text-emerald-800 italic">
                        Catatan: "{order.notes}"
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {(role === 'PEMILIK' || role === 'KASIR') && (
                      <div className="text-right tabular-nums">
                        <div className="text-[11px] text-stone-500">{order.payment}</div>
                        <div className="font-bold text-sm text-emerald-800">
                          {formatRupiah(order.total)}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-stone-200">
                      {(['Baru', 'Diproses', 'Selesai'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, st)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            order.status === st
                              ? st === 'Baru'
                                ? 'bg-emerald-600 text-white'
                                : st === 'Diproses'
                                ? 'bg-blue-600 text-white'
                                : 'bg-emerald-600 text-white'
                              : 'text-stone-500 hover:bg-stone-100'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    {(role === 'PEMILIK' || role === 'KASIR') && (
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(order)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-semibold inline-flex items-center gap-1"
                      >
                      <Printer className="w-3.5 h-3.5" /> Struk
                    </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Kasir POS */}
      {subTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-stone-900">
                Pilih Menu Pesanan ({state.menus.length})
              </h3>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={posSearch}
                  onChange={(e) => setPosSearch(e.target.value)}
                  placeholder="Cari menu POS..."
                  className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {(
                ['Semua', 'Coffee', 'Milk Base', 'Juice', 'Mocktail', 'Tea', 'Dessert', 'Makanan'] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPosCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                    posCategory === cat
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
              {state.menus
                .filter((m) => {
                  const matchCat = posCategory === 'Semua' || m.category === posCategory;
                  const matchQ = m.name.toLowerCase().includes(posSearch.toLowerCase());
                  return matchCat && matchQ;
                })
                .map((m) => {
                const qty = posCart[m.id] || 0;
                const etalaseItem =
                  m.stockMode === 'ETALASE_BATCH'
                    ? (state.etalase || []).find((e) => e.menuId === m.id)
                    : undefined;
                const etAvail = etalaseItem
                  ? Math.max(0, etalaseItem.cookedQty - etalaseItem.soldQty - etalaseItem.wasteQty)
                  : 0;
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl border border-stone-200 bg-stone-50/70 flex items-center justify-between gap-2 ${
                      !m.available ? 'opacity-50' : ''
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-xs text-stone-900">{m.name}</div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-xs text-emerald-800 font-bold tabular-nums">
                          {formatRupiah(m.price)}
                        </span>
                        {m.stockMode === 'ETALASE_BATCH' && (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                              etAvail > 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {etAvail > 0 ? `Etalase ${etAvail}p` : 'Masak langsung'}
                          </span>
                        )}
                      </div>
                    </div>
                    {m.available ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPosCart((p) => ({ ...p, [m.id]: Math.max(0, (p[m.id] || 0) - 1) }))
                          }
                          className="w-7 h-7 rounded-lg bg-white border border-stone-300 font-bold text-xs"
                        >
                          -
                        </button>
                        <span className="text-xs font-bold w-5 text-center tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setPosCart((p) => ({ ...p, [m.id]: (p[m.id] || 0) + 1 }))}
                          className="w-7 h-7 rounded-lg bg-emerald-700 text-white font-bold text-xs"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-red-600 font-semibold">Habis</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3 text-xs">
            <h3 className="font-bold text-sm text-stone-900">Pembayaran Kasir</h3>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Nama Pelanggan</label>
              <input
                type="text"
                value={posCustomer}
                onChange={(e) => setPosCustomer(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={posTable}
                onChange={(e) => setPosTable(e.target.value)}
                className="px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
              >
                {(state.tables && state.tables.length > 0 ? state.tables : DEFAULT_TABLES).map(
                  (t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  )
                )}
              </select>
              <select
                value={posPayment}
                onChange={(e) => setPosPayment(e.target.value)}
                className="px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
              >
                <option value="Tunai / Cash">Tunai / Cash</option>
                <option value="QRIS (Di Kasir)">QRIS (Di Kasir)</option>
                <option value="Transfer Bank">Transfer Bank</option>
              </select>
            </div>
            <select
              value={posPromo}
              onChange={(e) => setPosPromo(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
            >
              <option value="NONE">Tanpa Promo</option>
              {state.promos
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.title}
                  </option>
                ))}
            </select>
            <input
              type="text"
              value={posNotes}
              onChange={(e) => setPosNotes(e.target.value)}
              placeholder="Catatan dapur (opsional)"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <div className="bg-stone-100 p-3.5 rounded-xl space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(posTotals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Diskon</span>
                <span>-{formatRupiah(posTotals.discount)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-stone-200">
                <span>Total Bayar</span>
                <span>{formatRupiah(posTotals.total)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handlePosCheckout}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              Proses Transaksi
            </button>
          </div>
        </div>
      )}

      {/* Pengeluaran Kasir (Petty Cash / Operasional Harian) */}
      {subTab === 'pengeluaran' && (role === 'PEMILIK' || role === 'KASIR') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4">
            <div>
              <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-700" />
                Catat Pengeluaran Operasional Kasir
              </h3>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Untuk pengeluaran harian yang memakai uang laci kasir (es batu, gas, kemasan, ongkir). Otomatis mengurangi saldo kas &amp; masuk ke Laba Rugi.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!expDesc.trim() || expAmount <= 0) return;
                onAddCashExpense({
                  category: expCategory,
                  flowGroup: 'OPERASIONAL',
                  desc: `[Kasir: ${actorName}] ${expDesc.trim()}`,
                  method: expMethod,
                  type: 'EXPENSE',
                  amount: expAmount,
                });
                setExpDesc('');
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Contoh Cepat Pengeluaran Harian
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Beli es batu kristal',
                    'Isi ulang gas LPG / galon',
                    'Plastik & kemasan tambahan',
                    'Bayar kurir / ongkir mendadak',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setExpDesc(preset)}
                      className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-emerald-50 text-stone-700 hover:text-emerald-800 text-[11px] font-medium border border-stone-200 transition"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Keperluan / Keterangan
                </label>
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={(e) => {
                    setExpDesc(e.target.value);
                    setExpSuggestion(null);
                    setExpSuggestedPrice(null);
                    setExpSuggestError('');
                  }}
                  placeholder="Contoh: Beli es batu 2 karung, atau ayam 15rb"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
                <button
                  type="button"
                  disabled={!expDesc.trim() || expSuggestLoading}
                  onClick={handleSuggestExpenseAccount}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {expSuggestLoading ? 'Mendeteksi…' : 'Deteksi Otomatis'}
                </button>
                {expSuggestError && (
                  <p className="mt-1 text-[11px] text-rose-600">{expSuggestError}</p>
                )}
                {expSuggestion && expSuggestion.confidence < 0.35 && (
                  <div className="mt-1.5 flex items-start gap-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-600">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
                    <span>Belum yakin dengan keterangan ini — coba tulis lebih spesifik, mis. nama bahan atau jenis tagihannya.</span>
                  </div>
                )}
                {expSuggestion && expSuggestion.confidence >= 0.35 && (() => {
                  const categoryDiffers = Boolean(
                    expSuggestion.appCategory && expSuggestion.appCategory !== expCategory
                  );
                  const priceDiffers = expSuggestedPrice !== null && expSuggestedPrice !== expAmount;
                  const hasChanges = categoryDiffers || priceDiffers;
                  return (
                    <div className="mt-1.5 flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <Sparkles className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-emerald-900">{expSuggestion.namaRek}</span>
                          <span className="text-emerald-700"> · akun {expSuggestion.noRek}</span>
                          {expSuggestedPrice !== null && (
                            <span className="block text-emerald-700">
                              Harga terdeteksi: {formatRupiah(expSuggestedPrice)}
                            </span>
                          )}
                        </div>
                      </div>
                      {hasChanges ? (
                        <button
                          type="button"
                          onClick={handleApplySuggestion}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        >
                          Terapkan
                        </button>
                      ) : (
                        <span className="shrink-0 text-emerald-700 font-medium">✓ Sudah sesuai</span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Kategori</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="Operasional & Utilitas">Operasional &amp; Utilitas</option>
                    <option value="Kemasan & Perlengkapan">Kemasan &amp; Perlengkapan</option>
                    <option value="Belanja Stok Bahan Baku">Belanja Stok Bahan Baku</option>
                    <option value="Gaji & Upah Staf">Gaji &amp; Upah Staf</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Sumber Dana</label>
                  <select
                    value={expMethod}
                    onChange={(e) => setExpMethod(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="Tunai / Kas">Tunai / Kas Laci Kasir</option>
                    <option value="QRIS">QRIS / E-Wallet</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nominal (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={1000}
                  value={expAmount}
                  onChange={(e) => setExpAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl font-bold"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Simpan Pengeluaran Kasir
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
            <h4 className="font-bold text-sm text-stone-900">
              Riwayat Pengeluaran Operasional Harian
            </h4>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {state.ledger
                .filter((l) => l.type === 'EXPENSE' && l.flowGroup === 'OPERASIONAL')
                .slice(0, 12)
                .map((l) => (
                  <div
                    key={l.id}
                    className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-stone-900">{l.desc}</div>
                      <div className="text-[11px] text-stone-500">
                        {l.category} · {l.method} · {l.time}
                      </div>
                    </div>
                    <span className="font-bold text-red-700 tabular-nums shrink-0">
                      - {formatRupiah(l.amount)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Rekonsiliasi Shift */}
      {subTab === 'shift' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onAddShiftReconciliation({
                cashier: actorName,
                shiftName,
                systemCash: todayCashSystem,
                actualCash,
                systemQris: todayQrisSystem,
                actualQris,
                note: shiftNote,
              });
            }}
            className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm text-stone-900">Rekonsiliasi Tutup Shift</h3>
            <input
              type="text"
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <div className="grid grid-cols-2 gap-3 bg-stone-50 p-3.5 rounded-xl border border-stone-200 tabular-nums">
              <div>
                <div className="text-[11px] text-stone-500">Tunai Sistem</div>
                <div className="font-bold text-sm">{formatRupiah(todayCashSystem)}</div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-700">Tunai Fisik</label>
                <input
                  type="number"
                  value={actualCash}
                  onChange={(e) => setActualCash(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white mt-0.5"
                />
              </div>
              <div>
                <div className="text-[11px] text-stone-500">QRIS Sistem</div>
                <div className="font-bold text-sm">{formatRupiah(todayQrisSystem)}</div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-700">Saldo QRIS</label>
                <input
                  type="number"
                  value={actualQris}
                  onChange={(e) => setActualQris(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white mt-0.5"
                />
              </div>
            </div>
            <input
              type="text"
              value={shiftNote}
              onChange={(e) => setShiftNote(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
            >
              Simpan Rekonsiliasi
            </button>
          </form>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
            <h4 className="font-bold text-sm text-stone-900">Riwayat Rekonsiliasi</h4>
            <div className="space-y-2.5">
              {state.shiftReconciliations.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 text-xs space-y-1 tabular-nums"
                >
                  <div className="flex items-center justify-between font-bold text-stone-800">
                    <span>
                      {rec.id} · {rec.cashier}
                    </span>
                    <span className="text-[11px] text-stone-500">{rec.time}</span>
                  </div>
                  <div className="text-[11px] text-stone-600">{rec.shiftName}</div>
                  <div className="flex gap-4 text-[11px]">
                    <span>
                      Tunai: <strong>{formatRupiah(rec.actualCash)}</strong> (Selisih{' '}
                      {formatRupiah(rec.diffCash)})
                    </span>
                    <span>
                      QRIS: <strong>{formatRupiah(rec.actualQris)}</strong> (Selisih{' '}
                      {formatRupiah(rec.diffQris)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptOrder && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-stone-200 space-y-3 font-mono text-xs">
            <div className="text-center border-b border-dashed border-stone-300 pb-2 whitespace-pre-line">
              <div className="font-bold text-sm">{state.settings.receiptHeader}</div>
              <div className="text-[10px] text-stone-500 mt-1">{state.settings.address}</div>
            </div>
            <div className="space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span>Order</span>
                <span>#{receiptOrder.id}</span>
              </div>
              <div className="flex justify-between">
                <span>Pelanggan</span>
                <span>{receiptOrder.customer}</span>
              </div>
              <div className="flex justify-between">
                <span>Meja</span>
                <span>{receiptOrder.table}</span>
              </div>
            </div>
            <div className="border-y border-dashed border-stone-300 py-2 space-y-1">
              {receiptOrder.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {it.qty}× {it.name}
                  </span>
                  <span>{formatRupiah(it.price * it.qty)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(receiptOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Diskon</span>
                <span>-{formatRupiah(receiptOrder.discount)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL</span>
                <span>{formatRupiah(receiptOrder.total)}</span>
              </div>
            </div>
            <div className="text-center text-[10px] text-stone-500 border-t border-dashed border-stone-300 pt-2 whitespace-pre-line">
              {state.settings.receiptFooter}
              <div className="mt-1 font-semibold">{state.settings.wifiInfo}</div>
            </div>
            <div className="flex gap-2 pt-2 font-sans">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-emerald-700 text-white font-semibold"
              >
                Cetak Struk
              </button>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="flex-1 py-2 rounded-xl bg-stone-200 text-stone-800 font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
